import { clamp01 } from './TimelineDirector.ts';
import type { PhotoSlotId } from './types.ts';

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export interface TimelineChoreographyState {
  progress: number;
  activeSharpSlot: PhotoSlotId | null;
  sharpPhotoOpacity: number;
  vortexEnergy: number;
  restingCalmness: number;
  slotWeightA: number;
  slotWeightB: number;
  slotWeightC: number;
}

/**
 * Computes synchronized weights across the Gate 2 sequence so ParticleEngine,
 * PhotoSurface, CameraDirector, and EnvironmentDirector never desynchronize.
 */
export function evaluateGate2Choreography(
  rawProgress: number,
): TimelineChoreographyState {
  const p = clamp01(rawProgress);

  // Sharp photographic resting plateaus (wide enough to tolerate small scroll jitters).
  const sharpA = smoothstep(0.21, 0.245, p) * (1 - smoothstep(0.315, 0.345, p));
  const sharpB = smoothstep(0.7, 0.73, p) * (1 - smoothstep(0.79, 0.815, p));
  const sharpC = smoothstep(0.93, 0.96, p);

  let activeSharpSlot: PhotoSlotId | null = null;
  let sharpPhotoOpacity = 0;

  if (sharpA >= sharpB && sharpA >= sharpC && sharpA > 0.001) {
    activeSharpSlot = 'A';
    sharpPhotoOpacity = sharpA;
  } else if (sharpB >= sharpA && sharpB >= sharpC && sharpB > 0.001) {
    activeSharpSlot = 'B';
    sharpPhotoOpacity = sharpB;
  } else if (sharpC > 0.001) {
    activeSharpSlot = 'C';
    sharpPhotoOpacity = sharpC;
  }

  // Environmental energy rises during disintegration/vortex/drift and calms during sharp portraits.
  const vortexBell = smoothstep(0.35, 0.5, p) * (1 - smoothstep(0.52, 0.67, p));
  const driftBell = smoothstep(0.8, 0.86, p) * (1 - smoothstep(0.88, 0.94, p));
  const restingCalmness = Math.max(sharpA, sharpB, sharpC);
  const vortexEnergy = clamp01(Math.max(vortexBell, driftBell * 0.85));

  // Continuous photo context blend weights for environment palette and camera framing.
  const blendAB = smoothstep(0.42, 0.6, p);
  const blendBC = smoothstep(0.81, 0.91, p);
  const slotWeightA = 1 - blendAB;
  const slotWeightB = blendAB * (1 - blendBC);
  const slotWeightC = blendBC;

  return {
    progress: p,
    activeSharpSlot,
    sharpPhotoOpacity,
    vortexEnergy,
    restingCalmness,
    slotWeightA,
    slotWeightB,
    slotWeightC,
  };
}
