import React from "react";
import { interpolate, spring } from "remotion";

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const COLORS = {
  bg: "#F8F9FA",
  surface: "#FFFFFF",
  surfaceSub: "#F1F5F9",
  border: "#E2E6EC",
  borderStrong: "#CBD5E1",
  ink: "#0F172A",
  muted: "#475569",
  subtle: "#64748B",
  accent: "#1D4ED8",
  accentSoft: "#EFF6FF",
  accentBorder: "#BFDBFE",
  ok: "#15803D",
  okBg: "#F0FDF4",
  okBorder: "#BBF7D0",
  warn: "#B45309",
  warnBg: "#FFFBEB",
  warnBorder: "#FDE68A",
  danger: "#B91C1C",
  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA",
};

export const FONT_SANS =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
export const FONT_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

export const CHAPTERS = [
  { num: "01", label: "Business Context", start: 0, duration: 330 },
  { num: "02", label: "Cell Architecture", start: 330, duration: 330 },
  { num: "03", label: "Bloom Routing", start: 660, duration: 390 },
  { num: "04", label: "Chaos & Evacuation", start: 1050, duration: 300 },
  { num: "05", label: "Oxigraph WASM & AI", start: 1350, duration: 210 },
  { num: "06", label: "Live Deployment", start: 1560, duration: 120 },
] as const;

export const TOTAL_FRAMES = 1680; // 56s @ 30fps, zero dead air

export interface TimedBeat {
  start: number;
  tag: string;
  text: string;
}

export function getActiveBeatIndex(frame: number, beats: TimedBeat[]): number {
  let active = 0;
  for (let i = 0; i < beats.length; i++) {
    if (frame >= beats[i]!.start) active = i;
  }
  return active;
}

export function revealStyle(
  frame: number,
  delay = 0,
  distance = 18
): React.CSSProperties {
  const prog = spring({
    frame: Math.max(0, frame - delay),
    fps: FPS,
    config: { damping: 18, stiffness: 135, mass: 0.65 },
  });
  return {
    opacity: interpolate(prog, [0, 1], [0, 1]),
    transform: `translateY(${interpolate(prog, [0, 1], [distance, 0])}px)`,
  };
}

export function spotlightStyle(isFocused: boolean, hasAppeared: boolean): React.CSSProperties {
  if (!hasAppeared) return { opacity: 0 };
  return {
    opacity: isFocused ? 1 : 0.48,
    boxShadow: isFocused ? "0 0 0 2px #1D4ED8, 0 10px 24px rgba(15, 23, 42, 0.06)" : "none",
    transition: "opacity 0.2s ease",
  };
}

export const SceneShell: React.FC<{
  chapterNum: string;
  chapterTitle: string;
  headline: string;
  beats: TimedBeat[];
  localFrame: number;
  globalFrame: number;
  children: React.ReactNode;
}> = ({ chapterNum, chapterTitle, headline, beats, localFrame, globalFrame, children }) => {
  const progressPct = Math.min(100, Math.max(0, (globalFrame / TOTAL_FRAMES) * 100));
  const beatIdx = getActiveBeatIndex(localFrame, beats);
  const currentBeat = beats[beatIdx]!;
  const beatLocalFrame = Math.max(0, localFrame - currentBeat.start);
  const captionAnim = spring({
    frame: beatLocalFrame,
    fps: FPS,
    config: { damping: 20, stiffness: 150, mass: 0.6 },
  });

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
        justifyContent: "space-between",
        padding: "36px 64px 32px",
        boxSizing: "border-box",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Top Progress Bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 5,
          backgroundColor: COLORS.border,
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: "100%",
            backgroundColor: COLORS.accent,
          }}
        />
      </div>

      {/* Top Chrome Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingBottom: 18,
          borderBottom: `1px solid ${COLORS.border}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 7,
              backgroundColor: COLORS.accent,
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 18,
            }}
          >
            T
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, letterSpacing: "0.14em" }}>TANIS</div>
            <div style={{ fontSize: 12.5, color: COLORS.subtle }}>
              Sovereign Financial Crime Intelligence
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {CHAPTERS.slice(0, 5).map((ch) => {
            const active = ch.num === chapterNum;
            return (
              <div
                key={ch.num}
                style={{
                  padding: "6px 14px",
                  borderRadius: 6,
                  fontSize: 13,
                  fontWeight: active ? 700 : 500,
                  backgroundColor: active ? COLORS.accentSoft : "transparent",
                  color: active ? COLORS.accent : COLORS.subtle,
                  border: `1px solid ${active ? COLORS.accentBorder : "transparent"}`,
                }}
              >
                <span style={{ fontFamily: FONT_MONO, marginRight: 6 }}>{ch.num}</span>
                {ch.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Scene Title Block */}
      <div style={{ marginTop: 14, marginBottom: 12 }}>
        <div
          style={{
            fontFamily: FONT_MONO,
            fontSize: 13,
            fontWeight: 700,
            color: COLORS.accent,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            marginBottom: 4,
          }}
        >
          {chapterNum} / {chapterTitle}
        </div>
        <div
          style={{
            fontSize: 36,
            fontWeight: 800,
            letterSpacing: "-0.025em",
            lineHeight: 1.12,
            color: COLORS.ink,
          }}
        >
          {headline}
        </div>
      </div>

      {/* Prominent Player-Safe Narrative Caption Banner (Above Content, Never Covered by Scrubber) */}
      <div
        style={{
          marginBottom: 18,
          padding: "16px 24px",
          backgroundColor: COLORS.ink,
          color: "#FFFFFF",
          borderRadius: 10,
          borderLeft: `6px solid ${COLORS.accent}`,
          boxShadow: "0 8px 20px rgba(15, 23, 42, 0.12)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            opacity: interpolate(captionAnim, [0, 1], [0.15, 1]),
            transform: `translateY(${interpolate(captionAnim, [0, 1], [8, 0])}px)`,
          }}
        >
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 13.5,
              fontWeight: 800,
              color: "#FFFFFF",
              backgroundColor: COLORS.accent,
              padding: "6px 12px",
              borderRadius: 5,
              whiteSpace: "nowrap",
              letterSpacing: "0.05em",
            }}
          >
            {currentBeat.tag}
          </span>
          <span
            style={{
              fontSize: 25,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              lineHeight: 1.25,
            }}
          >
            {currentBeat.text}
          </span>
        </div>

        {/* Beat Progress Dots */}
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
          {beats.map((b, i) => (
            <div
              key={b.tag}
              style={{
                width: i === beatIdx ? 24 : 8,
                height: 8,
                borderRadius: 99,
                backgroundColor: i === beatIdx ? "#60A5FA" : "#475569",
              }}
            />
          ))}
        </div>
      </div>

      {/* Main Content Body (Bottom safe padding keeps content clear of player controls) */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          paddingBottom: 24,
        }}
      >
        {children}
      </div>
    </div>
  );
};
