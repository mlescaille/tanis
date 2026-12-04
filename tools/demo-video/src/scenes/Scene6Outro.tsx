import React from "react";
import { useCurrentFrame } from "remotion";
import { COLORS, FONT_MONO, FONT_SANS, HEIGHT, revealStyle, WIDTH } from "../theme";

const STACK_PILLS = [
  "Cloudflare Durable Objects (SQLite)",
  "Counting Bloom Filters",
  "Cloudflare KV",
  "RDF / N-Quads",
  "Oxigraph WASM",
  "Python + pyoxigraph",
];

export const Scene6Outro: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <div
      style={{
        width: WIDTH,
        height: HEIGHT,
        backgroundColor: COLORS.bg,
        color: COLORS.ink,
        fontFamily: FONT_SANS,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 72,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          ...revealStyle(frame, 4),
          backgroundColor: COLORS.surface,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 14,
          padding: "56px 76px",
          maxWidth: 1240,
          width: "100%",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: 12,
            backgroundColor: COLORS.accent,
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            fontSize: 30,
            marginBottom: 18,
          }}
        >
          T
        </div>

        <div
          style={{
            fontFamily: FONT_MONO,
            fontSize: 15,
            fontWeight: 800,
            letterSpacing: "0.24em",
            color: COLORS.accent,
            marginBottom: 12,
          }}
        >
          TANIS · LIVE NOW
        </div>

        <div
          style={{
            fontSize: 50,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.12,
            maxWidth: 960,
            marginBottom: 16,
          }}
        >
          Catch cross-border fraud rings without pooling customer data.
        </div>

        <div
          style={{
            fontSize: 20,
            color: COLORS.muted,
            marginBottom: 34,
            maxWidth: 820,
          }}
        >
          Try the live 12-vault workbench, quarantine Europe mid-trace, and execute SPARQL 1.1
          locally in your browser tab.
        </div>

        <div
          style={{
            ...revealStyle(frame, 18),
            display: "flex",
            gap: 18,
            marginBottom: 32,
            flexWrap: "wrap",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              padding: "15px 26px",
              borderRadius: 8,
              backgroundColor: COLORS.ink,
              color: "#FFFFFF",
              fontFamily: FONT_MONO,
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            https://tanis.thebes-labs.workers.dev
          </div>
          <div
            style={{
              padding: "15px 26px",
              borderRadius: 8,
              backgroundColor: COLORS.bg,
              border: `1px solid ${COLORS.borderStrong}`,
              color: COLORS.ink,
              fontFamily: FONT_MONO,
              fontSize: 20,
              fontWeight: 600,
            }}
          >
            github.com/mlescaille/tanis
          </div>
        </div>

        <div
          style={{
            ...revealStyle(frame, 32),
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            justifyContent: "center",
          }}
        >
          {STACK_PILLS.map((pill) => (
            <span
              key={pill}
              style={{
                fontFamily: FONT_MONO,
                fontSize: 13.5,
                fontWeight: 600,
                padding: "6px 14px",
                borderRadius: 6,
                backgroundColor: COLORS.surfaceSub,
                border: `1px solid ${COLORS.border}`,
                color: COLORS.muted,
              }}
            >
              {pill}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
