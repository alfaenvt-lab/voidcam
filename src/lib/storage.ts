import {
  CameraSettings,
  CapturedMedia,
  DEFAULT_SETTINGS,
  LutPreset,
} from '../types/camera';

import { GcamXmlConfig } from './xmlConfig';

const SETTINGS_KEY = 'voidcam_settings_v8';
const LEGACY_SETTINGS_KEYS = [
  'voidcam_settings_v7',
  'voidcam_settings_v6',
  'voidcam_settings_v5',
  'voidcam_settings_v4',
  'voidcam_settings_v3',
  'voidcam_settings_v2',
  'voidcam_settings_v1',
];
const LUT_BACKUP_KEY = 'voidcam_custom_luts_backup_v1';
const XML_BACKUP_KEY = 'voidcam_custom_xmls_backup_v1';
const WELCOME_KEY = 'voidcam_welcome_seen_v1';
const DB_NAME = 'voidcam_storage_db';
const DB_VERSION = 2;
const MEDIA_STORE = 'media';
const LUT_STORE = 'luts';
const XML_STORE = 'xmls';

let dbPromise: Promise<IDBDatabase> | null = null;
const memoryMediaFallback = new Map<string, CapturedMedia>();
const memoryLutFallback = new Map<string, LutPreset>();
const memoryXmlFallback = new Map<string, GcamXmlConfig>();

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        const store = db.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(LUT_STORE)) {
        db.createObjectStore(LUT_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(XML_STORE)) {
        db.createObjectStore(XML_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
  return dbPromise;
}

/**
 * Load ALL saved user preferences and active camera features so anything turned ON
 * stays ON after closing and reopening the app!
 * Custom imported LUTs and XML configs are preserved permanently in IndexedDB + localStorage backup.
 */
export function loadSettings(): CameraSettings {
  try {
    const currentRaw = localStorage.getItem(SETTINGS_KEY);
    let raw = currentRaw;
    if (!raw) {
      for (const k of LEGACY_SETTINGS_KEYS) {
        const found = localStorage.getItem(k);
        if (found) {
          raw = found;
          break;
        }
      }
    }
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CameraSettings>;

    const migratedFromLegacy = !currentRaw;
    const isPreV7 =
      migratedFromLegacy && !localStorage.getItem('voidcam_settings_v7');
    const glassOpacity = isPreV7
      ? DEFAULT_SETTINGS.glassOpacity
      : Math.min(0.88, Math.max(0.04, parsed.glassOpacity ?? DEFAULT_SETTINGS.glassOpacity));
    const glassBlur = isPreV7
      ? DEFAULT_SETTINGS.glassBlur
      : Math.min(16, Math.max(4, parsed.glassBlur ?? DEFAULT_SETTINGS.glassBlur));
    const savedLive = parsed.livePhoto ?? DEFAULT_SETTINGS.livePhoto;

    return {
      ...DEFAULT_SETTINGS,
      // Keep user's personal UI customization preferences:
      language: parsed.language ?? DEFAULT_SETTINGS.language,
      accentTheme: parsed.accentTheme ?? DEFAULT_SETTINGS.accentTheme,
      glassOpacity,
      glassBlur,
      zoomSmoothness: parsed.zoomSmoothness ?? DEFAULT_SETTINGS.zoomSmoothness,
      customDeviceName: parsed.customDeviceName ?? DEFAULT_SETTINGS.customDeviceName,
      autoHideUnsupportedUltraWide:
        parsed.autoHideUnsupportedUltraWide ?? DEFAULT_SETTINGS.autoHideUnsupportedUltraWide,
      customZoomPresets:
        Array.isArray(parsed.customZoomPresets) && parsed.customZoomPresets.length > 0
          ? parsed.customZoomPresets
          : DEFAULT_SETTINGS.customZoomPresets,
      maxZoomLimit: parsed.maxZoomLimit ?? DEFAULT_SETTINGS.maxZoomLimit,
      zoomGlideSpeed: parsed.zoomGlideSpeed ?? DEFAULT_SETTINGS.zoomGlideSpeed,
      doubleTapResetZoom: parsed.doubleTapResetZoom ?? DEFAULT_SETTINGS.doubleTapResetZoom,
      showFocalBar: parsed.showFocalBar ?? DEFAULT_SETTINGS.showFocalBar,
      shutterSound: parsed.shutterSound ?? DEFAULT_SETTINGS.shutterSound,
      volumeShutter: parsed.volumeShutter ?? DEFAULT_SETTINGS.volumeShutter,
      showSideShutter: parsed.showSideShutter ?? DEFAULT_SETTINGS.showSideShutter,
      liteMode: parsed.liteMode ?? DEFAULT_SETTINGS.liteMode,
      previewFpsCap: parsed.previewFpsCap ?? DEFAULT_SETTINGS.previewFpsCap,
      previewQuality: parsed.previewQuality ?? DEFAULT_SETTINGS.previewQuality,
      directPreview: parsed.directPreview ?? DEFAULT_SETTINGS.directPreview,
      snappyMotion: parsed.snappyMotion ?? DEFAULT_SETTINGS.snappyMotion,
      reduceMotionEffects: parsed.reduceMotionEffects ?? DEFAULT_SETTINGS.reduceMotionEffects,
      watermarkTemplate: parsed.watermarkTemplate ?? DEFAULT_SETTINGS.watermarkTemplate,
      watermarkShowTime: parsed.watermarkShowTime ?? DEFAULT_SETTINGS.watermarkShowTime,
      watermarkShowLocation:
        parsed.watermarkShowLocation ?? DEFAULT_SETTINGS.watermarkShowLocation,
      watermarkShowDay: parsed.watermarkShowDay ?? DEFAULT_SETTINGS.watermarkShowDay,
      watermarkCustomLocation:
        parsed.watermarkCustomLocation ?? DEFAULT_SETTINGS.watermarkCustomLocation,
      watermarkGlassAlpha:
        parsed.watermarkGlassAlpha ?? DEFAULT_SETTINGS.watermarkGlassAlpha,
      watermarkScale:
        typeof parsed.watermarkScale === 'number'
          ? Math.max(50, Math.min(200, parsed.watermarkScale))
          : DEFAULT_SETTINGS.watermarkScale,
      flashBrightness:
        typeof parsed.flashBrightness === 'number'
          ? Math.max(10, Math.min(100, parsed.flashBrightness))
          : DEFAULT_SETTINGS.flashBrightness,
      flashSpeed:
        typeof parsed.flashSpeed === 'number'
          ? Math.max(0.4, Math.min(3.0, parsed.flashSpeed))
          : DEFAULT_SETTINGS.flashSpeed,
      livePhotoSound:
        typeof parsed.livePhotoSound === 'boolean'
          ? parsed.livePhotoSound
          : DEFAULT_SETTINGS.livePhotoSound,
      autoSaveToGallery:
        typeof parsed.autoSaveToGallery === 'boolean'
          ? parsed.autoSaveToGallery
          : DEFAULT_SETTINGS.autoSaveToGallery,
      mirrorSelfie: parsed.mirrorSelfie ?? DEFAULT_SETTINGS.mirrorSelfie,
      burstCount:
        parsed.burstCount === 3 || parsed.burstCount === 5
          ? parsed.burstCount
          : 1,
      aeLock: parsed.aeLock ?? DEFAULT_SETTINGS.aeLock,
      focusPeaking: parsed.focusPeaking ?? DEFAULT_SETTINGS.focusPeaking,
      activeXpanFilterId:
        parsed.activeXpanFilterId || DEFAULT_SETTINGS.activeXpanFilterId,
      // Persist ALL active features (LUT, XML, HDR, LOG, Live Photo, Stabilizer, Bokeh, Watermark, Tone, etc.):
      activeLutId: parsed.activeLutId || 'original',
      lutIntensity: parsed.lutIntensity ?? DEFAULT_SETTINGS.lutIntensity,
      activeXmlId: parsed.activeXmlId ?? null,
      xmlIntensity: parsed.xmlIntensity ?? DEFAULT_SETTINGS.xmlIntensity,
      aspectRatio: parsed.aspectRatio ?? DEFAULT_SETTINGS.aspectRatio,
      photoResolution: parsed.photoResolution ?? DEFAULT_SETTINGS.photoResolution,
      videoResSize: parsed.videoResSize ?? DEFAULT_SETTINGS.videoResSize,
      videoFps: parsed.videoFps ?? DEFAULT_SETTINGS.videoFps,
      viewfinderStyle: parsed.viewfinderStyle ?? DEFAULT_SETTINGS.viewfinderStyle,
      hdrPlus: parsed.hdrPlus ?? DEFAULT_SETTINGS.hdrPlus,
      aiHdrBoost: parsed.aiHdrBoost ?? DEFAULT_SETTINGS.aiHdrBoost,
      iphone18Hdr: migratedFromLegacy
        ? DEFAULT_SETTINGS.iphone18Hdr
        : (parsed.iphone18Hdr ?? DEFAULT_SETTINGS.iphone18Hdr),
      logProfile: parsed.logProfile ?? DEFAULT_SETTINGS.logProfile,
      livePhoto: savedLive,
      matchFrameLive: savedLive ? (parsed.matchFrameLive ?? true) : false,
      liveDuration: parsed.liveDuration ?? DEFAULT_SETTINGS.liveDuration,
      showWatermark: parsed.showWatermark ?? DEFAULT_SETTINGS.showWatermark,
      highlightDim: parsed.highlightDim ?? DEFAULT_SETTINGS.highlightDim,
      sharpness: migratedFromLegacy
        ? DEFAULT_SETTINGS.sharpness
        : (parsed.sharpness ?? DEFAULT_SETTINGS.sharpness),
      halation: parsed.halation ?? DEFAULT_SETTINGS.halation,
      fade: parsed.fade ?? DEFAULT_SETTINGS.fade,
      cinematicBokeh: parsed.cinematicBokeh ?? DEFAULT_SETTINGS.cinematicBokeh,
      cinematicFocusX: parsed.cinematicFocusX ?? DEFAULT_SETTINGS.cinematicFocusX,
      cinematicFocusY: parsed.cinematicFocusY ?? DEFAULT_SETTINGS.cinematicFocusY,
      portraitLight: parsed.portraitLight ?? DEFAULT_SETTINGS.portraitLight,
      portraitAperture: parsed.portraitAperture ?? DEFAULT_SETTINGS.portraitAperture,
      flashMode: parsed.flashMode ?? DEFAULT_SETTINGS.flashMode,
      timerSec: parsed.timerSec ?? DEFAULT_SETTINGS.timerSec,
      gridMode: parsed.gridMode ?? DEFAULT_SETTINGS.gridMode,
      showLevel: parsed.showLevel ?? DEFAULT_SETTINGS.showLevel,
      stabilizerMode: parsed.stabilizerMode ?? DEFAULT_SETTINGS.stabilizerMode,
      eisEnabled: parsed.eisEnabled ?? DEFAULT_SETTINGS.eisEnabled,
      gyroEisEnabled: parsed.gyroEisEnabled ?? DEFAULT_SETTINGS.gyroEisEnabled,
      tone: parsed.tone
        ? { ...DEFAULT_SETTINGS.tone, ...parsed.tone }
        : { ...DEFAULT_SETTINGS.tone },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: CameraSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota
  }
}

export function hasSeenWelcome(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
}

export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    // ignore
  }
}

export async function saveMediaItem(item: CapturedMedia): Promise<void> {
  memoryMediaFallback.set(item.id, item);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback already stored in memory
  }
}

