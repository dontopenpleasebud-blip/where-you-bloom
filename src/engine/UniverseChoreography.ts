import { clamp01 } from './TimelineDirector.ts';
import { smoothstep } from './TimelineChoreography.ts';
import type { ParticleTransitionMode } from './ParticleEngine.ts';

export type UniverseEnvironmentId =
  | 'midnight-awakening'
  | 'botanical-bloom'
  | 'floating-petals'
  | 'silk-reveal'
  | 'memory-gallery'
  | 'crystal-stillness'
  | 'celestial-transformation'
  | 'photographic-stillness';

export interface UniverseEnvWeights {
  midnight: number;
  bloom: number;
  petals: number;
  celestial: number;
  photoStillness: number;
  crystal: number;
  silk: number;
}

export interface UniverseChoreographyState {
  progress: number;

  // Dynamic particle buffer pair keys + local transition interpolation
  srcFormationKey: string;
  dstFormationKey: string;
  particleLocalT: number;
  particleMode: ParticleTransitionMode;
  particleVisibility: number;
  particleAmbientMix: number;
  particleCelestialMix: number;

  // Active untinted sharp photo beat (0..6) & fade opacity
  activePhotoBeat: number | null;
  activePaletteBeat: number;
  sharpPhotoOpacity: number;

  // Living rose (preserved Gate 3 core)
  flowerOpacity: number;
  flowerScale: number;
  bloomProgress: number;
  separationProgress: number;
  macroWeight: number;

  // Gate 4C Living Ribbon & Crystal Memory reveals
  ribbonVisibility: number;
  ribbonReveal: number;
  crystalVisibility: number;
  crystalReveal: number;

  // Gate 4A Spatial 3D Memory Gallery
  galleryVisibility: number;
  galleryProgress: number;

  // Gate 4B Instanced Living Mosaic
  mosaicVisibility: number;
  mosaicAssemblyProgress: number;
  mosaicHeroFade: number;

  // Atmosphere & Camera shared curves
  vortexEnergy: number;
  restingCalmness: number;
  envWeights: UniverseEnvWeights;
  activeEnvironment: UniverseEnvironmentId;
}

/**
 * Unified master Gate 4 timeline choreography mapping normalized progress [0, 1]
 * across 7 photographs + living rose + silk ribbons + spatial gallery + crystal +
 * photographic mosaic + hero resolution reversibly and synchronously.
 */
