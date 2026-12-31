import React from 'react';
import { Easing } from 'remotion';
import { THEME } from '../../lib/theme';
import { AnimatedPath } from './AnimatedPath';

export interface AccentCircleProps {
  startFrame?: number;
  durationFrames?: number;
  color?: string;
  strokeWidth?: number;
}

/**
 * Hand-drawn organic oval loop drawn around an emphasized word.
 */
export const AccentCircle: React.FC<AccentCircleProps> = ({
  startFrame = 10,
  durationFrames = 28,
  color = THEME.accent.primary,
  strokeWidth = 4.5,
}) => {
  return (
    <svg
      viewBox="0 0 240 110"
      preserveAspectRatio="none"
      style={{
        position: 'absolute',
        left: '-14%',
        top: '-18%',
        width: '128%',
        height: '138%',
        overflow: 'visible',
        pointerEvents: 'none',
      }}
    >
      <AnimatedPath
        d="M 186 18 C 120 4, 24 14, 14 55 C 5 94, 86 105, 165 96 C 228 89, 236 44, 198 24 C 174 12, 134 10, 108 14"
        startFrame={startFrame}
        durationFrames={durationFrames}
        stroke={color}
        strokeWidth={strokeWidth}
        easing={Easing.out(Easing.cubic)}
      />
    </svg>
  );
};
