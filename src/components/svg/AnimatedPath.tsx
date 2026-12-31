import React, { useMemo } from 'react';
import { Easing, useCurrentFrame } from 'remotion';
import { evolvePath, getLength, getPointAtLength } from '@remotion/paths';
import { clampInterpolate } from '../../lib/motion';
import { THEME } from '../../lib/theme';

export interface AnimatedPathProps {
  d: string;
  startFrame?: number;
  durationFrames?: number;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  fillFadeDelay?: number;
  easing?: (t: number) => number;
  showLeadDot?: boolean;
  leadDotRadius?: number;
  leadDotColor?: string;
  glow?: boolean;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeOpacity?: number;
}

/**
 * Draws any SVG path frame-by-frame using `@remotion/paths` (`evolvePath`).
 * Optionally tracks a lead dot along the drawn stroke tip via `getPointAtLength`.
 */
export const AnimatedPath: React.FC<AnimatedPathProps> = ({
  d,
  startFrame = 0,
  durationFrames = 36,
  stroke = THEME.accent.primary,
  strokeWidth = 4,
  fill = 'none',
  fillFadeDelay = 10,
  easing = Easing.inOut(Easing.cubic),
  showLeadDot = false,
  leadDotRadius = 5,
  leadDotColor,
  glow = false,
  strokeLinecap = 'round',
  strokeLinejoin = 'round',
  strokeOpacity = 1,
}) => {
  const frame = useCurrentFrame();

  const totalLength = useMemo(() => getLength(d), [d]);

  const rawProgress = clampInterpolate(
    frame,
    [startFrame, startFrame + Math.max(1, durationFrames)],
    [0, 1],
    easing,
  );
  const progress = Math.max(0, Math.min(1, rawProgress));

  const { strokeDasharray, strokeDashoffset } = evolvePath(progress, d);

  const hasFill = fill !== 'none' && fill !== 'transparent';
  const fillOpacity = hasFill
    ? clampInterpolate(
        frame,
        [startFrame + fillFadeDelay, startFrame + fillFadeDelay + 16],
        [0, 1],
      )
    : 0;

  const leadPoint =
    showLeadDot && progress > 0.01 && progress < 0.995 && totalLength > 0
      ? getPointAtLength(d, progress * totalLength)
      : null;

  const dotFill = leadDotColor ?? stroke;

  return (
    <g>
      {hasFill && (
        <path d={d} fill={fill} fillOpacity={fillOpacity} stroke="none" />
      )}
      {glow && progress > 0 && (
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth * 2.1}
          strokeOpacity={0.16}
          strokeLinecap={strokeLinecap}
          strokeLinejoin={strokeLinejoin}
          strokeDasharray={strokeDasharray}
          strokeDashoffset={strokeDashoffset}
        />
      )}
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeOpacity={progress > 0 ? strokeOpacity : 0}
        strokeLinecap={strokeLinecap}
        strokeLinejoin={strokeLinejoin}
        strokeDasharray={strokeDasharray}
        strokeDashoffset={strokeDashoffset}
      />
      {leadPoint && (
        <>
          <circle
            cx={leadPoint.x}
            cy={leadPoint.y}
            r={leadDotRadius * 2}
            fill={dotFill}
            fillOpacity={0.22}
          />
          <circle
            cx={leadPoint.x}
            cy={leadPoint.y}
            r={leadDotRadius}
            fill={THEME.accent.cream}
            stroke={dotFill}
            strokeWidth={2.5}
          />
        </>
      )}
    </g>
  );
};
