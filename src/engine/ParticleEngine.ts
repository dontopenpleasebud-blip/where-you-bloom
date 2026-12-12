import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { Gate2TuningParams, ParticleRenderMode } from './types.ts';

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

const RENDER_STYLE_CODE: Record<ParticleRenderMode, number> = {
  'adaptive-splat': 0,
  'gaussian-splat': 1,
  'instanced-quad': 2,
  'legacy-soft': 3,
};

/**
 * Pure deterministic CPU twin of the shader's Inigo-Quilez 2D Heart SDF
 * scaled cleanly by `halfExtent` (~6.5-7.5% half-width -> 13-15% full photo width).
 */
export function evaluateHeartMask(
  dx: number,
  dy: number,
  halfExtent: number,
): number {
  const safeHalf = Math.max(0.05, halfExtent);
  const px = Math.abs(dx / safeHalf);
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

const SHARED_VERTEX_PREAMBLE = /* glsl */ `
  uniform float uTime;
  uniform float uLocalT;
  uniform float uMode;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform float uParticleSize;
  uniform float uDensityScale;
  uniform float uRenderStyle; // 0=adaptive, 1=gaussian, 2=instanced-quad, 3=legacy-soft
  uniform float uPhotoScreenHeightPx;
  uniform float uPhotoAspect;
  uniform float uActiveCount;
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
  varying float vPointPx;
  varying vec2 vQuadUv;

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
    float tc = clamp(t, 0.0, 1.0);
    if (tc < 0.5) return 4.0 * tc * tc * tc;
    float u = 2.0 - 2.0 * tc;
    return 1.0 - 0.5 * u * u * u;
  }

  float smoothStepVal(float e0, float e1, float x) {
    float t = clamp((x - e0) / max(0.0001, e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  void evaluateParticleState(
    vec3 srcPos,
    vec3 dstPos,
    vec3 srcColor,
    vec3 dstColor,
    vec4 meta,
    vec2 feature,
    out vec3 outPos,
    out vec3 outColor,
    out float outAlpha,
    out float outSoftness,
    out float outCssDiam
  ) {
    float seed = meta.x;
    float curlSign = meta.y;
    float sizeScale = meta.z;
    float angleSeed = meta.w;
    float edgeDetail = feature.x;
    float lum = feature.y;
    float idleTime = uTime * uMotionScale;

    float stagger = fract(seed * 7.13 + edgeDetail * 0.37) * 0.16;
    float localProg = clamp((uLocalT - stagger) / max(0.001, 1.0 - stagger), 0.0, 1.0);
    float e = easeInOutCubic(localProg);
    float arc = sin(e * 3.14159265);

    float ambTheta = angleSeed + idleTime * (0.09 + seed * 0.06);
    float ambR = (0.14 + pow(max(0.0001, fract(seed * 7.13 + angleSeed * 0.11)), 0.78) * 1.25) * uNarrowScale;
    vec3 ambientPos = vec3(
      cos(ambTheta) * ambR,
      sin(ambTheta) * ambR * 0.8 + 0.06 + sin(idleTime * 0.35 + seed * 12.0) * 0.09,
      (fract(seed * 13.37) - 0.5) * 1.5 + cos(idleTime * 0.25 + angleSeed) * 0.16
    );

    vec3 chord = dstPos - srcPos;
    vec3 perp = normalize(cross(chord + vec3(0.001, 0.002, 0.003), vec3(0.0, 1.0, 0.15)) + vec3(0.0001));
    vec3 pos = mix(srcPos, dstPos, e);

    if (uMode < 0.5) {
      pos = mix(ambientPos, dstPos, e)
        + perp * (arc * 0.30 * curlSign * uNarrowScale)
        + vec3(0.0, arc * 0.14 * (seed - 0.5), arc * (0.45 + seed * 0.32));
    } else if (uMode < 1.5) {
      float twist = angleSeed + e * 2.8 * curlSign;
      pos += perp * (arc * 0.34 * curlSign * uNarrowScale)
        + vec3(cos(twist) * arc * 0.28 * uNarrowScale, arc * 0.18, sin(twist) * arc * 0.42);
    } else if (uMode < 2.5) {
      float twist = angleSeed + (1.0 - e) * 3.1 * curlSign + seed * 4.6;
      pos += vec3(
        cos(twist) * arc * 0.58 * uNarrowScale,
        sin(twist * 1.15) * arc * 0.38 + arc * 0.22,
        arc * (0.48 + seed * 0.34)
      );
    } else if (uMode < 3.5) {
      float wave = sin(seed * 12.56 + idleTime * 0.9) * arc;
      pos += perp * (arc * 0.28 * curlSign * uNarrowScale)
        + vec3(wave * 0.24 * uNarrowScale, arc * 0.14 * (seed - 0.5), arc * 0.40);
    } else if (uMode < 4.5) {
      float twist = angleSeed + e * 2.8 * curlSign + seed * 4.2;
      pos += vec3(
        cos(twist) * arc * 0.38 * uNarrowScale,
        sin(twist * 1.2) * arc * 0.30,
        arc * (0.38 + seed * 0.26)
      );
    } else if (uMode < 5.5) {
      float arm = mod(floor(angleSeed * 19.0), 3.0);
      float rBase = (0.18 + pow(max(0.0001, seed), 0.68) * 1.6) * uNarrowScale;
      float theta = arm * 2.094395 + rBase * 1.9 * uVortexStrength + idleTime * 0.32;
      vec3 vortexTarget = vec3(
        cos(theta) * rBase,
        sin(theta) * rBase * 0.7 + curlSign * 0.18 * sin(rBase * 2.0),
        sin(rBase * 1.4 - theta * 0.6) * 1.05 + (fract(seed * 17.1) - 0.5) * 1.15
      );
      pos = mix(srcPos, mix(dstPos, vortexTarget, arc * 0.85), e)
        + vec3(cos(angleSeed) * arc * 0.24 * uNarrowScale, sin(angleSeed) * arc * 0.20, arc * 0.32);
    } else if (uMode < 6.5) {
      float rWhirl = (0.15 + length(srcPos.xy) * 0.75 + seed * 0.7) * uNarrowScale;
      float safeX = abs(srcPos.x) < 0.0002 ? 0.0002 : srcPos.x;
      float swirlTheta = atan(srcPos.y, safeX) + arc * (3.6 * curlSign + 1.8 * uVortexStrength);
      vec3 whirlMid = vec3(
        cos(swirlTheta) * rWhirl,
        sin(swirlTheta) * rWhirl * 0.84,
        sin(arc * 3.14159265 + seed * 6.2) * 0.95 - (1.0 - seed) * arc * 0.55
      );
      pos = mix(mix(srcPos, whirlMid, clamp(arc * 1.15, 0.0, 1.0)), dstPos, smoothStepVal(0.45, 0.98, e));
    } else if (uMode < 7.5) {
      float twist = angleSeed + e * 1.65 * curlSign;
      pos += perp * (arc * 0.28 * curlSign * uNarrowScale)
        + vec3(cos(twist) * arc * 0.20 * uNarrowScale, sin(twist) * arc * 0.16, arc * 0.44);
    } else {
      float waveX = sin(srcPos.y * 3.2 + e * 6.283185 + seed * 4.0) * arc * 0.48 * uNarrowScale;
      float waveY = cos(srcPos.x * 2.8 - e * 4.71 + angleSeed) * arc * 0.22;
      pos += vec3(waveX, waveY, arc * (0.36 + seed * 0.26));
    }

    float transitEnergy = clamp(arc * 1.35 + uAmbientMix * 0.6, 0.0, 1.0) * (1.0 - uRestingLock * 0.96);
    pos.x += sin(idleTime * 1.05 + seed * 31.0) * 0.018 * transitEnergy * uTurbulenceStrength;
    pos.y += cos(idleTime * 0.92 + angleSeed * 5.0) * 0.018 * transitEnergy * uTurbulenceStrength;
    pos.z *= (1.0 - uRestingLock * 0.90);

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

    vec3 champagneGlow = vec3(0.86, 0.68, 0.48);
    vec3 blushGlow = vec3(0.80, 0.36, 0.54);
    vec3 celestialBlue = mix(vec3(0.24, 0.42, 0.88), vec3(0.76, 0.86, 0.99), seed);

    vec3 openCol = mix(mix(blushGlow, champagneGlow, lum) * 1.25, vec3(0.98, 0.86, 0.70), 0.52);
    vec3 srcCol = uMode < 0.5 ? mix(openCol, srcColor, 0.25) : srcColor;
    vec3 col = mix(srcCol, dstColor, e);
    float petalTransitBoost = uMode > 1.5 && uMode < 2.5 ? 0.44 : 0.0;
    col = mix(col, mix(blushGlow, champagneGlow, seed), arc * petalTransitBoost);
    col = mix(col, celestialBlue, uCelestialMix * (0.45 + 0.5 * arc));
    col = mix(col, champagneGlow * 1.15, tapFalloff * uDisturbanceEnvelope * 0.22);

    float sparseMask = seed < 0.22 ? (1.0 - smoothStepVal(0.03, 0.22, seed)) : 0.0;
    float formationWeight = clamp(1.0 - uAmbientMix, 0.0, 1.0);
    float visWeight = max(mix(sparseMask, 1.0, formationWeight), uDisturbanceEnvelope * tapFalloff);
    float settledFactor = smoothStepVal(0.82, 1.0, e) * formationWeight;

    // Screen-space coverage calculation: ensures contiguous photographic reconstruction at any viewport/budget
    float screenW = uPhotoScreenHeightPx * max(0.45, uPhotoAspect);
    float areaPx = max(12000.0, screenW * uPhotoScreenHeightPx);
    float pitchCss = sqrt(areaPx / max(4000.0, uActiveCount));
    float adaptiveScale = mix(1.52, 1.88, step(0.5, uRenderStyle) * step(uRenderStyle, 1.5));
    float adaptiveCss = clamp(pitchCss * adaptiveScale, 2.8, 15.0) * mix(0.88, 1.08, sizeScale) * uParticleSize;

    float legacyCss = mix(5.0, 4.3, max(settledFactor, uRestingLock)) * uDensityScale * sizeScale * uParticleSize;
    legacyCss *= mix(1.0, 1.24, uRestingLock);

    float chosenCss = uRenderStyle > 2.5
      ? legacyCss
      : mix(legacyCss * 0.92, adaptiveCss, clamp(max(settledFactor, uRestingLock), 0.0, 1.0));
    chosenCss *= mix(1.0, 1.14, uAmbientMix * sparseMask);
    float tapSizeBoost = 1.0 + tapFalloff * uDisturbanceEnvelope * 0.28;

    outPos = pos;
    outColor = col;
    outCssDiam = chosenCss * tapSizeBoost;

    float baseAlpha = mix(0.88, 0.99, max(settledFactor, uRestingLock)) * visWeight;
    float sharpMask = mix(1.0, 0.0, uSharpOpacity);
    float localRevealAlpha = tapFalloff * clamp(uDisturbanceEnvelope * 1.45, 0.0, 1.0);
    float heartVoid = 1.0 - tapFalloff * clamp(uDisturbanceEnvelope * 0.56, 0.0, 0.56);
    outAlpha = clamp(
      baseAlpha * max(sharpMask * uParticleVisibility * heartVoid, localRevealAlpha),
      0.0,
      0.995
    );
    outSoftness = uRenderStyle > 2.5
      ? mix(mix(0.08, 0.24, settledFactor), 0.32, uRestingLock * (1.0 - tapFalloff))
      : mix(0.14, 0.42, uRestingLock * (1.0 - tapFalloff));
  }
`;

const POINTS_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTargetPos;
  attribute vec3 aColorSrc;
  attribute vec3 aColorDst;
  attribute vec4 aMeta;
  attribute vec2 aFeature;

  ${SHARED_VERTEX_PREAMBLE}

  void main() {
    vec3 outPos;
    vec3 outColor;
    float outAlpha;
    float outSoft;
    float outCssDiam;

    evaluateParticleState(
      position,
      aTargetPos,
      aColorSrc,
      aColorDst,
      aMeta,
      aFeature,
      outPos,
      outColor,
      outAlpha,
      outSoft,
      outCssDiam
    );

    vec4 mvPosition = modelViewMatrix * vec4(outPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = uRestingLock > 0.7
      ? clamp(5.8 / max(1.2, -mvPosition.z), 0.72, 1.38)
      : clamp(6.0 / max(1.2, -mvPosition.z), 0.35, 2.2);
    float ptPx = clamp(outCssDiam * uPixelRatio * depthScale, 1.2, 26.0);
    gl_PointSize = ptPx;

    vColor = outColor;
    vAlpha = outAlpha;
    vSoftness = outSoft;
    vPointPx = ptPx;
    vQuadUv = vec2(0.0);
  }
`;

const INSTANCED_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSrcPos;
  attribute vec3 aTargetPos;
  attribute vec3 aColorSrc;
  attribute vec3 aColorDst;
  attribute vec4 aMeta;
  attribute vec2 aFeature;

  ${SHARED_VERTEX_PREAMBLE}

  void main() {
    vec3 outPos;
    vec3 outColor;
    float outAlpha;
    float outSoft;
    float outCssDiam;

    evaluateParticleState(
      aSrcPos,
      aTargetPos,
      aColorSrc,
      aColorDst,
      aMeta,
      aFeature,
      outPos,
      outColor,
      outAlpha,
      outSoft,
      outCssDiam
    );

    // Orient billboard micro-tile cleanly toward viewer + gentle edge twist
    float rot = aMeta.w * 0.5 + aFeature.x * 0.9 + (1.0 - uRestingLock) * uTime * aMeta.y;
    float cR = cos(rot);
    float sR = sin(rot);
    vec2 localCorner = vec2(
      position.x * cR - position.y * sR,
      position.x * sR + position.y * cR
    );

    // Scale quad in world space proportionally to calculated screen-space particle pitch
    float worldDiam = clamp((outCssDiam / max(180.0, uPhotoScreenHeightPx)) * 2.75, 0.009, 0.055);
    vec3 worldCenter = outPos + vec3(localCorner * vec2(worldDiam, worldDiam * 0.86), 0.0);

    vec4 mvPosition = modelViewMatrix * vec4(worldCenter, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    vColor = outColor;
    vAlpha = outAlpha;
    vSoftness = outSoft;
    vPointPx = outCssDiam * uPixelRatio;
    vQuadUv = uv;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uRenderStyle;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;
  varying float vPointPx;
  varying vec2 vQuadUv;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 uvPos = uRenderStyle > 1.5 && uRenderStyle < 2.5 ? vQuadUv : gl_PointCoord;
    vec2 centered = uvPos - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float disc = 1.0;
    if (uRenderStyle < 0.5) {
      // 0: Adaptive crisp antialiased splat (tight core + clean edge)
      float aa = clamp(1.25 / max(2.2, vPointPx), 0.05, 0.24);
      disc = smoothstep(0.5, 0.5 - aa, dist);
    } else if (uRenderStyle < 1.5) {
      // 1: Weighted Gaussian splat for painterly overlap
      disc = exp(-dot(centered, centered) * 14.0);
    } else if (uRenderStyle < 2.5) {
      // 2: Instanced diamond/silk micro-tile splat
      float dShape = abs(centered.x) * 0.45 + dist * 0.72;
      disc = smoothstep(0.5, 0.34, dShape);
    } else {
      // 3: Legacy Gate 4R soft point falloff (preserved for Lab 01 A/B baseline)
      disc = smoothstep(0.5, vSoftness, dist);
    }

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
 * Dual-mode GPU ParticleEngine supporting Points (`adaptive-splat`, `gaussian-splat`,
 * `legacy-soft`) AND `InstancedMesh` micro-quads sharing identical GPU typed arrays
 * with zero per-frame CPU uploads or buffer allocations.
 */
export class ParticleEngine {
  private readonly root = new THREE.Group();
  private readonly points: THREE.Points;
  private readonly instancedMesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly instancedGeometry: THREE.InstancedBufferGeometry;
  private readonly pointsMaterial: THREE.ShaderMaterial;
  private readonly instancedMaterial: THREE.ShaderMaterial;

  private readonly maxCapacity: number;
  private activeParticleCount: number;
  private renderMode: ParticleRenderMode = 'adaptive-splat';

  private readonly posArray: Float32Array;
  private readonly dstPosArray: Float32Array;
  private readonly colSrcArray: Float32Array;
  private readonly colDstArray: Float32Array;
  private readonly featArray: Float32Array;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly dstPosAttr: THREE.BufferAttribute;
  private readonly colSrcAttr: THREE.BufferAttribute;
  private readonly colDstAttr: THREE.BufferAttribute;
  private readonly featAttr: THREE.BufferAttribute;

  private readonly instSrcAttr: THREE.InstancedBufferAttribute;
  private readonly instDstAttr: THREE.InstancedBufferAttribute;
  private readonly instColSrcAttr: THREE.InstancedBufferAttribute;
  private readonly instColDstAttr: THREE.InstancedBufferAttribute;
  private readonly instFeatAttr: THREE.InstancedBufferAttribute;

  private currentSrcKey = '';
  private currentDstKey = '';
  private instancedDirty = true;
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

    this.posArray = new Float32Array(this.maxCapacity * 3);
    this.dstPosArray = new Float32Array(this.maxCapacity * 3);
    this.colSrcArray = new Float32Array(this.maxCapacity * 3);
    this.colDstArray = new Float32Array(this.maxCapacity * 3);
    this.featArray = new Float32Array(this.maxCapacity * 2);

    this.posAttr = new THREE.BufferAttribute(this.posArray, 3);
    this.dstPosAttr = new THREE.BufferAttribute(this.dstPosArray, 3);
    this.colSrcAttr = new THREE.BufferAttribute(this.colSrcArray, 3);
    this.colDstAttr = new THREE.BufferAttribute(this.colDstArray, 3);
    this.featAttr = new THREE.BufferAttribute(this.featArray, 2);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aTargetPos', this.dstPosAttr);
    this.geometry.setAttribute('aColorSrc', this.colSrcAttr);
    this.geometry.setAttribute('aColorDst', this.colDstAttr);
    this.geometry.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    this.geometry.setAttribute('aFeature', this.featAttr);

    const sharedUniforms = {
      uTime: { value: 0 },
      uLocalT: { value: 0 },
      uMode: { value: 0 },
      uPixelRatio: { value: 1 },
      uMotionScale: { value: 1 },
      uParticleSize: { value: 1 },
      uDensityScale: { value: 1 },
      uRenderStyle: { value: 0 },
      uPhotoScreenHeightPx: { value: 480 },
      uPhotoAspect: { value: 0.75 },
      uActiveCount: { value: this.activeParticleCount },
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
    };

    this.pointsMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: sharedUniforms,
      vertexShader: POINTS_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
    });

    this.points = new THREE.Points(this.geometry, this.pointsMaterial);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;

    // Shared InstancedMesh geometry referencing the EXACT same typed arrays
    const quadBase = new THREE.PlaneGeometry(1, 1);
    this.instancedGeometry = new THREE.InstancedBufferGeometry();
    this.instancedGeometry.index = quadBase.index;
    this.instancedGeometry.attributes.position = quadBase.attributes.position;
    this.instancedGeometry.attributes.uv = quadBase.attributes.uv;

    this.instSrcAttr = new THREE.InstancedBufferAttribute(this.posArray, 3);
    this.instDstAttr = new THREE.InstancedBufferAttribute(this.dstPosArray, 3);
    this.instColSrcAttr = new THREE.InstancedBufferAttribute(this.colSrcArray, 3);
    this.instColDstAttr = new THREE.InstancedBufferAttribute(this.colDstArray, 3);
    this.instFeatAttr = new THREE.InstancedBufferAttribute(this.featArray, 2);

    this.instancedGeometry.setAttribute('aSrcPos', this.instSrcAttr);
    this.instancedGeometry.setAttribute('aTargetPos', this.instDstAttr);
    this.instancedGeometry.setAttribute('aColorSrc', this.instColSrcAttr);
    this.instancedGeometry.setAttribute('aColorDst', this.instColDstAttr);
    this.instancedGeometry.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
    this.instancedGeometry.setAttribute('aFeature', this.instFeatAttr);

    this.instancedMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: sharedUniforms,
      vertexShader: INSTANCED_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
    });

    this.instancedMesh = new THREE.InstancedMesh(
      this.instancedGeometry,
      this.instancedMaterial,
      this.maxCapacity,
    );
    this.instancedMesh.frustumCulled = false;
    this.instancedMesh.renderOrder = 2;
    this.instancedMesh.visible = false;

    this.root.add(this.points, this.instancedMesh);

    this.ensureFormationPair(initialSource, initialDest, true);
    this.setActiveParticleCount(this.activeParticleCount);
    this.setRenderMode('adaptive-splat');
  }

  public getObject(): THREE.Object3D {
    return this.root;
  }

  public getParticleCount(): number {
    return this.activeParticleCount;
  }

  public getCapacity(): number {
    return this.maxCapacity;
  }

  public getRenderMode(): ParticleRenderMode {
    return this.renderMode;
  }

  public setRenderMode(mode: ParticleRenderMode): void {
    this.renderMode = mode;
    const isInstanced = mode === 'instanced-quad';
    this.points.visible = !isInstanced;
    this.instancedMesh.visible = isInstanced;
    this.pointsMaterial.uniforms.uRenderStyle.value = RENDER_STYLE_CODE[mode];
    if (isInstanced && this.instancedDirty) {
      this.syncInstancedAttributes();
    }
  }

  private syncInstancedAttributes(): void {
    this.instSrcAttr.needsUpdate = true;
    this.instDstAttr.needsUpdate = true;
    this.instColSrcAttr.needsUpdate = true;
    this.instColDstAttr.needsUpdate = true;
    this.instFeatAttr.needsUpdate = true;
    this.instancedDirty = false;
  }

  /**
   * O(1) GPU draw-range / instanceCount quality scaling without rebuilding WebGL VAOs.
   */
  public setActiveParticleCount(count: number): void {
    const safe = Math.max(1, Math.min(this.maxCapacity, Math.floor(count)));
    this.activeParticleCount = safe;
    this.geometry.setDrawRange(0, safe);
    this.instancedMesh.count = safe;
    this.instancedGeometry.instanceCount = safe;
  }

  public ensureFormationPair(
    src: ParticleFormationBuffer,
    dst: ParticleFormationBuffer,
    force = false,
  ): void {
    if (this.disposed) return;

    const isInstanced = this.renderMode === 'instanced-quad';

    if (force || src.key !== this.currentSrcKey) {
      const n3 = Math.min(this.maxCapacity, src.particleCount) * 3;
      this.posArray.set(src.positions.subarray(0, n3));
      this.colSrcArray.set(src.colors.subarray(0, n3));
      this.posAttr.needsUpdate = true;
      this.colSrcAttr.needsUpdate = true;

      if (src.features) {
        const n2 = Math.min(this.maxCapacity, src.particleCount) * 2;
        this.featArray.set(src.features.subarray(0, n2));
        this.featAttr.needsUpdate = true;
      }
      if (isInstanced) {
        this.instSrcAttr.needsUpdate = true;
        this.instColSrcAttr.needsUpdate = true;
        this.instFeatAttr.needsUpdate = true;
      } else {
        this.instancedDirty = true;
      }
      this.currentSrcKey = src.key;
    }

    if (force || dst.key !== this.currentDstKey) {
      const n3 = Math.min(this.maxCapacity, dst.particleCount) * 3;
      this.dstPosArray.set(dst.positions.subarray(0, n3));
      this.colDstArray.set(dst.colors.subarray(0, n3));
      this.dstPosAttr.needsUpdate = true;
      this.colDstAttr.needsUpdate = true;
      if (isInstanced) {
        this.instDstAttr.needsUpdate = true;
        this.instColDstAttr.needsUpdate = true;
      } else {
        this.instancedDirty = true;
      }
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
    photoScreenHeightPx?: number;
    photoAspect?: number;
    particleSizeScale?: number;
    tapWorldPos: THREE.Vector3;
    disturbanceEnvelope: number;
    tuning: Gate2TuningParams;
  }): void {
    if (this.disposed) return;

    const u = this.pointsMaterial.uniforms;
    u.uTime.value = params.elapsedSeconds;
    u.uLocalT.value = clamp01(params.localT);
    u.uMode.value = MODE_CODE[params.mode];
    u.uPixelRatio.value = params.pixelRatio;
    u.uMotionScale.value = params.reducedMotion ? 0.12 : 1.0;
    u.uParticleSize.value =
      params.tuning.particleSize * (params.particleSizeScale ?? 1.0);
    u.uDensityScale.value = Math.sqrt(16000 / Math.max(8000, this.activeParticleCount));
    u.uPhotoScreenHeightPx.value = Math.max(160, params.photoScreenHeightPx ?? 480);
    u.uPhotoAspect.value = Math.max(0.45, params.photoAspect ?? 0.75);
    u.uActiveCount.value = this.activeParticleCount;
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
    this.instancedGeometry.dispose();
    this.pointsMaterial.dispose();
    this.instancedMaterial.dispose();
  }
}
