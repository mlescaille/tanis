import React from "react";
import { useCurrentFrame } from "remotion";
import {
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
    tag: "THE PROBLEM",
    text: "Cross-border fraud rings hide in the seams between isolated country ledgers.",
  },
  {
    start: 110,
    tag: "LEGACY TRADE-OFF",
    text: "Pooling PII into one warehouse expands breach risk. Broadcasting everywhere breaks tail latency.",
  },
  {
    start: 220,
    tag: "THE TANIS FLIP",
    text: "Keep every country inside its own SQLite vault and route traces via 6 KB edge Bloom filters.",
  },
];

export const Scene1Business: React.FC = () => {
  const frame = useCurrentFrame();
  const beat = getActiveBeatIndex(frame, BEATS);

  const rings = [
    {
      name: "Shared-Device Mule Ring",
      route: "US -> UK -> EU",
      detail: "1 device fingerprint controlling 3 accounts across 3 jurisdictions",
    },
    {
      name: "Cross-Border Structuring",
      route: "BR -> CH -> DXB",
      detail: "Sub-$10,000 transfers reconverging into an offshore shell company",
    },
    {
      name: "Hidden Sanctioned UBO",
      route: "SG -> HK -> DE",
      detail: "Multi-hop corporate ownership masking an EU/OFAC-flagged person",
    },
  ];

  return (
    <SceneShell
      chapterNum="01"
      chapterTitle="Business Context"
      headline="Catch cross-border fraud rings without pooling customer data."
      beats={BEATS}
      localFrame={frame}
      globalFrame={frame}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1.05fr 1fr 1fr", gap: 24, height: "100%" }}>
        {/* Column 1: Why AML & Cross-Border Graphs */}
        <div
          style={{
            ...revealStyle(frame, 4),
            ...spotlightStyle(beat === 0, true),
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 10,
            padding: 26,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 13,
                fontWeight: 700,
                color: COLORS.accent,
                textTransform: "uppercase",
                marginBottom: 8,
              }}
            >
              Why This Domain
            </div>
            <div style={{ fontSize: 23, fontWeight: 700, marginBottom: 10 }}>
              Money laundering happens in the seams between countries
            </div>
            <div style={{ fontSize: 15.5, color: COLORS.muted, lineHeight: 1.5, marginBottom: 18 }}>
              Each regional ledger looks clean in isolation. Only a multi-hop graph traversal across
              jurisdictions exposes the ring.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              {rings.map((r, idx) => (
                <div
                  key={r.name}
                  style={{
                    ...revealStyle(frame, 18 + idx * 16, 12),
                    padding: "13px 15px",
                    borderRadius: 8,
                    backgroundColor: COLORS.bg,
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 4,
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: 15.5 }}>{r.name}</span>
                    <span
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 12,
                        fontWeight: 700,
                        color: COLORS.accent,
                        backgroundColor: COLORS.accentSoft,
                        border: `1px solid ${COLORS.accentBorder}`,
                        padding: "2px 8px",
                        borderRadius: 4,
                      }}
                    >
                      {r.route}
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, color: COLORS.muted }}>{r.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Column 2: Centralized Graph Monolith Flaws */}
        <div
          style={{
            ...revealStyle(frame, 108),
            ...spotlightStyle(beat === 1, frame >= 105),
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.dangerBorder}`,
            borderRadius: 10,
            padding: 26,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div
              style={{
                display: "inline-block",
                fontFamily: FONT_MONO,
                fontSize: 12,
                fontWeight: 700,
                color: COLORS.danger,
                backgroundColor: COLORS.dangerBg,
                border: `1px solid ${COLORS.dangerBorder}`,
                padding: "4px 10px",
                borderRadius: 4,
                marginBottom: 12,
              }}
            >
              STATUS QUO #1: CENTRALIZED WAREHOUSE
            </div>
            <div style={{ fontSize: 23, fontWeight: 700, marginBottom: 10 }}>
              Kafka ETL into one Neo4j / TigerGraph cluster
            </div>
            <div style={{ fontSize: 15.5, color: COLORS.muted, lineHeight: 1.5, marginBottom: 20 }}>
              Copying EU, Swiss, UK, and US ledgers into one central graph creates severe business
              and operational risk.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              {[
                ["Single Catastrophic Breach Radius", "All countries' customer PII pooled in one target."],
                ["Data Residency & Partner Friction", "Cannot pool partner-bank records across legal borders."],
                ["Global Outage Blast Radius", "One country's spike or bad ingest degrades everyone."],
                ["Stale Batch Visibility", "Overnight ETL pipelines miss fast-moving mule rings."],
              ].map(([title, desc]) => (
                <div key={title} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <span style={{ color: COLORS.danger, fontWeight: 800, fontSize: 18 }}>✕</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15.5 }}>{title}</div>
                    <div style={{ fontSize: 13.5, color: COLORS.muted }}>{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Column 3: Naive Federation vs Tanis Thesis */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              ...revealStyle(frame, 125),
              ...spotlightStyle(beat === 1, frame >= 120),
              backgroundColor: COLORS.surface,
              border: `1px solid ${COLORS.warnBorder}`,
              borderRadius: 10,
              padding: 22,
              flex: 1,
            }}
          >
            <div
              style={{
                display: "inline-block",
                fontFamily: FONT_MONO,
                fontSize: 12,
                fontWeight: 700,
                color: COLORS.warn,
                backgroundColor: COLORS.warnBg,
                border: `1px solid ${COLORS.warnBorder}`,
                padding: "4px 10px",
                borderRadius: 4,
                marginBottom: 10,
              }}
            >
              STATUS QUO #2: NAIVE BROADCAST
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
              Query every regional DB on every alert
            </div>
            <div style={{ fontSize: 14.5, color: COLORS.muted, lineHeight: 1.5 }}>
              Preserves regional custody, but every search fans out to all N countries. P99 tail
              latency collapses to the slowest region, and one dead vault stalls the whole trace.
            </div>
          </div>

          <div
            style={{
              ...revealStyle(frame, 218),
              ...spotlightStyle(beat === 2, frame >= 215),
              backgroundColor: COLORS.accentSoft,
              border: `2px solid ${COLORS.accent}`,
              borderRadius: 10,
              padding: 22,
              flex: 1,
            }}
          >
            <div
              style={{
                display: "inline-block",
                fontFamily: FONT_MONO,
                fontSize: 12,
                fontWeight: 700,
                color: "#FFFFFF",
                backgroundColor: COLORS.accent,
                padding: "4px 10px",
                borderRadius: 4,
                marginBottom: 10,
              }}
            >
              THE TANIS ARCHITECTURE
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: COLORS.ink, marginBottom: 8 }}>
              Sovereign Regional Cells + Edge Bloom Routing
            </div>
            <div style={{ fontSize: 14.5, color: COLORS.ink, lineHeight: 1.5 }}>
              Keep every record inside its own isolated SQLite Durable Object. Share only a 6 KB
              anonymized Bloom filter so the edge skips 75 to 95% of vaults before touching any DB.
            </div>
          </div>
        </div>
      </div>
    </SceneShell>
  );
};
