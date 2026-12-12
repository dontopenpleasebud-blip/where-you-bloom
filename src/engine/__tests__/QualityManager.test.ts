import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { QualityManager } from '../QualityManager.ts';

describe('QualityManager adaptive DPR, pixel budget, and hysteretic preset control', () => {
  it('enforces bounded DPR and pixel budget caps on high-DPR mobile and desktop viewports', () => {
    const qm = new QualityManager({ initialPreset: 'conservative' });
    assert.equal(qm.getActivePreset(), 'conservative');

    // Desktop high-DPR screen capped at 1.5 and within 1.2M pixel budget
    qm.setViewport(1440, 900, 2.5);
    assert.ok(qm.getEffectiveDpr() <= 1.5 && qm.getEffectiveDpr() >= 0.95);

    // Mobile portrait viewport at 3.0x DPR uses 1.5x cap cleanly
    qm.setViewport(390, 844, 3.0);
    assert.equal(qm.getEffectiveDpr(), 1.5);

    // Switching to balanced allows higher mobile clarity (1.75x within 1.65M px)
    qm.setMode('balanced', 0);
    assert.equal(qm.getEffectiveDpr(), 1.75);
  });

  it('ignores isolated single-frame CPU spikes and switches smoothly on sustained windows', () => {
    const qm = new QualityManager({
      initialPreset: 'balanced',
      windowSize: 20,
      minSamplesBeforeSwitch: 10,
      cooldownMs: 2000,
    });

    // Isolated 100ms CPU sampling spike must not immediately drop quality from balanced
    qm.markCpuSetupFrame('CPU formation upload');
    assert.equal(qm.recordFrameTime(100, 500), false);
    assert.equal(qm.getActivePreset(), 'balanced');

    // Sustained 36ms frames past minSamplesBeforeSwitch downgrade cleanly to conservative
    for (let i = 0; i < 9; i++) {
      assert.equal(qm.recordFrameTime(36, 1000 + i * 36), false);
    }
    assert.equal(qm.recordFrameTime(36, 1500), true);
    assert.equal(qm.getActivePreset(), 'conservative');

    // Fast frames inside cooldown do not oscillate
    let upgradedDuringCooldown = false;
    for (let i = 0; i < 20; i++) {
      if (qm.recordFrameTime(8.0, 1600 + i * 50)) {
        upgradedDuringCooldown = true;
      }
    }
    assert.equal(upgradedDuringCooldown, false);

    // After cooldown expires with sustained headroom, recovers cleanly to balanced
    let upgradedAfterCooldown = false;
    for (let i = 0; i < 25; i++) {
      if (qm.recordFrameTime(8.0, 4000 + i * 20)) {
        upgradedAfterCooldown = true;
      }
    }
    assert.equal(upgradedAfterCooldown, true);
    assert.equal(qm.getActivePreset(), 'balanced');
    assert.ok(qm.getSnapshot().qualityReasons.length > 0);
  });

  it('defers preset changes during sensitive visual transitions and resumes cleanly', () => {
    const qm = new QualityManager({
      initialPreset: 'balanced',
      windowSize: 16,
      minSamplesBeforeSwitch: 8,
      cooldownMs: 0,
    });
    qm.setSensitiveTransitionHold(true);
    for (let i = 0; i < 12; i++) {
      assert.equal(qm.recordFrameTime(38, 1000 + i * 38), false);
    }
    assert.equal(qm.getActivePreset(), 'balanced');

    qm.setSensitiveTransitionHold(false);
    assert.equal(qm.recordFrameTime(38, 2000), true);
    assert.equal(qm.getActivePreset(), 'conservative');
  });

  it('graduates from conservative to balanced on steady 60 Hz VSync frames without oscillating', () => {
    const qm = new QualityManager({
      initialPreset: 'conservative',
      windowSize: 20,
      minSamplesBeforeSwitch: 10,
      cooldownMs: 2000,
    });

    let switched = false;
    for (let i = 0; i < 25; i++) {
      if (qm.recordFrameTime(16.67, 2500 + i * 16.67)) {
        switched = true;
      }
    }
    assert.equal(switched, true);
    assert.equal(qm.getActivePreset(), 'balanced');

    let downgraded = false;
    for (let i = 0; i < 40; i++) {
      qm.recordFrameTime(16.8, 5000 + i * 16.8);
      if (qm.getActivePreset() === 'conservative') {
        downgraded = true;
      }
    }
    assert.equal(downgraded, false);
  });

  it('respects manual preset locks, resolution/particle overrides, and stats calculation', () => {
    const qm = new QualityManager({ initialPreset: 'conservative' });
    qm.setMode('refined', 0);
    qm.setOverrides({ particleCount: 44000, resolutionScale: 1.4 });
    assert.equal(qm.getActivePreset(), 'refined');
    assert.equal(qm.getEffectiveDpr(), 1.4);
    assert.equal(qm.getSnapshot().particleCount, 44000);

    for (let i = 1; i <= 20; i++) {
      assert.equal(qm.recordFrameTime(i === 20 ? 40 : 16, i * 40), false);
    }

    const snap = qm.getSnapshot();
    assert.equal(snap.activePreset, 'refined');
    assert.equal(snap.medianFrameTimeMs, 16);
    assert.equal(snap.p95FrameTimeMs, 16);
  });
});
