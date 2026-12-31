import React from 'react';
import { useCurrentFrame } from 'remotion';
import { z } from 'zod';
import { Stage } from '../components/Stage';
import { DataTable } from '../components/cards/DataTable';
import { KineticText } from '../components/typography/KineticText';
import { FONT_SANS } from '../lib/fonts';
import { clampInterpolate } from '../lib/motion';
import { STAGE_THEMES, THEME } from '../lib/theme';

const rowSchema = z.object({
  label: z.string(),
  values: z.array(z.string()),
});

export const tableShowcaseSchema = z.object({
  kicker: z.string(),
  heading: z.string(),
  highlightWord: z.string(),
  tableTitle: z.string(),
  columns: z.array(z.string()),
  rows: z.array(rowSchema),
});

export type TableShowcaseProps = z.infer<typeof tableShowcaseSchema>;

export const defaultTableShowcaseProps: TableShowcaseProps = {
  kicker: 'VERİ & KARŞILAŞTIRMA TABLOSU',
  heading: 'Kurgu Ritim Standartları',
  highlightWord: 'Ritim',
  tableTitle: 'Klasik Akış vs. Motion Graphics Kurgusu',
  columns: ['Kriter', 'Tekdüze Video', 'Yeni Stil'],
  rows: [
    {
      label: 'Sessizlik Boşlukları',
      values: ['Kesilmemiş nefesler', '0.3 sn üzeri kesilir'],
    },
    {
      label: 'Sahne Değişimi',
      values: ['Sabit tam ekran', 'Her 3–5 saniyede bir'],
    },
    {
      label: 'Kart & Bağlantı',
      values: ['Düz metin katmanı', '#EAE2D3 kart + oklu SVG'],
    },
    {
      label: 'Ses Tasarımı',
      values: ['Efektsiz geçişler', '%15 soft pop / whoosh'],
    },
  ],
};

export const TableShowcase: React.FC<TableShowcaseProps> = ({
  kicker,
  heading,
  highlightWord,
  tableTitle,
  columns,
  rows,
}) => {
  const frame = useCurrentFrame();
  const palette = STAGE_THEMES.espresso;
  const kickerOpacity = clampInterpolate(frame, [0, 12], [0, 1]);

  return (
    <Stage variant="espresso" texture="paper">
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 28,
        }}
      >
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

        <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
          <DataTable
            title={tableTitle}
            columns={columns}
            rows={rows}
            highlightColumnIndex={2}
            startFrame={14}
            rowStaggerFrames={10}
            onDark
            playSfx
            sfxVolume={0.15}
          />
        </div>
      </div>
    </Stage>
  );
};
