export type Language = string;

export type CameraMode =
  | 'slomo'
  | 'waktu'
  | 'sinematik'
  | 'video'
  | 'foto'
  | 'potret'
  | 'xpan'
  | 'malam';

export type AspectRatio = 'open-gate' | '16:9' | '4:3' | 'full' | '1:1' | 'xpan';

export type StabilizerMode =
  | 'off'
  | 'eis'
  | 'super'
  | 'gyro'
  | 'horizon_lock'
  | 'lock_360';

export type FlashMode = 'off' | 'auto' | 'on' | 'flash1' | 'flash2' | 'flash3';

export type GridMode = 'off' | 'thirds' | 'golden' | 'crosshair';

export type AccentThemeId =
  | 'amber'
  | 'cyan'
  | 'crimson'
  | 'emerald'
  | 'purple'
  | 'pink'
  | 'silver';

export type PortraitLightMode =
  | 'natural'
  | 'studio'
  | 'contour'
  | 'stage'
  | 'mono';

export type PhotoResolution = '12 MP' | '24 MP' | '48 MP';
export type VideoResSize = '1080p' | '2K' | '4K' | '8K';
export type VideoFps = 24 | 30 | 60;
export type LiveDuration = 1.2 | 1.8 | 2.0 | 2.4 | 3.0 | 4.0 | 5.0 | 6.0;

export type WatermarkTemplateId =
  | 'editorial'
  | 'liquid_glass'
  | 'polaroid'
  | 'leica_bar'
  | 'minimal_corner'
  | 'film_stamp'
  | 'dual_glass';

export type PreviewFpsCap = 'auto' | 30 | 24;
export type PreviewQuality = 'hemat' | 'auto' | 'tajam';

export interface ToneSettings {
  exposure: number; // -2 to +2 EV
  contrast: number; // -50 to +50
  saturation: number; // -100 to +100
  warmth: number; // -50 to +50
  tint: number; // -50 to +50
  highlights: number; // -50 to +50
  shadows: number; // -50 to +50
  vignette: number; // 0 to 100
  grain: number; // 0 to 100
}

export interface CubeLutData {
  size: number;
  title: string;
  data: number[]; // flattened RGB floats 0..1 of length size*size*size*3
  domainMin: [number, number, number];
  domainMax: [number, number, number];
}

export interface LutPreset {
  id: string;
  name: string;
  category: 'builtin' | 'cube' | 'custom';
  cssFilter: string;
  tone?: Partial<ToneSettings>;
  cubeData?: CubeLutData;
  swatchGradient: string;
  createdAt?: number;
}

export interface ZoomHardwareInfo {
  hasNativeZoom: boolean;
  nativeMin: number;
  nativeMax: number;
  nativeStep: number;
  hasUltraWideLens: boolean;
  ultraWideDeviceId: string | null;
  mainRearDeviceId: string | null;
  telephotoDeviceId: string | null;
  rearCameraCount: number;
  frontCameraCount: number;
  activeDeviceLabel: string;
  actualWidth: number;
  actualHeight: number;
  actualFps: number;
}

export interface CameraSettings {
  language: Language;
  aspectRatio: AspectRatio;
  photoResolution: PhotoResolution;
  videoResSize: VideoResSize;
  videoFps: VideoFps;
  stabilizerMode: StabilizerMode;
  flashMode: FlashMode;
  flashBrightness: number; // 10 to 100
  flashSpeed: number; // 0.4 (slow) to 3.0 (fast)
  timerSec: 0 | 3 | 10;
  livePhoto: boolean;
  livePhotoSound: boolean;
  autoSaveToGallery: boolean;
  liveDuration: LiveDuration;
  hdrPlus: boolean;
  aiHdrBoost: boolean;
  iphone18Hdr: boolean;
  highlightDim: number; // 0 to 100
  sharpness: number; // 0 to 100
  logProfile: boolean;
  eisEnabled: boolean;
  gyroEisEnabled: boolean;
  showWatermark: boolean;
  customDeviceName: string;
  watermarkTemplate: WatermarkTemplateId;
  watermarkShowTime: boolean;
  watermarkShowLocation: boolean;
  watermarkShowDay: boolean;
  watermarkCustomLocation: string;
  watermarkGlassAlpha: number;
  watermarkScale: number; // 50 to 200 (%)
  mirrorSelfie: boolean;
  burstCount: 1 | 3 | 5;
  aeLock: boolean;
  focusPeaking: boolean;
  activeXpanFilterId: string;
  volumeShutter: boolean;
  showSideShutter: boolean;
  gridMode: GridMode;
  showLevel: boolean;
  levelPrecisionDeg: number;
  shutterSound: boolean;
  accentTheme: AccentThemeId;
  glassOpacity: number; // 0.04 to 0.88
  glassBlur: number; // 4 to 48 px
  zoomSmoothness: number; // 0 to 100
  viewfinderStyle: 'minimal' | 'pro' | 'cinema';
  customZoomPresets: number[];
  autoHideUnsupportedUltraWide: boolean;
  maxZoomLimit: 5 | 8 | 10 | 15 | 20;
  zoomGlideSpeed: 'fast' | 'smooth' | 'cinema';
  doubleTapResetZoom: boolean;
  showFocalBar: boolean;
  activeLutId: string;
  lutIntensity: number; // 0 to 100
  activeXmlId: string | null;
  xmlIntensity: number; // 0 to 100
  liteMode: boolean; // Lightweight anti-lag performance mode
  previewFpsCap: PreviewFpsCap; // Throttle WebGL preview loop to save GPU/battery
  previewQuality: PreviewQuality; // Live WebGL preview resolution preset
  directPreview: boolean; // Bypass WebGL when no heavy filter is active for 0ms native stream
  snappyMotion: boolean; // Fast anti-sluggish stabilizer & zoom response when moving camera
  reduceMotionEffects: boolean; // Strip animations/shadows/histogram for max smoothness
  halation: number; // 0 to 100 (cinema glow around bright lights)
  fade: number; // 0 to 100 (film fade / lifted blacks)
  cinematicBokeh: number; // 0 to 100 (live DoF bokeh in Sinematik mode)
  cinematicFocusX: number; // 0.15 to 0.85 (horizontal focus point)
  cinematicFocusY: number; // 0.15 to 0.85 (vertical focus point)
  tone: ToneSettings;
  portraitLight: PortraitLightMode;
  portraitAperture: number; // 1.4 to 16
  matchFrameLive: boolean;
}

