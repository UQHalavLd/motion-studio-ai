import React from 'react';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { z } from 'zod';
import {
  CardShowcase,
  cardShowcaseSchema,
  defaultCardShowcaseProps,
} from './CardShowcase';
import {
  KineticTypographyShowcase,
  kineticTypographySchema,
} from './KineticTypographyShowcase';
import {
  defaultSvgLineShowcaseProps,
  SvgLineShowcase,
  svgLineShowcaseSchema,
} from './SvgLineShowcase';
import {
  defaultTableShowcaseProps,
  TableShowcase,
  tableShowcaseSchema,
} from './TableShowcase';
import { THEME } from '../lib/theme';

export const TRANSITION_DURATION_FRAMES = 12;
export const MOTION_SHOWCASE_TOTAL_FRAMES =
  120 * 4 - 3 * TRANSITION_DURATION_FRAMES; // 444 frames @ 30fps (14.80s)

export const motionShowcaseSchema = z.object({
  typography: kineticTypographySchema,
  cards: cardShowcaseSchema,
  table: tableShowcaseSchema,
  svg: svgLineShowcaseSchema,
});

export type MotionShowcaseProps = z.infer<typeof motionShowcaseSchema>;

export const defaultMotionShowcaseProps: MotionShowcaseProps = {
  typography: {
    beats: [
      {
        id: 'reel-beat-1',
        kicker: '01 · BÜYÜK TİPOGRAFİ',
        text: 'Klasik Serif ile Güçlü Anlatım',
        subtitle: 'Sıcak krem, pastel lila ve koyu kahve sahne geçişleri.',
        durationInFrames: 60,
        stageVariant: 'espresso',
        mode: 'slideUp',
        highlightWords: ['Güçlü'],
        highlightColor: THEME.accent.primary,
        highlightStyle: 'underline',
        fontSize: 86,
      },
      {
        id: 'reel-beat-2',
        kicker: '02 · VURGU & RİTİM',
        text: 'Her Fikri Anında Görselleştir',
        subtitle: 'El çizimi alt çizgiler ve yumuşak %15 ses efektleri.',
        durationInFrames: 60,
        stageVariant: 'cream',
        mode: 'scalePop',
        highlightWords: ['Anında'],
        highlightColor: THEME.accent.primary,
        highlightStyle: 'circle',
        fontSize: 86,
      },
    ],
  },
  cards: defaultCardShowcaseProps,
  table: defaultTableShowcaseProps,
  svg: defaultSvgLineShowcaseProps,
};

/**
 * Master editorial showcase switching composition & background every 4.0 seconds
 * (Typography -> Connected Cards -> Comparison Table -> SVG Flow Diagram).
 */
export const MotionShowcase: React.FC<MotionShowcaseProps> = ({
  typography,
  cards,
  table,
  svg,
}) => {
  const timing = linearTiming({ durationInFrames: TRANSITION_DURATION_FRAMES });

  return (
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={120}>
        <KineticTypographyShowcase {...typography} />
      </TransitionSeries.Sequence>

      <TransitionSeries.Transition
        presentation={slide({ direction: 'from-right' })}
        timing={timing}
      />

      <TransitionSeries.Sequence durationInFrames={120}>
        <CardShowcase {...cards} />
      </TransitionSeries.Sequence>

      <TransitionSeries.Transition presentation={fade()} timing={timing} />

      <TransitionSeries.Sequence durationInFrames={120}>
        <TableShowcase {...table} />
      </TransitionSeries.Sequence>

      <TransitionSeries.Transition
        presentation={slide({ direction: 'from-right' })}
        timing={timing}
      />

      <TransitionSeries.Sequence durationInFrames={120}>
        <SvgLineShowcase {...svg} />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
};
