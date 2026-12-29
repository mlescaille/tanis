import { z } from "zod";
import { base64ToBytes, DEFAULT_BLOOM_K, DEFAULT_BLOOM_M, hashEntity, testBitset } from "./bloom";
import { planInvestigation, resolveGeminiModel, synthesizeBrief } from "./copilot";
import { buildQuickDemoDataset } from "./demo-seed";
import { DirectoryDO, ROUTING_MANIFEST_KV_KEY } from "./directory-do";
import { parseNQuads } from "./ontology";
import { RegionCellDO } from "./region-cell-do";
import type {
  CellDirectoryEntry,
  CellQueryResult,
  CellStatus,
  Env,
  FederatedQueryRequest,
  FederatedQueryResponse,
  HopTrace,
  Quad,
  RoutingManifest,
} from "./types";

export { DirectoryDO, RegionCellDO };

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

async function readJsonBody(
  request: Request
): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return { ok: false, response: json({ error: "Failed to read request body" }, 400) };
  }
  if (!raw.trim()) {
    return { ok: false, response: json({ error: "Request body is required" }, 400) };
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, response: json({ error: "Request body must be a JSON object" }, 400) };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, response: json({ error: "Malformed JSON request body" }, 400) };
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`TIMEOUT:${label}`)), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function loadRoutingManifest(
  env: Env,
  consistency: "fast" | "strict"
): Promise<{ manifest: RoutingManifest; source: "kv" | "directory-do"; durationMs: number }> {
  const t0 = Date.now();
  if (consistency === "fast") {
    const cached = await env.ROUTING_KV.get(ROUTING_MANIFEST_KV_KEY);
    if (cached) {
      return {
        manifest: JSON.parse(cached) as RoutingManifest,
        source: "kv",
        durationMs: Date.now() - t0,
      };
    }
  }
  const dirStub = env.DIRECTORY_DO.getByName("global-directory");
  const manifest = await dirStub.getManifest();
  return {
    manifest,
    source: "directory-do",
    durationMs: Date.now() - t0,
  };
}

/**
 * Core federated multi-hop query planner supporting both Bloom-routed and Naive fan-out modes.
 */
