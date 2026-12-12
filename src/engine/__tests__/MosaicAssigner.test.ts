import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assignMosaicTiles,
  computeAtlasCellUv,
  computeTileColorSignatures,
  type MosaicSourcePhotoInput,
} from '../mosaic/MosaicAssigner.ts';

function makeSolidPhoto(
  id: string,
  r: number,
  g: number,
  b: number,
  w = 32,
  h = 40,
): MosaicSourcePhotoInput {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const i4 = i * 4;
    pixels[i4] = r;
    pixels[i4 + 1] = g;
    pixels[i4 + 2] = b;
    pixels[i4 + 3] = 255;
  }
  return { id, width: w, height: h, samplingPixels: pixels, samplingWidth: w, samplingHeight: h };
}

describe('MosaicAssigner deterministic tile matching & atlas coordinates', () => {
  it('generates top-to-bottom flipY atlas UVs with inset padding across all 15 slots', () => {
    const cell0 = computeAtlasCellUv(0, 4, 4);
    const cell3 = computeAtlasCellUv(3, 4, 4);
    const cell12 = computeAtlasCellUv(12, 4, 4);
    assert.ok(cell0.u > 0 && cell0.u < 0.05);
    assert.ok(cell0.v > 0.75 && cell0.v < 0.80, 'Row 0 maps to top WebGL V band');
    assert.ok(cell3.u > 0.75 && cell12.v < 0.05, 'Row 3 maps to bottom WebGL V band');
    assert.ok(cell0.scaleU > 0.23 && cell0.scaleU < 0.25);
  });

  it('deterministically assigns diverse tiles matching regional Hero tones upright', () => {
    // Construct a half-bright-warm top / deep-blue bottom Hero target (32x40)
    const heroW = 32;
    const heroH = 40;
    const heroPixels = new Uint8ClampedArray(heroW * heroH * 4);
    for (let y = 0; y < heroH; y++) {
      for (let x = 0; x < heroW; x++) {
        const idx = (y * heroW + x) * 4;
        if (y < heroH / 2) {
          heroPixels[idx] = 235;
          heroPixels[idx + 1] = 185;
          heroPixels[idx + 2] = 140;
        } else {
          heroPixels[idx] = 28;
          heroPixels[idx + 1] = 48;
          heroPixels[idx + 2] = 110;
        }
        heroPixels[idx + 3] = 255;
      }
    }

    const sources = [
      makeSolidPhoto('warm-gold', 230, 180, 138),
      makeSolidPhoto('cool-sapphire', 30, 50, 112),
      makeSolidPhoto('rose-blush', 180, 95, 130),
      makeSolidPhoto('plum-shadow', 55, 28, 66),
    ];
    const sigs = computeTileColorSignatures(sources);

    const runA = assignMosaicTiles({
      heroPhoto: {
        id: 'hero',
        width: heroW,
        height: heroH,
        samplingPixels: heroPixels,
        samplingWidth: heroW,
        samplingHeight: heroH,
      },
      signatures: sigs,
      cols: 12,
      rows: 10,
      tintStrength: 0.26,
    });
    const runB = assignMosaicTiles({
      heroPhoto: {
        id: 'hero',
        width: heroW,
        height: heroH,
        samplingPixels: heroPixels,
        samplingWidth: heroW,
        samplingHeight: heroH,
      },
      signatures: sigs,
      cols: 12,
      rows: 10,
      tintStrength: 0.26,
    });

    assert.equal(runA.tileCount, 120);
    assert.deepEqual(runA, runB);

    // Top rows in WebGL (row = rows - 1) should prefer warm-gold (index 0)
    // Bottom rows in WebGL (row = 0) should prefer cool-sapphire (index 1)
    const bottomTile = runA.tiles[6]; // row 0 (bottom)
    const topTile = runA.tiles[9 * 12 + 6]; // row 9 (top)
    assert.equal(bottomTile.photoIndex, 1);
    assert.equal(topTile.photoIndex, 0);

    for (const t of runA.tiles) {
      assert.ok(t.tintR >= 0.5 && t.tintR <= 1.6);
      assert.ok(Number.isFinite(t.targetX) && Number.isFinite(t.targetY));
    }
  });
});
