export type QualityPresetId = 'conservative' | 'balanced' | 'refined';

export type QualityMode = QualityPresetId | 'auto';

export type ParticleRenderMode =
  | 'adaptive-splat'
  | 'gaussian-splat'
  | 'instanced-quad'
  | 'legacy-soft';

export type GraphicsLabSceneId =
  | 'typography'
  | 'photo'
  | 'heart-tap'
  | 'rose'
  | 'petals'
  | 'atmosphere'
  | 'celestial'
  | 'combined';

export type AtmospherePresetId =
  | 'auto'
  | 'botanical-crimson'
  | 'celestial-midnight'
  | 'photographic-stillness';

export interface SubsystemBudgets {
  maxDprMobile: number;
  maxDprDesktop: number;
  maxCanvasPixels: number;
  photoParticleCount: number;
  petalCount: number;
  petalSegW: number;
  petalSegL: number;
  ambientParticleCount: number;
  sculptureSegments: number;
  opticalEffectsEnabled: boolean;
  orbitPerMemoryCap: number;
}

export interface QualityPresetConfig {
  id: QualityPresetId;
  label: string;
  maxDprMobile: number;
  maxDprDesktop: number;
  maxCanvasPixels: number;
  particleCount: number;
  ambientParticleCount: number;
  sculptureSegments: number;
  petalCount: number;
  petalSegW: number;
  petalSegL: number;
  opticalEffectsEnabled: boolean;
  orbitPerMemoryCap: number;
  mosaicCols: number;
  mosaicRows: number;
}

export const QUALITY_PRESETS: Record<QualityPresetId, QualityPresetConfig> = {
  conservative: {
    id: 'conservative',
    label: 'Conservative',
    maxDprMobile: 1.5,
    maxDprDesktop: 1.5,
    maxCanvasPixels: 1_200_000,
    particleCount: 26000,
    ambientParticleCount: 280,
    sculptureSegments: 48,
    petalCount: 32,
    petalSegW: 18,
    petalSegL: 22,
    opticalEffectsEnabled: true,
    orbitPerMemoryCap: 1800,
    mosaicCols: 18,
    mosaicRows: 12,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    maxDprMobile: 1.75,
    maxDprDesktop: 1.75,
    maxCanvasPixels: 1_650_000,
    particleCount: 38000,
    ambientParticleCount: 680,
    sculptureSegments: 64,
    petalCount: 38,
    petalSegW: 22,
    petalSegL: 26,
    opticalEffectsEnabled: true,
    orbitPerMemoryCap: 3200,
    mosaicCols: 26,
    mosaicRows: 18,
  },
  refined: {
    id: 'refined',
    label: 'Refined',
    maxDprMobile: 2.0,
    maxDprDesktop: 2.0,
    maxCanvasPixels: 2_400_000,
    particleCount: 64000,
    ambientParticleCount: 1250,
    sculptureSegments: 80,
    petalCount: 42,
    petalSegW: 24,
    petalSegL: 28,
    opticalEffectsEnabled: true,
    orbitPerMemoryCap: 4600,
    mosaicCols: 34,
    mosaicRows: 24,
  },
};

export interface QualityOverrideParams {
  resolutionScale: number | null;
  particleCount: number | null;
  particleSizeScale: number;
  particleRenderMode: ParticleRenderMode;
  opticalEffectsEnabled: boolean;
  improvedBotanicalEnabled: boolean;
  atmosphereOverride: AtmospherePresetId;
}

export const DEFAULT_QUALITY_OVERRIDES: QualityOverrideParams = {
  resolutionScale: null,
  particleCount: null,
  particleSizeScale: 1.0,
  particleRenderMode: 'adaptive-splat',
  opticalEffectsEnabled: true,
  improvedBotanicalEnabled: true,
  atmosphereOverride: 'auto',
};

export type SceneInteractionMode =
  | 'typography'
  | 'photo-heart'
  | 'transit'
  | 'botanical'
  | 'orbit'
  | 'final-note';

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
  // Data-driven Gate 4R metadata
  formationKind?:
    | 'typography'
    | 'whirlpool'
    | 'photo'
    | 'heart'
    | 'stardust'
    | 'celestial-spiral'
    | 'botanical-stream'
    | 'golden-wave'
    | 'rose'
    | 'petal-vortex'
    | 'lotus'
    | 'celestial-flower'
    | 'photo-orbit'
    | 'final-note';
  photoBeat?: number;
  interactionMode?: SceneInteractionMode;
  noteText?: string;
}

