import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computePortraitPlaneSize,
  samplePhotoToParticles,
  srgbToLinear,
} from '../PhotoSampler.ts';

function makeAsymmetricTestImage(width: number, height: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const isTop = y < height / 2;
      const isLeft = x < width / 2;
      // Top-left: warm red; Top-right: sky blue; Bottom-left: emerald; Bottom-right: gold
      if (isTop && isLeft) {
        pixels[idx] = 220;
        pixels[idx + 1] = 60;
        pixels[idx + 2] = 70;
      } else if (isTop && !isLeft) {
        pixels[idx] = 50;
        pixels[idx + 1] = 130;
        pixels[idx + 2] = 230;
      } else if (!isTop && isLeft) {
        pixels[idx] = 50;
        pixels[idx + 1] = 190;
        pixels[idx + 2] = 110;
      } else {
        pixels[idx] = 235;
        pixels[idx + 1] = 195;
        pixels[idx + 2] = 80;
      }
      pixels[idx + 3] = 255;
    }
  }
  return pixels;
}

describe('PhotoSampler deterministic sampling and orientation', () => {
  it('produces identical deterministic targets across repeated runs', () => {
    const pixels = makeAsymmetricTestImage(40, 50);
    const a = samplePhotoToParticles({
      id: 'test-a',
      label: 'Test A',
      sourceType: 'synthetic',
      pixels,
      width: 40,
      height: 50,
      particleCount: 400,
      seed: 12345,
    });
    const b = samplePhotoToParticles({
      id: 'test-a',
      label: 'Test A',
      sourceType: 'synthetic',
      pixels,
      width: 40,
      height: 50,
      particleCount: 400,
      seed: 12345,
    });

    assert.deepEqual(a.positions, b.positions);
    assert.deepEqual(a.colors, b.colors);
    assert.deepEqual(a.uvs, b.uvs);
    assert.deepEqual(a.features, b.features);
  });

  it('preserves portrait and landscape aspect ratios without stretching', () => {
    const portrait = computePortraitPlaneSize(640, 800);
    assert.ok(Math.abs(portrait.planeWidth / portrait.planeHeight - 0.8) < 1e-6);

    const landscape = computePortraitPlaneSize(1200, 800);
    assert.ok(Math.abs(landscape.planeWidth / landscape.planeHeight - 1.5) < 1e-6);
  });

  it('keeps reconstructed coordinates upright, unmirrored, and sRGB-to-linear accurate', () => {
    const width = 40;
    const height = 40;
    const pixels = makeAsymmetricTestImage(width, height);
    const sampled = samplePhotoToParticles({
      id: 'quad',
      label: 'Quad',
      sourceType: 'synthetic',
      pixels,
      width,
      height,
      particleCount: 900,
      seed: 99,
    });

    let foundTopLeftWarm = false;
    let foundTopRightCool = false;
    for (let i = 0; i < sampled.particleCount; i++) {
      const x = sampled.positions[i * 3];
      const y = sampled.positions[i * 3 + 1];
      const r = sampled.colors[i * 3];
      const b = sampled.colors[i * 3 + 2];
      const u = sampled.uvs[i * 2];
      const v = sampled.uvs[i * 2 + 1];

      // Top-left pixel (world x < -0.2, world y > +0.2) must be red-dominant, u < 0.5, v > 0.5
      if (x < -0.2 && y > 0.2) {
        assert.ok(r > b, 'Top-left should preserve warm red quadrant without flip/mirror');
        assert.ok(u < 0.5 && v > 0.5);
        foundTopLeftWarm = true;
      }
      // Top-right pixel (world x > +0.2, world y > +0.2) must be blue-dominant, u > 0.5, v > 0.5
      if (x > 0.2 && y > 0.2) {
        assert.ok(b > r, 'Top-right should preserve cool blue quadrant without mirror');
        assert.ok(u > 0.5 && v > 0.5);
        foundTopRightCool = true;
      }
    }

    assert.equal(foundTopLeftWarm, true);
    assert.equal(foundTopRightCool, true);
    assert.ok(Math.abs(srgbToLinear(0.5) - 0.214041) < 1e-4);
  });

  it('maintains exact requested particle count between consecutive targets', () => {
    const p1 = samplePhotoToParticles({
      id: 'p1',
      label: 'P1',
      sourceType: 'synthetic',
      pixels: makeAsymmetricTestImage(64, 80),
      width: 64,
      height: 80,
      particleCount: 16000,
    });
    const p2 = samplePhotoToParticles({
      id: 'p2',
      label: 'P2',
      sourceType: 'synthetic',
      pixels: makeAsymmetricTestImage(100, 60),
      width: 100,
      height: 60,
      particleCount: 16000,
    });
    assert.equal(p1.particleCount, 16000);
    assert.equal(p2.particleCount, 16000);
    assert.equal(p1.positions.length, p2.positions.length);
  });

  it('distributes prefix slices uniformly across all quadrants so drawRange scaling never clips', () => {
    const sampled = samplePhotoToParticles({
      id: 'quad-prefix',
      label: 'Quad Prefix',
      sourceType: 'synthetic',
      pixels: makeAsymmetricTestImage(64, 64),
      width: 64,
      height: 64,
      particleCount: 4000,
      seed: 777,
    });

    const quarter = 1000;
    let tl = 0;
    let tr = 0;
    let bl = 0;
    let br = 0;
    for (let i = 0; i < quarter; i++) {
      const x = sampled.positions[i * 3];
      const y = sampled.positions[i * 3 + 1];
      if (x < 0 && y > 0) tl += 1;
      else if (x > 0 && y > 0) tr += 1;
      else if (x < 0 && y < 0) bl += 1;
      else if (x > 0 && y < 0) br += 1;
    }

    assert.ok(tl > 180 && tr > 180 && bl > 180 && br > 180);
  });
});
