import * as THREE from 'three';

export interface PetalGeometryOptions {
  widthSegments?: number;
  lengthSegments?: number;
}

export interface PetalSurfaceParams {
  layerNorm: number; // 0 = innermost heart, 1 = outermost guard petal
  goldenAngle: number;
  widthScale: number;
  lengthScale: number;
  seed01: number;
  baseTilt: number;
  radialOffset: number;
  maxOpenAngle: number;
  detachOrder: number;
  flightYaw: number;
  flightLift: number;
  flightSpread: number;
}

export interface RoseUniformParams {
  bloomProgress: number; // 0..1 (0=bud, 0.72=full bloom, 0.85+=detaching)
  separationProgress: number;
  petalWidth: number;
  curvature: number;
  cupping: number;
  edgeCurl: number;
  windStrength: number;
  elapsedSeconds: number;
  motionScale: number;
  tapStrength: number;
  tapLocalPos: { x: number; y: number; z: number };
}

/**
 * Generates a shared unit UV-grid BufferGeometry for instanced parametric petals.
 * Position stores: x = u in [-1, 1], y = v in [0, 1], z = 0.
 */
export function createSharedPetalBufferGeometry(
  options: PetalGeometryOptions = {},
): THREE.BufferGeometry {
  const widthSegments = Math.max(12, options.widthSegments ?? 24);
  const lengthSegments = Math.max(12, options.lengthSegments ?? 26);

  const cols = widthSegments + 1;
  const rows = lengthSegments + 1;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  let vPtr = 0;
  let uvPtr = 0;

  for (let row = 0; row < rows; row++) {
    const v = row / lengthSegments;
    for (let col = 0; col < cols; col++) {
      const u = (col / widthSegments) * 2 - 1;

      positions[vPtr] = u;
      positions[vPtr + 1] = v;
      positions[vPtr + 2] = 0;

      normals[vPtr] = 0;
      normals[vPtr + 1] = 0;
      normals[vPtr + 2] = 1;
      vPtr += 3;

      uvs[uvPtr] = (u + 1) * 0.5;
      uvs[uvPtr + 1] = v;
      uvPtr += 2;
    }
  }

  const indexCount = widthSegments * lengthSegments * 6;
  const indices = new Uint16Array(indexCount);
  let iPtr = 0;

  for (let row = 0; row < lengthSegments; row++) {
    for (let col = 0; col < widthSegments; col++) {
      const a = row * cols + col;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;

      indices[iPtr++] = a;
      indices[iPtr++] = b;
      indices[iPtr++] = d;

      indices[iPtr++] = a;
      indices[iPtr++] = d;
      indices[iPtr++] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.35, 0), 4.8);
  return geometry;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Generates deterministic golden-angle phyllotaxis configuration for N rose petals
 * with monotonic radial separation and realistic upright-to-chalice opening bounds.
 */
export function buildRosePetalConfigs(petalCount: number): PetalSurfaceParams[] {
  const count = Math.max(12, Math.min(54, Math.round(petalCount)));
  const GOLDEN_ANGLE = 2.399963229728653;
  const configs: PetalSurfaceParams[] = [];

  for (let i = 0; i < count; i++) {
    const layerNorm = count > 1 ? i / (count - 1) : 0;
    const h1 = Math.abs(Math.sin(i * 12.9898 + 4.1414) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 78.233 + 1.732) * 24634.6345) % 1;
    const h3 = Math.abs(Math.sin(i * 39.425 + 9.217) * 19384.2913) % 1;

    const goldenAngle = i * GOLDEN_ANGLE + (h1 - 0.5) * 0.08;

    const widthScale = (0.36 + Math.pow(layerNorm, 0.72) * 0.56) * (0.95 + h2 * 0.1);
    const lengthScale = (0.64 + Math.pow(layerNorm, 0.62) * 0.4) * (0.95 + h3 * 0.1);

    // Strictly monotonic outward tilt + snug calyx attachment so closed bud tapers into a teardrop.
    const baseTilt = 0.015 + layerNorm * 0.13 + (h1 - 0.5) * 0.012;
    const radialOffset = 0.032 + Math.pow(layerNorm, 1.05) * 0.145;

    // Chalice opening: core stays upright (~0.24 rad / 14°), outer guard petals open to ~0.80 rad (46°).
    const maxOpenAngle = 0.24 + Math.pow(layerNorm, 0.85) * 0.56 + (h2 - 0.5) * 0.04;

    const detachOrder = clamp(1 - layerNorm * 0.88 + (h3 - 0.5) * 0.08, 0, 1);

    configs.push({
      layerNorm,
      goldenAngle,
      widthScale,
      lengthScale,
      seed01: h1,
      baseTilt,
      radialOffset,
      maxOpenAngle,
      detachOrder,
      flightYaw: goldenAngle + (h2 - 0.5) * 0.9,
      flightLift: 0.06 + (h3 - 0.35) * 0.52 + (1 - layerNorm) * 0.18,
      flightSpread: 0.38 + h1 * 0.55 + layerNorm * 0.28,
    });
  }

  return configs;
}

/**
 * Exact CPU twin of the GPU vertex-shader petal deformation math,
 * used by FlowerFormationSampler so particles align seamlessly with solid petals.
 */
