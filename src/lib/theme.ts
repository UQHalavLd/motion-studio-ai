export type StageVariant = 'cream' | 'lilac' | 'espresso';

export interface StagePalette {
  bg: string;
  text: string;
  secondary: string;
  muted: string;
  border: string;
  grainOpacity: number;
  isDark: boolean;
}

export const STAGE_THEMES: Record<StageVariant, StagePalette> = {
  cream: {
    bg: '#F3EFE6',
    text: '#2B231D',
    secondary: '#574C43',
    muted: '#7A6E63',
    border: 'rgba(43, 35, 29, 0.12)',
    grainOpacity: 0.045,
    isDark: false,
  },
  lilac: {
    bg: '#D8D0E5',
    text: '#2B231D',
    secondary: '#4C4359',
    muted: '#695E78',
    border: 'rgba(43, 35, 29, 0.14)',
    grainOpacity: 0.04,
    isDark: false,
  },
  espresso: {
    bg: '#2B231D',
    text: '#F3EFE6',
    secondary: '#DDD4C8',
    muted: '#B5A99B',
    border: 'rgba(243, 239, 230, 0.16)',
    grainOpacity: 0.05,
    isDark: true,
  },
};

export const THEME = {
  stage: STAGE_THEMES,
  card: {
    bg: '#EAE2D3',
    text: '#2B231D',
    secondary: '#594E45',
    muted: '#7B6F64',
    border: 'rgba(43, 35, 29, 0.14)',
    radius: 16,
    shadowLight:
      '0 16px 38px -12px rgba(43, 35, 29, 0.16), 0 2px 6px rgba(43, 35, 29, 0.06)',
    shadowDark:
      '0 22px 50px -14px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.25)',
  },
  accent: {
    primary: '#D95D39',
    soft: 'rgba(217, 93, 57, 0.14)',
    border: 'rgba(217, 93, 57, 0.35)',
    espresso: '#2B231D',
    cream: '#F3EFE6',
    lilac: '#D8D0E5',
    warmSand: '#EAE2D3',
    ochre: '#B87D2B',
    sage: '#4D735E',
  },
  radius: {
    md: 12,
    lg: 16,
    xl: 20,
    pill: 9999,
  },
  safePadding: {
    x: 96,
    y: 72,
  },
} as const;
