import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TapClassifier } from '../TapClassifier.ts';

describe('TapClassifier gesture contract', () => {
  it('never disturbs on pointerdown and confirms only on eligible pointerup with NDC coords', () => {
    const classifier = new TapClassifier();

    const downDecision = classifier.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 200,
      clientY: 400,
      timestampMs: 1000,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    assert.equal(downDecision, null);
    assert.equal(classifier.getSnapshot(1000).disturbanceStrength, 0);
    assert.equal(classifier.getSnapshot(1000).confirmedTapCount, 0);

    const upDecision = classifier.onPointerUp({
      pointerId: 1,
      clientX: 204,
      clientY: 403,
      timestampMs: 1120,
      viewportWidth: 400,
      viewportHeight: 800,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    if (!upDecision || !upDecision.tap) {
      assert.fail('Expected confirmed tap decision');
    }
    assert.equal(upDecision.kind, 'confirmed');
    assert.equal(upDecision.tap.source, 'pointer');
    assert.ok(Math.abs(upDecision.tap.ndcX - 0.02) < 1e-6);
    assert.ok(Math.abs(upDecision.tap.ndcY - -0.0075) < 1e-6);

    const snap = classifier.getSnapshot(1120);
    assert.equal(snap.confirmedTapCount, 1);
    assert.equal(snap.disturbanceStrength, 1);
  });

  it('rejects vertical, horizontal, and diagonal swipes beyond 10 CSS px', () => {
    const cases = [
      { label: 'vertical swipe', dx: 0, dy: 14 },
      { label: 'horizontal swipe', dx: 15, dy: 0 },
      { label: 'diagonal swipe', dx: 8, dy: 8 },
    ];

    for (const testCase of cases) {
      const classifier = new TapClassifier();
      classifier.onPointerDown({
        pointerId: 1,
        isPrimary: true,
        clientX: 100,
        clientY: 100,
        timestampMs: 500,
        isUiControl: false,
        withinEligibleRegion: true,
      });

      const moveDecision = classifier.onPointerMove({
        pointerId: 1,
        clientX: 100 + testCase.dx,
        clientY: 100 + testCase.dy,
        timestampMs: 540,
      });

      assert.equal(moveDecision?.kind, 'rejected', testCase.label);
      assert.equal(moveDecision?.reason, 'moved_too_far', testCase.label);

      const upDecision = classifier.onPointerUp({
        pointerId: 1,
        clientX: 100 + testCase.dx,
        clientY: 100 + testCase.dy,
        timestampMs: 580,
        viewportWidth: 400,
        viewportHeight: 800,
        isUiControl: false,
        withinEligibleRegion: true,
      });

      assert.equal(upDecision, null, testCase.label);
      assert.equal(classifier.getSnapshot(580).confirmedTapCount, 0, testCase.label);
      assert.equal(classifier.getSnapshot(580).disturbanceStrength, 0, testCase.label);
    }
  });

  it('rejects slow drags caught only at pointerup', () => {
    const classifier = new TapClassifier();
    classifier.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 100,
      clientY: 100,
      timestampMs: 500,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    const upDecision = classifier.onPointerUp({
      pointerId: 1,
      clientX: 112,
      clientY: 100,
      timestampMs: 620,
      viewportWidth: 400,
      viewportHeight: 800,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    assert.equal(upDecision?.kind, 'rejected');
    assert.equal(upDecision?.reason, 'moved_too_far');
    assert.equal(classifier.getSnapshot(620).disturbanceStrength, 0);
  });

  it('rejects long presses exceeding 250 ms', () => {
    const classifier = new TapClassifier();
    classifier.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 100,
      clientY: 100,
      timestampMs: 1000,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    const upDecision = classifier.onPointerUp({
      pointerId: 1,
      clientX: 101,
      clientY: 101,
      timestampMs: 1265,
      viewportWidth: 400,
      viewportHeight: 800,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    assert.equal(upDecision?.kind, 'rejected');
    assert.equal(upDecision?.reason, 'long_press');
    assert.equal(classifier.getSnapshot(1265).confirmedTapCount, 0);
  });

  it('cancels active candidate when native scroll occurs', () => {
    const classifier = new TapClassifier();
    classifier.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 120,
      clientY: 220,
      timestampMs: 1000,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    const scrollDecision = classifier.onScroll(1030);
    assert.equal(scrollDecision?.kind, 'rejected');
    assert.equal(scrollDecision?.reason, 'scroll_active');

    const upDecision = classifier.onPointerUp({
      pointerId: 1,
      clientX: 120,
      clientY: 220,
      timestampMs: 1080,
      viewportWidth: 400,
      viewportHeight: 800,
      isUiControl: false,
      withinEligibleRegion: true,
    });

    assert.equal(upDecision, null);
    assert.equal(classifier.getSnapshot(1080).confirmedTapCount, 0);
    assert.equal(classifier.getSnapshot(1080).disturbanceStrength, 0);
  });

  it('rejects taps during 150 ms momentum scroll quiet period and allows once settled', () => {
    const classifier = new TapClassifier();
    classifier.onScroll(2000);

    // 80 ms after scroll: still inside 150 ms quiet period
    const duringMomentum = classifier.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 150,
      clientY: 150,
      timestampMs: 2080,
      isUiControl: false,
      withinEligibleRegion: true,
    });
    assert.equal(duringMomentum?.kind, 'rejected');
    assert.equal(duringMomentum?.reason, 'momentum_scroll');

    // 160 ms after scroll: quiet period settled -> eligible tap succeeds
    classifier.onPointerDown({
      pointerId: 2,
      isPrimary: true,
      clientX: 150,
      clientY: 150,
      timestampMs: 2160,
      isUiControl: false,
      withinEligibleRegion: true,
    });
    const settledUp = classifier.onPointerUp({
      pointerId: 2,
      clientX: 150,
      clientY: 150,
      timestampMs: 2220,
      viewportWidth: 300,
      viewportHeight: 300,
      isUiControl: false,
      withinEligibleRegion: true,
    });
    assert.equal(settledUp?.kind, 'confirmed');
    assert.equal(classifier.getSnapshot(2220).confirmedTapCount, 1);
  });

  it('cancels on multi-touch, pointercancel, pointerleave, and UI controls', () => {
    // Multi-touch
    const multi = new TapClassifier();
    multi.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 100,
      clientY: 100,
      timestampMs: 100,
      isUiControl: false,
      withinEligibleRegion: true,
    });
    const secondTouch = multi.onPointerDown({
      pointerId: 2,
      isPrimary: true,
      clientX: 140,
      clientY: 140,
      timestampMs: 120,
      isUiControl: false,
      withinEligibleRegion: true,
    });
    assert.equal(secondTouch?.reason, 'multi_touch');
    assert.equal(multi.getSnapshot(120).confirmedTapCount, 0);

    // pointercancel
    const cancelled = new TapClassifier();
    cancelled.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 100,
      clientY: 100,
      timestampMs: 100,
      isUiControl: false,
      withinEligibleRegion: true,
    });
    const cancelDecision = cancelled.onPointerCancel(1, 130);
    assert.equal(cancelDecision?.reason, 'pointer_cancel');

    // pointerleave
    const left = new TapClassifier();
    left.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 100,
      clientY: 100,
      timestampMs: 100,
      isUiControl: false,
      withinEligibleRegion: true,
    });
    const leaveDecision = left.onPointerLeave(1, 130);
    assert.equal(leaveDecision?.reason, 'pointer_left');

    // UI control
    const ui = new TapClassifier();
    const uiDecision = ui.onPointerDown({
      pointerId: 1,
      isPrimary: true,
      clientX: 50,
      clientY: 20,
      timestampMs: 100,
      isUiControl: true,
      withinEligibleRegion: true,
    });
    assert.equal(uiDecision?.reason, 'ui_control');
  });

  it('supports keyboard equivalent tap and decays disturbance smoothly (faster during scroll)', () => {
    const classifier = new TapClassifier();
    const keyTap = classifier.triggerKeyboardTap(1000, 0, 0, 1280, 720);
    assert.equal(keyTap.kind, 'confirmed');
    assert.equal(keyTap.tap?.source, 'keyboard');
    assert.equal(classifier.getSnapshot(1000).disturbanceStrength, 1);

    // Smooth decay while stationary
    classifier.updateDisturbance(0.05, 1050);
    const afterQuietDecay = classifier.getSnapshot(1050).disturbanceStrength;
    assert.ok(afterQuietDecay > 0.7 && afterQuietDecay < 1.0);

    // Faster suppression if scroll starts
    classifier.onScroll(1060);
    classifier.updateDisturbance(0.05, 1110);
    const afterScrollSuppress = classifier.getSnapshot(1110).disturbanceStrength;
    assert.ok(afterScrollSuppress < afterQuietDecay * 0.75);

    // Configurable recovery duration updates decay rate cleanly
    classifier.setRecoveryDuration(0.5);
    assert.ok(classifier.getConfig().disturbanceDecayRate > 5.0);
  });
});
