import { computePortraitPlaneSize } from '../PhotoSampler.ts';

export interface MosaicSourcePhotoInput {
  id: string;
  width: number;
  height: number;
  samplingPixels: Uint8ClampedArray;
  samplingWidth: number;
  samplingHeight: number;
}

export interface TileColorSignature {
  photoIndex: number;
  meanR: number;
  meanG: number;
  meanB: number;
  meanLum: number;
}

export interface MosaicTileAssignment {
  index: number;
  col: number;
  row: number;
  photoIndex: number;
  targetX: number;
  targetY: number;
  tileWidth: number;
  tileHeight: number;
  atlasU: number;
  atlasV: number;
  atlasScaleU: number;
  atlasScaleV: number;
  tintR: number;
  tintG: number;
  tintB: number;
  seed01: number;
  staggerOrder: number;
}

export interface MosaicAssignmentResult {
  cols: number;
  rows: number;
  tileCount: number;
  planeWidth: number;
  planeHeight: number;
  tiles: MosaicTileAssignment[];
  histogram: number[];
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function clampRange(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Computes WebGL CanvasTexture (`flipY = true`) normalized atlas UV origin
 * and size for slot `slotIndex` inside a `cols × rows` top-to-bottom HTML Canvas atlas.
 */
export function computeAtlasCellUv(
  slotIndex: number,
  atlasCols = 4,
  atlasRows = 4,
): { u: number; v: number; scaleU: number; scaleV: number } {
  const safeSlot = Math.max(0, Math.min(atlasCols * atlasRows - 1, Math.floor(slotIndex)));
  const col = safeSlot % atlasCols;
  const rowFromTop = Math.floor(safeSlot / atlasCols);
  const scaleU = 1 / atlasCols;
  const scaleV = 1 / atlasRows;

  // WebGL flipY flips V so top canvas row (`rowFromTop = 0`) maps to `v = 1 - scaleV`.
  // Add tiny 1.5% inset padding inside each cell to avoid bilinear edge bleeding.
  const padU = scaleU * 0.015;
  const padV = scaleV * 0.015;
  return {
    u: col * scaleU + padU,
    v: 1 - (rowFromTop + 1) * scaleV + padV,
    scaleU: scaleU - padU * 2,
    scaleV: scaleV - padV * 2,
  };
}

/**
 * Extracts perceptual RGB and luminance averages across each source photograph's
 * center-cropped square region (matching the thumbnail packed in the tile atlas).
 */
export function computeTileColorSignatures(
  photos: readonly MosaicSourcePhotoInput[],
): TileColorSignature[] {
  return photos.map((photo, photoIndex) => {
    const sw = Math.max(1, photo.samplingWidth);
    const sh = Math.max(1, photo.samplingHeight);
    const side = Math.min(sw, sh);
    const startX = Math.floor((sw - side) * 0.5);
    const startY = Math.floor((sh - side) * 0.5);

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    const stride = Math.max(1, Math.floor(side / 24));
    for (let y = startY; y < startY + side; y += stride) {
      for (let x = startX; x < startX + side; x += stride) {
        const idx = (y * sw + x) * 4;
        sumR += photo.samplingPixels[idx] / 255;
        sumG += photo.samplingPixels[idx + 1] / 255;
        sumB += photo.samplingPixels[idx + 2] / 255;
        count += 1;
      }
    }

    const inv = count > 0 ? 1 / count : 1;
    const meanR = sumR * inv;
    const meanG = sumG * inv;
    const meanB = sumB * inv;
    const meanLum = 0.2126 * meanR + 0.7152 * meanG + 0.0722 * meanB;

    return { photoIndex, meanR, meanG, meanB, meanLum };
  });
}

function sampleRegionAverageRgb(
  pixels: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  u0: number,
  u1: number,
  vBottom0: number,
  vBottom1: number,
): [number, number, number] {
  const x0 = Math.max(0, Math.min(imgW - 1, Math.floor(u0 * imgW)));
  const x1 = Math.max(x0 + 1, Math.min(imgW, Math.ceil(u1 * imgW)));
  // Convert bottom-up world V (0 bottom .. 1 top) to top-down ImageData Y
  const topY0 = Math.max(0, Math.min(imgH - 1, Math.floor((1 - vBottom1) * imgH)));
  const topY1 = Math.max(topY0 + 1, Math.min(imgH, Math.ceil((1 - vBottom0) * imgH)));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  const stepX = Math.max(1, Math.floor((x1 - x0) / 5));
  const stepY = Math.max(1, Math.floor((topY1 - topY0) / 5));
  for (let y = topY0; y < topY1; y += stepY) {
    for (let x = x0; x < x1; x += stepX) {
      const idx = (y * imgW + x) * 4;
      sumR += pixels[idx] / 255;
      sumG += pixels[idx + 1] / 255;
      sumB += pixels[idx + 2] / 255;
      count += 1;
    }
  }

  const inv = count > 0 ? 1 / count : 1;
  return [sumR * inv, sumG * inv, sumB * inv];
}

/**
 * Deterministic regional photograph mosaic assigner matching perceptual RGB + luminance
 * similarity while penalizing local repetition so all loaded images appear harmoniously
 * and resolve the selected Hero photograph from afar.
 */
export function assignMosaicTiles(input: {
  heroPhoto: MosaicSourcePhotoInput;
  signatures: readonly TileColorSignature[];
  cols: number;
  rows: number;
  atlasCols?: number;
  atlasRows?: number;
  tintStrength: number;
}): MosaicAssignmentResult {
  const cols = Math.max(6, Math.min(48, Math.round(input.cols)));
  const rows = Math.max(6, Math.min(36, Math.round(input.rows)));
  const atlasCols = input.atlasCols ?? 4;
  const atlasRows = input.atlasRows ?? 4;
  const maxTilesAtlas = atlasCols * atlasRows;
  const numSources = Math.max(1, Math.min(maxTilesAtlas, input.signatures.length));
  const signatures = input.signatures.slice(0, numSources);
  const tintMix = clampRange(input.tintStrength, 0, 0.45);

  const { planeWidth, planeHeight } = computePortraitPlaneSize(
    input.heroPhoto.width,
    input.heroPhoto.height,
  );
  const tileWidth = planeWidth / cols;
  const tileHeight = planeHeight / rows;

  const totalTiles = cols * rows;
  const tiles: MosaicTileAssignment[] = new Array(totalTiles);
  const gridPhotoIdx = new Int16Array(totalTiles).fill(-1);
  const histogram = new Array<number>(numSources).fill(0);
  const expectedPerPhoto = totalTiles / numSources;

  for (let row = 0; row < rows; row++) {
    const v0 = row / rows;
    const v1 = (row + 1) / rows;
    const centerY = ((row + 0.5) / rows - 0.5) * planeHeight;

    for (let col = 0; col < cols; col++) {
      const tileIdx = row * cols + col;
      const u0 = col / cols;
      const u1 = (col + 1) / cols;
      const centerX = ((col + 0.5) / cols - 0.5) * planeWidth;

      const [tr, tg, tb] = sampleRegionAverageRgb(
        input.heroPhoto.samplingPixels,
        input.heroPhoto.samplingWidth,
        input.heroPhoto.samplingHeight,
        u0,
        u1,
        v0,
        v1,
      );
      const tLum = 0.2126 * tr + 0.7152 * tg + 0.0722 * tb;

      let bestSlot = 0;
      let bestCost = Infinity;

      for (let s = 0; s < numSources; s++) {
        const sig = signatures[s];
        const dr = tr - sig.meanR;
        const dg = tg - sig.meanG;
        const db = tb - sig.meanB;
        const dLum = tLum - sig.meanLum;

        const colorCost = 0.28 * dr * dr + 0.52 * dg * dg + 0.2 * db * db + 0.35 * dLum * dLum;

        // Spatial diversity penalty inside immediate neighborhood when >= 3 photos exist
        let neighborPenalty = 0;
        if (numSources > 2) {
          if (col > 0 && gridPhotoIdx[tileIdx - 1] === s) neighborPenalty += 0.28;
          if (col > 1 && gridPhotoIdx[tileIdx - 2] === s) neighborPenalty += 0.09;
          if (row > 0 && gridPhotoIdx[tileIdx - cols] === s) neighborPenalty += 0.28;
          if (row > 0 && col > 0 && gridPhotoIdx[tileIdx - cols - 1] === s) {
            neighborPenalty += 0.12;
          }
          if (row > 0 && col + 1 < cols && gridPhotoIdx[tileIdx - cols + 1] === s) {
            neighborPenalty += 0.12;
          }
        }

        const usagePenalty =
          expectedPerPhoto > 0 ? Math.max(0, histogram[s] - expectedPerPhoto * 1.15) * 0.008 : 0;

        const totalCost = colorCost + neighborPenalty + usagePenalty;
        if (totalCost < bestCost) {
          bestCost = totalCost;
          bestSlot = s;
        }
      }

      gridPhotoIdx[tileIdx] = bestSlot;
      histogram[bestSlot] += 1;

      const sig = signatures[bestSlot];
      const atlas = computeAtlasCellUv(sig.photoIndex, atlasCols, atlasRows);

      // Compute subtle color balance ratio bounded cleanly so tiles stay recognizable
      const safeR = Math.max(0.08, sig.meanR);
      const safeG = Math.max(0.08, sig.meanG);
      const safeB = Math.max(0.08, sig.meanB);
      const gainR = clampRange(tr / safeR, 0.58, 1.55);
      const gainG = clampRange(tg / safeG, 0.58, 1.55);
      const gainB = clampRange(tb / safeB, 0.58, 1.55);

      const seed01 = Math.abs(Math.sin(tileIdx * 12.9898 + 4.1414) * 43758.5453) % 1;
      const radialDist = Math.hypot((col + 0.5) / cols - 0.5, (row + 0.5) / rows - 0.5) * 1.414;
      const staggerOrder = clamp01(radialDist * 0.6 + seed01 * 0.4);

      tiles[tileIdx] = {
        index: tileIdx,
        col,
        row,
        photoIndex: sig.photoIndex,
        targetX: centerX,
        targetY: centerY,
        tileWidth,
        tileHeight,
        atlasU: atlas.u,
        atlasV: atlas.v,
        atlasScaleU: atlas.scaleU,
        atlasScaleV: atlas.scaleV,
        tintR: 1 + (gainR - 1) * tintMix,
        tintG: 1 + (gainG - 1) * tintMix,
        tintB: 1 + (gainB - 1) * tintMix,
        seed01,
        staggerOrder,
      };
    }
  }

  return {
    cols,
    rows,
    tileCount: totalTiles,
    planeWidth,
    planeHeight,
    tiles,
    histogram,
  };
}
