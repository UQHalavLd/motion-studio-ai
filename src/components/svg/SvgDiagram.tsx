import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_SANS, FONT_SERIF } from '../../lib/fonts';
import { clampInterpolate, getSpringProgress } from '../../lib/motion';
import { THEME } from '../../lib/theme';
import { SfxCue } from '../audio/SfxCue';
import { ConnectorArrowSvg } from './ConnectorArrow';

export interface DiagramNode {
  id: string;
  x: number;
  y: number;
  label: string;
  sublabel?: string;
  color?: string;
  delay: number;
}

export interface DiagramEdge {
  id: string;
  d: string;
  color?: string;
  startFrame: number;
  durationFrames: number;
}

export interface SvgDiagramProps {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  viewBox?: string;
  width?: number | string;
  height?: number | string;
  playSfx?: boolean;
  sfxVolume?: number;
}

/**
 * Renders an editorial vector diagram with rounded cream (#EAE2D3) node cards
 * connected by terracotta (#D95D39) arrow-tipped SVG curves.
 * Renders SfxCue siblings outside `<svg>` so audio stays valid in DOM.
 */
export const SvgDiagram: React.FC<SvgDiagramProps> = ({
  nodes,
  edges,
  viewBox = '0 0 1120 380',
  width = '100%',
  height = 380,
  playSfx = true,
  sfxVolume = 0.15,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {playSfx &&
        edges.map((edge) => (
          <SfxCue
            key={`${edge.id}-sfx`}
            type="stroke"
            from={edge.startFrame}
            volume={sfxVolume}
          />
        ))}
      {playSfx &&
        nodes.map((node) => (
          <SfxCue
            key={`${node.id}-sfx`}
            type="pop"
            from={node.delay}
            volume={sfxVolume}
          />
        ))}

      <svg
        viewBox={viewBox}
        width={width}
        height={height}
        style={{ overflow: 'visible', fontFamily: FONT_SANS }}
      >
        <defs>
          <filter id="node-card-shadow" x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow
              dx="0"
              dy="10"
              stdDeviation="12"
              floodColor="#2B231D"
              floodOpacity="0.14"
            />
          </filter>
        </defs>

        {/* Animated arrow-tipped SVG curves */}
        {edges.map((edge) => (
          <ConnectorArrowSvg
            key={edge.id}
            d={edge.d}
            startFrame={edge.startFrame}
            durationFrames={edge.durationFrames}
            color={edge.color ?? THEME.accent.primary}
            strokeWidth={3.5}
            showGuideTrack
          />
        ))}

        {/* Editorial cream node cards */}
        {nodes.map((node) => {
          const pop = getSpringProgress({
            frame,
            fps,
            delay: node.delay,
            preset: 'snappy',
            clamp: false,
          });
          const opacity = clampInterpolate(frame - node.delay, [0, 8], [0, 1]);
          const scale = 0.8 + pop * 0.2;
          const accent = node.color ?? THEME.accent.primary;

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y}) scale(${scale})`}
              opacity={opacity}
            >
              <rect
                x={-112}
                y={-44}
                width={224}
                height={88}
                rx={16}
                fill={THEME.card.bg}
                stroke={THEME.card.border}
                strokeWidth={1.5}
                filter="url(#node-card-shadow)"
              />
              {/* Top accent bar clipped cleanly inside rounded corners */}
              <rect
                x={-96}
                y={-44}
                width={192}
                height={4}
                rx={2}
                fill={accent}
              />
              <text
                x={0}
                y={-4}
                textAnchor="middle"
                fill={THEME.card.text}
                fontSize={22}
                fontWeight={700}
                fontFamily={FONT_SERIF}
              >
                {node.label}
              </text>
              {node.sublabel && (
                <text
                  x={0}
                  y={22}
                  textAnchor="middle"
                  fill={accent}
                  fontSize={14}
                  fontWeight={600}
                  fontFamily={FONT_SANS}
                >
                  {node.sublabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
