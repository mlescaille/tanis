import { DurableObject } from "cloudflare:workers";
import { DEFAULT_BLOOM_K, DEFAULT_BLOOM_M, emptyBitsetBase64 } from "./bloom";
import {
  DEFAULT_REGIONAL_CELLS,
  type CellDirectoryEntry,
  type CellStatus,
  type Env,
  type RoutingManifest,
} from "./types";

export const ROUTING_MANIFEST_KV_KEY = "routing:manifest";

type CellRow = {
  logical_id: string;
  label: string;
  region_group: string;
  physical_name: string;
  generation: number;
  status: string;
  filter_epoch: number;
  bloom_b64: string;
  bloom_m: number;
  bloom_k: number;
  entity_count: number;
  quad_count: number;
  updated_at: number;
};

export class DirectoryDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS cells (
          logical_id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          region_group TEXT NOT NULL,
          physical_name TEXT NOT NULL,
          generation INTEGER NOT NULL,
          status TEXT NOT NULL,
          filter_epoch INTEGER NOT NULL,
          bloom_b64 TEXT NOT NULL,
          bloom_m INTEGER NOT NULL,
          bloom_k INTEGER NOT NULL,
          entity_count INTEGER NOT NULL,
          quad_count INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS directory_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);
      this.ensureDefaultCellsInitialized();
    });
  }

  private ensureDefaultCellsInitialized(): void {
    const countRow = this.ctx.storage.sql
      .exec<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM cells")
      .one();
    if (countRow.cnt > 0) return;

    const now = Date.now();
    const emptyB64 = emptyBitsetBase64(DEFAULT_BLOOM_M);
    for (const spec of DEFAULT_REGIONAL_CELLS) {
      this.ctx.storage.sql.exec(
        `INSERT INTO cells (
          logical_id, label, region_group, physical_name, generation, status,
          filter_epoch, bloom_b64, bloom_m, bloom_k, entity_count, quad_count, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        spec.logicalId,
        spec.label,
        spec.regionGroup,
        `${spec.logicalId}:gen1`,
        1,
        "HEALTHY",
        0,
        emptyB64,
        DEFAULT_BLOOM_M,
        DEFAULT_BLOOM_K,
        0,
        0,
        now
      );
    }
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO directory_meta (key, value) VALUES ('manifest_version', '1')"
    );
  }

  private mapRow(row: CellRow): CellDirectoryEntry {
    return {
      logicalId: row.logical_id,
      label: row.label,
      regionGroup: row.region_group,
      physicalName: row.physical_name,
      generation: row.generation,
      status: row.status as CellStatus,
      filterEpoch: row.filter_epoch,
      bloomB64: row.bloom_b64,
      bloomM: row.bloom_m,
      bloomK: row.bloom_k,
      entityCount: row.entity_count,
      quadCount: row.quad_count,
      updatedAt: row.updated_at,
    };
  }

  private bumpManifestVersion(): number {
    const existing = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM directory_meta WHERE key = 'manifest_version'")
      .toArray()[0];
    const next = (existing ? Number(existing.value) : 0) + 1;
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO directory_meta (key, value) VALUES ('manifest_version', ?)",
      String(next)
    );
    return next;
  }

  private buildManifest(): RoutingManifest {
    const versionRow = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM directory_meta WHERE key = 'manifest_version'")
      .toArray()[0];
    const rows = this.ctx.storage.sql
      .exec<CellRow>("SELECT * FROM cells ORDER BY logical_id ASC")
      .toArray();

    return {
      version: versionRow ? Number(versionRow.value) : 1,
      generatedAt: Date.now(),
      cells: rows.map((r) => this.mapRow(r)),
    };
  }

  private getMeta(key: string): string | null {
    const row = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM directory_meta WHERE key = ?", key)
      .toArray()[0];
    return row ? row.value : null;
  }

  private setMeta(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO directory_meta (key, value) VALUES (?, ?)",
      key,
      value
    );
  }

  private async publishManifestToKV(manifest: RoutingManifest, fromAlarm = false): Promise<void> {
    let now = Date.now();
    const lastPut = Number(this.getMeta("last_kv_put_ms") ?? "0");
    const elapsed = now - lastPut;

    // Cloudflare KV limits writes to the same key to 1/sec; coalesce bursts via DO Alarm.
    if (elapsed < 1100) {
      if (!fromAlarm) {
        this.setMeta("kv_dirty", "1");
        await this.ctx.storage.setAlarm(Math.max(now + 1200, lastPut + 1250));
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1150 - elapsed));
      now = Date.now();
    }

    this.setMeta("last_kv_put_ms", String(now));
    try {
      await this.env.ROUTING_KV.put(ROUTING_MANIFEST_KV_KEY, JSON.stringify(manifest));
      this.setMeta("kv_dirty", "0");
    } catch {
      // Retry cleanly via alarm if KV returns 429 or transient error
      this.setMeta("kv_dirty", "1");
      await this.ctx.storage.setAlarm(Date.now() + 1500);
    }
  }

  async alarm(): Promise<void> {
    if (this.getMeta("kv_dirty") === "1") {
      const manifest = this.buildManifest();
      await this.publishManifestToKV(manifest, true);
    }
  }

  async getManifest(): Promise<RoutingManifest> {
    const manifest = this.buildManifest();
    // Ensure KV stays warm on initial cold reads without tripping rate limits
    if (!this.getMeta("last_kv_put_ms") || this.getMeta("kv_dirty") === "1") {
      this.ctx.waitUntil(this.publishManifestToKV(manifest));
    }
    return manifest;
  }

  async getCell(logicalId: string): Promise<CellDirectoryEntry | null> {
    const row = this.ctx.storage.sql
      .exec<CellRow>("SELECT * FROM cells WHERE logical_id = ?", logicalId)
      .toArray()[0];
    return row ? this.mapRow(row) : null;
  }

  async publishCellFilter(payload: {
    logicalId: string;
    physicalName: string;
    generation: number;
    filterEpoch: number;
    bloomB64: string;
    bloomM: number;
    bloomK: number;
    entityCount: number;
    quadCount: number;
  }): Promise<{ accepted: boolean; manifestVersion: number }> {
    const current = this.ctx.storage.sql
      .exec<CellRow>("SELECT * FROM cells WHERE logical_id = ?", payload.logicalId)
      .toArray()[0];

    if (!current) {
      throw new Error(`Unknown logical cell: ${payload.logicalId}`);
    }

    // Reject stale out-of-order alarm updates from older generations or epochs
    if (
      payload.generation < current.generation ||
      (payload.generation === current.generation && payload.filterEpoch < current.filter_epoch)
    ) {
      const versionRow = this.ctx.storage.sql
        .exec<{ value: string }>("SELECT value FROM directory_meta WHERE key = 'manifest_version'")
        .toArray()[0];
      return { accepted: false, manifestVersion: versionRow ? Number(versionRow.value) : 1 };
    }

    this.ctx.storage.sql.exec(
      `UPDATE cells SET
        physical_name = ?,
        generation = ?,
        filter_epoch = ?,
        bloom_b64 = ?,
        bloom_m = ?,
        bloom_k = ?,
        entity_count = ?,
        quad_count = ?,
        updated_at = ?
      WHERE logical_id = ?`,
      payload.physicalName,
      payload.generation,
      payload.filterEpoch,
      payload.bloomB64,
      payload.bloomM,
      payload.bloomK,
      payload.entityCount,
      payload.quadCount,
      Date.now(),
      payload.logicalId
    );

    const nextVersion = this.bumpManifestVersion();
    const manifest = this.buildManifest();
    await this.publishManifestToKV(manifest);
    return { accepted: true, manifestVersion: nextVersion };
  }

  async updateCellStatus(logicalId: string, status: CellStatus): Promise<CellDirectoryEntry> {
    const current = this.ctx.storage.sql
      .exec<CellRow>("SELECT * FROM cells WHERE logical_id = ?", logicalId)
      .toArray()[0];
    if (!current) {
      throw new Error(`Unknown logical cell: ${logicalId}`);
    }

    this.ctx.storage.sql.exec(
      "UPDATE cells SET status = ?, updated_at = ? WHERE logical_id = ?",
      status,
      Date.now(),
      logicalId
    );
    this.bumpManifestVersion();
    const manifest = this.buildManifest();
    await this.publishManifestToKV(manifest);

    const updated = this.ctx.storage.sql
      .exec<CellRow>("SELECT * FROM cells WHERE logical_id = ?", logicalId)
      .one();
    return this.mapRow(updated);
  }

  async swapCellGeneration(
    logicalId: string,
    newPhysicalName: string,
    newGeneration: number,
    bloomB64: string,
    entityCount: number,
    quadCount: number,
    filterEpoch: number
  ): Promise<CellDirectoryEntry> {
    const current = this.ctx.storage.sql
      .exec<CellRow>("SELECT * FROM cells WHERE logical_id = ?", logicalId)
      .toArray()[0];
    if (!current) {
      throw new Error(`Unknown logical cell: ${logicalId}`);
    }

    this.ctx.storage.sql.exec(
      `UPDATE cells SET
        physical_name = ?,
        generation = ?,
        status = 'HEALTHY',
        filter_epoch = ?,
        bloom_b64 = ?,
        entity_count = ?,
        quad_count = ?,
        updated_at = ?
      WHERE logical_id = ?`,
      newPhysicalName,
      newGeneration,
      filterEpoch,
      bloomB64,
      entityCount,
      quadCount,
      Date.now(),
      logicalId
    );
    this.bumpManifestVersion();
    const manifest = this.buildManifest();
    await this.publishManifestToKV(manifest);

    const updated = this.ctx.storage.sql
      .exec<CellRow>("SELECT * FROM cells WHERE logical_id = ?", logicalId)
      .one();
    return this.mapRow(updated);
  }
}
