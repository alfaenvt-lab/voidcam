import { CubeLutData, LutPreset, ToneSettings } from '../types/camera';

export const BUILTIN_LUTS: LutPreset[] = [
  {
    id: 'original',
    name: 'Original',
    category: 'builtin',
    cssFilter: 'none',
    swatchGradient: 'linear-gradient(135deg, #d4d4d8 0%, #71717a 50%, #27272a 100%)',
  },
  {
    id: 'portra400',
    name: 'Portra 400',
    category: 'builtin',
    cssFilter: 'contrast(1.04) saturate(1.08) sepia(0.12) brightness(1.04)',
    tone: { warmth: 14, contrast: 6, saturation: 8, highlights: -8, shadows: 12 },
    swatchGradient: 'linear-gradient(135deg, #f3d5b5 0%, #d4a373 55%, #6b705c 100%)',
  },
  {
    id: 'classic_chrome',
    name: 'Classic Chrome',
    category: 'builtin',
    cssFilter: 'contrast(1.14) saturate(0.78) sepia(0.08) brightness(0.98)',
    tone: { contrast: 16, saturation: -24, warmth: 5, shadows: -8 },
    swatchGradient: 'linear-gradient(135deg, #98c1d9 0%, #5c6b73 50%, #293241 100%)',
  },
  {
    id: 'cinestill800',
    name: 'CineStill 800T',
    category: 'builtin',
    cssFilter: 'contrast(1.18) saturate(1.22) hue-rotate(-8deg) brightness(0.96)',
    tone: { contrast: 18, saturation: 20, warmth: -18, tint: -8, vignette: 20 },
    swatchGradient: 'linear-gradient(135deg, #ff7b54 0%, #264653 55%, #0f172a 100%)',
  },
  {
    id: 'warm_golden',
    name: 'Golden Hour',
    category: 'builtin',
    cssFilter: 'contrast(1.08) saturate(1.18) sepia(0.24) brightness(1.03)',
    tone: { warmth: 30, saturation: 16, contrast: 8, vignette: 14 },
    swatchGradient: 'linear-gradient(135deg, #fbbf24 0%, #d97706 55%, #451a03 100%)',
  },
  {
    id: 'teal_orange',
    name: 'Teal & Orange',
    category: 'builtin',
    cssFilter: 'contrast(1.2) saturate(1.16) hue-rotate(-6deg)',
    tone: { warmth: 14, tint: -12, contrast: 20, saturation: 18, vignette: 18 },
    swatchGradient: 'linear-gradient(135deg, #f97316 0%, #0d9488 60%, #134e4a 100%)',
  },
  {
    id: 'matte_log',
    name: 'Matte Film',
    category: 'builtin',
    cssFilter: 'contrast(0.88) saturate(0.82) brightness(1.06) sepia(0.06)',
    tone: { contrast: -16, saturation: -14, shadows: 24, grain: 16 },
    swatchGradient: 'linear-gradient(135deg, #a8a29e 0%, #57534e 55%, #292524 100%)',
  },
  {
    id: 'void_noir',
    name: 'Void Noir',
    category: 'builtin',
    cssFilter: 'grayscale(1) contrast(1.32) brightness(0.96)',
    tone: { saturation: -100, contrast: 28, vignette: 24, grain: 16 },
    swatchGradient: 'linear-gradient(135deg, #f4f4f5 0%, #52525b 50%, #09090b 100%)',
  },
];

/**
 * Downsample any large 3D LUT (e.g. DaVinci Resolve 65³ or 33³) safely to <= targetSize³
 * so it ALWAYS fits inside mobile WebGL MAX_TEXTURE_SIZE (2048px+) and saves reliably!
 */
