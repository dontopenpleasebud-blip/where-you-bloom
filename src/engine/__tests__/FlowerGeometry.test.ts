import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
  buildRosePetalConfigs,
  createSharedPetalBufferGeometry,
  evaluatePetalWorldPoint,
  type RoseUniformParams,
} from '../botanical/PetalGeometry.ts';

describe('PetalGeometry deterministic parametric rose generation', () => {
  it('builds a valid indexed BufferGeometry with finite UV-space coordinates and non-degenerate bounds', () => {
    const geom = createSharedPetalBufferGeometry({ widthSegments: 16, lengthSegments: 18 });
    const pos = geom.getAttribute('position');
    const uv = geom.getAttribute('uv');
    assert.ok(pos.count === 17 * 19);
    assert.ok(uv.count === pos.count);
    assert.ok(geom.index && geom.index.count === 16 * 18 * 6);

    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i);
      const v = pos.getY(i);
      assert.ok(Number.isFinite(u) && u >= -1.0001 && u <= 1.0001);
      assert.ok(Number.isFinite(v) && v >= -0.0001 && v <= 1.0001);
    }
    geom.dispose();
  });

  it('generates deterministic petal identities, bounded radii, and finite 3D deformations across bloom & separation stages', () => {
    const first = buildRosePetalConfigs(38);
    const second = buildRosePetalConfigs(38);
    assert.equal(first.length, 38);
    assert.deepEqual(first, second);

    for (let i = 0; i < first.length; i++) {
      const p = first[i];
      assert.ok(p.layerNorm >= 0 && p.layerNorm <= 1);
      assert.ok(p.widthScale > 0.25 && p.widthScale < 1.2);
      assert.ok(p.lengthScale > 0.5 && p.lengthScale < 1.3);
      assert.ok(p.radialOffset > 0 && p.radialOffset < 0.25);
      if (i > 0) {
        assert.ok(p.radialOffset >= first[i - 1].radialOffset - 0.001);
      }
    }

    const out = new THREE.Vector3();
    for (const stage of [
      { bloom: 0, sep: 0 },
      { bloom: 0.45, sep: 0 },
      { bloom: 0.95, sep: 0 },
      { bloom: 0.95, sep: 0.75 },
    ]) {
      const rose: RoseUniformParams = {
        bloomProgress: stage.bloom,
        separationProgress: stage.sep,
        petalWidth: 1,
        curvature: 1,
        cupping: 1,
        edgeCurl: 1,
        windStrength: 1,
        elapsedSeconds: 1.5,
        motionScale: 1,
        tapStrength: 0.2,
        tapLocalPos: { x: 0, y: 0, z: 0 },
      };
      for (const petal of first) {
        for (const u of [-0.95, 0, 0.95]) {
          for (const v of [0.05, 0.5, 0.98]) {
            evaluatePetalWorldPoint(u, v, petal, rose, out);
            assert.ok(
              Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z),
              'Deformed petal coordinates must always remain finite',
            );
            assert.ok(out.length() < 6.0, 'Petal point must remain bounded inside scene volume');
          }
        }
      }
    }
  });
});
