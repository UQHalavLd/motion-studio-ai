import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { z } from 'zod';
import { Stage } from '../components/Stage';
import { SfxCue } from '../components/audio/SfxCue';
import { CardDeck } from '../components/cards/CardDeck';
import { DataTable } from '../components/cards/DataTable';
import {
  CardConnectorOverlay,
  type ConnectorArrowConfig,
} from '../components/svg/ConnectorArrow';
import { SvgDiagram } from '../components/svg/SvgDiagram';
import { KineticText } from '../components/typography/KineticText';
import { FONT_SANS } from '../lib/fonts';
import { clampInterpolate, getSpringProgress } from '../lib/motion';
import { STAGE_THEMES, THEME } from '../lib/theme';

const cardSchema = z.object({
  id: z.string(),
  badge: z.string().optional(),
  title: z.string(),
  subtitle: z.string().optional(),
  metric: z.string().optional(),
  progressValue: z.number().min(0).max(100).optional(),
  accentColor: z.string().optional(),
  highlight: z.boolean().optional(),
});

const tableRowSchema = z.object({
  label: z.string(),
  values: z.array(z.string()),
});

const diagramNodeSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  label: z.string(),
  sublabel: z.string().optional(),
  color: z.string().optional(),
  delay: z.number().default(6),
});

const diagramEdgeSchema = z.object({
  id: z.string(),
  d: z.string(),
  color: z.string().optional(),
  startFrame: z.number().default(14),
  durationFrames: z.number().default(24),
});

export const studioSceneSchema = z.object({
  id: z.string(),
  fromFrame: z.number().int().nonnegative(),
  durationInFrames: z.number().int().positive(),
  stageVariant: z.enum(['cream', 'lilac', 'espresso']),
  type: z.enum(['typography', 'cards', 'diagram', 'table', 'media']),
  kicker: z.string().default(''),
  heading: z.string(),
  highlightWord: z.string().optional(),
  highlightStyle: z.enum(['underline', 'circle', 'none']).optional(),
  subtitle: z.string().optional(),
  cards: z.array(cardSchema).optional(),
  tableTitle: z.string().optional(),
  tableColumns: z.array(z.string()).optional(),
  tableRows: z.array(tableRowSchema).optional(),
  highlightColumnIndex: z.number().int().nonnegative().optional(),
  diagramNodes: z.array(diagramNodeSchema).optional(),
  diagramEdges: z.array(diagramEdgeSchema).optional(),
  mediaFile: z.string().optional(),
  mediaCaption: z.string().optional(),
});

export const studioCompositionSchema = z.object({
  projectId: z.string().default('demo'),
  title: z.string().default('Motion Studio AI'),
  templateId: z.string().default('editorial-16x9'),
  aspectRatio: z.enum(['16:9', '9:16']).default('16:9'),
  fps: z.number().int().positive().default(30),
  durationInFrames: z.number().int().positive().default(300),
  audioFile: z.string().optional(),
  scenes: z.array(studioSceneSchema),
});

export type StudioScene = z.infer<typeof studioSceneSchema>;
export type StudioCompositionProps = z.infer<typeof studioCompositionSchema>;

