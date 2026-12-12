import { extractPhotoPalette } from './PaletteExtractor.ts';
import type { PhotoMetadata } from './types.ts';

export interface SyntheticPhotoAsset {
  id: string;
  label: string;
  sourceType: 'synthetic';
  width: number;
  height: number;
  aspect: number;
  displayCanvas: HTMLCanvasElement;
  samplingPixels: Uint8ClampedArray;
  samplingWidth: number;
  samplingHeight: number;
  palette: PhotoMetadata['palette'];
}

function createOffscreenOrCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function extractSamplingBuffer(
  sourceCanvas: HTMLCanvasElement,
  maxSampleDim = 320,
): { pixels: Uint8ClampedArray; width: number; height: number } {
  const scale = Math.min(1, maxSampleDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const sw = Math.max(1, Math.round(sourceCanvas.width * scale));
  const sh = Math.max(1, Math.round(sourceCanvas.height * scale));
  const sampleCanvas = createOffscreenOrCanvas(sw, sh);
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) {
    return { pixels: new Uint8ClampedArray(sw * sh * 4), width: sw, height: sh };
  }
  sCtx.drawImage(sourceCanvas, 0, 0, sw, sh);
  const data = sCtx.getImageData(0, 0, sw, sh).data;
  return { pixels: data, width: sw, height: sh };
}

