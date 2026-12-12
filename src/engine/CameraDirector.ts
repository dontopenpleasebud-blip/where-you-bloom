import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { CameraPose } from './types.ts';

export interface CameraUpdateInput {
  visualProgress: number;
  elapsedSeconds: number;
  hoverX: number;
  hoverY: number;
  reducedMotion: boolean;
  planeWidth: number;
  planeHeight: number;
  vortexEnergy: number;
  restingCalmness: number;
}

/**
 * Controls the single persistent PerspectiveCamera across the timeline,
 * framing both portrait and landscape photographs cleanly across mobile and desktop
 * while adding gentle spatial depth during particle transformations.
 */
export class CameraDirector {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly lookAtTarget = new THREE.Vector3(0, 0, 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcPointer = new THREE.Vector2();
  private readonly portraitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private aspect = 16 / 9;

  constructor() {
    this.camera = new THREE.PerspectiveCamera(42, this.aspect, 0.1, 90);
    this.camera.position.set(0, 0, 6.5);
    this.camera.lookAt(this.lookAtTarget);
  }

  public getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  public resize(width: number, height: number): void {
    const safeWidth = Math.max(1, width);
    const safeHeight = Math.max(1, height);
    this.aspect = safeWidth / safeHeight;
    this.camera.aspect = this.aspect;
    this.camera.fov = this.computeResponsiveFov(this.aspect);
    this.camera.updateProjectionMatrix();
  }

  /**
   * Projects normalized device coordinates (-1..+1) onto the active z=0 portrait plane
   * using the live camera frustum.
   */
  public projectNdcToPlaneZ0(
    ndcX: number,
    ndcY: number,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    this.ndcPointer.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndcPointer, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.portraitPlane, out);
    if (!hit) {
      out.set(ndcX * 1.4, ndcY * 1.1, 0);
    }
    return out;
  }

  public update(input: CameraUpdateInput): CameraPose {
    const p = clamp01(input.visualProgress);
    const vFovRad = (this.camera.fov * Math.PI) / 180;
    const tanHalfV = Math.tan(vFovRad * 0.5);
    const tanHalfH = tanHalfV * Math.max(0.3, this.aspect);

    // Reserve breathing room for header/caption margins without clipping portraits.
    const fillRatioV = this.aspect < 0.75 ? 0.62 : 0.7;
    const fillRatioH = this.aspect < 0.75 ? 0.84 : 0.78;

    const distForH = (input.planeHeight * 0.5) / (tanHalfV * fillRatioV);
    const distForW = (input.planeWidth * 0.5) / (tanHalfH * fillRatioH);
    const baseDist = Math.max(4.6, distForH, distForW);

    const motionScale = input.reducedMotion ? 0 : 1;
    // Calm down hover & orbital motion smoothly when a sharp portrait is resting.
    const transitFreedom = 1 - input.restingCalmness * 0.82;
    const vortexOrbit = input.vortexEnergy * motionScale;

    const orbitX =
      Math.sin(p * Math.PI * 3.0) * 0.68 * vortexOrbit +
      Math.sin(input.elapsedSeconds * 0.28) * 0.05 * motionScale * transitFreedom;
    const orbitY =
      Math.cos(p * Math.PI * 2.2) * 0.24 * vortexOrbit +
      Math.cos(input.elapsedSeconds * 0.22) * 0.035 * motionScale * transitFreedom;
    const orbitZ =
      -0.38 * vortexOrbit +
      Math.sin(p * Math.PI) * 0.14 * transitFreedom * motionScale;

    const parallaxX = input.hoverX * 0.16 * motionScale * transitFreedom;
    const parallaxY = input.hoverY * 0.1 * motionScale * transitFreedom;

    // Slight upward framing lift on narrow portrait screens leaves clean space for bottom caption.
    const portraitLiftY = this.aspect < 0.75 ? -0.14 : -0.03;

    this.camera.position.set(
      orbitX + parallaxX,
      orbitY + parallaxY + portraitLiftY * 0.35,
      baseDist + orbitZ,
    );
    this.lookAtTarget.set(
      parallaxX * 0.22,
      portraitLiftY + parallaxY * 0.18,
      0,
    );
    this.camera.lookAt(this.lookAtTarget);
    this.camera.updateMatrixWorld();

    return {
      positionX: this.camera.position.x,
      positionY: this.camera.position.y,
      positionZ: this.camera.position.z,
      targetX: this.lookAtTarget.x,
      targetY: this.lookAtTarget.y,
      targetZ: this.lookAtTarget.z,
      fov: this.camera.fov,
    };
  }

  private computeResponsiveFov(aspect: number): number {
    if (aspect >= 1.0) return 40;
    const t = clamp01((1.0 - aspect) / 0.55);
    return 40 + t * 10;
  }
}
