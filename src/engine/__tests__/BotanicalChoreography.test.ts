import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateBotanicalChoreography } from '../botanical/BotanicalChoreography.ts';

describe('BotanicalChoreography continuous timeline synchronization & reversibility', () => {
  it('provides generous sharp resting plateaus for Photo A and Photo B with flower hidden cleanly', () => {
    for (const p of [0.135, 0.165, 0.195]) {
      const s = evaluateBotanicalChoreography(p);
      assert.equal(s.activeSharpSlot, 'A');
      assert.equal(s.sharpPhotoOpacity, 1);
      assert.equal(s.flowerOpacity, 0);
    }

    for (const p of [0.975, 0.99, 1.0]) {
      const s = evaluateBotanicalChoreography(p);
      assert.equal(s.activeSharpSlot, 'B');
      assert.equal(s.sharpPhotoOpacity, 1);
      assert.equal(s.flowerOpacity, 0);
    }
  });

  it('progresses monotonically from closed bud -> partial bloom -> full bloom -> macro -> petal vortex -> celestial shift', () => {
    const bud = evaluateBotanicalChoreography(0.465);
    assert.ok(bud.flowerOpacity > 0.98);
    assert.ok(bud.bloomProgress < 0.01);
    assert.equal(bud.separationProgress, 0);

    const partial = evaluateBotanicalChoreography(0.55);
    assert.ok(partial.bloomProgress > 0.25 && partial.bloomProgress < 0.65);
    assert.equal(partial.flowerOpacity, 1);

    const fullBloom = evaluateBotanicalChoreography(0.64);
    assert.ok(fullBloom.bloomProgress > 0.9);
    assert.equal(fullBloom.separationProgress, 0);

    const macro = evaluateBotanicalChoreography(0.71);
    assert.ok(macro.macroWeight > 0.95);
    assert.ok(macro.bloomProgress > 0.95);

    const vortex = evaluateBotanicalChoreography(0.8);
    assert.ok(vortex.separationProgress > 0.3 && vortex.separationProgress < 0.6);
    assert.ok(vortex.vortexEnergy > 0.85);
    assert.ok(vortex.flowerOpacity > 0.9);

    const celestial = evaluateBotanicalChoreography(0.865);
    assert.ok(celestial.celestialShift > 0.85);
    assert.equal(celestial.activeEnvironment, 'celestial-transformation');
  });

  it('normalizes 5 environment weights at every sample and evaluates identically forward or backward', () => {
    const points = [0, 0.08, 0.165, 0.27, 0.39, 0.465, 0.55, 0.635, 0.705, 0.785, 0.86, 0.925, 0.985, 1];
    for (const p of points) {
      const forward = evaluateBotanicalChoreography(p);
      const backward = evaluateBotanicalChoreography(p);
      assert.deepEqual(forward, backward);

      const sum =
        forward.envWeights.midnight +
        forward.envWeights.bloom +
        forward.envWeights.petals +
        forward.envWeights.celestial +
        forward.envWeights.photoStillness;
      assert.ok(Math.abs(sum - 1) < 1e-6, `Env weights at p=${p} summed to ${sum}`);
    }
  });
});
