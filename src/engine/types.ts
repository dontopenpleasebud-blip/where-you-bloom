export type QualityPresetId = 'conservative' | 'balanced' | 'refined';

export type QualityMode = QualityPresetId | 'auto';

export interface QualityPresetConfig {
  id: QualityPresetId;
  label: string;
  maxDprMobile: number;
  maxDprDesktop: number;
  particleCount: number;
  sculptureSegments: number;
}

export const QUALITY_PRESETS: Record<QualityPresetId, QualityPresetConfig> = {
  conservative: {
    id: 'conservative',
    label: 'Conservative',
    maxDprMobile: 1.25,
    maxDprDesktop: 1.5,
    particleCount: 1600,
    sculptureSegments: 48,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    maxDprMobile: 1.5,
    maxDprDesktop: 1.75,
    particleCount: 2800,
    sculptureSegments: 64,
  },
  refined: {
    id: 'refined',
    label: 'Refined',
    maxDprMobile: 1.5,
    maxDprDesktop: 2.0,
    particleCount: 4200,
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
  isTemporaryCalibration: boolean;
}

/**
 * Temporary Gate 1 calibration chapters used strictly to verify reversible
 * timeline progression, camera framing, and atmosphere interpolation.
 * Final birthday chapters belong to later gates.
 */
export const GATE1_CHAPTERS: readonly ChapterDefinition[] = [
  {
    id: 'arrival',
    index: 0,
    label: 'Calibration I',
    title: 'Midnight Stillness',
    subtitle:
      'Temporary Gate 1 horizon. Ambient particles drift continuously even while native scroll rests.',
    start: 0.0,
    end: 0.2,
    isTemporaryCalibration: true,
  },
  {
    id: 'depth',
    index: 1,
    label: 'Calibration II',
    title: 'Layered Parallax',
    subtitle:
      'Camera glides smoothly across three world-space dust layers with reversible scroll tracking.',
    start: 0.2,
    end: 0.42,
    isTemporaryCalibration: true,
  },
  {
    id: 'champagne',
    index: 2,
    label: 'Calibration III',
    title: 'Champagne Shift',
    subtitle:
      'Linear-space atmosphere warms from midnight plum toward blush and champagne without sudden cuts.',
    start: 0.42,
    end: 0.68,
    isTemporaryCalibration: true,
  },
  {
    id: 'resonance',
    index: 3,
    label: 'Calibration IV',
    title: 'Harmonic Core',
    subtitle:
      'Temporary sculptural rings test orbital framing and deliberate stationary tap resonance.',
    start: 0.68,
    end: 0.88,
    isTemporaryCalibration: true,
  },
  {
    id: 'return',
    index: 4,
    label: 'Calibration V',
    title: 'Quiet Return',
    subtitle:
      'Settled end state verifying reversible backward scroll and clean replay without duplicate loops.',
    start: 0.88,
    end: 1.0,
    isTemporaryCalibration: true,
  },
];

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
  disturbanceDecayRate: 2.4,
  scrollDisturbanceSuppressRate: 9.0,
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