export function downsampleCubeLut(cube: CubeLutData, targetSize = 17): CubeLutData {
  if (cube.size <= targetSize) return cube;
  const out: number[] = new Array(targetSize * targetSize * targetSize * 3);
  const maxIdx = targetSize - 1;
  let ptr = 0;
  for (let b = 0; b < targetSize; b++) {
    const bn = b / maxIdx;
    for (let g = 0; g < targetSize; g++) {
      const gn = g / maxIdx;
      for (let r = 0; r < targetSize; r++) {
        const rn = r / maxIdx;
        const mapped = sampleCubeTrilinear(cube, rn, gn, bn);
        out[ptr++] = Number(mapped[0].toFixed(4));
        out[ptr++] = Number(mapped[1].toFixed(4));
        out[ptr++] = Number(mapped[2].toFixed(4));
      }
    }
  }
  return {
    size: targetSize,
    title: cube.title,
    data: out,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
  };
}

/**
 * Parse an Adobe / DaVinci Resolve 3D .cube LUT file into usable trilinear data.
 * Strips UTF-8 BOM, supports scientific notation, CRLF, comments, and auto-downsamples large tables.
 */
export function parseCubeLut(rawText: string, fallbackName: string): CubeLutData {
  const cleanedText = rawText.replace(/^\uFEFF/, '').replace(/\u0000/g, '');
  const lines = cleanedText.split(/\r?\n/);
  let size = 0;
  let title = fallbackName.replace(/\.(cube|txt|lut)$/i, '');
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  for (const rawLine of lines) {
    // Strip inline # comments and trim whitespace
    const hashIdx = rawLine.indexOf('#');
    const line = (hashIdx >= 0 ? rawLine.slice(0, hashIdx) : rawLine).trim();
    if (!line) continue;
    const upper = line.toUpperCase();

    if (upper.startsWith('TITLE')) {
      const match = line.match(/TITLE\s+"?([^"]+)"?/i);
      if (match?.[1]) title = match[1].trim();
      continue;
    }

    if (upper.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/[\s=:]+/);
      const parsedSize = parseInt(parts[1], 10);
      if (!Number.isNaN(parsedSize) && parsedSize >= 2 && parsedSize <= 129) {
        size = parsedSize;
      }
      continue;
    }

    if (upper.startsWith('LUT_1D_SIZE')) {
      throw new Error('1D LUT is not supported; please import a 3D .cube LUT');
    }

    if (upper.startsWith('DOMAIN_MIN')) {
      const parts = line.split(/[\s,=:]+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        domainMin = [parts[0], parts[1], parts[2]];
      }
      continue;
    }

    if (upper.startsWith('DOMAIN_MAX')) {
      const parts = line.split(/[\s,=:]+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        domainMax = [parts[0], parts[1], parts[2]];
      }
      continue;
    }

    // Skip metadata keywords
    if (/^[A-Z_]+/.test(line)) continue;

    // Support space, tab, comma, or semicolon separated triplets (including scientific notation)
    const nums = line
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(Number);
    if (
      nums.length >= 3 &&
      Number.isFinite(nums[0]) &&
      Number.isFinite(nums[1]) &&
      Number.isFinite(nums[2])
    ) {
      values.push(nums[0], nums[1], nums[2]);
    }
  }

  if (!size) {
    const triplets = values.length / 3;
    const inferred = Math.round(Math.cbrt(triplets));
    if (inferred >= 2 && inferred * inferred * inferred === triplets) {
      size = inferred;
    }
  }

  const expected = size * size * size * 3;
  if (!size || values.length < expected) {
    throw new Error('Invalid LUT_3D_SIZE or incomplete data');
  }

  // Normalize values using domainMin/domainMax and clamp safely to [0..1]
  const normalized: number[] = new Array(expected);
  const rx = Math.max(1e-5, domainMax[0] - domainMin[0]);
  const gx = Math.max(1e-5, domainMax[1] - domainMin[1]);
  const bx = Math.max(1e-5, domainMax[2] - domainMin[2]);
  for (let i = 0; i < expected; i += 3) {
    normalized[i] = Math.min(1, Math.max(0, (values[i] - domainMin[0]) / rx));
    normalized[i + 1] = Math.min(1, Math.max(0, (values[i + 1] - domainMin[1]) / gx));
    normalized[i + 2] = Math.min(1, Math.max(0, (values[i + 2] - domainMin[2]) / bx));
  }

  const rawCube: CubeLutData = {
    size,
    title,
    data: normalized,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
  };

  // Downsample > 32 cubes to 17³ so texture width (17*17=289px) works on 100% of mobile GPUs
  // and keeps persistent storage lightweight & instant!
  return size > 32 ? downsampleCubeLut(rawCube, 17) : rawCube;
}

