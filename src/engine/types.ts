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
 * Gate 3 Living Botanical Universe timeline chapters spanning:
 * Photo A -> disintegration -> 3D botanical flow -> closed rosebud ->
 * opening rose -> full bloom -> macro petal -> detached petals & vortex ->
 * celestial particles -> Photo B reconstruction -> sharp Photo B.
 */
export const GATE3_CHAPTERS: readonly ChapterDefinition[] = [
  {
    id: 'ambient-opening',
    index: 0,
    label: 'Prologue',
    title: 'Before the First Bloom',
    subtitle: 'Scroll gently through memory, light, and a living rose.',
    start: 0.0,
    end: 0.05,
    restingProgress: 0.0,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-a-reconstruct',
    index: 1,
    label: 'I · Gathering',
    title: 'Threads of Gold',
    subtitle: 'Embers align to hold a cherished moment.',
    start: 0.05,
    end: 0.11,
    restingProgress: 0.08,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-a-rest',
    index: 2,
    label: 'I · Stillness',
    title: 'First Remembered Light',
    subtitle: 'Pause here, or touch the light gently to wake a ripple.',
    start: 0.11,
    end: 0.22,
    restingProgress: 0.165,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-a-disintegrate',
    index: 3,
    label: 'II · Release',
    title: 'Carried on Warm Wind',
    subtitle: 'Soft edges drift away into living currents.',
    start: 0.22,
    end: 0.32,
    restingProgress: 0.27,
    isTemporaryCalibration: false,
  },
  {
    id: 'botanical-formation',
    index: 4,
    label: 'III · Seed',
    title: 'Invisible Curves Gather',
    subtitle: 'Light folds slowly along concentric botanical whorls.',
    start: 0.32,
    end: 0.43,
    restingProgress: 0.38,
    isTemporaryCalibration: false,
  },
  {
    id: 'closed-rosebud',
    index: 5,
    label: 'III · Bud',
    title: 'Crimson Kept Quiet',
    subtitle: 'Held close within emerald sepals before waking.',
    start: 0.43,
    end: 0.5,
    restingProgress: 0.465,
    isTemporaryCalibration: false,
  },
  {
    id: 'opening-rose',
    index: 6,
    label: 'IV · Unfolding',
    title: 'Petals Part for Light',
    subtitle: 'Each spiral layer breathes and turns outward.',
    start: 0.5,
    end: 0.6,
    restingProgress: 0.55,
    isTemporaryCalibration: false,
  },
  {
    id: 'full-bloom',
    index: 7,
    label: 'IV · Full Bloom',
    title: 'Where You Bloom',
    subtitle: 'Alive in velvet crimson, blush silk, and warm amber.',
    start: 0.6,
    end: 0.67,
    restingProgress: 0.635,
    isTemporaryCalibration: false,
  },
  {
    id: 'macro-petal',
    index: 8,
    label: 'IV · Heart',
    title: 'Nearer to the Core',
    subtitle: 'Veined translucence illuminated from within.',
    start: 0.67,
    end: 0.74,
    restingProgress: 0.705,
    isTemporaryCalibration: false,
  },
  {
    id: 'petal-vortex',
    index: 9,
    label: 'V · Flight',
    title: 'Petals Into Sky',
    subtitle: 'Released one by one into a weightless spiral.',
    start: 0.74,
    end: 0.83,
    restingProgress: 0.79,
    isTemporaryCalibration: false,
  },
  {
    id: 'celestial-shift',
    index: 10,
    label: 'VI · Celestial',
    title: 'Sapphire Constellations',
    subtitle: 'Petals dissolve into cool silver and distant stars.',
    start: 0.83,
    end: 0.9,
    restingProgress: 0.865,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-b-reconstruct',
    index: 11,
    label: 'VII · Return',
    title: 'Starlight Converging',
    subtitle: 'Every spark returns toward another beloved frame.',
    start: 0.9,
    end: 0.955,
    restingProgress: 0.928,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-b-rest',
    index: 12,
    label: 'VII · Stillness',
    title: 'Held in the Night Sky',
    subtitle: 'Scroll freely back or replay whenever you wish.',
    start: 0.955,
    end: 1.0,
    restingProgress: 0.98,
    isTemporaryCalibration: false,
  },
];

/** Preserved alias so existing Gate 1/2 unit tests continue cleanly. */
export const GATE2_CHAPTERS: readonly ChapterDefinition[] = GATE3_CHAPTERS;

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

export interface BotanicalInspectionConfig {
  petalCount: number;
  bloomProgress: number;
  separationProgress: number;
  petalWidth: number;
  curvature: number;
  cupping: number;
  edgeCurl: number;
  windStrength: number;
  baseColorHex: string;
  midColorHex: string;
  tipColorHex: string;
  keyIntensity: number;
  warmth: number;
}

export interface FlowerInspectionState {
  enabled: boolean;
  config: BotanicalInspectionConfig;
  cameraDistance: number;
  cameraAzimuthDeg: number;
  cameraElevationDeg: number;
  cameraTargetY: number;
}

export const DEFAULT_FLOWER_INSPECTION_STATE: FlowerInspectionState = {
  enabled: false,
  config: {
    petalCount: 38,
    bloomProgress: 0.68,
    separationProgress: 0,
    petalWidth: 1.0,
    curvature: 1.0,
    cupping: 1.0,
    edgeCurl: 1.0,
    windStrength: 1.0,
    baseColorHex: '#420d1d',
    midColorHex: '#b32046',
    tipColorHex: '#f09bb0',
    keyIntensity: 1.1,
    warmth: 0.6,
  },
  cameraDistance: 3.45,
  cameraAzimuthDeg: 26,
  cameraElevationDeg: 24,
  cameraTargetY: 0.14,
};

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
  flowerInspection: FlowerInspectionState;
  flowerStats: { petalCount: number; vertexCount: number };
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
