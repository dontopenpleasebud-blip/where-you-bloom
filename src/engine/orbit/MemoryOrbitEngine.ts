import * as THREE from 'three';
import type { ParticleFormationBuffer } from '../ParticleEngine.ts';
import type { QualityPresetConfig } from '../types.ts';

const ORBIT_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aOrbit; // x: slot [0..6], y: seed01, z: planeW, w: planeH

  uniform float uTime;
  uniform float uOpacity;
  uniform float uMotionScale;
  uniform float uPixelRatio;
  uniform float uNarrowSpread;
  uniform float uFocusedSlot;
  uniform float uEmergence; // 0 -> emerging from stardust, 1 -> orbiting cleanly

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float slot = aOrbit.x;
    float seed = aOrbit.y;

    float baseAngle = (slot / 7.0) * 6.2831853 + 0.35;
    float orbitSpin = uTime * 0.12 * uMotionScale;
    float theta = baseAngle + orbitSpin;

    // Emphasize 1-2 front-hemisphere memories without cluttering mobile viewports
    float frontness = clamp(0.5 + 0.5 * cos(theta - 1.5707963), 0.0, 1.0);
    bool isSelected = uFocusedSlot >= -0.5 && abs(slot - uFocusedSlot) < 0.25;

    float radiusX = (2.68 + 0.26 * sin(slot * 1.9)) * uNarrowSpread;
    float radiusZ = 1.45;
    // Keep foreground orbiting cards framed above/below the celestial flower cone rather than eclipsing its center
    float centerCross = smoothstep(0.55, 0.0, abs(cos(theta))) * smoothstep(0.0, 0.7, sin(theta));
    float radialLiftY = (mod(slot, 2.0) < 0.5 ? 1.0 : -1.0) * (0.45 + 0.85 * centerCross);
    vec3 slotCenter = vec3(
      cos(theta) * radiusX,
      sin(theta * 2.0 + slot * 1.3) * 0.20 + radialLiftY + 0.14,
      sin(theta) * radiusZ - 0.85
    );

    if (isSelected) {
      slotCenter = vec3(0.0, 0.08, 1.45);
      frontness = 1.0;
    }

    // Emerge radially outward from around the celestial flower core
    float scale = isSelected ? 0.82 : mix(0.26, 0.48, frontness) * mix(0.35, 1.0, uEmergence);
    vec3 localPos = position * scale;

    // Keep particle memories facing viewer gracefully
    float yaw = isSelected ? 0.0 : -cos(theta) * 0.22;
    float cY = cos(yaw);
    float sY = sin(yaw);
    vec3 rotated = vec3(
      localPos.x * cY + localPos.z * sY,
      localPos.y,
      -localPos.x * sY + localPos.z * cY
    );

    vec3 worldPos = mix(vec3(cos(theta) * 0.3, 0.2, -0.4), slotCenter, uEmergence) + rotated;

    vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = clamp(6.0 / max(1.2, -mvPosition.z), 0.35, 2.2);
    float sizePx = (isSelected ? 6.2 : mix(4.6, 6.0, frontness)) * uPixelRatio * depthScale;
    gl_PointSize = clamp(sizePx, 1.5, 18.0);

    float slotAlpha = isSelected ? 0.98 : mix(0.24, 0.92, pow(max(frontness, 0.0001), 1.15));
    vColor = aColor;
    vAlpha = clamp(uOpacity * smoothstep(0.02, 0.35, uEmergence) * slotAlpha, 0.0, 0.98);
  }
`;

const ORBIT_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;
    float disc = smoothstep(0.5, 0.36, dist);
    gl_FragColor = vec4(vColor, disc * vAlpha);
    #include <colorspace_fragment>
  }
`;

export const ORBIT_SLOT_COUNT = 7;

export function getPerMemoryParticleBudget(presetId: QualityPresetConfig['id']): number {
  switch (presetId) {
    case 'conservative':
      return 1600; // 11,200 total orbiting particles
    case 'balanced':
      return 3200; // 22,400 total
    case 'refined':
      return 4600; // 32,200 total
  }
}

export function computeOrbitSlotCenter(
  slot: number,
  elapsedSeconds: number,
  motionScale: number,
  aspect: number,
): THREE.Vector3 {
  const narrowSpread = aspect < 1 ? Math.max(0.56, Math.min(1, aspect + 0.14)) : 1.0;
  const baseAngle = (slot / ORBIT_SLOT_COUNT) * Math.PI * 2 + 0.35;
  const theta = baseAngle + elapsedSeconds * 0.12 * motionScale;
  const radiusX = (2.68 + 0.26 * Math.sin(slot * 1.9)) * narrowSpread;
  const radiusZ = 1.45;
  const sTheta = Math.sin(theta);
  const cCross = Math.max(0, 1 - Math.abs(Math.cos(theta)) / 0.55) * Math.max(0, Math.min(1, sTheta / 0.7));
  const radialLiftY = (slot % 2 === 0 ? 1 : -1) * (0.45 + 0.85 * cCross);
  return new THREE.Vector3(
    Math.cos(theta) * radiusX,
    Math.sin(theta * 2.0 + slot * 1.3) * 0.20 + radialLiftY + 0.14,
    Math.sin(theta) * radiusZ - 0.85,
  );
}