export async function loadAllMedia(): Promise<CapturedMedia[]> {
  try {
    const db = await openDB();
    const items = await new Promise<CapturedMedia[]>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).getAll();
      req.onsuccess = () => resolve((req.result as CapturedMedia[]) || []);
      req.onerror = () => reject(req.error);
    });
    const merged = new Map<string, CapturedMedia>();
    for (const m of items) merged.set(m.id, m);
    for (const [k, v] of memoryMediaFallback.entries()) {
      if (!merged.has(k)) merged.set(k, v);
    }
    return Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return Array.from(memoryMediaFallback.values()).sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function deleteMediaItem(id: string): Promise<void> {
  memoryMediaFallback.delete(id);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

function readLutBackup(): LutPreset[] {
  try {
    const raw = localStorage.getItem(LUT_BACKUP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LutPreset[]) : [];
  } catch {
    return [];
  }
}

function writeLutBackup(luts: LutPreset[]): void {
  try {
    // Keep up to 12 compact LUTs mirrored in localStorage so they survive even if IndexedDB is flaky
    const json = JSON.stringify(luts.slice(0, 12));
    if (json.length < 3_500_000) {
      localStorage.setItem(LUT_BACKUP_KEY, json);
    }
  } catch {
    // ignore quota errors; IndexedDB holds full library
  }
}

export async function saveCustomLut(lut: LutPreset): Promise<void> {
  memoryLutFallback.set(lut.id, lut);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LUT_STORE, 'readwrite');
      tx.objectStore(LUT_STORE).put(lut);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // memory & localStorage backup still save it
  }
  const existing = readLutBackup().filter((l) => l.id !== lut.id);
  writeLutBackup([lut, ...existing]);
}

