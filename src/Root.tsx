import React from 'react';
import { Composition } from 'remotion';
import {
  CardShowcase,
  cardShowcaseSchema,
  defaultCardShowcaseProps,
} from './compositions/CardShowcase';
import {
  defaultKineticTypographyProps,
  KineticTypographyShowcase,
  kineticTypographySchema,
} from './compositions/KineticTypographyShowcase';
import {
  defaultMotionShowcaseProps,
  MOTION_SHOWCASE_TOTAL_FRAMES,
  MotionShowcase,
  motionShowcaseSchema,
} from './compositions/MotionShowcase';
import {
  defaultStudioCompositionProps,
  StudioComposition,
  studioCompositionSchema,
} from './compositions/StudioComposition';
import {
  defaultSvgLineShowcaseProps,
  SvgLineShowcase,
  svgLineShowcaseSchema,
} from './compositions/SvgLineShowcase';
import {
  defaultTableShowcaseProps,
  TableShowcase,
  tableShowcaseSchema,
} from './compositions/TableShowcase';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="StudioComposition"
        component={StudioComposition}
        durationInFrames={defaultStudioCompositionProps.durationInFrames}
        fps={defaultStudioCompositionProps.fps}
        width={1920}
        height={1080}
        schema={studioCompositionSchema}
        defaultProps={defaultStudioCompositionProps}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.max(30, props.durationInFrames),
          fps: props.fps || 30,
          width: props.aspectRatio === '9:16' ? 1080 : 1920,
          height: props.aspectRatio === '9:16' ? 1920 : 1080,
        })}
      />
      <Composition
        id="MotionShowcase"
        component={MotionShowcase}
        durationInFrames={MOTION_SHOWCASE_TOTAL_FRAMES}
        fps={30}
        width={1920}
        height={1080}
        schema={motionShowcaseSchema}
        defaultProps={defaultMotionShowcaseProps}
      />
      <Composition
        id="CardShowcase"
        component={CardShowcase}
        durationInFrames={120}
        fps={30}
        width={1920}
        height={1080}
        schema={cardShowcaseSchema}
        defaultProps={defaultCardShowcaseProps}
      />
      <Composition
        id="SvgLineShowcase"
        component={SvgLineShowcase}
        durationInFrames={120}
        fps={30}
        width={1920}
        height={1080}
        schema={svgLineShowcaseSchema}
        defaultProps={defaultSvgLineShowcaseProps}
      />
      <Composition
        id="TableShowcase"
        component={TableShowcase}
        durationInFrames={120}
        fps={30}
        width={1920}
        height={1080}
        schema={tableShowcaseSchema}
        defaultProps={defaultTableShowcaseProps}
      />
      <Composition
        id="KineticTypographyShowcase"
        component={KineticTypographyShowcase}
        durationInFrames={150}
        fps={30}
        width={1920}
        height={1080}
        schema={kineticTypographySchema}
        defaultProps={defaultKineticTypographyProps}
      />
    </>
  );
};
