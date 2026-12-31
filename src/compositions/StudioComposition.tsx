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
import { SvgDiagram, type DiagramEdge, type DiagramNode } from '../components/svg/SvgDiagram';
import { KineticText } from '../components/typography/KineticText';
import { FONT_SANS, FONT_SERIF } from '../lib/fonts';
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
  x: z.number().optional(),
  y: z.number().optional(),
  label: z.string(),
  sublabel: z.string().optional(),
  color: z.string().optional(),
  delay: z.number().optional(),
});

const diagramEdgeSchema = z.object({
  id: z.string(),
  d: z.string().optional(),
  color: z.string().optional(),
  startFrame: z.number().optional(),
  durationFrames: z.number().optional(),
});

const statItemSchema = z.object({
  value: z.string(),
  label: z.string(),
  note: z.string().optional(),
  progress: z.number().min(0).max(100).optional(),
  accentColor: z.string().optional(),
});

const timelineItemSchema = z.object({
  step: z.string(),
  title: z.string(),
  detail: z.string().optional(),
});

export const studioSceneSchema = z.object({
  id: z.string(),
  fromFrame: z.number().int().nonnegative(),
  durationInFrames: z.number().int().positive(),
  stageVariant: z.enum(['cream', 'lilac', 'espresso']),
  type: z.enum([
    'typography',
    'cards',
    'diagram',
    'table',
    'stats',
    'timeline',
    'quote',
    'media',
  ]),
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
  stats: z.array(statItemSchema).optional(),
  timelineItems: z.array(timelineItemSchema).optional(),
  quoteText: z.string().optional(),
  quoteAuthor: z.string().optional(),
  mediaFile: z.string().optional(),
  mediaCaption: z.string().optional(),
});

export const studioCompositionSchema = z.object({
  projectId: z.string().default('demo'),
  title: z.string().default('Motion Studio AI'),
  templateId: z.string().default('editorial-16x9'),
  aspectRatio: z.enum(['16:9', '9:16']).default('16:9'),
  fps: z.number().int().positive().default(30),
  durationInFrames: z.number().int().positive().default(240),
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
      kicker: 'MOTION STUDIO AI',
      heading: 'Promptunu Yaz, Dinamik Sahnelere Dönüşsün',
      highlightWord: 'Dinamik',
      highlightStyle: 'circle',
      subtitle: 'Her sahne fikrine özel tipografi, kart, metrik, zaman çizelgesi ve akış diyagramı üretir.',
    },
    {
      id: 'scene-2',
      fromFrame: 120,
      durationInFrames: 120,
      stageVariant: 'cream',
      type: 'stats',
      kicker: 'HIZ & ESNEKLİK',
      heading: 'Üretimde Ölçülebilir Fark',
      highlightWord: 'Ölçülebilir',
      highlightStyle: 'underline',
      stats: [
        { value: '8', label: 'Dinamik Sahne Tipi', note: 'Kart, tablo, diyagram, metrik, alıntı', progress: 92 },
        { value: '30 fps', label: 'Full HD Kalite', note: '16:9 ve 9:16 otomatik düzen', progress: 100 },
        { value: '2 Aşama', label: 'Örnekten Finale', note: 'Anlık önizleme + Colab MP4', progress: 84 },
      ],
    },
  ],
};

const PALETTE_CYCLE = ['#D95D39', '#4D735E', '#B87D2B', '#6E5B88', '#3B6F8C'];

