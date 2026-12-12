import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { CameraPose } from './types.ts';

/**
 * Controls the single persistent PerspectiveCamera across the timeline,
 * adapting field-of-view and framing cleanly across portrait and landscape viewports.
 */
export class CameraDirector {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly lookAtTarget = new THREE.Vector3(0, 0, 0);
  private aspect = 16 / 9;

  constructor() {
    this.camera = new THREE.PerspectiveCamera(42, this.aspect, 0.1, 80);
    this.camera.position.set(0, 0.25, 6.2);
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
   * Computes and applies reversible camera framing from visual progress,
   * elapsed ambient time, and subtle desktop pointer parallax.
   */
  public update(
    visualProgress: number,
    elapsedSeconds: number,
    hoverX: number,
    hoverY: number,
    reducedMotion: boolean,
  ): CameraPose {
    const p = clamp01(visualProgress);
    const portraitPullback = this.aspect < 0.85 ? (0.85 - this.aspect) * 2.5 : 0;

    // Smooth reversible orbital arc across the five calibration chapters.
    const orbitAngle = -0.34 + p * 1.48;
    const radialBreath = Math.sin(p * Math.PI) * 0.85;
    const radius = 6.9 - radialBreath + portraitPullback;

    const baseX = Math.sin(orbitAngle) * radius * 0.52;
    const baseZ = Math.cos(orbitAngle) * radius;
    const baseY = 0.24 + Math.sin(p * Math.PI * 1.35 - 0.35) * 0.65;

    const idleScale = reducedMotion ? 0 : 1;
    const idleX = Math.sin(elapsedSeconds * 0.32) * 0.08 * idleScale;
    const idleY = Math.cos(elapsedSeconds * 0.24) * 0.06 * idleScale;

    const parallaxX = hoverX * 0.24 * idleScale;
    const parallaxY = hoverY * 0.15 * idleScale;

    // Offset look-at subtly so the sculpture clears left-side desktop cards and bottom mobile cards.
    const desktopLeftOffset = this.aspect >= 1.2 ? -0.5 : 0;
    const portraitVerticalLift =
      this.aspect < 0.7 ? -0.58 : this.aspect < 0.85 ? -0.36 : 0;
    const targetX = desktopLeftOffset + Math.sin(p * Math.PI * 2.0) * 0.1;
    const targetY = portraitVerticalLift;

    this.camera.position.set(
      baseX + idleX + parallaxX,
      baseY + idleY + parallaxY,
      baseZ,
    );
    this.lookAtTarget.set(targetX + parallaxX * 0.25, targetY + parallaxY * 0.2, 0);
    this.camera.lookAt(this.lookAtTarget);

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
    if (aspect >= 1.0) return 42;
    // Widen vertically on narrow portrait viewports so horizontal sculpture width never clips.
    const t = clamp01((1.0 - aspect) / 0.55);
    return 42 + t * 12;
  }
}
