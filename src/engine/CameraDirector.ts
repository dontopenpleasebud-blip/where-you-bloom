import * as THREE from 'three';
import { clamp01 } from './TimelineDirector.ts';
import type { CameraPose } from './types.ts';

import { smoothstep } from './TimelineChoreography.ts';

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
  flowerOpacity: number;
  flowerFormMorph?: number;
  orbitVisibility?: number;
  macroWeight: number;
  separationProgress: number;
  celestialShift: number;
  galleryVisibility: number;
  galleryFocused: boolean;
  crystalVisibility: number;
  ribbonVisibility: number;
  mosaicVisibility: number;
  mosaicAssemblyProgress: number;
  mosaicHeroFade: number;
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

  public computePhotoScreenHeightPx(
    planeHeight: number,
    viewportHeightPx: number,
  ): number {
    const vFovRad = (this.camera.fov * Math.PI) / 180;
    const dist = Math.max(0.8, this.camera.position.distanceTo(this.lookAtTarget));
    const worldVisibleH = 2 * dist * Math.tan(vFovRad * 0.5);
    return Math.max(120, (planeHeight / Math.max(0.2, worldVisibleH)) * Math.max(1, viewportHeightPx));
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

  public updateInspectionOrbit(params: {
    distance: number;
    azimuthDeg: number;
    elevationDeg: number;
    targetY: number;
    hoverX: number;
    hoverY: number;
    reducedMotion: boolean;
  }): CameraPose {
    const aspectScale = this.aspect < 0.8 ? Math.pow(0.8 / Math.max(0.35, this.aspect), 0.55) : 1.0;
    const safeDist = Math.max(1.25, Math.min(9.5, params.distance * aspectScale));
    const az = (params.azimuthDeg * Math.PI) / 180;
    const el = (Math.max(-35, Math.min(82, params.elevationDeg)) * Math.PI) / 180;
    const hoverScale = params.reducedMotion ? 0 : 0.12;

    const cosEl = Math.cos(el);
    const x = Math.sin(az) * cosEl * safeDist + params.hoverX * hoverScale;
    const y = Math.sin(el) * safeDist + params.targetY + params.hoverY * hoverScale;
    const z = Math.cos(az) * cosEl * safeDist;

    this.camera.position.set(x, y, z);
    this.lookAtTarget.set(0, params.targetY, 0);
    this.camera.lookAt(this.lookAtTarget);
    this.camera.updateMatrixWorld();

    return {
      positionX: x,
      positionY: y,
      positionZ: z,
      targetX: 0,
      targetY: params.targetY,
      targetZ: 0,
      fov: this.camera.fov,
    };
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
    const photoBaseDist = Math.max(4.6, distForH, distForW);

    const motionScale = input.reducedMotion ? 0 : 1;
    const transitFreedom = 1 - input.restingCalmness * 0.85;
    const aspectPad = this.aspect < 0.8 ? Math.pow(0.8 / Math.max(0.35, this.aspect), 0.52) : 1.0;

    // Gate 4R Botanical window starts cleanly at p = 0.715 and stays active into the final orbit
    const botPresence = smoothstep(0.715, 0.744, p);
    const macroW = clamp01(input.macroWeight);
    const vortexPull = clamp01(input.separationProgress);
    const formMorph = input.flowerFormMorph ?? 0;
    const lotusApproach =
      smoothstep(0.856, 0.892, p) * (1 - smoothstep(0.916, 0.946, p));
    const orbitW = clamp01(input.orbitVisibility ?? 0);

    // Gate 4 isolated inspection/secondary choreography weights
    const silkSwing = input.ribbonVisibility * Math.sin(p * Math.PI * 10.0) * 0.28;
    const galleryWide = input.galleryVisibility * (input.galleryFocused ? -0.35 : 0.72);
    const crystalOrbit = input.crystalVisibility * (1 - smoothstep(0.605, 0.640, p)) * 0.42;
    const mosaicCloser = input.mosaicVisibility * (1 - input.mosaicHeroFade) * 0.85;
    const mosaicZoomOut = input.mosaicHeroFade * 0.22;

    const baseRoseDist = this.aspect < 0.78 ? 3.68 : 3.35;
    const roseDist = (baseRoseDist - 0.12 * smoothstep(0.742, 0.790, p)) * aspectPad;
    const macroDist = (this.aspect < 0.78 ? 1.92 : 1.78) * aspectPad;
    const vortexDist = 4.35 * aspectPad;
    const orbitDist = (this.aspect < 0.78 ? 5.35 : 4.85) * aspectPad;

    let baseDist = photoBaseDist + (roseDist - photoBaseDist) * botPresence;
    baseDist = baseDist + (macroDist - baseDist) * macroW;
    baseDist = baseDist + (vortexDist - baseDist) * vortexPull * 0.72;
    baseDist = baseDist + (2.35 * aspectPad - baseDist) * lotusApproach * 0.45;
    baseDist = baseDist + (orbitDist - baseDist) * orbitW;
    baseDist += galleryWide - mosaicCloser * 0.65 + mosaicZoomOut;
    if (input.galleryFocused) {
      baseDist = Math.max(4.4, photoBaseDist * 1.02);
    }

    const celSpin = Math.max(0, formMorph - 1.0) * 0.24;
    const azAngle =
      botPresence *
        (0.38 +
          smoothstep(0.742, 0.818, p) * 0.34 -
          vortexPull * 0.22 +
          celSpin * Math.sin(input.elapsedSeconds * 0.18 * motionScale)) +
      crystalOrbit * 0.55 +
      silkSwing * 0.45 +
      Math.sin(input.elapsedSeconds * 0.24) * 0.05 * motionScale * transitFreedom;
    const elAngle =
      botPresence * (0.34 + macroW * 0.38 + lotusApproach * 0.24 - vortexPull * 0.14 - orbitW * 0.12) +
      crystalOrbit * 0.18;

    const cosEl = Math.cos(elAngle);
    const rotPresence = Math.max(botPresence, crystalOrbit * 0.8, Math.abs(silkSwing) * 0.6);
    const orbitX =
      Math.sin(azAngle) * cosEl * baseDist * rotPresence +
      Math.sin(p * Math.PI * 4.0) * 0.30 * input.vortexEnergy * motionScale * (1 - orbitW * 0.75) +
      Math.sin(input.elapsedSeconds * 0.28) * 0.04 * motionScale * transitFreedom;
    const orbitY =
      Math.sin(elAngle) * baseDist * rotPresence +
      Math.cos(p * Math.PI * 3.0) * 0.12 * input.vortexEnergy * motionScale * (1 - orbitW * 0.75) +
      Math.cos(input.elapsedSeconds * 0.22) * 0.03 * motionScale * transitFreedom;
    const orbitZ =
      (rotPresence > 0.001
        ? baseDist * (1 - rotPresence) + Math.cos(azAngle) * cosEl * baseDist * rotPresence
        : baseDist) +
      Math.sin(p * Math.PI) * 0.08 * transitFreedom * motionScale;

    const parallaxX = input.hoverX * 0.14 * motionScale * transitFreedom;
    const parallaxY = input.hoverY * 0.09 * motionScale * transitFreedom;

    const portraitLiftY = this.aspect < 0.75 ? -0.06 : 0.0;
    const targetY =
      portraitLiftY * (1 - botPresence) +
      (0.08 + macroW * 0.16 + vortexPull * 0.10 - orbitW * 0.06) * botPresence;

    this.camera.position.set(
      orbitX + parallaxX,
      orbitY + parallaxY + targetY * (1 - botPresence * 0.35),
      orbitZ,
    );
    this.lookAtTarget.set(
      parallaxX * 0.2,
      targetY + parallaxY * 0.16,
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
