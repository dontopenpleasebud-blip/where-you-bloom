import * as THREE from 'three';
import {
  reorderCollectionItems,
  resolveCollectionSequencePlan,
  type CollectionSequencePlan,
} from './CollectionState.ts';
import { extractPhotoPalette } from './PaletteExtractor.ts';
import { samplePhotoToParticles } from './PhotoSampler.ts';
import { createSyntheticDefaultPhotos } from './SyntheticPhotos.ts';
import type {
  PaletteOverrideMode,
  PhotoMetadata,
  SampledPhotoData,
} from './types.ts';

export const MAX_LOADED_PHOTOS = 15;
const MAX_FILE_SIZE_BYTES = 32 * 1024 * 1024;
const MAX_DISPLAY_DIM = 1440;
const MAX_SAMPLING_DIM = 320;
const ATLAS_COLS = 4;
const ATLAS_ROWS = 4;
const ATLAS_CELL_SIZE = 256;

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|avif|gif)$/i;

export interface LoadedPhotoRecord {
  id: string;
  label: string;
  caption: string;
  envOverride: PaletteOverrideMode | null;
  sourceType: 'synthetic' | 'local-file';
  width: number;
  height: number;
  aspect: number;
  displayCanvas: HTMLCanvasElement;
  samplingPixels: Uint8ClampedArray;
  samplingWidth: number;
  samplingHeight: number;
  palette: PhotoMetadata['palette'];
  texture: THREE.CanvasTexture | null;
}

export interface PhotoLoadResult {
  addedCount: number;
  errors: string[];
}

export interface TileAtlasInfo {
  texture: THREE.CanvasTexture;
  cols: number;
  rows: number;
  cellCount: number;
}

function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true;
  }
  return ALLOWED_EXTENSIONS.test(file.name);
}