export async function loadCustomLuts(): Promise<LutPreset[]> {
  const merged = new Map<string, LutPreset>();

  // 1. Seed from localStorage backup first
  for (const l of readLutBackup()) {
    merged.set(l.id, l);
  }

  // 2. Merge authoritative IndexedDB store
  try {
    const db = await openDB();
    const items = await new Promise<LutPreset[]>((resolve, reject) => {
      const tx = db.transaction(LUT_STORE, 'readonly');
      const req = tx.objectStore(LUT_STORE).getAll();
      req.onsuccess = () => resolve((req.result as LutPreset[]) || []);
      req.onerror = () => reject(req.error);
    });
    for (const l of items) merged.set(l.id, l);
  } catch {
    // keep localStorage backup + memory fallback
  }

  // 3. Merge in-memory fallback
  for (const [k, v] of memoryLutFallback.entries()) {
    merged.set(k, v);
  }

  return Array.from(merged.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function deleteCustomLut(id: string): Promise<void> {
  memoryLutFallback.delete(id);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LUT_STORE, 'readwrite');
      tx.objectStore(LUT_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  writeLutBackup(readLutBackup().filter((l) => l.id !== id));
}

function readXmlBackup(): GcamXmlConfig[] {
  try {
    const raw = localStorage.getItem(XML_BACKUP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GcamXmlConfig[]) : [];
  } catch {
    return [];
  }
}

function writeXmlBackup(xmls: GcamXmlConfig[]): void {
  try {
    const json = JSON.stringify(xmls.slice(0, 30));
    if (json.length < 3_000_000) {
      localStorage.setItem(XML_BACKUP_KEY, json);
    }
  } catch {
    // ignore quota
  }
}

export async function saveCustomXml(xml: GcamXmlConfig): Promise<void> {
  memoryXmlFallback.set(xml.id, xml);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(XML_STORE, 'readwrite');
      tx.objectStore(XML_STORE).put(xml);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // backup still saves it
  }
  const existing = readXmlBackup().filter((x) => x.id !== xml.id);
  writeXmlBackup([xml, ...existing]);
}

export async function loadCustomXmls(): Promise<GcamXmlConfig[]> {
  const merged = new Map<string, GcamXmlConfig>();
  for (const x of readXmlBackup()) merged.set(x.id, x);
  try {
    const db = await openDB();
    const items = await new Promise<GcamXmlConfig[]>((resolve, reject) => {
      const tx = db.transaction(XML_STORE, 'readonly');
      const req = tx.objectStore(XML_STORE).getAll();
      req.onsuccess = () => resolve((req.result as GcamXmlConfig[]) || []);
      req.onerror = () => reject(req.error);
    });
    for (const x of items) merged.set(x.id, x);
  } catch {
    // keep backup + memory
  }
  for (const [k, v] of memoryXmlFallback.entries()) {
    merged.set(k, v);
  }
  return Array.from(merged.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function deleteCustomXml(id: string): Promise<void> {
  memoryXmlFallback.delete(id);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(XML_STORE, 'readwrite');
      tx.objectStore(XML_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  writeXmlBackup(readXmlBackup().filter((x) => x.id !== id));
}
