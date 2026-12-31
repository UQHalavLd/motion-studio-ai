import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_SANS, FONT_SERIF } from '../../lib/fonts';
import {
  clampInterpolate,
  getSpringProgress,
  type SpringPreset,
} from '../../lib/motion';
import { THEME } from '../../lib/theme';
import { SfxCue, type SfxType } from '../audio/SfxCue';

export type CardEntrance = 'slideUp' | 'slideLeft' | 'slideRight' | 'scalePop';

export interface AnimatedCardProps {
  title: string;
  subtitle?: string;
  metric?: string;
  badge?: string;
  accentColor?: string;
  delay?: number;
  exitFrame?: number;
  entrance?: CardEntrance;
  preset?: SpringPreset;
  highlight?: boolean;
  dimmed?: boolean;
  onDark?: boolean;
  progressValue?: number;
  width?: number | string;
  sfx?: SfxType | 'none';
  sfxVolume?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * Rounded (#EAE2D3, radius 16px) editorial info card with Playfair Display heading,
 * Inter body/labels, spring entrance, and 15%-volume pop/whoosh SFX.
 */
export const AnimatedCard: React.FC<AnimatedCardProps> = ({
  title,
  subtitle,
  metric,
  badge,
  accentColor = THEME.accent.primary,
  delay = 0,
  exitFrame,
  entrance = 'slideUp',
  preset = 'snappy',
  highlight = false,
  dimmed = false,
  onDark = false,
  progressValue,
  width = '100%',
  sfx = 'pop',
  sfxVolume = 0.15,
  style,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = getSpringProgress({
    frame,
    fps,
    delay,
    preset,
    clamp: false,
  });

  const enterOpacity = clampInterpolate(frame - delay, [0, 9], [0, 1]);

  let exitOpacity = 1;
  let exitOffsetY = 0;
  if (exitFrame !== undefined) {
    exitOpacity = clampInterpolate(frame, [exitFrame, exitFrame + 10], [1, 0]);
    exitOffsetY = clampInterpolate(frame, [exitFrame, exitFrame + 10], [0, -20]);
  }

  let transform = '';
  switch (entrance) {
    case 'slideUp': {
      const y = (1 - enter) * 48 + exitOffsetY;
      const scale = 0.96 + enter * 0.04;
      transform = `translateY(${y}px) scale(${scale})`;
      break;
    }
    case 'slideLeft': {
      const x = (1 - enter) * 64;
      transform = `translate3d(${x}px, ${exitOffsetY}px, 0)`;
      break;
    }
    case 'slideRight': {
      const x = (1 - enter) * -64;
      transform = `translate3d(${x}px, ${exitOffsetY}px, 0)`;
      break;
    }
    case 'scalePop': {
      const scale = 0.8 + enter * 0.2;
      transform = `translateY(${exitOffsetY}px) scale(${scale})`;
      break;
    }
  }

  const hairlineProgress = clampInterpolate(frame - delay, [3, 20], [0, 1]);
  const barProgress =
    progressValue !== undefined
      ? clampInterpolate(frame - delay, [8, 32], [0, progressValue])
      : 0;

  const baseOpacity = enterOpacity * exitOpacity * (dimmed ? 0.48 : 1);

  return (
    <>
      {sfx !== 'none' && (
        <SfxCue type={sfx} from={delay} volume={sfxVolume} />
      )}
      <div
        style={{
          position: 'relative',
          width,
          boxSizing: 'border-box',
          borderRadius: THEME.card.radius,
          backgroundColor: THEME.card.bg,
          border: `1px solid ${
            highlight ? accentColor : THEME.card.border
          }`,
          boxShadow: onDark ? THEME.card.shadowDark : THEME.card.shadowLight,
          padding: '26px 28px',
          opacity: baseOpacity,
          transform,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          fontFamily: FONT_SANS,
          ...style,
        }}
      >
        {/* Top terracotta accent hairline */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            height: 4,
            width: `${hairlineProgress * 100}%`,
            backgroundColor: accentColor,
          }}
        />

        {/* Badge & optional metric */}
        {(badge || metric) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            {badge ? (
              <span
                style={{
                  fontFamily: FONT_SANS,
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: accentColor,
                  backgroundColor: `${accentColor}1a`,
                  border: `1px solid ${accentColor}45`,
                  borderRadius: THEME.radius.pill,
                  padding: '5px 12px',
                }}
              >
                {badge}
              </span>
            ) : (
              <span />
            )}

            {metric && (
              <span
                style={{
                  fontFamily: FONT_SERIF,
                  fontSize: 28,
                  fontWeight: 700,
                  color: accentColor,
                  letterSpacing: '-0.02em',
                }}
              >
                {metric}
              </span>
            )}
          </div>
        )}

        {/* Title (Playfair Display) & subtitle (Inter) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div
            style={{
              fontFamily: FONT_SERIF,
              fontSize: 29,
              fontWeight: 700,
              lineHeight: 1.2,
              color: THEME.card.text,
              letterSpacing: '-0.015em',
            }}
          >
            {title}
          </div>
          {subtitle && (
            <div
              style={{
                fontFamily: FONT_SANS,
                fontSize: 17,
                fontWeight: 500,
                lineHeight: 1.48,
                color: THEME.card.secondary,
              }}
            >
              {subtitle}
            </div>
          )}
        </div>

        {children}

        {/* Optional progress bar */}
        {progressValue !== undefined && (
          <div style={{ marginTop: 6 }}>
            <div
              style={{
                width: '100%',
                height: 7,
                borderRadius: THEME.radius.pill,
                backgroundColor: 'rgba(43, 35, 29, 0.1)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${barProgress}%`,
                  height: '100%',
                  borderRadius: THEME.radius.pill,
                  backgroundColor: accentColor,
                }}
              />
            </div>
          </div>
        )}
      </div>
    </>
  );
};
