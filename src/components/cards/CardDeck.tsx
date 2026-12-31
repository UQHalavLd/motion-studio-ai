import React from 'react';
import { staggerDelay, type SpringPreset } from '../../lib/motion';
import { type SfxType } from '../audio/SfxCue';
import { AnimatedCard, type CardEntrance } from './AnimatedCard';

export interface CardItem {
  id: string;
  title: string;
  subtitle?: string;
  metric?: string;
  badge?: string;
  accentColor?: string;
  progressValue?: number;
  highlight?: boolean;
}

export interface CardDeckProps {
  cards: CardItem[];
  layout?: 'grid' | 'row' | 'stack';
  staggerFrames?: number;
  startDelay?: number;
  exitFrame?: number;
  entrance?: CardEntrance;
  preset?: SpringPreset;
  activeIndex?: number;
  onDark?: boolean;
  sfx?: SfxType | 'none';
  sfxVolume?: number;
  gap?: number;
}

/**
 * Staggered layout container for rendering multiple editorial AnimatedCard items.
 */
export const CardDeck: React.FC<CardDeckProps> = ({
  cards,
  layout = 'row',
  staggerFrames = 8,
  startDelay = 12,
  exitFrame,
  entrance = 'slideUp',
  preset = 'snappy',
  activeIndex,
  onDark = false,
  sfx = 'pop',
  sfxVolume = 0.15,
  gap = 48,
}) => {
  const containerStyle: React.CSSProperties =
    layout === 'row'
      ? {
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, cards.length)}, minmax(0, 1fr))`,
          gap,
          width: '100%',
          alignItems: 'stretch',
        }
      : layout === 'grid'
        ? {
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap,
            width: '100%',
            alignItems: 'stretch',
          }
        : {
            display: 'flex',
            flexDirection: 'column',
            gap,
            width: '100%',
          };

  return (
    <div style={containerStyle}>
      {cards.map((card, idx) => {
        const isHighlighted =
          card.highlight || (activeIndex !== undefined && activeIndex === idx);
        const isDimmed =
          activeIndex !== undefined && activeIndex !== idx;

        return (
          <AnimatedCard
            key={card.id}
            title={card.title}
            subtitle={card.subtitle}
            metric={card.metric}
            badge={card.badge}
            accentColor={card.accentColor}
            progressValue={card.progressValue}
            delay={staggerDelay(idx, staggerFrames, startDelay)}
            exitFrame={exitFrame}
            entrance={entrance}
            preset={preset}
            highlight={isHighlighted}
            dimmed={isDimmed}
            onDark={onDark}
            sfx={sfx}
            sfxVolume={sfxVolume}
          />
        );
      })}
    </div>
  );
};
