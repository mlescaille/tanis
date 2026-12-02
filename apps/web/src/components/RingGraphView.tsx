import { Code2, Copy, MousePointerClick } from "lucide-react";
import { useMemo, useState } from "react";
import { serializeQuadsToNQuads, type Quad } from "../api";

interface Props {
  quads: Quad[];
  seeds: string[];
  highlightedNodeId?: string | null;
}

interface GraphNode {
  id: string;
  displayLabel: string;
  shortUrn: string;
  kind: "account" | "device" | "org" | "person" | "ext" | "tx" | "alert" | "other";
  cells: string[];
  x: number;
  y: number;
  literals: Array<{ p: string; o: string }>;
}

interface GraphEdge {
  from: string;
  to: string;
  label: string;
  cell: string;
}

const NODE_COLORS: Record<GraphNode["kind"], string> = {
  account: "#1d4ed8",
  device: "#b45309",
  org: "#6d28d9",
  person: "#be123c",
  ext: "#0f766e",
  tx: "#475569",
  alert: "#b91c1c",
  other: "#64748b",
};

function classifyNode(iri: string): GraphNode["kind"] {
  if (iri.startsWith("urn:tanis:account:")) return "account";
  if (iri.startsWith("urn:tanis:device:")) return "device";
  if (iri.startsWith("urn:tanis:org:")) return "org";
  if (iri.startsWith("urn:tanis:person:")) return "person";
  if (iri.startsWith("urn:tanis:ext:")) return "ext";
  if (iri.startsWith("urn:tanis:tx:")) return "tx";
  if (iri.startsWith("urn:tanis:alert:")) return "alert";
  return "other";
}

function shortIri(iri: string): string {
  return iri
    .replace("urn:tanis:account:", "acc:")
    .replace("urn:tanis:device:", "dev:")
    .replace("urn:tanis:org:", "org:")
    .replace("urn:tanis:person:", "per:")
    .replace("urn:tanis:ext:", "ext:")
    .replace("urn:tanis:tx:", "tx:")
    .replace("urn:tanis:alert:", "alert:")
    .replace("urn:tanis:ontology:aml#", "");
}

function friendlyNodeLabel(
  iri: string,
  kind: GraphNode["kind"],
  literals: Array<{ p: string; o: string }>
): string {
  const explicitLabel = literals.find((l) => l.p === "label")?.o;
  if (explicitLabel) return explicitLabel;

  if (kind === "tx") {
    const amt = literals.find((l) => l.p === "amountUsd")?.o;
    if (amt) {
      const n = Number(amt);
      return Number.isFinite(n) ? `Transfer $${n.toLocaleString("en-US")}` : `Transfer ${amt}`;
    }
    return `Transfer ${iri.split(":").pop()}`;
  }
  if (kind === "alert") {
    const sev = literals.find((l) => l.p === "severity")?.o;
    return sev ? `${sev} Risk Alert` : "Risk Alert";
  }
  if (kind === "device") {
    return `Device ${iri.split(":").pop()?.replace(/^fp_/, "#") ?? ""}`;
  }
  if (kind === "org") {
    return `Shell ${iri.split(":").pop()?.replace(/^lei_/, "") ?? ""}`;
  }
  if (kind === "person") {
    return `UBO ${iri.split(":").pop()?.replace(/^hash_/, "#") ?? ""}`;
  }
  if (kind === "ext") {
    return `Ext IBAN ${iri.split(":").pop()?.replace(/^iban_/, "#") ?? ""}`;
  }
  return shortIri(iri);
}

function cellFromGraph(g: string): string {
  const parts = g.split(":");
  return parts[3] ?? "unknown";
}

