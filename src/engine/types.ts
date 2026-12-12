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
  mosaicCols: number;
  mosaicRows: number;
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
    mosaicCols: 18,
    mosaicRows: 12,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    maxDprMobile: 1.5,
    maxDprDesktop: 1.75,
    particleCount: 34000,
    ambientParticleCount: 1300,
    sculptureSegments: 64,
    mosaicCols: 26,
    mosaicRows: 18,
  },
  refined: {
    id: 'refined',
    label: 'Refined',
    maxDprMobile: 1.5,
    maxDprDesktop: 2.0,
    particleCount: 64000,
    ambientParticleCount: 1800,
    sculptureSegments: 80,
    mosaicCols: 34,
    mosaicRows: 24,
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
export const GATE4_CHAPTERS: readonly ChapterDefinition[] = [
  {
    id: 'ambient-opening',
    index: 0,
    label: 'Prologue',
    title: 'Before the First Bloom',
    subtitle: 'Scroll gently through memory, light, and a living rose.',
    start: 0.0,
    end: 0.035,
    restingProgress: 0.0,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-01-rest',
    index: 1,
    label: 'I · Memory',
    title: 'First Remembered Light',
    subtitle: 'Pause here, or touch gently to wake the golden dust.',
    start: 0.035,
    end: 0.115,
    restingProgress: 0.085,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-01-to-rose',
    index: 2,
    label: 'II · Seed',
    title: 'Curved Into Blossom',
    subtitle: 'Every spark folds inward along concentric whorls.',
    start: 0.115,
    end: 0.195,
    restingProgress: 0.175,
    isTemporaryCalibration: false,
  },
  {
    id: 'opening-rose',
    index: 3,
    label: 'III · Unfolding',
    title: 'Petals Part for Light',
    subtitle: 'Warmth opens each velvet layer from the core outward.',
    start: 0.195,
    end: 0.285,
    restingProgress: 0.245,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-02-petals-rest',
    index: 4,
    label: 'IV · Petals',
    title: 'Carried by the Breeze',
    subtitle: 'Detached petals sweep forward into another cherished frame.',
    start: 0.285,
    end: 0.365,
    restingProgress: 0.335,
    isTemporaryCalibration: false,
  },
  {
    id: 'ribbon-photo-03',
    index: 5,
    label: 'V · Silk Reveal',
    title: 'Woven in Living Silk',
    subtitle: 'Flowing ribbons part to unveil a third bright memory.',
    start: 0.365,
    end: 0.46,
    restingProgress: 0.432,
    isTemporaryCalibration: false,
  },
  {
    id: 'spatial-memory-gallery',
    index: 6,
    label: 'VI · Constellation',
    title: 'Gallery of Quiet Moments',
    subtitle: 'Tap any suspended memory to bring it near.',
    start: 0.46,
    end: 0.565,
    restingProgress: 0.525,
    isTemporaryCalibration: false,
  },
  {
    id: 'crystal-photo-04',
    index: 7,
    label: 'VII · Crystal',
    title: 'Held Inside Translucent Light',
    subtitle: 'Faceted glass opens softly to preserve an unaltered face.',
    start: 0.565,
    end: 0.66,
    restingProgress: 0.635,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-05-petals',
    index: 8,
    label: 'VIII · Drift',
    title: 'Warm Blush Currents',
    subtitle: 'Rose light gathers along soft tides of memory.',
    start: 0.66,
    end: 0.745,
    restingProgress: 0.72,
    isTemporaryCalibration: false,
  },
  {
    id: 'photo-06-celestial',
    index: 9,
    label: 'IX · Celestial',
    title: 'Sapphire Starlight',
    subtitle: 'Blue twilight distills out of distant constellations.',
    start: 0.745,
    end: 0.825,
    restingProgress: 0.805,
    isTemporaryCalibration: false,
  },
  {
    id: 'mosaic-flight',
    index: 10,
    label: 'X · Gathering',
    title: 'A Thousand Little Frames',
    subtitle: 'Every photograph rises into a shared living stream.',
    start: 0.825,
    end: 0.875,
    restingProgress: 0.85,
    isTemporaryCalibration: false,
  },
  {
    id: 'mosaic-assembly',
    index: 11,
    label: 'XI · Mosaic',
    title: 'Made From Every Moment',
    subtitle: 'Tap any miniature tile to inspect its story, or scroll to step back.',
    start: 0.875,
    end: 0.945,
    restingProgress: 0.922,
    isTemporaryCalibration: false,
  },
  {
    id: 'hero-photo-07-rest',
    index: 12,
    label: 'XII · Hero',
    title: 'Where You Bloom',
    subtitle: 'Scroll freely back or explore any memory along the way.',
    start: 0.945,
    end: 1.0,
    restingProgress: 0.98,
    isTemporaryCalibration: false,
  },
];

/** Preserved compatibility aliases for earlier tests and modules. */
export const GATE3_CHAPTERS: readonly ChapterDefinition[] = GATE4_CHAPTERS;
export const GATE2_CHAPTERS: readonly ChapterDefinition[] = GATE4_CHAPTERS;

export type InspectionMode =
  | 'none'
  | 'flower'
  | 'gallery'
  | 'mosaic'
  | 'crystal'
  | 'ribbon';

export interface FocusedPhotoState {
  active: boolean;
  photoIndex: number;
  source: 'gallery' | 'mosaic';
  tileRow?: number;
  tileCol?: number;
  label: string;
  caption: string;
}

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
  caption?: string;
  envOverride?: PaletteOverrideMode | null;
  isHero?: boolean;
  isMosaicTarget?: boolean;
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
  // Gate 4 tuning controls
  gallerySpacing: number;
  mosaicTileBudget: number;
  mosaicTintStrength: number;
  crystalIorRim: number;
  crystalSeparation: number;
  ribbonWaveAmp: number;
  ribbonWidth: number;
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
  gallerySpacing: 1.0,
  mosaicTileBudget: 1.0,
  mosaicTintStrength: 0.26,
  crystalIorRim: 1.0,
  crystalSeparation: 1.0,
  ribbonWaveAmp: 1.0,
  ribbonWidth: 1.0,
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
  maxFrameTimeMs?: number;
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
  activePhotoIndex: number;
  sharpPhotoOpacity: number;
  isAutoPlaying: boolean;
  tuning: Gate2TuningParams;
  flowerInspection: FlowerInspectionState;
  inspectionMode: InspectionMode;
  inspectionProgress: number;
  focusedPhoto: FocusedPhotoState | null;
  flowerStats: { petalCount: number; vertexCount: number };
  mosaicStats: { tileCount: number; cols: number; rows: number };
  estimatedGpuMemoryMb: number;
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
