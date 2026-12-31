import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { z } from 'zod';
import { FONT_SANS, FONT_SERIF } from '../lib/fonts';

export const colorGradePresetSchema = z.enum([
  'none',
  'winter-cozy',
  'cinematic-warm',
  'teal-orange',
  'moody-dark',
  'vintage-film',
  'pastel-soft',
  'bw-noir',
  'vivid',
]);

export const editClipSchema = z.object({
  id: z.string(),
  fromFrame: z.number().int().nonnegative(),
  durationInFrames: z.number().int().positive(),
  mediaType: z.enum(['video', 'image', 'title']),
  mediaFile: z.string().optional(),
  trimStartSec: z.number().nonnegative().optional(),
  muteClipAudio: z.boolean().default(true),
  motion: z
    .enum(['zoomIn', 'zoomOut', 'panLeft', 'panRight', 'static'])
    .default('zoomIn'),
  transition: z
    .enum(['crossfade', 'dipBlack', 'zoomCut', 'slideLeft', 'cut'])
    .default('crossfade'),
  overlayText: z.string().optional(),
  overlaySubtext: z.string().optional(),
  overlayPosition: z.enum(['none', 'bottom', 'center', 'top']).default('none'),
  overlayStyle: z
    .enum(['minimal-sans', 'editorial-serif', 'cinematic-caps', 'subtitle-bar'])
    .default('minimal-sans'),
});

export const studioCompositionSchema = z.object({
  projectId: z.string().default('demo'),
  title: z.string().default('Motion Studio'),
  templateId: z.string().default('winter-cozy-9x16'),
  aspectRatio: z.enum(['16:9', '9:16', '1:1']).default('9:16'),
  fps: z.number().int().positive().default(30),
  durationInFrames: z.number().int().positive().default(300),
  colorGrade: z
    .object({
      preset: colorGradePresetSchema.default('winter-cozy'),
      vignette: z.number().min(0).max(1).default(0.35),
      grain: z.number().min(0).max(1).default(0.15),
    })
    .default({ preset: 'winter-cozy', vignette: 0.35, grain: 0.15 }),
  atmosphere: z.enum(['none', 'snow', 'bokeh', 'film-dust']).default('none'),
  musicMood: z
    .enum(['none', 'winter-cozy', 'lofi-chill', 'cinematic-ambient', 'upbeat-minimal'])
    .default('none'),
  musicFile: z.string().optional(),
  musicVolume: z.number().min(0).max(1).default(0.38),
  voiceoverFile: z.string().optional(),
  clips: z.array(editClipSchema),
});

export type ColorGradePreset = z.infer<typeof colorGradePresetSchema>;
export type EditClip = z.infer<typeof editClipSchema>;
export type StudioCompositionProps = z.infer<typeof studioCompositionSchema>;

export const defaultStudioCompositionProps: StudioCompositionProps = {
  projectId: 'demo',
  title: 'Sıcak Kış Hikayesi',
  templateId: 'winter-cozy-9x16',
  aspectRatio: '9:16',
  fps: 30,
  durationInFrames: 180,
  colorGrade: { preset: 'winter-cozy', vignette: 0.35, grain: 0.15 },
  atmosphere: 'snow',
  musicMood: 'winter-cozy',
  musicVolume: 0.38,
  clips: [
    {
      id: 'clip-1',
      fromFrame: 0,
      durationInFrames: 90,
      mediaType: 'title',
      motion: 'zoomIn',
      transition: 'crossfade',
      muteClipAudio: true,
      overlayText: 'Kışın Sessiz Güzelliği',
      overlaySubtext: 'Video ve fotoğraflarını yükle, kurguyu AI hazırlasın',
      overlayPosition: 'center',
      overlayStyle: 'editorial-serif',
    },
    {
      id: 'clip-2',
      fromFrame: 90,
      durationInFrames: 90,
      mediaType: 'title',
      motion: 'zoomOut',
      transition: 'dipBlack',
      muteClipAudio: true,
      overlayText: 'Sinematik Color Grading',
      overlaySubtext: 'Colab ile Full HD render',
      overlayPosition: 'bottom',
      overlayStyle: 'minimal-sans',
    },
  ],
};

const GRADE_CONFIG: Record<
  ColorGradePreset,
  { filter: string; tint: string; blend: React.CSSProperties['mixBlendMode']; tintOpacity: number }
