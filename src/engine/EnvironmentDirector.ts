import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { UniverseEnvWeights } from './UniverseChoreography.ts';
import type {
  AtmospherePresetId,
  Gate2TuningParams,
  PaletteOverrideMode,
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
  uniform float uCelestialShift;
  uniform float uTapStrength;

  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elevation = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    float driftPhase = uTime * 0.11 * uMotionScale;
    float veil = sin(dir.x * 2.1 + driftPhase + uProgress * 2.2)
               * cos(dir.z * 1.8 - driftPhase * 0.65) * 0.5 + 0.5;
    float hBand = (dir.y + 0.06) * 2.3;
    float horizonBand = exp(-(hBand * hBand));
    float centerHalo = exp(-dot(dir.xy * vec2(0.85, 1.0), dir.xy * vec2(0.85, 1.0)) * 2.8);

    float edgeVignette = smoothstep(1.18, 0.25, length(dir.xy));
    vec3 baseCol = mix(uHorizonColor, uZenithColor, smoothstep(0.12, 0.92, elevation));
    baseCol *= 0.80 + 0.20 * edgeVignette;

    vec3 glowMix = uGlowColor
      * (horizonBand * 0.30 + centerHalo * 0.32 * uHaloIntensity)
      * (0.72 + 0.28 * veil);

    float nebulaRipple = sin(dir.y * 5.0 - driftPhase * 1.4 + dir.x * 2.5) * 0.5 + 0.5;
    vec3 celestialTint = uGlowColor * (uCelestialShift * 0.14 * nebulaRipple * edgeVignette);
    vec3 tapGlow = uGlowColor * (uTapStrength * 0.06 * centerHalo);

    gl_FragColor = vec4(baseCol + glowMix + celestialTint + tapGlow, 1.0);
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

    float swirl = uProgress * (0.45 + aLayer * 0.24) + uEnergy * 0.42;
    float angle = aSeed * 6.2831853 + swirl;
    float orbit = 0.14 + 0.18 * sin(aSeed * 17.3 + uProgress * 3.14159);

    pos.x += cos(t + angle) * orbit;
    pos.y += sin(t * 0.8 + aSeed * 11.1) * 0.14 + (uProgress - 0.5) * 0.18 * (aLayer - 1.0);
    pos.z += sin(t * 0.55 + angle) * 0.12;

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

    float centerDist = length(pos.xy * vec2(0.55, 0.5));
    float centerClearance = mix(
      aLayer > 1.5 ? 0.55 : 0.92,
      smoothstep(0.55, 1.45, centerDist),
      uCalmness * (aLayer > 1.2 ? 0.96 : 0.65)
    );

    float depthScale = clamp(5.8 / max(1.2, -mvPosition.z), 0.35, 1.85);
    float twinkle = 0.84 + 0.16 * sin(uTime * 0.9 * uMotionScale + aSeed * 37.0);
    float sizePx = aSize * uPixelRatio * depthScale * twinkle;
    gl_PointSize = clamp(sizePx, 0.9, 10.5);

    float layerAlpha = aLayer < 0.5 ? 0.32 : (aLayer < 1.5 ? 0.38 : 0.16);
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

    float edgeSoftness = vLayer > 1.5 ? 0.08 : 0.22;
    float radial = smoothstep(0.5, edgeSoftness, dist);
    float core = smoothstep(0.22, 0.0, dist) * 0.32;

    vec3 baseTint = mix(uBlushColor, uAccentColor, vColorMix);
    vec3 finalColor = mix(baseTint, uIvoryColor, clamp(core + vTapGlow * 0.5, 0.0, 1.0));

    gl_FragColor = vec4(finalColor, clamp((radial * 0.72 + core * 0.22) * vAlpha, 0.0, 0.80));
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
  celestialShift: number;
  envWeights: UniverseEnvWeights;
  activePhotoPalette: PhotoPalette;
  nextPhotoPalette?: PhotoPalette;
  photoBlendT?: number;
  photoBeatIndex?: number;
  photoEnvOverride?: PaletteOverrideMode | null;
  atmosphereOverride?: AtmospherePresetId;
  opticalEffectsEnabled?: boolean;
  tuning: Gate2TuningParams;
}

