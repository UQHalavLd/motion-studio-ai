import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_SANS, FONT_SERIF } from '../../lib/fonts';
import {
  clampInterpolate,
  getSpringProgress,
  staggerDelay,
} from '../../lib/motion';
import { THEME } from '../../lib/theme';
import { SfxCue } from '../audio/SfxCue';

export interface DataTableRow {
  label: string;
  values: string[];
}

export interface DataTableProps {
  title?: string;
  columns: string[];
  rows: DataTableRow[];
  highlightColumnIndex?: number;
  startFrame?: number;
  rowStaggerFrames?: number;
  onDark?: boolean;
  playSfx?: boolean;
  sfxVolume?: number;
}

/**
 * Editorial cream (#EAE2D3) data/comparison table card with rounded corners (16px),
 * Playfair Display title, Inter rows, and terracotta (#D95D39) column emphasis.
 */
export const DataTable: React.FC<DataTableProps> = ({
  title,
  columns,
  rows,
  highlightColumnIndex,
  startFrame = 10,
  rowStaggerFrames = 8,
  onDark = false,
  playSfx = true,
  sfxVolume = 0.15,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardEnter = getSpringProgress({
    frame,
    fps,
    delay: startFrame,
    preset: 'snappy',
  });
  const cardOpacity = clampInterpolate(frame - startFrame, [0, 10], [0, 1]);
  const cardY = (1 - cardEnter) * 44;

  const gridTemplateColumns = `1.4fr ${columns
    .slice(1)
    .map(() => '1fr')
    .join(' ')}`;

  return (
    <>
      {playSfx && <SfxCue type="whoosh" from={startFrame} volume={sfxVolume} />}
      <div
        style={{
          width: '100%',
          borderRadius: THEME.card.radius,
          backgroundColor: THEME.card.bg,
          border: `1px solid ${THEME.card.border}`,
          boxShadow: onDark ? THEME.card.shadowDark : THEME.card.shadowLight,
          padding: '32px 36px',
          boxSizing: 'border-box',
          opacity: cardOpacity,
          transform: `translateY(${cardY}px)`,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          fontFamily: FONT_SANS,
        }}
      >
        {title && (
          <div
            style={{
              fontFamily: FONT_SERIF,
              fontSize: 30,
              fontWeight: 700,
              color: THEME.card.text,
              letterSpacing: '-0.015em',
            }}
          >
            {title}
          </div>
        )}

        {/* Header row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns,
            gap: 20,
            padding: '14px 18px',
            borderBottom: `2px solid rgba(43, 35, 29, 0.14)`,
            alignItems: 'center',
          }}
        >
          {columns.map((col, colIdx) => {
            const isHighlighted = colIdx === highlightColumnIndex;
            return (
              <div
                key={`${col}-${colIdx}`}
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  color: isHighlighted ? THEME.accent.primary : THEME.card.muted,
                }}
              >
                {col}
              </div>
            );
          })}
        </div>

        {/* Data rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rows.map((row, rowIdx) => {
            const rowDelay = staggerDelay(
              rowIdx,
              rowStaggerFrames,
              startFrame + 8,
            );
            const rowEnter = getSpringProgress({
              frame,
              fps,
              delay: rowDelay,
              preset: 'snappy',
            });
            const rowOpacity = clampInterpolate(frame - rowDelay, [0, 8], [0, 1]);
            const rowX = (1 - rowEnter) * 28;

            return (
              <div
                key={`${row.label}-${rowIdx}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns,
                  gap: 20,
                  padding: '16px 18px',
                  borderRadius: 12,
                  backgroundColor:
                    rowIdx % 2 === 0
                      ? 'rgba(243, 239, 230, 0.62)'
                      : 'rgba(243, 239, 230, 0.28)',
                  alignItems: 'center',
                  opacity: rowOpacity,
                  transform: `translateX(${rowX}px)`,
                }}
              >
                <div
                  style={{
                    fontFamily: FONT_SERIF,
                    fontSize: 22,
                    fontWeight: 700,
                    color: THEME.card.text,
                  }}
                >
                  {row.label}
                </div>
                {row.values.map((val, valIdx) => {
                  const colIdx = valIdx + 1;
                  const isHighlighted = colIdx === highlightColumnIndex;
                  return (
                    <div
                      key={`${row.label}-${valIdx}`}
                      style={{
                        fontSize: 19,
                        fontWeight: isHighlighted ? 700 : 500,
                        color: isHighlighted
                          ? THEME.accent.primary
                          : THEME.card.secondary,
                      }}
                    >
                      {val}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle pop cues for rows */}
      {playSfx &&
        rows.map((row, rowIdx) => (
          <SfxCue
            key={`row-sfx-${row.label}-${rowIdx}`}
            type="pop"
            from={staggerDelay(rowIdx, rowStaggerFrames, startFrame + 8)}
            volume={sfxVolume * 0.75}
          />
        ))}
    </>
  );
};
