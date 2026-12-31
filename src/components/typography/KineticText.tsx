import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_SANS, FONT_SERIF } from '../../lib/fonts';
import {
  clampInterpolate,
  getSpringProgress,
  staggerDelay,
} from '../../lib/motion';
import { THEME } from '../../lib/theme';
import { AccentCircle } from '../svg/AccentCircle';
import { AccentUnderline } from '../svg/AccentUnderline';

export type KineticMode =
  | 'slideUp'
  | 'scalePop'
  | 'blurReveal'
  | 'wave'
  | 'typewriter';

export type HighlightStyle = 'underline' | 'circle' | 'none';

export interface KineticTextProps {
  text: string;
  mode?: KineticMode;
  granularity?: 'word' | 'char';
  startFrame?: number;
  staggerFrames?: number;
  fontSize?: number;
  fontWeight?: number;
  fontVariant?: 'serif' | 'sans';
  color?: string;
  highlightWords?: string[];
  highlightColor?: string;
  highlightStyle?: HighlightStyle;
  underlineHighlights?: boolean;
  align?: 'left' | 'center' | 'right';
  maxWidth?: number | string;
  lineHeight?: number;
  letterSpacing?: string;
  mono?: boolean;
}

function normalizeToken(token: string): string {
  return token
    .replace(/[.,!?;:'"()[\]{}]/g, '')
    .toLocaleLowerCase('tr-TR');
}

/**
 * Editorial kinetic typography engine.
 * Uses Playfair Display (`serif`) for titles by default and Inter (`sans`) for UI labels,
 * with terracotta (#D95D39) hand-drawn underlines or hand-drawn circles on emphasized words.
 */
export const KineticText: React.FC<KineticTextProps> = ({
  text,
  mode = 'slideUp',
  granularity = 'word',
  startFrame = 0,
  staggerFrames = 4,
  fontSize = 72,
  fontWeight = 700,
  fontVariant = 'serif',
  color = THEME.accent.espresso,
  highlightWords = [],
  highlightColor = THEME.accent.primary,
  highlightStyle,
  underlineHighlights = false,
  align = 'center',
  maxWidth = 1440,
  lineHeight = 1.15,
  letterSpacing = '-0.02em',
  mono = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const resolvedHighlightStyle: HighlightStyle =
    highlightStyle ?? (underlineHighlights ? 'underline' : 'none');

  const normalizedHighlights = new Set(
    highlightWords.map((w) => normalizeToken(w)),
  );

  const fontFamily = mono || fontVariant === 'sans' ? FONT_SANS : FONT_SERIF;

  if (mode === 'typewriter') {
    const charsPerStep = Math.max(1, Math.round(staggerFrames));
    const localFrame = Math.max(0, frame - startFrame);
    const visibleChars = Math.min(
      text.length,
      Math.floor(localFrame / charsPerStep),
    );
    const cursorVisible = Math.floor(frame / 15) % 2 === 0;

    return (
      <div
        style={{
          fontFamily,
          fontSize,
          fontWeight,
          lineHeight,
          letterSpacing,
          color,
          textAlign: align,
          maxWidth,
        }}
      >
        <span>{text.slice(0, visibleChars)}</span>
        <span
          style={{
            display: 'inline-block',
            width: Math.max(3, Math.round(fontSize * 0.07)),
            height: fontSize * 0.88,
            marginLeft: 6,
            verticalAlign: 'middle',
            backgroundColor: highlightColor,
            opacity: cursorVisible ? 1 : 0,
          }}
        />
      </div>
    );
  }

  const words = text.split(/\s+/).filter(Boolean);
  const justifyContent =
    align === 'left'
      ? 'flex-start'
      : align === 'right'
        ? 'flex-end'
        : 'center';

  let charCounter = 0;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent,
        columnGap: Math.round(fontSize * 0.28),
        rowGap: Math.round(fontSize * 0.22),
        maxWidth,
        fontFamily,
        fontSize,
        fontWeight,
        lineHeight,
        letterSpacing,
        textAlign: align,
      }}
    >
      {words.map((word, wordIdx) => {
        const isHighlighted = normalizedHighlights.has(normalizeToken(word));
        const tokenColor = isHighlighted ? highlightColor : color;

        if (granularity === 'char') {
          const chars = Array.from(word);
          return (
            <span
              key={`${word}-${wordIdx}`}
              style={{
                position: 'relative',
                display: 'inline-flex',
                whiteSpace: 'nowrap',
              }}
            >
              {chars.map((char, cIdx) => {
                const idx = charCounter++;
                const delay = staggerDelay(idx, staggerFrames, startFrame);
                const { style: animStyle, masked } = computeTokenMotion({
                  frame,
                  fps,
                  delay,
                  mode,
                  fontSize,
                  index: idx,
                });

                const span = (
                  <span
                    key={`${char}-${cIdx}`}
                    style={{
                      display: 'inline-block',
                      color: tokenColor,
                      ...animStyle,
                    }}
                  >
                    {char}
                  </span>
                );

                return masked ? (
                  <span
                    key={`${char}-mask-${cIdx}`}
                    style={{ display: 'inline-block', overflow: 'hidden' }}
                  >
                    {span}
                  </span>
                ) : (
                  span
                );
              })}
              {isHighlighted && resolvedHighlightStyle === 'underline' && (
                <AccentUnderline
                  startFrame={startFrame + wordIdx * staggerFrames + 10}
                  color={highlightColor}
                />
              )}
              {isHighlighted && resolvedHighlightStyle === 'circle' && (
                <AccentCircle
                  startFrame={startFrame + wordIdx * staggerFrames + 10}
                  color={highlightColor}
                />
              )}
            </span>
          );
        }

        const delay = staggerDelay(wordIdx, staggerFrames, startFrame);
        const { style: animStyle, masked } = computeTokenMotion({
          frame,
          fps,
          delay,
          mode,
          fontSize,
          index: wordIdx,
        });

        const wordContent = (
          <span
            style={{
              display: 'inline-block',
              color: tokenColor,
              ...animStyle,
            }}
          >
            {word}
          </span>
        );

        return (
          <span
            key={`${word}-${wordIdx}`}
            style={{
              position: 'relative',
              display: 'inline-block',
            }}
          >
            {masked ? (
              <span
                style={{
                  display: 'inline-block',
                  overflow: 'hidden',
                  paddingBottom: '0.1em',
                  marginBottom: '-0.1em',
                }}
              >
                {wordContent}
              </span>
            ) : (
              wordContent
            )}
            {isHighlighted && resolvedHighlightStyle === 'underline' && (
              <AccentUnderline
                startFrame={delay + 4}
                durationFrames={16}
                color={highlightColor}
              />
            )}
            {isHighlighted && resolvedHighlightStyle === 'circle' && (
              <AccentCircle
                startFrame={delay + 4}
                durationFrames={16}
                color={highlightColor}
              />
            )}
          </span>
        );
      })}
    </div>
  );
};

