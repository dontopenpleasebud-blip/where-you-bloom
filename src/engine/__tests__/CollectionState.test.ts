import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  reorderCollectionItems,
  resolveCollectionSequencePlan,
} from '../CollectionState.ts';

describe('CollectionState dynamic 1..15 photo sequence & reordering', () => {
  it('supports reordering without losing stable IDs and clamps invalid bounds', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
    const reordered = reorderCollectionItems(items, 0, 2);
    assert.deepEqual(
      reordered.map((x) => x.id),
      ['b', 'c', 'a', 'd'],
    );
    const clamped = reorderCollectionItems(reordered, -2, 99);
    assert.deepEqual(
      clamped.map((x) => x.id),
      ['c', 'a', 'd', 'b'],
    );
  });

  it('resolves all 7 cinematic sequence slots and Hero/Mosaic targets cleanly across 1, 3, 7, and 15 photos', () => {
    for (const count of [1, 3, 7, 15]) {
      const list = Array.from({ length: count }, (_, idx) => ({ id: `photo-${idx}` }));
      const plan = resolveCollectionSequencePlan(list, null, null);
      assert.equal(plan.slotIds.length, 7);
      assert.equal(plan.slotIndices.length, 7);
      for (const idx of plan.slotIndices) {
        assert.ok(idx >= 0 && idx < count);
      }
      assert.ok(plan.heroId.length > 0);
      assert.equal(plan.slotIds[6], plan.heroId);
    }
  });

  it('honors custom Hero and Mosaic target IDs and falls back cleanly if a selected ID is removed', () => {
    const list = ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({ id }));
    const custom = resolveCollectionSequencePlan(list, 'p2', 'p4');
    assert.equal(custom.heroId, 'p2');
    assert.equal(custom.heroIndex, 1);
    assert.equal(custom.mosaicTargetId, 'p4');
    assert.equal(custom.mosaicTargetIndex, 3);
    assert.equal(custom.slotIds[6], 'p2');

    // Simulate removing p2 and p4 from collection
    const trimmed = list.filter((x) => x.id !== 'p2' && x.id !== 'p4');
    const fallback = resolveCollectionSequencePlan(trimmed, 'p2', 'p4');
    assert.ok(trimmed.some((x) => x.id === fallback.heroId));
    assert.ok(trimmed.some((x) => x.id === fallback.mosaicTargetId));
  });
});