> = {
  none: {
    filter: 'none',
    tint: 'transparent',
    blend: 'normal',
    tintOpacity: 0,
  },
  'winter-cozy': {
    filter: 'contrast(1.09) saturate(1.12) brightness(0.98) sepia(0.12)',
    tint: 'linear-gradient(155deg, rgba(255, 198, 128, 0.24) 0%, rgba(145, 185, 224, 0.18) 100%)',
    blend: 'soft-light',
    tintOpacity: 0.9,
  },
  'cinematic-warm': {
    filter: 'contrast(1.14) saturate(1.08) sepia(0.18) brightness(0.96)',
    tint: 'linear-gradient(180deg, rgba(255, 166, 77, 0.22) 0%, rgba(40, 22, 10, 0.22) 100%)',
    blend: 'soft-light',
    tintOpacity: 0.95,
  },
  'teal-orange': {
    filter: 'contrast(1.18) saturate(1.22) brightness(0.96)',
    tint: 'linear-gradient(135deg, rgba(0, 168, 181, 0.28) 0%, rgba(255, 124, 52, 0.26) 100%)',
    blend: 'soft-light',
    tintOpacity: 0.9,
  },
  'moody-dark': {
    filter: 'contrast(1.22) saturate(0.76) brightness(0.84)',
    tint: 'linear-gradient(180deg, rgba(24, 34, 48, 0.35) 0%, rgba(10, 10, 12, 0.45) 100%)',
    blend: 'multiply',
    tintOpacity: 0.65,
  },
  'vintage-film': {
    filter: 'contrast(0.96) saturate(0.84) sepia(0.28) brightness(1.02)',
    tint: 'linear-gradient(180deg, rgba(235, 210, 165, 0.22) 0%, rgba(92, 68, 46, 0.18) 100%)',
    blend: 'soft-light',
    tintOpacity: 0.9,
  },
  'pastel-soft': {
    filter: 'contrast(0.92) saturate(0.92) brightness(1.08)',
    tint: 'linear-gradient(135deg, rgba(255, 210, 224, 0.22) 0%, rgba(196, 228, 255, 0.22) 100%)',
    blend: 'screen',
    tintOpacity: 0.35,
  },
  'bw-noir': {
    filter: 'grayscale(1) contrast(1.28) brightness(0.95)',
    tint: 'transparent',
    blend: 'normal',
    tintOpacity: 0,
  },
  vivid: {
    filter: 'contrast(1.12) saturate(1.36) brightness(1.03)',
    tint: 'linear-gradient(135deg, rgba(255, 220, 180, 0.08) 0%, rgba(180, 220, 255, 0.08) 100%)',
    blend: 'overlay',
    tintOpacity: 0.6,
  },
};

const SNOW_PARTICLES = Array.from({ length: 38 }, (_, i) => {
  const seed = (i * 9301 + 49297) % 233280;
  const r1 = seed / 233280;
  const r2 = ((i * 7919 + 104729) % 233280) / 233280;
  const r3 = ((i * 3571 + 29173) % 233280) / 233280;
  return {
    id: i,
    xPct: r1 * 100,
    startYPct: r2 * 100,
    size: 2.5 + r3 * 5.5,
    speed: 14 + r2 * 20,
    sway: 10 + r1 * 18,
    opacity: 0.32 + r3 * 0.55,
    phase: r1 * Math.PI * 2,
  };
});

const BOKEH_ORBS = Array.from({ length: 14 }, (_, i) => {
  const r1 = ((i * 6131 + 19381) % 1000) / 1000;
  const r2 = ((i * 4219 + 33197) % 1000) / 1000;
  const colors = ['#FFE1A8', '#FFD19A', '#FFF2D6', '#F4C98E'];
  return {
    id: i,
    xPct: r1 * 100,
    yPct: r2 * 100,
    size: 46 + r1 * 110,
    color: colors[i % colors.length],
    opacity: 0.08 + r2 * 0.14,
    phase: i * 0.9,
  };
});