async function decodeFileToBoundedCanvases(file: Blob): Promise<{
  width: number;
  height: number;
  displayCanvas: HTMLCanvasElement;
  samplingPixels: Uint8ClampedArray;
  samplingWidth: number;
  samplingHeight: number;
}> {
  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawable: CanvasImageSource;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
      drawable = bitmap;
    } else {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Image decoding failed.'));
        image.src = objectUrl!;
      });
      sourceWidth = img.naturalWidth || img.width;
      sourceHeight = img.naturalHeight || img.height;
      drawable = img;
    }

    if (sourceWidth <= 0 || sourceHeight <= 0) {
      throw new Error('Decoded image has invalid dimensions.');
    }

    const displayScale = Math.min(1, MAX_DISPLAY_DIM / Math.max(sourceWidth, sourceHeight));
    const dispW = Math.max(1, Math.round(sourceWidth * displayScale));
    const dispH = Math.max(1, Math.round(sourceHeight * displayScale));

    const displayCanvas = document.createElement('canvas');
    displayCanvas.width = dispW;
    displayCanvas.height = dispH;
    const dCtx = displayCanvas.getContext('2d');
    if (!dCtx) {
      throw new Error('2D canvas context is unavailable for image processing.');
    }
    dCtx.drawImage(drawable, 0, 0, dispW, dispH);

    const sampleScale = Math.min(1, MAX_SAMPLING_DIM / Math.max(dispW, dispH));
    const sampW = Math.max(1, Math.round(dispW * sampleScale));
    const sampH = Math.max(1, Math.round(dispH * sampleScale));

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampW;
    sampleCanvas.height = sampH;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) {
      throw new Error('2D sampling context is unavailable.');
    }
    sCtx.drawImage(displayCanvas, 0, 0, sampW, sampH);
    const samplingPixels = sCtx.getImageData(0, 0, sampW, sampH).data;

    return {
      width: dispW,
      height: dispH,
      displayCanvas,
      samplingPixels,
      samplingWidth: sampW,
      samplingHeight: sampH,
    };
  } finally {
    bitmap?.close();
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Manages the dynamic 1..15 photo collection, local File API decoding, reordering,
 * hero/mosaic target assignment, bounded GPU texture lifecycle, and packed 4×4 tile atlas.
 */
export class AssetManager {
  private records: LoadedPhotoRecord[] = [];
  private heroPhotoId: string | null = null;
  private mosaicTargetId: string | null = null;
  private tileAtlasCanvas: HTMLCanvasElement | null = null;
  private tileAtlasTexture: THREE.CanvasTexture | null = null;
  private tileAtlasDirty = true;
  private localSequence = 0;
  private disposed = false;

  constructor() {
    this.loadSyntheticDefaults();
  }

  public loadSyntheticDefaults(): void {
    this.releaseAllTexturesAndRecords();
    const defaults = createSyntheticDefaultPhotos();
    this.records = defaults.map((item) => ({
      ...item,
      envOverride: null,
      texture: null,
    }));
    this.heroPhotoId = this.records[this.records.length - 1]?.id ?? null;
    this.mosaicTargetId = this.heroPhotoId;
    this.tileAtlasDirty = true;
  }

  public getPhotoCount(): number {
    return this.records.length;
  }

  public getRecords(): readonly LoadedPhotoRecord[] {
    return this.records;
  }

  public getSequencePlan(): CollectionSequencePlan {
    return resolveCollectionSequencePlan(
      this.records,
      this.heroPhotoId,
      this.mosaicTargetId,
    );
  }

  public getMetadataList(): PhotoMetadata[] {
    const plan = this.getSequencePlan();
    return this.records.map((r) => ({
      id: r.id,
      label: r.label,
      caption: r.caption,
      envOverride: r.envOverride,
      isHero: r.id === plan.heroId,
      isMosaicTarget: r.id === plan.mosaicTargetId,
      sourceType: r.sourceType,
      width: r.width,
      height: r.height,
      aspect: r.aspect,
      palette: r.palette,
    }));
  }

  public setHeroPhoto(id: string): void {
    if (this.records.some((r) => r.id === id)) {
      this.heroPhotoId = id;
    }
  }

  public setMosaicTarget(id: string): void {
    if (this.records.some((r) => r.id === id)) {
      this.mosaicTargetId = id;
    }
  }

  public setPhotoCaption(id: string, caption: string): void {
    const entry = this.records.find((r) => r.id === id);
    if (entry) {
      entry.caption = caption.slice(0, 120);
    }
  }

  public setPhotoEnvOverride(id: string, mode: PaletteOverrideMode | null): void {
    const entry = this.records.find((r) => r.id === id);
    if (entry) {
      entry.envOverride = mode;
    }
  }

  public reorderPhoto(fromIndex: number, toIndex: number): boolean {
    if (
      fromIndex < 0 ||
      fromIndex >= this.records.length ||
      toIndex < 0 ||
      toIndex >= this.records.length ||
      fromIndex === toIndex
    ) {
      return false;
    }
    this.records = reorderCollectionItems(this.records, fromIndex, toIndex);
    this.tileAtlasDirty = true;
    return true;
  }

  /**
   * Decodes and adds user-selected local files (browser File API only, never uploaded).
   */
  public async addLocalFiles(
    files: FileList | readonly File[],
    onProgress?: (loaded: number, total: number) => void,
    replaceExisting = false,
  ): Promise<PhotoLoadResult> {
    const fileArray = Array.from(files);
    const errors: string[] = [];
    let addedCount = 0;

    if (fileArray.length === 0) {
      return { addedCount: 0, errors: [] };
    }

    const shouldReplaceAll =
      replaceExisting || this.records.every((r) => r.sourceType === 'synthetic');
    const nextLocalRecords: LoadedPhotoRecord[] = [];
    const total = fileArray.length;

    for (let i = 0; i < total; i++) {
      const file = fileArray[i];
      onProgress?.(i, total);

      const currentTotal =
        (shouldReplaceAll ? 0 : this.records.length) + nextLocalRecords.length;
      if (currentTotal >= MAX_LOADED_PHOTOS) {
        errors.push(`Maximum of ${MAX_LOADED_PHOTOS} photographs reached.`);
        break;
      }

      if (!isSupportedImageFile(file)) {
        errors.push('Skipped an unsupported file type (choose JPEG, PNG, WebP, or AVIF).');
        continue;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push('Skipped a file exceeding the 32 MB safety limit.');
        continue;
      }

      try {
        const decoded = await decodeFileToBoundedCanvases(file);
        if (this.disposed) return { addedCount: 0, errors };

        this.localSequence += 1;
        const palette = extractPhotoPalette({
          pixels: decoded.samplingPixels,
          width: decoded.samplingWidth,
          height: decoded.samplingHeight,
        });

        nextLocalRecords.push({
          id: `local-${this.localSequence}`,
          // Privacy-preserving label (never logs or exposes original disk path or filename).
          label: `Local Photo #${this.localSequence} (${decoded.width}×${decoded.height})`,
          caption: '',
          envOverride: null,
          sourceType: 'local-file',
          width: decoded.width,
          height: decoded.height,
          aspect: decoded.width / decoded.height,
          displayCanvas: decoded.displayCanvas,
          samplingPixels: decoded.samplingPixels,
          samplingWidth: decoded.samplingWidth,
          samplingHeight: decoded.samplingHeight,
          palette,
          texture: null,
        });
        addedCount += 1;
      } catch {
        errors.push('One selected image could not be decoded.');
      }
    }
    onProgress?.(total, total);

    if (nextLocalRecords.length > 0) {
      if (shouldReplaceAll) {
        this.releaseAllTexturesAndRecords();
        this.records = nextLocalRecords;
        this.heroPhotoId = this.records[this.records.length - 1]?.id ?? null;
        this.mosaicTargetId = this.heroPhotoId;
      } else {
        this.records.push(...nextLocalRecords);
      }
      this.tileAtlasDirty = true;
    }

    return { addedCount, errors };
  }

  /**
   * Decodes and loads bundled or static image URLs locally via Browser ImageBitmap/fetch,
   * preserving EXIF orientation, aspect ratio, and zero filename exposure.
   */
  public async loadBundledAssetUrls(urls: readonly string[]): Promise<PhotoLoadResult> {
    if (urls.length === 0 || this.disposed) {
      return { addedCount: 0, errors: [] };
    }

    const errors: string[] = [];
    const nextRecords: LoadedPhotoRecord[] = [];
    const limit = Math.min(MAX_LOADED_PHOTOS, urls.length);

    for (let i = 0; i < limit; i++) {
      try {
        const res = await fetch(urls[i]);
        if (!res.ok) {
          errors.push(`Bundled asset #${i + 1} failed HTTP fetch (${res.status}).`);
          continue;
        }
        const blob = await res.blob();
        const decoded = await decodeFileToBoundedCanvases(blob);
        if (this.disposed) return { addedCount: 0, errors };

        this.localSequence += 1;
        const palette = extractPhotoPalette({
          pixels: decoded.samplingPixels,
          width: decoded.samplingWidth,
          height: decoded.samplingHeight,
        });

        nextRecords.push({
          id: `asset-${i + 1}`,
          label: `Memory #${i + 1} (${decoded.width}×${decoded.height})`,
          caption: '',
          envOverride: null,
          sourceType: 'local-file',
          width: decoded.width,
          height: decoded.height,
          aspect: decoded.width / decoded.height,
          displayCanvas: decoded.displayCanvas,
          samplingPixels: decoded.samplingPixels,
          samplingWidth: decoded.samplingWidth,
          samplingHeight: decoded.samplingHeight,
          palette,
          texture: null,
        });
      } catch {
        errors.push(`Bundled asset #${i + 1} could not be decoded.`);
      }
    }

    if (nextRecords.length > 0 && !this.disposed) {
      this.releaseAllTexturesAndRecords();
      this.records = nextRecords;
      this.heroPhotoId = this.records[this.records.length - 1]?.id ?? null;
      this.mosaicTargetId = this.heroPhotoId;
      this.tileAtlasDirty = true;
    }

    return { addedCount: nextRecords.length, errors };
  }

  public async replacePhotoAt(index: number, file: File): Promise<PhotoLoadResult> {
    if (index < 0 || index >= this.records.length) {
      return { addedCount: 0, errors: ['Invalid photograph slot selected.'] };
    }
    if (!isSupportedImageFile(file) || file.size > MAX_FILE_SIZE_BYTES) {
      return { addedCount: 0, errors: ['Unsupported file type or size over 32 MB.'] };
    }

    try {
      const decoded = await decodeFileToBoundedCanvases(file);
      if (this.disposed) return { addedCount: 0, errors: [] };

      this.localSequence += 1;
      const palette = extractPhotoPalette({
        pixels: decoded.samplingPixels,
        width: decoded.samplingWidth,
        height: decoded.samplingHeight,
      });

      const old = this.records[index];
      const wasHero = old.id === this.heroPhotoId;
      const wasMosaicTarget = old.id === this.mosaicTargetId;
      old.texture?.dispose();
      old.texture = null;

      const nextId = `local-${this.localSequence}`;
      this.records[index] = {
        id: nextId,
        label: `Local Photo #${this.localSequence} (${decoded.width}×${decoded.height})`,
        caption: old.caption,
        envOverride: old.envOverride,
        sourceType: 'local-file',
        width: decoded.width,
        height: decoded.height,
        aspect: decoded.width / decoded.height,
        displayCanvas: decoded.displayCanvas,
        samplingPixels: decoded.samplingPixels,
        samplingWidth: decoded.samplingWidth,
        samplingHeight: decoded.samplingHeight,
        palette,
        texture: null,
      };
      if (wasHero) this.heroPhotoId = nextId;
      if (wasMosaicTarget) this.mosaicTargetId = nextId;
      this.tileAtlasDirty = true;
      return { addedCount: 1, errors: [] };
    } catch {
      return { addedCount: 0, errors: ['Replacement image could not be decoded.'] };
    }
  }

  public removePhotoAt(index: number): boolean {
    if (index < 0 || index >= this.records.length) return false;
    const [removed] = this.records.splice(index, 1);
    removed?.texture?.dispose();
    if (this.records.length === 0) {
      this.loadSyntheticDefaults();
    } else {
      if (removed?.id === this.heroPhotoId) {
        this.heroPhotoId = this.records[this.records.length - 1]?.id ?? null;
      }
      if (removed?.id === this.mosaicTargetId) {
        this.mosaicTargetId = this.heroPhotoId;
      }
      this.tileAtlasDirty = true;
    }
    return true;
  }

  public getOrCreateTexture(index: number): THREE.CanvasTexture | null {
    const safeIdx = this.resolveWrappedIndex(index);
    const record = this.records[safeIdx];
    if (!record) return null;

    if (!record.texture) {
      const tex = new THREE.CanvasTexture(record.displayCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      record.texture = tex;
    }
    return record.texture;
  }

  /**
   * Builds/returns a single bounded 4×4 GPU texture atlas (`1024×1024`) packing
   * aspect-fitted miniature thumbnails for up to 15 photos so MosaicEngine renders
   * hundreds of tiles in 1 draw call without allocating 15 full-res textures.
   */
  public getOrCreateTileAtlas(): TileAtlasInfo {
    if (!this.tileAtlasCanvas) {
      this.tileAtlasCanvas = document.createElement('canvas');
      this.tileAtlasCanvas.width = ATLAS_COLS * ATLAS_CELL_SIZE;
      this.tileAtlasCanvas.height = ATLAS_ROWS * ATLAS_CELL_SIZE;
    }

    if (this.tileAtlasDirty || !this.tileAtlasTexture) {
      const ctx = this.tileAtlasCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#120818';
        ctx.fillRect(0, 0, this.tileAtlasCanvas.width, this.tileAtlasCanvas.height);

        const count = Math.min(MAX_LOADED_PHOTOS, this.records.length);
        for (let i = 0; i < count; i++) {
          const rec = this.records[i];
          const col = i % ATLAS_COLS;
          const row = Math.floor(i / ATLAS_COLS);
          const dx = col * ATLAS_CELL_SIZE;
          const dy = row * ATLAS_CELL_SIZE;

          // Center-crop square thumbnail preserving orientation without stretching
          const srcW = rec.displayCanvas.width;
          const srcH = rec.displayCanvas.height;
          const side = Math.min(srcW, srcH);
          const sx = (srcW - side) * 0.5;
          const sy = (srcH - side) * 0.5;
          ctx.drawImage(
            rec.displayCanvas,
            sx,
            sy,
            side,
            side,
            dx,
            dy,
            ATLAS_CELL_SIZE,
            ATLAS_CELL_SIZE,
          );
        }
      }

      if (!this.tileAtlasTexture) {
        this.tileAtlasTexture = new THREE.CanvasTexture(this.tileAtlasCanvas);
        this.tileAtlasTexture.colorSpace = THREE.SRGBColorSpace;
        this.tileAtlasTexture.minFilter = THREE.LinearMipmapLinearFilter;
        this.tileAtlasTexture.magFilter = THREE.LinearFilter;
        this.tileAtlasTexture.generateMipmaps = true;
      }
      this.tileAtlasTexture.needsUpdate = true;
      this.tileAtlasDirty = false;
    }

    return {
      texture: this.tileAtlasTexture,
      cols: ATLAS_COLS,
      rows: ATLAS_ROWS,
      cellCount: Math.min(MAX_LOADED_PHOTOS, this.records.length),
    };
  }

  public releaseUnusedFullTextures(activeIndices: ReadonlySet<number>): void {
    for (let i = 0; i < this.records.length; i++) {
      if (!activeIndices.has(i) && this.records[i].texture) {
        this.records[i].texture!.dispose();
        this.records[i].texture = null;
      }
    }
  }

  public invalidateTexturesForContextLoss(): void {
    for (const record of this.records) {
      if (record.texture) {
        record.texture.dispose();
        record.texture = null;
      }
    }
    if (this.tileAtlasTexture) {
      this.tileAtlasTexture.dispose();
      this.tileAtlasTexture = null;
      this.tileAtlasDirty = true;
    }
  }

  public buildSampledDataset(index: number, particleCount: number): SampledPhotoData {
    const safeIdx = this.resolveWrappedIndex(index);
    const record = this.records[safeIdx];
    if (!record) {
      throw new Error('AssetManager has no loaded photographs.');
    }

    return samplePhotoToParticles({
      id: record.id,
      label: record.label,
      sourceType: record.sourceType,
      pixels: record.samplingPixels,
      width: record.samplingWidth,
      height: record.samplingHeight,
      particleCount,
      seed: 20270128 + safeIdx * 997,
      palette: record.palette,
    });
  }

  public resolveWrappedIndex(index: number): number {
    if (this.records.length === 0) return 0;
    const n = this.records.length;
    return ((Math.floor(index) % n) + n) % n;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseAllTexturesAndRecords();
    if (this.tileAtlasTexture) {
      this.tileAtlasTexture.dispose();
      this.tileAtlasTexture = null;
    }
    this.tileAtlasCanvas = null;
  }

  private releaseAllTexturesAndRecords(): void {
    for (const record of this.records) {
      record.texture?.dispose();
      record.texture = null;
    }
    this.records = [];
    this.tileAtlasDirty = true;
  }
}
