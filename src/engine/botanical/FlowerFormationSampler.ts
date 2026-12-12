import * as THREE from 'three';
import {
  evaluatePetalWorldPoint,
  type PetalSurfaceParams,
  type RoseUniformParams,
} from './PetalGeometry.ts';

export interface SampledFlowerTargets {
  positions: Float32Array;
  colors: Float32Array;
  detachedPositions: Float32Array;
  petalIndices: Uint16Array;
  particleCount: number;
  petalCount: number;
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexToLinearRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [srgbChannelToLinear(r), srgbChannelToLinear(g), srgbChannelToLinear(b)];
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function mixNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Generates deterministic 3D surface particle targets sampled directly onto
 * the parametric procedural rose petals for BOTH:
 * 1. Closed-bud arrival (`bloomProgress: 0, separationProgress: 0`)
 * 2. Detached-petal departure (`bloomProgress: 0.96, separationProgress: 0.62`)
 * so ParticleEngine transitions into and out of FlowerEngine with shape fidelity.
 */
export function sampleFlowerTargets(
  petalConfigs: readonly PetalSurfaceParams[],
  particleCount: number,
  worldOffsetY = 0,
): SampledFlowerTargets {
  const safeCount = Math.max(1, particleCount);
  const petalCount = Math.max(1, petalConfigs.length);

  const positions = new Float32Array(safeCount * 3);
  const colors = new Float32Array(safeCount * 3);
  const detachedPositions = new Float32Array(safeCount * 3);
  const petalIndices = new Uint16Array(safeCount);

  const baseLin = hexToLinearRgb('#420d1d');
  const midLin = hexToLinearRgb('#b32046');
  const tipLin = hexToLinearRgb('#f09bb0');

  const budSnapshot: RoseUniformParams = {
    bloomProgress: 0,
    separationProgress: 0,
    petalWidth: 1,
    curvature: 1,
    cupping: 1,
    edgeCurl: 1,
    windStrength: 0,
    elapsedSeconds: 0,
    motionScale: 0,
    tapStrength: 0,
    tapLocalPos: { x: 0, y: 0, z: 0 },
  };

  const detachedSnapshot: RoseUniformParams = {
    bloomProgress: 0.96,
    separationProgress: 0.62,
    petalWidth: 1,
    curvature: 1,
    cupping: 1,
    edgeCurl: 1,
    windStrength: 0,
    elapsedSeconds: 0,
    motionScale: 0,
    tapStrength: 0,
    tapLocalPos: { x: 0, y: 0, z: 0 },
  };

  const tmpVec = new THREE.Vector3();
  const PHI = 0.6180339887498949;
  const SQRT2_FRAC = 0.41421356237309515;

  for (let i = 0; i < safeCount; i++) {
    // Spread particle counts cleanly across petals while weighting slightly toward outer visible rims
    const petalIdx = Math.min(petalCount - 1, Math.floor((i * petalCount) / safeCount));
    petalIndices[i] = petalIdx;
    const petal = petalConfigs[petalIdx];

    // Quasi-random deterministic low-discrepancy coordinates over petal surface (u in [-1, 1], v in [0, 1])
    const localIdx = i - Math.floor((petalIdx * safeCount) / petalCount);
    const hU = (localIdx * PHI + petalIdx * 0.2713) % 1;
    const hV = (localIdx * SQRT2_FRAC + petalIdx * 0.5179) % 1;

    // Slight rim & upper-petal emphasis so petal silhouettes read sharply even in particle cloud state
    const rimBiasU = (hU - 0.5) * 2;
    const u = Math.sign(rimBiasU) * Math.pow(Math.abs(rimBiasU), 0.88) * 0.97;
    const v = 0.06 + Math.pow(hV, 0.72) * 0.93;

    evaluatePetalWorldPoint(u, v, petal, budSnapshot, tmpVec);
    const i3 = i * 3;
    positions[i3] = tmpVec.x;
    positions[i3 + 1] = tmpVec.y + worldOffsetY;
    positions[i3 + 2] = tmpVec.z;

    evaluatePetalWorldPoint(u, v, petal, detachedSnapshot, tmpVec);
    detachedPositions[i3] = tmpVec.x;
    detachedPositions[i3 + 1] = tmpVec.y + worldOffsetY;
    detachedPositions[i3 + 2] = tmpVec.z;

    // Sample matching petal gradient in linear sRGB space
    const tMid = smoothstep(0.16, 0.7, v);
    const tTip = smoothstep(0.74, 0.99, v);
    const whorlDepth = mixNum(0.62, 1.04, petal.layerNorm * 0.72 + v * 0.28);

    const r = mixNum(mixNum(baseLin[0], midLin[0], tMid), tipLin[0], tTip) * whorlDepth;
    const g = mixNum(mixNum(baseLin[1], midLin[1], tMid), tipLin[1], tTip) * whorlDepth;
    const b = mixNum(mixNum(baseLin[2], midLin[2], tMid), tipLin[2], tTip) * whorlDepth;

    colors[i3] = r;
    colors[i3 + 1] = g;
    colors[i3 + 2] = b;
  }

  return {
    positions,
    colors,
    detachedPositions,
    petalIndices,
    particleCount: safeCount,
    petalCount,
  };
}
