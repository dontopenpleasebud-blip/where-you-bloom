import type { PhotoPalette } from './types.ts';

export interface PaletteInput {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

interface Bucket {
  weight: number;
  rSum: number;
  gSum: number;
  bSum: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  return [h / 6, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToHex(h: number, s: number, l: number): string {
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hueToRgb(p, q, h + 1 / 3);
    g = hueToRgb(p, q, h);
    b = hueToRgb(p, q, h - 1 / 3);
  }
  const toHex = (c: number) =>
    Math.round(clamp(c, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Extracts a constrained atmospheric palette from an RGBA pixel buffer.
 * Ignores extreme near-black and blown-out white pixels and caps saturation/luminance
 * so background worlds harmonize with midnight-plum and champagne tones without garish spikes.
 */
export function extractPhotoPalette(input: PaletteInput): PhotoPalette {
  const { pixels, width, height } = input;
  const totalPixels = Math.min(width * height, Math.floor(pixels.length / 4));
  if (totalPixels <= 0) {
    return {
      dominantHex: '#24102b',
      accentHex: '#dfbc90',
      warmth: 0.15,
      meanLuminance: 0.4,
      meanSaturation: 0.3,
    };
  }

  // Subsample deterministically up to ~12,000 pixels for fast palette extraction.
  const stride = Math.max(1, Math.floor(totalPixels / 12000));
  const bins = new Map<number, Bucket>();

  let lumSum = 0;
  let satSum = 0;
  let warmthSum = 0;
  let counted = 0;

  for (let i = 0; i < totalPixels; i += stride) {
    const off = i * 4;
    const a = pixels[off + 3];
    if (a < 32) continue;

    const r = pixels[off] / 255;
    const g = pixels[off + 1] / 255;
    const b = pixels[off + 2] / 255;

    const [, s, l] = rgbToHsl(r, g, b);
    lumSum += l;
    satSum += s;
    warmthSum += r - b;
    counted += 1;

    // Exclude clipped shadows and highlights from dominant/accent clustering.
    if (l < 0.06 || l > 0.93) continue;

    const rBin = Math.min(5, Math.floor(r * 6));
    const gBin = Math.min(5, Math.floor(g * 6));
    const bBin = Math.min(5, Math.floor(b * 6));
    const key = rBin * 36 + gBin * 6 + bBin;

    // Weight mid-saturated, mid-tone pixels gently so single noisy pixels never dominate.
    const chromaWeight = 0.35 + Math.min(0.65, s * 0.9);
    const midWeight = 1.0 - Math.abs(l - 0.5) * 0.6;
    const w = chromaWeight * midWeight;

    const existing = bins.get(key);
    if (existing) {
      existing.weight += w;
      existing.rSum += r * w;
      existing.gSum += g * w;
      existing.bSum += b * w;
    } else {
      bins.set(key, {
        weight: w,
        rSum: r * w,
        gSum: g * w,
        bSum: b * w,
      });
    }
  }

  if (counted === 0 || bins.size === 0) {
    return {
      dominantHex: '#24102b',
      accentHex: '#dfbc90',
      warmth: 0.1,
      meanLuminance: 0.4,
      meanSaturation: 0.25,
    };
  }

  const sorted = Array.from(bins.values()).sort((a, b) => b.weight - a.weight);

  // Blend top 2 buckets for dominant backdrop hue so one single pixel cluster cannot hijack the scene.
  const domBuckets = sorted.slice(0, 2);
  let domW = 0;
  let domR = 0;
  let domG = 0;
  let domB = 0;
  for (const b of domBuckets) {
    domW += b.weight;
    domR += b.rSum;
    domG += b.gSum;
    domB += b.bSum;
  }
  domR /= domW;
  domG /= domW;
  domB /= domW;

  const [domH, domS, domL] = rgbToHsl(domR, domG, domB);
  // Constrain dominant background hue toward deep atmospheric richness.
  const constrainedDomS = clamp(domS, 0.18, 0.48);
  const constrainedDomL = clamp(domL * 0.32 + 0.07, 0.08, 0.22);

  // Find a distinct accent bucket with noticeable hue/luminance separation from dominant.
  let accentBucket = sorted[0];
  let bestScore = -1;
  for (let i = 0; i < Math.min(18, sorted.length); i++) {
    const candidate = sorted[i];
    const cr = candidate.rSum / candidate.weight;
    const cg = candidate.gSum / candidate.weight;
    const cb = candidate.bSum / candidate.weight;
    const [ch, cs, cl] = rgbToHsl(cr, cg, cb);
    const hueDiff = Math.min(Math.abs(ch - domH), 1 - Math.abs(ch - domH));
    const score =
      (hueDiff * 2.2 + cs * 0.9 + Math.abs(cl - 0.55) * 0.3) *
      Math.sqrt(candidate.weight);
    if (score > bestScore) {
      bestScore = score;
      accentBucket = candidate;
    }
  }

  const accR = accentBucket.rSum / accentBucket.weight;
  const accG = accentBucket.gSum / accentBucket.weight;
  const accB = accentBucket.bSum / accentBucket.weight;
  const [accH, accS, accL] = rgbToHsl(accR, accG, accB);

  const constrainedAccS = clamp(accS, 0.24, 0.72);
  const constrainedAccL = clamp(accL * 0.5 + 0.34, 0.52, 0.78);

  return {
    dominantHex: hslToHex(domH, constrainedDomS, constrainedDomL),
    accentHex: hslToHex(accH, constrainedAccS, constrainedAccL),
    warmth: clamp(warmthSum / counted, -1, 1),
    meanLuminance: clamp(lumSum / counted, 0, 1),
    meanSaturation: clamp(satSum / counted, 0, 1),
  };
}