const AtmosphereOverlay: React.FC<{
  mode: StudioCompositionProps['atmosphere'];
}> = ({ mode }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  if (mode === 'none') return null;

  if (mode === 'snow') {
    return (
      <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
        {SNOW_PARTICLES.map((p) => {
          const y = (p.startYPct + t * p.speed) % 112 - 6;
          const x = p.xPct + Math.sin(t * 0.9 + p.phase) * (p.sway * 0.12);
          return (
            <div
              key={p.id}
              style={{
                position: 'absolute',
                left: `${x}%`,
                top: `${y}%`,
                width: p.size,
                height: p.size,
                borderRadius: 999,
                backgroundColor: '#FFFFFF',
                opacity: p.opacity,
                boxShadow: '0 0 8px rgba(255,255,255,0.65)',
              }}
            />
          );
        })}
      </AbsoluteFill>
    );
  }

  if (mode === 'bokeh') {
    return (
      <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
        {BOKEH_ORBS.map((o) => {
          const pulse = 0.72 + Math.sin(t * 1.1 + o.phase) * 0.28;
          const dy = Math.sin(t * 0.4 + o.phase) * 18;
          return (
            <div
              key={o.id}
              style={{
                position: 'absolute',
                left: `${o.xPct}%`,
                top: `${o.yPct}%`,
                width: o.size,
                height: o.size,
                borderRadius: 999,
                background: `radial-gradient(circle, ${o.color} 0%, transparent 72%)`,
                opacity: o.opacity * pulse,
                transform: `translate(-50%, calc(-50% + ${dy}px))`,
                mixBlendMode: 'screen',
              }}
            />
          );
        })}
      </AbsoluteFill>
    );
  }

  // film-dust
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {SNOW_PARTICLES.slice(0, 12).map((p) => {
        const flick = ((frame + p.id * 7) % 19) < 2 ? p.opacity * 0.5 : 0;
        return (
          <div
            key={p.id}
            style={{
              position: 'absolute',
              left: `${(p.xPct + frame * 0.3) % 100}%`,
              top: `${p.startYPct}%`,
              width: 2,
              height: p.size * 2.2,
              backgroundColor: '#F6E8CF',
              opacity: flick,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const ClipView: React.FC<{
  clip: EditClip;
  grade: StudioCompositionProps['colorGrade'];
  isVertical: boolean;
  fps: number;
}> = ({ clip, grade, isVertical, fps }) => {
  const frame = useCurrentFrame();
  const dur = Math.max(2, clip.durationInFrames);
  const progress = Math.min(1, Math.max(0, frame / dur));
  const eased = Easing.inOut(Easing.sin)(progress);

  // Transition opacity & slight entrance push
  const transFrames = Math.min(12, Math.floor(dur / 4));
  let opacity = 1;
  let transTranslateX = 0;
  let transScaleBonus = 0;

  if (clip.transition === 'crossfade') {
    const fadeIn = interpolate(frame, [0, transFrames], [0, 1], { extrapolateRight: 'clamp' });
    const fadeOut = interpolate(frame, [dur - transFrames, dur], [1, 0], { extrapolateLeft: 'clamp' });
    opacity = Math.min(fadeIn, fadeOut);
  } else if (clip.transition === 'dipBlack') {
    const fadeIn = interpolate(frame, [0, transFrames + 4], [0, 1], { extrapolateRight: 'clamp' });
    const fadeOut = interpolate(frame, [dur - transFrames - 4, dur], [1, 0], { extrapolateLeft: 'clamp' });
    opacity = Math.min(fadeIn, fadeOut);
  } else if (clip.transition === 'slideLeft') {
    transTranslateX = interpolate(frame, [0, transFrames], [120, 0], {
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
    opacity = interpolate(frame, [0, Math.max(4, transFrames - 4)], [0, 1], {
      extrapolateRight: 'clamp',
    });
  } else if (clip.transition === 'zoomCut') {
    transScaleBonus = interpolate(frame, [0, transFrames], [0.12, 0], {
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
  }

  // Smooth Ken Burns camera motion
  let scale = 1.04;
  let translateX = 0;
  if (clip.motion === 'zoomIn') {
    scale = 1.0 + eased * 0.1;
  } else if (clip.motion === 'zoomOut') {
    scale = 1.1 - eased * 0.1;
  } else if (clip.motion === 'panLeft') {
    scale = 1.08;
    translateX = interpolate(eased, [0, 1], [28, -28]);
  } else if (clip.motion === 'panRight') {
    scale = 1.08;
    translateX = interpolate(eased, [0, 1], [-28, 28]);
  }

  const gradeCfg = GRADE_CONFIG[grade.preset] || GRADE_CONFIG.none;
  const src = clip.mediaFile
    ? clip.mediaFile.startsWith('http')
      ? clip.mediaFile
      : staticFile(clip.mediaFile)
    : '';
  const startFromFrames = Math.max(0, Math.round((clip.trimStartSec || 0) * fps));

  // Minimal clean overlay positioning
  const showOverlay = Boolean(clip.overlayText?.trim()) && clip.overlayPosition !== 'none';
  const overlayOpacity = interpolate(frame, [6, 18, dur - 14, dur - 2], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const overlayY = interpolate(frame, [6, 20], [18, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const justifyPos =
    clip.overlayPosition === 'top'
      ? 'flex-start'
      : clip.overlayPosition === 'bottom'
        ? 'flex-end'
        : 'center';

  const textFont =
    clip.overlayStyle === 'editorial-serif' ? FONT_SERIF : FONT_SANS;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0A0B0D', opacity }}>
      {/* Media layer */}
      <AbsoluteFill
        style={{
          overflow: 'hidden',
          filter: gradeCfg.filter,
          transform: `translateX(${translateX + transTranslateX}px) scale(${scale + transScaleBonus})`,
        }}
      >
        {clip.mediaType === 'video' && src ? (
          <OffthreadVideo
            src={src}
            startFrom={startFromFrames}
            muted={clip.muteClipAudio !== false}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : clip.mediaType === 'image' && src ? (
          <Img
            src={src}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <AbsoluteFill
            style={{
              background:
                'radial-gradient(circle at 50% 42%, #2B241E 0%, #12100E 65%, #090807 100%)',
            }}
          />
        )}
      </AbsoluteFill>

      {/* Color-grading tint wash */}
      {gradeCfg.tintOpacity > 0 && (
        <AbsoluteFill
          style={{
            background: gradeCfg.tint,
            mixBlendMode: gradeCfg.blend,
            opacity: gradeCfg.tintOpacity,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Subtle cinematic vignette */}
      {grade.vignette > 0 && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 78% 74% at 50% 50%, transparent 48%, rgba(0,0,0,${Math.min(0.85, grade.vignette * 0.85)}) 100%)`,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Minimal legible gradient scrim behind overlay text */}
      {showOverlay && (
        <AbsoluteFill
          style={{
            justifyContent: justifyPos,
            alignItems: 'center',
            padding: isVertical ? '140px 72px' : '90px 110px',
            pointerEvents: 'none',
            background:
              clip.overlayPosition === 'bottom'
                ? 'linear-gradient(to top, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.0) 42%)'
                : clip.overlayPosition === 'top'
                  ? 'linear-gradient(to bottom, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0.0) 38%)'
                  : 'rgba(0,0,0,0.18)',
          }}
        >
          <div
            style={{
              textAlign: 'center',
              opacity: overlayOpacity,
              transform: `translateY(${overlayY}px)`,
              maxWidth: isVertical ? 900 : 1280,
              padding: clip.overlayStyle === 'subtitle-bar' ? '14px 28px' : 0,
              borderRadius: clip.overlayStyle === 'subtitle-bar' ? 12 : 0,
              backgroundColor:
                clip.overlayStyle === 'subtitle-bar' ? 'rgba(0,0,0,0.55)' : 'transparent',
            }}
          >
            <div
              style={{
                fontFamily: textFont,
                fontSize:
                  clip.overlayStyle === 'cinematic-caps'
                    ? isVertical
                      ? 52
                      : 58
                    : clip.overlayStyle === 'subtitle-bar'
                      ? isVertical
                        ? 38
                        : 42
                      : isVertical
                        ? 68
                        : 72,
                fontWeight: clip.overlayStyle === 'minimal-sans' ? 600 : 700,
                letterSpacing:
                  clip.overlayStyle === 'cinematic-caps' ? '0.18em' : '-0.02em',
                textTransform:
                  clip.overlayStyle === 'cinematic-caps' ? 'uppercase' : 'none',
                color: '#FFFFFF',
                lineHeight: 1.16,
                textShadow: '0 4px 24px rgba(0,0,0,0.65)',
              }}
            >
              {clip.overlayText}
            </div>
            {clip.overlaySubtext && (
              <div
                style={{
                  marginTop: 14,
                  fontFamily: FONT_SANS,
                  fontSize: isVertical ? 28 : 26,
                  fontWeight: 400,
                  letterSpacing: '0.02em',
                  color: 'rgba(255,255,255,0.88)',
                  textShadow: '0 2px 14px rgba(0,0,0,0.65)',
                }}
              >
                {clip.overlaySubtext}
              </div>
            )}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

export const StudioComposition: React.FC<StudioCompositionProps> = ({
  aspectRatio,
  fps,
  durationInFrames,
  colorGrade,
  atmosphere,
  musicFile,
  musicVolume = 0.38,
  voiceoverFile,
  clips,
}) => {
  const frame = useCurrentFrame();
  const isVertical = aspectRatio === '9:16';

  // Smooth fade-in and fade-out for background music
  const fadeLen = Math.min(45, Math.floor(durationInFrames / 5));
  const bgmVol = interpolate(
    frame,
    [0, Math.max(1, fadeLen), Math.max(2, durationInFrames - fadeLen), durationInFrames],
    [0, musicVolume, musicVolume, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  return (
    <AbsoluteFill style={{ backgroundColor: '#0A0B0D' }}>
      {musicFile ? (
        <Audio src={staticFile(musicFile)} volume={() => bgmVol} />
      ) : null}
      {voiceoverFile ? <Audio src={staticFile(voiceoverFile)} volume={1} /> : null}

      {clips.map((clip) => (
        <Sequence
          key={clip.id}
          from={clip.fromFrame}
          durationInFrames={clip.durationInFrames}
        >
          <ClipView
            clip={clip}
            grade={colorGrade}
            isVertical={isVertical}
            fps={fps || 30}
          />
        </Sequence>
      ))}

      <AtmosphereOverlay mode={atmosphere} />
    </AbsoluteFill>
  );
};
