import * as THREE from 'three';
import {
  buildRosePetalConfigs,
  createSharedPetalBufferGeometry,
  type PetalSurfaceParams,
  type RoseUniformParams,
} from './PetalGeometry.ts';
import { createPetalMaterial } from './PetalMaterial.ts';

export interface BotanicalInspectionConfig {
  petalCount: number;
  bloomProgress: number;
  separationProgress: number;
  petalWidth: number;
  curvature: number;
  cupping: number;
  edgeCurl: number;
  windStrength: number;
  baseColorHex: string;
  midColorHex: string;
  tipColorHex: string;
  keyIntensity: number;
  warmth: number;
}

export const DEFAULT_BOTANICAL_CONFIG: BotanicalInspectionConfig = {
  petalCount: 38,
  bloomProgress: 0.68,
  separationProgress: 0,
  petalWidth: 1.0,
  curvature: 1.0,
  cupping: 1.0,
  edgeCurl: 1.0,
  windStrength: 1.0,
  baseColorHex: '#420d1d',
  midColorHex: '#a42e4d',
  tipColorHex: '#eba4af',
  keyIntensity: 1.1,
  warmth: 0.6,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Coherent procedural living rose organism:
 * - 38 instanced golden-angle parametric petals (1 draw call) with GPU deformed normals
 * - Receptacle calyx + 5 articulated sepals that part as the bud opens
 * - Curved tapered stem + 3 botanical leaves
 * - Flower stamen heart nestled inside inner whorls
 */
export class FlowerEngine {
  private readonly root = new THREE.Group();
  private readonly headGroup = new THREE.Group();

  private readonly sharedPetalGeometry: THREE.BufferGeometry;
  private readonly petalMaterialHandle = createPetalMaterial();
  private petalMesh: THREE.InstancedMesh | null = null;
  private petalConfigs: PetalSurfaceParams[] = [];

  // Receptacle, sepals, stem, leaves, center bud heart
  private readonly stemGeometry: THREE.TubeGeometry;
  private readonly foliageMaterial: THREE.MeshStandardMaterial;
  private readonly stemMesh: THREE.Mesh;

  private readonly calyxGeometry: THREE.LatheGeometry;
  private readonly calyxMesh: THREE.Mesh;

  private readonly sepalGeometry: THREE.BufferGeometry;
  private readonly sepalPivots: THREE.Group[] = [];

  private readonly leafGeometry: THREE.BufferGeometry;
  private readonly leafMeshes: THREE.Mesh[] = [];

  private readonly heartGeometry: THREE.SphereGeometry;
  private readonly heartMaterial: THREE.MeshStandardMaterial;
  private readonly heartMesh: THREE.Mesh;

  private readonly stamenGeometry: THREE.CylinderGeometry;
  private readonly stamenMaterial: THREE.MeshStandardMaterial;
  private readonly stamenMesh: THREE.InstancedMesh;

  private readonly haloTexture: THREE.CanvasTexture | null;
  private readonly haloMaterial: THREE.SpriteMaterial;
  private readonly haloSprite: THREE.Sprite;

  private currentPetalCount: number;
  private disposed = false;

  constructor(initialCount = DEFAULT_BOTANICAL_CONFIG.petalCount) {
    this.currentPetalCount = initialCount;
    this.sharedPetalGeometry = createSharedPetalBufferGeometry({
      widthSegments: 26,
      lengthSegments: 30,
    });

    this.foliageMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#537949'),
      emissive: new THREE.Color('#1a2c15'),
      emissiveIntensity: 0.62,
      roughness: 0.46,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    // 1. Gently curved botanical stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.22, 0),
      new THREE.Vector3(0.03, -0.75, 0.04),
      new THREE.Vector3(-0.04, -1.42, 0.02),
      new THREE.Vector3(0.02, -2.15, -0.05),
    ]);
    this.stemGeometry = new THREE.TubeGeometry(stemCurve, 28, 0.042, 10, false);
    this.stemMesh = new THREE.Mesh(this.stemGeometry, this.foliageMaterial);
    this.root.add(this.stemMesh);

    // 2. Calyx receptacle cup cradling the base of the rose
    const calyxPoints = [
      new THREE.Vector2(0.025, -0.26),
      new THREE.Vector2(0.055, -0.22),
      new THREE.Vector2(0.115, -0.14),
      new THREE.Vector2(0.125, -0.06),
      new THREE.Vector2(0.065, -0.02),
    ];
    this.calyxGeometry = new THREE.LatheGeometry(calyxPoints, 20);
    this.calyxMesh = new THREE.Mesh(this.calyxGeometry, this.foliageMaterial);
    this.headGroup.add(this.calyxMesh);

    // 3. Five tapered botanical sepals articulated around the calyx
    this.sepalGeometry = this.createSepalGeometry();
    for (let i = 0; i < 5; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      const angle = (i / 5) * Math.PI * 2 + 0.25;
      pivot.rotation.y = angle;
      pivot.position.set(Math.sin(angle) * 0.115, -0.09, Math.cos(angle) * 0.115);
      const sepal = new THREE.Mesh(this.sepalGeometry, this.foliageMaterial);
      pivot.add(sepal);
      this.sepalPivots.push(pivot);
      this.headGroup.add(pivot);
    }

    // 4. Three curved botanical stem leaves
    this.leafGeometry = this.createLeafGeometry();
    const leafSpecs = [
      { y: -0.72, rotY: 0.4, tiltZ: 0.65, scale: 0.82 },
      { y: -1.16, rotY: 2.65, tiltZ: 0.72, scale: 0.95 },
      { y: -1.58, rotY: -1.35, tiltZ: 0.68, scale: 0.88 },
    ];
    for (const spec of leafSpecs) {
      const leaf = new THREE.Mesh(this.leafGeometry, this.foliageMaterial);
      leaf.position.set(0, spec.y, 0);
      leaf.rotation.set(0.18, spec.rotY, spec.tiltZ);
      leaf.scale.setScalar(spec.scale);
      this.leafMeshes.push(leaf);
      this.root.add(leaf);
    }

    // 5. Warm soft stamen center + 24 curved filaments + delicate optical core halo
    this.heartGeometry = new THREE.SphereGeometry(0.085, 16, 12);
    this.heartMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e6b788'),
      emissive: new THREE.Color('#6f3042'),
      emissiveIntensity: 0.62,
      roughness: 0.38,
    });
    this.heartMesh = new THREE.Mesh(this.heartGeometry, this.heartMaterial);
    this.heartMesh.position.set(0, 0.02, 0);
    this.headGroup.add(this.heartMesh);

    this.stamenGeometry = new THREE.CylinderGeometry(0.0025, 0.006, 0.14, 6);
    this.stamenGeometry.translate(0, 0.06, 0);
    this.stamenMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f7dfad'),
      emissive: new THREE.Color('#d29556'),
      emissiveIntensity: 0.72,
      roughness: 0.36,
    });
    const stamenCount = 24;
    this.stamenMesh = new THREE.InstancedMesh(this.stamenGeometry, this.stamenMaterial, stamenCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < stamenCount; i++) {
      const a = (i / stamenCount) * Math.PI * 2 + (i % 2) * 0.14;
      const ring = i % 2 === 0 ? 0.055 : 0.095;
      dummy.position.set(Math.cos(a) * ring, -0.02, Math.sin(a) * ring);
      dummy.rotation.set(0, -a, 0.42 + (i % 3) * 0.14);
      dummy.scale.setScalar(0.82 + (i % 3) * 0.12);
      dummy.updateMatrix();
      this.stamenMesh.setMatrixAt(i, dummy.matrix);
    }
    this.stamenMesh.instanceMatrix.needsUpdate = true;
    this.headGroup.add(this.stamenMesh);

    this.haloTexture = this.createRadialHaloTexture();
    this.haloMaterial = new THREE.SpriteMaterial({
      map: this.haloTexture,
      color: new THREE.Color('#ffdcb8'),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.haloSprite = new THREE.Sprite(this.haloMaterial);
    this.haloSprite.position.set(0, 0.18, 0);
    this.haloSprite.scale.set(1.35, 1.35, 1);
    this.headGroup.add(this.haloSprite);

    // 6. Instanced rose petals
    this.rebuildPetalInstances(this.currentPetalCount);
    this.root.add(this.headGroup);
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public getPetalConfigs(): readonly PetalSurfaceParams[] {
    return this.petalConfigs;
  }

  public getStats(): { petalCount: number; vertexCount: number; drawCallsEstimate: number } {
    const vertsPerPetal = this.sharedPetalGeometry.getAttribute('position').count;
    return {
      petalCount: this.currentPetalCount,
      vertexCount:
        this.currentPetalCount * vertsPerPetal +
        this.stemGeometry.getAttribute('position').count +
        this.calyxGeometry.getAttribute('position').count,
      drawCallsEstimate: 10,
    };
  }

  public setPetalCount(count: number): void {
    const safeCount = Math.max(12, Math.min(54, Math.round(count)));
    if (safeCount === this.currentPetalCount) return;
    this.currentPetalCount = safeCount;
    this.rebuildPetalInstances(safeCount);
  }

  public update(params: {
    config: BotanicalInspectionConfig;
    elapsedSeconds: number;
    reducedMotion: boolean;
    opacity: number;
    scale?: number;
    celestialShift: number;
    formMorph?: number;
    improvedBotanical?: boolean;
    opticalEffectsEnabled?: boolean;
    tapStrength: number;
    tapWorldPos: THREE.Vector3;
    lighting?: {
      keyDir: THREE.Vector3;
      keyColor: THREE.Color;
      keyIntensity: number;
      rimColor: THREE.Color;
    };
  }): void {
    if (this.disposed) return;

    if (params.config.petalCount !== this.currentPetalCount) {
      this.setPetalCount(params.config.petalCount);
    }

    const alpha = clamp(params.opacity, 0, 1);
    if (alpha <= 0.004) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    this.root.scale.setScalar(params.scale ?? 1.0);

    const motionScale = params.reducedMotion ? 0.14 : 1.0;
    const bloom = clamp(params.config.bloomProgress, 0, 1);
    const sep = clamp(params.config.separationProgress, 0, 1);

    // Gentle living sway of entire stem/head under idle breeze & tap impulse
    const swayX =
      Math.sin(params.elapsedSeconds * 0.72 * motionScale) *
        0.032 *
        params.config.windStrength *
        motionScale +
      params.tapStrength * 0.045 * motionScale * Math.sin(params.elapsedSeconds * 6.5);
    const swayZ =
      Math.cos(params.elapsedSeconds * 0.58 * motionScale) *
        0.026 *
        params.config.windStrength *
        motionScale;
    this.root.rotation.set(swayX, 0, swayZ);

    // Sepals clasp the closed bud vertically, parting outward as bloom opens
    const sepalOpen = smoothstep(0.05, 0.58, bloom);
    for (let i = 0; i < this.sepalPivots.length; i++) {
      const pivot = this.sepalPivots[i];
      pivot.rotation.x = -0.12 + sepalOpen * 1.18;
    }

    // Keep stem/leaves visible cleanly for Rose & Lotus, gently fade out once orbital Celestial Star Flower hovers in space
    const formMorph = clamp(params.formMorph ?? 0, 0, 2);
    const orbitalLift = Math.max(0, formMorph - 1.05) / 0.95;
    const stemVisibility = (1 - smoothstep(0.18, 0.65, sep)) * (1 - smoothstep(0.1, 0.75, orbitalLift));
    const heartVisibility = (1 - smoothstep(0.02, 0.28, sep)) + smoothstep(0.9, 1.8, formMorph);
    const foliageAlpha = alpha * stemVisibility;
    const heartAlpha = alpha * heartVisibility;
    const showFoliage = foliageAlpha > 0.02;
    this.stemMesh.visible = showFoliage;
    this.calyxMesh.visible = showFoliage;
    const showCenter = heartAlpha > 0.02 && bloom > 0.12;
    this.heartMesh.visible = showCenter;
    const useImproved = params.improvedBotanical ?? true;
    this.stamenMesh.visible = showCenter && useImproved;
    const opticalOn = params.opticalEffectsEnabled ?? true;
    this.haloSprite.visible = useImproved && opticalOn && alpha > 0.05 && sep < 0.45;
    for (const s of this.sepalPivots) s.visible = showFoliage;
    for (const l of this.leafMeshes) l.visible = showFoliage;

    this.foliageMaterial.transparent = foliageAlpha < 0.99;
    this.foliageMaterial.opacity = foliageAlpha;
    this.heartMaterial.transparent = heartAlpha < 0.99;
    this.heartMaterial.opacity = heartAlpha;
    this.stamenMaterial.transparent = heartAlpha < 0.99;
    this.stamenMaterial.opacity = heartAlpha;

    // Disable depthWrite while fading or detaching so translucent floating petals
    // never carve background-colored silhouettes out of particles behind them.
    const isSolidWhole = alpha >= 0.96 && sep < 0.06;
    this.petalMaterialHandle.material.depthWrite = isSolidWhole;
    if (this.petalMesh) {
      this.petalMesh.renderOrder = isSolidWhole ? 1 : 3;
    }

    // Update petal shader uniforms
    const u = this.petalMaterialHandle.material.uniforms;
    u.uBloomProgress.value = bloom;
    u.uSeparationProgress.value = sep;
    u.uPetalWidth.value = params.config.petalWidth;
    u.uCurvature.value = params.config.curvature;
    u.uCupping.value = params.config.cupping;
    u.uEdgeCurl.value = params.config.edgeCurl;
    u.uWindStrength.value = params.config.windStrength;
    u.uTime.value = params.elapsedSeconds;
    u.uMotionScale.value = motionScale;
    u.uTapStrength.value = params.tapStrength;
    u.uTapWorldPos.value.copy(params.tapWorldPos);
    u.uBaseColor.value.set(params.config.baseColorHex);
    u.uMidColor.value.set(params.config.midColorHex);
    u.uTipColor.value.set(params.config.tipColorHex);
    u.uKeyIntensity.value = params.lighting
      ? params.lighting.keyIntensity
      : params.config.keyIntensity;
    u.uOpacity.value = alpha;
    u.uCelestialShift.value = clamp(params.celestialShift, 0, 1);
    u.uFormMorph.value = formMorph;
    u.uImprovedBotanical.value = useImproved ? 1.0 : 0.0;
    const celHeartT = smoothstep(0.6, 1.6, formMorph);
    this.heartMaterial.color.set('#e6b788').lerp(new THREE.Color('#9ec4ff'), celHeartT);
    this.heartMaterial.emissive.set('#6f3042').lerp(new THREE.Color('#3b6cb8'), celHeartT);
    this.heartMaterial.emissiveIntensity = 0.52 + Math.max(0, formMorph - 0.5) * 0.65;
    this.stamenMaterial.color.set('#f7dfad').lerp(new THREE.Color('#b6d6ff'), celHeartT);
    this.stamenMaterial.emissive.set('#d29556').lerp(new THREE.Color('#5c90eb'), celHeartT);
    this.haloMaterial.color.set('#ffb8cf').lerp(new THREE.Color('#8bc2ff'), celHeartT);
    this.haloMaterial.opacity =
      alpha * (0.20 + Math.max(0, formMorph) * 0.22) * (1 - sep * 0.8);

    if (params.lighting) {
      u.uKeyLightDir.value.copy(params.lighting.keyDir);
      u.uKeyLightColor.value.copy(params.lighting.keyColor);
      u.uRimLightColor.value.copy(params.lighting.rimColor);
    } else {
      // Subtle warm vs cool light tint
      const w = clamp(params.config.warmth, 0, 1);
      u.uKeyLightColor.value.setRGB(
        1.0,
        0.86 + w * 0.06,
        0.76 + (1 - w) * 0.2,
      );
      u.uRimLightColor.value.setRGB(
        0.78 + w * 0.16 - params.celestialShift * 0.28,
        0.58 + params.celestialShift * 0.18,
        0.66 + params.celestialShift * 0.34,
      );
    }
  }

  public buildRoseUniformSnapshot(config: BotanicalInspectionConfig, elapsedSeconds: number, reducedMotion: boolean, tapStrength: number): RoseUniformParams {
    return {
      bloomProgress: config.bloomProgress,
      separationProgress: config.separationProgress,
      petalWidth: config.petalWidth,
      curvature: config.curvature,
      cupping: config.cupping,
      edgeCurl: config.edgeCurl,
      windStrength: config.windStrength,
      elapsedSeconds,
      motionScale: reducedMotion ? 0.14 : 1.0,
      tapStrength,
      tapLocalPos: { x: 0, y: 0, z: 0 },
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.petalMesh) {
      this.headGroup.remove(this.petalMesh);
      this.petalMesh.geometry.dispose();
      this.petalMesh = null;
    }
    this.sharedPetalGeometry.dispose();
    this.petalMaterialHandle.dispose();
    this.stemGeometry.dispose();
    this.calyxGeometry.dispose();
    this.sepalGeometry.dispose();
    this.leafGeometry.dispose();
    this.heartGeometry.dispose();
    this.stamenGeometry.dispose();
    this.foliageMaterial.dispose();
    this.heartMaterial.dispose();
    this.stamenMaterial.dispose();
    this.haloMaterial.dispose();
    this.haloTexture?.dispose();
    this.root.clear();
  }

  private createRadialHaloTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(0.32, 'rgba(255, 225, 240, 0.36)');
    g.addColorStop(0.7, 'rgba(210, 180, 255, 0.08)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private rebuildPetalInstances(count: number): void {
    if (this.petalMesh) {
      this.headGroup.remove(this.petalMesh);
      this.petalMesh.geometry.dispose();
      this.petalMesh = null;
    }

    this.petalConfigs = buildRosePetalConfigs(count);
    const geom = this.sharedPetalGeometry.clone();

    const cfgAttr = new Float32Array(count * 4);
    const styleAttr = new Float32Array(count * 4);
    const detachAttr = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const p = this.petalConfigs[i];
      const i4 = i * 4;
      cfgAttr[i4] = p.layerNorm;
      cfgAttr[i4 + 1] = p.goldenAngle;
      cfgAttr[i4 + 2] = p.widthScale;
      cfgAttr[i4 + 3] = p.lengthScale;

      styleAttr[i4] = p.seed01;
      styleAttr[i4 + 1] = p.baseTilt;
      styleAttr[i4 + 2] = p.radialOffset;
      styleAttr[i4 + 3] = p.maxOpenAngle;

      detachAttr[i4] = p.detachOrder;
      detachAttr[i4 + 1] = p.flightYaw;
      detachAttr[i4 + 2] = p.flightLift;
      detachAttr[i4 + 3] = p.flightSpread;
    }

    geom.setAttribute('aPetalConfig', new THREE.InstancedBufferAttribute(cfgAttr, 4));
    geom.setAttribute('aPetalStyle', new THREE.InstancedBufferAttribute(styleAttr, 4));
    geom.setAttribute('aPetalDetach', new THREE.InstancedBufferAttribute(detachAttr, 4));

    const mesh = new THREE.InstancedMesh(
      geom,
      this.petalMaterialHandle.material,
      count,
    );
    mesh.frustumCulled = false;
    const identity = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, identity);
    }
    mesh.instanceMatrix.needsUpdate = true;

    this.petalMesh = mesh;
    this.headGroup.add(mesh);
  }

  private createSepalGeometry(): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.068, 0.10, 0.048, 0.30, 0, 0.52);
    shape.bezierCurveTo(-0.048, 0.30, -0.068, 0.10, 0, 0);
    const geom = new THREE.ShapeGeometry(shape, 10);
    // Hug the lower bud gracefully before curling slightly outward near the point
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = clamp(y / 0.52, 0, 1);
      pos.setZ(i, Math.sin(t * Math.PI) * 0.075 - t * t * 0.045);
    }
    geom.computeVertexNormals();
    return geom;
  }

  private createLeafGeometry(): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.18, 0.14, 0.22, 0.42, 0, 0.62);
    shape.bezierCurveTo(-0.22, 0.42, -0.18, 0.14, 0, 0);
    const geom = new THREE.ShapeGeometry(shape, 12);
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = clamp(y / 0.62, 0, 1);
      // Graceful botanical arch & midrib V-fold
      pos.setZ(i, -t * t * 0.14 + Math.abs(x) * 0.25);
    }
    geom.computeVertexNormals();
    return geom;
  }
}