export const defaultStudioCompositionProps: StudioCompositionProps = {
  projectId: 'demo',
  title: 'Motion Studio AI',
  templateId: 'editorial-16x9',
  aspectRatio: '16:9',
  fps: 30,
  durationInFrames: 240,
  scenes: [
    {
      id: 'scene-1',
      fromFrame: 0,
      durationInFrames: 120,
      stageVariant: 'espresso',
      type: 'typography',
      kicker: 'MOTION STUDIO AI · ÖRNEK',
      heading: 'Fikrini Yaz, Saniyeler İçinde Video Olsun',
      highlightWord: 'Video',
      highlightStyle: 'circle',
      subtitle:
        'Dosyalarını yükle, şablonunu seç, Gemini senaryoyu kursun ve Google Colab render alsın.',
    },
    {
      id: 'scene-2',
      fromFrame: 120,
      durationInFrames: 120,
      stageVariant: 'cream',
      type: 'cards',
      kicker: 'ÜÇ ADIMDA ÜRETİM',
      heading: 'Basit, Hızlı ve Modüler İş Akışı',
      highlightWord: 'Modüler',
      highlightStyle: 'underline',
      cards: [
        {
          id: 'c1',
          badge: '01 · YÜKLE',
          title: 'Dosya & Şablon',
          subtitle: 'Video, ses, görsel veya metin dosyanı projeye sürükle.',
          metric: '16:9 / 9:16',
        },
        {
          id: 'c2',
          badge: '02 · PLANLA',
          title: 'AI Senaryo',
          subtitle: 'Gemini promptunu 3–5 saniyelik ritmik sahnelere böler.',
          metric: 'Gemini',
          highlight: true,
        },
        {
          id: 'c3',
          badge: '03 · RENDER',
          title: 'Colab Çıktı',
          subtitle: 'Önce hızlı örnek izle, onaylayınca Full HD videoyu al.',
          metric: 'Colab',
        },
      ],
    },
  ],
};

function buildCardConnectors(count: number): ConnectorArrowConfig[] {
  if (count === 2) {
    return [
      {
        id: 'conn-1-2',
        from: { x: 924, y: 605 },
        to: { x: 996, y: 605 },
        curvature: -44,
        startFrame: 24,
        durationFrames: 22,
        color: THEME.accent.primary,
        strokeWidth: 4,
      },
    ];
  }
  if (count === 3) {
    return [
      {
        id: 'conn-1-2',
        from: { x: 640, y: 605 },
        to: { x: 696, y: 605 },
        curvature: -42,
        startFrame: 22,
        durationFrames: 20,
        color: THEME.accent.primary,
        strokeWidth: 3.5,
      },
      {
        id: 'conn-2-3',
        from: { x: 1224, y: 605 },
        to: { x: 1280, y: 605 },
        curvature: 42,
        startFrame: 34,
        durationFrames: 20,
        color: THEME.accent.primary,
        strokeWidth: 3.5,
      },
    ];
  }
  return [];
}

interface SceneViewProps {
  scene: StudioScene;
  isVertical: boolean;
  index: number;
  totalScenes: number;
  projectTitle: string;
}

