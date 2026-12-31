import React from 'react';
import { z } from 'zod';
import {
  KineticSequence,
  type KineticBeat,
} from '../components/typography/KineticSequence';
import { THEME } from '../lib/theme';

const beatSchema = z.object({
  id: z.string(),
  kicker: z.string().optional(),
  text: z.string(),
  subtitle: z.string().optional(),
  durationInFrames: z.number().int().positive(),
  stageVariant: z.enum(['cream', 'lilac', 'espresso']).optional(),
  mode: z
    .enum(['slideUp', 'scalePop', 'blurReveal', 'wave', 'typewriter'])
    .optional(),
  granularity: z.enum(['word', 'char']).optional(),
  highlightWords: z.array(z.string()).optional(),
  highlightColor: z.string().optional(),
  highlightStyle: z.enum(['underline', 'circle', 'none']).optional(),
  fontSize: z.number().optional(),
});

export const kineticTypographySchema = z.object({
  beats: z.array(beatSchema),
});

export type KineticTypographyProps = z.infer<typeof kineticTypographySchema>;

export const defaultKineticTypographyProps: KineticTypographyProps = {
  beats: [
    {
      id: 'beat-1',
      kicker: '01 · KOYU KAHVE ZEMİN (#2B231D)',
      text: 'Klasik Serif Başlıklarla Güçlü Kontrast',
      subtitle: 'Playfair Display başlıklar ve temiz Inter etiketler bir arada.',
      durationInFrames: 50,
      stageVariant: 'espresso',
      mode: 'slideUp',
      highlightWords: ['Güçlü', 'Kontrast'],
      highlightColor: THEME.accent.primary,
      highlightStyle: 'underline',
      fontSize: 82,
    },
    {
      id: 'beat-2',
      kicker: '02 · SICAK KREM ZEMİN (#F3EFE6)',
      text: 'Önemli Kavramları Anında Vurgula',
      subtitle: 'Kiremit turuncusu (#D95D39) el çizimi yuvarlak ve alt çizgilerle.',
      durationInFrames: 50,
      stageVariant: 'cream',
      mode: 'scalePop',
      highlightWords: ['Anında'],
      highlightColor: THEME.accent.primary,
      highlightStyle: 'circle',
      fontSize: 84,
    },
    {
      id: 'beat-3',
      kicker: '03 · PASTEL LİLA ZEMİN (#D8D0E5)',
      text: 'Her 3–5 Saniyede Yeni Görsel Kompozisyon',
      subtitle: 'Kartlar, diyagramlar, tablolar ve büyük tipografi akışı.',
      durationInFrames: 50,
      stageVariant: 'lilac',
      mode: 'blurReveal',
      highlightWords: ['3–5', 'Saniyede'],
      highlightColor: THEME.accent.primary,
      highlightStyle: 'underline',
      fontSize: 80,
    },
  ] satisfies KineticBeat[],
};

export const KineticTypographyShowcase: React.FC<KineticTypographyProps> = ({
  beats,
}) => {
  return <KineticSequence beats={beats} sfx="whoosh" sfxVolume={0.15} />;
};