export type MediaType = 'photo' | 'live' | 'video';

export interface CapturedMedia {
  id: string;
  type: MediaType;
  mode: CameraMode;
  createdAt: number;
  dataUrl: string;
  liveVideoBlob?: Blob;
  liveVideoMimeType?: string;
  liveFrames?: string[];
  liveDurationMs?: number;
  videoBlob?: Blob;
  videoMimeType?: string;
  videoDurationSec?: number;
  videoFps?: VideoFps;
  stabilizerMode?: StabilizerMode;
  deviceName?: string;
  width: number;
  height: number;
  zoom: number;
  focalLengthMm: number;
  resolutionLabel: string;
  aspectRatio: AspectRatio;
  lutName: string;
  ev: number;
  aperture?: number;
  portraitLight?: PortraitLightMode;
  hdrEnhanced?: boolean;
  logProfile?: boolean;
  stabilized?: boolean;
  favorite: boolean;
}

export const ACCENT_THEMES: Record<
  AccentThemeId,
  { name: string; hex: string; soft: string; onAccent: string }
> = {
  amber: {
    name: 'Void Amber',
    hex: '#f59e0b',
    soft: 'rgba(245, 158, 11, 0.18)',
    onAccent: '#09090b',
  },
  cyan: {
    name: 'Ice Cyan',
    hex: '#38bdf8',
    soft: 'rgba(56, 189, 248, 0.18)',
    onAccent: '#082f49',
  },
  crimson: {
    name: 'Cinema Red',
    hex: '#ef4444',
    soft: 'rgba(239, 68, 68, 0.18)',
    onAccent: '#ffffff',
  },
  emerald: {
    name: 'Leica Green',
    hex: '#10b981',
    soft: 'rgba(16, 185, 129, 0.18)',
    onAccent: '#022c22',
  },
  purple: {
    name: 'Royal Purple',
    hex: '#a855f7',
    soft: 'rgba(168, 85, 247, 0.2)',
    onAccent: '#ffffff',
  },
  pink: {
    name: 'Sakura Pink',
    hex: '#ec4899',
    soft: 'rgba(236, 72, 153, 0.2)',
    onAccent: '#ffffff',
  },
  silver: {
    name: 'Pure Silver',
    hex: '#f4f4f5',
    soft: 'rgba(244, 244, 245, 0.18)',
    onAccent: '#09090b',
  },
};

export const DEFAULT_TONE: ToneSettings = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  vignette: 0,
  grain: 0,
};

export const DEFAULT_ZOOM_PRESETS = [0.6, 1, 2, 3.2, 5];

/**
 * Clean stock-camera defaults: ALL optional enhancements start OFF when opening Voidcam,
 * so users customize only what they want!
 */