interface TokenMotionParams {
  frame: number;
  fps: number;
  delay: number;
  mode: Exclude<KineticMode, 'typewriter'>;
  fontSize: number;
  index: number;
}

function computeTokenMotion({
  frame,
  fps,
  delay,
  mode,
  fontSize,
  index,
}: TokenMotionParams): { style: React.CSSProperties; masked: boolean } {
  switch (mode) {
    case 'slideUp': {
      const progress = getSpringProgress({
        frame,
        fps,
        delay,
        preset: 'snappy',
      });
      const opacity = clampInterpolate(frame - delay, [0, 8], [0, 1]);
      const y = (1 - progress) * fontSize * 1.15;
      return {
        masked: true,
        style: {
          transform: `translateY(${y}px)`,
          opacity,
        },
      };
    }
    case 'scalePop': {
      const pop = getSpringProgress({
        frame,
        fps,
        delay,
        preset: 'bouncy',
        clamp: false,
      });
      const opacity = clampInterpolate(frame - delay, [0, 6], [0, 1]);
      const scale = 0.5 + pop * 0.5;
      return {
        masked: false,
        style: {
          transform: `scale(${scale})`,
          opacity,
        },
      };
    }
    case 'blurReveal': {
      const progress = getSpringProgress({
        frame,
        fps,
        delay,
        preset: 'smooth',
      });
      const opacity = clampInterpolate(frame - delay, [0, 12], [0, 1]);
      const blur = (1 - progress) * 12;
      const y = (1 - progress) * 16;
      return {
        masked: false,
        style: {
          transform: `translateY(${y}px)`,
          filter: `blur(${blur.toFixed(2)}px)`,
          opacity,
        },
      };
    }
    case 'wave': {
      const enter = getSpringProgress({
        frame,
        fps,
        delay,
        preset: 'snappy',
      });
      const opacity = clampInterpolate(frame - delay, [0, 8], [0, 1]);
      const waveY = Math.sin(frame * 0.16 + index * 0.65) * 9 * enter;
      return {
        masked: false,
        style: {
          transform: `translateY(${waveY + (1 - enter) * 28}px)`,
          opacity,
        },
      };
    }
  }
}
