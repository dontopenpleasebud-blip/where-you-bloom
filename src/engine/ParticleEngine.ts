import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { SampledFlowerTargets } from './botanical/FlowerFormationSampler.ts';
import type { Gate2TuningParams, SampledPhotoData } from './types.ts';

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTargetB;
  attribute vec3 aTargetFlower;
  attribute vec3 aTargetCelestial;
  attribute vec3 aColorA;
  attribute vec3 aColorB;
  attribute vec3 aColorFlower;
  attribute vec4 aMeta;    // x: seed01, y: curlSign, z: sizeScale, w: angleSeed
  attribute vec2 aFeature; // x: edgeDetail, y: luminance

  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform float uParticleSize;
  uniform float uDensityScale;
  uniform float uTurbulenceStrength;
  uniform float uVortexStrength;
  uniform float uSharpOpacity;
  uniform float uFlowerOpacity;
  uniform float uParticleVisibility;
  uniform float uCelestialShift;
  uniform float uNarrowScale;
  uniform vec3 uTapWorldPos;
  uniform float uDisturbanceRadius;
  uniform float uDisturbanceStrength;
  uniform float uDisturbanceEnvelope;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  }

  float smoothStepVal(float e0, float e1, float x) {
    float t = clamp((x - e0) / max(0.0001, e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);
    float seed = aMeta.x;
    float curlSign = aMeta.y;
    float sizeScale = aMeta.z;
    float angleSeed = aMeta.w;
    float edgeDetail = aFeature.x;
    float lum = aFeature.y;

    float idleTime = uTime * uMotionScale;

    // Sparse luminous selector: decouple raw 64k count from visual density in open air
    float openStarMask = seed < 0.24 ? (1.0 - smoothStepVal(0.03, 0.24, seed)) : 0.0;
    float pollenMask = seed < 0.14 ? (1.0 - smoothStepVal(0.02, 0.14, seed)) : 0.0;

    // 1. Midnight Awakening Nucleus (p = 0.00 -> 0.05): airy focused jewel cluster
    float ambTheta = angleSeed + idleTime * (0.09 + seed * 0.06);
    float ambR = (0.12 + pow(fract(seed * 7.13 + angleSeed * 0.11), 0.78) * 1.18) * uNarrowScale;
    vec3 ambientPos = vec3(
      cos(ambTheta) * ambR,
      sin(ambTheta) * ambR * 0.80 + 0.06 + sin(idleTime * 0.35 + seed * 12.0) * 0.09,
      (fract(seed * 13.37) - 0.5) * 1.5 + cos(idleTime * 0.25 + angleSeed) * 0.16
    );

    // 2. Awakening -> Photo A Reconstruction (0.02 -> 0.105)
    float startA = 0.02 + ((1.0 - edgeDetail) * 0.18 + seed * 0.32) * 0.04;
    float tA = clamp((p - startA) / (0.105 - startA), 0.0, 1.0);
    float eA = easeInOutCubic(tA);
    vec3 chordA = position - ambientPos;
    vec3 perpA = normalize(cross(chordA + vec3(0.001, 0.002, 0.003), vec3(0.0, 0.0, 1.0)) + vec3(0.0001));
    float arcA = sin(eA * 3.14159265);
    vec3 posA = mix(ambientPos, position, eA)
      + perpA * (arcA * 0.32 * curlSign * uNarrowScale)
      + vec3(0.0, arcA * 0.14 * (seed - 0.5), arcA * (0.48 + seed * 0.35));

    // 3. Photo A Disintegration -> Curved 3D Botanical Stream (0.215 -> 0.33)
    float radialA = clamp(length(position.xy) / 2.0, 0.0, 1.0);
    float peelA = (1.0 - radialA) * 0.45 + seed * 0.55;
    float startOutA = 0.215 + (1.0 - peelA) * 0.028;
    float tOutA = clamp((p - startOutA) / (0.33 - startOutA), 0.0, 1.0);
    float eOutA = easeInOutCubic(tOutA);

    float flowAngle = angleSeed * 1.6 + seed * 4.5 + p * 4.2 + idleTime * 0.24;
    float flowRadius = (0.35 + pow(seed, 0.65) * 1.45) * uNarrowScale;
    vec3 flowPos = vec3(
      cos(flowAngle) * flowRadius,
      sin(flowAngle) * flowRadius * 0.68 + 0.14 + curlSign * 0.22,
      sin(flowAngle * 1.3 + seed * 6.0) * 0.85
    );
    float arcOutA = sin(eOutA * 3.14159265);
    vec3 posToFlow = mix(posA, flowPos, eOutA)
      + vec3(-sin(angleSeed) * arcOutA * 0.28 * uNarrowScale, cos(angleSeed) * arcOutA * 0.26, arcOutA * 0.42 * curlSign);

    // 4. Botanical Flow -> Layered 3D Rosebud Surfaces (0.295 -> 0.415)
    float startBud = 0.295 + seed * 0.035;
    float tBud = clamp((p - startBud) / (0.415 - startBud), 0.0, 1.0);
    float eBud = easeInOutCubic(tBud);
    vec3 chordBud = aTargetFlower - flowPos;
    vec3 perpBud = normalize(cross(chordBud + vec3(0.002, 0.001, 0.002), vec3(0.0, 1.0, 0.0)) + vec3(0.0001));
    float arcBud = sin(eBud * 3.14159265);
    vec3 posToBud = mix(posToFlow, aTargetFlower, eBud)
      + perpBud * (arcBud * 0.28 * curlSign * uNarrowScale)
      + vec3(0.0, arcBud * 0.16, arcBud * 0.26);

    // 5. Living Rose -> Detached Petal Emission + Celestial Vortex (0.74 -> 0.88)
    float startDetached = 0.74 + seed * 0.04;
    float tDetached = clamp((p - startDetached) / (0.815 - startDetached), 0.0, 1.0);
    float eInDetached = easeInOutCubic(tDetached);

    // Subtle rising pollen swirl around solid living rose (0.43 -> 0.76)
    float driftRosePhase = idleTime * (0.28 + seed * 0.22) + angleSeed;
    vec3 rosePollenOffset = vec3(
      cos(driftRosePhase) * (0.55 + seed * 0.85) * uNarrowScale,
      sin(driftRosePhase * 0.7 + seed * 9.0) * 0.65 + 0.18,
      sin(driftRosePhase) * 0.72
    ) * (1.0 - eInDetached);

    vec3 petalAnchor = vec3(
      aTargetCelestial.x * mix(1.0, uNarrowScale, 0.55),
      aTargetCelestial.y,
      aTargetCelestial.z
    );

    float startCel = 0.81 + seed * 0.03;
    float tCel = clamp((p - startCel) / (0.895 - startCel), 0.0, 1.0);
    float eCel = easeInOutCubic(tCel);

    float celArm = mod(floor(angleSeed * 19.0), 3.0);
    float rCelBase = (0.18 + pow(seed, 0.68) * 1.55) * uNarrowScale;
    float celTheta = celArm * 2.094395
      + rCelBase * 1.9 * uVortexStrength
      + (p - 0.84) * 5.2 * uVortexStrength
      + idleTime * 0.30;
    vec3 celestialVortex = vec3(
      cos(celTheta) * rCelBase,
      sin(celTheta) * rCelBase * 0.68 + 0.12 + curlSign * 0.18 * sin(rCelBase * 2.0),
      sin(rCelBase * 1.4 - celTheta * 0.6) * 1.05 + (fract(seed * 17.1) - 0.5) * 1.15
    );

    float arcToCel = sin(eCel * 3.14159265);
    vec3 posDetachedOrCel = mix(posToBud, petalAnchor, eInDetached);
    vec3 posToCel = mix(posDetachedOrCel, celestialVortex, eCel)
      + vec3(cos(angleSeed) * arcToCel * 0.25 * uNarrowScale, sin(angleSeed) * arcToCel * 0.22, arcToCel * 0.35);

    // 6. Celestial Vortex -> Photo B Reconstruction (0.880 -> 0.955) with organic spiral twist
    float photoBStagger = fract(seed * 7.13 + edgeDetail * 0.37) * 0.038;
    float startInB = 0.880 + photoBStagger;
    float tInB = clamp((p - startInB) / (0.955 - startInB), 0.0, 1.0);
    float eInB = easeInOutCubic(tInB);
    float arcInB = sin(eInB * 3.14159265);
    float twistAngle = angleSeed + eInB * 2.6 * curlSign + seed * 4.2;
    vec3 spiralOffsetB = vec3(
      cos(twistAngle) * arcInB * 0.34 * uNarrowScale,
      sin(twistAngle * 1.2) * arcInB * 0.28,
      arcInB * (0.36 + seed * 0.24)
    );
    vec3 posFinal = mix(posToCel, aTargetB, eInB) + spiralOffsetB;

    float rosePollenWeight = smoothStepVal(0.43, 0.47, p) * (1.0 - smoothStepVal(0.76, 0.82, p));
    posFinal += rosePollenOffset * rosePollenWeight;

    // Gentle organic turbulence during non-resting transit phases
    float transitMix = clamp(
      sin(eA * 3.14159) + sin(eOutA * 3.14159) + sin(eBud * 3.14159) + sin(eCel * 3.14159) + sin(eInB * 3.14159),
      0.0,
      1.0
    );
    posFinal.x += sin(idleTime * 1.1 + seed * 31.0) * 0.022 * transitMix * uTurbulenceStrength;
    posFinal.y += cos(idleTime * 0.95 + angleSeed * 5.0) * 0.022 * transitMix * uTurbulenceStrength;

    // 7. Deliberate stationary tap disturbance (additive, localized, world-projected)
    float tapFalloff = 0.0;
    if (uDisturbanceEnvelope > 0.001) {
      vec2 tapDelta = posFinal.xy - uTapWorldPos.xy;
      float tapDist = length(tapDelta);
      tapFalloff = smoothstep(uDisturbanceRadius, 0.0, tapDist);
      float env = uDisturbanceEnvelope * uDisturbanceStrength * mix(0.24, 1.0, uMotionScale);
      vec2 radDir = tapDist > 0.0005 ? tapDelta / tapDist : vec2(cos(angleSeed), sin(angleSeed));
      vec2 tanDir = vec2(-radDir.y, radDir.x) * curlSign;
      posFinal.xy += (radDir * 0.56 + tanDir * 0.34) * tapFalloff * env * (0.68 + seed * 0.55);
      posFinal.z += tapFalloff * env * (0.48 + 0.3 * sin(tapDist * 7.0 - idleTime * 4.5));
    }

    // 8. Synchronized linear-space colors across chapters
    vec3 champagneGlow = vec3(0.84, 0.64, 0.45);
    vec3 blushGlow = vec3(0.78, 0.35, 0.52);
    vec3 celestialBlue = mix(vec3(0.24, 0.42, 0.88), vec3(0.76, 0.86, 0.99), seed);

    float openBlend = 1.0 - smoothStepVal(0.02, 0.08, p);
    vec3 col = mix(mix(blushGlow, champagneGlow, lum) * 1.35, aColorA, tA);
    col = mix(col, vec3(0.98, 0.86, 0.70), openBlend * openStarMask * 0.6);
    vec3 flowCol = mix(aColorA, mix(blushGlow, champagneGlow, 0.5), 0.55);
    col = mix(col, flowCol, eOutA * (1.0 - eBud));
    col = mix(col, aColorFlower, eBud);
    col = mix(col, mix(aColorFlower, celestialBlue, 0.55 + 0.45 * seed), uCelestialShift);
    col = mix(col, aColorB, eInB);
    col = mix(col, champagneGlow * 1.15, tapFalloff * uDisturbanceEnvelope * 0.25);

    vColor = col;

    vec4 mvPosition = modelViewMatrix * vec4(posFinal, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float photoFormFactor = max(
      smoothStepVal(0.05, 0.11, p) * (1.0 - smoothStepVal(0.21, 0.28, p)),
      smoothStepVal(0.90, 0.96, p)
    );
    float budFormFactor = smoothStepVal(0.31, 0.405, p) * (1.0 - smoothStepVal(0.415, 0.448, p));
    float flowBurstFactor = smoothStepVal(0.215, 0.30, p) * (1.0 - smoothStepVal(0.41, 0.448, p));
    float celBurstFactor = smoothStepVal(0.76, 0.85, p) * (1.0 - smoothStepVal(0.93, 0.96, p));

    float activeWeight = clamp(
      max(
        max(photoFormFactor, budFormFactor),
        max(flowBurstFactor * 0.72, celBurstFactor * 0.62)
      ),
      0.0,
      1.0
    );

    float sparseFactor = mix(mix(pollenMask, openStarMask, openBlend), 1.0, activeWeight);
    sparseFactor = max(sparseFactor, uDisturbanceEnvelope * tapFalloff);

    float basePx = mix(5.2, 3.6, photoFormFactor) * uDensityScale * sizeScale * uParticleSize;
    basePx *= mix(0.92, 1.12, openBlend * openStarMask);
    float depthScale = clamp(6.0 / max(1.2, -mvPosition.z), 0.35, 2.2);
    float tapSizeBoost = 1.0 + tapFalloff * uDisturbanceEnvelope * 0.45;
    gl_PointSize = clamp(basePx * uPixelRatio * depthScale * tapSizeBoost, 1.1, 24.0);

    float baseAlpha = mix(0.86, 0.96, photoFormFactor) * sparseFactor;
    float sharpMask = mix(1.0, 0.0, uSharpOpacity);
    float roseSurfaceMask = mix(1.0, 0.16, uFlowerOpacity * (1.0 - smoothStepVal(0.75, 0.83, p)));
    float localRevealAlpha = tapFalloff * clamp(uDisturbanceEnvelope * 1.45, 0.0, 1.0);

    vAlpha = clamp(
      baseAlpha * max(sharpMask * roseSurfaceMask, localRevealAlpha) * mix(uParticleVisibility, 1.0, max(localRevealAlpha, celBurstFactor)),
      0.0,
      0.98
    );
    vSoftness = mix(0.07, 0.24, photoFormFactor * (1.0 - localRevealAlpha));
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
 * GPU-driven BufferGeometry + GLSL particle engine driving the reversible Gate 3B
 * sequence: Midnight nucleus -> Photo A -> Botanical flow -> Living rosebud ->
 * Detached petal emission & Celestial vortex -> Photo B, with localized tap scatter.
 */
export class ParticleEngine {
  private readonly points: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private particleCount = 0;
  private disposed = false;

  constructor(
    photoA: SampledPhotoData,
    photoB: SampledPhotoData,
    flowerTargets: SampledFlowerTargets,
  ) {
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uPixelRatio: { value: 1 },
        uMotionScale: { value: 1 },
        uParticleSize: { value: 1 },
        uDensityScale: { value: 1 },
        uTurbulenceStrength: { value: 1 },
        uVortexStrength: { value: 1 },
        uSharpOpacity: { value: 0 },
        uFlowerOpacity: { value: 0 },
        uParticleVisibility: { value: 1 },
        uCelestialShift: { value: 0 },
        uNarrowScale: { value: 1 },
        uTapWorldPos: { value: new THREE.Vector3(0, 0, 0) },
        uDisturbanceRadius: { value: 0.78 },
        uDisturbanceStrength: { value: 1 },
        uDisturbanceEnvelope: { value: 0 },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
    });

    this.geometry = this.buildGeometry(photoA, photoB, flowerTargets);
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  public getObject(): THREE.Points {
    return this.points;
  }

  public getParticleCount(): number {
    return this.particleCount;
  }

  public setTargets(
    photoA: SampledPhotoData,
    photoB: SampledPhotoData,
    flowerTargets: SampledFlowerTargets,
  ): void {
    if (this.disposed) return;
    const nextGeom = this.buildGeometry(photoA, photoB, flowerTargets);
    this.points.geometry = nextGeom;
    this.geometry.dispose();
    this.geometry = nextGeom;
  }

  public update(params: {
    visualProgress: number;
    elapsedSeconds: number;
    pixelRatio: number;
    aspect: number;
    reducedMotion: boolean;
    sharpOpacity: number;
    flowerOpacity: number;
    particleVisibility: number;
    celestialShift: number;
    tapWorldPos: THREE.Vector3;
    disturbanceEnvelope: number;
    tuning: Gate2TuningParams;
  }): void {
    if (this.disposed) return;

    const u = this.material.uniforms;
    u.uTime.value = params.elapsedSeconds;
    u.uProgress.value = clamp01(params.visualProgress);
    u.uPixelRatio.value = params.pixelRatio;
    u.uMotionScale.value = params.reducedMotion ? 0.12 : 1.0;
    u.uParticleSize.value = params.tuning.particleSize;
    u.uDensityScale.value = Math.sqrt(16000 / Math.max(8000, this.particleCount));
    u.uTurbulenceStrength.value = params.tuning.turbulenceStrength;
    u.uVortexStrength.value = params.tuning.vortexStrength;
    u.uSharpOpacity.value = clamp01(params.sharpOpacity);
    u.uFlowerOpacity.value = clamp01(params.flowerOpacity);
    u.uParticleVisibility.value = clamp01(params.particleVisibility);
    u.uCelestialShift.value = clamp01(params.celestialShift);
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

  private buildGeometry(
    photoA: SampledPhotoData,
    photoB: SampledPhotoData,
    flowerTargets: SampledFlowerTargets,
  ): THREE.BufferGeometry {
    const count = Math.min(
      photoA.particleCount,
      photoB.particleCount,
      flowerTargets.particleCount,
    );
    this.particleCount = count;

    const meta = new Float32Array(count * 4);
    const rand = createSeededRandom(73019);

    for (let i = 0; i < count; i++) {
      const i4 = i * 4;
      meta[i4] = rand();
      meta[i4 + 1] = rand() < 0.5 ? -1 : 1;
      meta[i4 + 2] = 0.72 + rand() * 0.56;
      meta[i4 + 3] = rand() * Math.PI * 2;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      'position',
      new THREE.BufferAttribute(photoA.positions.subarray(0, count * 3), 3),
    );
    geom.setAttribute(
      'aTargetB',
      new THREE.BufferAttribute(photoB.positions.subarray(0, count * 3), 3),
    );
    geom.setAttribute(
      'aTargetFlower',
      new THREE.BufferAttribute(flowerTargets.positions.subarray(0, count * 3), 3),
    );
    geom.setAttribute(
      'aTargetCelestial',
      new THREE.BufferAttribute(flowerTargets.detachedPositions.subarray(0, count * 3), 3),
    );
    geom.setAttribute(
      'aColorA',
      new THREE.BufferAttribute(photoA.colors.subarray(0, count * 3), 3),
    );
    geom.setAttribute(
      'aColorB',
      new THREE.BufferAttribute(photoB.colors.subarray(0, count * 3), 3),
    );
    geom.setAttribute(
      'aColorFlower',
      new THREE.BufferAttribute(flowerTargets.colors.subarray(0, count * 3), 3),
    );
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    geom.setAttribute(
      'aFeature',
      new THREE.BufferAttribute(photoA.features.subarray(0, count * 2), 2),
    );

    return geom;
  }
}
