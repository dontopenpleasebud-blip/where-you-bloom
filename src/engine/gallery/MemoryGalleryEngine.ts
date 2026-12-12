import * as THREE from 'three';
import { computePortraitPlaneSize } from '../PhotoSampler.ts';

const GALLERY_CARD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GALLERY_CARD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uFocusMix;
  uniform vec3 uBorderColor;

  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.004) discard;

    vec4 texel = texture2D(uMap, vUv);

    // Delicate outer rim hairline frame without altering portrait interior colors
    float distEdgeX = min(vUv.x, 1.0 - vUv.x);
    float distEdgeY = min(vUv.y, 1.0 - vUv.y);
    float edgeDist = min(distEdgeX, distEdgeY);
    float borderLine = smoothstep(0.016, 0.009, edgeDist) * (1.0 - smoothstep(0.006, 0.001, edgeDist));
    float softFeather = smoothstep(0.0, 0.007, edgeDist);

    vec3 col = mix(texel.rgb, uBorderColor, borderLine * mix(0.55, 0.9, uFocusMix));
    float alpha = uOpacity * softFeather;
    if (alpha <= 0.004) discard;

    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

export interface GalleryMemoryDescriptor {
  photoIndex: number;
  width: number;
  height: number;
  texture: THREE.Texture | null;
}

export interface GalleryUpdateParams {
  visibility: number;
  galleryProgress: number;
  spacing: number;
  aspect: number;
  elapsedSeconds: number;
  reducedMotion: boolean;
  focusedPhotoIndex: number | null;
  descriptors: readonly GalleryMemoryDescriptor[];
}

export interface GalleryPickResult {
  photoIndex: number;
  worldPosition: THREE.Vector3;
}

const MAX_GALLERY_CARDS = 7;

/**
 * Interactive 3D Spatial Memory Gallery arranging photographs along a fluid,
 * curved depth arc with parallax floating motion, mobile-safe focal priority,
 * and exact world-space raycast picking for unobstructed memory focus.
 */
