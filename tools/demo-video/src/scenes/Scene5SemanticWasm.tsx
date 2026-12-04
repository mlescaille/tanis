import React from "react";
import { useCurrentFrame } from "remotion";
import {
  CHAPTERS,
  COLORS,
  FONT_MONO,
  getActiveBeatIndex,
  revealStyle,
  SceneShell,
  spotlightStyle,
  type TimedBeat,
} from "../theme";

const BEATS: TimedBeat[] = [
  {
    start: 0,
    tag: "BROWSER RUST/WASM",
    text: "Returned N-Quads hydrate Oxigraph WASM right in the browser: real SPARQL 1.1 in 0.6 ms.",
  },
  {
    start: 105,
    tag: "PROVENANCE-LOCKED AI",
    text: "Every AI SAR finding cites exact vault triples, verified against a Python pyoxigraph oracle.",
  },
];

export const Scene5SemanticWasm: React.FC = () => {
  const frame = useCurrentFrame();
  const globalFrame = CHAPTERS[4].start + frame;
  const beat = getActiveBeatIndex(frame, BEATS);

  return (
    <SceneShell
      chapterNum="05"
      chapterTitle="Semantic Layer: Oxigraph WASM & Grounded AI"
      headline="Run real SPARQL 1.1 in the browser and lock AI briefs to verified quads."
      beats={BEATS}
      localFrame={frame}
      globalFrame={globalFrame}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1.12fr 1fr", gap: 24, height: "100%" }}>
        {/* Left: In-Browser Oxigraph WASM SPARQL 1.1 Console */}
        <div
          style={{
            ...revealStyle(frame, 4),
            ...spotlightStyle(beat === 0, true),
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 10,
            padding: 24,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 19.5, fontWeight: 700 }}>
                  In-Browser Oxigraph WASM · SPARQL 1.1
                </div>
                <div style={{ fontSize: 13.5, color: COLORS.muted }}>
                  Lazy-loaded <code>oxigraph@0.5.13</code> hydrated with returned federated N-Quads
                </div>
              </div>
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "5px 10px",
                  borderRadius: 6,
                  backgroundColor: COLORS.okBg,
                  color: COLORS.ok,
                  border: `1px solid ${COLORS.okBorder}`,
                }}
              >
                66 quads · 4.4 ms load
              </span>
            </div>

            <div
              style={{
                backgroundColor: COLORS.bg,
                border: `1px solid ${COLORS.borderStrong}`,
                borderRadius: 8,
                padding: 15,
                fontFamily: FONT_MONO,
                fontSize: 13,
                lineHeight: 1.55,
                color: COLORS.ink,
                whiteSpace: "pre",
              }}
            >
              {`PREFIX aml: <urn:tanis:ontology:aml#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT ?extRef ?shell (COUNT(DISTINCT ?tx) AS ?txs)
       (SUM(xsd:decimal(?amt)) AS ?totalUsd)
WHERE {
  GRAPH ?g1 { ?tx aml:toAccount ?extRef ; aml:amountUsd ?amt . }
  GRAPH ?g2 { ?acc aml:hasExternalRef ?extRef ; aml:ownedBy ?shell . }
} GROUP BY ?extRef ?shell`}
            </div>
          </div>

          {/* Animated SPARQL Result Table */}
          <div
            style={{
              ...revealStyle(frame, 36, 12),
              marginTop: 16,
              border: `1px solid ${COLORS.accentBorder}`,
              backgroundColor: COLORS.accentSoft,
              borderRadius: 8,
              padding: 15,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <span style={{ fontWeight: 700, fontSize: 15, color: COLORS.ink }}>
                SPARQL Results (1 row)
              </span>
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: COLORS.accent,
                }}
              >
                Local Rust/WASM · 0.6 ms · 0 Server Calls
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1.3fr 1.3fr 0.6fr 0.8fr",
                backgroundColor: COLORS.surface,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 6,
                overflow: "hidden",
                fontFamily: FONT_MONO,
                fontSize: 13,
              }}
            >
              {["?extRef", "?shell", "?txs", "?totalUsd"].map((h) => (
                <div
                  key={h}
                  style={{
                    padding: "8px 10px",
                    backgroundColor: COLORS.bg,
                    borderBottom: `1px solid ${COLORS.border}`,
                    color: COLORS.subtle,
                    fontWeight: 700,
                  }}
                >
                  {h}
                </div>
              ))}
              {["ext:iban_layer_9910", "org:lei_bosphorus_hold", "3", "$29,480"].map((v, i) => (
                <div
                  key={v}
                  style={{
                    padding: "10px 10px",
                    fontWeight: i === 3 ? 800 : 600,
                    color: i === 3 ? COLORS.accent : COLORS.ink,
                  }}
                >
                  {v}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Ontology-Grounded AI Case Brief */}
        <div
          style={{
            ...revealStyle(frame, 100),
            ...spotlightStyle(beat === 1, frame >= 98),
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 10,
            padding: 24,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontSize: 19.5, fontWeight: 700 }}>
                Neuro-Symbolic AI Case Brief
              </div>
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "4px 10px",
                  borderRadius: 4,
                  backgroundColor: COLORS.dangerBg,
                  color: COLORS.danger,
                  border: `1px solid ${COLORS.dangerBorder}`,
                }}
              >
                RISK: CRITICAL
              </span>
            </div>

            {/* 3-Step Pipeline */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 8,
                marginBottom: 14,
              }}
            >
              {[
                ["1. Typed Plan", "Zod-validated seeds"],
                ["2. Bloom Fetch", "Pruned DO traversal"],
                ["3. Cited Brief", "Zero invented links"],
              ].map(([t, s]) => (
                <div
                  key={t}
                  style={{
                    padding: "9px 11px",
                    borderRadius: 6,
                    backgroundColor: COLORS.bg,
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, color: COLORS.accent }}>{t}</div>
                  <div style={{ fontSize: 11.5, color: COLORS.muted }}>{s}</div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 14, color: COLORS.ink, lineHeight: 1.5, marginBottom: 12 }}>
              Every SAR finding cites exact <code>(vault, subject, predicate, object)</code>{" "}
              provenance from the returned RDF graph, powered by Gemini 2.5 Flash or a zero-key
              deterministic engine.
            </div>

            {/* Provenance Citation Rows */}
            <div
              style={{
                border: `1px solid ${COLORS.border}`,
                borderRadius: 8,
                overflow: "hidden",
                fontFamily: FONT_MONO,
                fontSize: 12.5,
              }}
            >
              {[
                ["sg-apac", "acc_sg_corp", "aml:ownedBy", "lei_shell_omega"],
                ["hk-apac", "lei_shell_omega", "aml:controlledBy", "hash_sanctioned_009"],
                ["eu-central", "hash_sanctioned_009", "aml:flaggedBy", "al_ofac_009"],
              ].map(([vault, s, p, o], idx) => (
                <div
                  key={vault}
                  style={{
                    ...revealStyle(frame, 118 + idx * 14, 8),
                    display: "grid",
                    gridTemplateColumns: "102px 1fr 130px 1fr",
                    gap: 8,
                    padding: "9px 11px",
                    borderBottom: idx < 2 ? `1px solid ${COLORS.border}` : "none",
                    backgroundColor: idx % 2 === 0 ? COLORS.surface : COLORS.bg,
                    alignItems: "center",
                  }}
                >
                  <span
                    style={{
                      backgroundColor: COLORS.accentSoft,
                      color: COLORS.accent,
                      padding: "2px 7px",
                      borderRadius: 4,
                      fontWeight: 700,
                      textAlign: "center",
                    }}
                  >
                    {vault}
                  </span>
                  <span>{s}</span>
                  <span style={{ color: COLORS.subtle }}>{p}</span>
                  <span style={{ fontWeight: 700 }}>{o}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              marginTop: 12,
              padding: "11px 13px",
              borderRadius: 8,
              backgroundColor: COLORS.bg,
              border: `1px solid ${COLORS.border}`,
              fontSize: 13.5,
              color: COLORS.muted,
            }}
          >
            <strong style={{ color: COLORS.ink }}>Independent Oracle:</strong> Python +{" "}
            <code>pyoxigraph</code> loads all 4,633 N-Quads locally to verify 100% query parity
            against the distributed edge router.
          </div>
        </div>
      </div>
    </SceneShell>
  );
};