interface PhotoArtisticTheme {
  zenith: string;
  horizon: string;
  glow: string;
  accent: string;
}

const PHOTO_ARTISTIC_THEMES: readonly PhotoArtisticTheme[] = [
  // Image01: Emerald greens, soft blue accents, champagne lighting
  { zenith: '#041413', horizon: '#0f363c', glow: '#d8bc8b', accent: '#9cd2d9' },
  // Image02: Botanical greens, muted ruby tones, soft woodland depth
  { zenith: '#071610', horizon: '#241421', glow: '#b65a73', accent: '#9ec4a3' },
  // Image03: Monochrome silver, charcoal and delicate moonlight
  { zenith: '#0b0e14', horizon: '#202631', glow: '#b9c6da', accent: '#dfe6f2' },
  // Image04: Sapphire blue, warm amber, spacious celestial composition
  { zenith: '#050e24', horizon: '#12264b', glow: '#de9f57', accent: '#8cb4f5' },
  // Image05: Burgundy and emerald, rich floral atmosphere
  { zenith: '#160510', horizon: '#143028', glow: '#c85c7b', accent: '#e0bd90' },
  // Image06: Botanical greens, pink blossoms, luminous garden-inspired depth
  { zenith: '#081b14', horizon: '#2d192b', glow: '#ea92b4', accent: '#a8d3b5' },
  // Image07: Golden amber, warm orange floral accents and soft sunlight
  { zenith: '#190f05', horizon: '#40210b', glow: '#eeac55', accent: '#f6cfa0' },
];

export interface EnvironmentLightingSnapshot {
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  keyIntensity: number;
  rimDir: THREE.Vector3;
  rimColor: THREE.Color;
}

/**
 * Multi-world atmospheric engine blending continuously across:
 * A) Midnight Awakening · B) Botanical Bloom · C) Floating Petals ·
 * D) Celestial Transformation · E) Photo-Adaptive Stillness.
 */
export class EnvironmentDirector {
  private readonly root = new THREE.Group();

  private readonly backdropGeometry: THREE.SphereGeometry;
  private readonly backdropMaterial: THREE.ShaderMaterial;
  private readonly backdropMesh: THREE.Mesh;

  private particleGeometry: THREE.BufferGeometry;
  private readonly particleMaterial: THREE.ShaderMaterial;
  private readonly particlePoints: THREE.Points;

  private readonly sculptureGroup = new THREE.Group();
  private ringGeometries: THREE.TorusGeometry[] = [];
  private readonly ringMaterial: THREE.MeshStandardMaterial;
  private readonly coreGeometry: THREE.SphereGeometry;
  private readonly coreMaterial: THREE.MeshPhysicalMaterial;
  private readonly rings: THREE.Mesh[] = [];
  private readonly coreMesh: THREE.Mesh;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;

  private readonly midnightZen = new THREE.Color('#07030c');
  private readonly midnightHor = new THREE.Color('#160921');
  private readonly midnightGlow = new THREE.Color('#663450');

  private readonly bloomZen = new THREE.Color('#14050c');
  private readonly bloomHor = new THREE.Color('#360f20');
  private readonly bloomGlow = new THREE.Color('#bc5b71');

  private readonly petalsZen = new THREE.Color('#12061c');
  private readonly petalsHor = new THREE.Color('#300e35');
  private readonly petalsGlow = new THREE.Color('#c85e9c');

  private readonly celZen = new THREE.Color('#04091b');
  private readonly celHor = new THREE.Color('#0f1c42');
  private readonly celGlow = new THREE.Color('#6f9ef2');

  private readonly crystalZen = new THREE.Color('#0b1324');
  private readonly crystalHor = new THREE.Color('#1e2f4f');
  private readonly crystalGlow = new THREE.Color('#97c1f2');

  private readonly silkZen = new THREE.Color('#1b0b15');
  private readonly silkHor = new THREE.Color('#441e30');
  private readonly silkGlow = new THREE.Color('#eab097');

  private readonly themeZen = new THREE.Color();
  private readonly themeHor = new THREE.Color();
  private readonly themeGlow = new THREE.Color();
  private readonly themeAcc = new THREE.Color();

  private readonly plumVoid = new THREE.Color('#0c0611');
  private readonly plumBase = new THREE.Color('#1a0c23');
  private readonly champagneBase = new THREE.Color('#e0bd90');

