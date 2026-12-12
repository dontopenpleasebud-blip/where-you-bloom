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

/**
 * Generates a sculpted, volumetric 3D parametric heart particle formation
 * combining outer shell luminous contours and stratified inner core glow.
 * Shuffled deterministically so drawRange budgets (16k/34k/64k) remain whole.
 */
export function sampleHeartFormation(
  particleCount: number,
  options?: { key?: string; luminousGoldMix?: number; seed?: number },
): ParticleFormationBuffer {
  const count = Math.max(1, Math.floor(particleCount));
  const seed = options?.seed ?? 9142027;
  const luminousMix = Math.max(0, Math.min(1, options?.luminousGoldMix ?? 0.25));
  const rand = createSeededRandom(seed);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const features = new Float32Array(count * 2);

  const perm = new Uint32Array(count);
  for (let i = 0; i < count; i++) perm[i] = i;
  const permRand = createSeededRandom(seed ^ 0x517cc1b7);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(permRand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }

  const rubyLin = [srgbToLinear(0.76), srgbToLinear(0.14), srgbToLinear(0.32)];
  const blushLin = [srgbToLinear(0.95), srgbToLinear(0.50), srgbToLinear(0.66)];
  const champLin = [srgbToLinear(0.97), srgbToLinear(0.84), srgbToLinear(0.64)];

  const PHI = 0.6180339887498949;

  for (let i = 0; i < count; i++) {
    const outIdx = perm[i];
    const t = ((i * PHI) % 1) * Math.PI * 2;
    const vRaw = ((i * 0.7548776662) % 1);
    // Concentrate particles toward sculptural outer shell while preserving volumetric fullness
    const radialShell = 0.28 + 0.72 * Math.pow(vRaw, 0.38);

    // Classic smooth heart contour normalized cleanly to world height ~2.05
    const sinT = Math.sin(t);
    const hx = 16 * sinT * sinT * sinT;
    const hy =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);

    const scale = 0.068 * radialShell;
    const contourPinch = Math.pow(Math.max(0, 1 - radialShell * 0.25), 0.5);
    const frontSign = i % 2 === 0 ? 1 : -1;
    // Pillow-shaped volumetric thickness bulging softly at the center and pinching cleanly at rims
    const thickness =
      Math.sqrt(Math.max(0.02, 1 - radialShell * radialShell * 0.88)) * 0.42 * contourPinch;

    const wx = hx * scale + (rand() - 0.5) * 0.015;
    const wy = (hy + 2.2) * scale + (rand() - 0.5) * 0.015;
    const wz = frontSign * thickness + (rand() - 0.5) * 0.028;

    const i3 = outIdx * 3;
    positions[i3] = wx;
    positions[i3 + 1] = wy;
    positions[i3 + 2] = wz;

    const rimBoost = Math.pow(radialShell, 2.2);
    const goldWeight = rimBoost * (0.28 + luminousMix * 0.55);

    const baseR = rubyLin[0] * (1 - rimBoost) + blushLin[0] * rimBoost;
    const baseG = rubyLin[1] * (1 - rimBoost) + blushLin[1] * rimBoost;
    const baseB = rubyLin[2] * (1 - rimBoost) + blushLin[2] * rimBoost;

    colors[i3] = baseR * (1 - goldWeight) + champLin[0] * goldWeight;
    colors[i3 + 1] = baseG * (1 - goldWeight) + champLin[1] * goldWeight;
    colors[i3 + 2] = baseB * (1 - goldWeight) + champLin[2] * goldWeight;

    const i2 = outIdx * 2;
    features[i2] = rimBoost;
    features[i2 + 1] = 0.5 + rimBoost * 0.5;
  }

  return {
    key: options?.key ?? 'heart-3d',
    positions,
    colors,
    features,
    particleCount: count,
  };
}
