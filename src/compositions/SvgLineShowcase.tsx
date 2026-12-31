import React from 'react';
import { Easing, useCurrentFrame } from 'remotion';
import { z } from 'zod';
import { Stage } from '../components/Stage';
import { SfxCue } from '../components/audio/SfxCue';
import { AnimatedPath } from '../components/svg/AnimatedPath';
import {
  SvgDiagram,
  type DiagramEdge,
  type DiagramNode,
} from '../components/svg/SvgDiagram';
import { KineticText } from '../components/typography/KineticText';
import { FONT_SANS, FONT_SERIF } from '../lib/fonts';
import { clampInterpolate } from '../lib/motion';
import { STAGE_THEMES, THEME } from '../lib/theme';

const diagramNodeSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  label: z.string(),
  sublabel: z.string().optional(),
  color: z.string().optional(),
  delay: z.number(),
});

const diagramEdgeSchema = z.object({
  id: z.string(),
  d: z.string(),
  color: z.string().optional(),
  startFrame: z.number(),
  durationFrames: z.number(),
});

export const svgLineShowcaseSchema = z.object({
  kicker: z.string(),
  heading: z.string(),
  highlightWord: z.string(),
  chartTitle: z.string(),
  nodes: z.array(diagramNodeSchema).optional(),
  edges: z.array(diagramEdgeSchema).optional(),
});

export type SvgLineShowcaseProps = z.infer<typeof svgLineShowcaseSchema>;

export const defaultSvgLineShowcaseProps: SvgLineShowcaseProps = {
  kicker: 'KAVRAMLAR ARASI BAĞLANTILAR',
  heading: 'Oklu SVG Akış Diyagramı',
  highlightWord: 'SVG',
  chartTitle: 'RİTİM & GÖRSEL TEMPO EĞRİSİ',
};

const PIPELINE_NODES: DiagramNode[] = [
  {
    id: 'speech',
    x: 150,
    y: 185,
    label: 'Konuşma Sesi',
    sublabel: '> 0.3s Kesinti',
    color: THEME.accent.primary,
    delay: 8,
  },
  {
    id: 'cards',
    x: 560,
    y: 90,
    label: 'Bilgi Kartları',
    sublabel: '#EAE2D3 · Spring',
    color: THEME.accent.primary,
    delay: 28,
  },
  {
    id: 'type',
    x: 560,
    y: 280,
    label: 'Kinetik Başlık',
    sublabel: 'Playfair + Inter',
    color: THEME.accent.ochre,
    delay: 36,
  },
  {
    id: 'export',
    x: 970,
    y: 185,
    label: 'Kurgu Çıktısı',
    sublabel: '3-5 sn Ritim',
    color: THEME.accent.sage,
    delay: 64,
  },
];

const PIPELINE_EDGES: DiagramEdge[] = [
  {
    id: 'e1',
    d: 'M 266 172 C 350 165, 365 90, 442 90',
    color: THEME.accent.primary,
    startFrame: 16,
    durationFrames: 24,
  },
  {
    id: 'e2',
    d: 'M 266 198 C 350 205, 365 280, 442 280',
    color: THEME.accent.ochre,
    startFrame: 22,
    durationFrames: 24,
  },
  {
    id: 'e3',
    d: 'M 676 90 C 760 90, 775 172, 852 172',
    color: THEME.accent.primary,
    startFrame: 46,
    durationFrames: 24,
  },
  {
    id: 'e4',
    d: 'M 676 280 C 760 280, 775 198, 852 198',
    color: THEME.accent.sage,
    startFrame: 52,
    durationFrames: 24,
  },
];

const SPARKLINE_STROKE =
  'M 16 112 C 120 104, 190 44, 300 64 C 410 82, 490 22, 610 34 C 720 46, 800 16, 920 14';
const SPARKLINE_AREA = `${SPARKLINE_STROKE} L 920 124 L 16 124 Z`;

export const SvgLineShowcase: React.FC<SvgLineShowcaseProps> = ({
  kicker,
  heading,
  highlightWord,
  chartTitle,
  nodes,
  edges,
}) => {
  const frame = useCurrentFrame();
  const palette = STAGE_THEMES.lilac;
  const kickerOpacity = clampInterpolate(frame, [0, 12], [0, 1]);
  const chartBoxOpacity = clampInterpolate(frame, [52, 68], [0, 1]);
  const resolvedNodes = nodes ?? PIPELINE_NODES;
  const resolvedEdges = edges ?? PIPELINE_EDGES;

  return (
    <Stage variant="lilac" texture="paper">
      <SfxCue type="stroke" from={12} volume={0.15} />
      <SfxCue type="stroke" from={62} volume={0.15} />

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 20,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              fontFamily: FONT_SANS,
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: '0.16em',
              color: THEME.accent.primary,
              opacity: kickerOpacity,
            }}
          >
            {kicker}
          </div>
          <KineticText
            text={heading}
            mode="slideUp"
            startFrame={2}
            staggerFrames={4}
            fontSize={68}
            color={palette.text}
            align="left"
            highlightWords={[highlightWord]}
            highlightColor={THEME.accent.primary}
            highlightStyle="circle"
          />
        </div>

        {/* Diagram */}
        <div style={{ padding: '10px 16px' }}>
          <SvgDiagram
            nodes={resolvedNodes}
            edges={resolvedEdges}
            viewBox="0 0 1120 370"
            height={370}
            playSfx
            sfxVolume={0.15}
          />
        </div>

        {/* Bottom cream callout card with animated trend curve */}
        <div
          style={{
            borderRadius: THEME.card.radius,
            backgroundColor: THEME.card.bg,
            border: `1px solid ${THEME.card.border}`,
            boxShadow: THEME.card.shadowLight,
            padding: '22px 32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 32,
            opacity: chartBoxOpacity,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 340 }}>
            <span
              style={{
                fontFamily: FONT_SANS,
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: THEME.accent.primary,
              }}
            >
              {chartTitle}
            </span>
            <span
              style={{
                fontFamily: FONT_SERIF,
                fontSize: 25,
                fontWeight: 700,
                color: THEME.card.text,
              }}
            >
              Pastel Lila Zemin (#D8D0E5)
            </span>
          </div>

          <svg
            viewBox="0 0 940 132"
            width="100%"
            height={118}
            style={{ overflow: 'visible' }}
          >
            <defs>
              <linearGradient id="editorial-spark-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={THEME.accent.primary} stopOpacity={0.28} />
                <stop offset="100%" stopColor={THEME.accent.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <AnimatedPath
              d={SPARKLINE_AREA}
              startFrame={60}
              durationFrames={44}
              stroke="transparent"
              strokeWidth={0}
              fill="url(#editorial-spark-grad)"
              fillFadeDelay={12}
            />
            <AnimatedPath
              d={SPARKLINE_STROKE}
              startFrame={60}
              durationFrames={44}
              stroke={THEME.accent.primary}
              strokeWidth={4}
              easing={Easing.inOut(Easing.cubic)}
              showLeadDot
              leadDotRadius={5.5}
            />
          </svg>
        </div>
      </div>
    </Stage>
  );
};