function drawMidnightOrchidStudy(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep midnight plum vignette
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.08, w * 0.5, h * 0.5, h * 0.68);
  bg.addColorStop(0, '#5c2c4d');
  bg.addColorStop(0.45, '#2b1332');
  bg.addColorStop(1, '#0e0713');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Warm champagne halo behind botanical silhouette
  const halo = ctx.createRadialGradient(w * 0.5, h * 0.44, 4, w * 0.5, h * 0.44, w * 0.36);
  halo.addColorStop(0, 'rgba(252, 232, 206, 0.92)');
  halo.addColorStop(0.35, 'rgba(227, 177, 146, 0.52)');
  halo.addColorStop(1, 'rgba(227, 177, 146, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Layered geometric botanical crest (upright, crisp contours for particle alignment check)
  ctx.save();
  ctx.translate(w * 0.5, h * 0.48);

  const petalCount = 7;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.rotate(angle);
    const pGrad = ctx.createLinearGradient(0, 0, 0, -h * 0.24);
    pGrad.addColorStop(0, 'rgba(255, 244, 232, 0.94)');
    pGrad.addColorStop(0.55, 'rgba(232, 176, 168, 0.85)');
    pGrad.addColorStop(1, 'rgba(130, 62, 92, 0.72)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(w * 0.11, -h * 0.08, w * 0.09, -h * 0.2, 0, -h * 0.24);
    ctx.bezierCurveTo(-w * 0.09, -h * 0.2, -w * 0.11, -h * 0.08, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  // Stem and delicate top orienting star mark so upright orientation is unmistakable
  ctx.strokeStyle = 'rgba(248, 226, 198, 0.88)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.04);
  ctx.quadraticCurveTo(w * 0.03, h * 0.18, -w * 0.02, h * 0.34);
  ctx.stroke();

  ctx.fillStyle = '#fff5e8';
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp subtle arch border for edge alignment check
  ctx.strokeStyle = 'rgba(236, 206, 169, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(w * 0.08, h * 0.06, w * 0.84, h * 0.88, w * 0.42);
  ctx.stroke();
}

function drawChampagneHorizon(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Landscape sunset over indigo sea
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#17203a');
  sky.addColorStop(0.42, '#4c3d62');
  sky.addColorStop(0.76, '#c77e6a');
  sky.addColorStop(1, '#f3c68f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.62);

  // Sun disc above horizon (off-center right to verify non-mirrored X orientation)
  const sunX = w * 0.66;
  const sunY = h * 0.42;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, w * 0.24);
  sunGlow.addColorStop(0, '#fff7e6');
  sunGlow.addColorStop(0.22, 'rgba(255, 224, 170, 0.85)');
  sunGlow.addColorStop(1, 'rgba(255, 194, 130, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h * 0.65);

  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.arc(sunX, sunY, h * 0.085, 0, Math.PI * 2);
  ctx.fill();

  // Horizon water band
  const sea = ctx.createLinearGradient(0, h * 0.62, 0, h);
  sea.addColorStop(0, '#4d334c');
  sea.addColorStop(0.45, '#1e213d');
  sea.addColorStop(1, '#0b1020');
  ctx.fillStyle = sea;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // Crisp sunlit shimmer bands on water
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const ry = h * (0.64 + t * 0.3);
    const rw = w * (0.28 - t * 0.16);
    ctx.fillStyle = `rgba(250, 212, 160, ${0.48 - t * 0.34})`;
    ctx.fillRect(sunX - rw * 0.5, ry, rw, 3);
  }

  // Asymmetric ridge silhouette on the left to verify X orientation & framing
  ctx.fillStyle = '#140f22';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(w * 0.18, h * 0.48);
  ctx.lineTo(w * 0.36, h * 0.58);
  ctx.lineTo(w * 0.48, h * 0.62);
  ctx.closePath();
  ctx.fill();
}

function drawBlushStarlightStudy(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#140c1f');
  bg.addColorStop(0.5, '#3b1d38');
  bg.addColorStop(1, '#1d1228');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft rose-ivory lantern prism
  const glow = ctx.createRadialGradient(w * 0.45, h * 0.44, 10, w * 0.45, h * 0.44, w * 0.48);
  glow.addColorStop(0, 'rgba(252, 232, 236, 0.92)');
  glow.addColorStop(0.4, 'rgba(226, 152, 174, 0.46)');
  glow.addColorStop(1, 'rgba(226, 152, 174, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Concentric calligraphic rings
  ctx.strokeStyle = 'rgba(249, 231, 224, 0.84)';
  ctx.lineWidth = 2.5;
  for (let r = 0; r < 4; r++) {
    ctx.beginPath();
    ctx.ellipse(
      w * 0.46,
      h * 0.45,
      w * (0.14 + r * 0.065),
      h * (0.12 + r * 0.055),
      -0.28 + r * 0.18,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }

  // Upper-left crescent accent for asymmetry verification
  ctx.fillStyle = '#fae7dc';
  ctx.beginPath();
  ctx.arc(w * 0.25, h * 0.22, w * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Generates three non-private synthetic test studies with distinct aspect ratios
 * (4:5 portrait, 4:3 landscape, 3:4 portrait) and distinct color palettes.
 */
export function createSyntheticDefaultPhotos(): SyntheticPhotoAsset[] {
  const specs = [
    {
      id: 'synthetic-orchid',
      label: 'Study I · Orchid (4:5)',
      width: 640,
      height: 800,
      draw: drawMidnightOrchidStudy,
    },
    {
      id: 'synthetic-horizon',
      label: 'Study II · Horizon (4:3)',
      width: 800,
      height: 600,
      draw: drawChampagneHorizon,
    },
    {
      id: 'synthetic-starlight',
      label: 'Study III · Lantern (3:4)',
      width: 600,
      height: 800,
      draw: drawBlushStarlightStudy,
    },
  ];

  return specs.map((spec) => {
    const canvas = createOffscreenOrCanvas(spec.width, spec.height);
    spec.draw(canvas);
    const { pixels, width, height } = extractSamplingBuffer(canvas);
    const palette = extractPhotoPalette({ pixels, width, height });

    return {
      id: spec.id,
      label: spec.label,
      sourceType: 'synthetic',
      width: spec.width,
      height: spec.height,
      aspect: spec.width / spec.height,
      displayCanvas: canvas,
      samplingPixels: pixels,
      samplingWidth: width,
      samplingHeight: height,
      palette,
    };
  });
}
