import React from 'react';
import { Composition } from 'remotion';
import {
  defaultStudioCompositionProps,
  StudioComposition,
  studioCompositionSchema,
} from './compositions/StudioComposition';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="StudioComposition"
      component={StudioComposition}
      durationInFrames={defaultStudioCompositionProps.durationInFrames}
      fps={defaultStudioCompositionProps.fps}
      width={1080}
      height={1920}
      schema={studioCompositionSchema}
      defaultProps={defaultStudioCompositionProps}
      calculateMetadata={({ props }) => {
        const ratio = props.aspectRatio || '9:16';
        return {
          durationInFrames: Math.max(30, props.durationInFrames),
          fps: props.fps || 30,
          width: ratio === '16:9' ? 1920 : 1080,
          height: ratio === '9:16' ? 1920 : 1080,
        };
      }}
    />
  );
};
