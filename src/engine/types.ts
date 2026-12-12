export type QualityPresetId = 'conservative' | 'balanced' | 'refined';

export type QualityMode = QualityPresetId | 'auto';

export interface QualityPresetConfig {
  id: QualityPresetId;
  label: string;
  maxDprMobile: number;
  maxDprDesktop: number;
  particleCount: number;
  ambientParticleCount: number;
  sculptureSegments: number;
}

export const QUALITY_PRESETS: Record<QualityPresetId, QualityPresetConfig> = {
  conservative: {
    id: 'conservative',
    label: 'Conservative',
    maxDprMobile: 1.25,
    maxDprDesktop: 1.5,
    particleCount: 16000,
    ambientParticleCount: 900,
    sculptureSegments: 48,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    maxDprMobile: 1.5,
    maxDprDesktop: 1.75,
    particleCount: 34000,
    ambientParticleCount: 1300,
    sculptureSegments: 64,
  },
  refined: {
    id: 'refined',
    label: 'Refined',
    maxDprMobile: 1.5,
    maxDprDesktop: 2.0,
    particleCount: 64000,
    ambientParticleCount: 1800,
    sculptureSegments: 80,
  },
};

export interface ChapterDefinition {
  id: string;
  index: number;
  label: string;
  title: string;
  subtitle: string;
  start: number;
  end: number;
  restingProgress?: number;
  isTemporaryCalibration: boolean;
}

/**
 * Gate 2 Living Portraits timeline chapters covering ambient opening,
 * three reversible photographic reconstructions with generous resting states,
 * disintegration, 3D vortex, and continuous drift.
 */
export const GATE2_CHAPTERS: readonly ChapterDefinition[] = [
  {
    id: 'ambient-opening',
    index: 0,
    label: 'Opening',
    title: 'Midnight Drift',
    subtitle: 'Living particles suspended in warm plum stillness.',
    start: 0.0,
    end: 0.08,
    restingProgress: 0.0,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-a-reconstruct',
    index: 1,
    label: 'I · Gathering',
    title: 'First Light',
    subtitle: 'Particles trace curved arcs toward the first memory.',
    start: 0.08,
    end: 0.21,
    restingProgress: 0.15,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-a-rest',
    index: 2,
    label: 'I · Stillness',
    title: 'Portrait One',
    subtitle: 'Tap gently anywhere on the portrait to ripple that region back into dust.',
    start: 0.21,
    end: 0.34,
    restingProgress: 0.275,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-a-disintegrate',
    index: 3,
    label: 'I · Release',
    title: 'Into the Current',
    subtitle: 'Edges lift away in coherent waves as the image loosens.',
    start: 0.34,
    end: 0.44,
    restingProgress: 0.39,
    isTemporaryCalibration: false,
  },
  {
    id: 'vortex',
    index: 4,
    label: 'II · Vortex',
    title: 'Three-Dimensional Swirl',
    subtitle: 'A living helix carrying color across spatial depth.',
    start: 0.44,
    end: 0.58,
    restingProgress: 0.51,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-b-reconstruct',
    index: 5,
    label: 'II · Gathering',
    title: 'Second Horizon',
    subtitle: 'Strands coalesce out of the vortex into a new aspect and tone.',
    start: 0.58,
    end: 0.7,
    restingProgress: 0.64,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-b-rest',
    index: 6,
    label: 'II · Stillness',
    title: 'Portrait Two',
    subtitle: 'The surrounding atmosphere settles to frame the photograph cleanly.',
    start: 0.7,
    end: 0.81,
    restingProgress: 0.755,
    isTemporaryCalibration: false,
  },
  {
    id: 'blossom-drift',
    index: 7,
    label: 'III · Drift',
    title: 'Luminous Stream',
    subtitle: 'Particles rise along gentle currents toward the third arrival.',
    start: 0.81,
    end: 0.9,
    restingProgress: 0.855,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-c-rest',
    index: 8,
    label: 'III · Stillness',
    title: 'Portrait Three',
    subtitle: 'Scroll freely backward at any moment or replay from the beginning.',
    start: 0.9,
    end: 1.0,
    restingProgress: 0.97,
    isTemporaryCalibration: false,
  },
];

export type PhotoSlotId = 'A' | 'B' | 'C';

export interface PhotoPalette {
  dominantHex: string;
  accentHex: string;
  warmth: number;
  meanLuminance: number;
  meanSaturation: number;
}

export type PaletteOverrideMode =
  | 'photo-adaptive'
  | 'midnight-plum'
  | 'warm-champagne'
  | 'custom';

