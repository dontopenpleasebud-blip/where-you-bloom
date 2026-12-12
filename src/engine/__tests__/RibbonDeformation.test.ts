import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
  evaluateRibbonWorldPoint,
  type RibbonDeformParams,
} from '../reveals/LivingRibbonEngine.ts';

describe('LivingRibbonEngine parametric silk deformation bounds', () => {
  it('evaluates finite, bounded world coordinates across reveal progress and strand twist', () => {
    const out = new THREE.Vector3();
    const spec = {
      index: 0,
      baseY: 0.25,
      baseZ: 0.4,
      ampX: 2.4,
      ampY: 0.45,
      widthScale: 0.24,
      phaseOffset: 1.1,
      twistTurns: 1.5,
    };

    for (const reveal of [0, 0.35, 0.7, 1.0]) {
      const params: RibbonDeformParams = {
        revealProgress: reveal,
        waveAmp: 1.2,
        widthMultiplier: 1.1,
        elapsedSeconds: 2.5,
        motionScale: 1.0,
      };
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        for (const v of [-1, 0, 1]) {
          evaluateRibbonWorldPoint(u, v, spec, params, out);
          assert.ok(
            Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z),
          );
          assert.ok(out.length() < 6.5, 'Silk ribbon vertex must remain bounded inside camera volume');
        }
      }
    }
  });
});
