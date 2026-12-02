import initOxigraph, { Store, type Quad as OxiQuad, type Term } from "oxigraph/web.js";
import wasmUrl from "oxigraph/web_bg.wasm?url";
import { serializeQuadsToNQuads, type Quad } from "./api";

let initPromise: Promise<void> | null = null;

export async function ensureOxigraphReady(): Promise<void> {
  if (!initPromise) {
    initPromise = initOxigraph({ module_or_path: wasmUrl }).then(() => undefined);
  }
  return initPromise;
}

export interface SparqlSelectResult {
  kind: "select";
  columns: string[];
  rows: Array<Record<string, { value: string; termType: string }>>;
  durationMs: number;
}

export interface SparqlAskResult {
  kind: "ask";
  answer: boolean;
  durationMs: number;
}

export interface SparqlGraphResult {
  kind: "graph";
  triples: Array<{ s: string; p: string; o: string; g: string }>;
  durationMs: number;
}

export type SparqlExecutionResult = SparqlSelectResult | SparqlAskResult | SparqlGraphResult;

export async function buildLocalStore(quads: Quad[]): Promise<{ store: Store; loadMs: number }> {
  await ensureOxigraphReady();
  const t0 = performance.now();
  const store = new Store();
  if (quads.length > 0) {
    const nquads = serializeQuadsToNQuads(quads);
    store.load(nquads, { format: "application/n-quads" });
  }
  return { store, loadMs: Number((performance.now() - t0).toFixed(2)) };
}

export function runLocalSparql(store: Store, query: string): SparqlExecutionResult {
  const t0 = performance.now();
  const raw = store.query(query);
  const durationMs = Number((performance.now() - t0).toFixed(2));

  if (typeof raw === "boolean") {
    return { kind: "ask", answer: raw, durationMs };
  }

  if (Array.isArray(raw)) {
    if (raw.length === 0) {
      return { kind: "select", columns: [], rows: [], durationMs };
    }

    const first = raw[0];
    if (first instanceof Map) {
      const bindings = raw as Map<string, Term>[];
      const colSet = new Set<string>();
      for (const row of bindings) {
        for (const key of row.keys()) colSet.add(key);
      }
      const columns = Array.from(colSet);
      const rows = bindings.map((row) => {
        const record: Record<string, { value: string; termType: string }> = {};
        for (const col of columns) {
          const term = row.get(col);
          record[col] = term
            ? { value: term.value, termType: term.termType }
            : { value: "", termType: "Empty" };
        }
        return record;
      });
      return { kind: "select", columns, rows, durationMs };
    }

    const graphQuads = raw as OxiQuad[];
    return {
      kind: "graph",
      triples: graphQuads.map((q) => ({
        s: q.subject.value,
        p: q.predicate.value,
        o: q.object.value,
        g: q.graph.value,
      })),
      durationMs,
    };
  }

  return { kind: "select", columns: [], rows: [], durationMs };
}
