import { Cpu, Download, Play, Sparkles, Terminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Store } from "oxigraph/web.js";
import type { Quad } from "../api";
import { buildLocalStore, runLocalSparql, type SparqlExecutionResult } from "../oxigraph-client";

interface Props {
  quads: Quad[];
  loadingAllRings: boolean;
  onLoadAllRings: () => Promise<void>;
}

const PRESET_QUERIES = [
  {
    id: "mule",
    title: "Cross-Region Shared Devices",
    desc: "Find devices observed across 2+ isolated regional named graphs",
    sparql: `PREFIX aml: <urn:tanis:ontology:aml#>
SELECT ?device (COUNT(DISTINCT ?g) AS ?vaults) (COUNT(DISTINCT ?acc) AS ?accounts)
WHERE {
  GRAPH ?g {
    ?acc aml:usedDevice ?device .
  }
}
GROUP BY ?device
HAVING (COUNT(DISTINCT ?g) >= 2)`,
  },
  {
    id: "ubo",
    title: "Multi-Hop Sanctioned UBOs",
    desc: "Join Account -> ShellCompany -> Person -> Alert across 3 regional vaults",
    sparql: `PREFIX aml: <urn:tanis:ontology:aml#>
SELECT DISTINCT ?account ?shell ?ubo ?severity ?reason
WHERE {
  GRAPH ?g1 { ?account aml:ownedBy ?shell . }
  GRAPH ?g2 { ?shell aml:controlledBy ?ubo . }
  GRAPH ?g3 {
    ?ubo aml:flaggedBy ?alert .
    ?alert aml:severity ?severity ;
           aml:reason ?reason .
  }
}`,
  },
  {
    id: "smurf",
    title: "Cross-Border Structuring Volume",
    desc: "Aggregate outbound transfer USD volume converging on a shell-owned IBAN",
    sparql: `PREFIX aml: <urn:tanis:ontology:aml#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT ?extRef ?shell (COUNT(DISTINCT ?tx) AS ?transfers) (SUM(xsd:decimal(?amt)) AS ?totalUsd)
WHERE {
  GRAPH ?g1 {
    ?tx aml:toAccount ?extRef ;
        aml:amountUsd ?amt .
  }
  GRAPH ?g2 {
    ?midAcc aml:hasExternalRef ?extRef ;
            aml:ownedBy ?shell .
  }
}
GROUP BY ?extRef ?shell`,
  },
  {
    id: "all",
    title: "Inspect All Vault Quads",
    desc: "List verified facts grouped by source regional vault (named graph)",
    sparql: `SELECT ?vaultGraph ?subject ?predicate ?object
WHERE {
  GRAPH ?vaultGraph {
    ?subject ?predicate ?object .
  }
}
ORDER BY ?vaultGraph ?subject
LIMIT 40`,
  },
];

function formatCompactTerm(value: string): string {
  return value
    .replace("urn:tanis:ontology:aml#", "aml:")
    .replace("http://www.w3.org/1999/02/22-rdf-syntax-ns#", "rdf:")
    .replace("urn:tanis:cell:", "cell:")
    .replace("urn:tanis:", "");
}

