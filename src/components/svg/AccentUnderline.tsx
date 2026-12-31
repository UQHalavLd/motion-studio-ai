import React from 'react';
import { Easing } from 'remotion';
import { THEME } from '../../lib/theme';
import { AnimatedPath } from './AnimatedPath';

export interface AccentUnderlineProps {
  startFrame?: number;
  durationFrames?: number;
  color?: string;
  strokeWidth?: number;
  height?: number;
}

/**
 * Hand-drawn organic SVG underline stroke drawn smoothly beneath emphasized words.
 */
export const AccentUnderline: React.FC<AccentUnderlineProps> = ({
  startFrame = 10,
  durationFrames = 22,
  color = THEME.accent.primary,
  strokeWidth = 5.5,
  height = 16,
}) => {
  return (
    <svg
      viewBox="0 0 220 24"
      preserveAspectRatio="none"
      style={{
        position: 'absolute',
        left: '-2%',
        bottom: -height + 3,
        width: '104%',
        height,
        overflow: 'visible',
        pointerEvents: 'none',
      }}
    >
      <AnimatedPath
        d="M 4 17 C 62 9, 146 6, 216 12"
        startFrame={startFrame}
        durationFrames={durationFrames}
        stroke={color}
        strokeWidth={strokeWidth}
        easing={Easing.out(Easing.cubic)}
      />
      <AnimatedPath
        d="M 24 21 C 94 14, 158 14, 204 17"
        startFrame={startFrame + 6}
        durationFrames={Math.max(12, Math.round(durationFrames * 0.7))}
        stroke={color}
        strokeWidth={strokeWidth * 0.55}
        strokeOpacity={0.65}
        easing={Easing.out(Easing.cubic)}
      />
    </svg>
  );
};
