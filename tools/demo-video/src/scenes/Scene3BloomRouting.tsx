import React from "react";
import { interpolate, spring, useCurrentFrame } from "remotion";
import {
  CHAPTERS,
  COLORS,
  FONT_MONO,
  FPS,
  getActiveBeatIndex,
  revealStyle,
  SceneShell,
  spotlightStyle,
  type TimedBeat,
} from "../theme";

const ROUTING_CELLS = [
  { id: "us-east", label: "US East", hit: true },
  { id: "us-west", label: "US West", hit: false },
  { id: "eu-west", label: "EU West", hit: true },
  { id: "eu-central", label: "EU Central", hit: false },
  { id: "uk-lon", label: "UK London", hit: true },
  { id: "ch-zurich", label: "Zurich", hit: false },
  { id: "sg-apac", label: "Singapore", hit: false },
  { id: "jp-tokyo", label: "Tokyo", hit: false },
  { id: "hk-apac", label: "Hong Kong", hit: false },
  { id: "latam-br", label: "Brazil", hit: false },
  { id: "latam-mx", label: "Mexico", hit: false },
  { id: "ae-dubai", label: "Dubai", hit: false },
];

const BEATS: TimedBeat[] = [
  {
    start: 0,
    tag: "PRIVACY-PRESERVING HASH",
    text: "Bridge IDs double-hash into 6 KB Bloom filters (m=48,000, k=7). Zero raw PII leaves the vault.",
  },
  {
    start: 130,
    tag: "LIVE PRUNING",
    text: "Probing 12 bitsets takes microseconds: 3 matching vaults light up while 9 get pruned immediately.",
  },
  {
    start: 260,
    tag: "PRODUCTION PROOF",
    text: "Measured live on Cloudflare Edge: 95.5% vaults pruned, 0 misses, and 7.7x faster P50 latency.",
  },
];