/**
 * Renders all 7 particle-only photographs orbiting simultaneously around the
 * celestial flower inside ONE single pooled GPU THREE.Points draw call.
 */
export class MemoryOrbitEngine {
  private readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  private readonly maxPerSlot: number;
  private readonly totalCapacity: number;
  private activePerSlot: number;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly orbitAttr: THREE.BufferAttribute;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcVec = new THREE.Vector2();
  private disposed = false;

  constructor(maxPerSlot = 4600) {
    this.maxPerSlot = maxPerSlot;
    this.totalCapacity = maxPerSlot * ORBIT_SLOT_COUNT;
    this.activePerSlot = maxPerSlot;

    this.posAttr = new THREE.BufferAttribute(new Float32Array(this.totalCapacity * 3), 3);
    this.colAttr = new THREE.BufferAttribute(new Float32Array(this.totalCapacity * 3), 3);
    this.orbitAttr = new THREE.BufferAttribute(new Float32Array(this.totalCapacity * 4), 4);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colAttr);
    this.geometry.setAttribute('aOrbit', this.orbitAttr);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uMotionScale: { value: 1 },
        uPixelRatio: { value: 1 },
        uNarrowSpread: { value: 1 },
        uFocusedSlot: { value: -1 },
        uEmergence: { value: 1 },
      },
      vertexShader: ORBIT_VERTEX_SHADER,
      fragmentShader: ORBIT_FRAGMENT_SHADER,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    this.points.visible = false;
  }

  public getObject(): THREE.Points {
    return this.points;
  }

  public getActiveParticleCount(): number {
    return this.activePerSlot * ORBIT_SLOT_COUNT;
  }

  /**
   * Populates the pooled orbit vertex buffers from the 7 shuffled photo buffers.
   * Interleaved by particle rank `k` across all 7 slots so `setDrawRange` scales
   * uniformly across all 7 orbiting frames in O(1) time.
   */
  public setSlotFormations(buffers: readonly ParticleFormationBuffer[]): void {
    if (this.disposed || buffers.length === 0) return;

    const posArr = this.posAttr.array as Float32Array;
    const colArr = this.colAttr.array as Float32Array;
    const orbArr = this.orbitAttr.array as Float32Array;

    for (let k = 0; k < this.maxPerSlot; k++) {
      for (let slot = 0; slot < ORBIT_SLOT_COUNT; slot++) {
        const src = buffers[slot % buffers.length];
        const outIdx = k * ORBIT_SLOT_COUNT + slot;
        const srcIdx = k % Math.max(1, src.particleCount);

        const o3 = outIdx * 3;
        const s3 = srcIdx * 3;
        posArr[o3] = src.positions[s3];
        posArr[o3 + 1] = src.positions[s3 + 1];
        posArr[o3 + 2] = src.positions[s3 + 2];

        colArr[o3] = src.colors[s3];
        colArr[o3 + 1] = src.colors[s3 + 1];
        colArr[o3 + 2] = src.colors[s3 + 2];

        const o4 = outIdx * 4;
        orbArr[o4] = slot;
        orbArr[o4 + 1] = ((outIdx * 0.6180339887) % 1);
        orbArr[o4 + 2] = 1;
        orbArr[o4 + 3] = 1;
      }
    }

    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.orbitAttr.needsUpdate = true;
  }

  public setPerSlotBudget(perSlotCount: number): void {
    const safe = Math.max(100, Math.min(this.maxPerSlot, Math.floor(perSlotCount)));
    this.activePerSlot = safe;
    this.geometry.setDrawRange(0, safe * ORBIT_SLOT_COUNT);
  }

  public update(params: {
    opacity: number;
    emergence: number;
    elapsedSeconds: number;
    pixelRatio: number;
    aspect: number;
    reducedMotion: boolean;
    focusedSlot: number | null;
  }): void {
    if (this.disposed) return;

    const alpha = Math.max(0, Math.min(1, params.opacity));
    if (alpha <= 0.004) {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;

    const u = this.material.uniforms;
    u.uOpacity.value = alpha;
    u.uEmergence.value = Math.max(0, Math.min(1, params.emergence));
    u.uTime.value = params.elapsedSeconds;
    u.uPixelRatio.value = params.pixelRatio;
    u.uMotionScale.value = params.reducedMotion ? 0.14 : 1.0;
    u.uNarrowSpread.value =
      params.aspect < 1 ? Math.max(0.56, Math.min(1, params.aspect + 0.14)) : 1.0;
    u.uFocusedSlot.value = params.focusedSlot !== null ? params.focusedSlot : -1;
  }

  public pickOrbitSlotAtNdc(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    elapsedSeconds: number,
    reducedMotion: boolean,
    aspect: number,
  ): number | null {
    if (this.disposed || !this.points.visible) return null;

    this.ndcVec.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndcVec, camera);
    const motionScale = reducedMotion ? 0.14 : 1.0;

    let bestSlot: number | null = null;
    let bestDist = 0.62;
    for (let slot = 0; slot < ORBIT_SLOT_COUNT; slot++) {
      const center = computeOrbitSlotCenter(slot, elapsedSeconds, motionScale, aspect);
      const dist = this.raycaster.ray.distanceToPoint(center);
      if (dist < bestDist) {
        bestDist = dist;
        bestSlot = slot;
      }
    }
    return bestSlot;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.geometry.dispose();
    this.material.dispose();
  }
}