/**
 * Sample a swatch gradient directly from parsed 3D cube data so the LUT card looks authentic.
 */
export function buildCubeSwatchGradient(cube: CubeLutData): string {
  const sample = (r: number, g: number, b: number) => {
    const out = sampleCubeTrilinear(cube, r, g, b);
    const rr = Math.round(out[0] * 255);
    const gg = Math.round(out[1] * 255);
    const bb = Math.round(out[2] * 255);
    return `rgb(${rr}, ${gg}, ${bb})`;
  };
  return `linear-gradient(135deg, ${sample(0.92, 0.72, 0.45)} 0%, ${sample(0.35, 0.58, 0.65)} 55%, ${sample(0.12, 0.14, 0.22)} 100%)`;
}

/**
 * Derive an approximate ToneSettings profile from a 3D .cube LUT so even non-WebGL
 * CSS fallback previews & captures show a faithful color grade matching the cube.
 */
export function deriveCubeApproxTone(cube: CubeLutData): Partial<ToneSettings> {
  const mid = sampleCubeTrilinear(cube, 0.5, 0.5, 0.5);
  const sh = sampleCubeTrilinear(cube, 0.2, 0.2, 0.2);
  const hi = sampleCubeTrilinear(cube, 0.8, 0.8, 0.8);
  const red = sampleCubeTrilinear(cube, 0.85, 0.25, 0.25);
  const green = sampleCubeTrilinear(cube, 0.25, 0.85, 0.25);
  const blue = sampleCubeTrilinear(cube, 0.25, 0.25, 0.85);

  const luma = (c: [number, number, number]) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const clamp = (v: number, lo: number, hiV: number) => Math.min(hiV, Math.max(lo, v));

  const warmth = clamp(Math.round((mid[0] - mid[2]) * 120), -45, 45);
  const tint = clamp(Math.round((((mid[0] + mid[2]) * 0.5) - mid[1]) * 120), -35, 35);
  const contrast = clamp(Math.round(((luma(hi) - luma(sh)) - 0.6) * 140), -40, 45);
  const satDiff =
    ((red[0] - (red[1] + red[2]) * 0.5) +
      (green[1] - (green[0] + green[2]) * 0.5) +
      (blue[2] - (blue[0] + blue[1]) * 0.5)) /
      3 -
    0.6;
  const saturation = clamp(Math.round(satDiff * 140), -90, 60);
  const shadows = clamp(Math.round((luma(sh) - 0.2) * 140), -40, 40);
  const highlights = clamp(Math.round((luma(hi) - 0.8) * 140), -40, 40);

  return { warmth, tint, contrast, saturation, shadows, highlights };
}

/**
 * Trilinear interpolation lookup inside a 3D .cube LUT table.
 */
