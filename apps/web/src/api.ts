export type CellStatus = "HEALTHY" | "DEGRADED" | "QUARANTINED" | "EVACUATING";

export interface ChaosConfig {
  latencyMs: number;
  errorRate: number;
  poisonWrites: boolean;
}

export interface CellStats {
  logicalId: string;
  physicalName: string;
  generation: number;
  status: CellStatus;
  quadCount: number;
  entityCount: number;
  filterEpoch: number;
  filterDirty: boolean;
  bloomFillRatio: number;
  estimatedFpr: number;
  chaos: ChaosConfig;
}

export interface CellWithStats {
  logicalId: string;
  label: string;
  regionGroup: string;
  physicalName: string;
  generation: number;
  status: CellStatus;
  filterEpoch: number;
  entityCount: number;
  quadCount: number;
  updatedAt: number;
  stats: CellStats;
}

export interface CellsResponse {
  manifestVersion: number;
  manifestSource: "kv" | "directory-do";
  generatedAt: number;
  cells: CellWithStats[];
}

export interface Quad {
  s: string;
  p: string;
  o: string;
  oType: "iri" | "literal";
  g: string;
}

export interface HopTrace {
  hop: number;
  seeds: string[];
  cellsMatchedByBloom: string[];
  cellsQueried: string[];
  cellsPruned: string[];
  cellsUnavailable: string[];
  falsePositiveCells: string[];
  quadsReturned: number;
}

export interface RoutingTelemetry {
  mode: "bloom" | "naive";
  consistency: "fast" | "strict";
  manifestSource: "kv" | "directory-do";
  hopsExecuted: number;
  cellsTotal: number;
  cellsMatchedByBloom: number;
  cellsPruned: number;
  cellsQueried: number;
  cellsUnavailable: string[];
  falsePositives: number;
  partial: boolean;
  hopTraces: HopTrace[];
  latencyMs: {
    manifest: number;
    bloomProbe: number;
    scatterGather: number;
    total: number;
  };
}

export interface FederatedQueryResponse {
  seeds: string[];
  quads: Quad[];
  telemetry: RoutingTelemetry;
}

export interface Citation {
  cell: string;
  subject: string;
  predicate: string;
  object: string;
  graph: string;
}

export interface CopilotResponse {
  provider: "gemini" | "deterministic";
  model?: string;
  fallbackReason?: string;
  plan: {
    seeds: string[];
    maxHops: 1 | 2;
    focus: string;
  };
  summary: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  findings: string[];
  citations: Citation[];
  queryResult: FederatedQueryResponse;
}

export interface EvacuateResponse {
  evacuated: boolean;
  logicalId: string;
  fromPhysicalName: string;
  toPhysicalName: string;
  generation: number;
  quadsMigrated: number;
  entitiesReindexed: number;
  checksumSha256: string;
  checksumVerified: boolean;
  durationMs: number;
}

export interface ProtocolEvent {
  id: string;
  timestamp: string;
  kind: "info" | "success" | "warn" | "error";
  title: string;
  summary: string;
  details?: string[];
}

const API_BASE = "";
const REQUEST_TIMEOUT_MS = 15_000;

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: init?.signal ?? controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s while contacting the Edge API.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`HTTP ${res.status}: Non-JSON response from Edge API.`);
    }
  }
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export function serializeQuadsToNQuads(quads: Quad[]): string {
  return quads
    .map((q) => {
      const obj =
        q.oType === "iri"
          ? `<${q.o}>`
          : `"${q.o.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
      return `<${q.s}> <${q.p}> ${obj} <${q.g}> .`;
    })
    .join("\n");
}

export const api = {
  getCells: (consistency: "fast" | "strict") =>
    apiFetch<CellsResponse>(`/api/cells?consistency=${consistency}`),

  seedDemo: () =>
    apiFetch<{ seeded: boolean; cellsSeeded: number; totalQuadsInserted: number }>(
      "/api/demo/seed",
      { method: "POST" }
    ),

  setChaos: (
    logicalId: string,
    payload: Partial<ChaosConfig> & { status?: "HEALTHY" | "DEGRADED" | "QUARANTINED" }
  ) =>
    apiFetch(`/api/cells/${logicalId}/chaos`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  evacuateCell: (logicalId: string) =>
    apiFetch<EvacuateResponse>(`/api/cells/${logicalId}/evacuate`, {
      method: "POST",
    }),

  testPoisonWrite: async (logicalId: string) => {
    const res = await fetch(`/api/cells/${logicalId}/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        batchId: `poison-${Date.now()}`,
        quads: [
          {
            s: "urn:tanis:account:wrong-region:acc_spoof",
            p: "http://www.w3.org/1999/02/22-rdf-syntax-ns#type",
            o: "urn:tanis:ontology:aml#Account",
            oType: "iri",
            g: "",
          },
          {
            s: `urn:tanis:tx:${logicalId}:tx_bad_amt`,
            p: "urn:tanis:ontology:aml#amountUsd",
            o: "-5000",
            oType: "literal",
            g: "",
          },
        ],
      }),
    });
    const text = await res.text();
    let body: Record<string, unknown> = {};
    if (text) {
      try {
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        body = { raw: text };
      }
    }
    return { status: res.status, body };
  },

  queryFederated: (payload: {
    seeds: string[];
    maxHops: 1 | 2;
    consistency: "fast" | "strict";
    mode: "bloom" | "naive";
  }) =>
    apiFetch<FederatedQueryResponse>("/api/query", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  investigate: (payload: {
    question: string;
    consistency: "fast" | "strict";
    mode: "bloom" | "naive";
  }) =>
    apiFetch<CopilotResponse>("/api/copilot/investigate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