export interface PhotoMetadata {
  id: string;
  label: string;
  sourceType: 'synthetic' | 'local-file';
  width: number;
  height: number;
  aspect: number;
  palette: PhotoPalette;
}

export interface SampledPhotoData {
  id: string;
  label: string;
  sourceType: 'synthetic' | 'local-file';
  width: number;
  height: number;
  aspect: number;
  planeWidth: number;
  planeHeight: number;
  particleCount: number;
  positions: Float32Array;
  colors: Float32Array;
  uvs: Float32Array;
  features: Float32Array;
  palette: PhotoPalette;
}

export interface Gate2TuningParams {
  particleSize: number;
  turbulenceStrength: number;
  vortexStrength: number;
  disturbanceRadius: number;
  disturbanceStrength: number;
  recoveryDurationSec: number;
  atmosphericDensity: number;
  paletteMode: PaletteOverrideMode;
  customDominantHex: string;
  customAccentHex: string;
  showCalibrationCore: boolean;
}

export const DEFAULT_GATE2_TUNING: Gate2TuningParams = {
  particleSize: 1.0,
  turbulenceStrength: 1.0,
  vortexStrength: 1.0,
  disturbanceRadius: 0.78,
  disturbanceStrength: 1.0,
  recoveryDurationSec: 1.45,
  atmosphericDensity: 1.0,
  paletteMode: 'photo-adaptive',
  customDominantHex: '#25102b',
  customAccentHex: '#e0bd90',
  showCalibrationCore: false,
};

export interface TimelineState {
  rawProgress: number;
  visualProgress: number;
  velocity: number;
  isSettled: boolean;
  scrollDirection: -1 | 0 | 1;
  activeChapterId: string;
  activeChapterIndex: number;
  chapterProgress: number;
  reducedMotion: boolean;
}

export interface GestureConfig {
  maxMovementPx: number;
  maxDurationMs: number;
  scrollQuietPeriodMs: number;
  disturbanceDecayRate: number;
  scrollDisturbanceSuppressRate: number;
}

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  maxMovementPx: 10,
  maxDurationMs: 250,
  scrollQuietPeriodMs: 150,
  disturbanceDecayRate: 2.2,
  scrollDisturbanceSuppressRate: 8.5,
};

export type GestureRejectionReason =
  | 'non_primary_pointer'
  | 'ui_control'
  | 'momentum_scroll'
  | 'multi_touch'
  | 'moved_too_far'
  | 'scroll_active'
  | 'long_press'
  | 'pointer_cancel'
  | 'pointer_left'
  | 'outside_region';

export type TapSource = 'pointer' | 'keyboard';

export interface TapEvent {
  sequence: number;
  source: TapSource;
  timestampMs: number;
  ndcX: number;
  ndcY: number;
  clientX: number;
  clientY: number;
  durationMs: number;
  movementPx: number;
}

export interface GestureDecision {
  kind: 'confirmed' | 'rejected';
  timestampMs: number;
  reason?: GestureRejectionReason;
  tap?: TapEvent;
}

export interface InteractionStateSnapshot {
  confirmedTapCount: number;
  rejectedGestureCount: number;
  lastDecision: GestureDecision | null;
  disturbanceStrength: number;
  disturbanceOriginX: number;
  disturbanceOriginY: number;
  isScrollQuiet: boolean;
  activePointerCount: number;
}

export interface QualitySnapshot {
  mode: QualityMode;
  activePreset: QualityPresetId;
  dpr: number;
  rawDpr: number;
  particleCount: number;
  ambientParticleCount: number;
  medianFrameTimeMs: number;
  p95FrameTimeMs: number;
  approxFps: number;
  sampleCount: number;
}

export type WebGLStatus = 'initializing' | 'ready' | 'context-lost' | 'unavailable';

export interface EngineDiagnosticsSnapshot {
  webglStatus: WebGLStatus;
  webglVersionLabel: string;
  rendererName: string;
  viewportWidth: number;
  viewportHeight: number;
  timeline: TimelineState;
  quality: QualitySnapshot;
  interaction: InteractionStateSnapshot;
  activeSlotIndices: [number, number, number];
  photoCount: number;
  activeSharpSlot: PhotoSlotId | null;
  sharpPhotoOpacity: number;
  isAutoPlaying: boolean;
  tuning: Gate2TuningParams;
  drawCalls: number;
  triangles: number;
  points: number;
  geometries: number;
  textures: number;
  activeLoopCount: number;
}

export interface CameraPose {
  positionX: number;
  positionY: number;
  positionZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fov: number;
}
