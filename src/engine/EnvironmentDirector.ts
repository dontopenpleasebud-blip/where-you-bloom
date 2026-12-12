import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type {
  Gate2TuningParams,
  PhotoPalette,
  QualityPresetConfig,
} from './types.ts';

const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGlowColor;
  uniform float uTime;
  uniform float uProgress;
  uniform float uMotionScale;
  uniform float uHaloIntensity;
  uniform float uTapStrength;

  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elevation = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    float driftPhase = uTime * 0.11 * uMotionScale;
    float veil = sin(dir.x * 2.2 + driftPhase + uProgress * 2.0)
               * cos(dir.z * 1.9 - driftPhase * 0.65) * 0.5 + 0.5;
    float horizonBand = exp(-pow((dir.y + 0.05) * 2.2, 2.0));
    float centerHalo = exp(-dot(dir.xy, dir.xy) * 2.4);

    vec3 baseCol = mix(uHorizonColor, uZenithColor, smoothstep(0.15, 0.92, elevation));
    vec3 glowMix = uGlowColor * (horizonBand * 0.34 + centerHalo * 0.24 * uHaloIntensity) * (0.65 + 0.35 * veil);
    vec3 tapGlow = uGlowColor * (uTapStrength * 0.07 * centerHalo);

    gl_FragColor = vec4(baseCol + glowMix + tapGlow, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const AMBIENT_DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aLayer;
  attribute float aColorMix;

  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform float uEnergy;
  uniform float uCalmness;
  uniform float uDensity;
  uniform float uTapStrength;
  uniform vec3 uTapWorldPos;

  varying float vAlpha;
  varying float vLayer;
  varying float vColorMix;
  varying float vTapGlow;

  void main() {
    vec3 pos = position;

    float layerSpeed = mix(0.10, 0.28, aLayer / 2.0) * mix(0.65, 1.45, uEnergy);
    float t = uTime * layerSpeed * uMotionScale;

    float swirl = uProgress * (0.4 + aLayer * 0.22) + uEnergy * 0.35;
    float angle = aSeed * 6.2831853 + swirl;
    float orbit = 0.14 + 0.16 * sin(aSeed * 17.3 + uProgress * 3.14159);

    pos.x += cos(t + angle) * orbit;
    pos.y += sin(t * 0.8 + aSeed * 11.1) * 0.14 + (uProgress - 0.5) * 0.16 * (aLayer - 1.0);
    pos.z += sin(t * 0.55 + angle) * 0.12;

    // Subtle localized ambient sway on deliberate tap (never during normal scroll).
    float tapInfluence = 0.0;
    if (uTapStrength > 0.001) {
      vec2 delta = pos.xy - uTapWorldPos.xy;
      float dist = length(delta);
      tapInfluence = uTapStrength * smoothstep(2.6, 0.15, dist);
      vec2 dir = dist > 0.0005 ? delta / dist : vec2(0.0, 1.0);
      pos.xy += dir * tapInfluence * 0.14;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Attenuate foreground motes over the central portrait zone during sharp resting states
    // so dust never obscures facial features.
    float centerDist = length(pos.xy * vec2(0.55, 0.5));
    float centerClearance = mix(1.0, smoothstep(0.55, 1.45, centerDist), uCalmness * (aLayer > 1.2 ? 0.95 : 0.6));

    float depthScale = clamp(5.8 / max(1.2, -mvPosition.z), 0.35, 1.85);
    float twinkle = 0.84 + 0.16 * sin(uTime * 0.9 * uMotionScale + aSeed * 37.0);
    float sizePx = aSize * uPixelRatio * depthScale * twinkle;
    gl_PointSize = clamp(sizePx, 1.0, 16.0);

    float layerAlpha = aLayer < 0.5 ? 0.34 : (aLayer < 1.5 ? 0.44 : 0.22);
    vAlpha = layerAlpha * twinkle * centerClearance * clamp(uDensity, 0.0, 2.0) * (1.0 + tapInfluence * 0.35);
    vLayer = aLayer;
    vColorMix = aColorMix;
    vTapGlow = tapInfluence;
  }
`;

const AMBIENT_DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uAccentColor;
  uniform vec3 uBlushColor;
  uniform vec3 uIvoryColor;

  varying float vAlpha;
  varying float vLayer;
  varying float vColorMix;
  varying float vTapGlow;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float edgeSoftness = vLayer > 1.5 ? 0.08 : 0.2;
    float radial = smoothstep(0.5, edgeSoftness, dist);
    float core = smoothstep(0.24, 0.0, dist) * 0.35;

    vec3 baseTint = mix(uBlushColor, uAccentColor, vColorMix);
    vec3 finalColor = mix(baseTint, uIvoryColor, clamp(core + vTapGlow * 0.5, 0.0, 1.0));

    gl_FragColor = vec4(finalColor, clamp((radial * 0.72 + core * 0.25) * vAlpha, 0.0, 0.85));
    #include <tonemapping_fragment>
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

export interface EnvironmentUpdateInput {
  visualProgress: number;
  elapsedSeconds: number;
  pixelRatio: number;
  reducedMotion: boolean;
  disturbanceEnvelope: number;
  tapWorldPos: THREE.Vector3;
  vortexEnergy: number;
  restingCalmness: number;
  slotWeightA: number;
  slotWeightB: number;
  slotWeightC: number;
  paletteA: PhotoPalette;
  paletteB: PhotoPalette;
  paletteC: PhotoPalette;
  tuning: Gate2TuningParams;
}

/**
 * Photo-responsive living 3D atmosphere combining linear-space color interpolation,
 * three clean world-space dust depth layers, soft lighting, and an optional
 * Gate 1 calibration rig (hidden by default in Gate 2).
 */
export class EnvironmentDirector {
  private readonly root = new THREE.Group();

  private readonly backdropGeometry: THREE.SphereGeometry;
  private readonly backdropMaterial: THREE.ShaderMaterial;
  private readonly backdropMesh: THREE.Mesh;

  private particleGeometry: THREE.BufferGeometry;
  private readonly particleMaterial: THREE.ShaderMaterial;
  private readonly particlePoints: THREE.Points;

  // Optional Gate 1 calibration geometry (preserved for dev inspection only, off by default).
  private readonly sculptureGroup = new THREE.Group();
  private ringGeometries: THREE.TorusGeometry[] = [];
  private readonly ringMaterial: THREE.MeshStandardMaterial;
  private readonly coreGeometry: THREE.SphereGeometry;
  private readonly coreMaterial: THREE.MeshPhysicalMaterial;
  private readonly rings: THREE.Mesh[] = [];
  private readonly coreMesh: THREE.Mesh;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;

  private readonly plumVoid = new THREE.Color('#0c0611');
  private readonly plumBase = new THREE.Color('#1a0c23');
  private readonly champagneBase = new THREE.Color('#e0bd90');
  private readonly colA = new THREE.Color();
  private readonly colB = new THREE.Color();
  private readonly colC = new THREE.Color();
  private readonly blendedDom = new THREE.Color();
  private readonly blendedAcc = new THREE.Color();
  private readonly tmpZenith = new THREE.Color();
  private readonly tmpHorizon = new THREE.Color();
  private readonly tmpGlow = new THREE.Color();

  private currentAmbientCount: number;
  private currentSculptureSegments: number;
  private disposed = false;

  constructor(initialQuality: QualityPresetConfig) {
    this.currentAmbientCount = initialQuality.ambientParticleCount;
    this.currentSculptureSegments = initialQuality.sculptureSegments;

    this.backdropGeometry = new THREE.SphereGeometry(36, 32, 20);
    this.backdropMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color('#0c0611') },
        uHorizonColor: { value: new THREE.Color('#1d0e26') },
        uGlowColor: { value: new THREE.Color('#512b45') },
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uMotionScale: { value: 1 },
        uHaloIntensity: { value: 1 },
        uTapStrength: { value: 0 },
      },
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
    });
    this.backdropMesh = new THREE.Mesh(this.backdropGeometry, this.backdropMaterial);
    this.backdropMesh.renderOrder = -10;
    this.root.add(this.backdropMesh);

    this.particleGeometry = this.buildAmbientParticleGeometry(this.currentAmbientCount);
    this.particleMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uPixelRatio: { value: 1 },
        uMotionScale: { value: 1 },
        uEnergy: { value: 0.4 },
        uCalmness: { value: 0 },
        uDensity: { value: 1 },
        uTapStrength: { value: 0 },
        uTapWorldPos: { value: new THREE.Vector3(0, 0, 0) },
        uAccentColor: { value: new THREE.Color('#e0bd90') },
        uBlushColor: { value: new THREE.Color('#c28294') },
        uIvoryColor: { value: new THREE.Color('#f6ece1') },
      },
      vertexShader: AMBIENT_DUST_VERTEX_SHADER,
      fragmentShader: AMBIENT_DUST_FRAGMENT_SHADER,
    });
    this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.particlePoints.frustumCulled = false;
    this.particlePoints.renderOrder = 0;
    this.root.add(this.particlePoints);

    // Optional Gate 1 calibration geometry (hidden by default in Gate 2).
    this.ringMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8b68c'),
      roughness: 0.34,
      metalness: 0.72,
    });
    this.coreGeometry = new THREE.SphereGeometry(0.32, 32, 24);
    this.coreMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e6c5a3'),
      roughness: 0.36,
      metalness: 0.16,
    });
    this.coreMesh = new THREE.Mesh(this.coreGeometry, this.coreMaterial);
    this.sculptureGroup.add(this.coreMesh);
    this.buildCalibrationRings(this.currentSculptureSegments);
    this.sculptureGroup.visible = false;
    this.root.add(this.sculptureGroup);

    this.hemiLight = new THREE.HemisphereLight('#f2dcc3', '#1c0b24', 0.85);
    this.keyLight = new THREE.DirectionalLight('#ffe4c4', 1.25);
    this.keyLight.position.set(3.8, 4.4, 3.6);
    this.root.add(this.hemiLight, this.keyLight);
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public applyQualityConfig(config: QualityPresetConfig): void {
    if (this.disposed) return;

    if (config.ambientParticleCount !== this.currentAmbientCount) {
      this.currentAmbientCount = config.ambientParticleCount;
      const nextGeom = this.buildAmbientParticleGeometry(this.currentAmbientCount);
      this.particlePoints.geometry = nextGeom;
      this.particleGeometry.dispose();
      this.particleGeometry = nextGeom;
    }

    if (config.sculptureSegments !== this.currentSculptureSegments) {
      this.currentSculptureSegments = config.sculptureSegments;
      this.rebuildCalibrationRings(this.currentSculptureSegments);
    }
  }

  public update(input: EnvironmentUpdateInput): void {
    if (this.disposed) return;

    const p = clamp01(input.visualProgress);
    const motionScale = input.reducedMotion ? 0.14 : 1.0;

    this.computeBlendedPalette(input);

    // Calm backdrop glow slightly during sharp resting portraits; heighten during vortex.
    const haloIntensity = 0.88 - input.restingCalmness * 0.36 + input.vortexEnergy * 0.34;
    const ambientEnergy = clamp01(0.32 + input.vortexEnergy * 0.68 - input.restingCalmness * 0.14);

    this.backdropMaterial.uniforms.uZenithColor.value.copy(this.tmpZenith);
    this.backdropMaterial.uniforms.uHorizonColor.value.copy(this.tmpHorizon);
    this.backdropMaterial.uniforms.uGlowColor.value.copy(this.tmpGlow);
    this.backdropMaterial.uniforms.uTime.value = input.elapsedSeconds;
    this.backdropMaterial.uniforms.uProgress.value = p;
    this.backdropMaterial.uniforms.uMotionScale.value = motionScale;
    this.backdropMaterial.uniforms.uHaloIntensity.value = haloIntensity;
    this.backdropMaterial.uniforms.uTapStrength.value = input.disturbanceEnvelope;

    this.particleMaterial.uniforms.uTime.value = input.elapsedSeconds;
    this.particleMaterial.uniforms.uProgress.value = p;
    this.particleMaterial.uniforms.uPixelRatio.value = input.pixelRatio;
    this.particleMaterial.uniforms.uMotionScale.value = motionScale;
    this.particleMaterial.uniforms.uEnergy.value = ambientEnergy;
    this.particleMaterial.uniforms.uCalmness.value = input.restingCalmness;
    this.particleMaterial.uniforms.uDensity.value = input.tuning.atmosphericDensity;
    this.particleMaterial.uniforms.uTapStrength.value = input.disturbanceEnvelope;
    this.particleMaterial.uniforms.uTapWorldPos.value.copy(input.tapWorldPos);
    this.particleMaterial.uniforms.uAccentColor.value.copy(this.blendedAcc);

    this.sculptureGroup.visible = input.tuning.showCalibrationCore;
    if (input.tuning.showCalibrationCore) {
      this.sculptureGroup.rotation.y = p * Math.PI + input.elapsedSeconds * 0.14 * motionScale;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.backdropGeometry.dispose();
    this.backdropMaterial.dispose();
    this.particleGeometry.dispose();
    this.particleMaterial.dispose();

    for (const geom of this.ringGeometries) {
      geom.dispose();
    }
    this.ringGeometries = [];
    this.rings.length = 0;

    this.ringMaterial.dispose();
    this.coreGeometry.dispose();
    this.coreMaterial.dispose();
    this.root.clear();
  }

  private computeBlendedPalette(input: EnvironmentUpdateInput): void {
    const mode = input.tuning.paletteMode;

    if (mode === 'midnight-plum') {
      this.blendedDom.set('#220f2c');
      this.blendedAcc.set('#dfb98c');
    } else if (mode === 'warm-champagne') {
      this.blendedDom.set('#331c2c');
      this.blendedAcc.set('#edd0aa');
    } else if (mode === 'custom') {
      this.blendedDom.set(input.tuning.customDominantHex);
      this.blendedAcc.set(input.tuning.customAccentHex);
    } else {
      // Photo-adaptive linear interpolation blended softly with midnight plum base.
      this.colA.set(input.paletteA.dominantHex);
      this.colB.set(input.paletteB.dominantHex);
      this.colC.set(input.paletteC.dominantHex);

      this.blendedDom.setRGB(
        this.colA.r * input.slotWeightA +
          this.colB.r * input.slotWeightB +
          this.colC.r * input.slotWeightC,
        this.colA.g * input.slotWeightA +
          this.colB.g * input.slotWeightB +
          this.colC.g * input.slotWeightC,
        this.colA.b * input.slotWeightA +
          this.colB.b * input.slotWeightB +
          this.colC.b * input.slotWeightC,
      );
      // Keep base grounded in our midnight plum identity.
      this.blendedDom.lerp(this.plumBase, 0.34);

      this.colA.set(input.paletteA.accentHex);
      this.colB.set(input.paletteB.accentHex);
      this.colC.set(input.paletteC.accentHex);

      this.blendedAcc.setRGB(
        this.colA.r * input.slotWeightA +
          this.colB.r * input.slotWeightB +
          this.colC.r * input.slotWeightC,
        this.colA.g * input.slotWeightA +
          this.colB.g * input.slotWeightB +
          this.colC.g * input.slotWeightC,
        this.colA.b * input.slotWeightA +
          this.colB.b * input.slotWeightB +
          this.colC.b * input.slotWeightC,
      );
      this.blendedAcc.lerp(this.champagneBase, 0.25);
    }

    this.tmpZenith.copy(this.blendedDom).lerp(this.plumVoid, 0.62);
    this.tmpHorizon.copy(this.blendedDom).lerp(this.plumBase, 0.25);
    this.tmpGlow.copy(this.blendedDom).lerp(this.blendedAcc, 0.42);
  }

  private buildAmbientParticleGeometry(count: number): THREE.BufferGeometry {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const layers = new Float32Array(count);
    const colorMix = new Float32Array(count);

    const rand = createSeededRandom(20270228);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const roll = rand();

      let layer: number;
      let zMin: number;
      let zMax: number;
      let spreadX: number;
      let spreadY: number;
      let baseSize: number;

      if (roll < 0.42) {
        layer = 0;
        zMin = -13.0;
        zMax = -5.0;
        spreadX = 11.5;
        spreadY = 7.8;
        baseSize = 1.8 + rand() * 1.8;
      } else if (roll < 0.85) {
        layer = 1;
        zMin = -4.5;
        zMax = 1.8;
        spreadX = 6.8;
        spreadY = 5.0;
        baseSize = 2.2 + rand() * 2.4;
      } else {
        layer = 2;
        zMin = 2.1;
        zMax = 4.2;
        spreadX = 4.8;
        spreadY = 3.5;
        baseSize = 3.6 + rand() * 3.2;
      }

      const angle = rand() * Math.PI * 2;
      const radial = 0.22 + Math.pow(rand(), 0.72) * 0.92;
      positions[i3] = Math.cos(angle) * spreadX * radial;
      positions[i3 + 1] = Math.sin(angle) * spreadY * radial;
      positions[i3 + 2] = zMin + rand() * (zMax - zMin);

      seeds[i] = rand();
      sizes[i] = baseSize;
      layers[i] = layer;
      colorMix[i] = rand();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1));
    return geometry;
  }

  private buildCalibrationRings(tubularSegments: number): void {
    for (const radius of [1.3, 1.0, 0.74]) {
      const geom = new THREE.TorusGeometry(radius, 0.014, 12, tubularSegments);
      const mesh = new THREE.Mesh(geom, this.ringMaterial);
      this.ringGeometries.push(geom);
      this.rings.push(mesh);
      this.sculptureGroup.add(mesh);
    }
  }

  private rebuildCalibrationRings(tubularSegments: number): void {
    for (const mesh of this.rings) {
      this.sculptureGroup.remove(mesh);
    }
    for (const geom of this.ringGeometries) {
      geom.dispose();
    }
    this.rings.length = 0;
    this.ringGeometries = [];
    this.buildCalibrationRings(tubularSegments);
  }
}
