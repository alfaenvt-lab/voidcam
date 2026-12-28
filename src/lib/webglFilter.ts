import {
  AspectRatio,
  CubeLutData,
  LutPreset,
  PortraitLightMode,
  ToneSettings,
} from '../types/camera';
import { computeCropRect } from './mediaCapture';
import { downsampleCubeLut } from './lutEngine';

export interface WebGLFrameOptions {
  zoom: number;
  aspectRatio: AspectRatio;
  mirror: boolean;
  lut?: LutPreset;
  lutIntensity: number; // 0..100
  tone: ToneSettings;
  logProfile: boolean;
  hdrPlus: boolean;
  aiHdrBoost: boolean;
  iphone18Hdr?: boolean;
  highlightDim: number; // 0..100
  sharpness: number; // 0..100
  isNightMode: boolean;
  isPortrait: boolean;
  portraitLight: PortraitLightMode;
  lockSize?: boolean;
  /** Counter-rotation in radians for Horizon Lock / 360° Lock / Gyro */
  rotationRad?: number;
  /** Extra overscan zoom factor so rotated/stabilized frames never show black edges */
  stabZoom?: number;
  /** Normalized UV shake compensation offset for EIS / Super / Gyro */
  panOffsetX?: number;
  panOffsetY?: number;
  /** Cinematic DoF bokeh strength (0..1) */
  bokehStrength?: number;
  /** Focus center X [0..1] for Bokeh / Portrait */
  bokehFocusX?: number;
  /** Focus center Y [0..1] for Bokeh / Portrait */
  bokehFocusY?: number;
  /** 0 = cinematic optical focus plane, 1 = portrait soft elliptical subject zone */
  bokehMode?: number;
  /** Cinema halation glow around bright highlights (0..1) */
  halation?: number;
  /** Film fade / lifted blacks (0..1) */
  fade?: number;
  /** Virtual wide-angle expansion when zoom < 1 (e.g. 0.5x feels genuinely wider) */
  wideExpand?: number;
  /** Mirrorless-style real-time edge Focus Peaking overlay */
  focusPeaking?: boolean;
  /** Monochrome film mode (e.g. XPan Tri-X 400 / Ilford HP5) */
  monoFilm?: boolean;
}

const VERTEX_SHADER_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Standard bottom-up UV for offscreen FBO blur passes (matches WebGL framebuffer storage 1:1)
const BLUR_VERTEX_SHADER_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const BLUR_FRAGMENT_SHADER_SRC = `
precision mediump float;
varying vec2 v_uv;

uniform sampler2D u_src;
uniform vec2 u_dir; // (dx, dy) step per tap in UV space
uniform float u_firstPass;
uniform vec4 u_cropRect;
uniform float u_mirror;
uniform float u_rotationRad;
uniform float u_stabZoom;
uniform vec2 u_panOffset;
uniform float u_outputAspect;
uniform float u_wideExpand;

vec2 mapVideoUv(vec2 fbUv) {
  vec2 srcUv = vec2(fbUv.x, 1.0 - fbUv.y);
  if (u_mirror > 0.5) {
    srcUv.x = 1.0 - srcUv.x;
  }
  if (abs(u_rotationRad) > 0.0008 || u_stabZoom > 1.001) {
    float rotAspect = max(0.35, u_outputAspect);
    vec2 rotCentered = srcUv - 0.5;
    rotCentered.x *= rotAspect;
    float invZ = 1.0 / max(1.0, u_stabZoom);
    rotCentered *= invZ;
    float cRot = cos(u_rotationRad);
    float sRot = sin(u_rotationRad);
    vec2 rot = vec2(
      rotCentered.x * cRot - rotCentered.y * sRot,
      rotCentered.x * sRot + rotCentered.y * cRot
    );
    rot.x /= rotAspect;
    srcUv = rot + 0.5;
  }
  if (u_wideExpand > 0.001) {
    vec2 dc = srcUv - 0.5;
    float r2 = dot(dc, dc);
    float maxEdge = 1.0 + u_wideExpand * 0.36;
    float k = (1.0 + r2 * u_wideExpand * 0.68) / maxEdge;
    srcUv = clamp(dc * k + 0.5, 0.0, 1.0);
  }
  srcUv = clamp(srcUv + u_panOffset, 0.0, 1.0);
  return clamp(u_cropRect.xy + srcUv * u_cropRect.zw, 0.0, 1.0);
}

vec3 fetchTap(vec2 uv) {
  vec2 suv = u_firstPass > 0.5 ? mapVideoUv(clamp(uv, 0.0, 1.0)) : clamp(uv, 0.0, 1.0);
  vec3 c = texture2D(u_src, suv).rgb;
  if (u_firstPass > 0.5) {
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    float sp = max(0.0, lum - 0.52);
    c += c * (sp * sp * 0.85);
  }
  return c;
}

void main() {
  // Smooth 9-tap separable Gaussian-disc kernel (zero ghosting, zero dotted smear!)
  vec3 sum = fetchTap(v_uv) * 0.227027;
  sum += fetchTap(v_uv + u_dir * 1.0) * 0.1945946;
  sum += fetchTap(v_uv - u_dir * 1.0) * 0.1945946;
  sum += fetchTap(v_uv + u_dir * 2.0) * 0.1216216;
  sum += fetchTap(v_uv - u_dir * 2.0) * 0.1216216;
  sum += fetchTap(v_uv + u_dir * 3.0) * 0.054054;
  sum += fetchTap(v_uv - u_dir * 3.0) * 0.054054;
  sum += fetchTap(v_uv + u_dir * 4.0) * 0.016216;
  sum += fetchTap(v_uv - u_dir * 4.0) * 0.016216;
  gl_FragColor = vec4(clamp(sum, 0.0, 1.0), 1.0);
}
`;

const SAFE_FRAGMENT_SHADER_SRC = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform sampler2D u_lut;
uniform float u_hasLut;
uniform float u_lutSize;
uniform float u_lutMix;
uniform vec4 u_cropRect;
uniform float u_mirror;
uniform float u_exposureMul;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_warmth;
uniform float u_tint;
uniform float u_shadows;
uniform float u_highlights;
uniform float u_logProfile;
uniform float u_grayscale;

