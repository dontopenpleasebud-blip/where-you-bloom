import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateUniverseChoreography } from '../UniverseChoreography.ts';

describe('UniverseChoreography master Gate 4 progression & reversibility', () => {
  it('resolves all featured 7-photo resting plateaus, rose, ribbon, gallery, crystal, and mosaic cleanly', () => {
    const p1 = evaluateUniverseChoreography(0.085);
    assert.equal(p1.activePhotoBeat, 0);
    assert.equal(p1.sharpPhotoOpacity, 1);
    assert.equal(p1.flowerOpacity, 0);

    const bud = evaluateUniverseChoreography(0.185);
    assert.ok(bud.flowerOpacity > 0.7);
    assert.ok(bud.bloomProgress < 0.05);

    const bloom = evaluateUniverseChoreography(0.25);
    assert.equal(bloom.flowerOpacity, 1);
    assert.ok(bloom.bloomProgress > 0.75);

    const p2 = evaluateUniverseChoreography(0.34);
    assert.equal(p2.activePhotoBeat, 1);
    assert.equal(p2.sharpPhotoOpacity, 1);

    const ribbon = evaluateUniverseChoreography(0.40);
    assert.ok(ribbon.ribbonVisibility > 0.85);

    const p3 = evaluateUniverseChoreography(0.435);
    assert.equal(p3.activePhotoBeat, 2);
    assert.equal(p3.sharpPhotoOpacity, 1);

    const gallery = evaluateUniverseChoreography(0.515);
    assert.ok(gallery.galleryVisibility > 0.9);
    assert.equal(gallery.sharpPhotoOpacity, 0);

    const crystal = evaluateUniverseChoreography(0.60);
    assert.ok(crystal.crystalVisibility > 0.9);

    const p4 = evaluateUniverseChoreography(0.64);
    assert.equal(p4.activePhotoBeat, 3);
    assert.equal(p4.sharpPhotoOpacity, 1);

    const p5 = evaluateUniverseChoreography(0.725);
    assert.equal(p5.activePhotoBeat, 4);
    assert.equal(p5.sharpPhotoOpacity, 1);

    const p6 = evaluateUniverseChoreography(0.805);
    assert.equal(p6.activePhotoBeat, 5);
    assert.equal(p6.sharpPhotoOpacity, 1);
    assert.equal(p6.activeEnvironment, 'celestial-transformation');

    const mosaic = evaluateUniverseChoreography(0.915);
    assert.ok(mosaic.mosaicVisibility > 0.95);
    assert.ok(mosaic.mosaicAssemblyProgress > 0.9);

    const hero = evaluateUniverseChoreography(0.985);
    assert.equal(hero.activePhotoBeat, 6);
    assert.equal(hero.sharpPhotoOpacity, 1);
    assert.equal(hero.mosaicVisibility, 0);
  });

  it('produces identical deterministic state when scrolled forward or backward and normalizes env weights', () => {
    const samples = [0, 0.085, 0.18, 0.25, 0.34, 0.43, 0.52, 0.635, 0.72, 0.805, 0.915, 0.985, 1];
    for (const p of samples) {
      const f = evaluateUniverseChoreography(p);
      const b = evaluateUniverseChoreography(p);
      assert.deepEqual(f, b);
      const sum =
        f.envWeights.midnight +
        f.envWeights.bloom +
        f.envWeights.petals +
        f.envWeights.celestial +
        f.envWeights.photoStillness +
        f.envWeights.crystal +
        f.envWeights.silk;
      assert.ok(Math.abs(sum - 1) < 1e-6);
    }
  });
});
