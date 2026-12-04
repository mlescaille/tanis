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
    tag: "BLAST-RADIUS ISOLATION",
    text: "Quarantine Europe mid-trace: US and UK keep answering while Tanis openly reports the gap.",
  },
  {
    start: 100,
    tag: "ONTOLOGY WRITE GUARD",
    text: "Corrupt cross-region writes reject atomically with HTTP 422 before touching SQLite or the CBF.",
  },
  {
    start: 200,
    tag: "ZERO-LOSS EVACUATION",
    text: "Evacuate eu-west live to a fresh Durable Object with SHA-256 checksum verification in 21 ms.",
  },
];

export const Scene4IsolationChaos: React.FC = () => {
  const frame = useCurrentFrame();
  const globalFrame = CHAPTERS[3].start + frame;
  const beat = getActiveBeatIndex(frame, BEATS);

  const evacSteps = [
    "1. Source eu-west:gen3 marked EVACUATING (read-only drain)",
    "2. Exported 385 canonical N-Quads + SHA-256 checksum",
    "3. Verified checksum & rebuilt 4-bit CBF in eu-west:gen4",
    "4. Atomic DirectoryDO pointer swap -> HEALTHY (21 ms)",
  ];

  return (
    <SceneShell
      chapterNum="04"
      chapterTitle="Blast-Radius Isolation & Live Evacuation"
      headline="When one region breaks, the other 11 vaults keep answering cleanly."
      beats={BEATS}
      localFrame={frame}
      globalFrame={globalFrame}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 22, height: "100%" }}>
        {/* Card 1: Regional Outage / Honest Partial Results */}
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
              FAULT #1 · EU-WEST QUARANTINED
            </span>
            <div style={{ fontSize: 21, fontWeight: 700, marginTop: 12, marginBottom: 8 }}>
              Honest partial visibility instead of silent lies
            </div>
            <div style={{ fontSize: 14.5, color: COLORS.muted, lineHeight: 1.5, marginBottom: 16 }}>
              When <code>eu-west</code> is quarantined or breaches the 1500 ms timeout, healthy
              jurisdictions still return verified facts while the response flags the exact blind
              spot.
            </div>

            <div style={{ display: "flex", gap: 9, marginBottom: 14 }}>
              <div
                style={{
                  flex: 1,
                  padding: 11,
                  borderRadius: 6,
                  backgroundColor: COLORS.okBg,
                  border: `1px solid ${COLORS.okBorder}`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 13.5 }}>us-east</div>
                <div style={{ fontSize: 11.5, color: COLORS.ok, fontWeight: 600 }}>HEALTHY · 9 quads</div>
              </div>
              <div
                style={{
                  flex: 1,
                  padding: 11,
                  borderRadius: 6,
                  backgroundColor: COLORS.okBg,
                  border: `1px solid ${COLORS.okBorder}`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 13.5 }}>uk-lon</div>
                <div style={{ fontSize: 11.5, color: COLORS.ok, fontWeight: 600 }}>HEALTHY · 8 quads</div>
              </div>
              <div
                style={{
                  flex: 1,
                  padding: 11,
                  borderRadius: 6,
                  backgroundColor: COLORS.dangerBg,
                  border: `1px solid ${COLORS.dangerBorder}`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 13.5 }}>eu-west</div>
                <div style={{ fontSize: 11.5, color: COLORS.danger, fontWeight: 600 }}>QUARANTINED</div>
              </div>
            </div>
          </div>

          <div
            style={{
              backgroundColor: COLORS.dangerBg,
              border: `1px solid ${COLORS.dangerBorder}`,
              borderRadius: 8,
              padding: 13,
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              color: COLORS.danger,
              lineHeight: 1.5,
            }}
          >
            {`{ "partial": true, "cellsUnavailable": ["eu-west"], "quads": 17 }`}
          </div>
        </div>

        {/* Card 2: Write-Time Ontology Guard */}
        <div
          style={{
            ...revealStyle(frame, 95),
            ...spotlightStyle(beat === 1, frame >= 92),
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
            <span
              style={{
                fontFamily: FONT_MONO,
                fontSize: 12,
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: 4,
                backgroundColor: COLORS.warnBg,
                color: COLORS.warn,
                border: `1px solid ${COLORS.warnBorder}`,
              }}
            >
              FAULT #2 · POISON WRITE GUARD
            </span>
            <div style={{ fontSize: 21, fontWeight: 700, marginTop: 12, marginBottom: 8 }}>
              Corrupt triples blocked before SQLite commit
            </div>
            <div style={{ fontSize: 14.5, color: COLORS.muted, lineHeight: 1.5, marginBottom: 16 }}>
              Every cell validates incoming N-Quads against the AML ontology inside its
              single-threaded boundary. Invalid batches reject atomically with structured
              diagnostics.
            </div>

            <div
              style={{
                backgroundColor: COLORS.bg,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 8,
                padding: 13,
                fontFamily: FONT_MONO,
                fontSize: 12.5,
                lineHeight: 1.6,
              }}
            >
              <div style={{ color: COLORS.danger, fontWeight: 700 }}>
                POST /api/cells/us-east/ingest -&gt; HTTP 422
              </div>
              <div style={{ marginTop: 8, color: COLORS.ink }}>
                • <strong>JURISDICTION_MISMATCH</strong>
              </div>
              <div style={{ color: COLORS.muted, paddingLeft: 14 }}>
                Account belongs to wrong-region
              </div>
              <div style={{ marginTop: 6, color: COLORS.ink }}>
                • <strong>INVALID_TRANSFER_AMOUNT</strong>
              </div>
              <div style={{ color: COLORS.muted, paddingLeft: 14 }}>
                amountUsd &apos;-5000&apos; must be &gt; 0
              </div>
            </div>
          </div>

          <div
            style={{
              padding: "11px 13px",
              borderRadius: 8,
              backgroundColor: COLORS.okBg,
              border: `1px solid ${COLORS.okBorder}`,
              color: COLORS.ok,
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            Zero dirty rows committed · Counting Bloom Filter untouched
          </div>
        </div>

        {/* Card 3: Zero-Loss Cell Evacuation */}
        <div
          style={{
            ...revealStyle(frame, 195),
            ...spotlightStyle(beat === 2, frame >= 192),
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
            <span
              style={{
                fontFamily: FONT_MONO,
                fontSize: 12,
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: 4,
                backgroundColor: COLORS.accentSoft,
                color: COLORS.accent,
                border: `1px solid ${COLORS.accentBorder}`,
              }}
            >
              OP #3 · LIVE CELL EVACUATION
            </span>
            <div style={{ fontSize: 21, fontWeight: 700, marginTop: 12, marginBottom: 8 }}>
              Zero-loss vault migration across DO generations
            </div>
            <div style={{ fontSize: 14.5, color: COLORS.muted, lineHeight: 1.5, marginBottom: 14 }}>
              Logical jurisdiction IDs decouple from physical Durable Object instances so any region
              can be evacuated and checksum-verified live.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {evacSteps.map((step, idx) => (
                <div
                  key={step}
                  style={{
                    ...revealStyle(frame, 206 + idx * 14, 8),
                    padding: "9px 11px",
                    borderRadius: 6,
                    backgroundColor: COLORS.bg,
                    border: `1px solid ${COLORS.border}`,
                    fontFamily: FONT_MONO,
                    fontSize: 12,
                    color: COLORS.ink,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span style={{ color: COLORS.ok, fontWeight: 800 }}>✓</span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              padding: "11px 13px",
              borderRadius: 8,
              backgroundColor: COLORS.accentSoft,
              border: `1px solid ${COLORS.accentBorder}`,
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              color: COLORS.accent,
              fontWeight: 700,
            }}
          >
            SHA-256: 1746aada47...ee8d2 · Verified in 21 ms
          </div>
        </div>
      </div>
    </SceneShell>
  );
};
