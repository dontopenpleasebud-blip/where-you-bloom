import type { ParticleFormationBuffer } from '../ParticleEngine.ts';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export interface TextGlyphSampleOptions {
  headline?: string;
  recipientName?: string;
  particleCount: number;
  isNarrowViewport?: boolean;
  seed?: number;
}

const FALLBACK_GLYPHS: Record<string, string[]> = {
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
};

interface ActiveGlyphPoint {
  nx: number; // [-0.5, 0.5]
  ny: number; // [-0.5, 0.5], +up
  weight: number;
  edge: number;
}

interface MinimalCanvasContext2D {
  fillStyle: string;
  font: string;
  textAlign: 'center' | 'left' | 'right';
  textBaseline: 'middle' | 'top' | 'bottom';
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };
}

interface MinimalCanvas {
  width: number;
  height: number;
  getContext(type: '2d', opts?: { willReadFrequently?: boolean }): MinimalCanvasContext2D | null;
}

function rasterizeLinesBrowser(
  lines: string[],
  hasRecipient: boolean,
  isNarrow: boolean,
): { points: ActiveGlyphPoint[]; spanW: number; spanH: number } | null {
  const doc = (globalThis as unknown as { document?: { createElement?: (t: string) => MinimalCanvas } }).document;
  if (!doc || typeof doc.createElement !== 'function') return null;

  const canvasW = isNarrow ? 760 : 1120;
  const canvasH = hasRecipient ? 460 : 360;
  const canvas = doc.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';

  const topY = lines.length >= 2 ? (hasRecipient ? 0.30 : 0.37) : 0.44;
  const primarySize = isNarrow ? 116 : 128;
  ctx.font = `italic 600 ${primarySize}px Georgia, "Cormorant Garamond", "Times New Roman", serif`;
  ctx.fillText(lines[0] ?? 'Happy', canvasW * 0.5, canvasH * topY);

  if (lines[1]) {
    const secondY = hasRecipient ? 0.57 : 0.68;
    ctx.font = `600 ${Math.round(primarySize * 0.96)}px Georgia, "Cormorant Garamond", "Times New Roman", serif`;
    ctx.fillText(lines[1], canvasW * 0.5, canvasH * secondY);
  }

  if (lines[2]) {
    ctx.font = `italic 500 ${Math.round(primarySize * 0.48)}px Georgia, "Cormorant Garamond", "Times New Roman", serif`;
    ctx.fillText(lines[2], canvasW * 0.5, canvasH * 0.83);
  }

  const data = ctx.getImageData(0, 0, canvasW, canvasH).data;
  const points: ActiveGlyphPoint[] = [];

  // Stride 2 px keeps candidate set crisp (~15k-30k active pixels) and fast (<4 ms)
  const stride = 2;
  for (let y = stride; y < canvasH - stride; y += stride) {
    for (let x = stride; x < canvasW - stride; x += stride) {
      const idx = (y * canvasW + x) * 4;
      const lum = data[idx] / 255;
      if (lum < 0.14) continue;

      const leftLum = data[(y * canvasW + (x - stride)) * 4] / 255;
      const rightLum = data[(y * canvasW + (x + stride)) * 4] / 255;
      const upLum = data[((y - stride) * canvasW + x) * 4] / 255;
      const downLum = data[((y + stride) * canvasW + x) * 4] / 255;
      const edge = Math.min(1, Math.hypot(rightLum - leftLum, downLum - upLum) * 1.4);

      points.push({
        nx: x / canvasW - 0.5,
        ny: 0.5 - y / canvasH,
        weight: lum,
        edge,
      });
    }
  }

  const spanW = isNarrow ? 2.15 : 3.35;
  const spanH = (spanW * canvasH) / canvasW;
  return points.length > 0 ? { points, spanW, spanH } : null;
}

function rasterizeLinesFallback(
  lines: string[],
): { points: ActiveGlyphPoint[]; spanW: number; spanH: number } {
  const points: ActiveGlyphPoint[] = [];
  const lineCount = lines.length;
  for (let li = 0; li < lineCount; li++) {
    const text = lines[li].toUpperCase();
    const rowCount = 7;
    const colCount = 5;
    const totalChars = Math.max(1, text.length);
    const lineY = ((lineCount - 1) * 0.5 - li) * 0.34;
    const charStep = 0.085;
    const startX = -((totalChars - 1) * charStep) * 0.5;

    for (let ci = 0; ci < text.length; ci++) {
      const ch = text[ci];
      const glyph = FALLBACK_GLYPHS[ch] ?? FALLBACK_GLYPHS.A;
      const baseX = startX + ci * charStep;
      for (let r = 0; r < rowCount; r++) {
        for (let c = 0; c < colCount; c++) {
          if (glyph[r][c] !== '1') continue;
          // 2x2 sub-samples per glyph cell for dense Node unit testing
          for (let sy = 0; sy < 2; sy++) {
            for (let sx = 0; sx < 2; sx++) {
              points.push({
                nx: baseX + ((c + sx * 0.5) / colCount - 0.5) * 0.068,
                ny: lineY + (0.5 - (r + sy * 0.5) / rowCount) * 0.22,
                weight: 1,
                edge: r === 0 || r === 6 || c === 0 || c === 4 ? 1 : 0.3,
              });
            }
          }
        }
      }
    }
  }
  return { points, spanW: 3.1, spanH: 1.45 };
}

