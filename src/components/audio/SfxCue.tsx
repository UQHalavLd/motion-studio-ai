import React from 'react';
import { Audio, Sequence, staticFile } from 'remotion';

export type SfxType = 'pop' | 'whoosh' | 'stroke';

const SFX_FILES: Record<SfxType, string> = {
  pop: 'sfx/soft-pop.wav',
  whoosh: 'sfx/paper-whoosh.wav',
  stroke: 'sfx/pen-stroke.wav',
};

export interface SfxCueProps {
  type: SfxType;
  from?: number;
  volume?: number;
  durationInFrames?: number;
}

/**
 * Plays a soft editorial SFX asset at `from` frame with default 15% volume.
 * Must NEVER be rendered inside an `<svg>` element — mount as an HTML sibling.
 */
export const SfxCue: React.FC<SfxCueProps> = ({
  type,
  from = 0,
  volume = 0.15,
  durationInFrames = 15,
}) => {
  const safeFrom = Math.max(0, Math.round(from));
  const safeDuration = Math.max(1, Math.round(durationInFrames));
  const safeVolume = Math.max(0, Math.min(1, volume));

  return (
    <Sequence from={safeFrom} durationInFrames={safeDuration} layout="none">
      <Audio src={staticFile(SFX_FILES[type])} volume={safeVolume} />
    </Sequence>
  );
};
