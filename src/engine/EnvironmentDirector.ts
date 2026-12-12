import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { QualityPresetConfig } from './types.ts';

interface PaletteStop {
  at: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  glow: THREE.Color;
  accent: THREE.Color;
}

const PALETTE_STOPS: readonly PaletteStop[] = [
  {
    at: 0.0,
    zenith: new THREE.Color('#0c0611'),
    horizon: new THREE.Color('#1d0e26'),
    glow: new THREE.Color('#512b45'),
    accent: new THREE.Color('#d6b186'),
  },
  {
    at: 0.35,
    zenith: new THREE.Color('#120819'),
    horizon: new THREE.Color('#291332'),
    glow: new THREE.Color('#703c55'),
    accent: new THREE.Color('#e3c19f'),
  },
  {
    at: 0.68,
    zenith: new THREE.Color('#180c1f'),
    horizon: new THREE.Color('#361b36'),
    glow: new THREE.Color('#91585e'),
    accent: new THREE.Color('#eed1ae'),
  },
  {
    at: 1.0,
    zenith: new THREE.Color('#0f0715'),
    horizon: new THREE.Color('#23112b'),
    glow: new THREE.Color('#683d50'),
    accent: new THREE.Color('#dfc2a0'),
  },
];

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
  uniform float uTapStrength;
  uniform vec2 uTapOrigin;

  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elevation = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    // Subtle organic atmosphere drift in linear space.
    float driftPhase = uTime * 0.14 * uMotionScale;
    float veil = sin(dir.x * 2.6 + driftPhase + uProgress * 2.2)
               * cos(dir.z * 2.1 - driftPhase * 0.7) * 0.5 + 0.5;
    float horizonBand = exp(-pow((dir.y + 0.08 - uProgress * 0.12) * 2.35, 2.0));

    vec3 baseCol = mix(uHorizonColor, uZenithColor, smoothstep(0.18, 0.92, elevation));
    vec3 glowMix = uGlowColor * horizonBand * (0.42 + 0.28 * veil);

    // Subtle ambient response on deliberate tap only.
    float tapGlow = uTapStrength * 0.08 * horizonBand;
    vec3 linearOut = baseCol + glowMix + uGlowColor * tapGlow;

    gl_FragColor = vec4(linearOut, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aLayer;
  attribute float aColorMix;

  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform float uTapStrength;
  uniform vec2 uTapOrigin;

  varying float vAlpha;
  varying float vLayer;
  varying float vColorMix;
  varying float vTapGlow;

  void main() {
    vec3 pos = position;

    // Distinct gentle drift velocities per spatial depth layer.
    float layerSpeed = mix(0.14, 0.36, aLayer / 2.0);
    float t = uTime * layerSpeed * uMotionScale;

    float angle = aSeed * 6.2831853 + uProgress * (0.45 + aLayer * 0.25);
    float radiusOffset = 0.12 + 0.16 * sin(aSeed * 19.3 + uProgress * 3.14159);

    pos.x += cos(t + angle) * radiusOffset;
    pos.y += sin(t * 0.85 + aSeed * 12.7) * 0.14 + (uProgress - 0.5) * (0.18 * (aLayer - 1.0));
    pos.z += sin(t * 0.6 + angle) * 0.10;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vec4 clipPos = projectionMatrix * mvPosition;

    // Localized tap disturbance in NDC space — strictly zero during normal scroll.
    float tapInfluence = 0.0;
    if (uTapStrength > 0.001 && clipPos.w > 0.05) {
      vec2 ndc = clipPos.xy / clipPos.w;
      vec2 delta = ndc - uTapOrigin;
      float dist = length(delta);
      tapInfluence = uTapStrength * smoothstep(0.62, 0.0, dist);
      vec2 pushDir = dist > 0.0001 ? delta / dist : vec2(0.0, 1.0);
      mvPosition.xy += pushDir * tapInfluence * (0.16 + 0.08 * aLayer);
      mvPosition.z += tapInfluence * 0.14 * sin(dist * 12.0 - uTime * 8.0);
      clipPos = projectionMatrix * mvPosition;
    }

    gl_Position = clipPos;

    float depthScale = clamp(5.8 / max(1.1, -mvPosition.z), 0.35, 2.4);
    float twinkle = 0.88 + 0.12 * sin(uTime * 1.1 * uMotionScale + aSeed * 43.0);
    float sizePx = aSize * uPixelRatio * depthScale * twinkle * (1.0 + tapInfluence * 0.35);
    gl_PointSize = clamp(sizePx, 1.25, 34.0);

    float layerAlpha = aLayer < 0.5 ? 0.42 : (aLayer < 1.5 ? 0.68 : 0.36);
    vAlpha = layerAlpha * twinkle;
    vLayer = aLayer;
    vColorMix = aColorMix;
    vTapGlow = tapInfluence;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uAccentColor;
  uniform vec3 uBlushColor;
  uniform vec3 uIvoryColor;

  varying float vAlpha;
  varying float vLayer;
  varying float vColorMix;
  varying float vTapGlow;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    // Foreground bokeh layer uses softer falloff; distant veil has crisp core.
    float edgeSoftness = vLayer > 1.5 ? 0.06 : 0.18;
    float radial = smoothstep(0.5, edgeSoftness, dist);
    float core = smoothstep(0.26, 0.0, dist) * 0.45;

    vec3 baseTint = mix(uBlushColor, uAccentColor, vColorMix);
    vec3 finalColor = mix(baseTint, uIvoryColor, clamp(core + vTapGlow * 0.65, 0.0, 1.0));
    float alpha = (radial * 0.78 + core * 0.35) * vAlpha * (1.0 + vTapGlow * 0.5);

    gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.92));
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