/**
 * Generates deterministic GPU particle targets from rasterized serif letterforms
 * ("Happy Birthday" + optional recipient line). Fisher-Yates interleaved so
 * conservative (16k), balanced (34k), and refined (64k) budgets preserve complete glyphs.
 */
export function sampleTextGlyphFormation(
  options: TextGlyphSampleOptions,
): ParticleFormationBuffer {
  const count = Math.max(1, Math.floor(options.particleCount));
  const seed = options.seed ?? 20270404;
  const rand = createSeededRandom(seed);

  const lines = ['Happy', 'Birthday'];
  const trimmedName = options.recipientName?.trim() ?? '';
  if (trimmedName.length > 0) {
    lines.push(trimmedName);
  }

  const raster =
    rasterizeLinesBrowser(lines, trimmedName.length > 0, Boolean(options.isNarrowViewport)) ??
    rasterizeLinesFallback(lines);

  const glyphPts = raster.points;
  const glyphLen = glyphPts.length;
  const jitterScale = options.isNarrowViewport ? 0.011 : 0.014;

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const features = new Float32Array(count * 2);

  // Shuffled permutation ensures uniform progressive density at all GPU quality levels
  const perm = new Uint32Array(count);
  for (let i = 0; i < count; i++) perm[i] = i;
  const permRand = createSeededRandom(seed ^ 0x85ebca6b);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(permRand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }

  // Palette in linear sRGB: luminous ivory gold crest -> soft rose champagne
  const ivoryLin = [srgbToLinear(0.985), srgbToLinear(0.935), srgbToLinear(0.845)];
  const goldLin = [srgbToLinear(0.92), srgbToLinear(0.75), srgbToLinear(0.52)];
  const blushLin = [srgbToLinear(0.90), srgbToLinear(0.62), srgbToLinear(0.72)];

  for (let i = 0; i < count; i++) {
    const outIdx = perm[i];
    const gp = glyphPts[(i * 7919) % glyphLen];

    // Keep 94% tightly faithful to crisp letter silhouettes + 6% subtle ambient filigree halo
    const isHalo = i % 18 === 0;
    const jx = (rand() - 0.5) * (isHalo ? jitterScale * 6.0 : jitterScale);
    const jy = (rand() - 0.5) * (isHalo ? jitterScale * 5.0 : jitterScale * 0.9);
    const wx = gp.nx * raster.spanW + jx;
    const wy = gp.ny * raster.spanH + (isHalo ? 0 : 0.06) + jy;
    const wz = isHalo ? (rand() - 0.5) * 0.55 : (rand() - 0.5) * 0.06 + gp.edge * 0.025;

    const i3 = outIdx * 3;
    positions[i3] = wx;
    positions[i3 + 1] = wy;
    positions[i3 + 2] = wz;

    const vertGrad = Math.max(0, Math.min(1, gp.ny + 0.5));
    const accentMix = gp.edge * 0.45 + (1 - vertGrad) * 0.35;
    const mixGold = Math.min(1, accentMix);
    const haloTint = isHalo ? 0.45 : 0;

    let r = ivoryLin[0] * (1 - mixGold) + goldLin[0] * mixGold;
    let g = ivoryLin[1] * (1 - mixGold) + goldLin[1] * mixGold;
    let b = ivoryLin[2] * (1 - mixGold) + goldLin[2] * mixGold;

    if (haloTint > 0) {
      r = r * (1 - haloTint) + blushLin[0] * haloTint;
      g = g * (1 - haloTint) + blushLin[1] * haloTint;
      b = b * (1 - haloTint) + blushLin[2] * haloTint;
    }

    colors[i3] = r;
    colors[i3 + 1] = g;
    colors[i3 + 2] = b;

    const i2 = outIdx * 2;
    features[i2] = gp.edge;
    features[i2 + 1] = isHalo ? 0.55 : 0.92;
  }

  return {
    key: `typography:${options.headline ?? 'happy-birthday'}:${trimmedName}:${options.isNarrowViewport ? 'm' : 'd'}`,
    positions,
    colors,
    features,
    particleCount: count,
  };
}
