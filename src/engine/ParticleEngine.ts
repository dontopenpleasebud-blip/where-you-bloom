import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { Gate2TuningParams, SampledPhotoData } from './types.ts';

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTargetB;
  attribute vec3 aTargetC;
  attribute vec3 aColorA;
  attribute vec3 aColorB;
  attribute vec3 aColorC;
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

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);
    float seed = aMeta.x;
    float curlSign = aMeta.y;
    float sizeScale = aMeta.z;
    float angleSeed = aMeta.w;
    float edgeDetail = aFeature.x;
    float lum = aFeature.y;

    float idleTime = uTime * uMotionScale;

    // 1. Ambient Opening Cloud (p = 0.00 -> 0.08): lush 3D spatial field
    float ambTheta = angleSeed + idleTime * (0.07 + seed * 0.06);
    float ambRadial = 0.42 + pow(fract(seed * 7.13 + angleSeed * 0.11), 0.58) * 2.75;
    float ambTiltY = sin(angleSeed * 2.0 + seed * 6.28318) * 0.36;
    vec3 ambientPos = vec3(
      cos(ambTheta) * ambRadial,
      sin(ambTheta) * ambRadial * 0.68 + ambTiltY + sin(idleTime * 0.32 + seed * 12.0) * 0.14,
      (fract(seed * 13.37) - 0.5) * 3.4 + cos(idleTime * 0.24 + angleSeed) * 0.25
    );

    // 2. Curved Bezier + Spiral arrival into Photo A (0.04 -> 0.205)
    float staggerA = (1.0 - edgeDetail) * 0.18 + seed * 0.32;
    float startA = 0.04 + staggerA * 0.09;
    float tA = clamp((p - startA) / (0.205 - startA), 0.0, 1.0);
    float eA = easeInOutCubic(tA);
    vec3 chordA = position - ambientPos;
    vec3 perpA = normalize(cross(chordA + vec3(0.001, 0.002, 0.003), vec3(0.0, 0.0, 1.0)) + vec3(0.0001));
    float arcA = sin(eA * 3.14159265);
    vec3 posA = mix(ambientPos, position, eA)
      + perpA * (arcA * 0.38 * curlSign)
      + vec3(0.0, arcA * 0.18 * (seed - 0.5), arcA * (0.58 + seed * 0.45));

    // 3. Disintegration of Photo A -> 3D Particle Vortex (0.338 -> 0.485)
    float radialA = clamp(length(position.xy) / 2.1, 0.0, 1.0);
    float peelA = (1.0 - radialA) * 0.45 + seed * 0.55;
    float startOutA = 0.338 + (1.0 - peelA) * 0.035;
    float tOutA = clamp((p - startOutA) / (0.485 - startOutA), 0.0, 1.0);
    float eOutA = easeInOutCubic(tOutA);

    float armIndex = mod(floor(angleSeed * 19.0), 3.0);
    float rBase = 0.20 + pow(seed, 0.72) * 2.35;
    float armSpread = (fract(seed * 29.3 + angleSeed * 3.1) - 0.5) * (0.34 + rBase * 0.34);
    float rVortex = max(0.08, rBase + armSpread * 0.48);
    float helixTheta = armIndex * 2.094395
      + rBase * 1.95 * uVortexStrength
      + armSpread * 0.58
      + (p - 0.51) * 5.6 * uVortexStrength
      + idleTime * 0.32 * uVortexStrength;
    float vortexZ = sin(rVortex * 1.35 - helixTheta * 0.55) * 1.42 + (fract(seed * 17.1) - 0.5) * 2.1;
    vec3 vortexPos = vec3(
      cos(helixTheta) * rVortex,
      sin(helixTheta) * rVortex * 0.72 + curlSign * 0.24 * sin(rVortex * 1.8) + armSpread * 0.22,
      vortexZ
    );

    // Curved swirl between Photo A and 3D Vortex
    float arcOutA = sin(eOutA * 3.14159265);
    vec3 posToVortex = mix(posA, vortexPos, eOutA)
      + vec3(-sin(angleSeed) * arcOutA * 0.42, cos(angleSeed) * arcOutA * 0.42, arcOutA * 0.48 * curlSign);

    // 4. 3D Vortex -> Photo B Reconstruction (0.525 -> 0.692)
    float startInB = 0.525 + seed * 0.055;
    float tInB = clamp((p - startInB) / (0.692 - startInB), 0.0, 1.0);
    float eInB = easeInOutCubic(tInB);
    float arcInB = sin(eInB * 3.14159265);
    vec3 chordB = aTargetB - vortexPos;
    vec3 perpB = normalize(cross(chordB + vec3(0.002, 0.001, 0.002), vec3(0.0, 0.0, 1.0)) + vec3(0.0001));
    vec3 posToB = mix(posToVortex, aTargetB, eInB)
      + perpB * (arcInB * 0.34 * curlSign)
      + vec3(0.0, 0.0, arcInB * 0.38);

    // 5. Photo B -> Radiant Stream Drift -> Photo C (0.810 -> 0.928)
    float startOutB = 0.810 + (1.0 - radialA) * 0.02 + seed * 0.02;
    float tOutB = clamp((p - startOutB) / (0.880 - startOutB), 0.0, 1.0);
    float eOutB = easeInOutCubic(tOutB);
    float startInC = 0.855 + (1.0 - edgeDetail) * 0.02 + seed * 0.02;
    float tInC = clamp((p - startInC) / (0.928 - startInC), 0.0, 1.0);
    float eInC = easeInOutCubic(tInC);

    float wavePhase = seed * 6.28318 + p * 7.5 + idleTime * 0.55;
    vec3 streamPos = vec3(
      mix(aTargetB.x, aTargetC.x, 0.5) + sin(wavePhase) * (0.95 + 0.55 * uTurbulenceStrength),
      mix(aTargetB.y, aTargetC.y, 0.5) + cos(wavePhase * 0.7 + curlSign) * 0.55 + 0.38 * uTurbulenceStrength,
      (seed - 0.5) * 2.2 + sin(wavePhase * 0.9) * 0.85
    );

    vec3 posStream = mix(posToB, streamPos, eOutB);
    float arcInC = sin(eInC * 3.14159265);
    vec3 posFinal = mix(posStream, aTargetC, eInC)
      + vec3(cos(angleSeed) * arcInC * 0.34, sin(angleSeed) * arcInC * 0.28, arcInC * 0.52);

    // Subtle organic turbulence during non-resting transit phases only
    float transitMix = clamp(
      (1.0 - eOutA) * smoothstep(0.0, 0.18, 1.0 - tA)
      + sin(eOutA * 3.14159)
      + sin(eInB * 3.14159)
      + sin(eOutB * 3.14159)
      + sin(eInC * 3.14159),
      0.0,
      1.0
    );
    posFinal.x += sin(idleTime * 1.1 + seed * 31.0) * 0.028 * transitMix * uTurbulenceStrength;
    posFinal.y += cos(idleTime * 0.95 + angleSeed * 5.0) * 0.028 * transitMix * uTurbulenceStrength;

    // 6. Deliberate stationary tap disturbance (additive, localized, world-projected)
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

    // 7. Linear-space Color Morph across A -> Vortex -> B -> Drift -> C
    vec3 champagneGlow = vec3(0.76, 0.55, 0.38);
    vec3 blushGlow = vec3(0.68, 0.34, 0.46);
    vec3 colVortexTint = mix(blushGlow, champagneGlow, lum);

    vec3 col = mix(mix(colVortexTint, aColorA, smoothstep(0.02, 0.19, p)), aColorA, tA);
    col = mix(col, mix(aColorA, colVortexTint, 0.42), eOutA * (1.0 - eInB));
    col = mix(col, aColorB, eInB);
    col = mix(col, mix(aColorB, colVortexTint, 0.36), eOutB * (1.0 - eInC));
    col = mix(col, aColorC, eInC);
    col = mix(col, champagneGlow * 1.15, tapFalloff * uDisturbanceEnvelope * 0.25);

    vColor = col;

    vec4 mvPosition = modelViewMatrix * vec4(posFinal, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Perspective-aware point size: tighter when aligned with portrait, softer when dispersed
    float restingFactor = max(
      smoothstep(0.18, 0.22, p) * (1.0 - smoothstep(0.33, 0.36, p)),
      max(
        smoothstep(0.68, 0.71, p) * (1.0 - smoothstep(0.8, 0.82, p)),
        smoothstep(0.92, 0.94, p)
      )
    );
    float basePx = mix(5.6, 3.7, restingFactor) * uDensityScale * sizeScale * uParticleSize;
    float depthScale = clamp(6.0 / max(1.2, -mvPosition.z), 0.35, 2.2);
    float tapSizeBoost = 1.0 + tapFalloff * uDisturbanceEnvelope * 0.45;
    gl_PointSize = clamp(basePx * uPixelRatio * depthScale * tapSizeBoost, 1.15, 26.0);

    // Seamless crossfade: fade particles cleanly as sharp portrait fades in,
    // EXCEPT inside the localized tap disturbance reveal window.
    float baseAlpha = mix(0.86, 0.96, restingFactor);
    float handoffAlpha = mix(1.0, 0.0, uSharpOpacity);
    float localRevealAlpha = tapFalloff * clamp(uDisturbanceEnvelope * 1.45, 0.0, 1.0);
    vAlpha = baseAlpha * max(handoffAlpha, localRevealAlpha);
    vSoftness = mix(0.06, 0.24, restingFactor * (1.0 - localRevealAlpha));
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
 * GPU-driven BufferGeometry + GLSL particle engine supporting deterministic
 * reversible morphs across 3 photographic formations, a 3D helical vortex,
 * and localized additive tap disturbances without per-frame CPU particle updates.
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
    photoC: SampledPhotoData,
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
        uTapWorldPos: { value: new THREE.Vector3(0, 0, 0) },
        uDisturbanceRadius: { value: 0.78 },
        uDisturbanceStrength: { value: 1 },
        uDisturbanceEnvelope: { value: 0 },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
    });

    this.geometry = this.buildGeometry(photoA, photoB, photoC);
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
    photoC: SampledPhotoData,
  ): void {
    if (this.disposed) return;
    const nextGeom = this.buildGeometry(photoA, photoB, photoC);
    this.points.geometry = nextGeom;
    this.geometry.dispose();
    this.geometry = nextGeom;
  }

  public update(params: {
    visualProgress: number;
    elapsedSeconds: number;
    pixelRatio: number;
    reducedMotion: boolean;
    sharpOpacity: number;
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
    photoC: SampledPhotoData,
  ): THREE.BufferGeometry {
    const count = Math.min(
      photoA.particleCount,
      photoB.particleCount,
      photoC.particleCount,
    );
    this.particleCount = count;

    const meta = new Float32Array(count * 4);
    const rand = createSeededRandom(73019);

    for (let i = 0; i < count; i++) {
      const i4 = i * 4;
      meta[i4] = rand();
      meta[i4 + 1] = rand() < 0.5 ? -1 : 1;
      meta[i4 + 2] = 0.74 + rand() * 0.58;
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
      'aTargetC',
      new THREE.BufferAttribute(photoC.positions.subarray(0, count * 3), 3),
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
      'aColorC',
      new THREE.BufferAttribute(photoC.colors.subarray(0, count * 3), 3),
    );
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    geom.setAttribute(
      'aFeature',
      new THREE.BufferAttribute(photoA.features.subarray(0, count * 2), 2),
    );

    return geom;
  }
}
