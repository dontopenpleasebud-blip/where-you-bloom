import { clamp01 } from './TimelineDirector.ts';
import { smoothstep } from './TimelineChoreography.ts';
import type { ParticleTransitionMode } from './ParticleEngine.ts';
import {
  DEFAULT_PLACEHOLDER_NOTES,
  GATE4R_CHAPTERS,
  type SceneInteractionMode,
} from './types.ts';

export type UniverseEnvironmentId =
  | 'midnight-awakening'
  | 'botanical-bloom'
  | 'floating-petals'
  | 'silk-reveal'
  | 'memory-gallery'
  | 'crystal-stillness'
  | 'celestial-transformation'
  | 'photographic-stillness'
  | 'lotus-blush';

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
  particleRestingLock: number;

  // Gate 4R particle-only active photo beat (0..6) & upward note state
  activePhotoBeat: number | null;
  activePaletteBeat: number;
  sharpPhotoOpacity: number; // 0 in primary particle-only Gate 4R experience
  particlePhotoHold: number; // 1 when a resting photo particle formation holds cleanly
  activeNoteText: string | null;
  activeNoteScrollT: number; // [0..1] bottom -> center -> top scroll travel
  interactionMode: SceneInteractionMode;
  finalMessageOpacity: number;

  // Living botanical evolution (Rose -> Petal Vortex -> Luminous Blush Lotus -> Celestial Star Flower)
  flowerOpacity: number;
  flowerScale: number;
  bloomProgress: number;
  separationProgress: number;
  flowerFormMorph: number; // 0 = Rose, 1 = Luminous Lotus, 2 = Celestial Orbital Flower
  macroWeight: number;

  // Gate 4R Final Orbiting Particle Memories
  orbitVisibility: number;
  orbitEmergence: number;

  // Preserved inspection-only Gate 4 subsystem weights (0 during primary Gate 4R journey)
  ribbonVisibility: number;
  ribbonReveal: number;
  crystalVisibility: number;
  crystalReveal: number;
  galleryVisibility: number;
  galleryProgress: number;
  mosaicVisibility: number;
  mosaicAssemblyProgress: number;
  mosaicHeroFade: number;

  // Atmosphere & Camera shared curves
  vortexEnergy: number;
  restingCalmness: number;
  lotusEnvWeight: number;
  envWeights: UniverseEnvWeights;
  activeEnvironment: UniverseEnvironmentId;
}

interface PhotoWindow {
  beat: number;
  start: number;
  end: number;
  noteStart: number;
  noteEnd: number;
}

const PHOTO_WINDOWS: readonly PhotoWindow[] = [
  { beat: 0, start: 0.056, end: 0.120, noteStart: 0.064, noteEnd: 0.114 },
  { beat: 1, start: 0.162, end: 0.226, noteStart: 0.170, noteEnd: 0.220 },
  { beat: 2, start: 0.256, end: 0.320, noteStart: 0.264, noteEnd: 0.314 },
  { beat: 3, start: 0.350, end: 0.414, noteStart: 0.358, noteEnd: 0.408 },
  { beat: 4, start: 0.456, end: 0.520, noteStart: 0.464, noteEnd: 0.514 },
  { beat: 5, start: 0.550, end: 0.614, noteStart: 0.558, noteEnd: 0.608 },
  { beat: 6, start: 0.644, end: 0.708, noteStart: 0.652, noteEnd: 0.702 },
];

export { PHOTO_WINDOWS };

/**
 * Reversible data-driven Gate 4R evaluator mapping normalized master scroll progress [0, 1]
 * synchronously across:
 * Typography -> Whirlpool -> Image01..07 (particle-only + scrolling notes + 3D hearts) ->
 * Rosebud -> Rose -> Macro -> Detached Petals -> Sacred Blush Lotus -> Celestial Flower ->
 * 7 Orbiting Particle Memories -> Final Birthday Note.
 */
