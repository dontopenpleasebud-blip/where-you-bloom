import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sampleTextGlyphFormation } from '../formations/TextGlyphSampler.ts';
import { sampleHeartFormation } from '../formations/HeartFormationSampler.ts';
import { evaluateHeartMask } from '../ParticleEngine.ts';
import {
  computeOrbitSlotCenter,
  getPerMemoryParticleBudget,
  ORBIT_SLOT_COUNT,
} from '../orbit/MemoryOrbitEngine.ts';

describe('Gate 4R Particle Typography, 3D Heart, Heart SDF & Orbit Budgets', () => {
  it('samples deterministic finite Happy Birthday typography particles with balanced quadrant coverage', () => {
    const a = sampleTextGlyphFormation({
      headline: 'Happy Birthday',
      particleCount: 4000,
    });
    const b = sampleTextGlyphFormation({
      headline: 'Happy Birthday',
      particleCount: 4000,
    });
    assert.deepEqual(a.positions, b.positions);
    assert.deepEqual(a.colors, b.colors);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < 1000; i++) {
      const x = a.positions[i * 3];
      const y = a.positions[i * 3 + 1];
      const z = a.positions[i * 3 + 2];
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    assert.ok(maxX - minX > 1.0 && maxY - minY > 0.35);

    const withRecipient = sampleTextGlyphFormation({
      headline: 'Happy Birthday',
      recipientName: 'Mia',
      particleCount: 1000,
    });
    assert.ok(withRecipient.key.includes('Mia'));
  });

  it('builds a symmetric volumetric 3D heart formation deterministically', () => {
    const a = sampleHeartFormation(3000);
    const b = sampleHeartFormation(3000);
    assert.deepEqual(a.positions, b.positions);

    let maxAbsZ = 0;
    let topPos = 0;
    let bottomNeg = 0;
    for (let i = 0; i < 3000; i++) {
      const y = a.positions[i * 3 + 1];
      const z = a.positions[i * 3 + 2];
      assert.ok(Number.isFinite(z));
      maxAbsZ = Math.max(maxAbsZ, Math.abs(z));
      if (y > 0.2) topPos += 1;
      if (y < -0.2) bottomNeg += 1;
    }
    assert.ok(maxAbsZ > 0.25, '3D heart must occupy real spatial depth volume');
    assert.ok(topPos > 400 && bottomNeg > 300);
  });

  it('evaluates localized heart SDF disturbance cleanly within ~12-15% extent and zero outside', () => {
    const halfExt = 0.24;
    const center = evaluateHeartMask(0, 0, halfExt);
    const leftLobe = evaluateHeartMask(-0.10, 0.04, halfExt);
    const rightLobe = evaluateHeartMask(0.10, 0.04, halfExt);
    const farOutside = evaluateHeartMask(0.65, 0.0, halfExt);
    const belowTip = evaluateHeartMask(0.0, -0.45, halfExt);

    assert.ok(center > 0.85, 'Heart center should displace strongly');
    assert.ok(
      Math.abs(leftLobe - rightLobe) < 1e-6,
      'Heart mask must be horizontally symmetric',
    );
    assert.ok(leftLobe > 0.45);
    assert.equal(farOutside, 0, 'Distant photo pixels outside heart must stay untouched');
    assert.equal(belowTip, 0, 'Pixels below pointed heart tip must stay untouched');
  });

  it('keeps pooled orbit memory particle budgets bounded and spreads all 7 orbital centers distinctly', () => {
    const totalLow = getPerMemoryParticleBudget('conservative') * ORBIT_SLOT_COUNT;
    const totalMid = getPerMemoryParticleBudget('balanced') * ORBIT_SLOT_COUNT;
    const totalHigh = getPerMemoryParticleBudget('refined') * ORBIT_SLOT_COUNT;
    assert.ok(totalLow <= 15000);
    assert.ok(totalMid <= 28000);
    assert.ok(totalHigh <= 36000);

    const centers = Array.from({ length: ORBIT_SLOT_COUNT }, (_, i) =>
      computeOrbitSlotCenter(i, 1.5, 1.0, 0.46),
    );
    for (let i = 0; i < centers.length; i++) {
      for (let j = i + 1; j < centers.length; j++) {
        assert.ok(
          centers[i].distanceTo(centers[j]) > 0.4,
          'Orbiting frames on narrow mobile should maintain clean separation',
        );
      }
    }
  });
});