export const DEFAULT_PLACEHOLDER_NOTES: readonly string[] = [
  'A quiet beginning — sunlight caught cleanly on the edge of the day.',
  'In every ordinary afternoon, there is a warmth that stays with us.',
  'Still moonlight keeps the silences we never have to explain.',
  'Beneath wide sapphire skies, small laughter echoes the farthest.',
  'Some memories carry their own deep color, steady through every season.',
  'Like petals opening toward morning, joy grows naturally where you stand.',
  'Holding every warm ray together before the garden wakes.',
];

export const DEFAULT_FINAL_BIRTHDAY_MESSAGE =
  'Happy Birthday.\nMay your life always be filled with beautiful moments, gentle happiness, and countless reasons to smile.\nKeep blooming, always.';

/**
 * Gate 4R Master Cinematic Birthday Journey (data-driven 23 connected beats):
 * Happy Birthday particle typography -> whirlpool -> Image01..Image07 particle-only photos
 * (with upward-scrolling notes & 3D hearts/waves) -> Rosebud -> Bloom -> Macro ->
 * Detached Petals -> Luminous Blush Lotus -> Celestial Star Flower -> 7 Orbiting Particle Memories ->
 * Final Happy Birthday Note & Replay.
 */
export const GATE4R_CHAPTERS: readonly ChapterDefinition[] = [
  {
    id: 'typography-opening',
    index: 0,
    label: 'Prologue',
    title: 'Happy Birthday',
    subtitle: 'Scroll gently through particles of light, memory, and bloom.',
    start: 0.0,
    end: 0.032,
    restingProgress: 0.008,
    isTemporaryCalibration: false,
    formationKind: 'typography',
    interactionMode: 'typography',
  },
  {
    id: 'typography-whirlpool',
    index: 1,
    label: 'I · Whirl',
    title: 'Stardust in Motion',
    subtitle: 'Every letter dissolves into a golden spiral current.',
    start: 0.032,
    end: 0.056,
    restingProgress: 0.044,
    isTemporaryCalibration: false,
    formationKind: 'whirlpool',
    interactionMode: 'transit',
  },
  {
    id: 'photo-01-rest',
    index: 2,
    label: 'II · First Light',
    title: 'Emerald Morning',
    subtitle: 'Rendered purely in light particles. Tap gently to wake a small heart.',
    start: 0.056,
    end: 0.12,
    restingProgress: 0.088,
    isTemporaryCalibration: false,
    formationKind: 'photo',
    photoBeat: 0,
    interactionMode: 'photo-heart',
    noteText: DEFAULT_PLACEHOLDER_NOTES[0],
  },
  {
    id: 'heart-3d-first',
    index: 3,
    label: 'III · Heartbeat',
    title: 'Held in Warmth',
    subtitle: 'Memories gather softly into a three-dimensional heart.',
    start: 0.12,
    end: 0.162,
    restingProgress: 0.141,
    isTemporaryCalibration: false,
    formationKind: 'heart',
    interactionMode: 'transit',
  },
  {
    id: 'photo-02-rest',
    index: 4,
    label: 'IV · Woodland',
    title: 'Muted Ruby & Green',
    subtitle: 'Wait for the story note to rise before drifting onward.',
    start: 0.162,
    end: 0.226,
    restingProgress: 0.194,
    isTemporaryCalibration: false,
    formationKind: 'photo',
    photoBeat: 1,
    interactionMode: 'photo-heart',
    noteText: DEFAULT_PLACEHOLDER_NOTES[1],
  },
  {
    id: 'stardust-flow',
    index: 5,
    label: 'V · Drift',
    title: 'Flowing Stardust',
    subtitle: 'Color scatters softly along spatial winds.',
    start: 0.226,
    end: 0.256,
    restingProgress: 0.241,
    isTemporaryCalibration: false,
    formationKind: 'stardust',
    interactionMode: 'transit',
  },
  {
    id: 'photo-03-rest',
    index: 6,
    label: 'VI · Silver Stillness',
    title: 'Delicate Moonlight',
    subtitle: 'Silver charcoal tones held cleanly without obscuring faces.',
    start: 0.256,
    end: 0.32,
    restingProgress: 0.288,
    isTemporaryCalibration: false,
    formationKind: 'photo',
    photoBeat: 2,
    interactionMode: 'photo-heart',
    noteText: DEFAULT_PLACEHOLDER_NOTES[2],
  },
  {
    id: 'celestial-spiral',
    index: 7,
    label: 'VII · Spiral',
    title: 'Celestial Current',
    subtitle: 'Silver grains coil through twilight depth toward wide skies.',
    start: 0.32,
    end: 0.35,
    restingProgress: 0.335,
    isTemporaryCalibration: false,
    formationKind: 'celestial-spiral',
    interactionMode: 'transit',
  },
  {
    id: 'photo-04-rest',
    index: 8,
    label: 'VIII · Horizon',
    title: 'Sapphire & Warm Amber',
    subtitle: 'A quiet pause to let the fourth memory settle.',
    start: 0.35,
    end: 0.414,
    restingProgress: 0.382,
    isTemporaryCalibration: false,
    formationKind: 'photo',
    photoBeat: 3,
    interactionMode: 'photo-heart',
    noteText: DEFAULT_PLACEHOLDER_NOTES[3],
  },
  {
    id: 'heart-luminous',
    index: 9,
    label: 'IX · Radiance',
    title: 'Luminous Heart',
    subtitle: 'Warm gold edges breathe through sculpted space.',
    start: 0.414,
    end: 0.456,
    restingProgress: 0.435,
    isTemporaryCalibration: false,
    formationKind: 'heart',
    interactionMode: 'transit',
  },
  {
    id: 'photo-05-rest',
    index: 10,
    label: 'X · Velvet',
    title: 'Burgundy & Emerald',
    subtitle: 'Tap calmly on any portrait to open a gentle heart reveal.',
    start: 0.456,
    end: 0.52,
    restingProgress: 0.488,
    isTemporaryCalibration: false,
    formationKind: 'photo',
    photoBeat: 4,
    interactionMode: 'photo-heart',
    noteText: DEFAULT_PLACEHOLDER_NOTES[4],
  },
  {
    id: 'botanical-flow',
    index: 11,
    label: 'XI · Meadow Wind',
    title: 'Flowing Botanical Light',
    subtitle: 'Warm green particles swirl toward the sunlit garden.',
    start: 0.52,
    end: 0.55,
    restingProgress: 0.535,
    isTemporaryCalibration: false,
    formationKind: 'botanical-stream',
    interactionMode: 'transit',
  },
  {
    id: 'photo-06-rest',
    index: 12,
    label: 'XII · Blossom Air',
    title: 'Green & Pink Blossoms',
    subtitle: 'Every point of colored light breathes quietly in focus.',
    start: 0.55,
    end: 0.614,
    restingProgress: 0.582,
    isTemporaryCalibration: false,
    formationKind: 'photo',
    photoBeat: 5,
    interactionMode: 'photo-heart',
    noteText: DEFAULT_PLACEHOLDER_NOTES[5],
  },
  {
    id: 'golden-wave',
    index: 13,
    label: 'XIII · Horizon Wave',
    title: 'Golden Particle Wave',
    subtitle: 'Warm amber ripples carry us to the final photograph.',
    start: 0.614,
    end: 0.644,
    restingProgress: 0.629,
    isTemporaryCalibration: false,
    formationKind: 'golden-wave',
    interactionMode: 'transit',
  },
  {
    id: 'photo-07-rest',
    index: 14,
    label: 'XIV · Warm Sunlight',
    title: 'Amber Glow',
    subtitle: 'Once this closing note passes, every spark wakes the living rose.',
    start: 0.644,
    end: 0.708,
    restingProgress: 0.676,
    isTemporaryCalibration: false,
    formationKind: 'photo',
    photoBeat: 6,
    interactionMode: 'photo-heart',
    noteText: DEFAULT_PLACEHOLDER_NOTES[6],
  },
  {
    id: 'rosebud-arrival',
    index: 15,
    label: 'XV · Seed',
    title: 'Into a Living Rosebud',
    subtitle: 'Particles fold along golden-angle whorls onto real petals.',
    start: 0.708,
    end: 0.742,
    restingProgress: 0.728,
    isTemporaryCalibration: false,
    formationKind: 'rose',
    interactionMode: 'botanical',
  },
  {
    id: 'rose-bloom',
    index: 16,
    label: 'XVI · Crimson Bloom',
    title: 'Where the Rose Opens',
    subtitle: 'Touch the flower gently to feel velvet petals shiver.',
    start: 0.742,
    end: 0.79,
    restingProgress: 0.768,
    isTemporaryCalibration: false,
    formationKind: 'rose',
    interactionMode: 'botanical',
  },
  {
    id: 'rose-macro',
    index: 17,
    label: 'XVII · Macro Core',
    title: 'Petals in Warm Backlight',
    subtitle: 'Subsurface rose warmth across curved living geometry.',
    start: 0.79,
    end: 0.818,
    restingProgress: 0.804,
    isTemporaryCalibration: false,
    formationKind: 'rose',
    interactionMode: 'botanical',
  },
  {
    id: 'petal-vortex',
    index: 18,
    label: 'XVIII · Vortex',
    title: 'Detached Petals Adrift',
    subtitle: 'Individual petals rise on violet winds through three-dimensional space.',
    start: 0.818,
    end: 0.858,
    restingProgress: 0.838,
    isTemporaryCalibration: false,
    formationKind: 'petal-vortex',
    interactionMode: 'botanical',
  },
  {
    id: 'secondary-botanical',
    index: 19,
    label: 'XIX · Second Bloom',
    title: 'Luminous Blush Lotus',
    subtitle: 'Drifting petals gather anew into cupped pearlescent light.',
    start: 0.858,
    end: 0.902,
    restingProgress: 0.88,
    isTemporaryCalibration: false,
    formationKind: 'lotus',
    interactionMode: 'botanical',
  },
  {
    id: 'celestial-flower',
    index: 20,
    label: 'XX · Celestial World',
    title: 'Sapphire Star Flower',
    subtitle: 'Night falls in silver and deep blue as the core awakens.',
    start: 0.902,
    end: 0.946,
    restingProgress: 0.924,
    isTemporaryCalibration: false,
    formationKind: 'celestial-flower',
    interactionMode: 'botanical',
  },
  {
    id: 'photographic-orbit',
    index: 21,
    label: 'XXI · Constellation',
    title: 'Seven Orbiting Memories',
    subtitle: 'Every photograph circles the celestial blossom in particles.',
    start: 0.946,
    end: 0.978,
    restingProgress: 0.962,
    isTemporaryCalibration: false,
    formationKind: 'photo-orbit',
    interactionMode: 'orbit',
  },
  {
    id: 'final-birthday-note',
    index: 22,
    label: 'XXII · Always',
    title: 'Keep Blooming, Always',
    subtitle: 'A living universe glowing softly in stillness.',
    start: 0.978,
    end: 1.0,
    restingProgress: 0.992,
    isTemporaryCalibration: false,
    formationKind: 'final-note',
    interactionMode: 'final-note',
  },
];