export function evaluateUniverseChoreography(
  rawProgress: number,
  options?: { particleOnlyPhotos?: boolean },
): UniverseChoreographyState {
  const p = clamp01(rawProgress);
  const particleOnly = options?.particleOnlyPhotos ?? true;

  // Resolve current resting photo & upward-scrolling personal note strictly inside [start, end]
  let activePhotoBeat: number | null = null;
  let particlePhotoHold = 0;
  let activeNoteText: string | null = null;
  let activeNoteScrollT = 0;

  for (const w of PHOTO_WINDOWS) {
    if (p >= w.start && p <= w.end) {
      activePhotoBeat = w.beat;
      particlePhotoHold = 1.0;
      if (p >= w.noteStart && p <= w.noteEnd) {
        activeNoteScrollT = clamp01((p - w.noteStart) / (w.noteEnd - w.noteStart));
        activeNoteText =
          GATE4R_CHAPTERS.find((c) => c.photoBeat === w.beat)?.noteText ??
          DEFAULT_PLACEHOLDER_NOTES[w.beat];
      }
      break;
    }
  }

  // Optional dev-only solid plane comparison toggle (`particleOnly = false`)
  const sharpPhotoOpacity = particleOnly ? 0 : particlePhotoHold;

  // Nearest palette beat for Photo 01..07 environment continuity
  let activePaletteBeat = 0;
  if (p >= 0.625) activePaletteBeat = 6;
  else if (p >= 0.530) activePaletteBeat = 5;
  else if (p >= 0.435) activePaletteBeat = 4;
  else if (p >= 0.335) activePaletteBeat = 3;
  else if (p >= 0.240) activePaletteBeat = 2;
  else if (p >= 0.145) activePaletteBeat = 1;

  // Dynamic dual-buffer formations & localized resting lock across all 23 beats
  let srcFormationKey: string;
  let dstFormationKey: string;
  let particleLocalT: number;
  let particleMode: ParticleTransitionMode;
  let particleAmbientMix = 0;
  let particleCelestialMix = 0;
  let particleRestingLock = 0;
  let interactionMode: SceneInteractionMode;

  if (p < 0.032) {
    // 0: Opening Happy Birthday particle typography
    srcFormationKey = 'typography:happy-birthday';
    dstFormationKey = 'typography:happy-birthday';
    particleLocalT = 1.0;
    particleMode = 'opening-to-photo';
    particleRestingLock = 0.72;
    interactionMode = 'typography';
  } else if (p < 0.056) {
    // 1: Typography -> 3D whirlpool -> Image01
    srcFormationKey = 'typography:happy-birthday';
    dstFormationKey = 'photo:0';
    particleLocalT = smoothstep(0.032, 0.055, p);
    particleMode = 'typography-whirlpool';
    particleRestingLock = smoothstep(0.052, 0.056, p);
    interactionMode = 'transit';
  } else if (p <= 0.120) {
    // 2: Image01 resting plateau + Note 1
    srcFormationKey = 'typography:happy-birthday';
    dstFormationKey = 'photo:0';
    particleLocalT = 1.0;
    particleMode = 'typography-whirlpool';
    particleRestingLock = 1.0;
    interactionMode = 'photo-heart';
  } else if (p < 0.141) {
    // 3a: Image01 -> 3D volumetric Heart
    srcFormationKey = 'photo:0';
    dstFormationKey = 'heart-3d';
    particleLocalT = smoothstep(0.120, 0.139, p);
    particleMode = 'heart-morph';
    particleRestingLock = 0.28 * smoothstep(0.136, 0.141, p);
    interactionMode = 'transit';
  } else if (p < 0.162) {
    // 3b: 3D Heart -> Image02
    srcFormationKey = 'heart-3d';
    dstFormationKey = 'photo:1';
    particleLocalT = smoothstep(0.141, 0.160, p);
    particleMode = 'heart-morph';
    particleRestingLock = smoothstep(0.156, 0.162, p);
    interactionMode = 'transit';
  } else if (p <= 0.226) {
    // 4: Image02 resting plateau + Note 2
    srcFormationKey = 'heart-3d';
    dstFormationKey = 'photo:1';
    particleLocalT = 1.0;
    particleMode = 'heart-morph';
    particleRestingLock = 1.0;
    interactionMode = 'photo-heart';
  } else if (p < 0.256) {
    // 5: Flowing stardust -> Image03
    srcFormationKey = 'photo:1';
    dstFormationKey = 'photo:2';
    particleLocalT = smoothstep(0.226, 0.254, p);
    particleMode = 'photo-morph';
    particleRestingLock = smoothstep(0.250, 0.256, p);
    interactionMode = 'transit';
  } else if (p <= 0.320) {
    // 6: Image03 resting plateau + Note 3
    srcFormationKey = 'photo:1';
    dstFormationKey = 'photo:2';
    particleLocalT = 1.0;
    particleMode = 'photo-morph';
    particleRestingLock = 1.0;
    interactionMode = 'photo-heart';
  } else if (p < 0.350) {
    // 7: Celestial spiral -> Image04
    srcFormationKey = 'photo:2';
    dstFormationKey = 'photo:3';
    particleLocalT = smoothstep(0.320, 0.348, p);
    particleMode = 'celestial-to-photo';
    particleCelestialMix = smoothstep(0.322, 0.335, p) * (1 - smoothstep(0.338, 0.350, p));
    particleRestingLock = smoothstep(0.344, 0.350, p);
    interactionMode = 'transit';
  } else if (p <= 0.414) {
    // 8: Image04 resting plateau + Note 4
    srcFormationKey = 'photo:2';
    dstFormationKey = 'photo:3';
    particleLocalT = 1.0;
    particleMode = 'celestial-to-photo';
    particleRestingLock = 1.0;
    interactionMode = 'photo-heart';
  } else if (p < 0.435) {
    // 9a: Image04 -> Luminous 3D Heart
    srcFormationKey = 'photo:3';
    dstFormationKey = 'heart-luminous';
    particleLocalT = smoothstep(0.414, 0.433, p);
    particleMode = 'heart-morph';
    particleRestingLock = 0.3 * smoothstep(0.430, 0.435, p);
    interactionMode = 'transit';
  } else if (p < 0.456) {
    // 9b: Luminous Heart -> Image05
    srcFormationKey = 'heart-luminous';
    dstFormationKey = 'photo:4';
    particleLocalT = smoothstep(0.435, 0.454, p);
    particleMode = 'heart-morph';
    particleRestingLock = smoothstep(0.450, 0.456, p);
    interactionMode = 'transit';
  } else if (p <= 0.520) {
    // 10: Image05 resting plateau + Note 5
    srcFormationKey = 'heart-luminous';
    dstFormationKey = 'photo:4';
    particleLocalT = 1.0;
    particleMode = 'heart-morph';
    particleRestingLock = 1.0;
    interactionMode = 'photo-heart';
  } else if (p < 0.550) {
    // 11: Flowing botanical particles -> Image06
    srcFormationKey = 'photo:4';
    dstFormationKey = 'photo:5';
    particleLocalT = smoothstep(0.520, 0.548, p);
    particleMode = 'petals-to-photo';
    particleRestingLock = smoothstep(0.544, 0.550, p);
    interactionMode = 'transit';
  } else if (p <= 0.614) {
    // 12: Image06 resting plateau + Note 6
    srcFormationKey = 'photo:4';
    dstFormationKey = 'photo:5';
    particleLocalT = 1.0;
    particleMode = 'petals-to-photo';
    particleRestingLock = 1.0;
    interactionMode = 'photo-heart';
  } else if (p < 0.644) {
    // 13: Golden wave -> Image07
    srcFormationKey = 'photo:5';
    dstFormationKey = 'photo:6';
    particleLocalT = smoothstep(0.614, 0.642, p);
    particleMode = 'golden-wave';
    particleRestingLock = smoothstep(0.638, 0.644, p);
    interactionMode = 'transit';
  } else if (p <= 0.708) {
    // 14: Image07 resting plateau + Note 7 (strictly precedes Rose!)
    srcFormationKey = 'photo:5';
    dstFormationKey = 'photo:6';
    particleLocalT = 1.0;
    particleMode = 'golden-wave';
    particleRestingLock = 1.0;
    interactionMode = 'photo-heart';
  } else if (p < 0.742) {
    // 15: Image07 dissolves into botanical particles -> Closed Rosebud
    srcFormationKey = 'photo:6';
    dstFormationKey = 'rosebud';
    particleLocalT = smoothstep(0.708, 0.736, p);
    particleMode = 'photo-to-bud';
    interactionMode = 'botanical';
  } else if (p < 0.858) {
    // 16..18: Living Rose Bloom -> Macro -> Detached Petals Vortex (solid geometry owns center cleanly; sparse dust ambient)
    srcFormationKey = 'rosebud';
    dstFormationKey = 'detached-petals';
    particleLocalT = smoothstep(0.822, 0.854, p);
    particleMode = 'petals-to-photo';
    particleAmbientMix = 0.88 + 0.12 * smoothstep(0.820, 0.850, p);
    interactionMode = 'botanical';
  } else if (p < 0.946) {
    // 19..20: Sacred Blush Lotus -> Celestial Star Flower (GPU solid evolution!)
    srcFormationKey = 'detached-petals';
    dstFormationKey = 'detached-petals';
    particleLocalT = 0.0;
    particleMode = 'vortex-burst';
    particleCelestialMix = smoothstep(0.896, 0.934, p);
    particleAmbientMix = 0.9;
    interactionMode = 'botanical';
  } else if (p < 0.978) {
    // 21: Seven Photographic Particle Memories orbit the Celestial Flower
    srcFormationKey = 'detached-petals';
    dstFormationKey = 'photo:6';
    particleLocalT = 0.0;
    particleMode = 'vortex-burst';
    particleCelestialMix = 1.0;
    particleAmbientMix = 1.0;
    interactionMode = 'orbit';
  } else {
    // 22: Final Happy Birthday Message & Serene Living Universe
    srcFormationKey = 'detached-petals';
    dstFormationKey = 'photo:6';
    particleLocalT = 0.0;
    particleMode = 'vortex-burst';
    particleCelestialMix = 1.0;
    particleAmbientMix = 1.0;
    interactionMode = 'final-note';
  }

  // Living Botanical Timeline (begins strictly after Image07 + Note 7 at p = 0.708!)
  const flowerEnter = smoothstep(0.728, 0.744, p);
  const flowerOpacity = clamp01(flowerEnter);
  const flowerScale = 0.94 + 0.06 * smoothstep(0.728, 0.765, p);

  // Rosebud (0) -> Full Crimson Rose (1) across [0.742 .. 0.790]
  const bloomProgress = clamp01(smoothstep(0.742, 0.788, p));
  const macroWeight = smoothstep(0.790, 0.804, p) * (1 - smoothstep(0.812, 0.826, p));

  // Petals detach outward into 3D vortex [0.818..0.858], then draw smoothly back together as Lotus [0.858..0.886]!
  const detachRise = smoothstep(0.818, 0.848, p) * 0.88;
  const detachGatherForLotus = 1 - smoothstep(0.856, 0.884, p);
  const separationProgress = clamp01(detachRise * detachGatherForLotus);

  // Continuous GPU botanical form evolution:
  // 0.0 = Velvet Rose -> 1.0 = Luminous Sacred Blush Lotus [0.858..0.892] -> 2.0 = Celestial Star Flower [0.902..0.940]
  const lotusMorph = smoothstep(0.856, 0.890, p);
  const celestialMorph = smoothstep(0.902, 0.940, p);
  const flowerFormMorph = lotusMorph + celestialMorph;

  // Fade out particle surface completely once solid botanical geometry owns center (no stipple sheets over solid petals)
  const solidFlowerMask = smoothstep(0.734, 0.746, p);
  const hideForObjects = Math.max(
    sharpPhotoOpacity * 0.85,
    solidFlowerMask * (0.98 - separationProgress * 0.05),
  );
  const particleVisibility = clamp01(1 - hideForObjects);

  // Final Orbit & Final Message curves
  const orbitVisibility = smoothstep(0.944, 0.960, p);
  const orbitEmergence = smoothstep(0.946, 0.974, p);
  const finalMessageOpacity = smoothstep(0.976, 0.992, p);

  const flowEnergy =
    smoothstep(0.032, 0.044, p) * (1 - smoothstep(0.046, 0.056, p)) +
    smoothstep(0.120, 0.141, p) * (1 - smoothstep(0.145, 0.162, p)) +
    smoothstep(0.226, 0.241, p) * (1 - smoothstep(0.245, 0.256, p)) +
    smoothstep(0.320, 0.335, p) * (1 - smoothstep(0.340, 0.350, p)) +
    smoothstep(0.414, 0.435, p) * (1 - smoothstep(0.440, 0.456, p)) +
    smoothstep(0.520, 0.535, p) * (1 - smoothstep(0.540, 0.550, p)) +
    smoothstep(0.614, 0.629, p) * (1 - smoothstep(0.634, 0.644, p)) +
    smoothstep(0.708, 0.728, p) * (1 - smoothstep(0.734, 0.744, p)) +
    separationProgress * 0.9;

  const restingCalmness = clamp01(
    Math.max(
      particlePhotoHold,
      macroWeight * 0.55,
      finalMessageOpacity * 0.75,
      (p < 0.025 ? 0.65 : 0),
    ),
  );
  const vortexEnergy = clamp01(flowEnergy);

  // Continuous normalized environment blending
  const wMidnight = Math.max(0.01, 1 - smoothstep(0.020, 0.055, p));
  const wPhotoStill = particlePhotoHold * 1.15;
  const wBloom =
    smoothstep(0.726, 0.748, p) * (1 - smoothstep(0.818, 0.840, p));
  const wPetals =
    smoothstep(0.814, 0.835, p) * (1 - smoothstep(0.858, 0.880, p));
  const lotusEnvWeight =
    smoothstep(0.856, 0.878, p) * (1 - smoothstep(0.902, 0.928, p));
  const wSilk = lotusEnvWeight * 1.15;
  const wCelestial = smoothstep(0.900, 0.930, p) * 1.25;
  const wCrystal = 0;

  const rawTotal =
    wMidnight + wBloom + wPetals + wSilk + wCrystal + wCelestial + wPhotoStill || 1;

  const envWeights: UniverseEnvWeights = {
    midnight: wMidnight / rawTotal,
    bloom: wBloom / rawTotal,
    petals: wPetals / rawTotal,
    celestial: wCelestial / rawTotal,
    photoStillness: wPhotoStill / rawTotal,
    crystal: 0,
    silk: wSilk / rawTotal,
  };

  let activeEnvironment: UniverseEnvironmentId = 'midnight-awakening';
  if (wCelestial / rawTotal > 0.35) activeEnvironment = 'celestial-transformation';
  else if (lotusEnvWeight > 0.35) activeEnvironment = 'lotus-blush';
  else if (wPetals / rawTotal > 0.30) activeEnvironment = 'floating-petals';
  else if (wBloom / rawTotal > 0.30) activeEnvironment = 'botanical-bloom';
  else if (particlePhotoHold > 0.35) activeEnvironment = 'photographic-stillness';

  return {
    progress: p,
    srcFormationKey,
    dstFormationKey,
    particleLocalT,
    particleMode,
    particleVisibility,
    particleAmbientMix,
    particleCelestialMix,
    particleRestingLock,
    activePhotoBeat,
    activePaletteBeat,
    sharpPhotoOpacity,
    particlePhotoHold,
    activeNoteText,
    activeNoteScrollT,
    interactionMode,
    finalMessageOpacity,
    flowerOpacity,
    flowerScale,
    bloomProgress,
    separationProgress,
    flowerFormMorph,
    macroWeight,
    orbitVisibility,
    orbitEmergence,
    ribbonVisibility: 0,
    ribbonReveal: 0,
    crystalVisibility: 0,
    crystalReveal: 0,
    galleryVisibility: 0,
    galleryProgress: 0,
    mosaicVisibility: 0,
    mosaicAssemblyProgress: 0,
    mosaicHeroFade: 0,
    vortexEnergy,
    restingCalmness,
    lotusEnvWeight,
    envWeights,
    activeEnvironment,
  };
}
