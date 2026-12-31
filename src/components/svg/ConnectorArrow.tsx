import React, { useMemo } from 'react';
import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion';
import {
  evolvePath,
  getLength,
  getPointAtLength,
  getTangentAtLength,
} from '@remotion/paths';
import { clampInterpolate } from '../../lib/motion';
import { THEME } from '../../lib/theme';
import { SfxCue } from '../audio/SfxCue';

export interface Point {
  x: number;
  y: number;
}

export interface ConnectorArrowConfig {
  id: string;
  d?: string;
  from?: Point;
  to?: Point;
  curvature?: number;
  startFrame?: number;
  durationFrames?: number;
  color?: string;
  strokeWidth?: number;
  dashed?: boolean;
  playSfx?: boolean;
  sfxVolume?: number;
}

export function buildCurvedConnectorPath(
  from: Point,
  to: Point,
  curvature = -64,
): string {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2 + curvature;
  return `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
}

export interface ConnectorArrowSvgProps {
  d?: string;
  from?: Point;
  to?: Point;
  curvature?: number;
  startFrame?: number;
  durationFrames?: number;
  color?: string;
  strokeWidth?: number;
  dashed?: boolean;
  showGuideTrack?: boolean;
}

/**
 * Animated SVG curved connector ending in a hand-drawn open-V arrowhead
 * oriented along the curve tangent. Must be mounted inside an `<svg>`.
 */
export const ConnectorArrowSvg: React.FC<ConnectorArrowSvgProps> = ({
  d,
  from,
  to,
  curvature = -64,
  startFrame = 0,
  durationFrames = 28,
  color = THEME.accent.primary,
  strokeWidth = 3.5,
  dashed = false,
  showGuideTrack = false,
}) => {
  const frame = useCurrentFrame();

  const resolvedPath = useMemo(() => {
    if (d) return d;
    if (from && to) return buildCurvedConnectorPath(from, to, curvature);
    return 'M 0 0 L 100 0';
  }, [d, from, to, curvature]);

  const totalLength = useMemo(() => getLength(resolvedPath), [resolvedPath]);

  const rawProgress = clampInterpolate(
    frame,
    [startFrame, startFrame + Math.max(1, durationFrames)],
    [0, 1],
    Easing.inOut(Easing.cubic),
  );
  const progress = Math.max(0, Math.min(1, rawProgress));

  const { strokeDasharray, strokeDashoffset } = evolvePath(
    progress,
    resolvedPath,
  );

  let tipPoint: Point | null = null;
  let tipAngle = 0;
  if (progress > 0.05 && totalLength > 0) {
    const dist = progress * totalLength;
    tipPoint = getPointAtLength(resolvedPath, dist);
    const tangent = getTangentAtLength(resolvedPath, dist);
    if (tangent) {
      tipAngle = (Math.atan2(tangent.y, tangent.x) * 180) / Math.PI;
    }
  }

  const arrowOpacity = clampInterpolate(progress, [0.05, 0.25], [0, 1]);

  return (
    <g>
      {showGuideTrack && (
        <path
          d={resolvedPath}
          fill="none"
          stroke={color}
          strokeOpacity={0.18}
          strokeWidth={strokeWidth * 0.75}
          strokeDasharray="6 8"
        />
      )}
      <path
        d={resolvedPath}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeOpacity={progress > 0 ? 1 : 0}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashed ? '8 8' : strokeDasharray}
        strokeDashoffset={dashed ? 0 : strokeDashoffset}
      />
      {tipPoint && (
        <g
          transform={`translate(${tipPoint.x}, ${tipPoint.y}) rotate(${tipAngle})`}
          opacity={arrowOpacity}
        >
          <path
            d="M -13 -8 L 1 0 L -13 8"
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </g>
  );
};

export interface CardConnectorOverlayProps {
  connectors: ConnectorArrowConfig[];
  viewBox?: string;
}

/**
 * Full-canvas overlay drawing animated SVG arrow curves between cards,
 * with optional 15%-volume pen-stroke SFX rendered outside `<svg>`.
 */
export const CardConnectorOverlay: React.FC<CardConnectorOverlayProps> = ({
  connectors,
  viewBox = '0 0 1920 1080',
}) => {
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg
        viewBox={viewBox}
        width="100%"
        height="100%"
        style={{ overflow: 'visible' }}
      >
        {connectors.map((c) => (
          <ConnectorArrowSvg
            key={c.id}
            d={c.d}
            from={c.from}
            to={c.to}
            curvature={c.curvature}
            startFrame={c.startFrame}
            durationFrames={c.durationFrames}
            color={c.color}
            strokeWidth={c.strokeWidth}
            dashed={c.dashed}
          />
        ))}
      </svg>

      {connectors.map((c) =>
        c.playSfx !== false ? (
          <SfxCue
            key={`${c.id}-sfx`}
            type="stroke"
            from={c.startFrame ?? 0}
            volume={c.sfxVolume ?? 0.15}
          />
        ) : null,
      )}
    </AbsoluteFill>
  );
};
