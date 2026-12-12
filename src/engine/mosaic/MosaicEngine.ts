import * as THREE from 'three';
import type {
  MosaicAssignmentResult,
  MosaicTileAssignment,
} from './MosaicAssigner.ts';

const MOSAIC_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aTileTarget; // x: targetX, y: targetY, z: tileW, w: tileH
  attribute vec4 aTileFlight; // x: startX, y: startY, z: startZ, w: stagger
  attribute vec4 aTileAtlas;  // x: uOff, y: vOff, z: uScale, w: vScale
  attribute vec3 aTileTint;   // multiplier RGB (subtle balanced hero matching)

  uniform float uAssemblyProgress; // 0: scattered streams -> 0.55: converging -> 1: locked mosaic
  uniform float uOpacity;
  uniform float uHeroFade;         // 0..1 reduces balancing tint during close macro look
  uniform float uTime;
  uniform float uMotionScale;

  varying vec2 vAtlasUv;
  varying vec2 vLocalUv;
  varying vec3 vTint;
  varying float vAlpha;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  }

  void main() {
    vLocalUv = uv;
    vAtlasUv = aTileAtlas.xy + uv * aTileAtlas.zw;
    vTint = mix(vec3(1.0), aTileTint, clamp(1.0 - uHeroFade, 0.25, 1.0));

    float stagger = aTileFlight.w * 0.42;
    float localT = clamp((uAssemblyProgress - stagger) / max(0.001, 1.0 - stagger), 0.0, 1.0);
    float e = easeInOutCubic(localT);
    float arc = sin(e * 3.14159265);

    // Gently float & tumble in curved 3D stream before settling flat on target grid
    float seed = aTileFlight.w;
    float idleAngle = (1.0 - e) * (0.45 * sin(uTime * 0.75 * uMotionScale + seed * 19.0) + seed * 1.4 - 0.7);
    float cosA = cos(idleAngle);
    float sinA = sin(idleAngle);

    float tileW = aTileTarget.z * mix(1.45, 0.96, e);
    float tileH = aTileTarget.w * mix(1.45, 0.96, e);

    vec3 localPos = vec3(position.x * tileW, position.y * tileH, 0.0);
    // Tumble in Y/Z while in flight, lock cleanly planar at e == 1
    vec3 rotPos = vec3(
      localPos.x * cosA,
      localPos.y,
      localPos.x * sinA
    );

    vec3 startPos = aTileFlight.xyz + vec3(
      sin(uTime * 0.55 * uMotionScale + seed * 12.0) * 0.14 * (1.0 - e),
      cos(uTime * 0.48 * uMotionScale + seed * 9.0) * 0.12 * (1.0 - e),
      0.0
    );
    vec3 endPos = vec3(aTileTarget.xy, -0.014);

    vec3 worldCenter = mix(startPos, endPos, e) + vec3(
      cos(seed * 6.283) * arc * 0.48,
      sin(seed * 6.283) * arc * 0.36,
      arc * (0.85 + seed * 0.65)
    );

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldCenter + rotPos, 1.0);
    vAlpha = uOpacity * (0.35 + 0.65 * smoothstep(0.0, 0.18, uAssemblyProgress + 0.25));
  }
`;

const MOSAIC_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlasMap;

  varying vec2 vAtlasUv;
  varying vec2 vLocalUv;
  varying vec3 vTint;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;

    vec4 texel = texture2D(uAtlasMap, vAtlasUv);

    // Crisp subtle warm border seam between miniature photo tiles
    float dX = min(vLocalUv.x, 1.0 - vLocalUv.x);
    float dY = min(vLocalUv.y, 1.0 - vLocalUv.y);
    float seam = smoothstep(0.0, 0.035, min(dX, dY));

    vec3 col = texel.rgb * vTint * (0.78 + 0.22 * seam);
    gl_FragColor = vec4(col, vAlpha * seam);
    #include <colorspace_fragment>
  }
`;

export interface MosaicPickResult {
  tile: MosaicTileAssignment;
  worldPosition: THREE.Vector3;
}

/**
 * Single-draw-call InstancedMesh photographic mosaic using a packed 4×4 GPU texture atlas.
 * Supports smooth 3D spatial assembly, Hero pullback handoff, and tile raycast selection.
 */
export class MosaicEngine {
  private readonly root = new THREE.Group();
  private readonly sharedQuad: THREE.PlaneGeometry;
  private readonly material: THREE.ShaderMaterial;
  private mesh: THREE.InstancedMesh | null = null;
  private assignment: MosaicAssignmentResult | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcVec = new THREE.Vector2();
  private disposed = false;