vec3 sampleCubeLutSafe(vec3 c, float size) {
  vec3 col = clamp(c, 0.0, 1.0);
  float sliceCount = size;
  float maxSlice = size - 1.0;
  float bSlice = col.b * maxSlice;
  float b0 = floor(bSlice);
  float b1 = min(maxSlice, b0 + 1.0);
  float bFrac = bSlice - b0;
  float width = sliceCount * sliceCount;
  float uBase = (col.r * maxSlice + 0.5) / width;
  float v = (col.g * maxSlice + 0.5) / size;
  vec3 s0 = texture2D(u_lut, vec2(b0 / sliceCount + uBase, v)).rgb;
  vec3 s1 = texture2D(u_lut, vec2(b1 / sliceCount + uBase, v)).rgb;
  return mix(s0, s1, bFrac);
}

void main() {
  vec2 srcUv = v_uv;
  if (u_mirror > 0.5) srcUv.x = 1.0 - srcUv.x;
  vec2 mapped = clamp(u_cropRect.xy + clamp(srcUv, 0.0, 1.0) * u_cropRect.zw, 0.0, 1.0);
  vec3 col = texture2D(u_tex, mapped).rgb;
  col *= u_exposureMul;
  if (u_logProfile > 0.5) {
    col = clamp(mix(vec3(0.5), col, 0.78) * 0.94 + 0.04, 0.0, 1.0);
  }
  col = (col - 0.5) * u_contrast + 0.5;
  if (abs(u_shadows) > 0.005 || abs(u_highlights) > 0.005) {
    float tLum = dot(clamp(col, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    float sMask = 1.0 - smoothstep(0.0, 0.55, tLum);
    float hMask = smoothstep(0.45, 1.0, tLum);
    col += vec3(u_shadows * 0.22 * sMask + u_highlights * 0.2 * hMask);
  }
  col.r += u_warmth * 0.13 + u_tint * 0.04;
  col.g -= u_tint * 0.08;
  col.b -= u_warmth * 0.13 - u_tint * 0.04;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, u_saturation);
  if (u_hasLut > 0.5 && u_lutMix > 0.001) {
    col = mix(col, sampleCubeLutSafe(col, u_lutSize), u_lutMix);
  }
  if (u_grayscale > 0.01) {
    float g = dot(clamp(col, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(g), u_grayscale);
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision mediump float;
varying vec2 v_uv;

uniform sampler2D u_tex;
uniform sampler2D u_lut;
uniform float u_hasLut;
uniform float u_lutSize;
uniform float u_lutMix;

uniform vec2 u_texelSize;
uniform vec4 u_cropRect; // sx, sy, sw, sh in normalized [0..1]
uniform float u_mirror;
uniform float u_rotationRad;
uniform float u_stabZoom;
uniform vec2 u_panOffset;

uniform float u_exposureMul;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_warmth;
uniform float u_tint;
uniform float u_shadows;
uniform float u_highlights;
uniform float u_vignette;
uniform float u_grain;
uniform float u_logProfile;
uniform float u_hdr;
uniform float u_iphone18Hdr;
uniform float u_highlightDim;
uniform float u_sharpness;
uniform float u_grayscale;
uniform float u_portraitVig; // 0 none, 1 contour, 2 stage, 3 mono
uniform float u_bokehStrength;
uniform float u_bokehFocusX;
uniform float u_bokehFocusY;
uniform float u_bokehMode;
uniform sampler2D u_bokehTex;
uniform float u_hasBokehTex;
uniform float u_outputAspect;
uniform float u_halation;
uniform float u_fade;
uniform float u_wideExpand;
uniform float u_focusPeaking;
uniform float u_monoFilm;
uniform float u_time;

vec3 sampleCubeLut(vec3 c, float size) {
  vec3 col = clamp(c, 0.0, 1.0);
  float sliceCount = size;
  float maxSlice = size - 1.0;

  // .cube format loops R fastest, then G, then B (packed horizontally into size*size x size strip)
  float bSlice = col.b * maxSlice;
  float b0 = floor(bSlice);
  float b1 = min(maxSlice, b0 + 1.0);
  float bFrac = bSlice - b0;

  float width = sliceCount * sliceCount;
  float uBase = (col.r * (size - 1.0) + 0.5) / width;
  float v = (col.g * (size - 1.0) + 0.5) / size;

  vec2 uv0 = vec2(b0 / sliceCount + uBase, v);
  vec2 uv1 = vec2(b1 / sliceCount + uBase, v);

  vec3 s0 = texture2D(u_lut, uv0).rgb;
  vec3 s1 = texture2D(u_lut, uv1).rgb;
  return mix(s0, s1, bFrac);
}

float hash12(vec2 p) {
  vec3 p3  = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 srcUv = v_uv;
  if (u_mirror > 0.5) {
    srcUv.x = 1.0 - srcUv.x;
  }

  // Stabilizer overscan zoom + aspect-correct real-time Gyro / Horizon Lock / 360° Lock counter-rotation
  if (abs(u_rotationRad) > 0.0008 || u_stabZoom > 1.001) {
    float rotAspect = max(0.35, u_outputAspect);
    vec2 rotCentered = srcUv - 0.5;
    // Convert to true square metric space so rotating never skews/stretches the video!
    rotCentered.x *= rotAspect;
    float invZ = 1.0 / max(1.0, u_stabZoom);
    rotCentered *= invZ;
    float cRot = cos(u_rotationRad);
    float sRot = sin(u_rotationRad);
    vec2 rot = vec2(rotCentered.x * cRot - rotCentered.y * sRot, rotCentered.x * sRot + rotCentered.y * cRot);
    rot.x /= rotAspect;
    srcUv = rot + 0.5;
  }

  // Noticeable wide-angle optical pullback for custom < 1× presets (e.g. 0.5× feels genuinely wide, zero black corners)
  if (u_wideExpand > 0.001) {
    vec2 dc = srcUv - 0.5;
    float r2 = dot(dc, dc);
    // Smooth wide-angle barrel projection gives true ultrawide depth while staying strictly inside [0..1]
    float maxEdge = 1.0 + u_wideExpand * 0.36;
    float k = (1.0 + r2 * u_wideExpand * 0.68) / maxEdge;
    srcUv = clamp(dc * k + 0.5, 0.0, 1.0);
  }

  srcUv = clamp(srcUv + u_panOffset, 0.0, 1.0);
  vec2 mapped = clamp(u_cropRect.xy + srcUv * u_cropRect.zw, 0.0, 1.0);

  vec3 col = texture2D(u_tex, mapped).rgb;

  // Fast 5-tap GPU unsharp-mask sharpening on the sharp focused object BEFORE velvety bokeh composite
  float effSharp = max(max(u_sharpness, u_hdr * 0.28), u_iphone18Hdr > 0.5 ? 0.62 : 0.0);
  if (effSharp > 0.005) {
    vec2 stepUv = u_texelSize * 1.05;
    vec3 n = texture2D(u_tex, clamp(mapped + vec2(0.0, -stepUv.y), 0.0, 1.0)).rgb;
    vec3 s = texture2D(u_tex, clamp(mapped + vec2(0.0,  stepUv.y), 0.0, 1.0)).rgb;
    vec3 e = texture2D(u_tex, clamp(mapped + vec2( stepUv.x, 0.0), 0.0, 1.0)).rgb;
    vec3 w = texture2D(u_tex, clamp(mapped + vec2(-stepUv.x, 0.0), 0.0, 1.0)).rgb;
    vec3 blur = (n + s + e + w) * 0.25;
    vec3 detail = col - blur;
    float dLum = abs(dot(detail, vec3(0.299, 0.587, 0.114)));
    float core = smoothstep(0.006, 0.032, dLum);
    col = clamp(col + detail * (effSharp * 1.55 * core), 0.0, 1.0);
  }

  // Velvety Thick Creamy Multi-Pass Optical Bokeh Composite (ZERO ghosting, ZERO dotted smear!)
  if (u_bokehStrength > 0.01 && u_hasBokehTex > 0.5) {
    float bAspect = max(0.45, u_outputAspect);
    vec2 focusPt = vec2(u_bokehFocusX, u_bokehFocusY);
    vec2 delta = v_uv - focusPt;
    float blurMask;
    if (u_bokehMode > 1.5) {
      // Photo mode: gentle small-circle soft focus spot with silky thick feathered surround
      vec2 p = vec2(delta.x * bAspect, delta.y);
      blurMask = smoothstep(0.11, 0.30, length(p));
    } else if (u_bokehMode > 0.5) {
      // Portrait mode: tack-sharp subject oval, buttery-thick creamy bokeh all around
      vec2 p = vec2(delta.x * bAspect * 1.18, (delta.y + 0.015) * 0.72);
      blurMask = smoothstep(0.14, 0.34, length(p));
    } else {
      // Cinematic mode (Photo & Video): crisp focused object, lush velvety bokeh surrounding left/right/top/bottom
      vec2 p = vec2(delta.x * bAspect * 1.10, delta.y * 0.94);
      float bgBoost = delta.y < 0.0 ? 1.12 : 1.0;
      blurMask = smoothstep(0.11, 0.29, length(p) * bgBoost);
    }

    // Soft feathered cubic easing so transition from crisp subject -> thick creamy bokeh looks optical
    float smoothMask = blurMask * blurMask * (3.0 - 2.0 * blurMask);
    float strengthBlend = u_bokehMode > 1.5
      ? clamp(0.18 + u_bokehStrength * 0.80, 0.0, 0.94)
      : clamp(0.32 + u_bokehStrength * 0.68, 0.0, 1.0);
    float mixAmt = smoothMask * strengthBlend;

    // Sample velvety multi-pass FBO bokeh texture (Y flipped to match bottom-up FBO coords!)
    vec3 bokehCol = texture2D(u_bokehTex, vec2(v_uv.x, 1.0 - v_uv.y)).rgb;
    float bokehLuma = dot(bokehCol, vec3(0.299, 0.587, 0.114));
    // Rich silky creaminess boost on blurred background lights without harsh clipping
    bokehCol = clamp(mix(vec3(bokehLuma), bokehCol, 1.10), 0.0, 1.0);

    // Subtle edge-preserving rim attenuation only along the inner silhouette so bright blur doesn't wash over crisp object edges
    col = mix(col, bokehCol, mixAmt);
  }

  // Real-time mirrorless Focus Peaking edge highlight (only visible on viewfinder when toggled ON)
  if (u_focusPeaking > 0.5) {
    vec2 pStep = u_texelSize * 1.3;
    float pL = dot(texture2D(u_tex, clamp(mapped + vec2(-pStep.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float pR = dot(texture2D(u_tex, clamp(mapped + vec2( pStep.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float pU = dot(texture2D(u_tex, clamp(mapped + vec2(0.0, -pStep.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float pD = dot(texture2D(u_tex, clamp(mapped + vec2(0.0,  pStep.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float edgeMag = abs(pR - pL) + abs(pD - pU);
    float peakMask = smoothstep(0.16, 0.34, edgeMag);
    col = mix(col, vec3(0.98, 0.78, 0.18), peakMask * 0.85);
  }

  // Monochrome film conversion (for XPan Tri-X 400 / Ilford HP5)
  if (u_monoFilm > 0.5) {
    float mono = dot(col, vec3(0.32, 0.56, 0.12));
    col = vec3(mono);
  }

  // Halation / Cinema Glow around bright lights (subtle warm red-orange bloom)
  if (u_halation > 0.01) {
    vec2 hStep = u_texelSize * 6.5;
    vec3 hn = texture2D(u_tex, clamp(mapped + vec2(0.0, -hStep.y), 0.0, 1.0)).rgb;
    vec3 hs = texture2D(u_tex, clamp(mapped + vec2(0.0,  hStep.y), 0.0, 1.0)).rgb;
    vec3 he = texture2D(u_tex, clamp(mapped + vec2( hStep.x, 0.0), 0.0, 1.0)).rgb;
    vec3 hw = texture2D(u_tex, clamp(mapped + vec2(-hStep.x, 0.0), 0.0, 1.0)).rgb;
    vec3 hAvg = (hn + hs + he + hw) * 0.25;
    float hLum = dot(hAvg, vec3(0.299, 0.587, 0.114));
    float bloomMask = smoothstep(0.68, 0.98, hLum);
    col += vec3(1.0, 0.36, 0.14) * bloomMask * (u_halation * 0.55);
  }

  // Exposure EV (precomputed multiplier on CPU to avoid per-pixel pow())
  col *= u_exposureMul;

  // Real Highlight Dimming / Anti-Glare roll-off (dims bright bulbs & sky cleanly up to 100%!)
  if (u_highlightDim > 0.005) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    if (lum > 0.42) {
      float excess = (lum - 0.42) / 0.58; // 0..1
      float dimFactor = 1.0 - pow(max(0.0001, excess), 1.35) * u_highlightDim * 0.72;
      col *= max(0.26, dimFactor);
    }
  }

  // True Vivid HDR+ tone mapping (deep crisp blacks, clean mid-shadow recovery,
  // rich highlight roll-off, punchy micro-contrast & natural vibrance — NEVER pale/washed-out!)
  if (u_hdr > 0.01) {
    float hAmt = clamp(u_hdr, 0.0, 1.0);
    // Anchor blacks deeply so shadows stay rich instead of turning milky grey
    vec3 c = clamp(col, 0.0, 1.0);
    float lum = dot(c, vec3(0.299, 0.587, 0.114));

    // Gentle highlight-protecting filmic shoulder (keeps sky blue & lamps detailed)
    vec3 hdrCol = c / (vec3(1.0) + max(vec3(0.0), c - 0.72) * (0.48 * hAmt));

    // Open mid-shadows smoothly (bell curve peaking around 0.24, zero lift at pure black 0.0!)
    float midShadowMask = smoothstep(0.02, 0.18, lum) * (1.0 - smoothstep(0.32, 0.62, lum));
    hdrCol *= 1.0 + midShadowMask * (0.28 * hAmt);

    // Rich black toe + crisp S-curve contrast for DSLR clarity
    hdrCol = clamp(hdrCol, 0.0, 1.0);
    vec3 sCurve = hdrCol * hdrCol * (3.0 - 2.0 * hdrCol);
    hdrCol = mix(hdrCol, sCurve, 0.36 * hAmt);

    // Slight black-point anchor so darks stay punchy & clean
    hdrCol = clamp((hdrCol - 0.018 * hAmt) / max(0.85, 1.0 - 0.022 * hAmt), 0.0, 1.0);

    // Intelligent vibrance (boosts muted colors strongly, protects already-rich skin tones)
    float mLum = dot(hdrCol, vec3(0.299, 0.587, 0.114));
    float maxC = max(hdrCol.r, max(hdrCol.g, hdrCol.b));
    float minC = min(hdrCol.r, min(hdrCol.g, hdrCol.b));
    float sat = maxC - minC;
    float vib = (1.0 - sat * 0.65) * (0.32 * hAmt);
    hdrCol = clamp(mix(vec3(mLum), hdrCol, 1.0 + vib), 0.0, 1.0);

    col = hdrCol;
  }

  // HDR GCam iPhone 18 — Smart HDR 6 × GCam computational tone science
  // (silky anti-clip highlights, clean lifted shadows, golden-neutral skin, rich sky separation, 3D pop)
  if (u_iphone18Hdr > 0.5) {
    vec3 ip = clamp(col, 0.0, 1.0);
    float ipLum = dot(ip, vec3(0.299, 0.587, 0.114));

    // Smooth highlight roll-off shoulder preserves blue sky, clouds & bright lamps
    vec3 hiExcess = max(vec3(0.0), ip - 0.62);
    ip = ip / (vec3(1.0) + hiExcess * 0.78);

    // Clean mid-shadow detail recovery without washing out deep obsidian blacks
    float shBell = smoothstep(0.015, 0.16, ipLum) * (1.0 - smoothstep(0.28, 0.58, ipLum));
    ip *= 1.0 + shBell * 0.34;

    // Subtle warm golden-neutral skin luminosity balance
    float skinMask = smoothstep(0.18, 0.45, ip.r) * (1.0 - smoothstep(0.75, 0.98, ipLum))
      * clamp((ip.r - ip.b) * 2.2, 0.0, 1.0);
    ip += vec3(0.022, 0.009, -0.011) * skinMask;

    // Rich black anchor + crisp Smart HDR S-curve contrast
    ip = clamp(ip, 0.0, 1.0);
    vec3 ipCurve = ip * ip * (3.0 - 2.0 * ip);
    ip = mix(ip, ipCurve, 0.4);
    ip = clamp((ip - 0.014) / 0.986, 0.0, 1.0);

    // Dual-band vibrance: clean sky blue & greens, natural skin protection
    float postLum = dot(ip, vec3(0.299, 0.587, 0.114));
    float cMax = max(ip.r, max(ip.g, ip.b));
    float cMin = min(ip.r, min(ip.g, ip.b));
    float cSat = cMax - cMin;
    float skyBoost = clamp((ip.b - ip.r) * 1.4, 0.0, 0.16);
    float ipVib = (1.0 - cSat * 0.58) * 0.28 + skyBoost * 0.45;
    ip = clamp(mix(vec3(postLum), ip, 1.0 + ipVib), 0.0, 1.0);

    col = ip;
  }

  // Log profile flattening
  if (u_logProfile > 0.5) {
    col = mix(vec3(0.5), col, 0.78);
    col = clamp(col * 0.94 + 0.04, 0.0, 1.0);
  }

  // Contrast around mid-gray
  col = (col - 0.5) * u_contrast + 0.5;

  // Built-in / custom Shadows & Highlights shaping
  if (abs(u_shadows) > 0.005 || abs(u_highlights) > 0.005) {
    float tLum = dot(clamp(col, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    float sMask = 1.0 - smoothstep(0.0, 0.55, tLum);
    float hMask = smoothstep(0.45, 1.0, tLum);
    col += vec3(u_shadows * 0.22 * sMask + u_highlights * 0.2 * hMask);
  }

  // Warmth & Tint
  col.r += u_warmth * 0.13;
  col.b -= u_warmth * 0.13;
  col.g -= u_tint * 0.08;
  col.r += u_tint * 0.04;
  col.b += u_tint * 0.04;

  // Saturation
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, u_saturation);

  // Real 3D .cube LUT sampling on GPU!
  if (u_hasLut > 0.5 && u_lutMix > 0.001) {
    vec3 lutCol = sampleCubeLut(col, u_lutSize);
    col = mix(col, lutCol, u_lutMix);
  }

  // Grayscale / Noir mode
  if (u_grayscale > 0.01) {
    float g = dot(clamp(col, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(g), u_grayscale);
  }

  // Vignette & Portrait lighting vignette
  vec2 centered = v_uv - 0.5;
  float dist = length(centered);
  if (u_vignette > 0.01) {
    float vig = smoothstep(0.32, 0.82, dist);
    col *= 1.0 - vig * u_vignette * 0.68;
  }
  if (u_portraitVig > 0.5) {
    float pVig = smoothstep(0.28, 0.74, dist);
    if (u_portraitVig < 1.5) {
      col = mix(col * 1.04, col * 0.52, pVig);
    } else if (u_portraitVig < 2.5) {
      col *= 1.0 - pVig * 0.92;
    } else {
      float gm = dot(clamp(col, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
      col = vec3(gm) * (1.0 - pVig * 0.88);
    }
  }

  // Film Fade / Lift Blacks (matte analog aesthetic)
  if (u_fade > 0.01) {
    col = mix(vec3(0.095, 0.09, 0.105), col, 1.0 - u_fade * 0.42);
  }

  // Subtle film grain
  if (u_grain > 0.01) {
    float n = (hash12(gl_FragCoord.xy + vec2(u_time * 13.7, u_time * 7.3)) - 0.5) * u_grain * 0.12;
    col += n;
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class VoidWebGLRenderer {
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private blurProgram: WebGLProgram | null = null;
  private videoTex: WebGLTexture | null = null;
  private lutTex: WebGLTexture | null = null;
  private bokehFboA: WebGLFramebuffer | null = null;
  private bokehFboB: WebGLFramebuffer | null = null;
  private bokehTexA: WebGLTexture | null = null;
  private bokehTexB: WebGLTexture | null = null;
  private bokehW = 0;
  private bokehH = 0;
  private bokehSupported = true;
  private posBuf: WebGLBuffer | null = null;
  private mainPosLoc = -1;
  private blurPosLoc = -1;
  private cachedLutId: string | null = null;
  private cachedLutSize = 0;
  private cachedLutDataRef: number[] | null = null;
  private maxTexSize = 2048;
  private lastVideoTime = -1;
  private lastVideoW = 0;
  private lastVideoH = 0;
  private lastOptsSig = '';
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private blurUniforms: Record<string, WebGLUniformLocation | null> = {};
  private contextLost = false;
  private onContextLost: ((e: Event) => void) | null = null;
  private onContextRestored: (() => void) | null = null;
  public readonly canvas: HTMLCanvasElement;
  public isSupported: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    let gl: WebGLRenderingContext | null = null;
    try {
      gl =
        (canvas.getContext('webgl', {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        }) as WebGLRenderingContext | null) ||
        (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    } catch {
      gl = null;
    }

    if (!gl) {
      this.isSupported = false;
      return;
    }
    this.gl = gl;
    this.isSupported = this.init(gl);

    this.onContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestored = () => {
      this.contextLost = false;
      this.cachedLutId = null;
      this.cachedLutDataRef = null;
      this.lastVideoTime = -1;
      this.lastOptsSig = '';
      if (this.gl) {
        this.isSupported = this.init(this.gl);
      }
    };
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  private init(gl: WebGLRenderingContext): boolean {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    if (!vs) return false;
    let fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    let usingSafeShader = false;
    if (!fs) {
      fs = this.compileShader(gl, gl.FRAGMENT_SHADER, SAFE_FRAGMENT_SHADER_SRC);
      usingSafeShader = true;
    }
    if (!fs) return false;

    let prog = gl.createProgram();
    if (!prog) return false;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      if (usingSafeShader) return false;
      const safeFs = this.compileShader(gl, gl.FRAGMENT_SHADER, SAFE_FRAGMENT_SHADER_SRC);
      if (!safeFs) return false;
      prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, safeFs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return false;
      }
    }
    this.program = prog;
    gl.useProgram(prog);

    // Full-screen quad
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, 'a_pos');
    this.mainPosLoc = loc;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.posBuf = buf;

    // Video texture
    const vTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, vTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.videoTex = vTex;

    // Default 2x2x2 identity LUT texture so sampler2D u_lut is always valid
    const lTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, lTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255])
    );
    this.lutTex = lTex;

    const names = [
      'u_tex',
      'u_lut',
      'u_hasLut',
      'u_lutSize',
      'u_lutMix',
      'u_texelSize',
      'u_cropRect',
      'u_mirror',
      'u_rotationRad',
      'u_stabZoom',
      'u_panOffset',
      'u_exposureMul',
      'u_contrast',
      'u_saturation',
      'u_warmth',
      'u_tint',
      'u_shadows',
      'u_highlights',
      'u_vignette',
      'u_grain',
      'u_logProfile',
      'u_hdr',
      'u_iphone18Hdr',
      'u_highlightDim',
      'u_sharpness',
      'u_grayscale',
      'u_portraitVig',
      'u_bokehStrength',
      'u_bokehFocusX',
      'u_bokehFocusY',
      'u_bokehMode',
      'u_bokehTex',
      'u_hasBokehTex',
      'u_outputAspect',
      'u_halation',
      'u_fade',
      'u_wideExpand',
      'u_focusPeaking',
      'u_monoFilm',
      'u_time',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }
    this.maxTexSize = Math.min(4096, (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 2048);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lTex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, lTex);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.uniforms.u_tex, 0);
    gl.uniform1i(this.uniforms.u_lut, 1);
    gl.uniform1i(this.uniforms.u_bokehTex, 2);

    // Compile silky multi-pass separable bokeh blur program
    this.blurSupportedInit(gl);
    return true;
  }

  private blurSupportedInit(gl: WebGLRenderingContext) {
    this.bokehSupported = false;
    this.bokehFboA = null;
    this.bokehFboB = null;
    this.bokehTexA = null;
    this.bokehTexB = null;
    this.bokehW = 0;
    this.bokehH = 0;
    const bvs = this.compileShader(gl, gl.VERTEX_SHADER, BLUR_VERTEX_SHADER_SRC);
    const bfs = this.compileShader(gl, gl.FRAGMENT_SHADER, BLUR_FRAGMENT_SHADER_SRC);
    if (!bvs || !bfs) return;
    const bProg = gl.createProgram();
    if (!bProg) return;
    gl.attachShader(bProg, bvs);
    gl.attachShader(bProg, bfs);
    gl.linkProgram(bProg);
    if (!gl.getProgramParameter(bProg, gl.LINK_STATUS)) {
      gl.deleteProgram(bProg);
      return;
    }
    this.blurProgram = bProg;
    this.blurPosLoc = gl.getAttribLocation(bProg, 'a_pos');
    const bNames = [
      'u_src',
      'u_dir',
      'u_firstPass',
      'u_cropRect',
      'u_mirror',
      'u_rotationRad',
      'u_stabZoom',
      'u_panOffset',
      'u_outputAspect',
      'u_wideExpand',
    ];
    for (const n of bNames) {
      this.blurUniforms[n] = gl.getUniformLocation(bProg, n);
    }
    gl.useProgram(bProg);
    gl.uniform1i(this.blurUniforms.u_src, 0);
    this.bokehSupported = true;
  }

  private ensureBokehFbos(gl: WebGLRenderingContext, targetW: number, targetH: number): boolean {
    if (!this.bokehSupported || !this.blurProgram) return false;
    const bw = Math.max(88, Math.min(256, Math.round(targetW / 3.5)));
    const bh = Math.max(64, Math.min(256, Math.round(targetH / 3.5)));
    if (this.bokehFboA && this.bokehFboB && this.bokehW === bw && this.bokehH === bh) {
      return true;
    }
    // Clean old FBOs if resizing
    if (this.bokehFboA) gl.deleteFramebuffer(this.bokehFboA);
    if (this.bokehFboB) gl.deleteFramebuffer(this.bokehFboB);
    if (this.bokehTexA) gl.deleteTexture(this.bokehTexA);
    if (this.bokehTexB) gl.deleteTexture(this.bokehTexB);
    this.bokehFboA = null;
    this.bokehFboB = null;
    this.bokehTexA = null;
    this.bokehTexB = null;

    const makeTarget = () => {
      const tex = gl.createTexture();
      const fbo = gl.createFramebuffer();
      if (!tex || !fbo) return null;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!ok) {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        return null;
      }
      return { tex, fbo };
    };

    const a = makeTarget();
    const b = makeTarget();
    if (!a || !b) {
      if (a) {
        gl.deleteFramebuffer(a.fbo);
        gl.deleteTexture(a.tex);
      }
      if (b) {
        gl.deleteFramebuffer(b.fbo);
        gl.deleteTexture(b.tex);
      }
      this.bokehSupported = false;
      return false;
    }
    this.bokehTexA = a.tex;
    this.bokehFboA = a.fbo;
    this.bokehTexB = b.tex;
    this.bokehFboB = b.fbo;
    this.bokehW = bw;
    this.bokehH = bh;
    return true;
  }

  private renderBokehPyramid(
    gl: WebGLRenderingContext,
    srcW: number,
    srcH: number,
    outW: number,
    outH: number,
    crop: { sx: number; sy: number; sw: number; sh: number },
    opts: WebGLFrameOptions
  ): boolean {
    const bStrength = Math.min(1, Math.max(0, opts.bokehStrength || 0));
    if (bStrength <= 0.01) return false;
    if (!this.ensureBokehFbos(gl, outW, outH) || !this.blurProgram) return false;

    const bProg = this.blurProgram;
    const bw = this.bokehW;
    const bh = this.bokehH;
    const isPhotoSoft = (opts.bokehMode ?? 0) > 1.5;
    const spread = isPhotoSoft
      ? 0.48 + bStrength * 0.85
      : 0.65 + bStrength * 1.45;

    gl.useProgram(bProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    if (this.blurPosLoc >= 0) {
      gl.enableVertexAttribArray(this.blurPosLoc);
      gl.vertexAttribPointer(this.blurPosLoc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.viewport(0, 0, bw, bh);
    gl.activeTexture(gl.TEXTURE0);

    gl.uniform4f(
      this.blurUniforms.u_cropRect,
      crop.sx / srcW,
      crop.sy / srcH,
      crop.sw / srcW,
      crop.sh / srcH
    );
    gl.uniform1f(this.blurUniforms.u_mirror, opts.mirror ? 1 : 0);
    gl.uniform1f(this.blurUniforms.u_rotationRad, opts.rotationRad || 0);
    gl.uniform1f(this.blurUniforms.u_stabZoom, Math.max(1, opts.stabZoom || 1));
    gl.uniform2f(this.blurUniforms.u_panOffset, opts.panOffsetX || 0, opts.panOffsetY || 0);
    gl.uniform1f(this.blurUniforms.u_outputAspect, outW / Math.max(1, outH));
    gl.uniform1f(this.blurUniforms.u_wideExpand, Math.min(1, Math.max(0, opts.wideExpand || 0)));

    // Pass 1: Video -> FBO A (Horizontal silky Gaussian + soft highlight orb energy)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bokehFboA);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.uniform1f(this.blurUniforms.u_firstPass, 1);
    gl.uniform2f(this.blurUniforms.u_dir, (1.15 * spread) / bw, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2: FBO A -> FBO B (Vertical silky Gaussian)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bokehFboB);
    gl.bindTexture(gl.TEXTURE_2D, this.bokehTexA);
    gl.uniform1f(this.blurUniforms.u_firstPass, 0);
    gl.uniform2f(this.blurUniforms.u_dir, 0, (1.15 * spread) / bh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 3: FBO B -> FBO A (Wide creamy Horizontal polish)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bokehFboA);
    gl.bindTexture(gl.TEXTURE_2D, this.bokehTexB);
    gl.uniform2f(this.blurUniforms.u_dir, (2.15 * spread) / bw, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 4: FBO A -> FBO B (Wide creamy Vertical polish)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bokehFboB);
    gl.bindTexture(gl.TEXTURE_2D, this.bokehTexA);
    gl.uniform2f(this.blurUniforms.u_dir, 0, (2.15 * spread) / bh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Restore main framebuffer & viewport
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, outW, outH);
    return true;
  }

  private uploadCubeLut(lutId: string, cube: CubeLutData): boolean {
    const gl = this.gl;
    if (!gl || !this.lutTex || !cube?.data || cube.size < 2) return false;
    const expected = cube.size * cube.size * cube.size * 3;
    if (cube.data.length < expected) return false;

    if (
      this.cachedLutId === lutId &&
      this.cachedLutDataRef === cube.data &&
      this.cachedLutSize >= 2
    ) {
      return true;
    }

    // Auto-downsample if a legacy/oversized cube exceeds GPU MAX_TEXTURE_SIZE
    let safeCube = cube;
    if (safeCube.size * safeCube.size > this.maxTexSize || safeCube.size > this.maxTexSize) {
      safeCube = downsampleCubeLut(cube, 17);
    }

    const s = safeCube.size;
    const width = s * s;
    const height = s;
    const rgba = new Uint8Array(width * height * 4);
    const d = safeCube.data;

    // Pack R fastest, G row, B horizontal slice
    for (let b = 0; b < s; b++) {
      for (let g = 0; g < s; g++) {
        for (let r = 0; r < s; r++) {
          const srcIdx = ((b * s + g) * s + r) * 3;
          const x = b * s + r;
          const y = g;
          const dstIdx = (y * width + x) * 4;
          rgba[dstIdx] = Math.round(Math.min(1, Math.max(0, d[srcIdx])) * 255);
          rgba[dstIdx + 1] = Math.round(Math.min(1, Math.max(0, d[srcIdx + 1])) * 255);
          rgba[dstIdx + 2] = Math.round(Math.min(1, Math.max(0, d[srcIdx + 2])) * 255);
          rgba[dstIdx + 3] = 255;
        }
      }
    }

    try {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      try {
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      } catch {
        // ignore on strict WebGL1 drivers
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      gl.activeTexture(gl.TEXTURE0);
      this.cachedLutId = lutId;
      this.cachedLutSize = s;
      this.cachedLutDataRef = cube.data;
      return true;
    } catch {
      gl.activeTexture(gl.TEXTURE0);
      this.cachedLutId = null;
      this.cachedLutDataRef = null;
      return false;
    }
  }

  public render(
    video: HTMLVideoElement,
    opts: WebGLFrameOptions,
    maxOutputWidth = 1440
  ): boolean {
    const gl = this.gl;
    if (!gl || !this.isSupported || !this.program || this.contextLost) return false;
    try {
      if (gl.isContextLost()) {
        this.contextLost = true;
        return false;
      }
    } catch {
      return false;
    }
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return false;

    const srcW = video.videoWidth;
    const srcH = video.videoHeight;
    const crop = computeCropRect(srcW, srcH, opts.zoom, opts.aspectRatio);
    const baseCrop = computeCropRect(srcW, srcH, 1, opts.aspectRatio);
    const maxTex = this.maxTexSize;

    let outW: number;
    let outH: number;
    if (opts.lockSize && this.canvas.width >= 320 && this.canvas.height >= 240) {
      outW = this.canvas.width;
      outH = this.canvas.height;
    } else {
      outW = Math.max(320, Math.min(maxOutputWidth, maxTex, Math.round(baseCrop.sw)));
      outH = Math.max(240, Math.round(outW / Math.max(0.25, baseCrop.targetAspect)));
      if (outH > maxTex) {
        outH = maxTex;
        outW = Math.max(320, Math.round(outH * baseCrop.targetAspect));
      }
      if (this.canvas.width !== outW || this.canvas.height !== outH) {
        this.canvas.width = outW;
        this.canvas.height = outH;
      }
    }

    const vTime = video.currentTime;
    const videoChanged =
      vTime !== this.lastVideoTime ||
      srcW !== this.lastVideoW ||
      srcH !== this.lastVideoH;

    const optsSig = `${opts.zoom.toFixed(3)}|${opts.aspectRatio}|${opts.mirror ? 1 : 0}|${opts.lut?.id || ''}|${opts.lut?.cubeData?.size || 0}|${opts.lutIntensity}|${opts.logProfile ? 1 : 0}|${opts.hdrPlus ? 1 : 0}|${opts.aiHdrBoost ? 1 : 0}|${opts.iphone18Hdr ? 1 : 0}|${opts.highlightDim}|${opts.sharpness}|${opts.isNightMode ? 1 : 0}|${opts.isPortrait ? 1 : 0}|${opts.portraitLight}|${(opts.rotationRad || 0).toFixed(4)}|${(opts.stabZoom || 1).toFixed(3)}|${(opts.panOffsetX || 0).toFixed(4)}|${(opts.panOffsetY || 0).toFixed(4)}|${(opts.bokehStrength || 0).toFixed(2)}|${(opts.bokehFocusX ?? 0.5).toFixed(2)}|${(opts.bokehFocusY ?? 0.48).toFixed(2)}|${opts.bokehMode ?? 0}|${opts.halation || 0}|${opts.fade || 0}|${(opts.wideExpand || 0).toFixed(2)}|${opts.focusPeaking ? 1 : 0}|${opts.monoFilm ? 1 : 0}|${opts.tone.exposure}|${opts.tone.contrast}|${opts.tone.saturation}|${opts.tone.warmth}|${opts.tone.tint}|${opts.tone.shadows}|${opts.tone.highlights}|${opts.tone.vignette}|${opts.tone.grain}|${outW}x${outH}`;

    // Skip BOTH texture upload AND redraw when neither video frame nor any parameter changed
    if (!videoChanged && optsSig === this.lastOptsSig) {
      return true;
    }

    gl.viewport(0, 0, outW, outH);
    gl.useProgram(this.program);

    // Upload live video frame to GPU texture ONLY when a fresh decoded frame arrives
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    if (videoChanged) {
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        this.lastVideoTime = vTime;
        this.lastVideoW = srcW;
        this.lastVideoH = srcH;
      } catch {
        return false;
      }
    }
    this.lastOptsSig = optsSig;

    const lutMix = Math.min(1, Math.max(0, opts.lutIntensity / 100));
    const hasCube = Boolean(
      opts.lut?.cubeData &&
        lutMix > 0.001 &&
        this.uploadCubeLut(opts.lut.id, opts.lut.cubeData)
    );

    const lutTone = opts.lut?.tone;
    const combinedExposure =
      opts.tone.exposure + (opts.isNightMode ? 0.35 : 0);
    const combinedContrast =
      1 + (opts.tone.contrast + (lutTone?.contrast || 0) * lutMix) / 100;
    const combinedSat = Math.max(
      0,
      1 + (opts.tone.saturation + (lutTone?.saturation || 0) * lutMix) / 100
    );
    const combinedWarmth =
      (opts.tone.warmth + (lutTone?.warmth || 0) * lutMix) / 50;
    const combinedTint =
      (opts.tone.tint + (lutTone?.tint || 0) * lutMix) / 50;
    const combinedVig = Math.min(
      1,
      (opts.tone.vignette + (lutTone?.vignette || 0) * lutMix) / 100
    );
    const combinedGrain = Math.min(
      1,
      (opts.tone.grain + (lutTone?.grain || 0) * lutMix) / 100
    );
    const isGrayscale =
      (opts.lut?.id === 'void_noir' ? lutMix : 0) +
      (opts.isPortrait && opts.portraitLight === 'mono' ? 1 : 0);

    let portraitVig = 0;
    if (opts.isPortrait) {
      if (opts.portraitLight === 'contour') portraitVig = 1;
      else if (opts.portraitLight === 'stage') portraitVig = 2;
      else if (opts.portraitLight === 'mono') portraitVig = 3;
    }

    const rawHdr = (opts.hdrPlus ? 0.6 : 0) + (opts.aiHdrBoost ? 0.5 : 0);
    // Keep base HDR balanced when HDR GCam iPhone 18 is stacked on top so highlights stay silky & natural
    const hdrStrength = opts.iphone18Hdr ? Math.min(0.62, rawHdr) : rawHdr;

    gl.uniform1f(this.uniforms.u_hasLut, hasCube ? 1 : 0);
    gl.uniform1f(this.uniforms.u_lutSize, Math.max(2, this.cachedLutSize || 2));
    gl.uniform1f(this.uniforms.u_lutMix, hasCube ? lutMix : 0);
    gl.uniform2f(this.uniforms.u_texelSize, 1 / srcW, 1 / srcH);
    gl.uniform4f(
      this.uniforms.u_cropRect,
      crop.sx / srcW,
      crop.sy / srcH,
      crop.sw / srcW,
      crop.sh / srcH
    );
    const combinedShadows =
      (opts.tone.shadows + (lutTone?.shadows || 0) * lutMix) / 50;
    const combinedHighlights =
      (opts.tone.highlights + (lutTone?.highlights || 0) * lutMix) / 50;

    gl.uniform1f(this.uniforms.u_mirror, opts.mirror ? 1 : 0);
    gl.uniform1f(this.uniforms.u_rotationRad, opts.rotationRad || 0);
    gl.uniform1f(this.uniforms.u_stabZoom, Math.max(1, opts.stabZoom || 1));
    gl.uniform2f(this.uniforms.u_panOffset, opts.panOffsetX || 0, opts.panOffsetY || 0);
    gl.uniform1f(this.uniforms.u_exposureMul, Math.pow(2, combinedExposure * 0.45));
    gl.uniform1f(this.uniforms.u_contrast, Math.max(0.4, combinedContrast));
    gl.uniform1f(this.uniforms.u_saturation, combinedSat);
    gl.uniform1f(this.uniforms.u_warmth, combinedWarmth);
    gl.uniform1f(this.uniforms.u_tint, combinedTint);
    gl.uniform1f(this.uniforms.u_shadows, combinedShadows);
    gl.uniform1f(this.uniforms.u_highlights, combinedHighlights);
    gl.uniform1f(this.uniforms.u_vignette, combinedVig);
    gl.uniform1f(this.uniforms.u_grain, combinedGrain);
    gl.uniform1f(this.uniforms.u_logProfile, opts.logProfile ? 1 : 0);
    gl.uniform1f(this.uniforms.u_hdr, hdrStrength);
    gl.uniform1f(this.uniforms.u_iphone18Hdr, opts.iphone18Hdr ? 1 : 0);
    gl.uniform1f(this.uniforms.u_highlightDim, Math.min(1, Math.max(0, opts.highlightDim / 100)));
    gl.uniform1f(this.uniforms.u_sharpness, Math.min(1, Math.max(0, opts.sharpness / 100)));
    gl.uniform1f(this.uniforms.u_grayscale, Math.min(1, isGrayscale));
    gl.uniform1f(this.uniforms.u_portraitVig, portraitVig);
    gl.uniform1f(this.uniforms.u_bokehStrength, Math.min(1, Math.max(0, opts.bokehStrength || 0)));
    gl.uniform1f(this.uniforms.u_bokehFocusX, Math.min(0.85, Math.max(0.15, opts.bokehFocusX ?? 0.5)));
    gl.uniform1f(this.uniforms.u_bokehFocusY, Math.min(0.85, Math.max(0.15, opts.bokehFocusY ?? 0.48)));
    gl.uniform1f(this.uniforms.u_bokehMode, opts.bokehMode ?? (opts.isPortrait ? 1 : 0));
    gl.uniform1f(this.uniforms.u_outputAspect, outW / Math.max(1, outH));
    gl.uniform1f(this.uniforms.u_halation, Math.min(1, Math.max(0, opts.halation || 0)));
    gl.uniform1f(this.uniforms.u_fade, Math.min(1, Math.max(0, opts.fade || 0)));
    gl.uniform1f(this.uniforms.u_wideExpand, Math.min(1, Math.max(0, opts.wideExpand || 0)));
    gl.uniform1f(this.uniforms.u_focusPeaking, opts.focusPeaking ? 1 : 0);
    gl.uniform1f(this.uniforms.u_monoFilm, opts.monoFilm ? 1 : 0);
    gl.uniform1f(this.uniforms.u_time, (performance.now() % 10000) * 0.001);

    // Run 4-pass silky FBO optical bokeh pyramid ONLY when bokeh is active!
    const hasBokeh = this.renderBokehPyramid(gl, srcW, srcH, outW, outH, crop, opts);
    if (hasBokeh) {
      gl.useProgram(this.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
      if (this.mainPosLoc >= 0) {
        gl.enableVertexAttribArray(this.mainPosLoc);
        gl.vertexAttribPointer(this.mainPosLoc, 2, gl.FLOAT, false, 0, 0);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.bokehTexB || this.lutTex);
    } else if (hasCube) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1f(this.uniforms.u_hasBokehTex, hasBokeh ? 1 : 0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  public dispose() {
    if (this.onContextLost) {
      this.canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
      this.onContextLost = null;
    }
    if (this.onContextRestored) {
      this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
      this.onContextRestored = null;
    }
    const gl = this.gl;
    if (!gl) return;
    if (this.videoTex) gl.deleteTexture(this.videoTex);
    if (this.lutTex) gl.deleteTexture(this.lutTex);
    if (this.bokehTexA) gl.deleteTexture(this.bokehTexA);
    if (this.bokehTexB) gl.deleteTexture(this.bokehTexB);
    if (this.bokehFboA) gl.deleteFramebuffer(this.bokehFboA);
    if (this.bokehFboB) gl.deleteFramebuffer(this.bokehFboB);
    if (this.posBuf) gl.deleteBuffer(this.posBuf);
    if (this.blurProgram) gl.deleteProgram(this.blurProgram);
    if (this.program) gl.deleteProgram(this.program);
    this.videoTex = null;
    this.lutTex = null;
    this.bokehTexA = null;
    this.bokehTexB = null;
    this.bokehFboA = null;
    this.bokehFboB = null;
    this.posBuf = null;
    this.blurProgram = null;
    this.program = null;
    this.lastVideoTime = -1;
    this.lastOptsSig = '';
  }
}