export const DEFAULT_SETTINGS: CameraSettings = {
  language: 'id',
  aspectRatio: '4:3',
  photoResolution: '12 MP',
  videoResSize: '1080p',
  videoFps: 30,
  stabilizerMode: 'off',
  flashMode: 'off',
  flashBrightness: 75,
  flashSpeed: 1.0,
  timerSec: 0,
  livePhoto: false,
  livePhotoSound: true,
  autoSaveToGallery: true,
  liveDuration: 3.0,
  hdrPlus: true,
  aiHdrBoost: true,
  iphone18Hdr: true,
  highlightDim: 0,
  sharpness: 100,
  logProfile: false,
  eisEnabled: false,
  gyroEisEnabled: false,
  showWatermark: false,
  customDeviceName: '',
  watermarkTemplate: 'liquid_glass',
  watermarkShowTime: true,
  watermarkShowLocation: false,
  watermarkShowDay: false,
  watermarkCustomLocation: '',
  watermarkGlassAlpha: 0.28,
  watermarkScale: 100,
  mirrorSelfie: true,
  burstCount: 1,
  aeLock: false,
  focusPeaking: false,
  activeXpanFilterId: 'xpan_normal',
  volumeShutter: true,
  showSideShutter: true,
  gridMode: 'off',
  showLevel: false,
  levelPrecisionDeg: 1.5,
  shutterSound: true,
  accentTheme: 'purple',
  glassOpacity: 0.04,
  glassBlur: 14,
  zoomSmoothness: 80,
  viewfinderStyle: 'minimal',
  customZoomPresets: DEFAULT_ZOOM_PRESETS,
  autoHideUnsupportedUltraWide: true,
  maxZoomLimit: 10,
  zoomGlideSpeed: 'smooth',
  doubleTapResetZoom: false,
  showFocalBar: false,
  activeLutId: 'original',
  lutIntensity: 100,
  activeXmlId: null,
  xmlIntensity: 100,
  liteMode: false,
  previewFpsCap: 'auto',
  previewQuality: 'auto',
  directPreview: true,
  snappyMotion: true,
  reduceMotionEffects: false,
  halation: 0,
  fade: 0,
  cinematicBokeh: 0,
  cinematicFocusX: 0.5,
  cinematicFocusY: 0.48,
  tone: { ...DEFAULT_TONE },
  portraitLight: 'natural',
  portraitAperture: 12,
  matchFrameLive: true,
};

export function isVideoCameraMode(mode: CameraMode): boolean {
  return (
    mode === 'video' ||
    mode === 'sinematik' ||
    mode === 'slomo' ||
    mode === 'waktu'
  );
}

export function getVideoResLabel(res: VideoResSize, fps: VideoFps): string {
  return `${res} · ${fps}p`;
}

export function getVideoTargetDims(res: VideoResSize): { width: number; height: number } {
  switch (res) {
    case '8K':
      return { width: 7680, height: 4320 };
    case '4K':
      return { width: 3840, height: 2160 };
    case '2K':
      return { width: 2560, height: 1440 };
    case '1080p':
    default:
      return { width: 1920, height: 1080 };
  }
}

export function detectDeviceNameSync(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';

  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/SM-[A-Z0-9]+/i.test(ua)) {
    const match = ua.match(/SM-[A-Z0-9]+/i);
    return match ? `Samsung ${match[0].toUpperCase()}` : 'Samsung Galaxy';
  }
  if (/Pixel\s?[0-9a-zA-Z ]{1,12}/i.test(ua)) {
    const match = ua.match(/Pixel\s?[0-9a-zA-Z]+(?:\s(?:Pro|XL|a))?/i);
    return match ? match[0].trim() : 'Google Pixel';
  }
  if (/Redmi\s?[0-9a-zA-Z ]{1,14}/i.test(ua)) {
    const match = ua.match(/Redmi\s?[0-9a-zA-Z]+/i);
    return match ? match[0].trim() : 'Xiaomi Redmi';
  }
  if (/POCO\s?[0-9a-zA-Z ]{1,14}/i.test(ua)) {
    const match = ua.match(/POCO\s?[0-9a-zA-Z]+/i);
    return match ? match[0].trim() : 'POCO';
  }
  if (/Mi\s?[0-9a-zA-Z ]{1,10}/i.test(ua) && /Android/i.test(ua)) {
    const match = ua.match(/Mi\s?[0-9a-zA-Z]+/i);
    return match ? `Xiaomi ${match[0].trim()}` : 'Xiaomi';
  }
  if (/vivo\s?[0-9a-zA-Z]+/i.test(ua)) {
    const match = ua.match(/vivo\s?[0-9a-zA-Z]+/i);
    return match ? match[0].trim() : 'vivo';
  }
  if (/OPPO|CPH[0-9]+/i.test(ua)) {
    const match = ua.match(/CPH[0-9]+/i);
    return match ? `OPPO ${match[0].toUpperCase()}` : 'OPPO';
  }
  if (/RMX[0-9]+/i.test(ua)) {
    const match = ua.match(/RMX[0-9]+/i);
    return match ? `realme ${match[0].toUpperCase()}` : 'realme';
  }
  if (/OnePlus|IN[0-9]{4}|LE[0-9]{4}/i.test(ua)) return 'OnePlus';
  if (/Infinix\s?[A-Z0-9-]+/i.test(ua)) {
    const match = ua.match(/Infinix\s?[A-Z0-9-]+/i);
    return match ? match[0].trim() : 'Infinix';
  }
  if (/TECNO\s?[A-Z0-9-]+/i.test(ua)) {
    const match = ua.match(/TECNO\s?[A-Z0-9-]+/i);
    return match ? match[0].trim() : 'TECNO';
  }
  if (/Android/i.test(ua)) {
    const match = ua.match(/;\s*([^;)]+?)\s+Build\//i);
    if (match && match[1] && !/^K$/i.test(match[1].trim())) {
      return match[1].trim().slice(0, 26);
    }
    return 'Android Device';
  }
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Mobile Device';
}