/**
 * Temporary Gate 1 living 3D environment:
 * - Linear-space midnight-plum-to-champagne atmospheric backdrop dome
 * - Three world-space particle depth layers (distant, mid, foreground bokeh)
 * - Temporary sculptural orbital calibration core (explicitly NOT the final flower)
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
  private readonly innerRingMaterial: THREE.MeshStandardMaterial;
  private readonly coreGeometry: THREE.SphereGeometry;
  private readonly coreMaterial: THREE.MeshPhysicalMaterial;
  private readonly rings: THREE.Mesh[] = [];
  private readonly coreMesh: THREE.Mesh;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly tmpZenith = new THREE.Color();
  private readonly tmpHorizon = new THREE.Color();
  private readonly tmpGlow = new THREE.Color();
  private readonly tmpAccent = new THREE.Color();

  private currentParticleCount: number;
  private currentSculptureSegments: number;
  private disposed = false;

  constructor(initialQuality: QualityPresetConfig) {
    this.currentParticleCount = initialQuality.particleCount;
    this.currentSculptureSegments = initialQuality.sculptureSegments;

    // 1. Atmospheric Backdrop Dome
    this.backdropGeometry = new THREE.SphereGeometry(32, 32, 20);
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
        uTapStrength: { value: 0 },
        uTapOrigin: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
    });
    this.backdropMesh = new THREE.Mesh(this.backdropGeometry, this.backdropMaterial);
    this.backdropMesh.renderOrder = -10;
    this.root.add(this.backdropMesh);

    // 2. Three Spatial Particle Depth Layers
    this.particleGeometry = this.buildParticleGeometry(this.currentParticleCount);
    this.particleMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uPixelRatio: { value: 1 },
        uMotionScale: { value: 1 },
        uTapStrength: { value: 0 },
        uTapOrigin: { value: new THREE.Vector2(0, 0) },
        uAccentColor: { value: new THREE.Color('#e3c19f') },
        uBlushColor: { value: new THREE.Color('#c88b98') },
        uIvoryColor: { value: new THREE.Color('#f6ece1') },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
    });
    this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.particlePoints.frustumCulled = false;
    this.root.add(this.particlePoints);

    // 3. Temporary Gate 1 Sculptural Calibration Object (orbital harmonic astrolabe)
    this.ringMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8b68c'),
      roughness: 0.34,
      metalness: 0.72,
      emissive: new THREE.Color('#34192b'),
      emissiveIntensity: 0.35,
    });
    this.innerRingMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d79fa8'),
      roughness: 0.28,
      metalness: 0.58,
      emissive: new THREE.Color('#472133'),
      emissiveIntensity: 0.42,
    });

    this.coreGeometry = new THREE.SphereGeometry(0.36, 48, 32);
    this.coreMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e6c5a3'),
      roughness: 0.36,
      metalness: 0.16,
      clearcoat: 0.52,
      clearcoatRoughness: 0.32,
      emissive: new THREE.Color('#452137'),
      emissiveIntensity: 0.42,
    });
    this.coreMesh = new THREE.Mesh(this.coreGeometry, this.coreMaterial);
    this.sculptureGroup.add(this.coreMesh);

    this.buildSculptureRings(this.currentSculptureSegments);
    this.root.add(this.sculptureGroup);

    // 4. Soft Linear-Space Lighting
    this.hemiLight = new THREE.HemisphereLight('#f2dcc3', '#1c0b24', 0.9);
    this.keyLight = new THREE.DirectionalLight('#ffe4c4', 1.45);
    this.keyLight.position.set(3.8, 4.4, 3.6);
    this.rimLight = new THREE.DirectionalLight('#ca859c', 0.95);
    this.rimLight.position.set(-4.2, -1.8, -3.5);

    this.root.add(this.hemiLight, this.keyLight, this.rimLight);
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public applyQualityConfig(config: QualityPresetConfig): void {
    if (this.disposed) return;

    if (config.particleCount !== this.currentParticleCount) {
      this.currentParticleCount = config.particleCount;
      const nextGeometry = this.buildParticleGeometry(this.currentParticleCount);
      this.particlePoints.geometry = nextGeometry;
      this.particleGeometry.dispose();
      this.particleGeometry = nextGeometry;
    }

    if (config.sculptureSegments !== this.currentSculptureSegments) {
      this.currentSculptureSegments = config.sculptureSegments;
      this.rebuildSculptureRings(this.currentSculptureSegments);
    }
  }

  public update(params: {
    visualProgress: number;
    elapsedSeconds: number;
    pixelRatio: number;
    reducedMotion: boolean;
    disturbanceStrength: number;
    disturbanceOriginX: number;
    disturbanceOriginY: number;
  }): void {
    if (this.disposed) return;

    const p = clamp01(params.visualProgress);
    const motionScale = params.reducedMotion ? 0.15 : 1.0;

    this.samplePalette(p);

    // Update backdrop uniforms
    this.backdropMaterial.uniforms.uZenithColor.value.copy(this.tmpZenith);
    this.backdropMaterial.uniforms.uHorizonColor.value.copy(this.tmpHorizon);
    this.backdropMaterial.uniforms.uGlowColor.value.copy(this.tmpGlow);
    this.backdropMaterial.uniforms.uTime.value = params.elapsedSeconds;
    this.backdropMaterial.uniforms.uProgress.value = p;
    this.backdropMaterial.uniforms.uMotionScale.value = motionScale;
    this.backdropMaterial.uniforms.uTapStrength.value = params.disturbanceStrength;
    this.backdropMaterial.uniforms.uTapOrigin.value.set(
      params.disturbanceOriginX,
      params.disturbanceOriginY,
    );

    // Update particle uniforms
    this.particleMaterial.uniforms.uTime.value = params.elapsedSeconds;
    this.particleMaterial.uniforms.uProgress.value = p;
    this.particleMaterial.uniforms.uPixelRatio.value = params.pixelRatio;
    this.particleMaterial.uniforms.uMotionScale.value = motionScale;
    this.particleMaterial.uniforms.uTapStrength.value = params.disturbanceStrength;
    this.particleMaterial.uniforms.uTapOrigin.value.set(
      params.disturbanceOriginX,
      params.disturbanceOriginY,
    );
    this.particleMaterial.uniforms.uAccentColor.value.copy(this.tmpAccent);

    // Reversible sculptural articulation driven by master timeline + subtle ambient pulse
    const tapBoost = params.disturbanceStrength;
    const idleTime = params.elapsedSeconds * motionScale;

    this.sculptureGroup.position.y =
      Math.sin(p * Math.PI) * 0.18 + Math.sin(idleTime * 0.7) * 0.045;
    this.sculptureGroup.rotation.y = p * Math.PI * 1.15 + idleTime * 0.14;
    this.sculptureGroup.rotation.x = Math.sin(p * Math.PI * 1.5) * 0.22;

    const coreScale = 0.88 + Math.sin(p * Math.PI) * 0.16 + tapBoost * 0.12;
    this.coreMesh.scale.setScalar(coreScale);
    this.coreMesh.rotation.y = -idleTime * 0.32 + p * 2.1;
    this.coreMesh.rotation.z = idleTime * 0.18;
    this.coreMaterial.emissiveIntensity = 0.38 + p * 0.24 + tapBoost * 0.55;

    if (this.rings.length === 3) {
      const unfold = Math.sin(p * Math.PI);
      const r0 = this.rings[0];
      const r1 = this.rings[1];
      const r2 = this.rings[2];

      r0.rotation.set(
        0.58 + p * 1.1 + idleTime * 0.12,
        0.25 + p * 0.9,
        idleTime * 0.08 + tapBoost * 0.25,
      );
      r1.rotation.set(
        -0.64 + p * 0.85,
        0.72 - p * 1.3 + idleTime * 0.1,
        0.35 + tapBoost * -0.2,
      );
      r2.rotation.set(
        1.12 - p * 1.4,
        -0.42 + p * 1.05,
        -idleTime * 0.14 + unfold * 0.5,
      );

      const ringExpand = 1.0 + unfold * 0.11 + tapBoost * 0.06;
      r0.scale.setScalar(ringExpand);
      r1.scale.setScalar(1.0 + unfold * 0.07 + tapBoost * 0.04);
      r2.scale.setScalar(1.0 + unfold * 0.04 + tapBoost * 0.03);
    }

    this.ringMaterial.emissiveIntensity = 0.3 + p * 0.2 + tapBoost * 0.4;
    this.innerRingMaterial.emissiveIntensity = 0.38 + p * 0.22 + tapBoost * 0.45;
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
    this.innerRingMaterial.dispose();
    this.coreGeometry.dispose();
    this.coreMaterial.dispose();

    this.root.clear();
  }

  private samplePalette(progress: number): void {
    const p = clamp01(progress);
    for (let i = 0; i < PALETTE_STOPS.length - 1; i++) {
      const a = PALETTE_STOPS[i];
      const b = PALETTE_STOPS[i + 1];
      if (p <= b.at || i === PALETTE_STOPS.length - 2) {
        const span = Math.max(1e-6, b.at - a.at);
        const t = clamp01((p - a.at) / span);
        // Smoothstep easing prevents harsh hue inflection points at stop boundaries.
        const smoothT = t * t * (3 - 2 * t);
        this.tmpZenith.lerpColors(a.zenith, b.zenith, smoothT);
        this.tmpHorizon.lerpColors(a.horizon, b.horizon, smoothT);
        this.tmpGlow.lerpColors(a.glow, b.glow, smoothT);
        this.tmpAccent.lerpColors(a.accent, b.accent, smoothT);
        return;
      }
    }
  }

  private buildParticleGeometry(count: number): THREE.BufferGeometry {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const layers = new Float32Array(count);
    const colorMix = new Float32Array(count);

    const rand = createSeededRandom(20270128);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const roll = rand();

      let layer: number;
      let zMin: number;
      let zMax: number;
      let spreadX: number;
      let spreadY: number;
      let baseSize: number;

      if (roll < 0.35) {
        // Layer 0: Distant starlight veil
        layer = 0;
        zMin = -11.5;
        zMax = -4.6;
        spreadX = 11.0;
        spreadY = 7.5;
        baseSize = 2.4 + rand() * 2.2;
      } else if (roll < 0.8) {
        // Layer 1: Mid-distance atmospheric dust around core
        layer = 1;
        zMin = -4.2;
        zMax = 2.5;
        spreadX = 6.2;
        spreadY = 4.6;
        baseSize = 3.2 + rand() * 3.8;
      } else {
        // Layer 2: Foreground soft bokeh motes
        layer = 2;
        zMin = 2.7;
        zMax = 4.8;
        spreadX = 4.2;
        spreadY = 3.2;
        baseSize = 7.0 + rand() * 7.5;
      }

      // Bias slightly away from dense center clutter so sculpture & text stay clean.
      const angle = rand() * Math.PI * 2;
      const radial = Math.pow(rand(), 0.72);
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

  private buildSculptureRings(tubularSegments: number): void {
    const specs: Array<{ radius: number; tube: number; material: THREE.Material }> = [
      { radius: 1.38, tube: 0.018, material: this.ringMaterial },
      { radius: 1.06, tube: 0.015, material: this.innerRingMaterial },
      { radius: 0.78, tube: 0.013, material: this.ringMaterial },
    ];

    for (const spec of specs) {
      const geom = new THREE.TorusGeometry(spec.radius, spec.tube, 14, tubularSegments);
      const mesh = new THREE.Mesh(geom, spec.material);
      this.ringGeometries.push(geom);
      this.rings.push(mesh);
      this.sculptureGroup.add(mesh);
    }
  }

  private rebuildSculptureRings(tubularSegments: number): void {
    for (const mesh of this.rings) {
      this.sculptureGroup.remove(mesh);
    }
    for (const geom of this.ringGeometries) {
      geom.dispose();
    }
    this.rings.length = 0;
    this.ringGeometries = [];
    this.buildSculptureRings(tubularSegments);
  }
}
