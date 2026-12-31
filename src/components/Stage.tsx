import React, { useId } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FONT_SANS } from '../lib/fonts';
import { clampInterpolate } from '../lib/motion';
import { STAGE_THEMES, THEME, type StageVariant } from '../lib/theme';

export interface StageProps {
  children: React.ReactNode;
  variant?: StageVariant;
  texture?: 'paper' | 'dots' | 'none';
  paddingX?: number;
  paddingY?: number;
}

/**
 * Editorial stage supporting warm cream (#F3EFE6), pastel lilac (#D8D0E5),
 * and dark espresso (#2B231D) grounds with a lightweight deterministic paper pattern.
 */
export const Stage: React.FC<StageProps> = ({
  children,
  variant = 'cream',
  texture = 'paper',
  paddingX = THEME.safePadding.x,
  paddingY = THEME.safePadding.y,
}) => {
  const frame = useCurrentFrame();
  const palette = STAGE_THEMES[variant];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const paperId = `stage-paper-${uid}`;
  const dotsId = `stage-dots-${uid}`;

  const textureOpacity = clampInterpolate(frame, [0, 8], [0, 1]);
  const fleckColor = palette.isDark
    ? 'rgba(243, 239, 230, 0.045)'
    : 'rgba(43, 35, 29, 0.04)';
  const lineColor = palette.isDark
    ? 'rgba(243, 239, 230, 0.024)'
    : 'rgba(43, 35, 29, 0.022)';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.bg,
        fontFamily: FONT_SANS,
        color: palette.text,
        overflow: 'hidden',
      }}
    >
      {/* Lightweight deterministic paper texture (avoids slow per-frame feTurbulence) */}
      {texture === 'paper' && (
        <svg
          width="100%"
          height="100%"
          style={{
            position: 'absolute',
            inset: 0,
            opacity: textureOpacity,
            pointerEvents: 'none',
          }}
        >
          <defs>
            <pattern
              id={paperId}
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="5" cy="7" r="0.8" fill={fleckColor} />
              <circle cx="19" cy="14" r="0.7" fill={fleckColor} />
              <circle cx="11" cy="21" r="0.6" fill={fleckColor} />
              <path
                d="M 0 12 L 24 12 M 12 0 L 12 24"
                stroke={lineColor}
                strokeWidth="0.6"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${paperId})`} />
        </svg>
      )}

      {texture === 'dots' && (
        <svg
          width="100%"
          height="100%"
          style={{
            position: 'absolute',
            inset: 0,
            opacity: 0.35 * textureOpacity,
            pointerEvents: 'none',
          }}
        >
          <defs>
            <pattern
              id={dotsId}
              width="36"
              height="36"
              patternUnits="userSpaceOnUse"
            >
              <circle
                cx="1.5"
                cy="1.5"
                r="1.1"
                fill={
                  palette.isDark
                    ? 'rgba(243, 239, 230, 0.22)'
                    : 'rgba(43, 35, 29, 0.16)'
                }
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${dotsId})`} />
        </svg>
      )}

      {/* Gentle editorial edge vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: palette.isDark
            ? 'radial-gradient(ellipse 80% 75% at 50% 45%, transparent 45%, rgba(16, 12, 9, 0.42) 100%)'
            : 'radial-gradient(ellipse 85% 80% at 50% 45%, transparent 55%, rgba(43, 35, 29, 0.07) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Safe-area content container */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          padding: `${paddingY}px ${paddingX}px`,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};
