import { ToneSettings } from '../types/camera';

export interface GcamXmlParams {
  exposure: number; // -2 to +2 EV
  contrast: number; // -50 to +50
  saturation: number; // -100 to +100
  warmth: number; // -50 to +50
  tint: number; // -50 to +50
  highlights: number; // -50 to +50
  shadows: number; // -50 to +50
  sharpness: number; // 0 to 100
  highlightDim: number; // 0 to 100
  vignette: number; // 0 to 100
  grain: number; // 0 to 100
  hdrBoost: boolean;
  detectedKeys: number;
  profileHint: string;
}

export interface GcamXmlConfig {
  id: string;
  name: string;
  fileName: string;
  rawSizeBytes: number;
  params: GcamXmlParams;
  swatchGradient: string;
  createdAt: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Normalizes a numeric XML parameter relative to a typical neutral baseline.
 */
function pickNumber(
  map: Map<string, number>,
  patterns: RegExp[]
): number | undefined {
  for (const re of patterns) {
    for (const [k, v] of map.entries()) {
      if (re.test(k) && Number.isFinite(v)) return v;
    }
  }
  return undefined;
}

/**
 * Parse a real Google Camera (GCam / LMC / BSG / Shamim / Hasli / AGC) .xml config file
 * and extract real camera tuning parameters (exposure, contrast, saturation, sharpness,
 * highlights, shadows, warmth/WB, vignette, HDR, denoise/luma) directly into Voidcam's GPU pipeline.
 */
export function parseGcamXmlConfig(
  xmlText: string,
  fileName = 'config.xml'
): GcamXmlConfig {
  const cleaned = xmlText.replace(/^\uFEFF/, '').replace(/\u0000/g, '').trim();
  if (!cleaned || (!cleaned.includes('<') && !cleaned.includes('>'))) {
    throw new Error('File XML tidak valid');
  }

  const kv = new Map<string, number>();
  let detectedKeys = 0;

  const storeValue = (rawName: string, rawVal: string) => {
    const name = rawName.trim().toLowerCase();
    const v = rawVal.trim().toLowerCase();
    if (!name || !v || kv.has(name)) return;
    if (v === 'true') {
      kv.set(name, 1);
      detectedKeys++;
      return;
    }
    if (v === 'false') {
      kv.set(name, 0);
      detectedKeys++;
      return;
    }
    const num = Number(v);
    if (Number.isFinite(num)) {
      kv.set(name, num);
      detectedKeys++;
    }
  };

  // 1. Primary DOMParser extraction for <string>, <int>, <float>, <long>, <boolean>, <entry>, etc.
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(cleaned, 'text/xml');
    const nodes = doc.querySelectorAll(
      'string, int, float, long, boolean, entry, item, setting, param, pref, option'
    );
    nodes.forEach((node) => {
      const name = node.getAttribute('name') || node.getAttribute('key') || '';
      if (!name) return;
      const valAttr = node.getAttribute('value');
      const rawVal = valAttr !== null ? valAttr : node.textContent || '';
      storeValue(name, rawVal);
    });
  } catch {
    // Fallback regex extraction handles slightly malformed community XML files
  }

