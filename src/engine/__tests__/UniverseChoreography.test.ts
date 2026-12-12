import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateUniverseChoreography,
  PHOTO_WINDOWS,
} from '../UniverseChoreography.ts';
import { GATE4R_CHAPTERS } from '../types.ts';

describe('Gate 4R Master Cinematic Birthday Choreography', () => {
  it('enforces particle-only resting photos (sharpPhotoOpacity === 0) and ends every scrolling note strictly before dissolution', () => {
    for (const w of PHOTO_WINDOWS) {
      const mid = (w.start + w.end) * 0.5;
      const state = evaluateUniverseChoreography(mid, { particleOnlyPhotos: true });

      assert.equal(state.activePhotoBeat, w.beat);
      assert.equal(state.particlePhotoHold, 1);
      assert.equal(state.sharpPhotoOpacity, 0, 'Main experience must NEVER overlay solid textures on photos');
      assert.equal(state.particleRestingLock, 1);
      assert.equal(state.interactionMode, 'photo-heart');
      assert.ok(state.activeNoteText && state.activeNoteText.length > 10);

      // Strictly after noteEnd and still inside photo interval -> note has left, photo still holds cleanly
      const afterNoteBeforeDissolve = (w.noteEnd + w.end) * 0.5;
      const postNoteState = evaluateUniverseChoreography(afterNoteBeforeDissolve);
      assert.equal(postNoteState.activePhotoBeat, w.beat);
      assert.equal(postNoteState.activeNoteText, null, 'Note must finish exiting before dissolution begins');

      // Dissolve only begins strictly after window.end
      assert.ok(w.noteEnd < w.end);
    }
  });

  it('starts the botanical chapter only after Image07 + Note 7 finish, then progresses continuously through Lotus, Celestial Flower, Orbit & Finale', () => {
    // End of Image07 plateau: flower must still be hidden
    const photo7 = evaluateUniverseChoreography(0.68);
    assert.equal(photo7.activePhotoBeat, 6);
    assert.equal(photo7.flowerOpacity, 0);

    // Closed Rosebud
    const bud = evaluateUniverseChoreography(0.738);
    assert.ok(bud.flowerOpacity > 0.3);
    assert.ok(bud.bloomProgress < 0.05);
    assert.equal(bud.interactionMode, 'botanical');

    // Full Crimson Rose Bloom
    const rose = evaluateUniverseChoreography(0.785);
    assert.equal(rose.flowerOpacity, 1);
    assert.ok(rose.bloomProgress > 0.9);
    assert.equal(rose.flowerFormMorph, 0);
    assert.equal(rose.activeEnvironment, 'botanical-bloom');

    // Detached Petals Vortex
    const vortex = evaluateUniverseChoreography(0.842);
    assert.ok(vortex.separationProgress > 0.7);
    assert.equal(vortex.activeEnvironment, 'floating-petals');

    // Secondary Luminous Blush Lotus
    const lotus = evaluateUniverseChoreography(0.892);
    assert.ok(lotus.flowerFormMorph >= 0.95 && lotus.flowerFormMorph <= 1.05);
    assert.equal(lotus.activeEnvironment, 'lotus-blush');

    // Celestial Nighttime Sapphire Flower
    const celestial = evaluateUniverseChoreography(0.938);
    assert.ok(celestial.flowerFormMorph > 1.85);
    assert.equal(celestial.activeEnvironment, 'celestial-transformation');

    // Final Orbiting 7 Particle Memories + Happy Birthday Finale
    const orbit = evaluateUniverseChoreography(0.968);
    assert.ok(orbit.orbitVisibility > 0.9);
    assert.equal(orbit.interactionMode, 'orbit');

    const finale = evaluateUniverseChoreography(0.995);
    assert.ok(finale.finalMessageOpacity > 0.9);
    assert.equal(finale.interactionMode, 'final-note');
  });

  it('produces identical deterministic state forward or backward with monotonic chapters and normalized env weights', () => {
    for (let i = 1; i < GATE4R_CHAPTERS.length; i++) {
      assert.equal(
        GATE4R_CHAPTERS[i - 1].end,
        GATE4R_CHAPTERS[i].start,
        'Master chapters must partition [0, 1] seamlessly',
      );
    }

    const fwd = [0.01, 0.09, 0.141, 0.288, 0.435, 0.676, 0.842, 0.925, 0.99];
    for (const p of fwd) {
      const a = evaluateUniverseChoreography(p);
      const b = evaluateUniverseChoreography(p);
      assert.deepEqual(a, b);
      const sum =
        a.envWeights.midnight +
        a.envWeights.bloom +
        a.envWeights.petals +
        a.envWeights.celestial +
        a.envWeights.photoStillness +
        a.envWeights.crystal +
        a.envWeights.silk;
      assert.ok(Math.abs(sum - 1) < 1e-5);
    }
  });
});
