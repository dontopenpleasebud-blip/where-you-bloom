import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TimelineDirector } from '../TimelineDirector.ts';

describe('TimelineDirector continuous reversible timeline', () => {
  it('maps native scroll metrics cleanly and handles zero maxScroll', () => {
    const timeline = new TimelineDirector();
    timeline.setScrollMetrics(500, 0);
    assert.equal(timeline.getRawProgress(), 0);

    timeline.setScrollMetrics(500, 2000);
    assert.equal(timeline.getRawProgress(), 0.25);

    timeline.setScrollMetrics(2500, 2000);
    assert.equal(timeline.getRawProgress(), 1);
  });

  it('supports forward, backward, smooth damping, and exact stationary settling', () => {
    const timeline = new TimelineDirector({ dampingRate: 8, settleEpsilon: 0.0001 });
    timeline.setProgressImmediate(0);

    timeline.setScrollMetrics(1000, 2000); // target 0.5
    const mid = timeline.update(0.016);
    assert.ok(mid.visualProgress > 0 && mid.visualProgress < 0.5);
    assert.equal(mid.scrollDirection, 1);
    assert.equal(mid.isSettled, false);

    // Step forward until settled
    for (let i = 0; i < 120; i++) {
      timeline.update(0.016);
    }
    const settled = timeline.getState();
    assert.equal(settled.visualProgress, 0.5);
    assert.equal(settled.isSettled, true);
    assert.equal(settled.velocity, 0);

    // Reverse scroll back toward 0.1
    timeline.setScrollMetrics(200, 2000);
    const reversing = timeline.update(0.016);
    assert.ok(reversing.visualProgress < 0.5);
    assert.equal(reversing.scrollDirection, -1);

    for (let i = 0; i < 140; i++) {
      timeline.update(0.016);
    }
    assert.equal(timeline.getVisualProgress(), 0.1);
  });

  it('tracks chapter indices and chapter progress continuously', () => {
    const timeline = new TimelineDirector();
    timeline.setProgressImmediate(0.0);
    assert.equal(timeline.getState().activeChapterId, 'ambient-opening');

    timeline.setProgressImmediate(0.52);
    assert.equal(timeline.getState().activeChapterId, 'spatial-memory-gallery');
    assert.ok(
      timeline.getState().chapterProgress > 0.45 &&
        timeline.getState().chapterProgress < 0.70,
    );

    timeline.setProgressImmediate(1.0);
    assert.equal(timeline.getState().activeChapterId, 'hero-photo-07-rest');
    assert.equal(timeline.getState().chapterProgress, 1);
  });

  it('snaps visual progress immediately under reduced motion', () => {
    const timeline = new TimelineDirector({ reducedMotion: true });
    timeline.setScrollMetrics(1500, 2000);
    const state = timeline.getState();
    assert.equal(state.rawProgress, 0.75);
    assert.equal(state.visualProgress, 0.75);
    assert.equal(state.isSettled, true);
  });
});
