import * as THREE from 'three';

const CRYSTAL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CRYSTAL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform float uIorRim;
  uniform vec3 uKeyLightDir;
  uniform vec3 uCrystalTint;
  uniform vec3 uAccentWarm;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.004) discard;

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyLightDir);

    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.6) * clamp(uIorRim, 0.2, 1.8);

    // Subtle procedural prismatic rim dispersion (restrained silvery sapphire + pearl)
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 48.0);
    float innerFacet = 0.5 + 0.5 * sin(vUv.y * 12.0 + vUv.x * 6.0);
    vec3 prismRim = mix(uCrystalTint, uAccentWarm, fresnel * 0.45 + innerFacet * 0.2);

    vec3 col = mix(uCrystalTint * 0.42, prismRim, 0.65) + vec3(0.95, 0.97, 1.0) * spec * 0.85;
    float alpha = clamp((0.10 + fresnel * 0.68 + spec * 0.45) * uOpacity, 0.0, 0.88);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface CrystalUpdateParams {
  visibility: number;
  revealProgress: number; // 0: clasped prism around center -> 1: gracefully parted open
  iorRim: number;
  separationScale: number;
  elapsedSeconds: number;
  reducedMotion: boolean;
  keyLightDir?: THREE.Vector3;
}

/**
 * Lightweight 3D faceted crystal enclosure (6 sculptural prism blades in 1 shared geometry)
 * with Fresnel edge highlights and clean center reveal leaving the photograph undistorted.
 */
export class CrystalMemoryEngine {
  private readonly root = new THREE.Group();
  private readonly sharedFacetGeometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly facetGroups: THREE.Group[] = [];
  private disposed = false;

  constructor() {
    this.sharedFacetGeometry = this.createPrismFacetGeometry();
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0 },
        uIorRim: { value: 1.0 },
        uKeyLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.5).normalize() },
        uCrystalTint: { value: new THREE.Color('#a4c9f8') },
        uAccentWarm: { value: new THREE.Color('#f4dfc9') },
      },
      vertexShader: CRYSTAL_VERTEX_SHADER,
      fragmentShader: CRYSTAL_FRAGMENT_SHADER,
    });

    const bladeCount = 6;
    for (let i = 0; i < bladeCount; i++) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(this.sharedFacetGeometry, this.material);
      group.add(mesh);
      mesh.renderOrder = 5;
      this.facetGroups.push(group);
      this.root.add(group);
    }
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public getFacetCount(): number {
    return this.facetGroups.length;
  }

  public update(params: CrystalUpdateParams): void {
    if (this.disposed) return;

    const vis = Math.max(0, Math.min(1, params.visibility));
    if (vis <= 0.004) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    const reveal = Math.max(0, Math.min(1, params.revealProgress));
    const smoothOpen = reveal * reveal * (3 - 2 * reveal);
    const motionScale = params.reducedMotion ? 0.12 : 1.0;

    // Part blades softly away from central photograph as reveal completes
    const radiusSpread =
      (0.28 + smoothOpen * 1.48) * Math.max(0.4, Math.min(1.8, params.separationScale));

    this.root.rotation.z =
      (smoothOpen * 0.45 + params.elapsedSeconds * 0.10 * motionScale) * 0.4;

    const count = this.facetGroups.length;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.18;
      const g = this.facetGroups[i];
      const radialX = Math.cos(angle) * radiusSpread;
      const radialY = Math.sin(angle) * radiusSpread;
      const depthZ = 0.45 - smoothOpen * 0.55 + Math.sin(params.elapsedSeconds * 0.8 * motionScale + i) * 0.04;

      g.position.set(radialX, radialY, depthZ);
      g.rotation.set(
        Math.sin(angle) * (0.28 + smoothOpen * 0.55),
        Math.cos(angle) * (0.28 + smoothOpen * 0.55),
        angle + Math.PI * 0.5,
      );
      g.scale.setScalar(1.0 - smoothOpen * 0.22);
    }

    const u = this.material.uniforms;
    // Soften inner glow slightly once open so center portrait remains dominant
    u.uOpacity.value = vis * (1.0 - smoothOpen * 0.28);
    u.uIorRim.value = params.iorRim;
    if (params.keyLightDir) {
      u.uKeyLightDir.value.copy(params.keyLightDir);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sharedFacetGeometry.dispose();
    this.material.dispose();
    this.root.clear();
  }

  private createPrismFacetGeometry(): THREE.BufferGeometry {
    // Elongated beveled diamond crystal blade
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.78);
    shape.quadraticCurveTo(0.42, -0.15, 0.28, 0.52);
    shape.lineTo(0, 0.88);
    shape.lineTo(-0.28, 0.52);
    shape.quadraticCurveTo(-0.42, -0.15, 0, -0.78);

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.06,
    });
    geom.center();
    geom.computeVertexNormals();
    return geom;
  }
}