export function SparqlConsole({ quads, loadingAllRings, onLoadAllRings }: Props) {
  const storeRef = useRef<Store | null>(null);
  const [wasmStatus, setWasmStatus] = useState<"loading" | "ready" | "error">("loading");
  const [wasmError, setWasmError] = useState<string | null>(null);
  const [storeSize, setStoreSize] = useState<number>(0);
  const [loadMs, setLoadMs] = useState<number>(0);

  const [queryText, setQueryText] = useState<string>(PRESET_QUERIES[0]!.sparql);
  const [activePreset, setActivePreset] = useState<string>(PRESET_QUERIES[0]!.id);
  const [result, setResult] = useState<SparqlExecutionResult | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setWasmStatus("loading");
    buildLocalStore(quads)
      .then(({ store, loadMs: ms }) => {
        if (cancelled) return;
        storeRef.current = store;
        setStoreSize(store.size);
        setLoadMs(ms);
        setWasmStatus("ready");
        setWasmError(null);
        // Auto-run active query whenever fresh quads arrive so results stay live
        if (store.size > 0) {
          try {
            setResult(runLocalSparql(store, queryText));
            setQueryError(null);
          } catch (err) {
            setQueryError(err instanceof Error ? err.message : String(err));
          }
        } else {
          setResult(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setWasmStatus("error");
        setWasmError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quads]);

  const executeQuery = (sqlOverride?: string) => {
    const store = storeRef.current;
    if (!store) return;
    const text = sqlOverride ?? queryText;
    try {
      const res = runLocalSparql(store, text);
      setResult(res);
      setQueryError(null);
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : String(err));
      setResult(null);
    }
  };

  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h3>
              <Terminal size={16} /> In-Browser Oxigraph WASM · SPARQL 1.1 Console
            </h3>
            <div className="panel-sub">
              Full Rust-compiled Oxigraph RDF engine running locally inside this browser tab.
              Queries execute over your federated N-Quads with <strong>zero server round-trips</strong>.
            </div>
          </div>
          <div className="pill-row">
            {wasmStatus === "error" ? (
              <span className="badge badge-danger">
                <Cpu size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                WASM Init Error
              </span>
            ) : (
              <span className="mono-status">
                <Cpu size={12} style={{ verticalAlign: "-2px", marginRight: 5 }} />
                {wasmStatus === "ready"
                  ? `Oxigraph WASM · ${storeSize} quads · ${loadMs}ms`
                  : "Booting Oxigraph WASM..."}
              </span>
            )}
            <button
              className="btn-primary"
              disabled={loadingAllRings}
              onClick={onLoadAllRings}
              title="Run Bloom-routed 2-hop fetches for all 3 fraud rings and load their verified N-Quads into browser Oxigraph"
            >
              <Download size={14} />{" "}
              {loadingAllRings ? "Fetching 3 Rings..." : "Load All 3 Fraud Rings into Browser"}
            </button>
          </div>
        </div>

        {wasmError && <div className="alert-banner">Oxigraph WASM error: {wasmError}</div>}

        {wasmStatus === "ready" && storeSize === 0 && (
          <div className="scenario-banner" style={{ marginBottom: 12 }}>
            <Sparkles size={15} />
            <span>
              Your local browser Oxigraph store is currently empty. Click{" "}
              <strong>Load All 3 Fraud Rings into Browser</strong> above (or trace a ring on Tab 1)
              to hydrate the in-browser Rust RDF store.
            </span>
          </div>
        )}

        <div className="preset-cards preset-cards-2x2">
          {PRESET_QUERIES.map((p) => (
            <button
              key={p.id}
              className={`preset-card ${activePreset === p.id ? "preset-card-active" : ""}`}
              onClick={() => {
                setActivePreset(p.id);
                setQueryText(p.sparql);
                executeQuery(p.sparql);
              }}
            >
              <div className="preset-card-top">
                <strong>{p.title}</strong>
                <span className="pill">SPARQL 1.1</span>
              </div>
              <span>{p.desc}</span>
            </button>
          ))}
        </div>

        <div className="sparql-editor-wrap">
          <textarea
            className="sparql-editor"
            rows={10}
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                executeQuery();
              }
            }}
            spellCheck={false}
          />
          <div className="sparql-toolbar">
            <span className="panel-sub">
              Tip: Press <code>Cmd/Ctrl + Enter</code> to run locally in WebAssembly
            </span>
            <button
              className="btn-primary"
              disabled={wasmStatus !== "ready"}
              onClick={() => executeQuery()}
            >
              <Play size={14} /> Run SPARQL Locally
            </button>
          </div>
        </div>

        {queryError && (
          <div className="alert-banner" style={{ marginTop: 12, marginBottom: 0 }}>
            <strong>SPARQL Error:</strong> <code>{queryError}</code>
          </div>
        )}
      </div>

      {result && (
        <div className="panel">
          <div className="panel-header">
            <h3>
              SPARQL Results
              {result.kind === "select" && ` (${result.rows.length} row${result.rows.length === 1 ? "" : "s"})`}
              {result.kind === "graph" && ` (${result.triples.length} triples)`}
            </h3>
            <div className="pill-row">
              <span className="pill">Local Rust/WASM · {result.durationMs} ms</span>
              <span className="pill">0 Server Calls</span>
            </div>
          </div>

          {result.kind === "ask" && (
            <div className="stat-big gold">{result.answer ? "TRUE" : "FALSE"}</div>
          )}

          {result.kind === "select" &&
            (result.rows.length === 0 ? (
              <div className="log-empty">
                Query returned 0 rows against the currently loaded {storeSize} quads. Try clicking{" "}
                <strong>Load All 3 Fraud Rings into Browser</strong> so all 3 cross-border rings are
                present in the local store.
              </div>
            ) : (
              <div className="citations-box">
                <table className="citations-table">
                  <thead>
                    <tr>
                      {result.columns.map((col) => (
                        <th key={col}>?{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {result.columns.map((col) => {
                          const cell = row[col];
                          return (
                            <td key={col} title={cell?.value ?? ""}>
                              <code>{formatCompactTerm(cell?.value ?? "")}</code>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}

          {result.kind === "graph" && (
            <div className="citations-box">
              <table className="citations-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Predicate</th>
                    <th>Object</th>
                  </tr>
                </thead>
                <tbody>
                  {result.triples.map((t, idx) => (
                    <tr key={idx}>
                      <td>
                        <code>{formatCompactTerm(t.s)}</code>
                      </td>
                      <td>
                        <code>{formatCompactTerm(t.p)}</code>
                      </td>
                      <td>
                        <code>{formatCompactTerm(t.o)}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