export const Scene3BloomRouting: React.FC = () => {
  const frame = useCurrentFrame();
  const globalFrame = CHAPTERS[2].start + frame;
  const beat = getActiveBeatIndex(frame, BEATS);

  const probeDone = frame >= 215;
  const barProg = spring({
    frame: Math.max(0, frame - 265),
    fps: FPS,
    config: { damping: 18, stiffness: 90 },
  });

  const bloomP50Width = interpolate(barProg, [0, 1], [0, (7 / 110) * 100]);
  const naiveP50Width = interpolate(barProg, [0, 1], [0, (54 / 110) * 100]);
  const bloomMeanWidth = interpolate(barProg, [0, 1], [0, (18.5 / 110) * 100]);
  const naiveMeanWidth = interpolate(barProg, [0, 1], [0, (65.3 / 110) * 100]);

  return (
    <SceneShell
      chapterNum="03"
      chapterTitle="Bloom Filter Routing & Live Benchmarks"
      headline="Skip 95.5% of regional vaults in microseconds with zero false negatives."
      beats={BEATS}
      localFrame={frame}
      globalFrame={globalFrame}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 20, height: "100%" }}>
        {/* Top Split: Hashing Pipeline + 12-Cell Routing Map */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr", gap: 22, flex: 1 }}>
          {/* Left: Privacy-Preserving Bloom Math */}
          <div
            style={{
              ...revealStyle(frame, 4),
              ...spotlightStyle(beat === 0, true),
              backgroundColor: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              borderRadius: 10,
              padding: 22,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 12,
                  fontWeight: 700,
                  color: COLORS.accent,
                  marginBottom: 6,
                }}
              >
                KIRSCH-MITZENMACHER DOUBLE HASHING
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
                Irreversible edge membership test (~6 KB / vault)
              </div>

              <div
                style={{
                  backgroundColor: COLORS.bg,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 8,
                  padding: 15,
                  fontFamily: FONT_MONO,
                  fontSize: 13.5,
                  lineHeight: 1.6,
                }}
              >
                <div>
                  <span style={{ color: COLORS.subtle }}>seed   =</span>{" "}
                  <strong>urn:tanis:device:fp_mule_8842</strong>
                </div>
                <div>
                  <span style={{ color: COLORS.subtle }}>digest =</span> SHA-256(pepper || seed)
                </div>
                <div>
                  <span style={{ color: COLORS.subtle }}>idx_i  =</span> (h1 + i * h2) mod{" "}
                  <strong style={{ color: COLORS.accent }}>48,000</strong>{" "}
                  <span style={{ color: COLORS.subtle }}>(k = 7)</span>
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
              <div
                style={{
                  padding: 11,
                  borderRadius: 8,
                  backgroundColor: COLORS.bg,
                  border: `1px solid ${COLORS.border}`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: COLORS.subtle }}>
                  SELECTIVE INDEXING
                </div>
                <div style={{ fontSize: 13, color: COLORS.ink, marginTop: 4 }}>
                  Indexes bridge entities &amp; Accounts; skips Transfers &amp; Alerts to hold 1% FPR.
                </div>
              </div>
              <div
                style={{
                  padding: 11,
                  borderRadius: 8,
                  backgroundColor: COLORS.bg,
                  border: `1px solid ${COLORS.border}`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: COLORS.subtle }}>
                  SAFE RETRACTIONS
                </div>
                <div style={{ fontSize: 13, color: COLORS.ink, marginTop: 4 }}>
                  <code>entity_refs</code> increments CBF once (0-&gt;1) &amp; decrements once (1-&gt;0).
                </div>
              </div>
            </div>
          </div>

          {/* Right: Animated 12-Cell Routing Map */}
          <div
            style={{
              ...revealStyle(frame, 18),
              ...spotlightStyle(beat === 1, true),
              backgroundColor: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              borderRadius: 10,
              padding: 22,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: 18.5, fontWeight: 700 }}>
                  Live 12-Vault Bloom Probe (Hop 1 + Hop 2)
                </div>
                <div style={{ fontSize: 13, color: COLORS.muted }}>
                  Querying <code>fp_mule_8842</code> -&gt; auto-discovers bridge{" "}
                  <code>iban_mule_exit_01</code>
                </div>
              </div>
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "5px 11px",
                  borderRadius: 6,
                  backgroundColor: probeDone ? COLORS.okBg : COLORS.accentSoft,
                  color: probeDone ? COLORS.ok : COLORS.accent,
                  border: `1px solid ${probeDone ? COLORS.okBorder : COLORS.accentBorder}`,
                }}
              >
                {probeDone ? "9 / 12 VAULTS PRUNED (75%)" : "PROBING BITSETS..."}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 9, marginTop: 12 }}>
              {ROUTING_CELLS.map((cell, i) => {
                const probed = frame >= 135 + i * 6;
                const isHit = probed && cell.hit;
                const isPruned = probed && !cell.hit;

                return (
                  <div
                    key={cell.id}
                    style={{
                      padding: "10px 11px",
                      borderRadius: 7,
                      backgroundColor: isHit ? COLORS.accentSoft : COLORS.bg,
                      border: isHit
                        ? `1.5px solid ${COLORS.accent}`
                        : isPruned
                          ? `1px dashed ${COLORS.borderStrong}`
                          : `1px solid ${COLORS.border}`,
                      opacity: isPruned ? 0.55 : 1,
                    }}
                  >
                    <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 13.5 }}>
                      {cell.id}
                    </div>
                    <div style={{ fontSize: 11.5, color: COLORS.subtle }}>{cell.label}</div>
                    <div
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 10.5,
                        fontWeight: 700,
                        marginTop: 4,
                        color: isHit ? COLORS.accent : COLORS.subtle,
                      }}
                    >
                      {isHit ? "HIT · QUERIED" : isPruned ? "PRUNED" : "READY"}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom: Production Cloudflare Edge Benchmark Bar Chart */}
        <div
          style={{
            ...revealStyle(frame, 255),
            ...spotlightStyle(beat === 2, frame >= 250),
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 10,
            padding: "18px 24px",
            display: "grid",
            gridTemplateColumns: "1.4fr 1fr",
            gap: 26,
            alignItems: "center",
          }}
        >
          <div>
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 12,
                fontWeight: 700,
                color: COLORS.accent,
                marginBottom: 10,
              }}
            >
              LIVE CLOUDFLARE EDGE PRODUCTION BENCHMARK (39 QUERIES x 2 MODES · 4,633 QUADS)
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {[
                { label: "Bloom-Routed P50", val: "7.0 ms", pct: bloomP50Width, color: COLORS.accent },
                { label: "Naive 12-Cell P50", val: "54.0 ms", pct: naiveP50Width, color: "#94A3B8" },
                { label: "Bloom-Routed Mean", val: "18.5 ms", pct: bloomMeanWidth, color: COLORS.ok },
                { label: "Naive 12-Cell Mean", val: "65.3 ms", pct: naiveMeanWidth, color: "#CBD5E1" },
              ].map((row) => (
                <div
                  key={row.label}
                  style={{ display: "grid", gridTemplateColumns: "185px 1fr 82px", alignItems: "center", gap: 12 }}
                >
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.ink }}>{row.label}</span>
                  <div style={{ height: 17, backgroundColor: COLORS.surfaceSub, borderRadius: 4, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${Math.max(2, row.pct)}%`,
                        height: "100%",
                        backgroundColor: row.color,
                        borderRadius: 4,
                      }}
                    />
                  </div>
                  <span
                    style={{
                      fontFamily: FONT_MONO,
                      fontSize: 13.5,
                      fontWeight: 700,
                      textAlign: "right",
                      color: COLORS.ink,
                    }}
                  >
                    {row.val}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[
              ["95.5%", "Avg Vaults Pruned", COLORS.accent],
              ["7.7x", "Faster Edge P50", COLORS.ok],
              ["0", "False Negatives", COLORS.ink],
              ["0.00%", "Empirical Absent FPR", COLORS.ink],
            ].map(([big, lbl, col]) => (
              <div
                key={lbl}
                style={{
                  backgroundColor: COLORS.bg,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 8,
                  padding: "11px 14px",
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 26, fontWeight: 800, color: col }}>
                  {big}
                </div>
                <div style={{ fontSize: 12, color: COLORS.muted, fontWeight: 600 }}>{lbl}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SceneShell>
  );
};
