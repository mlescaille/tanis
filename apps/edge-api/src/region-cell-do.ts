import { DurableObject } from "cloudflare:workers";
import {
  bytesToHex,
  CountingBloomFilter,
  DEFAULT_BLOOM_K,
  DEFAULT_BLOOM_M,
  hashEntity,
} from "./bloom";
import { AML, isCrossCellBridge, shouldIndexInBloom, validateQuadsBatch } from "./ontology";
import type {
  CellQueryResult,
  CellSnapshot,
  CellStats,
  CellStatus,
  ChaosConfig,
  Env,
  IngestResult,
  Quad,
} from "./types";

type QuadRow = {
  s: string;
  p: string;
  o: string;
  o_type: string;
  g: string;
};

const DEFAULT_CHAOS: ChaosConfig = {
  latencyMs: 0,
  errorRate: 0,
  poisonWrites: false,
};

const ALARM_DEBOUNCE_MS = 350;

export class RegionCellDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS quads (
          s TEXT NOT NULL,
          p TEXT NOT NULL,
          o TEXT NOT NULL,
          o_type TEXT NOT NULL CHECK (o_type IN ('iri', 'literal')),
          g TEXT NOT NULL,
          ingested_at INTEGER NOT NULL,
          PRIMARY KEY (s, p, o, g)
        );
        CREATE INDEX IF NOT EXISTS idx_pos ON quads (p, o, s);
        CREATE INDEX IF NOT EXISTS idx_osp ON quads (o, s, p);
        CREATE INDEX IF NOT EXISTS idx_g   ON quads (g);

        CREATE TABLE IF NOT EXISTS entity_refs (
          entity_hash TEXT PRIMARY KEY,
          iri TEXT NOT NULL,
          ref_count INTEGER NOT NULL CHECK (ref_count > 0)
        );

        CREATE TABLE IF NOT EXISTS cell_state (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);
    });
  }

  private getState(key: string): string | null {
    const row = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM cell_state WHERE key = ?", key)
      .toArray()[0];
    return row ? row.value : null;
  }

  private setState(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO cell_state (key, value) VALUES (?, ?)",
      key,
      value
    );
  }

  private getIdentity(): { logicalId: string; physicalName: string; generation: number } {
    const logicalId = this.getState("logical_id") ?? "unknown";
    const generation = Number(this.getState("generation") ?? "1");
    const physicalName = this.getState("physical_name") ?? `${logicalId}:gen${generation}`;
    return { logicalId, physicalName, generation };
  }

  private getStatus(): CellStatus {
    return (this.getState("status") as CellStatus | null) ?? "HEALTHY";
  }

  private getChaos(): ChaosConfig {
    const raw = this.getState("chaos_config");
    if (!raw) return { ...DEFAULT_CHAOS };
    try {
      return { ...DEFAULT_CHAOS, ...(JSON.parse(raw) as Partial<ChaosConfig>) };
    } catch {
      return { ...DEFAULT_CHAOS };
    }
  }

  private loadCbf(): CountingBloomFilter {
    const b64 = this.getState("cbf_b64") ?? "";
    return CountingBloomFilter.fromBase64(b64, DEFAULT_BLOOM_M, DEFAULT_BLOOM_K);
  }

  private async maybeApplyChaos(operation: "read" | "write"): Promise<void> {
    const status = this.getStatus();
    if (status === "QUARANTINED") {
      throw new Error(`CELL_QUARANTINED: Cell '${this.getIdentity().logicalId}' is quarantined.`);
    }
    if (operation === "write" && status === "EVACUATING") {
      throw new Error(
        `CELL_EVACUATING: Cell '${this.getIdentity().logicalId}' is read-only during evacuation.`
      );
    }

    const chaos = this.getChaos();
    if (chaos.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, chaos.latencyMs));
    }
    if (chaos.errorRate > 0 && Math.random() < chaos.errorRate) {
      throw new Error(
        `CHAOS_INJECTED_ERROR: Simulated ${operation} fault on cell '${this.getIdentity().logicalId}'.`
      );
    }
  }

  async initialize(logicalId: string, physicalName: string, generation: number): Promise<void> {
    this.setState("logical_id", logicalId);
    this.setState("physical_name", physicalName);
    this.setState("generation", String(generation));
    if (!this.getState("status")) {
      this.setState("status", "HEALTHY");
    }
    if (!this.getState("filter_epoch")) {
      this.setState("filter_epoch", "0");
    }
  }

  async setStatus(status: CellStatus): Promise<void> {
    this.setState("status", status);
  }

  async setChaosConfig(patch: Partial<ChaosConfig>): Promise<ChaosConfig> {
    const next: ChaosConfig = {
      ...this.getChaos(),
      ...patch,
    };
    this.setState("chaos_config", JSON.stringify(next));
    return next;
  }

  async ingestQuads(
    logicalId: string,
    physicalName: string,
    generation: number,
    batchId: string,
    rawQuads: Quad[]
  ): Promise<IngestResult> {
    await this.initialize(logicalId, physicalName, generation);
    await this.maybeApplyChaos("write");

    const chaos = this.getChaos();
    if (chaos.poisonWrites) {
      return {
        accepted: false,
        batchId,
        insertedQuads: 0,
        newEntitiesIndexed: 0,
        filterEpoch: Number(this.getState("filter_epoch") ?? "0"),
        violations: [
          {
            code: "CHAOS_POISON_PILL",
            message: `Simulated poison-pill ingestion rejected in cell '${logicalId}'.`,
          },
        ],
      };
    }

    const graphIri = `urn:tanis:cell:${logicalId}:batch:${batchId}`;
    const quads: Quad[] = rawQuads.map((q) => ({
      ...q,
      g: q.g || graphIri,
    }));

    const violations = validateQuadsBatch(logicalId, quads);
    if (violations.length > 0) {
      return {
        accepted: false,
        batchId,
        insertedQuads: 0,
        newEntitiesIndexed: 0,
        filterEpoch: Number(this.getState("filter_epoch") ?? "0"),
        violations,
      };
    }

    // Collect candidate Bloom-indexed entity IRIs and pre-compute SHA-256 hashes BEFORE SQLite tx
    const pepper = this.env.BLOOM_PEPPER || "tanis-dev-pepper-v1";
    const uniqueIrisToHash = new Set<string>();
    for (const q of quads) {
      if (shouldIndexInBloom(q.s)) uniqueIrisToHash.add(q.s);
      if (q.oType === "iri" && shouldIndexInBloom(q.o)) uniqueIrisToHash.add(q.o);
    }

    const hashedMap = new Map<string, { hashHex: string; indices: number[] }>();
    for (const iri of uniqueIrisToHash) {
      hashedMap.set(iri, await hashEntity(iri, pepper, DEFAULT_BLOOM_M, DEFAULT_BLOOM_K));
    }

    // --- Synchronous atomic SQLite mutation (zero awaits inside) ---
    const now = Date.now();
    const cbf = this.loadCbf();
    let insertedQuads = 0;
    let newEntitiesIndexed = 0;

    for (const q of quads) {
      const exists = this.ctx.storage.sql
        .exec<{ c: number }>(
          "SELECT 1 AS c FROM quads WHERE s = ? AND p = ? AND o = ? AND g = ?",
          q.s,
          q.p,
          q.o,
          q.g
        )
        .toArray();

      if (exists.length > 0) continue;

      this.ctx.storage.sql.exec(
        "INSERT INTO quads (s, p, o, o_type, g, ingested_at) VALUES (?, ?, ?, ?, ?, ?)",
        q.s,
        q.p,
        q.o,
        q.oType,
        q.g,
        now
      );
      insertedQuads++;

      // Increment entity_refs for subject and IRI object; update CBF only on 0 -> 1 transition
      const entityIris: string[] = [];
      if (hashedMap.has(q.s)) entityIris.push(q.s);
      if (q.oType === "iri" && hashedMap.has(q.o) && q.o !== q.s) entityIris.push(q.o);

      for (const iri of entityIris) {
        const hashed = hashedMap.get(iri)!;
        const refRow = this.ctx.storage.sql
          .exec<{ ref_count: number }>(
            "SELECT ref_count FROM entity_refs WHERE entity_hash = ?",
            hashed.hashHex
          )
          .toArray()[0];

        if (!refRow) {
          this.ctx.storage.sql.exec(
            "INSERT INTO entity_refs (entity_hash, iri, ref_count) VALUES (?, ?, 1)",
            hashed.hashHex,
            iri
          );
          cbf.increment(hashed.indices);
          newEntitiesIndexed++;
        } else {
          this.ctx.storage.sql.exec(
            "UPDATE entity_refs SET ref_count = ref_count + 1 WHERE entity_hash = ?",
            hashed.hashHex
          );
        }
      }
    }

    let filterEpoch = Number(this.getState("filter_epoch") ?? "0");
    if (insertedQuads > 0) {
      filterEpoch += 1;
      this.setState("cbf_b64", cbf.toBase64());
      this.setState("filter_epoch", String(filterEpoch));
      this.setState("filter_dirty", "1");
    }

    // Schedule debounced DO Alarm to compact & publish filter to DirectoryDO -> KV
    if (insertedQuads > 0) {
      await this.ctx.storage.setAlarm(Date.now() + ALARM_DEBOUNCE_MS);
    }

    return {
      accepted: true,
      batchId,
      insertedQuads,
      newEntitiesIndexed,
      filterEpoch,
      violations: [],
    };
  }

  async retractBatch(batchId: string): Promise<{ deletedQuads: number; filterEpoch: number }> {
    await this.maybeApplyChaos("write");
    const { logicalId } = this.getIdentity();
    const graphIri = `urn:tanis:cell:${logicalId}:batch:${batchId}`;

    const rows = this.ctx.storage.sql
      .exec<QuadRow>("SELECT s, p, o, o_type, g FROM quads WHERE g = ?", graphIri)
      .toArray();

    if (rows.length === 0) {
      return {
        deletedQuads: 0,
        filterEpoch: Number(this.getState("filter_epoch") ?? "0"),
      };
    }

    const pepper = this.env.BLOOM_PEPPER || "tanis-dev-pepper-v1";
    const uniqueIris = new Set<string>();
    for (const r of rows) {
      if (shouldIndexInBloom(r.s)) uniqueIris.add(r.s);
      if (r.o_type === "iri" && shouldIndexInBloom(r.o)) uniqueIris.add(r.o);
    }
    const hashedMap = new Map<string, { hashHex: string; indices: number[] }>();
    for (const iri of uniqueIris) {
      hashedMap.set(iri, await hashEntity(iri, pepper, DEFAULT_BLOOM_M, DEFAULT_BLOOM_K));
    }

    // Synchronous SQLite retraction + CBF decrement on 1 -> 0
    const cbf = this.loadCbf();
    this.ctx.storage.sql.exec("DELETE FROM quads WHERE g = ?", graphIri);

    for (const r of rows) {
      const entityIris: string[] = [];
      if (hashedMap.has(r.s)) entityIris.push(r.s);
      if (r.o_type === "iri" && hashedMap.has(r.o) && r.o !== r.s) entityIris.push(r.o);

      for (const iri of entityIris) {
        const hashed = hashedMap.get(iri)!;
        const refRow = this.ctx.storage.sql
          .exec<{ ref_count: number }>(
            "SELECT ref_count FROM entity_refs WHERE entity_hash = ?",
            hashed.hashHex
          )
          .toArray()[0];

        if (!refRow) continue;
        if (refRow.ref_count <= 1) {
          this.ctx.storage.sql.exec(
            "DELETE FROM entity_refs WHERE entity_hash = ?",
            hashed.hashHex
          );
          cbf.decrement(hashed.indices);
        } else {
          this.ctx.storage.sql.exec(
            "UPDATE entity_refs SET ref_count = ref_count - 1 WHERE entity_hash = ?",
            hashed.hashHex
          );
        }
      }
    }

    const filterEpoch = Number(this.getState("filter_epoch") ?? "0") + 1;
    this.setState("cbf_b64", cbf.toBase64());
    this.setState("filter_epoch", String(filterEpoch));
    this.setState("filter_dirty", "1");

    await this.ctx.storage.setAlarm(Date.now() + ALARM_DEBOUNCE_MS);
    return { deletedQuads: rows.length, filterEpoch };
  }

  async queryEntities(
    seedIris: string[],
    allowedPredicates?: string[]
  ): Promise<CellQueryResult> {
    const t0 = Date.now();
    await this.maybeApplyChaos("read");

    const { logicalId, physicalName } = this.getIdentity();
    if (seedIris.length === 0) {
      return {
        logicalId,
        physicalName,
        quads: [],
        discoveredBridges: [],
        durationMs: Date.now() - t0,
      };
    }

    const predFilter =
      allowedPredicates && allowedPredicates.length > 0 ? new Set(allowedPredicates) : null;

    const collected = new Map<string, Quad>();
    const addRow = (r: QuadRow) => {
      if (predFilter && !predFilter.has(r.p)) return;
      const key = `${r.s}|${r.p}|${r.o}|${r.g}`;
      if (!collected.has(key)) {
        collected.set(key, {
          s: r.s,
          p: r.p,
          o: r.o,
          oType: r.o_type as "iri" | "literal",
          g: r.g,
        });
      }
    };

    const fetchAdjacent = (iris: string[]) => {
      if (iris.length === 0) return;
      const placeholders = iris.map(() => "?").join(",");
      const bySubj = this.ctx.storage.sql
        .exec<QuadRow>(
          `SELECT s, p, o, o_type, g FROM quads WHERE s IN (${placeholders})`,
          ...iris
        )
        .toArray();
      const byObj = this.ctx.storage.sql
        .exec<QuadRow>(
          `SELECT s, p, o, o_type, g FROM quads WHERE o_type = 'iri' AND o IN (${placeholders})`,
          ...iris
        )
        .toArray();

      for (const r of bySubj) addRow(r);
      for (const r of byObj) addRow(r);
    };

    // Pass 1: Fetch direct triples touching any seed IRI
    fetchAdjacent(seedIris);

    // Pass 2: Local structural expansion — expand newly discovered local Accounts, Transfers, Alerts,
    // and ShellCompanies so one cell RPC returns a complete local neighborhood (including transfer amounts & alerts)
    const seedSet = new Set(seedIris);
    const localExpand = new Set<string>();
    for (const q of collected.values()) {
      if (!seedSet.has(q.s) && (q.s.startsWith("urn:tanis:account:") || q.s.startsWith("urn:tanis:tx:") || q.s.startsWith("urn:tanis:org:") || q.s.startsWith("urn:tanis:alert:"))) {
        localExpand.add(q.s);
      }
      if (
        q.oType === "iri" &&
        !seedSet.has(q.o) &&
        (q.o.startsWith("urn:tanis:account:") ||
          q.o.startsWith("urn:tanis:tx:") ||
          q.o.startsWith("urn:tanis:org:") ||
          q.o.startsWith("urn:tanis:alert:") ||
          q.p === AML.flaggedBy)
      ) {
        localExpand.add(q.o);
      }
    }

    if (localExpand.size > 0) {
      fetchAdjacent(Array.from(localExpand));
    }

    // Pass 3: Pull metadata (amount, timestamp, alerts, external refs) for any Transfer/Account found in Pass 2
    const txAndAlertExpand = new Set<string>();
    for (const q of collected.values()) {
      if (
        (q.s.startsWith("urn:tanis:tx:") || q.s.startsWith("urn:tanis:alert:")) &&
        !localExpand.has(q.s) &&
        !seedSet.has(q.s)
      ) {
        txAndAlertExpand.add(q.s);
      }
      if (
        q.oType === "iri" &&
        (q.o.startsWith("urn:tanis:alert:") || q.o.startsWith("urn:tanis:tx:")) &&
        !localExpand.has(q.o) &&
        !seedSet.has(q.o)
      ) {
        txAndAlertExpand.add(q.o);
      }
    }
    if (txAndAlertExpand.size > 0) {
      fetchAdjacent(Array.from(txAndAlertExpand));
    }

    // Extract cross-cell bridge IRIs (excluding original seeds) for Hop 2 Bloom probing
    const bridges = new Set<string>();
    for (const q of collected.values()) {
      if (isCrossCellBridge(q.s) && !seedSet.has(q.s)) bridges.add(q.s);
      if (q.oType === "iri" && isCrossCellBridge(q.o) && !seedSet.has(q.o)) bridges.add(q.o);
    }

    return {
      logicalId,
      physicalName,
      quads: Array.from(collected.values()),
      discoveredBridges: Array.from(bridges),
      durationMs: Date.now() - t0,
    };
  }

  async exportSnapshot(): Promise<CellSnapshot> {
    const { logicalId, physicalName, generation } = this.getIdentity();
    const rows = this.ctx.storage.sql
      .exec<QuadRow>(
        "SELECT s, p, o, o_type, g FROM quads ORDER BY s ASC, p ASC, o ASC, g ASC"
      )
      .toArray();

    const quads: Quad[] = rows.map((r) => ({
      s: r.s,
      p: r.p,
      o: r.o,
      oType: r.o_type as "iri" | "literal",
      g: r.g,
    }));

    const canonicalJson = JSON.stringify(quads);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson));
    const checksumSha256 = bytesToHex(new Uint8Array(digest));

    return {
      logicalId,
      sourcePhysicalName: physicalName,
      generation,
      quads,
      checksumSha256,
      exportedAt: Date.now(),
    };
  }

  async importSnapshot(
    snapshot: CellSnapshot,
    targetLogicalId: string,
    targetPhysicalName: string,
    newGeneration: number
  ): Promise<{
    importedQuads: number;
    entityCount: number;
    checksumVerified: boolean;
    filterEpoch: number;
    bloomB64: string;
  }> {
    // Verify SHA-256 integrity before touching local storage
    const canonicalJson = JSON.stringify(snapshot.quads);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson));
    const computed = bytesToHex(new Uint8Array(digest));
    if (computed !== snapshot.checksumSha256) {
      throw new Error(
        `SNAPSHOT_CHECKSUM_MISMATCH: expected ${snapshot.checksumSha256}, got ${computed}`
      );
    }

    // Pre-hash all Bloom-indexed entities before synchronous SQLite import
    const pepper = this.env.BLOOM_PEPPER || "tanis-dev-pepper-v1";
    const uniqueIris = new Set<string>();
    for (const q of snapshot.quads) {
      if (shouldIndexInBloom(q.s)) uniqueIris.add(q.s);
      if (q.oType === "iri" && shouldIndexInBloom(q.o)) uniqueIris.add(q.o);
    }
    const hashedMap = new Map<string, { hashHex: string; indices: number[] }>();
    for (const iri of uniqueIris) {
      hashedMap.set(iri, await hashEntity(iri, pepper, DEFAULT_BLOOM_M, DEFAULT_BLOOM_K));
    }

    // Atomic rebuild inside fresh generation DO
    this.ctx.storage.sql.exec("DELETE FROM quads");
    this.ctx.storage.sql.exec("DELETE FROM entity_refs");

    const now = Date.now();
    const cbf = new CountingBloomFilter(DEFAULT_BLOOM_M, DEFAULT_BLOOM_K);
    const refCounts = new Map<string, { iri: string; count: number; indices: number[] }>();

    for (const q of snapshot.quads) {
      this.ctx.storage.sql.exec(
        "INSERT OR IGNORE INTO quads (s, p, o, o_type, g, ingested_at) VALUES (?, ?, ?, ?, ?, ?)",
        q.s,
        q.p,
        q.o,
        q.oType,
        q.g,
        now
      );

      const entityIris: string[] = [];
      if (hashedMap.has(q.s)) entityIris.push(q.s);
      if (q.oType === "iri" && hashedMap.has(q.o) && q.o !== q.s) entityIris.push(q.o);

      for (const iri of entityIris) {
        const h = hashedMap.get(iri)!;
        const existing = refCounts.get(h.hashHex);
        if (!existing) {
          refCounts.set(h.hashHex, { iri, count: 1, indices: h.indices });
          cbf.increment(h.indices);
        } else {
          existing.count += 1;
        }
      }
    }

    for (const [hashHex, entry] of refCounts.entries()) {
      this.ctx.storage.sql.exec(
        "INSERT INTO entity_refs (entity_hash, iri, ref_count) VALUES (?, ?, ?)",
        hashHex,
        entry.iri,
        entry.count
      );
    }

    const filterEpoch = 1;
    this.setState("logical_id", targetLogicalId);
    this.setState("physical_name", targetPhysicalName);
    this.setState("generation", String(newGeneration));
    this.setState("status", "HEALTHY");
    this.setState("cbf_b64", cbf.toBase64());
    this.setState("filter_epoch", String(filterEpoch));
    this.setState("filter_dirty", "0");

    return {
      importedQuads: snapshot.quads.length,
      entityCount: refCounts.size,
      checksumVerified: true,
      filterEpoch,
      bloomB64: cbf.toCompactBitsetBase64(),
    };
  }

  async flushFilterNow(): Promise<{ filterEpoch: number; entityCount: number; quadCount: number }> {
    const { logicalId, physicalName, generation } = this.getIdentity();
    if (logicalId === "unknown") {
      return { filterEpoch: 0, entityCount: 0, quadCount: 0 };
    }

    const cbf = this.loadCbf();
    const quadCount = this.ctx.storage.sql
      .exec<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM quads")
      .one().cnt;
    const entityCount = this.ctx.storage.sql
      .exec<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM entity_refs")
      .one().cnt;
    const filterEpoch = Number(this.getState("filter_epoch") ?? "0");

    const dirStub = this.env.DIRECTORY_DO.getByName("global-directory");
    await dirStub.publishCellFilter({
      logicalId,
      physicalName,
      generation,
      filterEpoch,
      bloomB64: cbf.toCompactBitsetBase64(),
      bloomM: DEFAULT_BLOOM_M,
      bloomK: DEFAULT_BLOOM_K,
      entityCount,
      quadCount,
    });

    this.setState("filter_dirty", "0");
    return { filterEpoch, entityCount, quadCount };
  }

  async alarm(): Promise<void> {
    if (this.getState("filter_dirty") === "1") {
      await this.flushFilterNow();
    }
  }

  async getStats(logicalId?: string, physicalName?: string, generation?: number): Promise<CellStats> {
    if (logicalId && physicalName && generation && this.getState("logical_id") === null) {
      await this.initialize(logicalId, physicalName, generation);
    }
    const id = this.getIdentity();
    const quadCount = this.ctx.storage.sql
      .exec<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM quads")
      .one().cnt;
    const entityCount = this.ctx.storage.sql
      .exec<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM entity_refs")
      .one().cnt;
    const cbf = this.loadCbf();

    return {
      logicalId: id.logicalId,
      physicalName: id.physicalName,
      generation: id.generation,
      status: this.getStatus(),
      quadCount,
      entityCount,
      filterEpoch: Number(this.getState("filter_epoch") ?? "0"),
      filterDirty: this.getState("filter_dirty") === "1",
      bloomFillRatio: cbf.fillRatio(),
      estimatedFpr: cbf.estimatedFpr(entityCount),
      chaos: this.getChaos(),
    };
  }
}
