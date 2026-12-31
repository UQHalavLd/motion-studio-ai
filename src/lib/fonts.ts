import { loadFont as loadPlayfair } from '@remotion/google-fonts/PlayfairDisplay';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';

const playfair = loadPlayfair('normal', {
  weights: ['600', '700', '800'],
  subsets: ['latin', 'latin-ext'],
});

const inter = loadInter('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin', 'latin-ext'],
});

export const FONT_SERIF = `${playfair.fontFamily}, Georgia, serif`;
export const FONT_SANS = `${inter.fontFamily}, system-ui, sans-serif`;

// Backwards-compatible aliases
export const FONT_DISPLAY = FONT_SERIF;
export const FONT_MONO = FONT_SANS;