function buildAutoFlowLayout(
  rawNodes: Array<{ id: string; label: string; sublabel?: string; color?: string; delay?: number }>,
  isVertical: boolean,
): { nodes: DiagramNode[]; edges: DiagramEdge[]; viewBox: string; height: number } {
  const list = rawNodes.slice(0, 5);
  const n = list.length;

  if (isVertical) {
    const viewW = 860;
    const viewH = Math.max(520, n * 190);
    const startY = 100;
    const gapY = n > 1 ? (viewH - 200) / (n - 1) : 0;
    const nodes: DiagramNode[] = list.map((item, i) => ({
      id: item.id || `n${i + 1}`,
      x: viewW / 2 + (n >= 4 ? (i % 2 === 0 ? -95 : 95) : 0),
      y: startY + i * gapY,
      label: item.label.slice(0, 22),
      sublabel: item.sublabel?.slice(0, 26),
      color: item.color || PALETTE_CYCLE[i % PALETTE_CYCLE.length],
      delay: item.delay ?? 5 + i * 12,
    }));
    const edges: DiagramEdge[] = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const mx = (a.x + b.x) / 2 + (i % 2 === 0 ? 75 : -75);
      const my = (a.y + b.y) / 2;
      edges.push({
        id: `e${i + 1}`,
        d: `M ${a.x} ${a.y + 48} Q ${mx} ${my} ${b.x} ${b.y - 48}`,
        color: a.color || THEME.accent.primary,
        startFrame: (a.delay ?? 6) + 8,
        durationFrames: 18,
      });
    }
    return { nodes, edges, viewBox: `0 0 ${viewW} ${viewH}`, height: Math.min(820, viewH) };
  }

  // Horizontal 16:9 layout for 2, 3, 4, or 5 nodes — zero overlap, crisp curved arrows
  const viewW = 1480;
  const viewH = n >= 4 ? 460 : 380;
  const marginX = n === 2 ? 320 : n === 3 ? 210 : n === 4 ? 170 : 140;
  const spanX = viewW - marginX * 2;
  const nodes: DiagramNode[] = list.map((item, i) => {
    const x = n > 1 ? marginX + (spanX * i) / (n - 1) : viewW / 2;
    const y = n >= 4 ? (i % 2 === 0 ? 150 : 300) : viewH / 2;
    return {
      id: item.id || `n${i + 1}`,
      x: Math.round(x),
      y: Math.round(y),
      label: item.label.slice(0, 20),
      sublabel: item.sublabel?.slice(0, 24),
      color: item.color || PALETTE_CYCLE[i % PALETTE_CYCLE.length],
      delay: item.delay ?? 5 + i * 11,
    };
  });

  const edges: DiagramEdge[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const startX = a.x + 118;
    const endX = b.x - 118;
    const mx = (startX + endX) / 2;
    const curveLift = n >= 4 ? 0 : i % 2 === 0 ? -68 : 68;
    const my = (a.y + b.y) / 2 + curveLift;
    edges.push({
      id: `e${i + 1}`,
      d: `M ${Math.round(startX)} ${a.y} Q ${Math.round(mx)} ${Math.round(my)} ${Math.round(endX)} ${b.y}`,
      color: a.color || THEME.accent.primary,
      startFrame: (a.delay ?? 5) + 7,
      durationFrames: 18,
    });
  }

  return { nodes, edges, viewBox: `0 0 ${viewW} ${viewH}`, height: n >= 4 ? 460 : 410 };
}

interface StatsViewProps {
  items: NonNullable<StudioScene['stats']>;
  isVertical: boolean;
  onDark: boolean;
}

