import { extractPhotoPalette } from './PaletteExtractor.ts';
import type { PhotoPalette, SampledPhotoData } from './types.ts';

export interface SamplePhotoInput {
  id: string;
  label: string;
  sourceType: 'synthetic' | 'local-file';
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  particleCount: number;
  seed?: number;
  palette?: PhotoPalette;
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Exact IEC 61966-2-1 sRGB [0..1] to linear-sRGB [0..1] conversion.
 */
export function srgbToLinear(channel01: number): number {
  if (channel01 <= 0.04045) {
    return channel01 / 12.92;
  }
  return Math.pow((channel01 + 0.055) / 1.055, 2.4);
}

/**
 * Computes consistent world-space plane dimensions matching the exact image aspect ratio
 * without stretching portrait or landscape photographs.
 */
export function computePortraitPlaneSize(
  width: number,
  height: number,
): { planeWidth: number; planeHeight: number; aspect: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const aspect = safeW / safeH;

  if (aspect >= 1) {
    const planeWidth = Math.min(3.35, 2.55 * aspect);
    const planeHeight = planeWidth / aspect;
    return { planeWidth, planeHeight, aspect };
  }

  const planeHeight = 2.75;
  const planeWidth = planeHeight * aspect;
  return { planeWidth, planeHeight, aspect };
}

function sampleBilinearSrgb(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  u: number,
  vTopDown: number,
): [number, number, number] {
  const fx = Math.max(0, Math.min(width - 1, u * (width - 1)));
  const fy = Math.max(0, Math.min(height - 1, vTopDown * (height - 1)));

  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const idx00 = (y0 * width + x0) * 4;
  const idx10 = (y0 * width + x1) * 4;
  const idx01 = (y1 * width + x0) * 4;
  const idx11 = (y1 * width + x1) * 4;

  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  const r =
    (pixels[idx00] * w00 +
      pixels[idx10] * w10 +
      pixels[idx01] * w01 +
      pixels[idx11] * w11) /
    255;
  const g =
    (pixels[idx00 + 1] * w00 +
      pixels[idx10 + 1] * w10 +
      pixels[idx01 + 1] * w01 +
      pixels[idx11 + 1] * w11) /
    255;
  const b =
    (pixels[idx00 + 2] * w00 +
      pixels[idx10 + 2] * w10 +
      pixels[idx01 + 2] * w01 +
      pixels[idx11 + 2] * w11) /
    255;

  return [r, g, b];
}

function sampleLuminance(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  px: number,
  py: number,
): number {
  const x = Math.max(0, Math.min(width - 1, px));
  const y = Math.max(0, Math.min(height - 1, py));
  const off = (y * width + x) * 4;
  return (0.2126 * pixels[off] + 0.7152 * pixels[off + 1] + 0.0722 * pixels[off + 2]) / 255;
}

/**
 * Generates a deterministic, aspect-preserving, upright GPU particle target dataset
 * using stratified aspect-matched grid cells with local gradient-guided sub-pixel refinement.
 */
export function samplePhotoToParticles(input: SamplePhotoInput): SampledPhotoData {
  const count = Math.max(1, Math.floor(input.particleCount));
  const width = Math.max(1, Math.floor(input.width));
  const height = Math.max(1, Math.floor(input.height));
  const { planeWidth, planeHeight, aspect } = computePortraitPlaneSize(width, height);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const features = new Float32Array(count * 2);

  // Aspect-matched stratified grid so portrait/landscape shapes retain uniform spatial fidelity.
  const cols = Math.max(1, Math.round(Math.sqrt(count * aspect)));
  const rows = Math.max(1, Math.ceil(count / cols));
  const rand = createSeededRandom(input.seed ?? 20270128);

  // Deterministic Fisher-Yates permutation so any O(1) GPU drawRange prefix [0..k)
  // across conservative/balanced/refined presets remains spatially uniform (never top-band clipped).
  const perm = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    perm[i] = i;
  }
  const permRand = createSeededRandom((input.seed ?? 20270128) ^ 0x9e3779b9);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(permRand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }

  const invCols = 1 / cols;
  const invRows = 1 / rows;

  for (let i = 0; i < count; i++) {
    const outIdx = perm[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const itemsInRow =
      row === rows - 1 ? Math.max(1, count - (rows - 1) * cols) : cols;
    const rowInvCols = 1 / itemsInRow;

    // Low-discrepancy stratified jitter reduces Moiré bands while keeping tight portrait solidity
    const r2u = ((i * 0.7548776662) % 1) - 0.5;
    const r2v = ((i * 0.5698402909) % 1) - 0.5;
    const jitterU = (r2u * 0.65 + (rand() - 0.5) * 0.35) * 0.48 * rowInvCols;
    const jitterV = (r2v * 0.65 + (rand() - 0.5) * 0.35) * 0.48 * invRows;

    let u = Math.max(0.001, Math.min(0.999, (col + 0.5) * rowInvCols + jitterU));
    let vTopDown = Math.max(0.001, Math.min(0.999, (row + 0.5) * invRows + jitterV));

    // Edge-aware gradient pull concentrates particles sharply along facial & silhouette boundaries
    const px = Math.round(u * (width - 1));
    const py = Math.round(vTopDown * (height - 1));
    const lLeft = sampleLuminance(input.pixels, width, height, px - 1, py);
    const lRight = sampleLuminance(input.pixels, width, height, px + 1, py);
    const lUp = sampleLuminance(input.pixels, width, height, px, py - 1);
    const lDown = sampleLuminance(input.pixels, width, height, px, py + 1);
    const gx = lRight - lLeft;
    const gy = lDown - lUp;
    const edgeMag = Math.min(1, Math.hypot(gx, gy) * 2.6);

    if (edgeMag > 0.08) {
      u = Math.max(0.001, Math.min(0.999, u + gx * invCols * 0.38));
      vTopDown = Math.max(0.001, Math.min(0.999, vTopDown + gy * invRows * 0.38));
    }

    const [sr, sg, sb] = sampleBilinearSrgb(input.pixels, width, height, u, vTopDown);
    const lr = srgbToLinear(sr);
    const lg = srgbToLinear(sg);
    const lb = srgbToLinear(sb);
    const lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;

    // Image top (vTopDown = 0) maps to +planeHeight/2; left (u = 0) maps to -planeWidth/2.
    const worldX = (u - 0.5) * planeWidth;
    const worldY = (0.5 - vTopDown) * planeHeight;
    // Tight micro-relief preserves crisp facial cohesion at front rest while separating smoothly in 3D morphs
    const worldZ = (rand() - 0.5) * 0.008 + (lum - 0.5) * 0.008;

    const i3 = outIdx * 3;
    positions[i3] = worldX;
    positions[i3 + 1] = worldY;
    positions[i3 + 2] = worldZ;

    colors[i3] = lr;
    colors[i3 + 1] = lg;
    colors[i3 + 2] = lb;

    const i2 = outIdx * 2;
    uvs[i2] = u;
    uvs[i2 + 1] = 1 - vTopDown; // Three.js CanvasTexture UV v=1 is top

    features[i2] = edgeMag;
    features[i2 + 1] = lum;
  }

  const palette =
    input.palette ??
    extractPhotoPalette({
      pixels: input.pixels,
      width,
      height,
    });

  return {
    id: input.id,
    label: input.label,
    sourceType: input.sourceType,
    width,
    height,
    aspect,
    planeWidth,
    planeHeight,
    particleCount: count,
    positions,
    colors,
    uvs,
    features,
    palette,
  };
}