export class MemoryGalleryEngine {
  private readonly root = new THREE.Group();
  private readonly sharedGeometry: THREE.PlaneGeometry;
  private readonly cardMeshes: THREE.Mesh[] = [];
  private readonly cardMaterials: THREE.ShaderMaterial[] = [];
  private readonly cardPhotoIndices: number[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcVec = new THREE.Vector2();
  private disposed = false;

  constructor() {
    this.sharedGeometry = new THREE.PlaneGeometry(1, 1, 1, 1);

    for (let i = 0; i < MAX_GALLERY_CARDS; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        uniforms: {
          uMap: { value: null },
          uOpacity: { value: 0 },
          uFocusMix: { value: 0 },
          uBorderColor: { value: new THREE.Color('#e2be91') },
        },
        vertexShader: GALLERY_CARD_VERTEX_SHADER,
        fragmentShader: GALLERY_CARD_FRAGMENT_SHADER,
      });

      const mesh = new THREE.Mesh(this.sharedGeometry, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.cardMaterials.push(mat);
      this.cardMeshes.push(mesh);
      this.cardPhotoIndices.push(-1);
      this.root.add(mesh);
    }
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public getVisibleCardCount(): number {
    let count = 0;
    for (const m of this.cardMeshes) {
      if (m.visible) count += 1;
    }
    return count;
  }

  public update(params: GalleryUpdateParams): void {
    if (this.disposed) return;

    const vis = Math.max(0, Math.min(1, params.visibility));
    if (vis <= 0.004 || params.descriptors.length === 0) {
      this.root.visible = false;
      for (const m of this.cardMeshes) m.visible = false;
      return;
    }
    this.root.visible = true;

    const motionScale = params.reducedMotion ? 0.14 : 1.0;
    const isNarrow = params.aspect < 0.78;
    const spacing = Math.max(0.6, Math.min(1.8, params.spacing)) * (isNarrow ? 0.68 : 1.0);
    const total = Math.min(MAX_GALLERY_CARDS, params.descriptors.length);
    const centerSlot = Math.floor(total * 0.5);

    // Gentle orbital rotation along arc as gallery progress advances (0..1)
    const sweepOffset = (params.galleryProgress - 0.5) * 1.4;

    for (let i = 0; i < MAX_GALLERY_CARDS; i++) {
      const mesh = this.cardMeshes[i];
      const mat = this.cardMaterials[i];

      if (i >= total || !params.descriptors[i]?.texture) {
        mesh.visible = false;
        this.cardPhotoIndices[i] = -1;
        continue;
      }

      const desc = params.descriptors[i];
      const planeSize = computePortraitPlaneSize(desc.width, desc.height);
      const isFocused =
        params.focusedPhotoIndex !== null && params.focusedPhotoIndex === desc.photoIndex;
      const anyFocused = params.focusedPhotoIndex !== null;

      // Arrange cards in a curved parabolic depth arc rather than a flat wall grid
      const rel = i - centerSlot - sweepOffset * 0.65;
      const arcAngle = rel * 0.42;
      const depthZ = -Math.abs(rel) * 0.85 * spacing - (anyFocused && !isFocused ? 1.4 : 0);
      const arcX = Math.sin(arcAngle) * 2.55 * spacing;
      const arcY = Math.sin(rel * 0.9 + 0.4) * 0.28 + Math.sin(params.elapsedSeconds * 0.75 * motionScale + i * 1.3) * 0.045;

      const cardScale = isFocused ? 0.90 : isNarrow && Math.abs(rel) > 1.35 ? 0.58 : 0.78;
      mesh.scale.set(
        planeSize.planeWidth * cardScale,
        planeSize.planeHeight * cardScale,
        1,
      );

      if (isFocused) {
        mesh.position.set(0, 0.04, 0.12);
        mesh.rotation.set(0, 0, 0);
      } else {
        mesh.position.set(arcX, arcY, depthZ);
        mesh.rotation.set(0, -arcAngle * 0.65, rel * 0.015);
      }

      // On narrow mobile screens, prioritize primary foreground memories to avoid clutter
      const mobileDim = isNarrow ? Math.max(0.18, 1 - Math.abs(rel) * 0.34) : Math.max(0.45, 1 - Math.abs(rel) * 0.16);
      const focusDim = anyFocused && !isFocused ? 0.24 : 1.0;
      const cardOpacity = vis * mobileDim * focusDim;

      mesh.visible = cardOpacity > 0.02;
      mesh.renderOrder = isFocused ? 6 : Math.round(4 - Math.abs(rel));
      this.cardPhotoIndices[i] = desc.photoIndex;

      mat.uniforms.uMap.value = desc.texture;
      mat.uniforms.uOpacity.value = cardOpacity;
      mat.uniforms.uFocusMix.value = isFocused ? 1.0 : 0.0;
    }
  }

  /**
   * Tests a confirmed deliberate pointer tap in NDC (-1..+1) against visible
   * 3D memory planes so users can inspect any individual memory on click/tap.
   */
  public pickMemoryAtNdc(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
  ): GalleryPickResult | null {
    if (this.disposed || !this.root.visible) return null;

    this.ndcVec.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndcVec, camera);

    const visibleMeshes = this.cardMeshes.filter((m) => m.visible);
    if (visibleMeshes.length === 0) return null;

    const hits = this.raycaster.intersectObjects(visibleMeshes, false);
    if (hits.length === 0) return null;

    const hitMesh = hits[0].object as THREE.Mesh;
    const slotIdx = this.cardMeshes.indexOf(hitMesh);
    if (slotIdx < 0) return null;

    const photoIndex = this.cardPhotoIndices[slotIdx];
    if (photoIndex < 0) return null;

    return {
      photoIndex,
      worldPosition: hitMesh.position.clone(),
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sharedGeometry.dispose();
    for (const mat of this.cardMaterials) {
      mat.dispose();
    }
    this.root.clear();
  }
}