const StatsView: React.FC<StatsViewProps> = ({ items, isVertical, onDark }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shown = items.slice(0, isVertical ? 3 : 4);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: isVertical ? '1fr' : `repeat(${Math.max(1, shown.length)}, minmax(0, 1fr))`,
        gap: isVertical ? 26 : 34,
        width: '100%',
      }}
    >
      {shown.map((st, idx) => {
        const delay = 8 + idx * 8;
        const enter = getSpringProgress({ frame, fps, delay, preset: 'snappy', clamp: false });
        const opacity = clampInterpolate(frame - delay, [0, 10], [0, 1]);
        const y = (1 - enter) * 44;
        const accent = st.accentColor || PALETTE_CYCLE[idx % PALETTE_CYCLE.length];
        const barW =
          st.progress !== undefined
            ? clampInterpolate(frame - delay, [8, 30], [0, st.progress])
            : 0;

        return (
          <React.Fragment key={`${st.label}-${idx}`}>
            <SfxCue type="pop" from={delay} volume={0.14} />
            <div
              style={{
                borderRadius: THEME.card.radius,
                backgroundColor: THEME.card.bg,
                border: `1px solid ${THEME.card.border}`,
                boxShadow: onDark ? THEME.card.shadowDark : THEME.card.shadowLight,
                padding: isVertical ? '30px 30px' : '38px 34px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                opacity,
                transform: `translateY(${y}px) scale(${0.95 + enter * 0.05})`,
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 5,
                  backgroundColor: accent,
                }}
              />
              <div
                style={{
                  fontFamily: FONT_SERIF,
                  fontSize: isVertical ? 76 : 72,
                  fontWeight: 800,
                  color: accent,
                  lineHeight: 1.02,
                  letterSpacing: '-0.03em',
                }}
              >
                {st.value}
              </div>
              <div
                style={{
                  fontFamily: FONT_SERIF,
                  fontSize: isVertical ? 30 : 28,
                  fontWeight: 700,
                  color: THEME.card.text,
                  lineHeight: 1.2,
                }}
              >
                {st.label}
              </div>
              {st.note && (
                <div
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: isVertical ? 20 : 18,
                    fontWeight: 500,
                    color: THEME.card.secondary,
                    lineHeight: 1.4,
                  }}
                >
                  {st.note}
                </div>
              )}
              {st.progress !== undefined && (
                <div
                  style={{
                    marginTop: 8,
                    width: '100%',
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: 'rgba(43, 35, 29, 0.12)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${barW}%`,
                      height: '100%',
                      borderRadius: 999,
                      backgroundColor: accent,
                    }}
                  />
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

interface TimelineViewProps {
  items: NonNullable<StudioScene['timelineItems']>;
  isVertical: boolean;
  onDark: boolean;
}

const TimelineView: React.FC<TimelineViewProps> = ({ items, isVertical, onDark }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shown = items.slice(0, isVertical ? 4 : 4);
  const railProgress = clampInterpolate(frame, [6, 38], [0, 100]);

  if (isVertical) {
    return (
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 26, paddingLeft: 46 }}>
        <div
          style={{
            position: 'absolute',
            left: 15,
            top: 12,
            bottom: 12,
            width: 4,
            backgroundColor: onDark ? 'rgba(243,239,230,0.18)' : 'rgba(43,35,29,0.15)',
            borderRadius: 999,
          }}
        >
          <div
            style={{
              width: '100%',
              height: `${railProgress}%`,
              backgroundColor: THEME.accent.primary,
              borderRadius: 999,
            }}
          />
        </div>
        {shown.map((item, idx) => {
          const delay = 8 + idx * 9;
          const enter = getSpringProgress({ frame, fps, delay, preset: 'snappy' });
          const opacity = clampInterpolate(frame - delay, [0, 10], [0, 1]);
          return (
            <React.Fragment key={`${item.step}-${idx}`}>
              <SfxCue type="pop" from={delay} volume={0.14} />
              <div
                style={{
                  position: 'relative',
                  borderRadius: THEME.card.radius,
                  backgroundColor: THEME.card.bg,
                  border: `1px solid ${THEME.card.border}`,
                  boxShadow: onDark ? THEME.card.shadowDark : THEME.card.shadowLight,
                  padding: '22px 26px',
                  opacity,
                  transform: `translateX(${(1 - enter) * 32}px)`,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: -40,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    backgroundColor: THEME.accent.primary,
                    border: '4px solid #F3EFE6',
                  }}
                />
                <div style={{ fontSize: 14, fontWeight: 700, color: THEME.accent.primary, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                  {item.step}
                </div>
                <div style={{ fontFamily: FONT_SERIF, fontSize: 28, fontWeight: 700, color: THEME.card.text, marginTop: 4 }}>
                  {item.title}
                </div>
                {item.detail && (
                  <div style={{ fontSize: 18, color: THEME.card.secondary, marginTop: 6, lineHeight: 1.4 }}>
                    {item.detail}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', paddingTop: 32 }}>
      <div
        style={{
          position: 'relative',
          height: 6,
          backgroundColor: onDark ? 'rgba(243,239,230,0.18)' : 'rgba(43,35,29,0.14)',
          borderRadius: 999,
          marginBottom: 40,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${railProgress}%`,
            backgroundColor: THEME.accent.primary,
            borderRadius: 999,
          }}
        />
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, shown.length)}, minmax(0, 1fr))`,
          gap: 28,
        }}
      >
        {shown.map((item, idx) => {
          const delay = 8 + idx * 9;
          const enter = getSpringProgress({ frame, fps, delay, preset: 'snappy' });
          const opacity = clampInterpolate(frame - delay, [0, 10], [0, 1]);
          return (
            <React.Fragment key={`${item.step}-${idx}`}>
              <SfxCue type="pop" from={delay} volume={0.14} />
              <div
                style={{
                  position: 'relative',
                  borderRadius: THEME.card.radius,
                  backgroundColor: THEME.card.bg,
                  border: `1px solid ${THEME.card.border}`,
                  boxShadow: onDark ? THEME.card.shadowDark : THEME.card.shadowLight,
                  padding: '28px 24px',
                  opacity,
                  transform: `translateY(${(1 - enter) * 36}px)`,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: -54,
                    left: 24,
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    backgroundColor: PALETTE_CYCLE[idx % PALETTE_CYCLE.length],
                    border: '4px solid #F3EFE6',
                  }}
                />
                <div style={{ fontSize: 13, fontWeight: 700, color: PALETTE_CYCLE[idx % PALETTE_CYCLE.length], letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                  {item.step}
                </div>
                <div style={{ fontFamily: FONT_SERIF, fontSize: 27, fontWeight: 700, color: THEME.card.text, marginTop: 8, lineHeight: 1.2 }}>
                  {item.title}
                </div>
                {item.detail && (
                  <div style={{ fontSize: 17, color: THEME.card.secondary, marginTop: 10, lineHeight: 1.45 }}>
                    {item.detail}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

interface QuoteViewProps {
  text: string;
  author?: string;
  isVertical: boolean;
  onDark: boolean;
}

const QuoteView: React.FC<QuoteViewProps> = ({ text, author, isVertical, onDark }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = getSpringProgress({ frame, fps, delay: 6, preset: 'snappy' });
  const opacity = clampInterpolate(frame - 6, [0, 12], [0, 1]);

  return (
    <>
      <SfxCue type="pop" from={6} volume={0.14} />
      <div
        style={{
          alignSelf: 'center',
          width: isVertical ? '100%' : '82%',
          borderRadius: 22,
          backgroundColor: THEME.card.bg,
          border: `1px solid ${THEME.card.border}`,
          boxShadow: onDark ? THEME.card.shadowDark : THEME.card.shadowLight,
          padding: isVertical ? '54px 44px' : '58px 72px',
          position: 'relative',
          opacity,
          transform: `translateY(${(1 - enter) * 32}px) scale(${0.96 + enter * 0.04})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 34,
            fontFamily: FONT_SERIF,
            fontSize: 132,
            lineHeight: 1,
            color: THEME.accent.primary,
            opacity: 0.28,
          }}
        >
          “
        </div>
        <div
          style={{
            position: 'relative',
            fontFamily: FONT_SERIF,
            fontSize: isVertical ? 46 : 48,
            fontWeight: 700,
            lineHeight: 1.28,
            color: THEME.card.text,
            textAlign: 'center',
          }}
        >
          {text}
        </div>
        {author && (
          <div
            style={{
              marginTop: 28,
              fontFamily: FONT_SANS,
              fontSize: isVertical ? 22 : 20,
              fontWeight: 700,
              color: THEME.accent.primary,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              textAlign: 'center',
            }}
          >
            — {author}
          </div>
        )}
      </div>
    </>
  );
};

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

  const autoDiagram =
    scene.type === 'diagram' && scene.diagramNodes && scene.diagramNodes.length > 0
      ? buildAutoFlowLayout(scene.diagramNodes, isVertical)
      : null;

  return (
    <AbsoluteFill style={{ opacity: sceneOpacity }}>
      <SfxCue type="whoosh" from={0} volume={0.14} />

      <Stage
        variant={scene.stageVariant}
        texture={scene.stageVariant === 'lilac' ? 'dots' : 'paper'}
        paddingX={padX}
        paddingY={padY}
      >
        {/* Top bar */}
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
            <div style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: THEME.accent.primary }} />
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
            gap: isVertical ? 40 : 34,
          }}
        >
          {scene.type === 'typography' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: isVertical ? 34 : 26,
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

          {scene.type !== 'typography' && scene.type !== 'quote' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                alignItems: isVertical ? 'center' : 'flex-start',
              }}
            >
              <KineticText
                text={scene.heading}
                mode="slideUp"
                startFrame={2}
                staggerFrames={2}
                fontSize={isVertical ? 58 : 56}
                fontWeight={800}
                color={palette.text}
                highlightWords={highlightWords}
                highlightColor={THEME.accent.primary}
                highlightStyle={scene.highlightStyle ?? 'underline'}
                align={isVertical ? 'center' : 'left'}
                maxWidth={isVertical ? 920 : 1540}
                lineHeight={1.14}
              />
              {scene.subtitle && (
                <div
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: isVertical ? 26 : 22,
                    fontWeight: 500,
                    color: palette.secondary,
                    textAlign: isVertical ? 'center' : 'left',
                    maxWidth: isVertical ? 860 : 1220,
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
              cards={scene.cards.slice(0, 4)}
              layout={isVertical ? 'stack' : scene.cards.length === 4 ? 'grid' : 'row'}
              startDelay={10}
              staggerFrames={7}
              onDark={palette.isDark}
              gap={isVertical ? 24 : 38}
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

          {scene.type === 'diagram' && autoDiagram && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <SvgDiagram
                nodes={autoDiagram.nodes}
                edges={autoDiagram.edges}
                viewBox={autoDiagram.viewBox}
                height={autoDiagram.height}
              />
            </div>
          )}

          {scene.type === 'stats' && scene.stats && scene.stats.length > 0 && (
            <StatsView items={scene.stats} isVertical={isVertical} onDark={palette.isDark} />
          )}

          {scene.type === 'timeline' && scene.timelineItems && scene.timelineItems.length > 0 && (
            <TimelineView items={scene.timelineItems} isVertical={isVertical} onDark={palette.isDark} />
          )}

          {scene.type === 'quote' && (
            <QuoteView
              text={scene.quoteText || scene.heading}
              author={scene.quoteAuthor || scene.subtitle}
              isVertical={isVertical}
              onDark={palette.isDark}
            />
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

        {/* Bottom progress rail */}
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

const MediaCard: React.FC<MediaCardProps> = ({ src, caption, onDark, isVertical, fps, frame }) => {
  const enter = getSpringProgress({ frame, fps, delay: 8, preset: 'snappy' });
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
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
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
        <Sequence key={scene.id} from={scene.fromFrame} durationInFrames={scene.durationInFrames}>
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