export function sampleCubeTrilinear(
  cube: CubeLutData,
  rIn: number,
  gIn: number,
  bIn: number
): [number, number, number] {
  const s = cube.size;
  const maxIdx = s - 1;
  const d = cube.data;

  const rn = (rIn - cube.domainMin[0]) / Math.max(1e-5, cube.domainMax[0] - cube.domainMin[0]);
  const gn = (gIn - cube.domainMin[1]) / Math.max(1e-5, cube.domainMax[1] - cube.domainMin[1]);
  const bn = (bIn - cube.domainMin[2]) / Math.max(1e-5, cube.domainMax[2] - cube.domainMin[2]);

  const rf = Math.min(1, Math.max(0, rn)) * maxIdx;
  const gf = Math.min(1, Math.max(0, gn)) * maxIdx;
  const bf = Math.min(1, Math.max(0, bn)) * maxIdx;

  const r0 = Math.floor(rf);
  const g0 = Math.floor(gf);
  const b0 = Math.floor(bf);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);

  const rd = rf - r0;
  const gd = gf - g0;
  const bd = bf - b0;

  const idx = (r: number, g: number, b: number) => ((b * s + g) * s + r) * 3;

  const i000 = idx(r0, g0, b0);
  const i100 = idx(r1, g0, b0);
  const i010 = idx(r0, g1, b0);
  const i110 = idx(r1, g1, b0);
  const i001 = idx(r0, g0, b1);
  const i101 = idx(r1, g0, b1);
  const i011 = idx(r0, g1, b1);
  const i111 = idx(r1, g1, b1);

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const c00 = lerp(d[i000 + c], d[i100 + c], rd);
    const c10 = lerp(d[i010 + c], d[i110 + c], rd);
    const c01 = lerp(d[i001 + c], d[i101 + c], rd);
    const c11 = lerp(d[i011 + c], d[i111 + c], rd);
    const c0 = lerp(c00, c10, gd);
    const c1 = lerp(c01, c11, gd);
    out[c] = lerp(c0, c1, bd);
  }
  return out;
}

/**
 * Apply a 3D .cube LUT directly to Canvas ImageData with intensity blending (0..100).
 */
export function applyCubeLutToImageData(
  imageData: ImageData,
  cube: CubeLutData,
  intensityPct: number
): ImageData {
  const mix = Math.min(1, Math.max(0, intensityPct / 100));
  if (mix <= 0.001) return imageData;

  const px = imageData.data;
  const len = px.length;
  for (let i = 0; i < len; i += 4) {
    const r = px[i] / 255;
    const g = px[i + 1] / 255;
    const b = px[i + 2] / 255;
    const mapped = sampleCubeTrilinear(cube, r, g, b);
    px[i] = Math.round((r + (mapped[0] - r) * mix) * 255);
    px[i + 1] = Math.round((g + (mapped[1] - g) * mix) * 255);
    px[i + 2] = Math.round((b + (mapped[2] - b) * mix) * 255);
  }
  return imageData;
}

/**
 * Derive a quick approximate CSS filter for a .cube LUT (used as fallback when WebGL is unavailable).
 */
export function computeCombinedCssFilter(
  lut: LutPreset | undefined,
  lutIntensity: number,
  tone: ToneSettings,
  logProfile: boolean,
  hdrPlus: boolean
): string {
  const parts: string[] = [];
  const k = Math.min(1, Math.max(0, lutIntensity / 100));

  const evBrightness = Math.pow(2, tone.exposure * 0.45);
  const logContrast = logProfile ? 0.78 : 1;
  const logSat = logProfile ? 0.76 : 1;
  const hdrContrast = hdrPlus ? 1.14 : 1;
  const hdrSat = hdrPlus ? 1.22 : 1;

  const lutTone = lut?.tone;
  const contrastVal =
    (1 + (tone.contrast + (lutTone?.contrast || 0) * k) / 100) * logContrast * hdrContrast;
  const satVal =
    (1 + (tone.saturation + (lutTone?.saturation || 0) * k) / 100) * logSat * hdrSat;
  const warmth = tone.warmth + (lutTone?.warmth || 0) * k;
  const tint = tone.tint + (lutTone?.tint || 0) * k;
  const sepiaVal = warmth > 0 ? Math.min(0.65, warmth / 100) : 0;
  const hueVal = (warmth < 0 ? warmth * 0.4 : 0) + tint * 0.6;

  parts.push(`brightness(${evBrightness.toFixed(3)})`);
  parts.push(`contrast(${Math.max(0.4, contrastVal).toFixed(3)})`);
  parts.push(`saturate(${Math.max(0, satVal).toFixed(3)})`);
  if (sepiaVal > 0.005) parts.push(`sepia(${sepiaVal.toFixed(3)})`);
  if (Math.abs(hueVal) > 0.5) parts.push(`hue-rotate(${hueVal.toFixed(1)}deg)`);

  if (lut?.id === 'void_noir' && k > 0.1) {
    parts.push(`grayscale(${k.toFixed(2)})`);
  }

  return parts.join(' ');
}
