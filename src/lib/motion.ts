import { interpolate, spring, type SpringConfig } from 'remotion';

export const SPRING_PRESETS = {
  snappy: { damping: 20, stiffness: 220, mass: 0.8 },
  smooth: { damping: 200 },
  bouncy: { damping: 12, stiffness: 180, mass: 0.7 },
  heavy: { damping: 24, stiffness: 120, mass: 1.4 },
} as const satisfies Record<string, Partial<SpringConfig>>;

export type SpringPreset = keyof typeof SPRING_PRESETS;

/**
 * Deterministic clamped interpolation helper so values never overshoot
 * outside the defined output range.
 */
export function clampInterpolate(
  frame: number,
  inputRange: readonly [number, number] | readonly number[],
  outputRange: readonly [number, number] | readonly number[],
  easing?: (t: number) => number,
): number {
  return interpolate(frame, inputRange, outputRange, {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    ...(easing ? { easing } : {}),
  });
}

export interface SpringProgressOptions {
  frame: number;
  fps: number;
  delay?: number;
  preset?: SpringPreset;
  durationInFrames?: number;
  clamp?: boolean;
}

/**
 * Computes a deterministic spring progress starting at `delay`.
 * Returns 0 cleanly for frames prior to `delay`.
 */
export function getSpringProgress({
  frame,
  fps,
  delay = 0,
  preset = 'snappy',
  durationInFrames,
  clamp = true,
}: SpringProgressOptions): number {
  const localFrame = frame - delay;
  if (localFrame <= 0) {
    return 0;
  }

  const value = spring({
    frame: localFrame,
    fps,
    config: SPRING_PRESETS[preset],
    ...(durationInFrames !== undefined ? { durationInFrames } : {}),
  });

  if (!clamp) {
    return value;
  }
  return Math.max(0, Math.min(1, value));
}

/**
 * Computes deterministic stagger delay in frames for indexed lists.
 */
export function staggerDelay(
  index: number,
  stepFrames = 6,
  baseDelay = 0,
): number {
  return baseDelay + index * stepFrames;
}