async function executeFederatedQuery(
  env: Env,
  req: FederatedQueryRequest
): Promise<FederatedQueryResponse> {
  const tTotal0 = Date.now();
  const mode = req.mode ?? "bloom";
  const consistency = req.consistency ?? "fast";
  const maxHops = req.maxHops ?? 2;
  const timeoutMs = req.timeoutMs ?? 1500;
  const pepper = env.BLOOM_PEPPER || "tanis-dev-pepper-v1";

  const { manifest, source: manifestSource, durationMs: manifestMs } = await loadRoutingManifest(
    env,
    consistency
  );

  // Decode each cell's 1-bit Bloom bitset once per query
  const decodedFilters = new Map<string, { cell: CellDirectoryEntry; bitset: Uint8Array }>();
  for (const cell of manifest.cells) {
    decodedFilters.set(cell.logicalId, {
      cell,
      bitset: base64ToBytes(cell.bloomB64),
    });
  }

  const allQuads = new Map<string, Quad>();
  const hopTraces: HopTrace[] = [];
  const allMatchedCells = new Set<string>();
  const allQueriedCells = new Set<string>();
  const allUnavailableCells = new Set<string>();
  let totalFalsePositives = 0;
  let bloomProbeMs = 0;
  let scatterGatherMs = 0;

  let currentSeeds = Array.from(new Set(req.seeds));
  const seenSeeds = new Set<string>(currentSeeds);

  for (let hop = 1; hop <= maxHops; hop++) {
    if (currentSeeds.length === 0) break;

    const tProbe0 = performance.now();
    const seedHashes = await Promise.all(
      currentSeeds.map((iri) => hashEntity(iri, pepper, DEFAULT_BLOOM_M, DEFAULT_BLOOM_K))
    );

    const matched: CellDirectoryEntry[] = [];
    const pruned: string[] = [];

    for (const { cell, bitset } of decodedFilters.values()) {
      if (mode === "naive") {
        matched.push(cell);
        continue;
      }

      // Cell matches if ANY seed in this hop tests positive in its Bloom filter
      const hit = seedHashes.some((sh) => testBitset(bitset, sh.indices));
      if (hit) {
        matched.push(cell);
      } else {
        pruned.push(cell.logicalId);
      }
    }
    bloomProbeMs += performance.now() - tProbe0;

    const hopQueried: string[] = [];
    const hopUnavailable: string[] = [];
    const hopFalsePositives: string[] = [];
    const nextHopSeeds = new Set<string>();
    let hopQuadsCount = 0;

    const runnable: CellDirectoryEntry[] = [];
    for (const cell of matched) {
      allMatchedCells.add(cell.logicalId);
      if (cell.status === "QUARANTINED") {
        hopUnavailable.push(cell.logicalId);
        allUnavailableCells.add(cell.logicalId);
      } else {
        runnable.push(cell);
      }
    }

    const tScatter0 = Date.now();
    const settled = await Promise.allSettled(
      runnable.map(async (cell): Promise<{ cell: CellDirectoryEntry; result: CellQueryResult }> => {
        hopQueried.push(cell.logicalId);
        allQueriedCells.add(cell.logicalId);
        const stub = env.REGION_CELL_DO.getByName(cell.physicalName);
        const result = await withTimeout(
          stub.queryEntities(currentSeeds, req.allowedPredicates),
          timeoutMs,
          cell.logicalId
        );
        return { cell, result };
      })
    );
    scatterGatherMs += Date.now() - tScatter0;

    for (let i = 0; i < settled.length; i++) {
      const outcome = settled[i]!;
      const cell = runnable[i]!;
      if (outcome.status === "rejected") {
        hopUnavailable.push(cell.logicalId);
        allUnavailableCells.add(cell.logicalId);
        continue;
      }

      const { result } = outcome.value;
      if (result.quads.length === 0) {
        // In Bloom mode, a matched cell that returned 0 quads is a genuine Bloom false positive
        if (mode === "bloom") {
          hopFalsePositives.push(cell.logicalId);
          totalFalsePositives += 1;
        }
      } else {
        hopQuadsCount += result.quads.length;
        for (const q of result.quads) {
          allQuads.set(`${q.s}|${q.p}|${q.o}|${q.g}`, q);
        }
        for (const bridge of result.discoveredBridges) {
          if (!seenSeeds.has(bridge)) {
            seenSeeds.add(bridge);
            nextHopSeeds.add(bridge);
          }
        }
      }
    }

    hopTraces.push({
      hop,
      seeds: currentSeeds,
      cellsMatchedByBloom: matched.map((c) => c.logicalId),
      cellsQueried: hopQueried,
      cellsPruned: pruned,
      cellsUnavailable: hopUnavailable,
      falsePositiveCells: hopFalsePositives,
      quadsReturned: hopQuadsCount,
    });

    currentSeeds = Array.from(nextHopSeeds);
  }

  const cellsTotal = manifest.cells.length;
  const cellsMatchedCount = allMatchedCells.size;

  return {
    seeds: req.seeds,
    quads: Array.from(allQuads.values()),
    telemetry: {
      mode,
      consistency,
      manifestSource,
      hopsExecuted: hopTraces.length,
      cellsTotal,
      cellsMatchedByBloom: cellsMatchedCount,
      cellsPruned: Math.max(0, cellsTotal - cellsMatchedCount),
      cellsQueried: allQueriedCells.size,
      cellsUnavailable: Array.from(allUnavailableCells),
      falsePositives: totalFalsePositives,
      partial: allUnavailableCells.size > 0,
      hopTraces,
      latencyMs: {
        manifest: manifestMs,
        bloomProbe: Number(bloomProbeMs.toFixed(2)),
        scatterGather: scatterGatherMs,
        total: Date.now() - tTotal0,
      },
    },
  };
}

const QueryBodySchema = z.object({
  seeds: z.array(z.string().trim().min(1).max(256)).min(1).max(20),
  maxHops: z.union([z.literal(1), z.literal(2)]).optional(),
  consistency: z.enum(["fast", "strict"]).optional(),
  mode: z.enum(["bloom", "naive"]).optional(),
  timeoutMs: z.number().int().min(100).max(15000).optional(),
  allowedPredicates: z.array(z.string().min(1)).max(32).optional(),
});

const CopilotBodySchema = z.object({
  question: z.string().trim().min(1, "Field 'question' is required.").max(1000, "Question must be 1000 characters or fewer."),
  consistency: z.enum(["fast", "strict"]).optional(),
  mode: z.enum(["bloom", "naive"]).optional(),
});

