import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { Gate2TuningParams } from './types.ts';

export type ParticleTransitionMode =
  | 'opening-to-photo'
  | 'typography-whirlpool'
  | 'heart-morph'
  | 'golden-wave'
  | 'photo-to-bud'
  | 'petals-to-photo'
  | 'photo-morph'
  | 'celestial-to-photo'
  | 'vortex-burst';

const MODE_CODE: Record<ParticleTransitionMode, number> = {
  'opening-to-photo': 0,
  'photo-to-bud': 1,
  'petals-to-photo': 2,
  'photo-morph': 3,
  'celestial-to-photo': 4,
  'vortex-burst': 5,
  'typography-whirlpool': 6,
  'heart-morph': 7,
  'golden-wave': 8,
};

/**
 * Pure deterministic CPU twin of the shader's Inigo-Quilez 2D Heart SDF
 * scaled cleanly by `halfExtent` (~6.5-7.5% half-width -> 13-15% full photo width).
 * Returns [0..1] localized displacement falloff inside the heart silhouette.
 */
export function evaluateHeartMask(
  dx: number,
  dy: number,
  halfExtent: number,
): number {
  const safeHalf = Math.max(0.05, halfExtent);
  const px = Math.abs(dx / safeHalf);
  // Shift vertically so the cleft & bulbous lobes center cleanly on the tap point
  const py = dy / safeHalf + 0.48;

  let d: number;
  if (py + px > 1.0) {
    const cx = px - 0.25;
    const cy = py - 0.75;
    d = Math.sqrt(cx * cx + cy * cy) - Math.SQRT2 * 0.25;
  } else {
    const t = 0.5 * Math.max(px + py, 0.0);
    const ax = px;
    const ay = py - 1.0;
    const bx = px - t;
    const by = py - t;
    const d1 = ax * ax + ay * ay;
    const d2 = bx * bx + by * by;
    d = Math.sqrt(Math.min(d1, d2)) * Math.sign(px - py);
  }

  // Soft interior falloff [0..1]: 1.0 deep inside heart, 0.0 cleanly outside contour
  const t = Math.max(0, Math.min(1, (0.14 - d) / (0.14 + 0.24)));
  return t * t * (3 - 2 * t);
}

