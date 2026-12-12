import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateGate2Choreography } from '../TimelineChoreography.ts';

describe('TimelineChoreography synchronization and resting plateaus', () => {
  it('provides wide sharp resting states for Portraits A, B, and C without requiring exact pixel stops', () => {
    for (const p of [0.25, 0.275, 0.31]) {
      const state = evaluateGate2Choreography(p);
      assert.equal(state.activeSharpSlot, 'A');
      assert.equal(state.sharpPhotoOpacity, 1);
    }

    for (const p of [0.735, 0.755, 0.785]) {
      const state = evaluateGate2Choreography(p);
      assert.equal(state.activeSharpSlot, 'B');
      assert.equal(state.sharpPhotoOpacity, 1);
    }

    for (const p of [0.96, 0.985, 1.0]) {
      const state = evaluateGate2Choreography(p);
      assert.equal(state.activeSharpSlot, 'C');
      assert.equal(state.sharpPhotoOpacity, 1);
    }
  });

  it('activates spatial vortex energy between Portrait A and Portrait B and produces identical forward/reverse values', () => {
    const vortex = evaluateGate2Choreography(0.5);
    assert.equal(vortex.activeSharpSlot, null);
    assert.equal(vortex.sharpPhotoOpacity, 0);
    assert.ok(vortex.vortexEnergy > 0.85);

    // Deterministic forward/reverse evaluation at arbitrary intermediate point
    const first = evaluateGate2Choreography(0.415);
    const second = evaluateGate2Choreography(0.415);
    assert.deepEqual(first, second);
  });
});
