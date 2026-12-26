import type { DirectoryDO } from "./directory-do";
import type { RegionCellDO } from "./region-cell-do";

export interface Env {
  DIRECTORY_DO: DurableObjectNamespace<DirectoryDO>;
  REGION_CELL_DO: DurableObjectNamespace<RegionCellDO>;
  ROUTING_KV: KVNamespace;
  BLOOM_PEPPER: string;
  ONTOLOGY_VERSION: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

export type CellStatus = "HEALTHY" | "DEGRADED" | "QUARANTINED" | "EVACUATING";

export interface Quad {
  s: string;
  p: string;
  o: string;
  oType: "iri" | "literal";
  g: string;
}

export interface ChaosConfig {
  latencyMs: number;
  errorRate: number; // 0..1
  poisonWrites: boolean;
}

export interface CellDirectoryEntry {
  logicalId: string;
  label: string;
  regionGroup: string;
  physicalName: string;
  generation: number;
  status: CellStatus;
  filterEpoch: number;
  bloomB64: string;
  bloomM: number;
  bloomK: number;
  entityCount: number;
  quadCount: number;
  updatedAt: number;
}

export interface RoutingManifest {
  version: number;
  generatedAt: number;
  cells: CellDirectoryEntry[];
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

export interface OntologyViolation {
  code: string;
  message: string;
  quad?: Quad;
}

export interface IngestResult {
  accepted: boolean;
  batchId: string;
  insertedQuads: number;
  newEntitiesIndexed: number;
  filterEpoch: number;
  violations: OntologyViolation[];
}

export interface CellQueryResult {
  logicalId: string;
  physicalName: string;
  quads: Quad[];
  discoveredBridges: string[];
  durationMs: number;
}

export interface CellSnapshot {
  logicalId: string;
  sourcePhysicalName: string;
  generation: number;
  quads: Quad[];
  checksumSha256: string;
  exportedAt: number;
}

export interface FederatedQueryRequest {
  seeds: string[];
  maxHops?: 1 | 2;
  consistency?: "fast" | "strict";
  mode?: "bloom" | "naive";
  timeoutMs?: number;
  allowedPredicates?: string[];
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

export interface RegionalCellSpec {
  logicalId: string;
  label: string;
  regionGroup: string;
}

export const DEFAULT_REGIONAL_CELLS: RegionalCellSpec[] = [
  { logicalId: "us-east", label: "US East (NY)", regionGroup: "Americas" },
  { logicalId: "us-west", label: "US West (SF)", regionGroup: "Americas" },
  { logicalId: "eu-west", label: "EU West (IE)", regionGroup: "EMEA" },
  { logicalId: "eu-central", label: "EU Central (DE)", regionGroup: "EMEA" },
  { logicalId: "uk-lon", label: "UK London", regionGroup: "EMEA" },
  { logicalId: "ch-zurich", label: "Switzerland (ZH)", regionGroup: "EMEA" },
  { logicalId: "sg-apac", label: "Singapore", regionGroup: "APAC" },
  { logicalId: "jp-tokyo", label: "Japan (TYO)", regionGroup: "APAC" },
  { logicalId: "hk-apac", label: "Hong Kong", regionGroup: "APAC" },
  { logicalId: "latam-br", label: "Brazil (SAO)", regionGroup: "Americas" },
  { logicalId: "latam-mx", label: "Mexico (MEX)", regionGroup: "Americas" },
  { logicalId: "ae-dubai", label: "UAE (DXB)", regionGroup: "EMEA" },
];
