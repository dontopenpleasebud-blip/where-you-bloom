import { clamp01 } from '../TimelineDirector.ts';
import { smoothstep } from '../TimelineChoreography.ts';
import type { PhotoSlotId } from '../types.ts';

export type BotanicalEnvironmentId =
  | 'midnight-awakening'
  | 'botanical-bloom'
  | 'floating-petals'
  | 'celestial-transformation'
  | 'photographic-stillness';

export interface EnvironmentWeights {
  midnight: number;
  bloom: number;
  petals: number;
  celestial: number;
  photoStillness: number;
}

export interface BotanicalChoreographyState {
  progress: number;
  activeSharpSlot: PhotoSlotId | null;
  sharpPhotoOpacity: number;
  flowerOpacity: number;
  flowerScale: number;
  bloomProgress: number;
  separationProgress: number;
  celestialShift: number;
  macroWeight: number;
  vortexEnergy: number;
  restingCalmness: number;
  particleVisibility: number;
  slotWeightA: number;
  slotWeightB: number;
  envWeights: EnvironmentWeights;
  activeEnvironment: BotanicalEnvironmentId;
}

/**
 * Unified pure-function choreography evaluator for Gate 3B.
 * Synchronizes PhotoSurface, ParticleEngine, FlowerEngine, CameraDirector,
 * EnvironmentDirector, and narrative overlays on one deterministic progress curve.
 */
export function evaluateBotanicalChoreography(
  rawProgress: number,
): BotanicalChoreographyState {
  const p = clamp01(rawProgress);

  // 1. Sharp photographic resting plateaus (A: 0.11..0.22, B: 0.955..1.00)
  const sharpA = smoothstep(0.095, 0.125, p) * (1 - smoothstep(0.21, 0.24, p));
  const sharpB = smoothstep(0.945, 0.97, p);

  let activeSharpSlot: PhotoSlotId | null = null;
  let sharpPhotoOpacity = 0;
  if (sharpA >= sharpB && sharpA > 0.001) {
    activeSharpSlot = 'A';
    sharpPhotoOpacity = sharpA;
  } else if (sharpB > 0.001) {
    activeSharpSlot = 'B';
    sharpPhotoOpacity = sharpB;
  }

  // 2. Living Rose lifecycle
  // Emerge seamlessly once botanical particles settle onto bud surface (0.415..0.448),
  // detach across 0.73..0.85, and hand back smoothly to celestial particles by 0.855.
  const flowerEnter = smoothstep(0.415, 0.448, p);
  const flowerExit = 1 - smoothstep(0.815, 0.855, p);
  const flowerOpacity = clamp01(flowerEnter * flowerExit);

  // Slight scale breathing during entrance so the solid bud merges naturally with settling particles
  const flowerScale = 0.95 + 0.05 * smoothstep(0.41, 0.47, p);

  // Continuous unfolding: closed bud (0) across 0.43..0.49 -> opening (0..0.98) across 0.49..0.67
  const bloomMain = smoothstep(0.49, 0.65, p) * 0.96;
  const bloomLate = smoothstep(0.65, 0.74, p) * 0.04;
  const bloomProgress = clamp01(bloomMain + bloomLate);

  // Petal detachment into 3D floating wind stream (0.73 -> 0.86)
  const separationProgress = smoothstep(0.73, 0.86, p);

  // Macro camera emphasis window (0.67..0.745)
  const macroWeight = smoothstep(0.665, 0.695, p) * (1 - smoothstep(0.735, 0.765, p));

  // Celestial palette transition across detached petals & nebula field (0.79 -> 0.87)
  const celestialShift = smoothstep(0.79, 0.87, p);

  // 3. Synchronized particle visibility:
  // Attenuate dense surface dust promptly once solid rosebud reveals (0.415..0.448), keeping subtle pollen alive.
  const solidRoseMask = smoothstep(0.415, 0.448, p) * (1 - smoothstep(0.765, 0.815, p));
  const sharpMask = Math.max(sharpA, sharpB);
  const particleVisibility = clamp01(1 - Math.max(sharpMask * 0.82, solidRoseMask * 0.76));

  // 4. Motion energy & calm states
  const flowReleaseEnergy = smoothstep(0.22, 0.36, p) * (1 - smoothstep(0.39, 0.45, p));
  const petalVortexEnergy = smoothstep(0.735, 0.81, p) * (1 - smoothstep(0.89, 0.94, p));
  const vortexEnergy = clamp01(Math.max(flowReleaseEnergy * 0.85, petalVortexEnergy));
  const restingCalmness = clamp01(Math.max(sharpA, sharpB, macroWeight * 0.55));

  // 5. Continuous normalized 5-world environment weights
  const rawMidnight = 1 - smoothstep(0.05, 0.12, p);
  const rawPhotoStillA = sharpA;
  const rawPhotoStillB = smoothstep(0.915, 0.965, p);
  const rawPhotoStillness = clamp01(Math.max(rawPhotoStillA, rawPhotoStillB));

  const rawBloom =
    smoothstep(0.32, 0.48, p) * (1 - smoothstep(0.72, 0.79, p));
  const rawPetals =
    smoothstep(0.72, 0.77, p) * (1 - smoothstep(0.815, 0.865, p));
  const rawCelestial =
    smoothstep(0.80, 0.855, p) * (1 - smoothstep(0.905, 0.955, p));

  // Ensure smooth bridge between Photo A release -> Botanical Bloom using midnight/twilight filler
  const sumRaw = rawMidnight + rawBloom + rawPetals + rawCelestial + rawPhotoStillness;
  let midnight = rawMidnight;
  const bloom = rawBloom;
  const petals = rawPetals;
  const celestial = rawCelestial;
  const photoStillness = rawPhotoStillness;

  if (sumRaw < 1) {
    midnight += 1 - sumRaw;
  }

  const total = midnight + bloom + petals + celestial + photoStillness || 1;
  const envWeights: EnvironmentWeights = {
    midnight: midnight / total,
    bloom: bloom / total,
    petals: petals / total,
    celestial: celestial / total,
    photoStillness: photoStillness / total,
  };

  let activeEnvironment: BotanicalEnvironmentId = 'midnight-awakening';
  let maxEnv = envWeights.midnight;
  if (envWeights.bloom > maxEnv) {
    maxEnv = envWeights.bloom;
    activeEnvironment = 'botanical-bloom';
  }
  if (envWeights.petals > maxEnv) {
    maxEnv = envWeights.petals;
    activeEnvironment = 'floating-petals';
  }
  if (envWeights.celestial > maxEnv) {
    maxEnv = envWeights.celestial;
    activeEnvironment = 'celestial-transformation';
  }
  if (envWeights.photoStillness > maxEnv) {
    activeEnvironment = 'photographic-stillness';
  }

  const slotBlendAB = smoothstep(0.45, 0.88, p);

  return {
    progress: p,
    activeSharpSlot,
    sharpPhotoOpacity,
    flowerOpacity,
    flowerScale,
    bloomProgress,
    separationProgress,
    celestialShift,
    macroWeight,
    vortexEnergy,
    restingCalmness,
    particleVisibility,
    slotWeightA: 1 - slotBlendAB,
    slotWeightB: slotBlendAB,
    envWeights,
    activeEnvironment,
  };
}
