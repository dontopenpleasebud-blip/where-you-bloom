import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractPhotoPalette } from '../PaletteExtractor.ts';

function makeSolidBuffer(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const off = i * 4;
    buf[off] = r;
    buf[off + 1] = g;
    buf[off + 2] = b;
    buf[off + 3] = 255;
  }
  return buf;
}

describe('PaletteExtractor artistic constraints', () => {
  it('distinguishes warm sunset tones from cool dusk tones while constraining backdrop luminance', () => {
    const warm = extractPhotoPalette({
      pixels: makeSolidBuffer(32, 32, 235, 165, 95),
      width: 32,
      height: 32,
    });
    const cool = extractPhotoPalette({
      pixels: makeSolidBuffer(32, 32, 65, 115, 210),
      width: 32,
      height: 32,
    });

    assert.ok(warm.warmth > 0.3);
    assert.ok(cool.warmth < -0.3);
    assert.notEqual(warm.dominantHex, cool.dominantHex);

    // Constrained dominant background never becomes blinding white
    const warmDomR = Number.parseInt(warm.dominantHex.slice(1, 3), 16);
    const warmDomG = Number.parseInt(warm.dominantHex.slice(3, 5), 16);
    const warmDomB = Number.parseInt(warm.dominantHex.slice(5, 7), 16);
    assert.ok(Math.max(warmDomR, warmDomG, warmDomB) < 120);
  });

  it('ignores clipped pure white/black borders when extracting scene palette', () => {
    const width = 40;
    const height = 40;
    const buf = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const off = (y * width + x) * 4;
        const inCenter = x >= 12 && x < 28 && y >= 12 && y < 28;
        buf[off] = inCenter ? 190 : 255;
        buf[off + 1] = inCenter ? 110 : 255;
        buf[off + 2] = inCenter ? 140 : 255;
        buf[off + 3] = 255;
      }
    }
    const palette = extractPhotoPalette({ pixels: buf, width, height });
    assert.notEqual(palette.accentHex.toLowerCase(), '#ffffff');
  });
});