export function evaluatePetalWorldPoint(
  u: number,
  v: number,
  petal: PetalSurfaceParams,
  rose: RoseUniformParams,
  out: THREE.Vector3,
): THREE.Vector3 {
  const layer = petal.layerNorm;
  const seed = petal.seed01;

  const openStart = (1 - layer) * 0.2;
  const openEnd = Math.min(1, openStart + 0.68);
  const localOpen = smoothstep(openStart, openEnd, rose.bloomProgress);

  // Classic broad rounded rose petal silhouette (obovate fan with smooth circular upper arch)
  const vClamped = clamp(v, 0, 1);
  const widthProfile =
    0.08 + 0.92 * Math.pow(smoothstep(0.0, 0.78, vClamped), 0.78);

  // Smooth circular upper margin: tallest at center (u=0), tapering gracefully into side lobes
  const domeTop = Math.sqrt(Math.max(0.0, 1 - 0.84 * u * u));
  const asym = 1 + u * (seed - 0.5) * 0.08;

  const baseW = 0.44 * petal.widthScale * rose.petalWidth * asym;
  const baseL = 0.92 * petal.lengthScale;

  // Concentric bud wrap: tight at calyx, gentle waist swell, expanding naturally on open
  const arcSpread = baseW * widthProfile * (0.72 + 0.28 * localOpen);
  const wrapRadius = Math.max(
    0.09,
    petal.radialOffset * 1.12 +
      0.052 +
      Math.sin(vClamped * Math.PI * 0.85) * 0.065 +
      localOpen * 0.22,
  );
  const wrapAngle = clamp((u * arcSpread) / wrapRadius, -1.38, 1.38);
  const xLocal = Math.sin(wrapAngle) * wrapRadius;
  const wrapDepthZ = -(1 - Math.cos(wrapAngle)) * wrapRadius;

  const yRaw = vClamped * (0.58 + 0.42 * domeTop) * baseL;

  // Plump bud belly (+Z mid-height) + closed-bud inward clasp (-Z top) + smooth uncreased lip reflex
  const bellyCurve =
    Math.sin(vClamped * Math.PI * 0.82) *
    (0.045 + 0.032 * (1 - localOpen)) *
    rose.curvature;
  const budTipClasp = -Math.pow(vClamped, 1.8) * 0.085 * (1 - localOpen);
  const cupProfile = Math.sin(vClamped * Math.PI * 0.88);
  const cupZ =
    -(1 - u * u) *
    (0.045 + 0.03 * (1 - localOpen)) *
    rose.cupping *
    cupProfile;

  const lipZone = Math.pow(smoothstep(0.56, 1.0, vClamped), 2.15);
  const tipReflex =
    lipZone *
    (0.45 + 0.55 * (1 - u * u)) *
    0.058 *
    rose.edgeCurl *
    (0.06 + 0.94 * localOpen);
  const marginCurl =
    lipZone *
    smoothstep(0.42, 1.0, Math.abs(u)) *
    0.038 *
    rose.edgeCurl *
    localOpen;

  const zLocal = wrapDepthZ + bellyCurve + budTipClasp + cupZ + tipReflex + marginCurl;

  const windPhase = rose.elapsedSeconds * 1.1 * rose.motionScale + petal.goldenAngle;
  const windBend =
    Math.sin(windPhase) *
    0.032 *
    rose.windStrength *
    rose.motionScale *
    (0.35 + 0.65 * layer) *
    v;

  const tapWave =
    rose.tapStrength *
    0.08 *
    rose.motionScale *
    Math.sin(rose.elapsedSeconds * 7.2 - layer * 4.2) *
    v;

  // Tilt petal outward around calyx base (stays upright chalice, curved naturally at upper half)
  const tiltAngle =
    petal.baseTilt +
    localOpen * petal.maxOpenAngle * (0.68 + 0.32 * v) +
    windBend +
    tapWave;

  const cosT = Math.cos(tiltAngle);
  const sinT = Math.sin(tiltAngle);

  const yTilted = yRaw * cosT - zLocal * sinT;
  const zTilted = yRaw * sinT + zLocal * cosT + petal.radialOffset;

  const twist = u * 0.05 * (seed - 0.5) * v;
  const angle = petal.goldenAngle + twist;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  let wx = xLocal * cosA + zTilted * sinA;
  let wy = yTilted - 0.09 + (1 - layer) * 0.07;
  let wz = -xLocal * sinA + zTilted * cosA;

  const sepDelay = petal.detachOrder * 0.42;
  const sepT = smoothstep(sepDelay, Math.min(1, sepDelay + 0.58), rose.separationProgress);
  if (sepT > 0.0001) {
    const tumble = sepT * (1.25 + seed * 1.65);
    const cT = Math.cos(tumble);
    const sT = Math.sin(tumble);
    const cy = wy - 0.25;
    const cz = wz;
    wy = cy * cT - cz * sT + 0.25;
    wz = cy * sT + cz * cT;

    const spiral = sepT * (1.8 + seed * 1.4) + petal.flightYaw;
    const radialOut = Math.pow(sepT, 0.85) * petal.flightSpread;
    wx += Math.cos(spiral) * radialOut * 1.15;
    wy += Math.sin(sepT * Math.PI * 0.85) * 0.18 + sepT * petal.flightLift;
    wz += Math.sin(spiral) * radialOut * 0.72;
  }

  out.set(wx, wy, wz);
  return out;
}
