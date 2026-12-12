import { extractPhotoPalette } from './PaletteExtractor.ts';
import type { PhotoMetadata } from './types.ts';

export interface SyntheticPhotoAsset {
  id: string;
  label: string;
  caption: string;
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

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.08, w * 0.5, h * 0.5, h * 0.68);
  bg.addColorStop(0, '#5c2c4d');
  bg.addColorStop(0.45, '#2b1332');
  bg.addColorStop(1, '#0e0713');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const halo = ctx.createRadialGradient(w * 0.5, h * 0.44, 4, w * 0.5, h * 0.44, w * 0.36);
  halo.addColorStop(0, 'rgba(252, 232, 206, 0.92)');
  halo.addColorStop(0.35, 'rgba(227, 177, 146, 0.52)');
  halo.addColorStop(1, 'rgba(227, 177, 146, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.48);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 - Math.PI / 2;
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

  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#17203a');
  sky.addColorStop(0.42, '#4c3d62');
  sky.addColorStop(0.76, '#c77e6a');
  sky.addColorStop(1, '#f3c68f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.62);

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

  const sea = ctx.createLinearGradient(0, h * 0.62, 0, h);
  sea.addColorStop(0, '#4d334c');
  sea.addColorStop(0.45, '#1e213d');
  sea.addColorStop(1, '#0b1020');
  ctx.fillStyle = sea;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const ry = h * (0.64 + t * 0.3);
    const rw = w * (0.28 - t * 0.16);
    ctx.fillStyle = `rgba(250, 212, 160, ${0.48 - t * 0.34})`;
    ctx.fillRect(sunX - rw * 0.5, ry, rw, 3);
  }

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

  const glow = ctx.createRadialGradient(w * 0.45, h * 0.44, 10, w * 0.45, h * 0.44, w * 0.48);
  glow.addColorStop(0, 'rgba(252, 232, 236, 0.92)');
  glow.addColorStop(0.4, 'rgba(226, 152, 174, 0.46)');
  glow.addColorStop(1, 'rgba(226, 152, 174, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(249, 231, 224, 0.84)';
  ctx.lineWidth = 2.5;
  for (let r = 0; r < 4; r++) {
    ctx.beginPath();
    ctx.ellipse(w * 0.46, h * 0.45, w * (0.14 + r * 0.065), h * (0.12 + r * 0.055), -0.28 + r * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#fae7dc';
  ctx.beginPath();
  ctx.arc(w * 0.25, h * 0.22, w * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function drawSolariumStudy(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#2a1625');
  bg.addColorStop(0.55, '#7e3c4c');
  bg.addColorStop(1, '#dfb07d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const disc = ctx.createRadialGradient(w * 0.5, h * 0.42, 6, w * 0.5, h * 0.42, w * 0.4);
  disc.addColorStop(0, '#fff7ea');
  disc.addColorStop(0.35, 'rgba(247, 198, 148, 0.82)');
  disc.addColorStop(1, 'rgba(247, 198, 148, 0)');
  ctx.fillStyle = disc;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 240, 220, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.42, w * 0.26, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(25, 11, 26, 0.72)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.quadraticCurveTo(w * 0.48, h * 0.68, w, h);
  ctx.fill();
}

function drawNocturnePrismStudy(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.45, h * 0.6);
  bg.addColorStop(0, '#28457a');
  bg.addColorStop(0.5, '#131d3d');
  bg.addColorStop(1, '#070a18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Geometric sapphire crystalline diamond silhouette
  ctx.save();
  ctx.translate(w * 0.5, h * 0.46);
  const grad = ctx.createLinearGradient(-w * 0.25, -h * 0.3, w * 0.25, h * 0.3);
  grad.addColorStop(0, '#d5ebff');
  grad.addColorStop(0.5, '#689ce8');
  grad.addColorStop(1, '#263a72');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.28);
  ctx.lineTo(w * 0.24, 0);
  ctx.lineTo(0, h * 0.28);
  ctx.lineTo(-w * 0.24, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGoldenTideStudy(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#162834');
  bg.addColorStop(0.52, '#3d696d');
  bg.addColorStop(1, '#e6bd8a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255, 241, 212, 0.9)';
  ctx.beginPath();
  ctx.arc(w * 0.35, h * 0.36, h * 0.14, 0, Math.PI * 2);
  ctx.fill();

  for (let band = 0; band < 4; band++) {
    ctx.fillStyle = `rgba(18, 28, 38, ${0.25 + band * 0.16})`;
    ctx.beginPath();
    const yBase = h * (0.56 + band * 0.1);
    ctx.moveTo(0, yBase);
    ctx.bezierCurveTo(w * 0.33, yBase - 28, w * 0.66, yBase + 28, w, yBase - 12);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }
}

function drawVelvetIrisHeroStudy(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // High-contrast painterly hero composition ideal for mosaic macro/micro resolution
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.38, 12, w * 0.5, h * 0.48, h * 0.62);
  bg.addColorStop(0, '#ffd8c4');
  bg.addColorStop(0.28, '#c84b68');
  bg.addColorStop(0.62, '#48132d');
  bg.addColorStop(1, '#120611');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Distinct left-gold & right-rose asymmetric light crown for unmistakable hero recognizability
  const crown = ctx.createRadialGradient(w * 0.5, h * 0.38, 4, w * 0.5, h * 0.38, w * 0.28);
  crown.addColorStop(0, '#fff9ee');
  crown.addColorStop(0.45, 'rgba(250, 198, 164, 0.85)');
  crown.addColorStop(1, 'rgba(250, 198, 164, 0)');
  ctx.fillStyle = crown;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 232, 204, 0.88)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.4, w * 0.18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fff5ea';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.4, w * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Generates seven non-private synthetic test studies spanning portrait, landscape,
 * and square aspect ratios with varied high-contrast color palettes for automated tests & demos.
 */
export function createSyntheticDefaultPhotos(): SyntheticPhotoAsset[] {
  const specs = [
    {
      id: 'synthetic-orchid',
      label: 'Study I · Orchid (4:5)',
      caption: 'Quiet light before the rose wakes.',
      width: 640,
      height: 800,
      draw: drawMidnightOrchidStudy,
    },
    {
      id: 'synthetic-horizon',
      label: 'Study II · Horizon (4:3)',
      caption: 'Returned through drifting petals.',
      width: 800,
      height: 600,
      draw: drawChampagneHorizon,
    },
    {
      id: 'synthetic-starlight',
      label: 'Study III · Lantern (3:4)',
      caption: 'Revealed from living silk.',
      width: 600,
      height: 800,
      draw: drawBlushStarlightStudy,
    },
    {
      id: 'synthetic-solarium',
      label: 'Study IV · Solarium (1:1)',
      caption: 'Held in sculpted crystal.',
      width: 720,
      height: 720,
      draw: drawSolariumStudy,
    },
    {
      id: 'synthetic-nocturne',
      label: 'Study V · Sapphire (3:4)',
      caption: 'Cradled among dusk currents.',
      width: 600,
      height: 800,
      draw: drawNocturnePrismStudy,
    },
    {
      id: 'synthetic-tide',
      label: 'Study VI · Tide (16:10)',
      caption: 'Born out of starlight.',
      width: 800,
      height: 500,
      draw: drawGoldenTideStudy,
    },
    {
      id: 'synthetic-iris-hero',
      label: 'Study VII · Hero Light (4:5)',
      caption: 'Every memory gathered into one.',
      width: 640,
      height: 800,
      draw: drawVelvetIrisHeroStudy,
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
      caption: spec.caption,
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