export interface ParticleFormationBuffer {
  key: string;
  positions: Float32Array;
  colors: Float32Array;
  features?: Float32Array;
  particleCount: number;
}

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTargetPos;
  attribute vec3 aColorSrc;
  attribute vec3 aColorDst;
  attribute vec4 aMeta;    // x: seed01, y: curlSign, z: sizeScale, w: angleSeed
  attribute vec2 aFeature; // x: edgeDetail, y: luminance

  uniform float uTime;
  uniform float uLocalT;
  uniform float uMode;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform float uParticleSize;
  uniform float uDensityScale;
  uniform float uTurbulenceStrength;
  uniform float uVortexStrength;
  uniform float uSharpOpacity;
  uniform float uParticleVisibility;
  uniform float uAmbientMix;
  uniform float uCelestialMix;
  uniform float uNarrowScale;
  uniform float uRestingLock;
  uniform float uHeartHalfExtent;
  uniform float uHeartActive;
  uniform vec3 uTapWorldPos;
  uniform float uDisturbanceRadius;
  uniform float uDisturbanceStrength;
  uniform float uDisturbanceEnvelope;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;

  float dot2(vec2 v) {
    return dot(v, v);
  }

  float sdHeart(vec2 p) {
    p.x = abs(p.x);
    if (p.y + p.x > 1.0) {
      return sqrt(dot2(p - vec2(0.25, 0.75))) - sqrt(2.0) / 4.0;
    }
    return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) *
           sign(p.x - p.y);
  }

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  }

  float smoothStepVal(float e0, float e1, float x) {
    float t = clamp((x - e0) / max(0.0001, e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  void main() {
    float seed = aMeta.x;
    float curlSign = aMeta.y;
    float sizeScale = aMeta.z;
    float angleSeed = aMeta.w;
    float edgeDetail = aFeature.x;
    float lum = aFeature.y;
    float idleTime = uTime * uMotionScale;

    float stagger = fract(seed * 7.13 + edgeDetail * 0.37) * 0.16;
    float localProg = clamp((uLocalT - stagger) / max(0.001, 1.0 - stagger), 0.0, 1.0);
    float e = easeInOutCubic(localProg);
    float arc = sin(e * 3.14159265);

    // Base ambient jewel constellation around center for opening / resting air
    float ambTheta = angleSeed + idleTime * (0.09 + seed * 0.06);
    float ambR = (0.14 + pow(fract(seed * 7.13 + angleSeed * 0.11), 0.78) * 1.25) * uNarrowScale;
    vec3 ambientPos = vec3(
      cos(ambTheta) * ambR,
      sin(ambTheta) * ambR * 0.8 + 0.06 + sin(idleTime * 0.35 + seed * 12.0) * 0.09,
      (fract(seed * 13.37) - 0.5) * 1.5 + cos(idleTime * 0.25 + angleSeed) * 0.16
    );

    // Mode-dependent 3D curved flight trajectory between source & destination buffers
    vec3 chord = aTargetPos - position;
    vec3 perp = normalize(cross(chord + vec3(0.001, 0.002, 0.003), vec3(0.0, 1.0, 0.15)) + vec3(0.0001));
    vec3 pos = mix(position, aTargetPos, e);

    if (uMode < 0.5) {
      // 0: opening-to-photo
      pos = mix(ambientPos, aTargetPos, e)
        + perp * (arc * 0.30 * curlSign * uNarrowScale)
        + vec3(0.0, arc * 0.14 * (seed - 0.5), arc * (0.45 + seed * 0.32));
    } else if (uMode < 1.5) {
      // 1: photo-to-bud (curled inward botanical flow)
      float twist = angleSeed + e * 2.8 * curlSign;
      pos += perp * (arc * 0.34 * curlSign * uNarrowScale)
        + vec3(cos(twist) * arc * 0.28 * uNarrowScale, arc * 0.18, sin(twist) * arc * 0.42);
    } else if (uMode < 2.5) {
      // 2: petals-to-photo (wind-swept helical stream into crisp photo without flat rectangular crowding)
      float twist = angleSeed + (1.0 - e) * 3.1 * curlSign + seed * 4.6;
      pos += vec3(
        cos(twist) * arc * 0.58 * uNarrowScale,
        sin(twist * 1.15) * arc * 0.38 + arc * 0.22,
        arc * (0.48 + seed * 0.34)
      );
    } else if (uMode < 3.5) {
      // 3: photo-morph (silk / fluid spatial ribbon transition between frames)
      float wave = sin(seed * 12.56 + idleTime * 0.9) * arc;
      pos += perp * (arc * 0.28 * curlSign * uNarrowScale)
        + vec3(wave * 0.24 * uNarrowScale, arc * 0.14 * (seed - 0.5), arc * 0.40);
    } else if (uMode < 4.5) {
      // 4: celestial-to-photo (sapphire 3-arm vortex unraveling into portrait)
      float twist = angleSeed + e * 2.8 * curlSign + seed * 4.2;
      pos += vec3(
        cos(twist) * arc * 0.38 * uNarrowScale,
        sin(twist * 1.2) * arc * 0.30,
        arc * (0.38 + seed * 0.26)
      );
    } else if (uMode < 5.5) {
      // 5: vortex-burst (multi-arm celestial space vortex)
      float arm = mod(floor(angleSeed * 19.0), 3.0);
      float rBase = (0.18 + pow(seed, 0.68) * 1.6) * uNarrowScale;
      float theta = arm * 2.094395 + rBase * 1.9 * uVortexStrength + idleTime * 0.32;
      vec3 vortexTarget = vec3(
        cos(theta) * rBase,
        sin(theta) * rBase * 0.7 + curlSign * 0.18 * sin(rBase * 2.0),
        sin(rBase * 1.4 - theta * 0.6) * 1.05 + (fract(seed * 17.1) - 0.5) * 1.15
      );
      pos = mix(position, mix(aTargetPos, vortexTarget, arc * 0.85), e)
        + vec3(cos(angleSeed) * arc * 0.24 * uNarrowScale, sin(angleSeed) * arc * 0.20, arc * 0.32);
    } else if (uMode < 6.5) {
      // 6: typography-whirlpool (Happy Birthday dissolves into a 3D golden whirlpool then reforms Image01)
      float rWhirl = (0.15 + length(position.xy) * 0.75 + seed * 0.7) * uNarrowScale;
      float swirlTheta = atan(position.y, position.x) + arc * (3.6 * curlSign + 1.8 * uVortexStrength);
      vec3 whirlMid = vec3(
        cos(swirlTheta) * rWhirl,
        sin(swirlTheta) * rWhirl * 0.84,
        sin(arc * 3.14159265 + seed * 6.2) * 0.95 - (1.0 - seed) * arc * 0.55
      );
      pos = mix(mix(position, whirlMid, clamp(arc * 1.15, 0.0, 1.0)), aTargetPos, smoothStepVal(0.45, 0.98, e));
    } else if (uMode < 7.5) {
      // 7: heart-morph (gentle volumetric sculptural arc into / out of 3D Heart formation)
      float twist = angleSeed + e * 1.65 * curlSign;
      pos += perp * (arc * 0.28 * curlSign * uNarrowScale)
        + vec3(cos(twist) * arc * 0.20 * uNarrowScale, sin(twist) * arc * 0.16, arc * 0.44);
    } else {
      // 8: golden-wave (sweeping amber horizon wave between frames)
      float waveX = sin(position.y * 3.2 + e * 6.283185 + seed * 4.0) * arc * 0.48 * uNarrowScale;
      float waveY = cos(position.x * 2.8 - e * 4.71 + angleSeed) * arc * 0.22;
      pos += vec3(waveX, waveY, arc * (0.36 + seed * 0.26));
    }

    // Subtle organic ambient breathing during transit / open cosmos, locked cleanly during resting photos
    float transitEnergy = clamp(arc * 1.35 + uAmbientMix * 0.6, 0.0, 1.0) * (1.0 - uRestingLock * 0.92);
    pos.x += sin(idleTime * 1.05 + seed * 31.0) * 0.022 * transitEnergy * uTurbulenceStrength;
    pos.y += cos(idleTime * 0.92 + angleSeed * 5.0) * 0.022 * transitEnergy * uTurbulenceStrength;
    pos.z *= (1.0 - uRestingLock * 0.85);

    // Localized heart-shaped SDF tap disturbance (1.0 inside heart, 0.0 outside)
    float tapFalloff = 0.0;
    if (uHeartActive > 0.5 && uDisturbanceEnvelope > 0.001) {
      vec2 tapDelta = pos.xy - uTapWorldPos.xy;
      float halfExt = max(0.08, uHeartHalfExtent);
      vec2 hp = tapDelta / halfExt + vec2(0.0, 0.48);
      float hd = sdHeart(hp);
      tapFalloff = 1.0 - smoothStepVal(-0.24, 0.14, hd);
      float env = uDisturbanceEnvelope * uDisturbanceStrength * mix(0.24, 1.0, uMotionScale);
      float lenD = length(tapDelta);
      vec2 radDir = lenD > 0.0005 ? tapDelta / lenD : vec2(cos(angleSeed), sin(angleSeed));
      vec2 tanDir = vec2(-radDir.y, radDir.x) * curlSign;
      pos.xy += (radDir * 0.62 + tanDir * 0.36) * tapFalloff * env * (0.68 + seed * 0.55);
      pos.z += tapFalloff * env * (0.52 + 0.28 * sin(lenD * 8.0 - idleTime * 4.5));
    }

    // Linear-space color blend across source -> transit accent -> destination
    vec3 champagneGlow = vec3(0.86, 0.68, 0.48);
    vec3 blushGlow = vec3(0.80, 0.36, 0.54);
    vec3 celestialBlue = mix(vec3(0.24, 0.42, 0.88), vec3(0.76, 0.86, 0.99), seed);

    vec3 openCol = mix(mix(blushGlow, champagneGlow, lum) * 1.25, vec3(0.98, 0.86, 0.70), 0.52);
    vec3 srcCol = uMode < 0.5 ? mix(openCol, aColorSrc, 0.25) : aColorSrc;
    vec3 col = mix(srcCol, aColorDst, e);
    float petalTransitBoost = uMode > 1.5 && uMode < 2.5 ? 0.44 : 0.0;
    col = mix(col, mix(blushGlow, champagneGlow, seed), arc * petalTransitBoost);
    col = mix(col, celestialBlue, uCelestialMix * (0.45 + 0.5 * arc));
    col = mix(col, champagneGlow * 1.15, tapFalloff * uDisturbanceEnvelope * 0.22);
    vColor = col;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Sparse jewel distribution when resting in open space (avoids dense visual noise)
    float sparseMask = seed < 0.22 ? (1.0 - smoothStepVal(0.03, 0.22, seed)) : 0.0;
    float formationWeight = clamp(1.0 - uAmbientMix, 0.0, 1.0);
    float visWeight = max(mix(sparseMask, 1.0, formationWeight), uDisturbanceEnvelope * tapFalloff);

    float settledFactor = smoothStepVal(0.82, 1.0, e) * formationWeight;
    float basePx = mix(5.0, 4.3, max(settledFactor, uRestingLock)) * uDensityScale * sizeScale * uParticleSize;
    basePx *= mix(1.0, 1.24, uRestingLock);
    basePx *= mix(1.0, 1.14, uAmbientMix * sparseMask);
    float depthScale = clamp(6.0 / max(1.2, -mvPosition.z), 0.35, 2.2);
    float tapSizeBoost = 1.0 + tapFalloff * uDisturbanceEnvelope * 0.32;
    gl_PointSize = clamp(basePx * uPixelRatio * depthScale * tapSizeBoost, 1.1, 22.0);

    float baseAlpha = mix(0.86, 0.98, max(settledFactor, uRestingLock)) * visWeight;
    float sharpMask = mix(1.0, 0.0, uSharpOpacity);
    float localRevealAlpha = tapFalloff * clamp(uDisturbanceEnvelope * 1.45, 0.0, 1.0);
    // Displaced heart region gently parts so background cosmos shows through!
    float heartVoid = 1.0 - tapFalloff * clamp(uDisturbanceEnvelope * 0.52, 0.0, 0.52);
    vAlpha = clamp(
      baseAlpha * max(sharpMask * uParticleVisibility * heartVoid, localRevealAlpha),
      0.0,
      0.99
    );
    vSoftness = mix(mix(0.08, 0.24, settledFactor), 0.32, uRestingLock * (1.0 - tapFalloff));
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float disc = smoothstep(0.5, vSoftness, dist);
    gl_FragColor = vec4(vColor, disc * vAlpha);
    #include <colorspace_fragment>
  }
`;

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
 * Dynamic dual-buffer GPU ParticleEngine for Gate 4.
 * Reuses a single fixed set of GPU attributes (`position`, `aTargetPos`,
 * `aColorSrc`, `aColorDst`, `aMeta`, `aFeature`) across unlimited photo formations,
 * botanical surfaces, and celestial bursts without allocating extra per-photo attributes
 * or rebuilding geometry during quality switches (`setDrawRange` O(1) slice).
 */
export class ParticleEngine {
  private readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  private readonly maxCapacity: number;
  private activeParticleCount: number;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly dstPosAttr: THREE.BufferAttribute;
  private readonly colSrcAttr: THREE.BufferAttribute;
  private readonly colDstAttr: THREE.BufferAttribute;
  private readonly featAttr: THREE.BufferAttribute;

  private currentSrcKey = '';
  private currentDstKey = '';
  private disposed = false;

  constructor(
    initialCapacity: number,
    initialSource: ParticleFormationBuffer,
    initialDest: ParticleFormationBuffer,
  ) {
    this.maxCapacity = Math.max(1, initialCapacity);
    this.activeParticleCount = Math.min(
      this.maxCapacity,
      initialSource.particleCount,
      initialDest.particleCount,
    );

    const meta = new Float32Array(this.maxCapacity * 4);
    const rand = createSeededRandom(73019);
    for (let i = 0; i < this.maxCapacity; i++) {
      const i4 = i * 4;
      meta[i4] = rand();
      meta[i4 + 1] = rand() < 0.5 ? -1 : 1;
      meta[i4 + 2] = 0.72 + rand() * 0.56;
      meta[i4 + 3] = rand() * Math.PI * 2;
    }

    this.posAttr = new THREE.BufferAttribute(new Float32Array(this.maxCapacity * 3), 3);
    this.dstPosAttr = new THREE.BufferAttribute(new Float32Array(this.maxCapacity * 3), 3);
    this.colSrcAttr = new THREE.BufferAttribute(new Float32Array(this.maxCapacity * 3), 3);
    this.colDstAttr = new THREE.BufferAttribute(new Float32Array(this.maxCapacity * 3), 3);
    this.featAttr = new THREE.BufferAttribute(new Float32Array(this.maxCapacity * 2), 2);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aTargetPos', this.dstPosAttr);
    this.geometry.setAttribute('aColorSrc', this.colSrcAttr);
    this.geometry.setAttribute('aColorDst', this.colDstAttr);
    this.geometry.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    this.geometry.setAttribute('aFeature', this.featAttr);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uLocalT: { value: 0 },
        uMode: { value: 0 },
        uPixelRatio: { value: 1 },
        uMotionScale: { value: 1 },
        uParticleSize: { value: 1 },
        uDensityScale: { value: 1 },
        uTurbulenceStrength: { value: 1 },
        uVortexStrength: { value: 1 },
        uSharpOpacity: { value: 0 },
        uParticleVisibility: { value: 1 },
        uAmbientMix: { value: 0 },
        uCelestialMix: { value: 0 },
        uNarrowScale: { value: 1 },
        uRestingLock: { value: 0 },
        uHeartHalfExtent: { value: 0.22 },
        uHeartActive: { value: 0 },
        uTapWorldPos: { value: new THREE.Vector3(0, 0, 0) },
        uDisturbanceRadius: { value: 0.78 },
        uDisturbanceStrength: { value: 1 },
        uDisturbanceEnvelope: { value: 0 },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;

    this.ensureFormationPair(initialSource, initialDest, true);
    this.setActiveParticleCount(this.activeParticleCount);
  }

  public getObject(): THREE.Points {
    return this.points;
  }

  public getParticleCount(): number {
    return this.activeParticleCount;
  }

  public getCapacity(): number {
    return this.maxCapacity;
  }

  /**
   * O(1) GPU draw-range quality scaling without re-sampling or rebuilding WebGL VAOs,
   * eliminating the 100 ms preset-switch frame spike observed in Gate 3.
   */
  public setActiveParticleCount(count: number): void {
    const safe = Math.max(1, Math.min(this.maxCapacity, Math.floor(count)));
    this.activeParticleCount = safe;
    this.geometry.setDrawRange(0, safe);
  }

  /**
   * Swaps source and/or destination GPU buffers ONLY when the pair key changes.
   * Zero per-frame uploads occur while scrolling within a chapter or resting state.
   */
  public ensureFormationPair(
    src: ParticleFormationBuffer,
    dst: ParticleFormationBuffer,
    force = false,
  ): void {
    if (this.disposed) return;

    if (force || src.key !== this.currentSrcKey) {
      const n3 = Math.min(this.maxCapacity, src.particleCount) * 3;
      (this.posAttr.array as Float32Array).set(src.positions.subarray(0, n3));
      (this.colSrcAttr.array as Float32Array).set(src.colors.subarray(0, n3));
      this.posAttr.needsUpdate = true;
      this.colSrcAttr.needsUpdate = true;

      if (src.features) {
        const n2 = Math.min(this.maxCapacity, src.particleCount) * 2;
        (this.featAttr.array as Float32Array).set(src.features.subarray(0, n2));
        this.featAttr.needsUpdate = true;
      }
      this.currentSrcKey = src.key;
    }

    if (force || dst.key !== this.currentDstKey) {
      const n3 = Math.min(this.maxCapacity, dst.particleCount) * 3;
      (this.dstPosAttr.array as Float32Array).set(dst.positions.subarray(0, n3));
      (this.colDstAttr.array as Float32Array).set(dst.colors.subarray(0, n3));
      this.dstPosAttr.needsUpdate = true;
      this.colDstAttr.needsUpdate = true;
      this.currentDstKey = dst.key;
    }
  }

  public invalidateCacheKeys(): void {
    this.currentSrcKey = '';
    this.currentDstKey = '';
  }

  public update(params: {
    localT: number;
    mode: ParticleTransitionMode;
    elapsedSeconds: number;
    pixelRatio: number;
    aspect: number;
    reducedMotion: boolean;
    sharpOpacity: number;
    particleVisibility: number;
    ambientMix: number;
    celestialMix: number;
    restingLock?: number;
    heartHalfExtent?: number;
    heartActive?: boolean;
    tapWorldPos: THREE.Vector3;
    disturbanceEnvelope: number;
    tuning: Gate2TuningParams;
  }): void {
    if (this.disposed) return;

    const u = this.material.uniforms;
    u.uTime.value = params.elapsedSeconds;
    u.uLocalT.value = clamp01(params.localT);
    u.uMode.value = MODE_CODE[params.mode];
    u.uPixelRatio.value = params.pixelRatio;
    u.uMotionScale.value = params.reducedMotion ? 0.12 : 1.0;
    u.uParticleSize.value = params.tuning.particleSize;
    u.uDensityScale.value = Math.sqrt(16000 / Math.max(8000, this.activeParticleCount));
    u.uTurbulenceStrength.value = params.tuning.turbulenceStrength;
    u.uVortexStrength.value = params.tuning.vortexStrength;
    u.uSharpOpacity.value = clamp01(params.sharpOpacity);
    u.uParticleVisibility.value = clamp01(params.particleVisibility);
    u.uAmbientMix.value = clamp01(params.ambientMix);
    u.uCelestialMix.value = clamp01(params.celestialMix);
    u.uRestingLock.value = clamp01(params.restingLock ?? 0);
    u.uHeartHalfExtent.value = Math.max(0.08, params.heartHalfExtent ?? 0.22);
    u.uHeartActive.value = params.heartActive ? 1.0 : 0.0;
    u.uNarrowScale.value =
      params.aspect < 1 ? Math.max(0.56, Math.min(1, params.aspect + 0.16)) : 1.0;
    u.uTapWorldPos.value.copy(params.tapWorldPos);
    u.uDisturbanceRadius.value = params.tuning.disturbanceRadius;
    u.uDisturbanceStrength.value = params.tuning.disturbanceStrength;
    u.uDisturbanceEnvelope.value = clamp01(params.disturbanceEnvelope);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.geometry.dispose();
    this.material.dispose();
  }
}