export function RingGraphView({ quads, seeds, highlightedNodeId }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRawNQuads, setShowRawNQuads] = useState(false);
  const [copied, setCopied] = useState(false);
  const seedSet = useMemo(() => new Set(seeds), [seeds]);

  const { nodes, edges } = useMemo(() => {
    const nodeMap = new Map<
      string,
      {
        id: string;
        kind: GraphNode["kind"];
        cells: Set<string>;
        literals: Array<{ p: string; o: string }>;
      }
    >();
    const edgeList: GraphEdge[] = [];

    const ensureNode = (iri: string, cell: string) => {
      let entry = nodeMap.get(iri);
      if (!entry) {
        entry = { id: iri, kind: classifyNode(iri), cells: new Set(), literals: [] };
        nodeMap.set(iri, entry);
      }
      entry.cells.add(cell);
      return entry;
    };

    for (const q of quads) {
      const cell = cellFromGraph(q.g);
      if (q.p === "http://www.w3.org/1999/02/22-rdf-syntax-ns#type") {
        ensureNode(q.s, cell);
        continue;
      }
      const subj = ensureNode(q.s, cell);
      if (q.oType === "literal") {
        if (!subj.literals.some((l) => l.p === shortIri(q.p) && l.o === q.o)) {
          subj.literals.push({ p: shortIri(q.p), o: q.o });
        }
      } else {
        ensureNode(q.o, cell);
        edgeList.push({
          from: q.s,
          to: q.o,
          label: shortIri(q.p),
          cell,
        });
      }
    }

    const all = Array.from(nodeMap.values());
    const cx = 360;
    const cy = 200;
    const seedNodes = all.filter((n) => seedSet.has(n.id));
    const otherNodes = all.filter((n) => !seedSet.has(n.id));

    const positioned: GraphNode[] = [];
    seedNodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, seedNodes.length)) * Math.PI * 2;
      const r = seedNodes.length === 1 ? 0 : 48;
      positioned.push({
        id: n.id,
        displayLabel: friendlyNodeLabel(n.id, n.kind, n.literals),
        shortUrn: shortIri(n.id),
        kind: n.kind,
        cells: Array.from(n.cells),
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        literals: n.literals,
      });
    });

    otherNodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, otherNodes.length)) * Math.PI * 2 - Math.PI / 2;
      const rx = 262;
      const ry = 148;
      positioned.push({
        id: n.id,
        displayLabel: friendlyNodeLabel(n.id, n.kind, n.literals),
        shortUrn: shortIri(n.id),
        kind: n.kind,
        cells: Array.from(n.cells),
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        literals: n.literals,
      });
    });

    return { nodes: positioned, edges: edgeList };
  }, [quads, seedSet]);

  const activeSelection = selectedId ?? highlightedNodeId ?? null;
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selected = activeSelection ? byId.get(activeSelection) ?? null : null;
  const rawNQuads = useMemo(() => serializeQuadsToNQuads(quads), [quads]);

  if (quads.length === 0) {
    return (
      <div className="panel empty-state">
        Pick one of the 3 fraud rings above or launch a Guided Scenario to visualize the
        cross-border RDF provenance graph.
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>
            Cross-Cell Provenance Subgraph ({nodes.length} entities · {edges.length} links)
          </h3>
          <div className="panel-sub">
            <MousePointerClick size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
            Click any node to inspect its canonical RDF URN, source vault(s), and properties.
          </div>
        </div>
        <div className="pill-row">
          <div className="legend">
            {(["device", "account", "org", "person", "ext", "alert"] as const).map((k) => (
              <span key={k} className="legend-item">
                <span className="dot" style={{ background: NODE_COLORS[k] }} />
                {k}
              </span>
            ))}
          </div>
          <button className="btn-xs" onClick={() => setShowRawNQuads((v) => !v)}>
            <Code2 size={13} /> {showRawNQuads ? "Hide N-Quads" : `Raw N-Quads (${quads.length})`}
          </button>
        </div>
      </div>

      <div className="graph-wrap">
        <svg viewBox="0 0 720 410" className="ring-svg">
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
            </marker>
          </defs>

          {edges.map((e, i) => {
            const a = byId.get(e.from);
            const b = byId.get(e.to);
            if (!a || !b) return null;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 1;
            const rStart = seedSet.has(a.id) ? 20 : 15;
            const rEnd = seedSet.has(b.id) ? 22 : 17;
            const x1 = a.x + (dx / dist) * rStart;
            const y1 = a.y + (dy / dist) * rStart;
            const x2 = b.x - (dx / dist) * rEnd;
            const y2 = b.y - (dy / dist) * rEnd;

            const isChord = !seedSet.has(a.id) && !seedSet.has(b.id);
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            const nx = -dy / dist;
            const ny = dx / dist;
            const bend = isChord ? 38 : 0;
            const cx = mx + nx * bend;
            const cy = my + ny * bend;
            // Place chord labels off-center (t=0.32) so horizontal chords never overlap vertical spokes
            const t = isChord ? 0.32 : 0.62;
            const lx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
            const ly = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;

            return (
              <g key={`${e.from}-${e.to}-${e.label}-${i}`}>
                <path
                  d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="1.5"
                  markerEnd="url(#arrow)"
                />
                <text
                  x={lx}
                  y={ly - 4}
                  textAnchor="middle"
                  className="edge-label"
                  style={{ paintOrder: "stroke", stroke: "#f8f9fa", strokeWidth: 4 }}
                >
                  {e.label}
                </text>
              </g>
            );
          })}

          {nodes.map((n) => {
            const isSeed = seedSet.has(n.id);
            const isSel = activeSelection === n.id;
            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                onClick={() => setSelectedId(n.id)}
                style={{ cursor: "pointer" }}
              >
                <circle
                  r={isSeed ? 18 : 13}
                  fill={NODE_COLORS[n.kind]}
                  fillOpacity={isSel ? 0.24 : 0.12}
                  stroke={isSel ? "#0f172a" : NODE_COLORS[n.kind]}
                  strokeWidth={isSeed || isSel ? 2.4 : 1.8}
                />
                <text y={27} textAnchor="middle" className="node-label">
                  {n.displayLabel}
                </text>
                <text y={39} textAnchor="middle" className="node-cell-tag">
                  [{n.cells.join(", ")}]
                </text>
              </g>
            );
          })}
        </svg>

        {selected && (
          <div className="node-inspector">
            <div className="inspector-title">
              <strong>{selected.displayLabel}</strong>
              <span className="pill">{selected.kind.toUpperCase()}</span>
              <code className="muted-code">{selected.id}</code>
            </div>
            <div className="inspector-meta">
              Observed in regional vault(s): <strong>{selected.cells.join(", ")}</strong>
            </div>
            {selected.literals.length > 0 && (
              <ul className="inspector-list">
                {selected.literals.map((l, idx) => (
                  <li key={idx}>
                    <code>aml:{l.p}</code>: {l.o}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {showRawNQuads && (
          <div className="raw-nquads-box">
            <div className="raw-nquads-head">
              <span>W3C N-Quads (compatible with Oxigraph / pyoxigraph)</span>
              <button
                className="btn-xs"
                onClick={() => {
                  navigator.clipboard?.writeText(rawNQuads);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy size={12} /> {copied ? "Copied!" : "Copy N-Quads"}
              </button>
            </div>
            <pre>{rawNQuads}</pre>
          </div>
        )}
      </div>
    </div>
  );
}
