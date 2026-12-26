import {
  AspectRatio,
  CubeLutData,
  LutPreset,
  PortraitLightMode,
  ToneSettings,
} from '../types/camera';
import { computeCropRect } from './mediaCapture';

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

uniform float u_exposure;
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
uniform float u_highlightDim;
uniform float u_sharpness;
uniform float u_grayscale;
uniform float u_portraitVig; // 0 none, 1 contour, 2 stage, 3 mono
uniform float u_bokehStrength;
uniform float u_bokehFocusX;
uniform float u_bokehFocusY;
uniform float u_bokehMode;
uniform float u_outputAspect;
uniform float u_halation;
uniform float u_fade;
uniform float u_wideExpand;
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

  // Upgraded GPU 20-tap Golden-Angle Vogel Optical Bokeh DoF (resolution-independent UV radius for unmistakable creamy blur!)
  if (u_bokehStrength > 0.01) {
    float bAspect = max(0.45, u_outputAspect);
    vec2 focusPt = vec2(u_bokehFocusX, u_bokehFocusY);
    vec2 delta = v_uv - focusPt;
    float blurMask;
    if (u_bokehMode > 0.5) {
      // Portrait mode: natural vertical elliptical subject zone + lush background separation
      vec2 p = vec2(delta.x * bAspect * 1.15, delta.y * 0.72);
      float pDist = length(p);
      blurMask = smoothstep(0.16, 0.44, pDist);
    } else {
      // Cinematic mode: clear focal plane anchored at tapped (X,Y), creamy top/bottom & edge DoF falloff
      float bandDist = abs(delta.y) * 1.15 + abs(delta.x * bAspect) * 0.28;
      float spotDist = length(vec2(delta.x * bAspect * 0.72, delta.y * 0.98));
      float d = mix(bandDist, spotDist, 0.48);
      blurMask = smoothstep(0.11, 0.36, d);
    }

    float radiusUv = u_bokehStrength * blurMask * 0.026;
    if (radiusUv > 0.0012) {
      vec2 stepR = vec2(radiusUv / bAspect, radiusUv);
      float cLum = dot(col, vec3(0.299, 0.587, 0.114));
      float cWeight = 1.0 + cLum * cLum * 0.25;
      vec3 acc = col * cWeight;
      float wSum = cWeight;

      // 20 golden-angle Vogel spiral taps (smooth circular aperture bokeh, zero ring artifacts!)
      vec3 bt; float bl; float bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.2236,  0.0000) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.2329,  0.2139) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.0339, -0.3857) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.2923,  0.3461) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.4959, -0.0672) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.4272, -0.3455) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.1045,  0.5825) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.3447, -0.5256) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.6461,  0.1753) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.6290,  0.3282) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.2337, -0.7037) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.3526,  0.6901) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.7793, -0.1932) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.7790, -0.3249) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.3266,  0.8087) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.3694, -0.8211) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.8780,  0.2943) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2(-0.8794,  0.3474) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.3519, -0.9037) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;
      bt = texture2D(u_tex, clamp(mapped + vec2( 0.3712,  0.9285) * stepR, 0.0, 1.0)).rgb; bl = dot(bt, vec3(0.299,0.587,0.114)); bw = 1.0 + bl*bl*1.65; acc += bt*bw; wSum += bw;

      vec3 bokehCol = acc / wSum;
      // Blend smoothly by blurMask so subject transitions seamlessly without a harsh ring edge
      col = mix(col, bokehCol, smoothstep(0.0, 0.48, blurMask) * clamp(u_bokehStrength * 1.2, 0.0, 1.0));
    }
  }

  // Fast 5-tap GPU unsharp-mask sharpening (zero CPU cost!) + subtle HDR clarity
  float effSharp = max(u_sharpness, u_hdr * 0.28);
  if (effSharp > 0.005) {
    vec2 stepUv = u_texelSize * 1.05;
    vec3 n = texture2D(u_tex, clamp(mapped + vec2(0.0, -stepUv.y), 0.0, 1.0)).rgb;
    vec3 s = texture2D(u_tex, clamp(mapped + vec2(0.0,  stepUv.y), 0.0, 1.0)).rgb;
    vec3 e = texture2D(u_tex, clamp(mapped + vec2( stepUv.x, 0.0), 0.0, 1.0)).rgb;
    vec3 w = texture2D(u_tex, clamp(mapped + vec2(-stepUv.x, 0.0), 0.0, 1.0)).rgb;
    vec3 blur = (n + s + e + w) * 0.25;
    vec3 detail = col - blur;
    // Soft coring prevents amplifying flat sensor noise while eliminating motion haze
    float dLum = abs(dot(detail, vec3(0.299, 0.587, 0.114)));
    float core = smoothstep(0.006, 0.032, dLum);
    col = clamp(col + detail * (effSharp * 1.55 * core), 0.0, 1.0);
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

  // Exposure EV
  col *= pow(2.0, u_exposure * 0.45);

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
  private videoTex: WebGLTexture | null = null;
  private lutTex: WebGLTexture | null = null;
  private posBuf: WebGLBuffer | null = null;
  private cachedLutId: string | null = null;
  private cachedLutSize = 0;
  private lastVideoTime = -1;
  private lastVideoW = 0;
  private lastVideoH = 0;
  private lastOptsSig = '';
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  public readonly canvas: HTMLCanvasElement;
  public readonly isSupported: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl =
      (canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      this.isSupported = false;
      return;
    }
    this.gl = gl;
    this.isSupported = this.init(gl);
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
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return false;

    const prog = gl.createProgram();
    if (!prog) return false;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return false;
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
      'u_exposure',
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
      'u_highlightDim',
      'u_sharpness',
      'u_grayscale',
      'u_portraitVig',
      'u_bokehStrength',
      'u_bokehFocusX',
      'u_bokehFocusY',
      'u_bokehMode',
      'u_outputAspect',
      'u_halation',
      'u_fade',
      'u_wideExpand',
      'u_time',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }

    gl.uniform1i(this.uniforms.u_tex, 0);
    gl.uniform1i(this.uniforms.u_lut, 1);
    return true;
  }

  private uploadCubeLut(lutId: string, cube: CubeLutData) {
    const gl = this.gl;
    if (!gl || !this.lutTex) return;
    if (this.cachedLutId === lutId && this.cachedLutSize === cube.size) return;

    const s = cube.size;
    const width = s * s;
    const height = s;
    const rgba = new Uint8Array(width * height * 4);
    const d = cube.data;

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

    const maxTex = (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 2048;
    if (width > maxTex || height > maxTex) {
      return;
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    this.cachedLutId = lutId;
    this.cachedLutSize = s;
  }

  public render(
    video: HTMLVideoElement,
    opts: WebGLFrameOptions,
    maxOutputWidth = 1440
  ): boolean {
    const gl = this.gl;
    if (!gl || !this.isSupported || !this.program) return false;
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return false;

    const srcW = video.videoWidth;
    const srcH = video.videoHeight;
    const crop = computeCropRect(srcW, srcH, opts.zoom, opts.aspectRatio);
    const baseCrop = computeCropRect(srcW, srcH, 1, opts.aspectRatio);

    let outW: number;
    let outH: number;
    if (opts.lockSize && this.canvas.width >= 320 && this.canvas.height >= 240) {
      outW = this.canvas.width;
      outH = this.canvas.height;
    } else {
      outW = Math.max(320, Math.min(maxOutputWidth, Math.round(baseCrop.sw)));
      outH = Math.max(240, Math.round(outW / Math.max(0.25, baseCrop.targetAspect)));
      if (this.canvas.width !== outW || this.canvas.height !== outH) {
        this.canvas.width = outW;
        this.canvas.height = outH;
      }
    }

    gl.viewport(0, 0, outW, outH);
    gl.useProgram(this.program);

    const vTime = video.currentTime;
    const videoChanged =
      vTime !== this.lastVideoTime ||
      srcW !== this.lastVideoW ||
      srcH !== this.lastVideoH;

    const optsSig = `${opts.zoom.toFixed(3)}|${opts.aspectRatio}|${opts.mirror ? 1 : 0}|${opts.lut?.id || ''}|${opts.lutIntensity}|${opts.logProfile ? 1 : 0}|${opts.hdrPlus ? 1 : 0}|${opts.aiHdrBoost ? 1 : 0}|${opts.highlightDim}|${opts.sharpness}|${opts.isNightMode ? 1 : 0}|${opts.isPortrait ? 1 : 0}|${opts.portraitLight}|${(opts.rotationRad || 0).toFixed(4)}|${(opts.stabZoom || 1).toFixed(3)}|${(opts.panOffsetX || 0).toFixed(4)}|${(opts.panOffsetY || 0).toFixed(4)}|${(opts.bokehStrength || 0).toFixed(2)}|${(opts.bokehFocusX ?? 0.5).toFixed(2)}|${(opts.bokehFocusY ?? 0.48).toFixed(2)}|${opts.halation || 0}|${opts.fade || 0}|${(opts.wideExpand || 0).toFixed(2)}|${opts.tone.exposure}|${opts.tone.contrast}|${opts.tone.saturation}|${opts.tone.warmth}|${opts.tone.tint}|${opts.tone.shadows}|${opts.tone.highlights}|${opts.tone.vignette}|${opts.tone.grain}|${outW}x${outH}`;

    // Skip BOTH texture upload AND redraw when neither video frame nor any parameter changed
    // (MASSIVE win on 2K/4K/8K streams & 90/120Hz phones!)
    if (!videoChanged && optsSig === this.lastOptsSig) {
      return true;
    }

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
    const hasCube = Boolean(opts.lut?.cubeData && lutMix > 0.001);
    if (hasCube && opts.lut?.cubeData) {
      this.uploadCubeLut(opts.lut.id, opts.lut.cubeData);
    }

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

    const hdrStrength = (opts.hdrPlus ? 0.6 : 0) + (opts.aiHdrBoost ? 0.5 : 0);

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
    gl.uniform1f(this.uniforms.u_exposure, combinedExposure);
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
    gl.uniform1f(this.uniforms.u_time, (performance.now() % 10000) * 0.001);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  public dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.videoTex) gl.deleteTexture(this.videoTex);
    if (this.lutTex) gl.deleteTexture(this.lutTex);
    if (this.posBuf) gl.deleteBuffer(this.posBuf);
    if (this.program) gl.deleteProgram(this.program);
    this.videoTex = null;
    this.lutTex = null;
    this.posBuf = null;
    this.program = null;
    this.lastVideoTime = -1;
    this.lastOptsSig = '';
  }
}