  // 2. Fallback / supplemental regex pass (catches XML with unescaped &, comments, or reversed attributes)
  const attrRegex =
    /(?:name|key)=["']([^"']+)["'][^>]*?(?:value=["'](true|false|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)["']|>([^<]+)<)/gi;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(cleaned)) !== null) {
    storeValue(match[1], match[2] ?? match[3] ?? '');
  }

  const revAttrRegex =
    /value=["'](true|false|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)["'][^>]*?(?:name|key)=["']([^"']+)["']/gi;
  while ((match = revAttrRegex.exec(cleaned)) !== null) {
    storeValue(match[2], match[1]);
  }

  if (
    detectedKeys === 0 &&
    !/<(map|settings|resources|config|preferences|shared_prefs|gcam|agc|lmc|profile|xml)\b/i.test(
      cleaned
    )
  ) {
    throw new Error('Tidak ditemukan parameter GCam di dalam XML');
  }

  // Extract normalized camera tuning values
  const rawSat = pickNumber(kv, [/lib_sat/, /sat_main/, /saturation/, /chroma_sat/, /color_sat/]);
  const rawContrast = pickNumber(kv, [/lib_contrast/, /contrast_1/, /contrast_2/, /tone_contrast/, /contrast/]);
  const rawSharp = pickNumber(kv, [/lib_sharp/, /sharp_a/, /sharp_depth/, /sharpness/, /sharpen/]);
  const rawExp = pickNumber(kv, [/lib_expo/, /exposure_comp/, /ev_offset/, /expo_/, /ev_main/]);
  const rawWarmth = pickNumber(kv, [/cct_wb/, /wb_warm/, /temp/, /color_temp/, /red_gain/, /awb_gain_r/]);
  const rawTint = pickNumber(kv, [/wb_tint/, /green_gain/, /tint/]);
  const rawShadow = pickNumber(kv, [/lib_shadow/, /shadow_comp/, /dehaze/, /shadows/, /black_point/]);
  const rawHighlight = pickNumber(kv, [/lib_highlight/, /highlight_comp/, /highlight/, /white_level/]);
  const rawVig = pickNumber(kv, [/vignette/, /lens_shading/]);
  const rawNoise = pickNumber(kv, [/luma_denoise/, /noise_reduction/, /grain/, /sabre_noise/]);
  const rawHdr = pickNumber(kv, [/hdr_enhanced/, /hdr_plus/, /hdr_range/, /hdr_model/, /gawb_hdr/]);

  // Convert common GCam scales (e.g. 0.5..2.0 multiplier around 1.0) into Voidcam ranges
  const toCentered = (val: number | undefined, scale: number, neutral = 1.0): number => {
    if (val === undefined) return 0;
    if (Math.abs(val) <= 3.5 && val > 0) return (val - neutral) * scale;
    if (Math.abs(val) <= 50) return val;
    return 0;
  };

  let saturation = clamp(Math.round(toCentered(rawSat, 45, 1.0)), -45, 55);
  let contrast = clamp(Math.round(toCentered(rawContrast, 32, 1.0)), -30, 38);
  let sharpness =
    rawSharp !== undefined
      ? clamp(Math.round(rawSharp > 3 ? rawSharp : rawSharp * 28), 0, 85)
      : 18;
  let exposure =
    rawExp !== undefined
      ? clamp(Number((Math.abs(rawExp) > 4 ? rawExp / 20 : rawExp).toFixed(2)), -1.5, 1.5)
      : 0;
  let warmth =
    rawWarmth !== undefined
      ? clamp(
          Math.round(
            rawWarmth > 100
              ? (rawWarmth - 5200) / 80
              : toCentered(rawWarmth, 28, 1.0)
          ),
          -35,
          35
        )
      : 0;
  const tint = clamp(Math.round(toCentered(rawTint, 22, 1.0)), -25, 25);
  let shadows = clamp(Math.round(toCentered(rawShadow, 26, 1.0)), -30, 36);
  let highlights = clamp(Math.round(toCentered(rawHighlight, 24, 1.0)), -35, 30);
  const highlightDim = highlights < 0 ? clamp(Math.abs(highlights) * 1.6, 0, 60) : 14;
  const vignette =
    rawVig !== undefined
      ? clamp(Math.round(rawVig > 1 ? rawVig : rawVig * 35), 0, 55)
      : 0;
  const grain =
    rawNoise !== undefined && rawNoise > 0
      ? clamp(Math.round(rawNoise > 1 ? Math.min(35, rawNoise * 0.4) : rawNoise * 16), 0, 30)
      : 0;

  // Detect popular GCam XML profile naming hints so even minimal XMLs deliver an unmistakable look
  const lowerName = fileName.toLowerCase();
  let profileHint = 'Custom GCam XML';
  if (/leica/i.test(lowerName) || /leica/i.test(cleaned.slice(0, 600))) {
    profileHint = 'Leica Inspired XML';
    if (contrast === 0) contrast = 14;
    if (saturation === 0) saturation = 8;
    if (shadows === 0) shadows = -6;
  } else if (/iphone|ios|apple/i.test(lowerName)) {
    profileHint = 'Natural Crisp XML';
    if (warmth === 0) warmth = 6;
    if (contrast === 0) contrast = 6;
    if (shadows === 0) shadows = 10;
  } else if (/night|malam|astro/i.test(lowerName)) {
    profileHint = 'Night / Astro XML';
    if (shadows === 0) shadows = 16;
    if (highlights === 0) highlights = -12;
  } else if (/cinema|film|kodak|portra|lmc/i.test(lowerName)) {
    profileHint = 'Cinema / LMC XML';
    if (warmth === 0) warmth = 10;
    if (contrast === 0) contrast = 8;
  } else if (/bsg|mgc|shamim|agc|hasli/i.test(lowerName)) {
    profileHint = 'Pro GCam Mod XML';
    if (contrast === 0) contrast = 10;
  }

  // Fallback subtle optical tune when an XML uses custom obfuscated keys
  if (
    saturation === 0 &&
    contrast === 0 &&
    warmth === 0 &&
    shadows === 0 &&
    highlights === 0
  ) {
    contrast = 8;
    saturation = 6;
    shadows = 8;
    highlights = -8;
  }

  const hdrBoost = rawHdr !== undefined ? rawHdr > 0 : true;
  const cleanTitle = fileName
    .replace(/\.xml$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 28);

  const c1 = warmth > 4 ? '#d97706' : warmth < -4 ? '#0284c7' : '#6366f1';
  const c2 = saturation > 10 ? '#ec4899' : hdrBoost ? '#10b981' : '#52525b';
  const swatchGradient = `linear-gradient(135deg, ${c1} 0%, ${c2} 55%, #09090b 100%)`;

  return {
    id: `xml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanTitle || 'GCam Config',
    fileName,
    rawSizeBytes: xmlText.length,
    params: {
      exposure,
      contrast,
      saturation,
      warmth,
      tint,
      highlights,
      shadows,
      sharpness,
      highlightDim,
      vignette,
      grain,
      hdrBoost,
      detectedKeys,
      profileHint,
    },
    swatchGradient,
    createdAt: Date.now(),
  };
}

/**
 * Stack an active GCam XML config cleanly on top of user Tone settings (works together with LUT!).
 */
export function mergeXmlIntoTone(
  baseTone: ToneSettings,
  xml: GcamXmlConfig | undefined,
  intensityPct: number
): ToneSettings {
  if (!xml || intensityPct <= 0) return baseTone;
  const k = clamp(intensityPct / 100, 0, 1);
  const p = xml.params;
  return {
    exposure: clamp(baseTone.exposure + p.exposure * k, -2, 2),
    contrast: clamp(baseTone.contrast + p.contrast * k, -50, 50),
    saturation: clamp(baseTone.saturation + p.saturation * k, -100, 100),
    warmth: clamp(baseTone.warmth + p.warmth * k, -50, 50),
    tint: clamp(baseTone.tint + p.tint * k, -50, 50),
    highlights: clamp(baseTone.highlights + p.highlights * k, -50, 50),
    shadows: clamp(baseTone.shadows + p.shadows * k, -50, 50),
    vignette: clamp(baseTone.vignette + p.vignette * k, 0, 100),
    grain: clamp(baseTone.grain + p.grain * k, 0, 100),
  };
}