/** Preserved compatibility aliases for earlier modules and tests. */
export const GATE4_CHAPTERS: readonly ChapterDefinition[] = GATE4R_CHAPTERS;
export const GATE3_CHAPTERS: readonly ChapterDefinition[] = GATE4R_CHAPTERS;
export const GATE2_CHAPTERS: readonly ChapterDefinition[] = GATE4R_CHAPTERS;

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
  source: 'gallery' | 'mosaic' | 'orbit';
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
  // Gate 4 tuning controls & Gate 4R configurable copy
  gallerySpacing: number;
  mosaicTileBudget: number;
  mosaicTintStrength: number;
  crystalIorRim: number;
  crystalSeparation: number;
  ribbonWaveAmp: number;
  ribbonWidth: number;
  recipientName: string;
  finalBirthdayMessage: string;
  particleOnlyPhotos: boolean;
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
  recipientName: '',
  finalBirthdayMessage: DEFAULT_FINAL_BIRTHDAY_MESSAGE,
  particleOnlyPhotos: true,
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
  subsystemBudgets: SubsystemBudgets;
  qualityReasons: readonly string[];
}

export type WebGLStatus = 'initializing' | 'ready' | 'context-lost' | 'unavailable';

export interface WebGLHardwareDiagnostics {
  userAgent: string;
  platform: string;
  buildCommit: string;
  visualViewportWidth: number;
  visualViewportHeight: number;
  canvasBufferWidth: number;
  canvasBufferHeight: number;
  maxTextureSize: number;
  pointSizeMin: number;
  pointSizeMax: number;
  shaderPrecisionLabel: string;
  contextLossCount: number;
  renderErrors: readonly string[];
}

export interface EngineDiagnosticsSnapshot {
  webglStatus: WebGLStatus;
  webglVersionLabel: string;
  rendererName: string;
  viewportWidth: number;
  viewportHeight: number;
  hardware: WebGLHardwareDiagnostics;
  qualityOverrides: QualityOverrideParams;
  labEnabled: boolean;
  labScene: GraphicsLabSceneId;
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
  orbitParticleCount: number;
  activeNoteText: string | null;
  activeNoteScrollT: number;
  activePhotoWorldWidth: number;
  interactionRoutingMode: SceneInteractionMode;
  finalMessageOpacity: number;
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
