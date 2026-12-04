import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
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

const CELLS = [
  "us-east",
  "us-west",
  "eu-west",
  "eu-central",
  "uk-lon",
  "ch-zurich",
  "sg-apac",
  "jp-tokyo",
  "hk-apac",
  "latam-br",
  "latam-mx",
  "ae-dubai",
];

const BEATS: TimedBeat[] = [
  {
    start: 0,
    tag: "EDGE ENTRY",
    text: "One Cloudflare Worker serves the SPA, Oxigraph WASM, and /api/* router in 36 KiB gzipped.",
  },
  {
    start: 110,
    tag: "ZERO BOTTLENECK",
    text: "Reads probe a 72 KB KV manifest at the edge. DirectoryDO coalesces filter updates via Alarms.",
  },
  {
    start: 220,
    tag: "SOVEREIGN CELLS",
    text: "Each jurisdiction runs its own SQLite Durable Object with SPO/POS/OSP quad indexes and write guards.",
  },
];

export const Scene2Topology: React.FC = () => {
  const frame = useCurrentFrame();
  const globalFrame = CHAPTERS[1].start + frame;
  const beat = getActiveBeatIndex(frame, BEATS);
  const pulsePos = interpolate(frame % 45, [0, 45], [0, 1]);

  return (
    <SceneShell
      chapterNum="02"
      chapterTitle="Cell Architecture"
      headline="Decoupled control plane, edge KV read layer, and 12 isolated SQLite cells."
      beats={BEATS}
      localFrame={frame}
      globalFrame={globalFrame}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1.45fr 1fr", gap: 26, height: "100%" }}>
        {/* Left: Crisp Architectural Topology Diagram */}
        <div
          style={{
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 10,
            padding: 24,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* Tier 1: Edge Worker */}
          <div
            style={{
              ...revealStyle(frame, 4),
              ...spotlightStyle(beat === 0, true),
              backgroundColor: COLORS.ink,
              color: "#FFFFFF",
              borderRadius: 8,
              padding: "16px 22px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 12, color: "#93C5FD" }}>
                UNIFIED CLOUDFLARE WORKER (36 KiB GZIPPED · 1 ms STARTUP)
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 2 }}>
                Edge Router, Multi-Hop Planner &amp; Static Assets
              </div>
            </div>
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 12.5,
                backgroundColor: "rgba(255,255,255,0.1)",
                padding: "6px 12px",
                borderRadius: 6,
              }}
            >
              run_worker_first: [&quot;/api/*&quot;]
            </div>
          </div>

          {/* Tier 2: KV Read Layer + Control Plane DirectoryDO */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              margin: "14px 0",
            }}
          >
            <div
              style={{
                ...revealStyle(frame, 105),
                ...spotlightStyle(beat === 1, frame >= 102),
                backgroundColor: COLORS.accentSoft,
                border: `1.5px solid ${COLORS.accent}`,
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ fontFamily: FONT_MONO, fontSize: 12, fontWeight: 700, color: COLORS.accent }}>
                FAST READ PATH (GLOBAL EDGE)
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>Cloudflare KV Manifest</div>
              <div style={{ fontSize: 13.5, color: COLORS.muted, marginTop: 5, lineHeight: 1.45 }}>
                1 consolidated key (<code>routing:manifest</code>, ~72 KB) holds all 12 compacted
                Bloom bitsets for parallel global reads.
              </div>
            </div>

            <div
              style={{
                ...revealStyle(frame, 120),
                ...spotlightStyle(beat === 1, frame >= 115),
                backgroundColor: COLORS.bg,
                border: `1px solid ${COLORS.borderStrong}`,
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ fontFamily: FONT_MONO, fontSize: 12, fontWeight: 700, color: COLORS.subtle }}>
                LOW-QPS CONTROL PLANE (STRICT)
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>DirectoryDO (SQLite)</div>
              <div style={{ fontSize: 13.5, color: COLORS.muted, marginTop: 5, lineHeight: 1.45 }}>
                Tracks physical DO generations, monotonic <code>(generation, filterEpoch)</code>{" "}
                fencing, and DO Alarm KV write-coalescing (1 write/sec safe).
              </div>
            </div>
          </div>

          {/* Animated Flow Connector */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "6px 14px",
              backgroundColor: COLORS.surfaceSub,
              borderRadius: 6,
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              color: COLORS.accent,
              fontWeight: 600,
              marginBottom: 12,
            }}
          >
            <span>Direct Durable Object RPC (Pruned Scatter-Gather)</span>
            <span style={{ opacity: 0.4 + 0.6 * Math.sin(pulsePos * Math.PI) }}>
              ● ● ● 1500 ms per-cell timeout
            </span>
          </div>

          {/* Tier 3: 12 Sovereign Regional Cells */}
          <div
            style={{
              ...spotlightStyle(beat === 2, true),
              padding: 10,
              borderRadius: 8,
            }}
          >
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 11.5,
                fontWeight: 700,
                color: COLORS.subtle,
                marginBottom: 8,
                textTransform: "uppercase",
              }}
            >
              Data Plane: 12 Isolated RegionCellDO Instances (SQLite + Counting Bloom Filter)
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 9 }}>
              {CELLS.map((id, idx) => (
                <div
                  key={id}
                  style={{
                    ...revealStyle(frame, 20 + idx * 4, 8),
                    padding: "9px 11px",
                    borderRadius: 6,
                    backgroundColor: COLORS.bg,
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 13.5 }}>{id}</span>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 99,
                        backgroundColor: COLORS.ok,
                      }}
                    />
                  </div>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: COLORS.subtle, marginTop: 2 }}>
                    SQLite · SPO/POS/OSP
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Inside a Single RegionCellDO */}
        <div
          style={{
            ...revealStyle(frame, 215),
            ...spotlightStyle(beat === 2, frame >= 210),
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
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 12.5,
                fontWeight: 700,
                color: COLORS.accent,
                textTransform: "uppercase",
                marginBottom: 6,
              }}
            >
              Inside Every RegionCellDO
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}>
              Single-threaded serializable RDF quad store
            </div>

            <div
              style={{
                backgroundColor: COLORS.bg,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 8,
                padding: 15,
                fontFamily: FONT_MONO,
                fontSize: 13,
                lineHeight: 1.55,
                color: COLORS.ink,
                marginBottom: 16,
              }}
            >
              <div style={{ color: COLORS.accent, fontWeight: 700 }}>-- Atomic SQLite TX (0 awaits)</div>
              <div>quads(s, p, o, o_type, g)</div>
              <div style={{ color: COLORS.subtle }}>  INDEX idx_pos(p, o, s)</div>
              <div style={{ color: COLORS.subtle }}>  INDEX idx_osp(o, s, p)</div>
              <div style={{ marginTop: 8 }}>entity_refs(entity_hash, ref_count)</div>
              <div style={{ color: COLORS.subtle }}>  -- Prevents 4-bit CBF overflow</div>
              <div style={{ marginTop: 8 }}>cell_state(cbf_b64, filter_epoch, chaos)</div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                [
                  "1. Write-Time Ontology Validator",
                  "Enforces AML predicates, positive amounts, and jurisdiction ownership before commit.",
                ],
                [
                  "2. Debounced DO Alarm Sync",
                  "Compacts 4-bit Counting Bloom Filter into a 6 KB bitset pushed to DirectoryDO.",
                ],
                [
                  "3. Fast (KV) vs Strict (DO) Mode",
                  "Toggle between edge-cached KV reads and linearizable control-plane reads per query.",
                ],
              ].map(([title, desc]) => (
                <div
                  key={title}
                  style={{
                    padding: "11px 13px",
                    borderRadius: 8,
                    backgroundColor: COLORS.bg,
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 2 }}>{title}</div>
                  <div style={{ fontSize: 13.5, color: COLORS.muted, lineHeight: 1.4 }}>{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </SceneShell>
  );
};
