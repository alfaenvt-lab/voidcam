import {
  AspectRatio,
  LutPreset,
  PortraitLightMode,
  ToneSettings,
} from '../types/camera';
import { applyCubeLutToImageData, computeCombinedCssFilter } from './lutEngine';

export interface RenderOptions {
  zoom: number;
  aspectRatio: AspectRatio;
  mirror: boolean;
  lut?: LutPreset;
  lutIntensity: number;
  tone: ToneSettings;
  logProfile: boolean;
  hdrPlus: boolean;
  aiHdrBoost?: boolean;
  highlightDim?: number; // 0..100
  sharpness?: number; // 0..100
  isPortrait?: boolean;
  portraitLight?: PortraitLightMode;
  portraitAperture?: number;
  portraitFocusX?: number;
  portraitFocusY?: number;
  targetWidth?: number;
  quality?: number;
}

export function getAspectNumeric(ratio: AspectRatio, sourceW: number, sourceH: number): number {
  switch (ratio) {
    case '1:1':
      return 1;
    case 'xpan':
      // Classic Hasselblad XPan 65:24 panoramic ratio
      return 65 / 24;
    case '16:9':
      return sourceW >= sourceH ? 16 / 9 : 9 / 16;
    case '4:3':
      return sourceW >= sourceH ? 4 / 3 : 3 / 4;
    case 'open-gate':
    case 'full':
    default:
      return sourceW / Math.max(1, sourceH);
  }
}

export function computeCropRect(
  sourceW: number,
  sourceH: number,
  zoom: number,
  aspectRatio: AspectRatio
) {
  let targetAspect = sourceW / Math.max(1, sourceH);
  // 'open-gate' always preserves the full uncropped native sensor aspect
  if (aspectRatio === '1:1') targetAspect = 1;
  else if (aspectRatio === 'xpan') targetAspect = 65 / 24;
  else if (aspectRatio === '4:3') targetAspect = sourceW >= sourceH ? 4 / 3 : 3 / 4;
  else if (aspectRatio === '16:9') targetAspect = sourceW >= sourceH ? 16 / 9 : 9 / 16;

  const srcAspect = sourceW / Math.max(1, sourceH);
  let baseW = sourceW;
  let baseH = sourceH;

  if (aspectRatio !== 'open-gate' && aspectRatio !== 'full') {
    if (srcAspect > targetAspect) {
      baseW = sourceH * targetAspect;
    } else {
      baseH = sourceW / targetAspect;
    }
  }

  // Only crop digitally when zoom > 1. When zoom < 1 (ultrawide preset on single lens), keep widest field.
  const effectiveZoom = Math.max(1, zoom);
  const sw = baseW / effectiveZoom;
  const sh = baseH / effectiveZoom;
  const sx = (sourceW - sw) / 2;
  const sy = (sourceH - sh) / 2;

  return { sx, sy, sw, sh, targetAspect };
}

/**
 * Quick 9-point pixel brightness probe to detect blank/black canvas frames on quirky mobile GPUs.
 */
let _blackProbeCanvas: HTMLCanvasElement | null = null;
export function isCanvasNearlyBlack(canvas: HTMLCanvasElement): boolean {
  try {
    if (canvas.width < 10 || canvas.height < 10) return true;
    if (!_blackProbeCanvas) {
      _blackProbeCanvas = document.createElement('canvas');
      _blackProbeCanvas.width = 8;
      _blackProbeCanvas.height = 6;
    }
    const pctx = _blackProbeCanvas.getContext('2d', { willReadFrequently: true });
    if (!pctx) return false;
    pctx.drawImage(canvas, 0, 0, 8, 6);
    const d = pctx.getImageData(0, 0, 8, 6).data;
    let total = 0;
    for (let i = 0; i < d.length; i += 4) {
      total += d[i] + d[i + 1] + d[i + 2];
    }
    return total / ((d.length >> 2) * 3) < 2.2;
  } catch {
    return false;
  }
}

// Precomputed fast 256-entry HDR+ tone curves (eliminates millions of Math.sin calls per photo!)
const _HDR_MID_LUT = new Float32Array(256);
const _HDR_ANCHOR_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const lum = i / 255;
  if (lum > 0.025 && lum < 0.52) {
    _HDR_MID_LUT[i] = 1 + Math.sin(((lum - 0.025) / 0.495) * Math.PI) * 0.19;
  } else {
    _HDR_MID_LUT[i] = 1;
  }
  const x = Math.min(1, Math.max(0, (lum - 0.015) / 0.98));
  const s = x * x * (3 - 2 * x);
  _HDR_ANCHOR_LUT[i] = Math.min(1, Math.max(0, x * 0.62 + s * 0.38));
}

/**
 * On-device Computational HDR HD+ engine:
 * - Anti-glare highlight dimming (rolls off harsh bright lights & sky)
 * - Balanced shadow lift & micro-contrast dynamic range recovery via fast LUTs
 * - Optional crisp 3x3 unsharp-mask edge sharpening with noise coring
 */
