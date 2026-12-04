import React from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { Scene1Business } from "./scenes/Scene1Business";
import { Scene2Topology } from "./scenes/Scene2Topology";
import { Scene3BloomRouting } from "./scenes/Scene3BloomRouting";
import { Scene4IsolationChaos } from "./scenes/Scene4IsolationChaos";
import { Scene5SemanticWasm } from "./scenes/Scene5SemanticWasm";
import { Scene6Outro } from "./scenes/Scene6Outro";
import { CHAPTERS, COLORS } from "./theme";

const FadeWrap: React.FC<{ durationInFrames: number; children: React.ReactNode }> = ({
  durationInFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, 12, durationInFrames - 12, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};

export const TanisShowcase: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
      <Sequence from={CHAPTERS[0].start} durationInFrames={CHAPTERS[0].duration}>
        <FadeWrap durationInFrames={CHAPTERS[0].duration}>
          <Scene1Business />
        </FadeWrap>
      </Sequence>

      <Sequence from={CHAPTERS[1].start} durationInFrames={CHAPTERS[1].duration}>
        <FadeWrap durationInFrames={CHAPTERS[1].duration}>
          <Scene2Topology />
        </FadeWrap>
      </Sequence>

      <Sequence from={CHAPTERS[2].start} durationInFrames={CHAPTERS[2].duration}>
        <FadeWrap durationInFrames={CHAPTERS[2].duration}>
          <Scene3BloomRouting />
        </FadeWrap>
      </Sequence>

      <Sequence from={CHAPTERS[3].start} durationInFrames={CHAPTERS[3].duration}>
        <FadeWrap durationInFrames={CHAPTERS[3].duration}>
          <Scene4IsolationChaos />
        </FadeWrap>
      </Sequence>

      <Sequence from={CHAPTERS[4].start} durationInFrames={CHAPTERS[4].duration}>
        <FadeWrap durationInFrames={CHAPTERS[4].duration}>
          <Scene5SemanticWasm />
        </FadeWrap>
      </Sequence>

      <Sequence from={CHAPTERS[5].start} durationInFrames={CHAPTERS[5].duration}>
        <FadeWrap durationInFrames={CHAPTERS[5].duration}>
          <Scene6Outro />
        </FadeWrap>
      </Sequence>
    </AbsoluteFill>
  );
};
