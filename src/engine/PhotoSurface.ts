import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';

const PHOTO_SURFACE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PHOTO_SURFACE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform vec3 uTapWorldPos;
  uniform float uDisturbanceRadius;
  uniform float uDisturbanceEnvelope;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    if (uOpacity <= 0.002) discard;

    vec4 texel = texture2D(uMap, vUv);

    // Subtle soft frame feathering at the very outer 0.8% edge to prevent harsh aliasing.
    float edgeX = smoothstep(0.0, 0.008, vUv.x) * smoothstep(1.0, 0.992, vUv.x);
    float edgeY = smoothstep(0.0, 0.008, vUv.y) * smoothstep(1.0, 0.992, vUv.y);
    float edgeAlpha = edgeX * edgeY;

    // Localized tap reveal: dissolves only the tapped neighborhood back into particles.
    float localReveal = 0.0;
    if (uDisturbanceEnvelope > 0.001) {
      float dist = length(vWorldPos.xy - uTapWorldPos.xy);
      localReveal = clamp(uDisturbanceEnvelope * 1.25, 0.0, 1.0)
        * smoothstep(uDisturbanceRadius * 0.98, uDisturbanceRadius * 0.14, dist);
    }

    float finalAlpha = uOpacity * edgeAlpha * (1.0 - localReveal * 0.96);
    if (finalAlpha <= 0.002) discard;

    // Preserve original untinted photograph colors faithfully.
    gl_FragColor = vec4(texel.rgb, finalAlpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Renders the crisp, aspect-preserved high-detail photographic surface during resting states
 * with exact world-space alignment and localized tap reveal into the particle field.
 */
export class PhotoSurface {
  private readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.ShaderMaterial;
  private currentTexture: THREE.Texture | null = null;
  private disposed = false;

  constructor() {
    this.geometry = new THREE.PlaneGeometry(1, 1, 1, 1);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: null },
        uOpacity: { value: 0 },
        uTapWorldPos: { value: new THREE.Vector3(0, 0, 0) },
        uDisturbanceRadius: { value: 0.78 },
        uDisturbanceEnvelope: { value: 0 },
      },
      vertexShader: PHOTO_SURFACE_VERTEX_SHADER,
      fragmentShader: PHOTO_SURFACE_FRAGMENT_SHADER,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.position.set(0, 0, -0.002);
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  public getObject(): THREE.Mesh {
    return this.mesh;
  }

  public update(params: {
    texture: THREE.Texture | null;
    planeWidth: number;
    planeHeight: number;
    opacity: number;
    tapWorldPos: THREE.Vector3;
    disturbanceRadius: number;
    disturbanceEnvelope: number;
  }): void {
    if (this.disposed) return;

    const clampedOpacity = clamp01(params.opacity);
    if (!params.texture || clampedOpacity <= 0.002) {
      this.mesh.visible = false;
      this.material.uniforms.uOpacity.value = 0;
      return;
    }

    if (this.currentTexture !== params.texture) {
      this.currentTexture = params.texture;
      this.material.uniforms.uMap.value = params.texture;
    }

    this.mesh.scale.set(params.planeWidth, params.planeHeight, 1);
    this.mesh.visible = true;

    const u = this.material.uniforms;
    u.uOpacity.value = clampedOpacity;
    u.uTapWorldPos.value.copy(params.tapWorldPos);
    u.uDisturbanceRadius.value = params.disturbanceRadius;
    u.uDisturbanceEnvelope.value = clamp01(params.disturbanceEnvelope);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.currentTexture = null;
    this.geometry.dispose();
    this.material.dispose();
  }
}