const SceneView: React.FC<SceneViewProps> = ({
  scene,
  isVertical,
  index,
  totalScenes,
  projectTitle,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = STAGE_THEMES[scene.stageVariant];

  const fadeOut = clampInterpolate(
    frame,
    [Math.max(0, scene.durationInFrames - 8), scene.durationInFrames],
    [1, 0],
  );
  const fadeIn = clampInterpolate(frame, [0, 7], [0, 1]);
  const sceneOpacity = Math.min(fadeIn, fadeOut);

  const kickerOpacity = clampInterpolate(frame, [0, 10], [0, 1]);
  const subtitleOpacity = clampInterpolate(frame, [10, 22], [0, 1]);
  const subtitleY = clampInterpolate(frame, [10, 24], [14, 0]);

  const highlightWords = scene.highlightWord
    ? scene.highlightWord.split(/\s+/).filter(Boolean)
    : [];

  const padX = isVertical ? 68 : 96;
  const padY = isVertical ? 96 : 64;

  const progressPct = ((index + 1) / Math.max(1, totalScenes)) * 100;

  return (
    <AbsoluteFill style={{ opacity: sceneOpacity }}>
      <SfxCue type="whoosh" from={0} volume={0.14} />

      <Stage
        variant={scene.stageVariant}
        texture={scene.stageVariant === 'lilac' ? 'dots' : 'paper'}
        paddingX={padX}
        paddingY={padY}
      >
        {/* Top editorial bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            marginBottom: isVertical ? 28 : 20,
            opacity: kickerOpacity,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: 999,
                backgroundColor: THEME.accent.primary,
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontFamily: FONT_SANS,
                fontSize: isVertical ? 18 : 16,
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: palette.muted,
              }}
            >
              {scene.kicker || projectTitle}
            </span>
          </div>
          <span
            style={{
              fontFamily: FONT_SANS,
              fontSize: isVertical ? 16 : 14,
              fontWeight: 600,
              color: palette.muted,
              letterSpacing: '0.08em',
            }}
          >
            {String(index + 1).padStart(2, '0')} / {String(totalScenes).padStart(2, '0')}
          </span>
        </div>

        {/* Main body */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: scene.type === 'typography' ? 'center' : 'stretch',
            gap: isVertical ? 44 : 36,
          }}
        >
          {scene.type === 'typography' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: isVertical ? 36 : 28,
                maxWidth: isVertical ? 940 : 1460,
                margin: '0 auto',
              }}
            >
              <KineticText
                text={scene.heading}
                mode="slideUp"
                startFrame={3}
                staggerFrames={3}
                fontSize={isVertical ? 84 : 92}
                fontWeight={800}
                color={palette.text}
                highlightWords={highlightWords}
                highlightColor={THEME.accent.primary}
                highlightStyle={scene.highlightStyle ?? 'circle'}
                maxWidth={isVertical ? 920 : 1440}
                lineHeight={1.12}
              />
              {scene.subtitle && (
                <div
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: isVertical ? 34 : 30,
                    fontWeight: 500,
                    lineHeight: 1.45,
                    color: palette.secondary,
                    textAlign: 'center',
                    maxWidth: isVertical ? 840 : 1120,
                    opacity: subtitleOpacity,
                    transform: `translateY(${subtitleY}px)`,
                  }}
                >
                  {scene.subtitle}
                </div>
              )}
            </div>
          )}

          {scene.type !== 'typography' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                alignItems: isVertical ? 'center' : 'flex-start',
              }}
            >
              <KineticText
                text={scene.heading}
                mode="slideUp"
                startFrame={2}
                staggerFrames={2}
                fontSize={isVertical ? 60 : 58}
                fontWeight={800}
                color={palette.text}
                highlightWords={highlightWords}
                highlightColor={THEME.accent.primary}
                highlightStyle={scene.highlightStyle ?? 'underline'}
                align={isVertical ? 'center' : 'left'}
                maxWidth={isVertical ? 920 : 1520}
                lineHeight={1.14}
              />
              {scene.subtitle && (
                <div
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: isVertical ? 26 : 23,
                    fontWeight: 500,
                    color: palette.secondary,
                    textAlign: isVertical ? 'center' : 'left',
                    maxWidth: isVertical ? 860 : 1200,
                    opacity: subtitleOpacity,
                    transform: `translateY(${subtitleY}px)`,
                  }}
                >
                  {scene.subtitle}
                </div>
              )}
            </div>
          )}

          {scene.type === 'cards' && scene.cards && scene.cards.length > 0 && (
            <CardDeck
              cards={scene.cards.slice(0, isVertical ? 4 : 4)}
              layout={
                isVertical
                  ? 'stack'
                  : scene.cards.length === 4
                    ? 'grid'
                    : 'row'
              }
              startDelay={10}
              staggerFrames={7}
              onDark={palette.isDark}
              gap={isVertical ? 28 : scene.cards.length === 3 ? 56 : 40}
            />
          )}

          {scene.type === 'table' &&
            scene.tableColumns &&
            scene.tableRows &&
            scene.tableColumns.length > 0 && (
              <DataTable
                title={scene.tableTitle}
                columns={scene.tableColumns}
                rows={scene.tableRows}
                highlightColumnIndex={scene.highlightColumnIndex ?? 1}
                startFrame={10}
                rowStaggerFrames={7}
                onDark={palette.isDark}
              />
            )}

          {scene.type === 'diagram' &&
            scene.diagramNodes &&
            scene.diagramNodes.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: isVertical ? 24 : 12,
                }}
              >
                <SvgDiagram
                  nodes={scene.diagramNodes}
                  edges={scene.diagramEdges ?? []}
                  viewBox={isVertical ? '0 0 840 760' : '0 0 1120 380'}
                  height={isVertical ? 760 : 410}
                />
              </div>
            )}

          {scene.type === 'media' && scene.mediaFile && (
            <MediaCard
              src={scene.mediaFile}
              caption={scene.mediaCaption}
              onDark={palette.isDark}
              isVertical={isVertical}
              fps={fps}
              frame={frame}
            />
          )}
        </div>

        {/* Subtle progress rail at bottom */}
        <div
          style={{
            marginTop: isVertical ? 28 : 18,
            width: '100%',
            height: 4,
            borderRadius: 999,
            backgroundColor: palette.border,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${progressPct}%`,
              backgroundColor: THEME.accent.primary,
              borderRadius: 999,
            }}
          />
        </div>
      </Stage>

      {/* Connector arrows between 2-3 horizontal cards in 16:9 */}
      {!isVertical &&
        scene.type === 'cards' &&
        scene.cards &&
        (scene.cards.length === 2 || scene.cards.length === 3) && (
          <CardConnectorOverlay connectors={buildCardConnectors(scene.cards.length)} />
        )}
    </AbsoluteFill>
  );
};

interface MediaCardProps {
  src: string;
  caption?: string;
  onDark: boolean;
  isVertical: boolean;
  fps: number;
  frame: number;
}

const MediaCard: React.FC<MediaCardProps> = ({
  src,
  caption,
  onDark,
  isVertical,
  fps,
  frame,
}) => {
  const enter = getSpringProgress({
    frame,
    fps,
    delay: 8,
    preset: 'snappy',
  });
  const opacity = clampInterpolate(frame - 8, [0, 10], [0, 1]);
  const scale = 0.94 + enter * 0.06;
  const resolvedSrc = src.startsWith('http') ? src : staticFile(src);

  return (
    <>
      <SfxCue type="pop" from={8} volume={0.15} />
      <div
        style={{
          alignSelf: 'center',
          width: isVertical ? '100%' : '76%',
          maxHeight: isVertical ? 980 : 610,
          borderRadius: THEME.card.radius,
          backgroundColor: THEME.card.bg,
          border: `1px solid ${THEME.card.border}`,
          boxShadow: onDark ? THEME.card.shadowDark : THEME.card.shadowLight,
          padding: 18,
          boxSizing: 'border-box',
          opacity,
          transform: `scale(${scale})`,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: '#2B231D',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            maxHeight: isVertical ? 840 : 510,
          }}
        >
          <Img
            src={resolvedSrc}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        </div>
        {caption && (
          <div
            style={{
              fontFamily: FONT_SANS,
              fontSize: isVertical ? 22 : 18,
              fontWeight: 600,
              color: THEME.card.secondary,
              textAlign: 'center',
            }}
          >
            {caption}
          </div>
        )}
      </div>
    </>
  );
};

export const StudioComposition: React.FC<StudioCompositionProps> = ({
  title,
  aspectRatio,
  audioFile,
  scenes,
}) => {
  const isVertical = aspectRatio === '9:16';

  return (
    <AbsoluteFill style={{ backgroundColor: '#2B231D' }}>
      {audioFile ? <Audio src={staticFile(audioFile)} /> : null}
      {scenes.map((scene, idx) => (
        <Sequence
          key={scene.id}
          from={scene.fromFrame}
          durationInFrames={scene.durationInFrames}
        >
          <SceneView
            scene={scene}
            isVertical={isVertical}
            index={idx}
            totalScenes={scenes.length}
            projectTitle={title}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
