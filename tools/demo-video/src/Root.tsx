import React from "react";
import { Composition } from "remotion";
import { TanisShowcase } from "./TanisShowcase";
import { FPS, HEIGHT, TOTAL_FRAMES, WIDTH } from "./theme";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="TanisShowcase"
      component={TanisShowcase}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  );
};