  private readonly colA = new THREE.Color();
  private readonly colB = new THREE.Color();
  private readonly blendedPhotoDom = new THREE.Color();
  private readonly blendedPhotoAcc = new THREE.Color();

  private readonly tmpZenith = new THREE.Color();
  private readonly tmpHorizon = new THREE.Color();
  private readonly tmpGlow = new THREE.Color();
  private readonly tmpAccDust = new THREE.Color();
  private readonly tmpBlushDust = new THREE.Color();

  private readonly lightingSnapshot: EnvironmentLightingSnapshot = {
    keyDir: new THREE.Vector3(0.55, 0.82, 0.45).normalize(),
    keyColor: new THREE.Color('#ffe0c4'),
    keyIntensity: 1.1,
    rimDir: new THREE.Vector3(-0.75, 0.35, -0.75).normalize(),
    rimColor: new THREE.Color('#eb93aa'),
  };

  private readonly warmKeyCol = new THREE.Color('#ffe1c4');
  private readonly celKeyCol = new THREE.Color('#d2e4ff');
  private readonly roseRimCol = new THREE.Color('#eb93aa');
  private readonly celRimCol = new THREE.Color('#86b4ff');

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
        uZenithColor: { value: new THREE.Color('#07030c') },
        uHorizonColor: { value: new THREE.Color('#160921') },
        uGlowColor: { value: new THREE.Color('#663450') },
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uMotionScale: { value: 1 },
        uHaloIntensity: { value: 1 },
        uCelestialShift: { value: 0 },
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

