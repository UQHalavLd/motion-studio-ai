import React from 'react';
import { useCurrentFrame } from 'remotion';
import { z } from 'zod';
import { Stage } from '../components/Stage';
import { CardDeck } from '../components/cards/CardDeck';
import {
  CardConnectorOverlay,
  type ConnectorArrowConfig,
} from '../components/svg/ConnectorArrow';
import { KineticText } from '../components/typography/KineticText';
import { FONT_SANS } from '../lib/fonts';
import { clampInterpolate } from '../lib/motion';
import { STAGE_THEMES, THEME } from '../lib/theme';

const cardItemSchema = z.object({
  id: z.string(),
  badge: z.string(),
  title: z.string(),
  subtitle: z.string(),
  metric: z.string(),
  progressValue: z.number().min(0).max(100),
  accentColor: z.string(),
  highlight: z.boolean().optional(),
});

export const cardShowcaseSchema = z.object({
  kicker: z.string(),
  heading: z.string(),
  highlightWord: z.string(),
  cards: z.array(cardItemSchema),
});

export type CardShowcaseProps = z.infer<typeof cardShowcaseSchema>;

export const defaultCardShowcaseProps: CardShowcaseProps = {
  kicker: 'SAHNE VE KART DÜZENİ',
  heading: 'Bağlantılı Bilgi Kartları',
  highlightWord: 'Kartları',
  cards: [
    {
      id: 'idea',
      badge: '01 · FİKİR',
      title: 'Konuşma Metni',
      subtitle:
        '0.3 saniyeden uzun nefes ve sessizlikler otomatik kesilerek tempo korunur.',
      metric: '< 0.3s',
      progressValue: 82,
      accentColor: THEME.accent.primary,
    },
    {
      id: 'card',
      badge: '02 · KART',
      title: 'Yaylı Bilgi Kartı',
      subtitle:
        'Her yeni kavram #EAE2D3 krem zeminli ve 16px köşeli kartla sahneye süzülür.',
      metric: '16px',
      progressValue: 94,
      accentColor: THEME.accent.primary,
      highlight: true,
    },
    {
      id: 'flow',
      badge: '03 · BAĞLANTI',
      title: 'Oklu SVG Eğrileri',
      subtitle:
        'Kavramlar arası ilişkiler kiremit turuncusu vektör oklarla netleştirilir.',
      metric: '%15 SFX',
      progressValue: 100,
      accentColor: THEME.accent.ochre,
    },
  ],
};

const CARD_CONNECTORS: ConnectorArrowConfig[] = [
  {
    id: 'card-1-to-2',
    from: { x: 520, y: 396 },
    to: { x: 788, y: 396 },
    curvature: -72,
    startFrame: 34,
    durationFrames: 24,
    color: THEME.accent.primary,
    strokeWidth: 3.5,
  },
  {
    id: 'card-2-to-3',
    from: { x: 1132, y: 396 },
    to: { x: 1400, y: 396 },
    curvature: -72,
    startFrame: 52,
    durationFrames: 24,
    color: THEME.accent.primary,
    strokeWidth: 3.5,
  },
];

export const CardShowcase: React.FC<CardShowcaseProps> = ({
  kicker,
  heading,
  highlightWord,
  cards,
}) => {
  const frame = useCurrentFrame();
  const palette = STAGE_THEMES.cream;
  const kickerOpacity = clampInterpolate(frame, [0, 12], [0, 1]);
  const footerOpacity = clampInterpolate(frame, [40, 58], [0, 1]);

  return (
    <Stage variant="cream" texture="paper">
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Top editorial header */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
            fontSize={70}
            color={palette.text}
            align="left"
            highlightWords={[highlightWord]}
            highlightColor={THEME.accent.primary}
            highlightStyle="underline"
          />
        </div>

        {/* Staggered #EAE2D3 card deck */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            paddingTop: 32,
          }}
        >
          <CardDeck
            cards={cards}
            layout="row"
            startDelay={14}
            staggerFrames={10}
            entrance="slideUp"
            preset="snappy"
            gap={96}
            sfx="pop"
            sfxVolume={0.15}
          />
        </div>

        {/* Bottom editorial metadata strip */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 18,
            borderTop: `1px solid ${palette.border}`,
            fontFamily: FONT_SANS,
            fontSize: 15,
            fontWeight: 600,
            color: palette.muted,
            opacity: footerOpacity,
          }}
        >
          <span>GÖRSEL KİMLİK · KREM ZEMİN (#F3EFE6)</span>
          <span>KART: #EAE2D3 · VURGU: #D95D39 · SFX: %15</span>
        </div>
      </div>

      {/* Animated SVG curved arrows connecting the cards */}
      <CardConnectorOverlay connectors={CARD_CONNECTORS} />
    </Stage>
  );
};