export function evaluateUniverseChoreography(
  rawProgress: number,
): UniverseChoreographyState {
  const p = clamp01(rawProgress);

  // 1. Sharp resting plateaus for each featured beat (0..6)
  const sharp0 = smoothstep(0.052, 0.072, p) * (1 - smoothstep(0.112, 0.132, p));
  const sharp1 = smoothstep(0.305, 0.326, p) * (1 - smoothstep(0.36, 0.38, p));
  const sharp2 = smoothstep(0.405, 0.428, p) * (1 - smoothstep(0.456, 0.476, p));
  const sharp3 = smoothstep(0.608, 0.630, p) * (1 - smoothstep(0.655, 0.675, p));
  const sharp4 = smoothstep(0.695, 0.715, p) * (1 - smoothstep(0.74, 0.76, p));
  const sharp5 = smoothstep(0.775, 0.795, p) * (1 - smoothstep(0.822, 0.842, p));
  const sharp6 = smoothstep(0.950, 0.972, p); // Final Hero Photo 07

  const sharpList = [sharp0, sharp1, sharp2, sharp3, sharp4, sharp5, sharp6];
  let activePhotoBeat: number | null = null;
  let sharpPhotoOpacity = 0;
  for (let i = 0; i < sharpList.length; i++) {
    if (sharpList[i] > sharpPhotoOpacity) {
      sharpPhotoOpacity = sharpList[i];
      if (sharpList[i] > 0.002) {
        activePhotoBeat = i;
      }
    }
  }

  // Palette lookup beat tracks the nearest active memory cleanly
  let activePaletteBeat = 0;
  if (p >= 0.90) activePaletteBeat = 6;
  else if (p >= 0.745) activePaletteBeat = 5;
  else if (p >= 0.66) activePaletteBeat = 4;
  else if (p >= 0.56) activePaletteBeat = 3;
  else if (p >= 0.37) activePaletteBeat = 2;
  else if (p >= 0.27) activePaletteBeat = 1;

  // 2. Living Rose section (0.16..0.322)
  const flowerEnter = smoothstep(0.165, 0.190, p);
  const flowerExit = 1 - smoothstep(0.292, 0.320, p);
  const flowerOpacity = clamp01(flowerEnter * flowerExit);
  const flowerScale = 0.95 + 0.05 * smoothstep(0.16, 0.20, p);

  const bloomProgress = clamp01(
    smoothstep(0.195, 0.255, p) * 0.96 + smoothstep(0.255, 0.282, p) * 0.04,
  );
  const separationProgress = smoothstep(0.268, 0.318, p);
  const macroWeight =
    smoothstep(0.242, 0.256, p) * (1 - smoothstep(0.268, 0.282, p));

  // 3. Silk Ribbon Reveal (0.365..0.460 unveiling Photo 03)
  const ribbonVisibility =
    smoothstep(0.360, 0.382, p) * (1 - smoothstep(0.438, 0.462, p));
  const ribbonReveal = smoothstep(0.368, 0.442, p);

  // 4. Spatial 3D Memory Gallery (0.460..0.575)
  const galleryVisibility =
    smoothstep(0.455, 0.482, p) * (1 - smoothstep(0.555, 0.578, p));
  const galleryProgress = clamp01((p - 0.460) / (0.565 - 0.460));

  // 5. Crystal Memory Reveal (0.565..0.665 framing Photo 04)
  const crystalVisibility =
    smoothstep(0.560, 0.585, p) * (1 - smoothstep(0.648, 0.672, p));
  const crystalReveal = smoothstep(0.575, 0.642, p);

  // 6. Living Photographic Mosaic (0.822..0.968 -> Hero Photo 07 pullback)
  const mosaicVisibility =
    smoothstep(0.822, 0.848, p) * (1 - smoothstep(0.948, 0.972, p));
  const mosaicAssemblyProgress = smoothstep(0.832, 0.922, p);
  const mosaicHeroFade = smoothstep(0.930, 0.955, p);

  // 7. Dynamic Dual-Buffer Particle Formation Selector
  let srcFormationKey: string;
  let dstFormationKey: string;
  let particleLocalT: number;
  let particleMode: ParticleTransitionMode;
  let particleAmbientMix = 0;
  let particleCelestialMix = 0;

  if (p < 0.115) {
    // Prologue -> Photo 01
    srcFormationKey = 'photo:0';
    dstFormationKey = 'photo:0';
    particleLocalT = smoothstep(0.015, 0.068, p);
    particleMode = 'opening-to-photo';
    particleAmbientMix = 1 - smoothstep(0.0, 0.055, p);
  } else if (p < 0.195) {
    // Photo 01 -> Closed Rosebud
    srcFormationKey = 'photo:0';
    dstFormationKey = 'rosebud';
    particleLocalT = smoothstep(0.115, 0.175, p);
    particleMode = 'photo-to-bud';
  } else if (p < 0.282) {
    // Keep particles suppressed inside solid rose bloom (no rosebud/detached-petal double overlay)
    srcFormationKey = 'rosebud';
    dstFormationKey = 'detached-petals';
    particleLocalT = smoothstep(0.268, 0.286, p);
    particleMode = 'petals-to-photo';
    particleAmbientMix = 1 - smoothstep(0.268, 0.284, p);
  } else if (p < 0.365) {
    // Detached Rose Petals swirl gracefully outward & arrive onto Photo 02
    srcFormationKey = 'detached-petals';
    dstFormationKey = 'photo:1';
    particleLocalT = smoothstep(0.286, 0.334, p);
    particleMode = 'petals-to-photo';
  } else if (p < 0.460) {
    // Photo 02 -> Silk Ribbon -> Photo 03
    srcFormationKey = 'photo:1';
    dstFormationKey = 'photo:2';
    particleLocalT = smoothstep(0.362, 0.418, p);
    particleMode = 'photo-morph';
  } else if (p < 0.665) {
    // Photo 03 -> Gallery -> Photo 04
    srcFormationKey = 'photo:2';
    dstFormationKey = 'photo:3';
    particleLocalT = smoothstep(0.552, 0.620, p);
    particleMode = 'photo-morph';
  } else if (p < 0.745) {
    // Photo 04 -> Blush Drift -> Photo 05
    srcFormationKey = 'photo:3';
    dstFormationKey = 'photo:4';
    particleLocalT = smoothstep(0.658, 0.708, p);
    particleMode = 'petals-to-photo';
  } else if (p < 0.835) {
    // Photo 05 -> Celestial Vortex -> Photo 06
    srcFormationKey = 'photo:4';
    dstFormationKey = 'photo:5';
    particleLocalT = smoothstep(0.742, 0.790, p);
    particleMode = 'celestial-to-photo';
    particleCelestialMix = smoothstep(0.740, 0.780, p) * (1 - smoothstep(0.785, 0.820, p));
  } else {
    // Photo 06 -> Mosaic Flight -> Hero Photo 07 background stardust
    srcFormationKey = 'photo:5';
    dstFormationKey = 'photo:6';
    particleLocalT = smoothstep(0.830, 0.962, p);
    particleMode = 'vortex-burst';
    particleCelestialMix = smoothstep(0.825, 0.865, p) * (1 - smoothstep(0.940, 0.975, p));
  }

  // Attenuate dense surface particles strongly while solid rose owns stage so rosebud/detached clouds never double-expose over petals
  const solidRoseMask = smoothstep(0.178, 0.194, p) * (1 - smoothstep(0.286, 0.308, p));
  const hideForObjects = Math.max(
    sharpPhotoOpacity * 0.85,
    solidRoseMask * 0.97,
    galleryVisibility * 0.76,
    mosaicVisibility * 0.78,
    ribbonVisibility * (1 - sharpPhotoOpacity) * 0.68,
    crystalVisibility * (1 - sharpPhotoOpacity) * 0.74,
  );
  const particleVisibility = clamp01(1 - hideForObjects);

  const flowEnergy =
    smoothstep(0.115, 0.165, p) * (1 - smoothstep(0.175, 0.195, p)) +
    smoothstep(0.275, 0.305, p) * (1 - smoothstep(0.315, 0.335, p)) +
    smoothstep(0.745, 0.775, p) * (1 - smoothstep(0.785, 0.805, p)) +
    smoothstep(0.825, 0.865, p) * (1 - smoothstep(0.925, 0.955, p));

  const restingCalmness = clamp01(
    Math.max(sharpPhotoOpacity, macroWeight * 0.55, galleryVisibility * 0.35),
  );
  const vortexEnergy = clamp01(flowEnergy);

  // Continuous normalized environment blending
  const wMidnight = Math.max(0.01, 1 - smoothstep(0.02, 0.075, p));
  const wBloom = smoothstep(0.15, 0.21, p) * (1 - smoothstep(0.27, 0.31, p));
  const wPetals =
    smoothstep(0.275, 0.31, p) * (1 - smoothstep(0.34, 0.37, p)) +
    smoothstep(0.66, 0.695, p) * (1 - smoothstep(0.72, 0.75, p));
  const wSilk = ribbonVisibility;
  const wCrystal = crystalVisibility;
  const wCelestial =
    smoothstep(0.745, 0.78, p) * (1 - smoothstep(0.81, 0.84, p)) +
    mosaicVisibility * 0.45;
  const wPhotoStill = Math.max(sharpPhotoOpacity, galleryVisibility * 0.65);

  const rawTotal =
    wMidnight + wBloom + wPetals + wSilk + wCrystal + wCelestial + wPhotoStill || 1;
  const envWeights: UniverseEnvWeights = {
    midnight: wMidnight / rawTotal,
    bloom: wBloom / rawTotal,
    petals: wPetals / rawTotal,
    celestial: wCelestial / rawTotal,
    photoStillness: wPhotoStill / rawTotal,
    crystal: wCrystal / rawTotal,
    silk: wSilk / rawTotal,
  };

  let activeEnvironment: UniverseEnvironmentId = 'midnight-awakening';
  if (wCrystal > 0.35) activeEnvironment = 'crystal-stillness';
  else if (wSilk > 0.35) activeEnvironment = 'silk-reveal';
  else if (galleryVisibility > 0.4) activeEnvironment = 'memory-gallery';
  else if (wBloom > 0.3) activeEnvironment = 'botanical-bloom';
  else if (wCelestial > 0.3) activeEnvironment = 'celestial-transformation';
  else if (wPetals > 0.3) activeEnvironment = 'floating-petals';
  else if (wPhotoStill > 0.35) activeEnvironment = 'photographic-stillness';

  return {
    progress: p,
    srcFormationKey,
    dstFormationKey,
    particleLocalT,
    particleMode,
    particleVisibility,
    particleAmbientMix,
    particleCelestialMix,
    activePhotoBeat,
    activePaletteBeat,
    sharpPhotoOpacity,
    flowerOpacity,
    flowerScale,
    bloomProgress,
    separationProgress,
    macroWeight,
    ribbonVisibility,
    ribbonReveal,
    crystalVisibility,
    crystalReveal,
    galleryVisibility,
    galleryProgress,
    mosaicVisibility,
    mosaicAssemblyProgress,
    mosaicHeroFade,
    vortexEnergy,
    restingCalmness,
    envWeights,
    activeEnvironment,
  };
}