const ChaosBodySchema = z.object({
  latencyMs: z.number().int().min(0).max(10000).optional(),
  errorRate: z.number().min(0).max(1).optional(),
  poisonWrites: z.boolean().optional(),
  status: z.enum(["HEALTHY", "DEGRADED", "QUARANTINED"]).optional(),
});

const IngestJsonSchema = z.object({
  batchId: z.string().min(1).default(() => `b-${crypto.randomUUID().slice(0, 8)}`),
  quads: z.array(
    z.object({
      s: z.string(),
      p: z.string(),
      o: z.string(),
      oType: z.enum(["iri", "literal"]).default("iri"),
      g: z.string().default(""),
    })
  ),
  flushNow: z.boolean().optional(),
});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // GET /api/health
      if (request.method === "GET" && path === "/api/health") {
        return json({
          service: "tanis-edge-api",
          ontologyVersion: env.ONTOLOGY_VERSION || "1.0.0",
          geminiEnabled: Boolean(env.GEMINI_API_KEY),
          geminiModel: resolveGeminiModel(env),
          timestamp: Date.now(),
        });
      }

      // GET /api/cells — Directory manifest + live per-cell stats
      if (request.method === "GET" && path === "/api/cells") {
        const consistency = url.searchParams.get("consistency") === "strict" ? "strict" : "fast";
        const { manifest, source } = await loadRoutingManifest(env, consistency);

        const enriched = await Promise.all(
          manifest.cells.map(async (entry) => {
            const stub = env.REGION_CELL_DO.getByName(entry.physicalName);
            const stats = await stub.getStats(entry.logicalId, entry.physicalName, entry.generation);
            return {
              ...entry,
              stats,
            };
          })
        );

        return json({
          manifestVersion: manifest.version,
          manifestSource: source,
          generatedAt: manifest.generatedAt,
          cells: enriched,
        });
      }

      // POST /api/cells/:logicalId/ingest (JSON or application/n-quads)
      const ingestMatch = /^\/api\/cells\/([a-z0-9-]+)\/ingest$/.exec(path);
      if (request.method === "POST" && ingestMatch) {
        const logicalId = ingestMatch[1]!;
        const dirStub = env.DIRECTORY_DO.getByName("global-directory");
        const entry = await dirStub.getCell(logicalId);
        if (!entry) return json({ error: `Unknown cell: ${logicalId}` }, 404);
        if (entry.status === "QUARANTINED") {
          return json({ error: `Cell '${logicalId}' is quarantined`, code: "CELL_QUARANTINED" }, 503);
        }

        const contentType = request.headers.get("content-type") ?? "";
        let batchId: string;
        let quads: Quad[];
        let flushNow = url.searchParams.get("flush") === "true";

        if (contentType.includes("application/n-quads") || contentType.includes("text/plain")) {
          batchId = url.searchParams.get("batchId") ?? `nq-${crypto.randomUUID().slice(0, 8)}`;
          const raw = await request.text();
          if (!raw.trim()) {
            return json({ error: "Empty N-Quads payload" }, 400);
          }
          quads = parseNQuads(raw, `urn:tanis:cell:${logicalId}:batch:${batchId}`);
          if (quads.length === 0) {
            return json({ error: "No valid N-Quads lines found in payload" }, 400);
          }
        } else {
          const bodyRes = await readJsonBody(request);
          if (!bodyRes.ok) return bodyRes.response;
          const parsed = IngestJsonSchema.safeParse(bodyRes.value);
          if (!parsed.success) {
            return json({ error: "Invalid ingest payload", details: parsed.error.flatten() }, 400);
          }
          if (parsed.data.quads.length === 0) {
            return json({ error: "Ingest payload must contain at least one quad" }, 400);
          }
          batchId = parsed.data.batchId;
          quads = parsed.data.quads;
          flushNow = flushNow || Boolean(parsed.data.flushNow);
        }

        const cellStub = env.REGION_CELL_DO.getByName(entry.physicalName);
        const result = await cellStub.ingestQuads(
          entry.logicalId,
          entry.physicalName,
          entry.generation,
          batchId,
          quads
        );

        if (result.accepted && flushNow) {
          await cellStub.flushFilterNow();
        }

        return json(result, result.accepted ? 200 : 422);
      }

      // DELETE /api/cells/:logicalId/batches/:batchId
      const retractMatch = /^\/api\/cells\/([a-z0-9-]+)\/batches\/([^/]+)$/.exec(path);
      if (request.method === "DELETE" && retractMatch) {
        const logicalId = retractMatch[1]!;
        let batchId: string;
        try {
          batchId = decodeURIComponent(retractMatch[2]!);
        } catch {
          return json({ error: "Invalid batchId encoding" }, 400);
        }
        const dirStub = env.DIRECTORY_DO.getByName("global-directory");
        const entry = await dirStub.getCell(logicalId);
        if (!entry) return json({ error: `Unknown cell: ${logicalId}` }, 404);

        const cellStub = env.REGION_CELL_DO.getByName(entry.physicalName);
        const res = await cellStub.retractBatch(batchId);
        if (url.searchParams.get("flush") === "true") {
          await cellStub.flushFilterNow();
        }
        return json({ logicalId, batchId, ...res });
      }

      // POST /api/cells/:logicalId/chaos
      const chaosMatch = /^\/api\/cells\/([a-z0-9-]+)\/chaos$/.exec(path);
      if (request.method === "POST" && chaosMatch) {
        const logicalId = chaosMatch[1]!;
        const bodyRes = await readJsonBody(request);
        if (!bodyRes.ok) return bodyRes.response;
        const parsed = ChaosBodySchema.safeParse(bodyRes.value);
        if (!parsed.success) {
          return json({ error: "Invalid chaos config", details: parsed.error.flatten() }, 400);
        }

        const dirStub = env.DIRECTORY_DO.getByName("global-directory");
        const entry = await dirStub.getCell(logicalId);
        if (!entry) return json({ error: `Unknown cell: ${logicalId}` }, 404);

        const cellStub = env.REGION_CELL_DO.getByName(entry.physicalName);
        await cellStub.initialize(entry.logicalId, entry.physicalName, entry.generation);

        const { status, ...chaosPatch } = parsed.data;
        const updatedChaos = await cellStub.setChaosConfig(chaosPatch);

        let updatedEntry = entry;
        if (status) {
          await cellStub.setStatus(status as CellStatus);
          updatedEntry = await dirStub.updateCellStatus(logicalId, status as CellStatus);
        }

        return json({
          logicalId,
          status: updatedEntry.status,
          chaos: updatedChaos,
        });
      }

      // POST /api/cells/:logicalId/flush
      const flushMatch = /^\/api\/cells\/([a-z0-9-]+)\/flush$/.exec(path);
      if (request.method === "POST" && flushMatch) {
        const logicalId = flushMatch[1]!;
        const dirStub = env.DIRECTORY_DO.getByName("global-directory");
        const entry = await dirStub.getCell(logicalId);
        if (!entry) return json({ error: `Unknown cell: ${logicalId}` }, 404);

        const cellStub = env.REGION_CELL_DO.getByName(entry.physicalName);
        await cellStub.initialize(entry.logicalId, entry.physicalName, entry.generation);
        const res = await cellStub.flushFilterNow();
        return json({ logicalId, flushed: true, ...res });
      }

      // POST /api/cells/:logicalId/evacuate — Live zero-loss cell evacuation genN -> genN+1
      const evacuateMatch = /^\/api\/cells\/([a-z0-9-]+)\/evacuate$/.exec(path);
      if (request.method === "POST" && evacuateMatch) {
        const logicalId = evacuateMatch[1]!;
        const t0 = Date.now();
        const dirStub = env.DIRECTORY_DO.getByName("global-directory");
        const entry = await dirStub.getCell(logicalId);
        if (!entry) return json({ error: `Unknown cell: ${logicalId}` }, 404);

        const oldPhysical = entry.physicalName;
        const newGeneration = entry.generation + 1;
        const newPhysical = `${logicalId}:gen${newGeneration}`;

        const oldStub = env.REGION_CELL_DO.getByName(oldPhysical);
        await oldStub.initialize(logicalId, oldPhysical, entry.generation);

        // 1. Mark source cell EVACUATING (read-only drain)
        await oldStub.setStatus("EVACUATING");
        await dirStub.updateCellStatus(logicalId, "EVACUATING");

        // 2. Export canonical N-Quads snapshot + SHA-256 checksum
        const snapshot = await oldStub.exportSnapshot();

        // 3. Import into fresh target generation DO + verify checksum + rebuild CBF
        const newStub = env.REGION_CELL_DO.getByName(newPhysical);
        const imported = await newStub.importSnapshot(
          snapshot,
          logicalId,
          newPhysical,
          newGeneration
        );

        // 4. Atomic directory pointer swap + KV manifest update
        const swapped = await dirStub.swapCellGeneration(
          logicalId,
          newPhysical,
          newGeneration,
          imported.bloomB64,
          imported.entityCount,
          imported.importedQuads,
          imported.filterEpoch
        );

        return json({
          evacuated: true,
          logicalId,
          fromPhysicalName: oldPhysical,
          toPhysicalName: newPhysical,
          generation: newGeneration,
          quadsMigrated: imported.importedQuads,
          entitiesReindexed: imported.entityCount,
          checksumSha256: snapshot.checksumSha256,
          checksumVerified: imported.checksumVerified,
          durationMs: Date.now() - t0,
          directoryEntry: swapped,
        });
      }

      // POST /api/query — Federated Bloom-routed or Naive fan-out query
      if (request.method === "POST" && path === "/api/query") {
        const bodyRes = await readJsonBody(request);
        if (!bodyRes.ok) return bodyRes.response;
        const parsed = QueryBodySchema.safeParse(bodyRes.value);
        if (!parsed.success) {
          return json({ error: "Invalid query payload", details: parsed.error.flatten() }, 400);
        }
        const result = await executeFederatedQuery(env, parsed.data);
        return json(result);
      }

      // POST /api/copilot/investigate — AI Investigator Copilot
      if (request.method === "POST" && path === "/api/copilot/investigate") {
        const bodyRes = await readJsonBody(request);
        if (!bodyRes.ok) return bodyRes.response;
        const parsed = CopilotBodySchema.safeParse(bodyRes.value);
        if (!parsed.success) {
          const msg = parsed.error.issues[0]?.message ?? "Invalid copilot payload";
          return json({ error: msg, details: parsed.error.flatten() }, 400);
        }

        const { question, consistency, mode } = parsed.data;
        const { plan } = await planInvestigation(question, env);
        const queryResult: FederatedQueryResponse =
          plan.seeds.length === 0
            ? {
                seeds: [],
                quads: [],
                telemetry: {
                  mode: mode ?? "bloom",
                  consistency: consistency ?? "fast",
                  manifestSource: consistency === "strict" ? "directory-do" : "kv",
                  hopsExecuted: 0,
                  cellsTotal: 12,
                  cellsMatchedByBloom: 0,
                  cellsPruned: 12,
                  cellsQueried: 0,
                  cellsUnavailable: [],
                  falsePositives: 0,
                  partial: false,
                  hopTraces: [],
                  latencyMs: { manifest: 0, bloomProbe: 0, scatterGather: 0, total: 0 },
                },
              }
            : await executeFederatedQuery(env, {
                seeds: plan.seeds,
                maxHops: plan.maxHops,
                consistency: consistency ?? "fast",
                mode: mode ?? "bloom",
              });

        const brief = await synthesizeBrief(question, plan, queryResult, env);
        return json(brief);
      }

      // POST /api/demo/seed — Built-in 1-click 12-cell + 3 fraud-rings seeder
      if (request.method === "POST" && path === "/api/demo/seed") {
        const dirStub = env.DIRECTORY_DO.getByName("global-directory");
        const manifest = await dirStub.getManifest();
        const dataset = buildQuickDemoDataset();

        const summary: Array<{ cell: string; insertedQuads: number; newEntities: number }> = [];
        for (const entry of manifest.cells) {
          const quads = dataset.get(entry.logicalId) ?? [];
          if (quads.length === 0) continue;
          const cellStub = env.REGION_CELL_DO.getByName(entry.physicalName);
          // Reset chaos/quarantine before seeding if needed
          await cellStub.initialize(entry.logicalId, entry.physicalName, entry.generation);
          await cellStub.setStatus("HEALTHY");
          await cellStub.setChaosConfig({ latencyMs: 0, errorRate: 0, poisonWrites: false });
          await dirStub.updateCellStatus(entry.logicalId, "HEALTHY");

          const res = await cellStub.ingestQuads(
            entry.logicalId,
            entry.physicalName,
            entry.generation,
            "demo-seed-v1",
            quads
          );
          await cellStub.flushFilterNow();
          summary.push({
            cell: entry.logicalId,
            insertedQuads: res.insertedQuads,
            newEntities: res.newEntitiesIndexed,
          });
        }

        return json({
          seeded: true,
          cellsSeeded: summary.length,
          totalQuadsInserted: summary.reduce((a, b) => a + b.insertedQuads, 0),
          summary,
        });
      }

      return json({ error: "Not found", path }, 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return json({ error: message }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
