import React from 'react';
import { AbsoluteFill, Series, useCurrentFrame } from 'remotion';
import { FONT_SANS } from '../../lib/fonts';
import { clampInterpolate } from '../../lib/motion';
import { STAGE_THEMES, THEME, type StageVariant } from '../../lib/theme';
import { Stage } from '../Stage';
import { SfxCue, type SfxType } from '../audio/SfxCue';
import {
  KineticText,
  type HighlightStyle,
  type KineticMode,
} from './KineticText';

export interface KineticBeat {
  id: string;
  kicker?: string;
  text: string;
  subtitle?: string;
  durationInFrames: number;
  stageVariant?: StageVariant;
  mode?: KineticMode;
  granularity?: 'word' | 'char';
  highlightWords?: string[];
  highlightColor?: string;
  highlightStyle?: HighlightStyle;
  underlineHighlights?: boolean;
  fontSize?: number;
}

export interface KineticSequenceProps {
  beats: KineticBeat[];
  defaultStageVariant?: StageVariant;
  sfx?: SfxType | 'none';
  sfxVolume?: number;
}

const BeatSlide: React.FC<{
  beat: KineticBeat;
  stageVariant: StageVariant;
  sfx: SfxType | 'none';
  sfxVolume: number;
}> = ({ beat, stageVariant, sfx, sfxVolume }) => {
  const frame = useCurrentFrame();
  const palette = STAGE_THEMES[stageVariant];
  const exitStart = Math.max(8, beat.durationInFrames - 10);
  const exitOpacity = clampInterpolate(
    frame,
    [exitStart, beat.durationInFrames],
    [1, 0],
  );
  const exitScale = clampInterpolate(
    frame,
    [exitStart, beat.durationInFrames],
    [1, 0.97],
  );
  const kickerOpacity = clampInterpolate(frame, [0, 9], [0, 1]);
  const subtitleOpacity = clampInterpolate(frame, [12, 24], [0, 1]);
  const subtitleY = clampInterpolate(frame, [12, 24], [14, 0]);

  const accent = beat.highlightColor ?? THEME.accent.primary;
  const resolvedStyle: HighlightStyle =
    beat.highlightStyle ?? (beat.underlineHighlights ? 'underline' : 'none');

  const content = (
    <AbsoluteFill
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 110px',
        gap: 28,
        opacity: exitOpacity,
        transform: `scale(${exitScale})`,
      }}
    >
      {sfx !== 'none' && <SfxCue type={sfx} from={0} volume={sfxVolume} />}
      {resolvedStyle !== 'none' &&
        beat.highlightWords &&
        beat.highlightWords.length > 0 && (
          <SfxCue type="stroke" from={14} volume={sfxVolume} />
        )}

      {beat.kicker && (
        <div
          style={{
            fontFamily: FONT_SANS,
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: accent,
            backgroundColor: `${accent}18`,
            border: `1px solid ${accent}45`,
            borderRadius: THEME.radius.pill,
            padding: '8px 20px',
            opacity: kickerOpacity,
          }}
        >
          {beat.kicker}
        </div>
      )}

      <KineticText
        text={beat.text}
        mode={beat.mode ?? 'slideUp'}
        granularity={beat.granularity ?? 'word'}
        startFrame={3}
        staggerFrames={beat.granularity === 'char' ? 2 : 4}
        fontSize={beat.fontSize ?? 84}
        color={palette.text}
        highlightWords={beat.highlightWords}
        highlightColor={accent}
        highlightStyle={resolvedStyle}
      />

      {beat.subtitle && (
        <div
          style={{
            fontFamily: FONT_SANS,
            fontSize: 27,
            fontWeight: 500,
            color: palette.secondary,
            textAlign: 'center',
            maxWidth: 960,
            lineHeight: 1.45,
            opacity: subtitleOpacity,
            transform: `translateY(${subtitleY}px)`,
          }}
        >
          {beat.subtitle}
        </div>
      )}
    </AbsoluteFill>
  );

  if (beat.stageVariant) {
    return <Stage variant={beat.stageVariant}>{content}</Stage>;
  }
  return content;
};

/**
 * Multi-beat kinetic typography timeline powered by Remotion `<Series>`.
 */
export const KineticSequence: React.FC<KineticSequenceProps> = ({
  beats,
  defaultStageVariant = 'cream',
  sfx = 'whoosh',
  sfxVolume = 0.15,
}) => {
  return (
    <Series>
      {beats.map((beat) => (
        <Series.Sequence key={beat.id} durationInFrames={beat.durationInFrames}>
          <BeatSlide
            beat={beat}
            stageVariant={beat.stageVariant ?? defaultStageVariant}
            sfx={sfx}
            sfxVolume={sfxVolume}
          />
        </Series.Sequence>
      ))}
    </Series>
  );
};
