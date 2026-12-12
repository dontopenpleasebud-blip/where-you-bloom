import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sampleFlowerTargets } from '../botanical/FlowerFormationSampler.ts';
import { buildRosePetalConfigs } from '../botanical/PetalGeometry.ts';

describe('FlowerFormationSampler deterministic botanical surface targets', () => {
  it('generates identical deterministic bud & detached target arrays for a given particle count', () => {
    const petals = buildRosePetalConfigs(38);
    const a = sampleFlowerTargets(petals, 4000);
    const b = sampleFlowerTargets(petals, 4000);

    assert.equal(a.particleCount, 4000);
    assert.equal(a.petalCount, 38);
    assert.deepEqual(a.positions, b.positions);
    assert.deepEqual(a.detachedPositions, b.detachedPositions);
    assert.deepEqual(a.colors, b.colors);
    assert.deepEqual(a.petalIndices, b.petalIndices);
  });

  it('produces valid finite 3D coordinates, bounded linear RGB rose colors, and spatial expansion on detachment', () => {
    const petals = buildRosePetalConfigs(38);
    const sampled = sampleFlowerTargets(petals, 1900);

    let maxBudRadius = 0;
    let maxDetachedRadius = 0;

    for (let i = 0; i < sampled.particleCount; i++) {
      const i3 = i * 3;
      const bx = sampled.positions[i3];
      const by = sampled.positions[i3 + 1];
      const bz = sampled.positions[i3 + 2];
      const dx = sampled.detachedPositions[i3];
      const dy = sampled.detachedPositions[i3 + 1];
      const dz = sampled.detachedPositions[i3 + 2];

      assert.ok(Number.isFinite(bx) && Number.isFinite(by) && Number.isFinite(bz));
      assert.ok(Number.isFinite(dx) && Number.isFinite(dy) && Number.isFinite(dz));

      maxBudRadius = Math.max(maxBudRadius, Math.hypot(bx, bz));
      maxDetachedRadius = Math.max(maxDetachedRadius, Math.hypot(dx, dz));

      const r = sampled.colors[i3];
      const g = sampled.colors[i3 + 1];
      const b = sampled.colors[i3 + 2];
      assert.ok(r >= 0 && r <= 1.2 && g >= 0 && g <= 1.2 && b >= 0 && b <= 1.2);
      assert.ok(sampled.petalIndices[i] < 38);
    }

    assert.ok(
      maxDetachedRadius > maxBudRadius * 1.4,
      'Detached petal particle targets should expand outward relative to the closed bud',
    );
  });
});
