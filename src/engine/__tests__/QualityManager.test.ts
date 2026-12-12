import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { QualityManager } from '../QualityManager.ts';

describe('QualityManager adaptive DPR and hysteretic preset control', () => {
  it('starts conservatively and enforces mobile/desktop DPR caps', () => {
    const qm = new QualityManager({ initialPreset: 'conservative' });
    assert.equal(qm.getActivePreset(), 'conservative');

    // Desktop high-DPR screen capped at 1.5 in conservative mode
    qm.setViewport(1440, 900, 2.5);
    assert.equal(qm.getEffectiveDpr(), 1.5);

    // Mobile portrait viewport capped at 1.25 in conservative mode
    qm.setViewport(390, 844, 3.0);
    assert.equal(qm.getEffectiveDpr(), 1.25);
  });

  it('does not oscillate during cooldown or brief spikes, and upgrades/downgrades with hysteresis', () => {
    const qm = new QualityManager({
      initialPreset: 'balanced',
      windowSize: 20,
      minSamplesBeforeSwitch: 10,
      cooldownMs: 2000,
    });

    // 9 slow frames should not switch before minSamplesBeforeSwitch
    for (let i = 0; i < 9; i++) {
      assert.equal(qm.recordFrameTime(35, 1000 + i * 35), false);
    }

    // 10th slow frame triggers downgrade from balanced -> conservative
    assert.equal(qm.recordFrameTime(35, 1500), true);
    assert.equal(qm.getActivePreset(), 'conservative');

    // Even if 20 fast frames arrive immediately inside cooldown (1500..3000), must not upgrade yet
    let upgradedDuringCooldown = false;
    for (let i = 0; i < 20; i++) {
      if (qm.recordFrameTime(8.0, 1600 + i * 50)) {
        upgradedDuringCooldown = true;
      }
    }
    assert.equal(upgradedDuringCooldown, false);
    assert.equal(qm.getActivePreset(), 'conservative');

    // After cooldown expires (> 3500 ms) with sustained fast window, upgrades cleanly to balanced
    let upgradedAfterCooldown = false;
    for (let i = 0; i < 25; i++) {
      if (qm.recordFrameTime(8.0, 4000 + i * 20)) {
        upgradedAfterCooldown = true;
      }
    }
    assert.equal(upgradedAfterCooldown, true);
    assert.equal(qm.getActivePreset(), 'balanced');
  });

  it('graduates cleanly from conservative to balanced on steady 60 Hz VSync frames without oscillating', () => {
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

    // Staying at 16.8ms does not downgrade back to conservative
    let downgraded = false;
    for (let i = 0; i < 40; i++) {
      qm.recordFrameTime(16.8, 5000 + i * 16.8);
      if (qm.getActivePreset() === 'conservative') {
        downgraded = true;
      }
    }
    assert.equal(downgraded, false);
    assert.ok(qm.getActivePreset() === 'balanced' || qm.getActivePreset() === 'refined');
  });

  it('respects manual preset locks and computes median/p95 accurately', () => {
    const qm = new QualityManager({ initialPreset: 'conservative' });
    qm.setMode('refined', 0);
    assert.equal(qm.getActivePreset(), 'refined');

    for (let i = 1; i <= 20; i++) {
      // Even with 40ms frames, manual lock prevents auto downgrade
      assert.equal(qm.recordFrameTime(i === 20 ? 40 : 16, i * 40), false);
    }

    const snap = qm.getSnapshot();
    assert.equal(snap.activePreset, 'refined');
    assert.equal(snap.medianFrameTimeMs, 16);
    assert.equal(snap.p95FrameTimeMs, 16);
  });
});