    this.hemiLight = new THREE.HemisphereLight('#f2dcc3', '#1c0b24', 0.9);
    this.keyLight = new THREE.DirectionalLight('#ffe4c4', 1.25);
    this.keyLight.position.set(3.8, 4.4, 3.6);
    this.root.add(this.hemiLight, this.keyLight);
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public getLightingSnapshot(): EnvironmentLightingSnapshot {
    return this.lightingSnapshot;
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

    this.computeBlendedWorlds(input);

    const optMult = input.opticalEffectsEnabled === false ? 0.35 : 1.0;
    const haloIntensity =
      (0.84 -
        input.restingCalmness * 0.35 +
        input.envWeights.bloom * 0.32 +
        input.envWeights.celestial * 0.25 +
        input.vortexEnergy * 0.24) *
      optMult;
    const ambientEnergy = clamp01(
      0.30 + input.vortexEnergy * 0.70 - input.restingCalmness * 0.16,
    );

    this.backdropMaterial.uniforms.uZenithColor.value.copy(this.tmpZenith);
    this.backdropMaterial.uniforms.uHorizonColor.value.copy(this.tmpHorizon);
    this.backdropMaterial.uniforms.uGlowColor.value.copy(this.tmpGlow);
    this.backdropMaterial.uniforms.uTime.value = input.elapsedSeconds;
    this.backdropMaterial.uniforms.uProgress.value = p;
    this.backdropMaterial.uniforms.uMotionScale.value = motionScale;
    this.backdropMaterial.uniforms.uHaloIntensity.value = haloIntensity;
    this.backdropMaterial.uniforms.uCelestialShift.value = input.celestialShift;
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
    this.particleMaterial.uniforms.uAccentColor.value.copy(this.tmpAccDust);
    this.particleMaterial.uniforms.uBlushColor.value.copy(this.tmpBlushDust);

    const cel = input.celestialShift;
    this.lightingSnapshot.keyDir
      .set(0.55 - cel * 0.35, 0.82 - cel * 0.1, 0.45 + cel * 0.25)
      .normalize();
    this.lightingSnapshot.keyColor.copy(this.warmKeyCol).lerp(this.celKeyCol, cel);
    this.lightingSnapshot.keyIntensity =
      1.05 + input.envWeights.bloom * 0.18 - input.restingCalmness * 0.12;
    this.lightingSnapshot.rimColor.copy(this.roseRimCol).lerp(this.celRimCol, cel);

    this.keyLight.color.copy(this.lightingSnapshot.keyColor);
    this.keyLight.intensity = this.lightingSnapshot.keyIntensity;
    this.keyLight.position.copy(this.lightingSnapshot.keyDir).multiplyScalar(5.5);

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

  private computeBlendedWorlds(input: EnvironmentUpdateInput): void {
    const atm = input.atmosphereOverride ?? 'auto';
    if (atm === 'botanical-crimson') {
      this.tmpZenith.set('#11030a');
      this.tmpHorizon.set('#3b0c1f');
      this.tmpGlow.set('#d45b76');
      this.tmpAccDust.set('#f4cf99');
      this.tmpBlushDust.set('#eb8aa5');
      return;
    }
    if (atm === 'celestial-midnight') {
      this.tmpZenith.set('#03081a');
      this.tmpHorizon.set('#0d1d47');
      this.tmpGlow.set('#689cf4');
      this.tmpAccDust.set('#dce9ff');
      this.tmpBlushDust.set('#8db4ff');
      return;
    }
    if (atm === 'photographic-stillness') {
      this.tmpZenith.set('#080d14');
      this.tmpHorizon.set('#1a1f2d');
      this.tmpGlow.set('#b89b74');
      this.tmpAccDust.set('#f2dec2');
      this.tmpBlushDust.set('#c4a4b4');
      return;
    }

    const mode =
      input.tuning.paletteMode === 'photo-adaptive' && input.photoEnvOverride
        ? input.photoEnvOverride
        : input.tuning.paletteMode;
    const w = input.envWeights;

    if (mode === 'midnight-plum') {
      this.tmpZenith.set('#09040f');
      this.tmpHorizon.set('#1f0d2b');
      this.tmpGlow.set('#6a3958');
      this.tmpAccDust.set('#e0bd90');
      this.tmpBlushDust.set('#c48496');
      return;
    }
    if (mode === 'warm-champagne') {
      this.tmpZenith.set('#1c0d18');
      this.tmpHorizon.set('#381b2c');
      this.tmpGlow.set('#caa078');
      this.tmpAccDust.set('#f2d6af');
      this.tmpBlushDust.set('#d99aa8');
      return;
    }
    if (mode === 'custom') {
      this.blendedPhotoDom.set(input.tuning.customDominantHex);
      this.blendedPhotoAcc.set(input.tuning.customAccentHex);
      this.tmpZenith.copy(this.blendedPhotoDom).lerp(this.plumVoid, 0.58);
      this.tmpHorizon.copy(this.blendedPhotoDom).lerp(this.plumBase, 0.25);
      this.tmpGlow.copy(this.blendedPhotoDom).lerp(this.blendedPhotoAcc, 0.45);
      this.tmpAccDust.copy(this.blendedPhotoAcc);
      this.tmpBlushDust.set('#c28294');
      return;
    }

    const blendT = input.photoBlendT ?? 0;
    const palB = input.nextPhotoPalette ?? input.activePhotoPalette;
    this.colA.set(input.activePhotoPalette.dominantHex);
    this.colB.set(palB.dominantHex);
    this.blendedPhotoDom.copy(this.colA).lerp(this.colB, blendT).lerp(this.plumBase, 0.36);

    this.colA.set(input.activePhotoPalette.accentHex);
    this.colB.set(palB.accentHex);
    this.blendedPhotoAcc.copy(this.colA).lerp(this.colB, blendT).lerp(this.champagneBase, 0.25);

    const beatTheme =
      PHOTO_ARTISTIC_THEMES[
        Math.max(0, Math.min(PHOTO_ARTISTIC_THEMES.length - 1, input.photoBeatIndex ?? 0))
      ];
    this.themeZen.set(beatTheme.zenith);
    this.themeHor.set(beatTheme.horizon);
    this.themeGlow.set(beatTheme.glow);
    this.themeAcc.set(beatTheme.accent);

    const stillZen = this.colA
      .copy(this.blendedPhotoDom)
      .lerp(this.plumVoid, 0.56)
      .lerp(this.themeZen, 0.54);
    const stillHor = this.colB
      .copy(this.blendedPhotoDom)
      .lerp(this.plumBase, 0.22)
      .lerp(this.themeHor, 0.52);

    this.tmpZenith.setRGB(
      this.midnightZen.r * w.midnight +
        this.bloomZen.r * w.bloom +
        this.petalsZen.r * w.petals +
        this.celZen.r * w.celestial +
        this.crystalZen.r * w.crystal +
        this.silkZen.r * w.silk +
        stillZen.r * w.photoStillness,
      this.midnightZen.g * w.midnight +
        this.bloomZen.g * w.bloom +
        this.petalsZen.g * w.petals +
        this.celZen.g * w.celestial +
        this.crystalZen.g * w.crystal +
        this.silkZen.g * w.silk +
        stillZen.g * w.photoStillness,
      this.midnightZen.b * w.midnight +
        this.bloomZen.b * w.bloom +
        this.petalsZen.b * w.petals +
        this.celZen.b * w.celestial +
        this.crystalZen.b * w.crystal +
        this.silkZen.b * w.silk +
        stillZen.b * w.photoStillness,
    );

    this.tmpHorizon.setRGB(
      this.midnightHor.r * w.midnight +
        this.bloomHor.r * w.bloom +
        this.petalsHor.r * w.petals +
        this.celHor.r * w.celestial +
        this.crystalHor.r * w.crystal +
        this.silkHor.r * w.silk +
        stillHor.r * w.photoStillness,
      this.midnightHor.g * w.midnight +
        this.bloomHor.g * w.bloom +
        this.petalsHor.g * w.petals +
        this.celHor.g * w.celestial +
        this.crystalHor.g * w.crystal +
        this.silkHor.g * w.silk +
        stillHor.g * w.photoStillness,
      this.midnightHor.b * w.midnight +
        this.bloomHor.b * w.bloom +
        this.petalsHor.b * w.petals +
        this.celHor.b * w.celestial +
        this.crystalHor.b * w.crystal +
        this.silkHor.b * w.silk +
        stillHor.b * w.photoStillness,
    );

    this.colA
      .copy(this.blendedPhotoDom)
      .lerp(this.blendedPhotoAcc, 0.42)
      .lerp(this.themeGlow, 0.56);
    this.tmpGlow.setRGB(
      this.midnightGlow.r * w.midnight +
        this.bloomGlow.r * w.bloom +
        this.petalsGlow.r * w.petals +
        this.celGlow.r * w.celestial +
        this.crystalGlow.r * w.crystal +
        this.silkGlow.r * w.silk +
        this.colA.r * w.photoStillness,
      this.midnightGlow.g * w.midnight +
        this.bloomGlow.g * w.bloom +
        this.petalsGlow.g * w.petals +
        this.celGlow.g * w.celestial +
        this.crystalGlow.g * w.crystal +
        this.silkGlow.g * w.silk +
        this.colA.g * w.photoStillness,
      this.midnightGlow.b * w.midnight +
        this.bloomGlow.b * w.bloom +
        this.petalsGlow.b * w.petals +
        this.celGlow.b * w.celestial +
        this.crystalGlow.b * w.crystal +
        this.silkGlow.b * w.silk +
        this.colA.b * w.photoStillness,
    );

    this.tmpAccDust
      .copy(this.blendedPhotoAcc)
      .lerp(this.themeAcc, 0.50 * w.photoStillness)
      .lerp(this.silkGlow, w.silk * 0.72)
      .lerp(this.celGlow, w.celestial * 0.85)
      .lerp(this.crystalGlow, w.crystal * 0.7);
    this.tmpBlushDust
      .set('#c48496')
      .lerp(this.petalsGlow, w.petals * 0.65)
      .lerp(this.silkGlow, w.silk * 0.55)
      .lerp(this.celGlow, w.celestial * 0.7);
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

      if (roll < 0.45) {
        layer = 0;
        zMin = -13.0;
        zMax = -5.0;
        spreadX = 11.5;
        spreadY = 7.8;
        baseSize = 1.6 + rand() * 1.4;
      } else if (roll < 0.88) {
        layer = 1;
        zMin = -4.5;
        zMax = 1.8;
        spreadX = 6.8;
        spreadY = 5.0;
        baseSize = 1.9 + rand() * 1.9;
      } else {
        layer = 2;
        zMin = 2.1;
        zMax = 4.0;
        spreadX = 4.6;
        spreadY = 3.4;
        baseSize = 2.6 + rand() * 2.2;
      }

      const angle = rand() * Math.PI * 2;
      const radial = 0.24 + Math.pow(rand(), 0.72) * 0.92;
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