export function applyComputationalHdrHd(
  canvas: HTMLCanvasElement,
  opts: {
    hdrBoost?: boolean;
    iphone18Hdr?: boolean;
    highlightDim?: number; // 0..100
    sharpness?: number; // 0..100
    skipSharpen?: boolean;
  }
): void {
  const ip18 = Boolean(opts.iphone18Hdr);
  const hdr = Boolean(opts.hdrBoost || ip18);
  const dim = Math.min(1, Math.max(0, (opts.highlightDim ?? 0) / 100));
  const sharp = opts.skipSharpen
    ? 0
    : Math.min(1.15, Math.max(0, (opts.sharpness ?? 0) / 100) + (ip18 ? 0.44 : hdr ? 0.34 : 0));

  if (!hdr && dim < 0.01 && sharp < 0.01) return;

  try {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || w < 8 || h < 8) return;

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Pass 1: Vivid, crisp HDR+ / GCam iPhone 18 tone mapping using precomputed LUTs
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      const lumIdx = (r * 77 + g * 150 + b * 29) >> 8;
      const lum = lumIdx / 255;

      let scale = 1;
      if (dim > 0.01 && lum > 0.58) {
        const excess = (lum - 0.58) / 0.42;
        const f = 1 - excess * excess * dim * 0.42;
        scale *= f > 0.62 ? f : 0.62;
      }
      if (hdr) {
        scale *= _HDR_MID_LUT[lumIdx];
        if (lum > (ip18 ? 0.64 : 0.72)) {
          const comp = (lum - (ip18 ? 0.64 : 0.72)) / (ip18 ? 0.36 : 0.28);
          scale *= 1 - comp * comp * (ip18 ? 0.16 : 0.11);
        }
      }

      let rf = r * scale;
      let gf = g * scale;
      let bf = b * scale;
      if (rf > 255) rf = 255;
      if (gf > 255) gf = 255;
      if (bf > 255) bf = 255;

      if (hdr) {
        let r0 = _HDR_ANCHOR_LUT[rf | 0];
        let g0 = _HDR_ANCHOR_LUT[gf | 0];
        let b0 = _HDR_ANCHOR_LUT[bf | 0];
        if (ip18) {
          // Subtle golden-neutral skin warmth & clean highlight poise ala Smart HDR
          const diff = r0 - b0;
          if (diff > 0.04 && r0 > 0.18 && r0 < 0.92) {
            const wMask = diff > 0.45 ? 1 : diff * 2.2;
            r0 += 0.02 * wMask;
            g0 += 0.008 * wMask;
            b0 -= 0.01 * wMask;
          }
        }
        const newLum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
        const maxC = r0 > g0 ? (r0 > b0 ? r0 : b0) : g0 > b0 ? g0 : b0;
        const minC = r0 < g0 ? (r0 < b0 ? r0 : b0) : g0 < b0 ? g0 : b0;
        const sky = ip18 && b0 > r0 ? (b0 - r0) * 0.28 : 0;
        const vibBoost = 1 + (1 - (maxC - minC) * 0.6) * (ip18 ? 0.26 : 0.22) + sky;
        r0 = newLum + (r0 - newLum) * vibBoost;
        g0 = newLum + (g0 - newLum) * vibBoost;
        b0 = newLum + (b0 - newLum) * vibBoost;
        data[i] = r0 <= 0 ? 0 : r0 >= 1 ? 255 : (r0 * 255) | 0;
        data[i + 1] = g0 <= 0 ? 0 : g0 >= 1 ? 255 : (g0 * 255) | 0;
        data[i + 2] = b0 <= 0 ? 0 : b0 >= 1 ? 255 : (b0 * 255) | 0;
      } else {
        data[i] = rf | 0;
        data[i + 1] = gf | 0;
        data[i + 2] = bf | 0;
      }
    }

    // Pass 2: Noise-cored 3x3 unsharp-mask clarity sharpening (skipped when GPU WebGL already sharpened!)
    if (sharp > 0.01 && w * h <= 2_400_000) {
      const copy = new Uint8ClampedArray(data);
      const amount = Math.min(1.1, sharp * 0.85);
      const rowStride = w * 4;
      for (let y = 1; y < h - 1; y++) {
        const yOff = y * rowStride;
        for (let x = 1; x < w - 1; x++) {
          const idx = yOff + x * 4;
          for (let c = 0; c < 3; c++) {
            const center = copy[idx + c];
            const blur =
              (copy[idx - rowStride + c] +
                copy[idx + rowStride + c] +
                copy[idx - 4 + c] +
                copy[idx + 4 + c]) *
              0.25;
            const diff = center - blur;
            if (diff > 2.5 || diff < -2.5) {
              const v = center + diff * amount;
              data[idx + c] = v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
            }
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Keep clean un-processed frame if canvas is tainted or memory constrained
  }
}

/**
 * Fast Laplacian-variance sharpness scorer on a tiny downsampled frame.
 * Higher score = sharper edges / less motion blur.
 */
function scoreCanvasSharpness(canvas: HTMLCanvasElement, probeCanvas: HTMLCanvasElement): number {
  const pw = 160;
  const ph = 120;
  probeCanvas.width = pw;
  probeCanvas.height = ph;
  const pctx = probeCanvas.getContext('2d', { willReadFrequently: true });
  if (!pctx) return 0;
  pctx.drawImage(canvas, 0, 0, pw, ph);
  const d = pctx.getImageData(0, 0, pw, ph).data;
  const lum = new Float32Array(pw * ph);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    lum[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < ph - 1; y++) {
    const row = y * pw;
    for (let x = 1; x < pw - 1; x++) {
      const i = row + x;
      const lap = lum[i - pw] + lum[i + pw] + lum[i - 1] + lum[i + 1] - 4 * lum[i];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  if (!count) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

/**
 * Real anti-blur multi-frame burst selector:
 * Captures a tiny fast sequence of real frames from the active canvas/video and keeps
 * the SINGLE sharpest frame (lowest motion blur) with zero fake sharpening artifacts.
 */
export async function captureSharpestFrame(
  sourceCanvas: HTMLCanvasElement,
  outCanvas: HTMLCanvasElement,
  sampleCount = 4,
  intervalMs = 34
): Promise<{ width: number; height: number }> {
  const w = outCanvas.width;
  const h = outCanvas.height;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || w < 8 || h < 8) return { width: 0, height: 0 };

  if (sampleCount <= 1) {
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
    return { width: w, height: h };
  }

  const probe = document.createElement('canvas');
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!tctx) {
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
    return { width: w, height: h };
  }

  let bestScore = -1;
  for (let i = 0; i < sampleCount; i++) {
    tctx.drawImage(sourceCanvas, 0, 0, w, h);
    const score = scoreCanvasSharpness(tmp, probe);
    if (score > bestScore) {
      bestScore = score;
      ctx.drawImage(tmp, 0, 0, w, h);
    }
    if (i < sampleCount - 1) {
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
  return { width: w, height: h };
}

/**
 * Draw real video or image onto target canvas with exact zoom crop, LUT (including 3D .cube), tone,
 * highlight dimming, HDR HD+, sharpening, portrait bokeh, vignette, and film grain.
 */
export function renderSourceToCanvas(
  canvas: HTMLCanvasElement,
  source: HTMLVideoElement | HTMLImageElement,
  opts: RenderOptions
): { width: number; height: number } {
  const isVideo = source instanceof HTMLVideoElement;
  if (isVideo && source.readyState < 2) {
    return { width: 0, height: 0 };
  }
  const srcW = isVideo ? source.videoWidth : source.naturalWidth;
  const srcH = isVideo ? source.videoHeight : source.naturalHeight;
  if (!srcW || !srcH) return { width: 0, height: 0 };

  const crop = computeCropRect(srcW, srcH, opts.zoom, opts.aspectRatio);
  const maxW = opts.targetWidth ?? 1600;
  const outW = Math.round(Math.min(maxW, Math.max(360, crop.sw * (opts.zoom > 1 ? 1.5 : 1))));
  const outH = Math.round(outW / Math.max(0.25, crop.targetAspect));

  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { width: 0, height: 0 };

  const drawRaw = (useFilter: boolean) => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, outW, outH);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, outW, outH);
    if (useFilter && 'filter' in ctx) {
      try {
        ctx.filter = computeCombinedCssFilter(
          opts.lut,
          opts.lutIntensity,
          opts.tone,
          opts.logProfile,
          opts.hdrPlus
        );
      } catch {
        ctx.filter = 'none';
      }
    } else if ('filter' in ctx) {
      ctx.filter = 'none';
    }

    if (opts.mirror) {
      ctx.translate(outW, 0);
      ctx.scale(-1, 1);
    }

    try {
      ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, outW, outH);
    } catch {
      try {
        ctx.drawImage(source, 0, 0, outW, outH);
      } catch {
        // leave empty for caller retry
      }
    }
    ctx.restore();
  };

  drawRaw(true);

  if (isCanvasNearlyBlack(canvas)) {
    drawRaw(false);
  }

  // Real 3D .cube LUT pixel lookup
  if (opts.lut?.cubeData && opts.lutIntensity > 0) {
    try {
      const imgData = ctx.getImageData(0, 0, outW, outH);
      applyCubeLutToImageData(imgData, opts.lut.cubeData, opts.lutIntensity);
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // keep raw frame
    }
  }

  // On-device Computational HDR HD+, Highlight Dimming & Sharpening
  if (opts.aiHdrBoost || (opts.highlightDim ?? 0) > 1 || (opts.sharpness ?? 0) > 1) {
    applyComputationalHdrHd(canvas, {
      hdrBoost: opts.aiHdrBoost,
      highlightDim: opts.highlightDim,
      sharpness: opts.sharpness,
    });
  }

  // Portrait / Cinematic velvety progressive bokeh fallback (smooth thick surround around sharp object!)
  if (opts.isPortrait) {
    try {
      const blurStrength = Math.max(0, (12 - (opts.portraitAperture ?? 2.8)) * 2.2);
      if (blurStrength > 0.6) {
        const hasFilter = 'filter' in ctx;
        // Progressive 2-stage downsample prevents aliasing/blockiness even without ctx.filter
        const midCanvas = document.createElement('canvas');
        midCanvas.width = Math.max(64, Math.round(outW * 0.45));
        midCanvas.height = Math.max(64, Math.round(outH * 0.45));
        const midCtx = midCanvas.getContext('2d');
        if (midCtx) {
          midCtx.imageSmoothingEnabled = true;
          midCtx.imageSmoothingQuality = 'high';
          midCtx.drawImage(canvas, 0, 0, midCanvas.width, midCanvas.height);
        }

        const blurCanvas = document.createElement('canvas');
        const scale = hasFilter ? 0.28 : Math.max(0.08, 0.22 - blurStrength * 0.005);
        blurCanvas.width = Math.max(36, Math.round(outW * scale));
        blurCanvas.height = Math.max(36, Math.round(outH * scale));
        const bctx = blurCanvas.getContext('2d');
        if (bctx) {
          bctx.imageSmoothingEnabled = true;
          bctx.imageSmoothingQuality = 'high';
          if (hasFilter) {
            try {
              bctx.filter = `blur(${(blurStrength * 0.65).toFixed(1)}px)`;
            } catch {
              bctx.filter = 'none';
            }
          }
          bctx.drawImage(midCtx ? midCanvas : canvas, 0, 0, blurCanvas.width, blurCanvas.height);

          if (!isCanvasNearlyBlack(blurCanvas)) {
            const maskCanvas = document.createElement('canvas');
            maskCanvas.width = outW;
            maskCanvas.height = outH;
            const mctx = maskCanvas.getContext('2d');
            if (mctx) {
              mctx.imageSmoothingEnabled = true;
              mctx.imageSmoothingQuality = 'high';
              mctx.drawImage(blurCanvas, 0, 0, outW, outH);
              mctx.globalCompositeOperation = 'destination-in';
              const fx = outW * Math.min(0.85, Math.max(0.15, opts.portraitFocusX ?? 0.5));
              const fy = outH * Math.min(0.85, Math.max(0.15, opts.portraitFocusY ?? 0.48));
              const grad = mctx.createRadialGradient(
                fx,
                fy,
                Math.min(outW, outH) * 0.14,
                fx,
                fy,
                Math.min(outW, outH) * 0.36
              );
              grad.addColorStop(0, 'rgba(0,0,0,0)');
              grad.addColorStop(0.5, 'rgba(0,0,0,0.52)');
              grad.addColorStop(1, 'rgba(0,0,0,1)');
              mctx.fillStyle = grad;
              mctx.fillRect(0, 0, outW, outH);
              ctx.drawImage(maskCanvas, 0, 0);
            }
          }
        }
      }

      if (opts.portraitLight === 'stage' || opts.portraitLight === 'mono') {
        const vig = ctx.createRadialGradient(
          outW / 2,
          outH * 0.45,
          Math.min(outW, outH) * 0.28,
          outW / 2,
          outH * 0.45,
          Math.max(outW, outH) * 0.72
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(
          1,
          opts.portraitLight === 'mono' ? 'rgba(0,0,0,0.88)' : 'rgba(0,0,0,0.94)'
        );
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, outW, outH);
      } else if (opts.portraitLight === 'contour') {
        const vig = ctx.createRadialGradient(
          outW / 2,
          outH * 0.45,
          Math.min(outW, outH) * 0.3,
          outW / 2,
          outH * 0.45,
          Math.max(outW, outH) * 0.78
        );
        vig.addColorStop(0, 'rgba(255,245,230,0.08)');
        vig.addColorStop(1, 'rgba(0,0,0,0.52)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, outW, outH);
      }
    } catch {
      // keep clean unblurred photo
    }
  }

  // Vignette
  const vignetteStrength = Math.min(
    1,
    ((opts.tone.vignette || 0) + (opts.lut?.tone?.vignette || 0) * (opts.lutIntensity / 100)) / 100
  );
  if (vignetteStrength > 0.02) {
    const vig = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      Math.min(outW, outH) * 0.35,
      outW / 2,
      outH / 2,
      Math.max(outW, outH) * 0.75
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${(vignetteStrength * 0.72).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Subtle film grain
  const grainStrength = Math.min(
    1,
    ((opts.tone.grain || 0) + (opts.lut?.tone?.grain || 0) * (opts.lutIntensity / 100)) / 100
  );
  if (grainStrength > 0.04) {
    try {
      const imgData = ctx.getImageData(0, 0, outW, outH);
      const d = imgData.data;
      const amp = grainStrength * 26;
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() - 0.5) * amp;
        d[i] = Math.min(255, Math.max(0, d[i] + n));
        d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
        d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
      }
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // skip grain if tainted
    }
  }

  return { width: outW, height: outH };
}

export function zoomToFocalMm(zoom: number): number {
  return Math.max(11, Math.round(zoom * 24));
}

export interface WatermarkInfo {
  appName?: string;
  deviceName: string;
  focalMm: number;
  zoom: number;
  badgeText?: string;
  timestamp?: number;
  template?:
    | 'editorial'
    | 'liquid_glass'
    | 'polaroid'
    | 'leica_bar'
    | 'minimal_corner'
    | 'film_stamp'
    | 'dual_glass';
  showTime?: boolean;
  showLocation?: boolean;
  showDay?: boolean;
  locationText?: string;
  language?: string;
  glassAlpha?: number;
  scale?: number; // 0.5 to 2.0 user watermark size multiplier
  accentHex?: string;
}

export const WATERMARK_TEMPLATES: {
  id: NonNullable<WatermarkInfo['template']>;
  label: string;
  short: string;
}[] = [
  { id: 'liquid_glass', label: 'Liquid Glass Pill', short: 'Glass' },
  { id: 'dual_glass', label: 'Dual Glass Cards', short: 'Dual' },
  { id: 'editorial', label: 'Editorial Bar', short: 'Editorial' },
  { id: 'leica_bar', label: 'Pro Cinema Strip', short: 'Cinema' },
  { id: 'polaroid', label: 'Polaroid Frame', short: 'Polaroid' },
  { id: 'minimal_corner', label: 'Minimal Corner', short: 'Minimal' },
  { id: 'film_stamp', label: '35mm Date Stamp', short: '35mm' },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function buildWatermarkMetaParts(info: WatermarkInfo): string[] {
  const d = new Date(info.timestamp || Date.now());
  const locale = info.language || 'id-ID';
  const parts: string[] = [];
  if (info.showDay) {
    try {
      parts.push(
        d.toLocaleDateString(locale, {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      );
    } catch {
      parts.push(
        d.toLocaleDateString('en-US', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      );
    }
  }
  if (info.showTime) {
    parts.push(
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    );
  }
  if (info.showLocation && info.locationText && info.locationText.trim()) {
    parts.push(info.locationText.trim());
  }
  return parts;
}

/**
 * Draws any of the 7 Voidcam Liquid Glass / Editorial watermark templates onto a photo canvas.
 */
export function drawWatermarkStamp(
  canvas: HTMLCanvasElement,
  info: WatermarkInfo
): void {
  try {
    const w = canvas.width;
    const h = canvas.height;
    if (w < 200 || h < 120) return;

    const template = info.template || 'liquid_glass';
    const appLabel = info.appName || 'VOIDCAM';
    const deviceLabel = (info.deviceName || 'Mobile Device').trim();
    const accent = info.accentHex || '#f59e0b';
    const glassAlpha = Math.min(0.75, Math.max(0.12, info.glassAlpha ?? 0.28));
    const specsLine = `${info.focalMm}mm · ${info.zoom.toFixed(1)}×${
      info.badgeText ? ` · ${info.badgeText}` : ''
    }`;
    const metaParts = buildWatermarkMetaParts(info);
    const metaLine = metaParts.join(' · ');
    const userScale = Math.max(0.5, Math.min(2.2, info.scale ?? 1));
    const baseScale = Math.max(0.55, Math.min(5.0, w / 1280));
    const scale = baseScale * userScale;

    // Templates that extend the canvas frame (Polaroid / Cinema Strip)
    if (template === 'polaroid' || template === 'leica_bar') {
      const snap = document.createElement('canvas');
      snap.width = w;
      snap.height = h;
      const sctx = snap.getContext('2d');
      if (!sctx) return;
      sctx.drawImage(canvas, 0, 0);

      const isPolaroid = template === 'polaroid';
      const borderScale = Math.min(scale, baseScale * 1.45);
      const border = isPolaroid ? Math.round(28 * borderScale) : 0;
      const chin = Math.round((isPolaroid ? 118 : 104) * scale);
      canvas.width = w + border * 2;
      canvas.height = h + border + chin;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = isPolaroid ? '#fafaf9' : '#0b0b0f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(snap, border, border);

      const fgPrimary = isPolaroid ? '#18181b' : '#ffffff';
      const fgMuted = isPolaroid ? '#52525b' : 'rgba(255,255,255,0.72)';
      const padX = Math.round((isPolaroid ? 36 : 34) * borderScale);
      const centerY = border + h + chin / 2;
      const halfMaxW = Math.max(120, canvas.width * 0.46 - padX);

      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(24 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = fgPrimary;
      ctx.fillText(appLabel, padX, centerY - Math.round(13 * scale), halfMaxW);
      const appW = Math.min(halfMaxW, ctx.measureText(appLabel).width);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(padX + appW + Math.round(10 * scale), centerY - Math.round(13 * scale), Math.round(4 * scale), 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `500 ${Math.round(15 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(`Shot on ${deviceLabel}`, padX, centerY + Math.round(15 * scale), halfMaxW);

      ctx.textAlign = 'right';
      const rightX = canvas.width - padX;
      ctx.font = `600 ${Math.round(17 * scale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = fgPrimary;
      ctx.fillText(specsLine, rightX, metaLine ? centerY - Math.round(12 * scale) : centerY, halfMaxW);

      if (metaLine) {
        ctx.font = `400 ${Math.round(13.5 * scale)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = fgMuted;
        ctx.fillText(metaLine, rightX, centerY + Math.round(14 * scale), halfMaxW);
      }
      ctx.restore();
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();

    if (template === 'liquid_glass') {
      const margin = Math.round(24 * Math.min(scale, baseScale * 1.25));
      const pillH = Math.min(Math.round(h * 0.34), Math.round(78 * scale));
      const pillW = w - margin * 2;
      const pillY = h - margin - pillH;
      const radius = Math.min(Math.round(pillH * 0.42), Math.round(24 * scale));

      drawRoundedRect(ctx, margin, pillY, pillW, pillH, radius);
      const bgGrad = ctx.createLinearGradient(0, pillY, 0, pillY + pillH);
      bgGrad.addColorStop(0, `rgba(255,255,255,${Math.min(0.45, glassAlpha * 0.85).toFixed(3)})`);
      bgGrad.addColorStop(0.5, `rgba(20,24,34,${Math.min(0.72, glassAlpha + 0.14).toFixed(3)})`);
      bgGrad.addColorStop(1, `rgba(10,12,20,${Math.min(0.78, glassAlpha + 0.22).toFixed(3)})`);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      ctx.lineWidth = Math.max(1, 1.4 * scale);
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.stroke();

      // Inner specular highlight sheen
      ctx.save();
      drawRoundedRect(ctx, margin + 2, pillY + 2, pillW - 4, pillH * 0.42, Math.max(2, radius - 2));
      const sheen = ctx.createLinearGradient(0, pillY, 0, pillY + pillH * 0.45);
      sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.restore();

      const innerPad = Math.round(24 * Math.min(scale, baseScale * 1.4));
      const midY = pillY + pillH / 2;
      const halfMaxW = Math.max(120, pillW * 0.46 - innerPad);
      const textScale = Math.min(scale, (pillH / 78) * 1.05);
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(21 * textScale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(appLabel, margin + innerPad, midY - Math.round(12 * textScale), halfMaxW);
      const appW = Math.min(halfMaxW, ctx.measureText(appLabel).width);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(margin + innerPad + appW + Math.round(9 * textScale), midY - Math.round(12 * textScale), Math.round(3.5 * textScale), 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `500 ${Math.round(14 * textScale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(`Shot on ${deviceLabel}`, margin + innerPad, midY + Math.round(13 * textScale), halfMaxW);

      ctx.textAlign = 'right';
      const rightX = margin + pillW - innerPad;
      ctx.font = `600 ${Math.round(15.5 * textScale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(specsLine, rightX, metaLine ? midY - Math.round(11 * textScale) : midY, halfMaxW);
      if (metaLine) {
        ctx.font = `400 ${Math.round(12.5 * textScale)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillText(metaLine, rightX, midY + Math.round(13 * textScale), halfMaxW);
      }
      ctx.restore();
      return;
    }

    if (template === 'dual_glass') {
      const margin = Math.round(22 * Math.min(scale, baseScale * 1.25));
      const pillH = Math.min(Math.round(h * 0.3), Math.round(64 * scale));
      const pillY = h - margin - pillH;
      const textScale = Math.min(scale, (pillH / 64) * 1.05);
      const padH = Math.round(18 * Math.min(scale, baseScale * 1.4));
      const maxCardW = Math.max(120, (w - margin * 3) / 2);

      ctx.font = `700 ${Math.round(18 * textScale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const leftTopW = ctx.measureText(appLabel).width + Math.round(18 * textScale);
      ctx.font = `500 ${Math.round(12.5 * textScale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const leftSubW = ctx.measureText(`Shot on ${deviceLabel}`).width;
      const leftW = Math.min(maxCardW, Math.max(leftTopW, leftSubW) + padH * 2);

      ctx.font = `600 ${Math.round(14.5 * textScale)}px ui-monospace, SFMono-Regular, monospace`;
      const rightTopW = ctx.measureText(specsLine).width;
      ctx.font = `400 ${Math.round(12 * textScale)}px ui-monospace, SFMono-Regular, monospace`;
      const rightSubW = metaLine ? ctx.measureText(metaLine).width : 0;
      const rightW = Math.min(maxCardW, Math.max(rightTopW, rightSubW) + padH * 2);

      const drawGlassCard = (x: number, cw: number) => {
        drawRoundedRect(ctx, x, pillY, cw, pillH, Math.min(Math.round(pillH * 0.42), Math.round(20 * textScale)));
        ctx.fillStyle = `rgba(18,20,30,${Math.min(0.75, glassAlpha + 0.15).toFixed(3)})`;
        ctx.fill();
        ctx.lineWidth = Math.max(1, 1.2 * textScale);
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        ctx.stroke();
      };

      drawGlassCard(margin, leftW);
      drawGlassCard(w - margin - rightW, rightW);

      const midY = pillY + pillH / 2;
      const leftTextMax = Math.max(60, leftW - padH * 2 - Math.round(16 * textScale));
      const rightTextMax = Math.max(60, rightW - padH * 2);
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(18 * textScale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(appLabel, margin + padH, midY - Math.round(10 * textScale), leftTextMax);
      const aw = Math.min(leftTextMax, ctx.measureText(appLabel).width);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(margin + padH + aw + Math.round(8 * textScale), midY - Math.round(10 * textScale), Math.round(3 * textScale), 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `500 ${Math.round(12.5 * textScale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(`Shot on ${deviceLabel}`, margin + padH, midY + Math.round(11 * textScale), leftW - padH * 2);

      ctx.textAlign = 'right';
      const rightX = w - margin - padH;
      ctx.font = `600 ${Math.round(14.5 * textScale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(specsLine, rightX, metaLine ? midY - Math.round(10 * textScale) : midY, rightTextMax);
      if (metaLine) {
        ctx.font = `400 ${Math.round(12 * textScale)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillText(metaLine, rightX, midY + Math.round(11 * textScale), rightTextMax);
      }
      ctx.restore();
      return;
    }

    if (template === 'film_stamp') {
      const padX = Math.round(30 * Math.min(scale, baseScale * 1.35));
      const bottomY = h - Math.round(24 * Math.min(scale, baseScale * 1.35));
      const halfMaxW = Math.max(120, w * 0.48 - padX);
      ctx.shadowColor = 'rgba(255,105,0,0.65)';
      ctx.shadowBlur = Math.round(10 * scale);
      ctx.textBaseline = 'bottom';
      ctx.font = `700 ${Math.round(17 * scale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(`${appLabel} · ${deviceLabel}`, padX, bottomY, halfMaxW);

      ctx.textAlign = 'right';
      ctx.font = `700 ${Math.round(24 * scale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = '#ff922b';
      const stampText = metaLine || `${specsLine}`;
      ctx.fillText(stampText, w - padX, bottomY, halfMaxW);
      if (metaLine) {
        ctx.shadowBlur = Math.round(4 * scale);
        ctx.font = `600 ${Math.round(13 * scale)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = 'rgba(255,180,105,0.9)';
        ctx.fillText(specsLine, w - padX, bottomY - Math.round(26 * scale), halfMaxW);
      }
      ctx.restore();
      return;
    }

    if (template === 'minimal_corner') {
      const padX = Math.round(26 * Math.min(scale, baseScale * 1.35));
      const bottomY = h - Math.round(20 * Math.min(scale, baseScale * 1.35));
      const halfMaxW = Math.max(120, w * 0.48 - padX);
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = Math.round(8 * scale);
      ctx.textBaseline = 'bottom';
      ctx.font = `700 ${Math.round(19 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${appLabel}`, padX, bottomY - Math.round(16 * scale), halfMaxW);
      ctx.font = `500 ${Math.round(13 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(deviceLabel, padX, bottomY, halfMaxW);

      ctx.textAlign = 'right';
      ctx.font = `600 ${Math.round(14.5 * scale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(specsLine, w - padX, metaLine ? bottomY - Math.round(16 * scale) : bottomY, halfMaxW);
      if (metaLine) {
        ctx.font = `400 ${Math.round(12.5 * scale)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(metaLine, w - padX, bottomY, halfMaxW);
      }
      ctx.restore();
      return;
    }

    // Default: 'editorial' bottom gradient bar
    const padX = Math.round(28 * Math.min(scale, baseScale * 1.35));
    const padY = Math.round(20 * Math.min(scale, baseScale * 1.35));
    const halfMaxW = Math.max(120, w * 0.48 - padX);
    const gradH = Math.min(Math.round(h * 0.42), Math.round(98 * scale));
    const grad = ctx.createLinearGradient(0, h - gradH, 0, h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.68)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - gradH, w, gradH);

    const mainFont = Math.round(22 * scale);
    const subFont = Math.round(14 * scale);
    const bottomY = h - padY;
    ctx.textBaseline = 'bottom';

    ctx.font = `700 ${mainFont}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(appLabel, padX, bottomY - Math.round(18 * scale), halfMaxW);

    const appW = Math.min(halfMaxW, ctx.measureText(appLabel).width);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(padX + appW + Math.round(9 * scale), bottomY - Math.round(26 * scale), Math.round(3.5 * scale), 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `500 ${subFont}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(`Shot on ${deviceLabel}`, padX, bottomY, halfMaxW);

    ctx.textAlign = 'right';
    ctx.font = `600 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(specsLine, w - padX, metaLine ? bottomY - Math.round(18 * scale) : bottomY, halfMaxW);

    if (metaLine) {
      ctx.font = `400 ${subFont}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText(metaLine, w - padX, bottomY, halfMaxW);
    }

    ctx.restore();
  } catch {
    // skip watermark gracefully if context unavailable
  }
}

export function pickSupportedVideoMimeType(withAudio = false): string {
  if (typeof MediaRecorder === 'undefined') return 'video/mp4';
  const candidates = withAudio
    ? [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=opus',
        'video/webm',
      ]
    : [
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
  if (typeof MediaRecorder.isTypeSupported === 'function') {
    for (const m of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(m)) return m;
      } catch {
        // skip unsupported candidate
      }
    }
  }
  return 'video/webm';
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  if (typeof MediaRecorder.isTypeSupported === 'function') {
    for (const m of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(m)) return m;
      } catch {
        // skip
      }
    }
  }
  return 'audio/webm';
}

/**
 * Requests real microphone access gracefully for video & Live Photo recording.
 * Returns null if denied or unavailable so video recording still works cleanly.
 */
export type MicPermissionState = 'granted' | 'denied' | 'prompt' | 'unknown';

/**
 * Checks current microphone permission state without triggering a prompt.
 */
export async function checkMicrophonePermissionState(): Promise<MicPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

const STUDIO_MIC_CONSTRAINTS: MediaTrackConstraints = {
  // Disable voice-call DSP that gates syllables, pumps volume, and makes recordings sound choppy/muffled.
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: { ideal: 2 },
  sampleRate: { ideal: 48000 },
  sampleSize: { ideal: 16 },
};

/**
 * Triggers the native/browser microphone permission dialog (important for Android APK/WebView)
 * and immediately stops the audio tracks so the mic stays OFF until recording starts.
 */
export async function requestMicrophonePermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: STUDIO_MIC_CONSTRAINTS,
        video: false,
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch {
    return 'denied';
  }
}

export async function requestMicStream(): Promise<MediaStream | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return null;
  }
  try {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: STUDIO_MIC_CONSTRAINTS,
        video: false,
      });
    } catch {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
  } catch {
    return null;
  }
}

export interface SpeedEncodeOptions {
  frames: Blob[];
  mode: 'slomo' | 'waktu';
  fps?: number;
  slomoSpeed?: 0.5 | 0.25 | 0.125;
  speedFactor?: number;
  audioBlob?: Blob | null;
  width: number;
  height: number;
  onProgress?: (pct: number) => void;
}

async function decodeBlobFrame(
  blob: Blob
): Promise<{ source: CanvasImageSource; cleanup: () => void } | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      return { source: bmp, cleanup: () => bmp.close() };
    } catch {
      // fall through to HTMLImageElement
    }
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      resolve({ source: img, cleanup: () => URL.revokeObjectURL(url) });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Encodes captured real camera frames into a super lightweight, smooth speed-shifted video:
 * - 'slomo': stretches playback to 0.5× (2× slower) or 0.25× (4× slower) with light cross-blend.
 * - 'waktu': packs interval-captured frames back-to-back at 30fps for smooth fast-forward timelapse.
 */
export async function encodeSpeedVideoFromFrames(
  opts: SpeedEncodeOptions
): Promise<{ blob: Blob; mimeType: string; durationSec: number } | null> {
  if (typeof MediaRecorder === 'undefined' || opts.frames.length === 0) return null;
  // Even dimensions are required by hardware H.264/MP4 decoders for smooth zero-stutter playback.
  const outW = Math.max(160, opts.width & ~1);
  const outH = Math.max(120, opts.height & ~1);
  const outFps = opts.fps ?? 30;
  const frameMs = 1000 / outFps;
  const isSlomo = opts.mode === 'slomo';
  const repeats = isSlomo
    ? opts.slomoSpeed === 0.125
      ? 8
      : opts.slomoSpeed === 0.25
        ? 4
        : 2
    : 1;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx || typeof canvas.captureStream !== 'function') return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';

  const stream = canvas.captureStream(outFps);
  const videoTrack = stream.getVideoTracks()[0] as
    | (MediaStreamTrack & { requestFrame?: () => void })
    | undefined;

  // Mux clean microphone audio when available (skip raw 0.125× stretched audio because browsers turn it into garbled crackle)
  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let hasMuxedAudio = false;
  const shouldMuxAudio = Boolean(
    opts.audioBlob && opts.audioBlob.size > 400 && !(isSlomo && opts.slomoSpeed === 0.125)
  );
  if (shouldMuxAudio && opts.audioBlob) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          audioCtx = new AudioCtx({ sampleRate: 48000 });
        } catch {
          audioCtx = new AudioCtx();
        }
        const arrayBuf = await opts.audioBlob.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
        const dest = audioCtx.createMediaStreamDestination();
        audioSource = audioCtx.createBufferSource();
        audioSource.buffer = decoded;
        const rate = isSlomo
          ? opts.slomoSpeed === 0.25
            ? 0.25
            : 0.5
          : Math.min(2.5, Math.max(1.0, opts.speedFactor || 2));
        audioSource.playbackRate.value = rate;

        const gainNode = audioCtx.createGain();
        gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
        gainNode.gain.linearRampToValueAtTime(isSlomo ? 0.85 : 0.92, audioCtx.currentTime + 0.04);

        if (isSlomo) {
          // Gentle low-pass removes harsh stretched aliasing crackle on 0.5× / 0.25× Slow-Mo
          const lp = audioCtx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = opts.slomoSpeed === 0.25 ? 2400 : 4800;
          lp.Q.value = 0.7;
          audioSource.connect(lp);
          lp.connect(gainNode);
        } else {
          audioSource.connect(gainNode);
        }
        gainNode.connect(dest);

        const audioTrack = dest.stream.getAudioTracks()[0];
        if (audioTrack) {
          stream.addTrack(audioTrack);
          hasMuxedAudio = true;
        }
      }
    } catch {
      if (audioCtx) {
        try {
          await audioCtx.close();
        } catch {
          // ignore
        }
        audioCtx = null;
      }
      audioSource = null;
    }
  }

  const mimeType = pickSupportedVideoMimeType(hasMuxedAudio);

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 3_200_000,
      ...(hasMuxedAudio ? { audioBitsPerSecond: 160_000 } : {}),
    });
  } catch {
    try {
      recorder = new MediaRecorder(stream, { videoBitsPerSecond: 3_200_000 });
    } catch {
      recorder = new MediaRecorder(stream);
    }
  }

  let resolvedMime = recorder.mimeType || mimeType;
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolvedMime = recorder.mimeType || mimeType;
      resolve(new Blob(chunks, { type: resolvedMime }));
    };
  });

  // Pre-decode frame 0 so the first frame is crisp immediately when recorder starts
  let cur = await decodeBlobFrame(opts.frames[0]);
  if (!cur) {
    if (audioCtx) {
      audioCtx.close().catch(() => {});
    }
    stream.getTracks().forEach((tr) => tr.stop());
    return null;
  }

  // Kick off frame 1 decode immediately so it overlaps with startup & slot waits
  let nextPromise =
    opts.frames.length > 1 ? decodeBlobFrame(opts.frames[1]) : Promise.resolve(null);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(cur.source, 0, 0, outW, outH);
  videoTrack?.requestFrame?.();

  const startTs = performance.now();
  recorder.start(250);
  if (audioSource && audioCtx) {
    try {
      await audioCtx.resume().catch(() => {});
      audioSource.start(0);
    } catch {
      // ignore if browser blocks start
    }
  }

  const totalOutFrames = Math.max(1, opts.frames.length * repeats);
  let outIndex = 0;

  try {
    const waitUntilNextSlot = async () => {
      outIndex += 1;
      const targetTs = startTs + outIndex * frameMs;
      const delay = targetTs - performance.now();
      if (delay > 2) {
        await new Promise((r) => setTimeout(r, delay));
      } else {
        await new Promise((r) => setTimeout(r, 0));
      }
    };

    for (let i = 0; i < opts.frames.length; i++) {
      if (isSlomo) {
        // Draw crisp base frame first while next frame finishes decoding in parallel
        const next = await nextPromise;
        nextPromise =
          i + 2 < opts.frames.length ? decodeBlobFrame(opts.frames[i + 2]) : Promise.resolve(null);

        for (let r = 0; r < repeats; r++) {
          ctx.globalAlpha = 1;
          ctx.drawImage(cur.source, 0, 0, outW, outH);
          if (next && r > 0) {
            ctx.globalAlpha = r / repeats;
            ctx.drawImage(next.source, 0, 0, outW, outH);
            ctx.globalAlpha = 1;
          }
          videoTrack?.requestFrame?.();
          await waitUntilNextSlot();
        }

        cur.cleanup();
        if (next) cur = next;
        else break;
      } else {
        // Single-pass draw + overlapped next-frame decode during the slot wait = steady timestamps
        ctx.globalAlpha = 1;
        ctx.drawImage(cur.source, 0, 0, outW, outH);
        videoTrack?.requestFrame?.();
        const [, next] = await Promise.all([waitUntilNextSlot(), nextPromise]);
        nextPromise =
          i + 2 < opts.frames.length ? decodeBlobFrame(opts.frames[i + 2]) : Promise.resolve(null);
        cur.cleanup();
        if (next) cur = next;
        else break;
      }

      if (i === opts.frames.length - 1 || (i + 1) % 4 === 0) {
        opts.onProgress?.(Math.min(99, Math.round((outIndex / totalOutFrames) * 100)));
      }
    }

    // Ensure tiny 1-frame captures still produce a valid short clip
    if (outIndex < 6) {
      for (let k = outIndex; k < 6; k++) {
        videoTrack?.requestFrame?.();
        await waitUntilNextSlot();
      }
    }
  } finally {
    cur?.cleanup();
    // Clean up any dangling pre-decoded frame on early exit/error
    nextPromise.then((f) => f?.cleanup()).catch(() => {});
  }

  if (audioSource) {
    try {
      audioSource.stop();
    } catch {
      // already ended
    }
  }
  const finalDurationSec = Math.max(0.4, Number((outIndex / outFps).toFixed(2)));
  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  const blob = await stopped;
  stream.getTracks().forEach((tr) => tr.stop());
  if (audioCtx) {
    try {
      await audioCtx.close();
    } catch {
      // ignore
    }
  }
  opts.onProgress?.(100);
  if (blob.size < 500) return null;
  return { blob, mimeType: resolvedMime, durationSec: finalDurationSec };
}

export function playShutterSound(kind: 'shutter' | 'videoStart' | 'videoStop' | 'tick' = 'shutter'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'tick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1100, now);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
      return;
    }

    if (kind === 'shutter') {
      const bufferSize = Math.floor(ctx.sampleRate * 0.06);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.Q.setValueAtTime(1.1, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);

      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.frequency.setValueAtTime(220, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.09);
      og.gain.setValueAtTime(0.07, now + 0.045);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now + 0.045);
      osc.stop(now + 0.095);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    if (kind === 'videoStart') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
    } else {
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    }
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch {
    // AudioContext unavailable
  }
}

export function triggerDownload(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function exportLiveFramesToWebM(
  frames: string[],
  durationMs = 1600
): Promise<Blob | null> {
  if (!frames.length || typeof MediaRecorder === 'undefined') return null;
  const firstImg = await loadImg(frames[0]);
  const canvas = document.createElement('canvas');
  canvas.width = firstImg.naturalWidth;
  canvas.height = firstImg.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const stream = canvas.captureStream(30);
  const mimeType = pickSupportedVideoMimeType();
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start();
  const frameInterval = Math.max(33, Math.round(durationMs / Math.max(1, frames.length)));
  for (const url of frames) {
    const img = await loadImg(url);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    await new Promise((r) => setTimeout(r, frameInterval));
  }
  recorder.stop();
  return done;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