  constructor(initialAssignment: MosaicAssignmentResult, atlasTexture: THREE.Texture) {
    this.sharedQuad = new THREE.PlaneGeometry(1, 1, 1, 1);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      uniforms: {
        uAtlasMap: { value: atlasTexture },
        uAssemblyProgress: { value: 0 },
        uOpacity: { value: 0 },
        uHeroFade: { value: 0 },
        uTime: { value: 0 },
        uMotionScale: { value: 1 },
      },
      vertexShader: MOSAIC_VERTEX_SHADER,
      fragmentShader: MOSAIC_FRAGMENT_SHADER,
    });

    this.setAssignment(initialAssignment, atlasTexture);
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public getStats(): { tileCount: number; cols: number; rows: number } {
    if (!this.assignment) return { tileCount: 0, cols: 0, rows: 0 };
    return {
      tileCount: this.assignment.tileCount,
      cols: this.assignment.cols,
      rows: this.assignment.rows,
    };
  }

  public setAssignment(
    assignment: MosaicAssignmentResult,
    atlasTexture: THREE.Texture,
  ): void {
    if (this.disposed) return;

    this.assignment = assignment;
    this.material.uniforms.uAtlasMap.value = atlasTexture;

    if (this.mesh) {
      this.root.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }

    const n = Math.max(1, assignment.tileCount);
    const geom = this.sharedQuad.clone();

    const targets = new Float32Array(n * 4);
    const flights = new Float32Array(n * 4);
    const atlas = new Float32Array(n * 4);
    const tints = new Float32Array(n * 3);

    for (let i = 0; i < n; i++) {
      const tile = assignment.tiles[i];
      const i4 = i * 4;
      const i3 = i * 3;

      targets[i4] = tile.targetX;
      targets[i4 + 1] = tile.targetY;
      targets[i4 + 2] = tile.tileWidth;
      targets[i4 + 3] = tile.tileHeight;

      const theta = tile.seed01 * Math.PI * 2 + (tile.col * 0.31 - tile.row * 0.27);
      const radial = 1.4 + tile.seed01 * 2.8;
      flights[i4] = Math.cos(theta) * radial;
      flights[i4 + 1] = Math.sin(theta) * radial * 0.72 + (tile.seed01 - 0.5) * 0.9;
      flights[i4 + 2] = 0.8 + tile.seed01 * 2.6;
      flights[i4 + 3] = tile.staggerOrder;

      atlas[i4] = tile.atlasU;
      atlas[i4 + 1] = tile.atlasV;
      atlas[i4 + 2] = tile.atlasScaleU;
      atlas[i4 + 3] = tile.atlasScaleV;

      tints[i3] = tile.tintR;
      tints[i3 + 1] = tile.tintG;
      tints[i3 + 2] = tile.tintB;
    }

    geom.setAttribute('aTileTarget', new THREE.InstancedBufferAttribute(targets, 4));
    geom.setAttribute('aTileFlight', new THREE.InstancedBufferAttribute(flights, 4));
    geom.setAttribute('aTileAtlas', new THREE.InstancedBufferAttribute(atlas, 4));
    geom.setAttribute('aTileTint', new THREE.InstancedBufferAttribute(tints, 3));

    const instMesh = new THREE.InstancedMesh(geom, this.material, n);
    instMesh.frustumCulled = false;
    instMesh.renderOrder = 2;

    const identity = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      instMesh.setMatrixAt(i, identity);
    }
    instMesh.instanceMatrix.needsUpdate = true;

    this.mesh = instMesh;
    this.root.add(instMesh);
  }

  public update(params: {
    opacity: number;
    assemblyProgress: number;
    heroFade: number;
    elapsedSeconds: number;
    reducedMotion: boolean;
  }): void {
    if (this.disposed || !this.mesh) return;

    const alpha = Math.max(0, Math.min(1, params.opacity));
    if (alpha <= 0.004) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    const u = this.material.uniforms;
    u.uOpacity.value = alpha;
    u.uAssemblyProgress.value = Math.max(0, Math.min(1, params.assemblyProgress));
    u.uHeroFade.value = Math.max(0, Math.min(1, params.heroFade));
    u.uTime.value = params.elapsedSeconds;
    u.uMotionScale.value = params.reducedMotion ? 0.14 : 1.0;
  }

  /**
   * Raycasts against the assembled mosaic grid so a confirmed tap selects the exact miniature tile.
   */
  public pickTileAtNdc(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
  ): MosaicPickResult | null {
    if (
      this.disposed ||
      !this.root.visible ||
      !this.assignment ||
      this.material.uniforms.uAssemblyProgress.value < 0.72
    ) {
      return null;
    }

    // Analytic intersection on mosaic plane `z = -0.014` avoids rebuilding CPU bounding boxes
    this.ndcVec.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndcVec, camera);
    const hitPoint = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.014);
    const hit = this.raycaster.ray.intersectPlane(plane, hitPoint);
    if (!hit) return null;

    const { planeWidth, planeHeight, cols, rows, tiles } = this.assignment;
    const uNorm = (hitPoint.x + planeWidth * 0.5) / planeWidth;
    const vNorm = (hitPoint.y + planeHeight * 0.5) / planeHeight;
    if (uNorm < 0 || uNorm > 1 || vNorm < 0 || vNorm > 1) return null;

    const col = Math.max(0, Math.min(cols - 1, Math.floor(uNorm * cols)));
    const row = Math.max(0, Math.min(rows - 1, Math.floor(vNorm * rows)));
    const tile = tiles[row * cols + col];
    if (!tile) return null;

    return {
      tile,
      worldPosition: hitPoint,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.mesh) {
      this.root.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    this.sharedQuad.dispose();
    this.material.dispose();
    this.root.clear();
  }
}
