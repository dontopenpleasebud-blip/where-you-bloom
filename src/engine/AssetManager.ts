import * as THREE from 'three';
import { extractPhotoPalette } from './PaletteExtractor.ts';
import { samplePhotoToParticles } from './PhotoSampler.ts';
import { createSyntheticDefaultPhotos } from './SyntheticPhotos.ts';
import type { PhotoMetadata, SampledPhotoData } from './types.ts';

export const MAX_LOADED_PHOTOS = 15;
const MAX_FILE_SIZE_BYTES = 32 * 1024 * 1024;
const MAX_DISPLAY_DIM = 1440;
const MAX_SAMPLING_DIM = 320;

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|avif|gif)$/i;

export interface LoadedPhotoRecord {
  id: string;
  label: string;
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

function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true;
  }
  return ALLOWED_EXTENSIONS.test(file.name);
}

async function decodeFileToBoundedCanvases(file: File): Promise<{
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
 * Manages synthetic default demonstrations and locally-selected private photographs
 * without uploading, bundling, or leaking image bytes.
 */
export class AssetManager {
  private records: LoadedPhotoRecord[] = [];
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
      texture: null,
    }));
  }

  public getPhotoCount(): number {
    return this.records.length;
  }

  public getMetadataList(): PhotoMetadata[] {
    return this.records.map((r) => ({
      id: r.id,
      label: r.label,
      sourceType: r.sourceType,
      width: r.width,
      height: r.height,
      aspect: r.aspect,
      palette: r.palette,
    }));
  }

  /**
   * Decodes and adds user-selected local files (browser File API only, never uploaded).
   * If currently showing only synthetic defaults, replaces defaults with the user's photos.
   */
  public async addLocalFiles(files: FileList | readonly File[]): Promise<PhotoLoadResult> {
    const fileArray = Array.from(files);
    const errors: string[] = [];
    let addedCount = 0;

    if (fileArray.length === 0) {
      return { addedCount: 0, errors: [] };
    }

    const usingOnlySynthetic = this.records.every((r) => r.sourceType === 'synthetic');
    const nextLocalRecords: LoadedPhotoRecord[] = [];

    for (const file of fileArray) {
      const currentTotal =
        (usingOnlySynthetic ? 0 : this.records.length) + nextLocalRecords.length;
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
          // Privacy-preserving label (never logs or exposes original disk path or private filename).
          label: `Local Photo #${this.localSequence} (${decoded.width}×${decoded.height})`,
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

    if (nextLocalRecords.length > 0) {
      if (usingOnlySynthetic) {
        this.releaseAllTexturesAndRecords();
        this.records = nextLocalRecords;
      } else {
        this.records.push(...nextLocalRecords);
      }
    }

    return { addedCount, errors };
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
      old.texture?.dispose();
      old.texture = null;

      this.records[index] = {
        id: `local-${this.localSequence}`,
        label: `Local Photo #${this.localSequence} (${decoded.width}×${decoded.height})`,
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
   * Invalidates existing WebGL texture objects after context loss so they are cleanly
   * re-uploaded from the retained bounded display canvases upon restoration.
   */
  public invalidateTexturesForContextLoss(): void {
    for (const record of this.records) {
      if (record.texture) {
        record.texture.dispose();
        record.texture = null;
      }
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
  }

  private releaseAllTexturesAndRecords(): void {
    for (const record of this.records) {
      record.texture?.dispose();
      record.texture = null;
    }
    this.records = [];
  }
}
