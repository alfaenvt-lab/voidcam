import React, { useRef, useState } from 'react';
import {
  Camera,
  Palette,
  ZoomIn,
  Sliders,
  X,
  Upload,
  Plus,
  Trash2,
  RotateCcw,
  Info,
  Check,
  Sparkles,
  SunDim,
  Eye,
  Shuffle,
  Flame,
  Layers,
  Search,
  Crosshair,
  FileCode2,
  Gauge,
  Clock,
  MapPin,
  Calendar,
  Bell,
  CheckCircle2,
  Smartphone,
  Zap,
  Mic,
  MicOff,
  FolderCheck,
  FolderPlus,
  Unlink,
} from 'lucide-react';
import { getStabilizerLabels, getTexts } from '../lib/i18n';
import { getLanguageMeta, SUPPORTED_LANGUAGES } from '../lib/languages';
import {
  buildCubeSwatchGradient,
  deriveCubeApproxTone,
  parseCubeLut,
} from '../lib/lutEngine';
import { MicPermissionState, WATERMARK_TEMPLATES } from '../lib/mediaCapture';
import { PWAInstallButton } from './PWAInstallButton';
import { GcamXmlConfig, parseGcamXmlConfig } from '../lib/xmlConfig';
import {
  ACCENT_THEMES,
  AccentThemeId,
  AspectRatio,
  CameraMode,
  CameraSettings,
  DEFAULT_SETTINGS,
  DEFAULT_TONE,
  DEFAULT_ZOOM_PRESETS,
  FlashMode,
  GridMode,
  isVideoCameraMode,
  LiveDuration,
  LutPreset,
  PhotoResolution,
  PreviewFpsCap,
  StabilizerMode,
  VideoFps,
  VideoResSize,
  ZoomHardwareInfo,
} from '../types/camera';

export type StudioTab = 'camera' | 'lut' | 'zoom' | 'display' | 'xml' | 'info';

interface StudioDrawerProps {
  variant: 'sheet' | 'sidebar';
  open: boolean;
  activeTab: StudioTab;
  activeMode: CameraMode;
  detectedDeviceName: string;
  settings: CameraSettings;
  luts: LutPreset[];
  xmlConfigs: GcamXmlConfig[];
  hardwareInfo: ZoomHardwareInfo;
  isLiveCamera: boolean;
  micPermission?: MicPermissionState;
  onRequestMicPermission?: () => void;
  albumFolderName?: string | null;
  folderPickerSupported?: boolean;
  onConnectAlbumFolder?: () => void;
  onDisconnectAlbumFolder?: () => void;
  onChangeTab: (tab: StudioTab) => void;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  onVideoFormatChange: (resSize: VideoResSize, fps: VideoFps) => void;
  onImportLut: (lut: LutPreset) => void;
  onDeleteLut: (id: string) => void;
  onImportXml: (xml: GcamXmlConfig) => void;
  onDeleteXml: (id: string) => void;
  onOpenAbout: () => void;
  onNotify: (msg: string) => void;
  onRetryCamera: () => void;
  onCompareChange?: (holding: boolean) => void;
  onResetZoom?: () => void;
}

export const StudioDrawer: React.FC<StudioDrawerProps> = ({
  variant,
  open,
  activeTab,
  activeMode,
  detectedDeviceName,
  settings,
  luts,
  xmlConfigs,
  hardwareInfo,
  isLiveCamera,
  micPermission = 'unknown',
  onRequestMicPermission,
  albumFolderName = null,
  folderPickerSupported = false,
  onConnectAlbumFolder,
  onDisconnectAlbumFolder,
  onChangeTab,
  onClose,
  onUpdateSettings,
  onVideoFormatChange,
  onImportLut,
  onDeleteLut,
  onImportXml,
  onDeleteXml,
  onOpenAbout,
  onNotify,
  onRetryCamera,
  onCompareChange,
  onResetZoom,
}) => {
  const isVideo = isVideoCameraMode(activeMode);
  const t = getTexts(settings.language);
  const stabLabels = getStabilizerLabels(settings.language);
  const accent = ACCENT_THEMES[settings.accentTheme];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const xmlInputRef = useRef<HTMLInputElement | null>(null);

  const [newPresetName, setNewPresetName] = useState('');
  const [langQuery, setLangQuery] = useState('');
  const [isHoldingCompare, setIsHoldingCompare] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [infoSubTab, setInfoSubTab] = useState<'update' | 'about'>('update');
  const [showCubePaste, setShowCubePaste] = useState(false);
  const [cubePasteName, setCubePasteName] = useState('');
  const [cubePasteText, setCubePasteText] = useState('');
  const [showXmlPaste, setShowXmlPaste] = useState(false);
  const [xmlPasteName, setXmlPasteName] = useState('');
  const [xmlPasteText, setXmlPasteText] = useState('');
  const cubeInputId = `voidcam-cube-input-${variant}`;
  const xmlInputId = `voidcam-xml-input-${variant}`;
  const [zoomDraft, setZoomDraft] = useState<string[]>(() =>
    settings.customZoomPresets.map((n) => n.toString())
  );
  const [zoomSyncedKey, setZoomSyncedKey] = useState(
    settings.customZoomPresets.join(',')
  );

  const currentKey = settings.customZoomPresets.join(',');
  if (currentKey !== zoomSyncedKey) {
    setZoomSyncedKey(currentKey);
    setZoomDraft(settings.customZoomPresets.map((n) => n.toString()));
  }

  if (variant === 'sheet' && !open) return null;

  const readFileTextSafe = (file: File): Promise<string> => {
    if (typeof file.text === 'function') {
      return file.text().catch(
        () =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(reader.error || new Error('File read failed'));
            reader.readAsText(file);
          })
      );
    }
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error || new Error('File read failed'));
      reader.readAsText(file);
    });
  };

  const importCubeText = (rawText: string, fileName: string): boolean => {
    try {
      if (!rawText.trim()) throw new Error('File kosong');
      const cube = parseCubeLut(rawText, fileName || 'Custom_LUT.cube');
      const newLut: LutPreset = {
        id: `cube_${Date.now()}`,
        name: cube.title.slice(0, 24) || 'Custom LUT',
        category: 'cube',
        cssFilter: 'none',
        tone: deriveCubeApproxTone(cube),
        cubeData: cube,
        swatchGradient: buildCubeSwatchGradient(cube),
        createdAt: Date.now(),
      };
      onImportLut(newLut);
      onUpdateSettings({ activeLutId: newLut.id, lutIntensity: 100 });
      onNotify(`${t.lut.importedOk}: ${newLut.name}`);
      return true;
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      const msg = rawMsg.includes('1D')
        ? (settings.language === 'id' ? 'Hanya mendukung LUT 3D (.cube)' : 'Only 3D .cube LUTs are supported')
        : rawMsg.includes('kosong')
          ? (settings.language === 'id' ? 'Data .cube kosong / gagal dibaca' : 'Empty or unreadable .cube data')
          : t.lut.importedErr;
      onNotify(msg);
      return false;
    }
  };

  const importXmlText = (rawText: string, fileName: string): boolean => {
    try {
      if (!rawText.trim()) throw new Error('File kosong');
      const parsed = parseGcamXmlConfig(rawText, fileName || 'GCam_Config.xml');
      onImportXml(parsed);
      onUpdateSettings({ activeXmlId: parsed.id, xmlIntensity: 100 });
      onNotify(`${t.ui.xmlSaved}: ${parsed.name}`);
      return true;
    } catch {
      onNotify(
        settings.language === 'id'
          ? 'File / teks .xml GCam tidak valid'
          : 'Invalid / unreadable GCam .xml file'
      );
      return false;
    }
  };

  const handleCubeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const text = await readFileTextSafe(file);
      importCubeText(text, file.name);
    } catch {
      onNotify(t.lut.importedErr);
    } finally {
      inputEl.value = '';
    }
  };

  const handleXmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const text = await readFileTextSafe(file);
      importXmlText(text, file.name);
    } catch {
      onNotify(
        settings.language === 'id'
          ? 'File .xml GCam tidak valid / tidak terbaca'
          : 'Invalid / unreadable GCam .xml file'
      );
    } finally {
      inputEl.value = '';
    }
  };

  const handleSaveCustomPreset = () => {
    const name =
      newPresetName.trim() ||
      `Void Custom ${luts.filter((l) => l.category === 'custom').length + 1}`;
    const tone = settings.tone;
    const warmHex = tone.warmth > 0 ? '#d97706' : '#38bdf8';
    const newLut: LutPreset = {
      id: `custom_${Date.now()}`,
      name,
      category: 'custom',
      cssFilter: 'none',
      tone: { ...tone },
      swatchGradient: `linear-gradient(135deg, ${warmHex} 0%, #52525b 55%, #09090b 100%)`,
      createdAt: Date.now(),
    };
    onImportLut(newLut);
    onUpdateSettings({ activeLutId: newLut.id });
    setNewPresetName('');
    onNotify(`${t.lut.importedOk}: ${name}`);
  };

  const handleApplyZoomDraft = () => {
    const parsed = zoomDraft
      .map((s) => parseFloat(s.replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n >= 0.4 && n <= 20)
      .map((n) => Number(n.toFixed(1)));
    const uniqueSorted = Array.from(new Set(parsed)).sort((a, b) => a - b);
    const hasUltraWideCustom = uniqueSorted.some((z) => z < 1);
    if (uniqueSorted.length === 0) {
      onUpdateSettings({ customZoomPresets: DEFAULT_ZOOM_PRESETS });
      setZoomDraft(DEFAULT_ZOOM_PRESETS.map(String));
    } else {
      onUpdateSettings({
        customZoomPresets: uniqueSorted,
        // Automatically keep custom <1x presets visible when the user explicitly adds e.g. 0.5×
        ...(hasUltraWideCustom ? { autoHideUnsupportedUltraWide: false } : {}),
      });
      setZoomDraft(uniqueSorted.map(String));
    }
    onNotify(t.zoom.apply + ' OK');
  };

  const handleAddHalfZoom = () => {
    const hasHalf = zoomDraft.some((s) => {
      const v = parseFloat(s.replace(',', '.'));
      return Math.abs(v - 0.5) < 0.03;
    });
    if (!hasHalf) {
      const next = ['0.5', ...zoomDraft];
      setZoomDraft(next);
      const parsed = next
        .map((s) => parseFloat(s.replace(',', '.')))
        .filter((n) => Number.isFinite(n) && n >= 0.4 && n <= 20)
        .map((n) => Number(n.toFixed(1)));
      const uniqueSorted = Array.from(new Set(parsed)).sort((a, b) => a - b);
      onUpdateSettings({
        customZoomPresets: uniqueSorted,
        autoHideUnsupportedUltraWide: false,
      });
      onNotify('0.5× ditambahkan & aktif');
    } else {
      onUpdateSettings({ autoHideUnsupportedUltraWide: false });
      onNotify('0.5× sudah ada di preset');
    }
  };

  const handleRandomFilmLook = () => {
    const candidates = luts.filter((l) => l.id !== 'original');
    const picked =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : luts[0];
    const randInt = (min: number, max: number) =>
      Math.round(min + Math.random() * (max - min));
    onUpdateSettings({
      activeLutId: picked.id,
      lutIntensity: randInt(58, 96),
      halation: randInt(8, 38),
      fade: randInt(6, 28),
      tone: {
        ...DEFAULT_TONE,
        contrast: randInt(-6, 18),
        warmth: randInt(-14, 18),
        grain: randInt(6, 28),
        vignette: randInt(8, 30),
      },
    });
    onNotify(`Look: ${picked.name}`);
  };

  const handleResetLutAll = () => {
    onUpdateSettings({
      activeLutId: 'original',
      lutIntensity: 100,
      halation: 0,
      fade: 0,
      highlightDim: 0,
      sharpness: 0,
      tone: { ...DEFAULT_TONE },
    });
    onNotify(t.lut.resetLut);
  };

  const startCompare = () => {
    setIsHoldingCompare(true);
    onCompareChange?.(true);
  };
  const stopCompare = () => {
    setIsHoldingCompare(false);
    onCompareChange?.(false);
  };

  const activeLangMeta = getLanguageMeta(settings.language);
  const filteredLanguages = SUPPORTED_LANGUAGES.filter((l) => {
    const q = langQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      l.nativeName.toLowerCase().includes(q) ||
      l.englishName.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q)
    );
  });

  const tabs: { id: StudioTab; label: string; icon: React.ReactNode; dot?: boolean }[] = [
    { id: 'camera', label: t.tabs.camera, icon: <Camera className="h-4 w-4" /> },
    { id: 'lut', label: t.tabs.lut, icon: <Palette className="h-4 w-4" /> },
    { id: 'zoom', label: t.tabs.zoom, icon: <ZoomIn className="h-4 w-4" /> },
    { id: 'display', label: t.tabs.display, icon: <Sliders className="h-4 w-4" /> },
    { id: 'xml', label: t.tabs.xml, icon: <FileCode2 className="h-4 w-4" /> },
    { id: 'info', label: 'Info', icon: <Bell className="h-4 w-4" />, dot: true },
  ];

  const renderToggleRow = (
    label: string,
    checked: boolean,
    onToggle: () => void,
    hint?: string
  ) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="liquid-pill-btn flex min-h-[48px] w-full touch-manipulation items-center justify-between gap-3 border-b border-white/8 py-2.5 text-left"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-zinc-100">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-zinc-400">{hint}</div>}
      </div>
      <div
        className="relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150"
        style={{ backgroundColor: checked ? accent.hex : 'rgba(255,255,255,0.16)' }}
      >
        <div
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </div>
    </button>
  );

  const renderResetBtn = (onClick: () => void, label = t.ui.reset) => (
    <button
      type="button"
      onClick={onClick}
      className="liquid-pill-btn inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-white/[0.16] hover:text-white"
      title={label}
      aria-label={label}
    >
      <RotateCcw className="h-2.5 w-2.5 shrink-0" />
      <span>{label}</span>
    </button>
  );

  const handleResetAllCamera = () => {
    onUpdateSettings({
      aspectRatio: DEFAULT_SETTINGS.aspectRatio,
      photoResolution: DEFAULT_SETTINGS.photoResolution,
      flashMode: DEFAULT_SETTINGS.flashMode,
      timerSec: DEFAULT_SETTINGS.timerSec,
      liveDuration: DEFAULT_SETTINGS.liveDuration,
      stabilizerMode: DEFAULT_SETTINGS.stabilizerMode,
      eisEnabled: false,
      gyroEisEnabled: false,
      gridMode: DEFAULT_SETTINGS.gridMode,
      livePhoto: false,
      logProfile: false,
      hdrPlus: false,
      aiHdrBoost: false,
      iphone18Hdr: false,
      showLevel: false,
      shutterSound: DEFAULT_SETTINGS.shutterSound,
      volumeShutter: DEFAULT_SETTINGS.volumeShutter,
      showSideShutter: DEFAULT_SETTINGS.showSideShutter,
    });
    if (isVideo) {
      onVideoFormatChange(DEFAULT_SETTINGS.videoResSize, DEFAULT_SETTINGS.videoFps);
    }
    onNotify('Pengaturan kamera direset');
  };

  const handleResetAllZoom = () => {
    setZoomDraft(DEFAULT_ZOOM_PRESETS.map(String));
    onUpdateSettings({
      zoomSmoothness: DEFAULT_SETTINGS.zoomSmoothness,
      maxZoomLimit: DEFAULT_SETTINGS.maxZoomLimit,
      zoomGlideSpeed: DEFAULT_SETTINGS.zoomGlideSpeed,
      doubleTapResetZoom: DEFAULT_SETTINGS.doubleTapResetZoom,
      showFocalBar: DEFAULT_SETTINGS.showFocalBar,
      autoHideUnsupportedUltraWide: DEFAULT_SETTINGS.autoHideUnsupportedUltraWide,
      customZoomPresets: DEFAULT_ZOOM_PRESETS,
    });
    onResetZoom?.();
    onNotify('Pengaturan zoom direset');
  };

  const handleResetAllDisplay = () => {
    onUpdateSettings({
      accentTheme: DEFAULT_SETTINGS.accentTheme,
      glassOpacity: DEFAULT_SETTINGS.glassOpacity,
      glassBlur: DEFAULT_SETTINGS.glassBlur,
      viewfinderStyle: DEFAULT_SETTINGS.viewfinderStyle,
      showWatermark: false,
      customDeviceName: '',
      watermarkTemplate: DEFAULT_SETTINGS.watermarkTemplate,
      watermarkShowTime: DEFAULT_SETTINGS.watermarkShowTime,
      watermarkShowLocation: DEFAULT_SETTINGS.watermarkShowLocation,
      watermarkShowDay: DEFAULT_SETTINGS.watermarkShowDay,
      watermarkCustomLocation: '',
      watermarkGlassAlpha: DEFAULT_SETTINGS.watermarkGlassAlpha,
      liteMode: false,
      previewFpsCap: 'auto',
      reduceMotionEffects: false,
      language: DEFAULT_SETTINGS.language,
    });
    onNotify('Pengaturan tampilan direset');
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      onNotify(
        settings.language === 'id'
          ? 'GPS tidak tersedia di perangkat ini'
          : 'Geolocation unavailable on this device'
      );
      return;
    }
    setIsDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`;
        onUpdateSettings({
          watermarkShowLocation: true,
          watermarkCustomLocation: coords,
        });
        setIsDetectingGps(false);
        onNotify(
          settings.language === 'id'
            ? `Lokasi GPS aktif: ${coords}`
            : `GPS location set: ${coords}`
        );
      },
      () => {
        setIsDetectingGps(false);
        onNotify(
          settings.language === 'id'
            ? 'Izin GPS ditolak — isi lokasi manual'
            : 'GPS permission denied — enter location manually'
        );
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 }
    );
  };

  const content = (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold tracking-tight text-white">
            Voidcam Studio
          </span>
          <span className="text-xs text-zinc-400">· {t.developerName}</span>
        </div>
        {variant === 'sheet' && (
          <button
            type="button"
            onClick={onClose}
            className="liquid-glass flex h-9 w-9 items-center justify-center rounded-full text-zinc-200"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Liquid Glass Tab Rail (Kamera · LUT · Zoom · Tampilan) */}
      <div className="px-4 pb-3">
        <div className="liquid-glass-subtle flex items-center gap-1.5 overflow-x-auto scroll-smooth rounded-2xl p-1.5 snap-x snap-mandatory no-scrollbar">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className="liquid-pill-btn flex min-h-[38px] min-w-[92px] shrink-0 snap-center items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-[transform,background-color,color] duration-120 ease-out"
                style={
                  active
                    ? {
                        backgroundColor: accent.hex,
                        color: accent.onAccent,
                        boxShadow:
                          'inset 0 1px 1px rgba(255,255,255,0.55), 0 4px 14px rgba(0,0,0,0.32)',
                      }
                    : { color: '#e4e4e7', backgroundColor: 'rgba(255,255,255,0.04)' }
                }
              >
                <span className="relative flex items-center justify-center">
                  {tab.icon}
                  {tab.dot && !active && (
                    <span
                      className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: accent.hex }}
                    />
                  )}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Smooth Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain scroll-smooth touch-pan-y px-4 pb-8 no-scrollbar">
        {/* TAB 1: CAMERA */}
        {activeTab === 'camera' && (
          <div className="animate-menu-in space-y-5">
            <div className="flex items-center justify-between border-b border-white/8 pb-2">
              <span className="text-[11px] font-medium text-zinc-400">
                {isVideo ? t.ui.videoControls : t.ui.photoControls}
              </span>
              {renderResetBtn(handleResetAllCamera, t.ui.resetAll)}
            </div>
            {!isLiveCamera && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/12 p-3.5 text-xs text-amber-100">
                <p className="font-semibold text-white">{t.quick.noCamTitle}</p>
                <p className="mt-1 leading-relaxed text-amber-100/90">{t.quick.noCamDesc}</p>
                <button
                  type="button"
                  onClick={onRetryCamera}
                  className="liquid-pill-btn mt-3 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                >
                  {t.quick.enableCamera}
                </button>
              </div>
            )}

            {/* Aspect Ratio, Open Gate & XPan */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-300">
                <span>{t.settings.aspect}</span>
                {renderResetBtn(() =>
                  onUpdateSettings({ aspectRatio: DEFAULT_SETTINGS.aspectRatio })
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['open-gate', 'Open Gate'],
                  ['16:9', '16:9'],
                  ['4:3', '4:3'],
                  ['full', 'Full'],
                  ['1:1', '1:1'],
                  ['xpan', 'XPan 65:24'],
                ] as [AspectRatio, string][]).map(([r, label]) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onUpdateSettings({ aspectRatio: r })}
                    className="liquid-pill-btn font-mono-num min-h-[38px] rounded-xl text-xs font-semibold"
                    style={
                      settings.aspectRatio === r
                        ? { backgroundColor: accent.hex, color: accent.onAccent }
                        : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-400">
                {t.settings.openGateHint}
              </p>
            </div>

            {/* PHOTO-ONLY CONTROLS */}
            {!isVideo && (
              <>
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span>{t.settings.resolutionPhoto}</span>
                    {renderResetBtn(() =>
                      onUpdateSettings({ photoResolution: DEFAULT_SETTINGS.photoResolution })
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['12 MP', '24 MP', '48 MP'] as PhotoResolution[]).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => onUpdateSettings({ photoResolution: res })}
                        className="liquid-pill-btn font-mono-num min-h-[38px] rounded-xl text-xs font-semibold"
                        style={
                          settings.photoResolution === res
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span>{t.settings.flashMode}</span>
                    {renderResetBtn(() =>
                      onUpdateSettings({ flashMode: DEFAULT_SETTINGS.flashMode })
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['off', 'Off'],
                      ['auto', 'Auto'],
                      ['on', 'On'],
                      ['flash1', 'Live 1×'],
                      ['flash2', 'Live 2×'],
                      ['flash3', 'Live 3×'],
                    ] as [FlashMode, string][]).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onUpdateSettings({ flashMode: m })}
                        className="liquid-pill-btn font-mono-num min-h-[38px] rounded-xl text-xs font-semibold"
                        style={
                          settings.flashMode === m
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-400">
                    Flash memakai LED kamera asli agar layar tidak buram atau berkedip.
                  </p>
                  {/* Flash Brightness Control (10% - 100%) */}
                  {settings.flashMode !== 'off' && (
                    <div className="mt-3 rounded-2xl bg-white/[0.06] p-3">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">Kecerahan Flash</span>
                        <span className="font-mono-num font-semibold" style={{ color: accent.hex }}>
                          {settings.flashBrightness}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={settings.flashBrightness}
                        onChange={(e) =>
                          onUpdateSettings({ flashBrightness: Number(e.target.value) })
                        }
                        className="void-slider w-full"
                        aria-label="Kecerahan Flash"
                      />
                      <div className="mt-2 grid grid-cols-4 gap-1">
                        {([25, 50, 75, 100] as const).map((pct) => {
                          const active = settings.flashBrightness === pct;
                          return (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => onUpdateSettings({ flashBrightness: pct })}
                              className="liquid-pill-btn font-mono-num min-h-[30px] rounded-lg text-[10px] font-semibold"
                              style={
                                active
                                  ? { backgroundColor: accent.hex, color: accent.onAccent }
                                  : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                              }
                            >
                              {pct}%
                            </button>
                          );
                        })}
                      </div>

                      {/* Flash Speed Control (0.4x slow - 3.0x fast, saved permanently) */}
                      <div className="mt-3.5 border-t border-white/10 pt-3">
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                          <span className="font-medium text-white">Kecepatan Flash</span>
                          <span className="font-mono-num font-semibold" style={{ color: accent.hex }}>
                            {settings.flashSpeed.toFixed(1)}×{' '}
                            <span className="text-[10px] font-medium text-zinc-300">
                              {settings.flashSpeed <= 0.7
                                ? 'Lambat'
                                : settings.flashSpeed <= 1.25
                                  ? 'Normal'
                                  : settings.flashSpeed <= 2.2
                                    ? 'Cepat'
                                    : 'Kilat'}
                            </span>
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.4}
                          max={3.0}
                          step={0.1}
                          value={settings.flashSpeed}
                          onChange={(e) =>
                            onUpdateSettings({ flashSpeed: Number(e.target.value) })
                          }
                          className="void-slider w-full"
                          aria-label="Kecepatan Flash"
                        />
                        <div className="mt-2 grid grid-cols-4 gap-1">
                          {([
                            [0.5, 'Lambat'],
                            [1.0, 'Normal'],
                            [2.0, 'Cepat'],
                            [3.0, 'Kilat'],
                          ] as const).map(([spd, lbl]) => {
                            const active = Math.abs(settings.flashSpeed - spd) < 0.05;
                            return (
                              <button
                                key={spd}
                                type="button"
                                onClick={() => {
                                  onUpdateSettings({ flashSpeed: spd });
                                  onNotify(`Kecepatan flash: ${spd.toFixed(1)}× (${lbl})`);
                                }}
                                className="liquid-pill-btn min-h-[30px] rounded-lg text-[10px] font-semibold"
                                style={
                                  active
                                    ? { backgroundColor: accent.hex, color: accent.onAccent }
                                    : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                                }
                              >
                                {lbl}
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-1.5 text-[10px] text-zinc-400">
                          Tersimpan permanen walau aplikasi ditutup.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                      <span>{t.settings.timer}</span>
                      {renderResetBtn(() => onUpdateSettings({ timerSec: 0 }))}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([0, 3, 10] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => onUpdateSettings({ timerSec: sec })}
                          className="liquid-pill-btn font-mono-num min-h-[38px] rounded-lg text-xs font-semibold"
                          style={
                            settings.timerSec === sec
                              ? { backgroundColor: accent.hex, color: accent.onAccent }
                              : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                          }
                        >
                          {sec === 0 ? 'Off' : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                      <span>{t.settings.liveDuration}</span>
                      {renderResetBtn(() =>
                        onUpdateSettings({ liveDuration: DEFAULT_SETTINGS.liveDuration })
                      )}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {([2.0, 3.0, 4.0, 5.0, 6.0] as LiveDuration[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => onUpdateSettings({ liveDuration: d })}
                          className="liquid-pill-btn font-mono-num min-h-[38px] rounded-lg text-xs font-semibold"
                          style={
                            settings.liveDuration === d
                              ? { backgroundColor: accent.hex, color: accent.onAccent }
                              : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                          }
                        >
                          {d}s
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* VIDEO-ONLY CONTROLS */}
            {isVideo && (
              <>
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span>{t.settings.resolutionVideo}</span>
                    {renderResetBtn(() =>
                      onVideoFormatChange(DEFAULT_SETTINGS.videoResSize, settings.videoFps)
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['1080p', '2K', '4K', '8K'] as VideoResSize[]).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => onVideoFormatChange(res, settings.videoFps)}
                        className="liquid-pill-btn font-mono-num min-h-[38px] rounded-xl text-xs font-semibold"
                        style={
                          settings.videoResSize === res
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span>{t.settings.videoFps}</span>
                    {renderResetBtn(() =>
                      onVideoFormatChange(settings.videoResSize, DEFAULT_SETTINGS.videoFps)
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([24, 30, 60] as VideoFps[]).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => onVideoFormatChange(settings.videoResSize, fps)}
                        className="liquid-pill-btn font-mono-num min-h-[38px] rounded-xl text-xs font-semibold"
                        style={
                          settings.videoFps === fps
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {fps}p
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span>{t.settings.stabilizer}</span>
                    {renderResetBtn(() =>
                      onUpdateSettings({
                        stabilizerMode: 'off',
                        eisEnabled: false,
                        gyroEisEnabled: false,
                      })
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      'off',
                      'eis',
                      'super',
                      'gyro',
                      'horizon_lock',
                      'lock_360',
                    ] as StabilizerMode[]).map((sm) => (
                      <button
                        key={sm}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            stabilizerMode: sm,
                            eisEnabled: sm === 'eis' || sm === 'super',
                            gyroEisEnabled:
                              sm === 'gyro' || sm === 'horizon_lock' || sm === 'lock_360',
                          })
                        }
                        className="liquid-pill-btn min-h-[38px] rounded-xl px-1.5 text-[11px] font-semibold"
                        style={
                          settings.stabilizerMode === sm
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {stabLabels[sm]}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-400">
                    {t.settings.stabilizerHint}
                  </p>
                </div>
              </>
            )}

            {/* Grid */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                <span>{t.settings.grid}</span>
                {renderResetBtn(() => onUpdateSettings({ gridMode: 'off' }))}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {([
                  ['off', 'Off'],
                  ['thirds', '3×3'],
                  ['golden', 'Golden'],
                  ['crosshair', '+'],
                ] as [GridMode, string][]).map(([g, label]) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onUpdateSettings({ gridMode: g })}
                    className="liquid-pill-btn min-h-[38px] rounded-xl text-xs font-semibold"
                    style={
                      settings.gridMode === g
                        ? { backgroundColor: accent.hex, color: accent.onAccent }
                        : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-white/8 border-t border-white/8">
              {!isVideo &&
                renderToggleRow(t.ui.livePhoto30, settings.livePhoto, () => {
                  const next = !settings.livePhoto;
                  onUpdateSettings({ livePhoto: next, matchFrameLive: next });
                  onNotify(next ? 'Foto Live 30fps: Aktif' : 'Foto Live 30fps: Mati');
                })}
              {!isVideo &&
                renderToggleRow(
                  settings.language === 'id' ? 'Suara Foto Live' : 'Live Photo Audio',
                  settings.livePhotoSound,
                  () => {
                    const next = !settings.livePhotoSound;
                    onUpdateSettings({ livePhotoSound: next });
                    onNotify(
                      settings.language === 'id'
                        ? next
                          ? 'Suara Foto Live: Nyala'
                          : 'Suara Foto Live: Bisu'
                        : next
                          ? 'Live Photo Audio: ON'
                          : 'Live Photo Audio: Muted'
                    );
                  },
                  settings.language === 'id'
                    ? 'Rekam suara mikrofon saat mengambil Foto Live'
                    : 'Record microphone audio with Live Photos'
                )}
              {onRequestMicPermission && (
                <div className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-start gap-2.5">
                    {micPermission === 'granted' ? (
                      <Mic className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : micPermission === 'denied' ? (
                      <MicOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    ) : (
                      <Mic className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    )}
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {settings.language === 'id' ? 'Izin Mikrofon' : 'Microphone Permission'}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {micPermission === 'granted'
                          ? settings.language === 'id'
                            ? 'Aktif — video & Foto Live siap merekam suara'
                            : 'Granted — video & Live Photos ready with audio'
                          : micPermission === 'denied'
                            ? settings.language === 'id'
                              ? 'Ditolak — aktifkan di Pengaturan HP / browser'
                              : 'Denied — enable in device or browser settings'
                            : settings.language === 'id'
                              ? 'Wajib diizinkan agar suara terekam di APK & web'
                              : 'Required for audio recording in APK & web'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRequestMicPermission}
                    className="shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-transform active:scale-95"
                    style={
                      micPermission === 'granted'
                        ? {
                            backgroundColor: 'rgba(16,185,129,0.18)',
                            color: '#6ee7b7',
                          }
                        : {
                            backgroundColor: accent.hex,
                            color: accent.onAccent,
                          }
                    }
                  >
                    {micPermission === 'granted'
                      ? settings.language === 'id'
                        ? 'Aktif'
                        : 'Active'
                      : settings.language === 'id'
                        ? 'Izinkan'
                        : 'Allow'}
                  </button>
                </div>
              )}
              {renderToggleRow(
                settings.language === 'id'
                  ? 'Simpan Otomatis ke Galeri HP'
                  : 'Auto-Save to Device Gallery',
                settings.autoSaveToGallery,
                () => {
                  const next = !settings.autoSaveToGallery;
                  onUpdateSettings({ autoSaveToGallery: next });
                  onNotify(
                    settings.language === 'id'
                      ? next
                        ? 'Auto-simpan ke Galeri HP: Aktif'
                        : 'Auto-simpan ke Galeri HP: Mati'
                      : next
                        ? 'Auto-save to gallery: ON'
                        : 'Auto-save to gallery: OFF'
                  );
                },
                settings.language === 'id'
                  ? 'Otomatis simpan foto, Foto Live, dan video ke galeri HP / folder Voidcam'
                  : 'Automatically save photos, Live Photos, and videos to device gallery'
              )}
              {folderPickerSupported && onConnectAlbumFolder && (
                <div className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-start gap-2.5">
                    {albumFolderName ? (
                      <FolderCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <FolderPlus className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    )}
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {settings.language === 'id' ? 'Folder Album Voidcam' : 'Voidcam Album Folder'}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {albumFolderName
                          ? settings.language === 'id'
                            ? `Terhubung ke "${albumFolderName}" (simpan langsung)`
                            : `Connected to "${albumFolderName}"`
                          : settings.language === 'id'
                            ? 'Pilih folder DCIM/Voidcam agar langsung masuk album tanpa unduh manual'
                            : 'Pick a DCIM/Voidcam folder for direct album saving'}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onConnectAlbumFolder}
                      className="rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-transform active:scale-95"
                      style={{
                        backgroundColor: albumFolderName
                          ? 'rgba(16,185,129,0.18)'
                          : accent.hex,
                        color: albumFolderName ? '#6ee7b7' : accent.onAccent,
                      }}
                    >
                      {albumFolderName
                        ? settings.language === 'id'
                          ? 'Ganti'
                          : 'Change'
                        : settings.language === 'id'
                          ? 'Hubungkan'
                          : 'Connect'}
                    </button>
                    {albumFolderName && onDisconnectAlbumFolder && (
                      <button
                        type="button"
                        onClick={onDisconnectAlbumFolder}
                        className="rounded-xl bg-white/10 p-1.5 text-zinc-300 transition-transform active:scale-95"
                        title={settings.language === 'id' ? 'Putuskan folder' : 'Disconnect folder'}
                        aria-label="Disconnect album folder"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
              {renderToggleRow(t.ui.logAllCam, settings.logProfile, () =>
                onUpdateSettings({ logProfile: !settings.logProfile })
              )}
              {renderToggleRow('HDR+', settings.hdrPlus, () =>
                onUpdateSettings({ hdrPlus: !settings.hdrPlus })
              )}
              {renderToggleRow(
                t.lut.hdrBoost,
                settings.aiHdrBoost,
                () => onUpdateSettings({ aiHdrBoost: !settings.aiHdrBoost }),
                t.lut.hdrBoostHint
              )}
              {renderToggleRow(
                'HDR GCam iPhone 18',
                settings.iphone18Hdr,
                () => onUpdateSettings({ iphone18Hdr: !settings.iphone18Hdr }),
                settings.language === 'id'
                  ? 'Smart HDR ala iPhone 18 × GCam — highlight halus, bayangan jernih & tajam di semua kamera dan akhir Foto Live'
                  : 'iPhone 18 × GCam Smart HDR — silky highlights, clean shadows & crisp detail across all cameras and Live Photo finale'
              )}
              {renderToggleRow(t.settings.level, settings.showLevel, () =>
                onUpdateSettings({ showLevel: !settings.showLevel })
              )}
              {renderToggleRow(t.settings.shutterSound, settings.shutterSound, () =>
                onUpdateSettings({ shutterSound: !settings.shutterSound })
              )}
              {renderToggleRow(
                t.settings.volumeShutter,
                settings.volumeShutter,
                () => onUpdateSettings({ volumeShutter: !settings.volumeShutter }),
                t.settings.volumeShutterHint
              )}
              {renderToggleRow(
                'Tombol Volume di Samping Layar',
                settings.showSideShutter,
                () => onUpdateSettings({ showSideShutter: !settings.showSideShutter }),
                'Tampilkan atau sembunyikan tombol foto tipis di sisi kiri layar kapan saja'
              )}

              {/* 4 New Recommended Pro Camera Features */}
              <div className="mt-2 rounded-2xl border border-white/12 bg-white/[0.04] p-3 space-y-2.5">
                <div className="text-[11px] font-bold tracking-wide text-white">
                  Fitur Pro Baru
                </div>
                {renderToggleRow(
                  'Mirror Kamera Depan',
                  settings.mirrorSelfie,
                  () => onUpdateSettings({ mirrorSelfie: !settings.mirrorSelfie }),
                  'Balik hasil foto selfie seperti cermin atau biarkan asli'
                )}
                {renderToggleRow(
                  'Kunci Eksposur (AE Lock)',
                  settings.aeLock,
                  () => onUpdateSettings({ aeLock: !settings.aeLock }),
                  'Kunci kecerahan sensor agar tidak naik-turun saat kamera digeser'
                )}
                {renderToggleRow(
                  'Fokus Peaking',
                  settings.focusPeaking,
                  () => onUpdateSettings({ focusPeaking: !settings.focusPeaking }),
                  'Tandai garis tepi objek yang paling tajam dengan sorotan emas'
                )}
                <div className="pt-1">
                  <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-200">
                    <span>Burst Foto Cepat</span>
                    <span className="font-mono-num text-[11px]" style={{ color: accent.hex }}>
                      {settings.burstCount === 1 ? '1 foto' : `${settings.burstCount} foto beruntun`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      [1, 'Normal (1×)'],
                      [3, 'Burst 3×'],
                      [5, 'Burst 5×'],
                    ] as const).map(([count, label]) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdateSettings({ burstCount: count })}
                        className="liquid-pill-btn min-h-[36px] rounded-xl text-[11px] font-semibold"
                        style={
                          settings.burstCount === count
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LUT, HIGHLIGHT DIM & SHARPNESS */}
        {activeTab === 'lut' && (
          <div className="animate-menu-in space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-300">
                {t.lut.title}
              </span>
              <div className="flex items-center gap-1.5">
                {settings.activeLutId !== 'original' && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ activeLutId: 'original' });
                      onNotify('LUT dimatikan — kamera asli');
                    }}
                    className="liquid-pill-btn flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Matikan LUT
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCubePaste((v) => !v)}
                  className="liquid-pill-btn flex min-h-[38px] items-center rounded-xl bg-white/10 px-2.5 py-2 text-[11px] font-semibold text-zinc-100"
                >
                  Tempel
                </button>
                <label
                  htmlFor={cubeInputId}
                  className="liquid-pill-btn flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold select-none"
                  style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {t.lut.importCube}
                </label>
              </div>
              <input
                id={cubeInputId}
                ref={fileInputRef}
                type="file"
                onChange={handleCubeFile}
                className="sr-only"
              />
            </div>

            {showCubePaste && (
              <div className="space-y-2 rounded-2xl border border-white/15 bg-white/[0.06] p-3">
                <input
                  type="text"
                  value={cubePasteName}
                  onChange={(e) => setCubePasteName(e.target.value)}
                  placeholder="Nama LUT (opsional)"
                  className="w-full rounded-xl bg-black/35 px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none"
                />
                <textarea
                  value={cubePasteText}
                  onChange={(e) => setCubePasteText(e.target.value)}
                  placeholder="Tempel isi file .cube 3D di sini..."
                  rows={3}
                  className="w-full rounded-xl bg-black/35 px-3 py-2 font-mono text-[11px] text-white placeholder:text-zinc-500 outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCubePaste(false);
                      setCubePasteText('');
                    }}
                    className="rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-zinc-200"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (importCubeText(cubePasteText, `${cubePasteName.trim() || 'LUT_Paste'}.cube`)) {
                        setShowCubePaste(false);
                        setCubePasteText('');
                        setCubePasteName('');
                      }
                    }}
                    className="rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                    style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                  >
                    Pasang LUT
                  </button>
                </div>
              </div>
            )}

            {settings.activeLutId !== 'original' && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/[0.08] px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-zinc-300">LUT Aktif</div>
                  <div className="truncate text-xs font-bold text-white">
                    {luts.find((l) => l.id === settings.activeLutId)?.name || 'LUT'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ activeLutId: 'original' });
                    onNotify('LUT dimatikan — kembali ke asli');
                  }}
                  className="liquid-pill-btn shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  Matikan
                </button>
              </div>
            )}

            {/* Anti-Glare Highlight Dim & Real-time Sharpness */}
            <div className="space-y-3 rounded-2xl bg-white/[0.06] p-3.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-white">
                    <SunDim className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    {t.lut.highlightDim}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-zinc-200">
                      {settings.highlightDim}%
                    </span>
                    {renderResetBtn(() => onUpdateSettings({ highlightDim: 0 }))}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.highlightDim}
                  onChange={(e) =>
                    onUpdateSettings({ highlightDim: Number(e.target.value) })
                  }
                  className="void-slider w-full"
                />
                <div className="mt-2 flex items-center gap-1.5">
                  {[0, 25, 50, 75, 100].map((pct) => {
                    const active = settings.highlightDim === pct;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => onUpdateSettings({ highlightDim: pct })}
                        className="liquid-pill-btn font-mono-num flex-1 rounded-full py-1 text-[10px] font-semibold"
                        style={
                          active
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.08)', color: '#d4d4d8' }
                        }
                      >
                        {pct}%
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-white">
                    <Sparkles className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    {t.lut.sharpness}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-zinc-200">
                      {settings.sharpness}%
                    </span>
                    {renderResetBtn(() => onUpdateSettings({ sharpness: 0 }))}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.sharpness}
                  onChange={(e) =>
                    onUpdateSettings({ sharpness: Number(e.target.value) })
                  }
                  className="void-slider w-full"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-white">
                    <Flame className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    {t.lut.halation}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-zinc-200">
                      {settings.halation}%
                    </span>
                    {renderResetBtn(() => onUpdateSettings({ halation: 0 }))}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.halation}
                  onChange={(e) =>
                    onUpdateSettings({ halation: Number(e.target.value) })
                  }
                  className="void-slider w-full"
                />
                <p className="mt-1 text-[10px] text-zinc-400">{t.lut.halationHint}</p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-white">
                    <Layers className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    {t.lut.fade}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-zinc-200">
                      {settings.fade}%
                    </span>
                    {renderResetBtn(() => onUpdateSettings({ fade: 0 }))}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.fade}
                  onChange={(e) =>
                    onUpdateSettings({ fade: Number(e.target.value) })
                  }
                  className="void-slider w-full"
                />
                <p className="mt-1 text-[10px] text-zinc-400">{t.lut.fadeHint}</p>
              </div>
            </div>

            {/* Quick LUT Tools: Hold-to-Compare, Random Film Look & Reset LUT */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onPointerDown={startCompare}
                onPointerUp={stopCompare}
                onPointerLeave={stopCompare}
                onPointerCancel={stopCompare}
                className="liquid-pill-btn flex min-h-[38px] select-none items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-semibold"
                style={
                  isHoldingCompare
                    ? { backgroundColor: accent.hex, color: accent.onAccent }
                    : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#f4f4f5' }
                }
              >
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {isHoldingCompare ? t.lut.comparing : t.lut.compareHold}
                </span>
              </button>
              <button
                type="button"
                onClick={handleRandomFilmLook}
                className="liquid-pill-btn flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-white/[0.09] px-2 text-[11px] font-semibold text-zinc-100 hover:bg-white/[0.16]"
              >
                <Shuffle className="h-3.5 w-3.5 shrink-0" style={{ color: accent.hex }} />
                <span className="truncate">{t.lut.randomLook}</span>
              </button>
              <button
                type="button"
                onClick={handleResetLutAll}
                className="liquid-pill-btn flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-white/[0.09] px-2 text-[11px] font-semibold text-zinc-200 hover:bg-white/[0.16]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.lut.resetLut}</span>
              </button>
            </div>

            {/* LUT Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {luts.map((lut) => {
                const active = settings.activeLutId === lut.id;
                return (
                  <div
                    key={lut.id}
                    className="group relative overflow-hidden rounded-2xl border transition-all"
                    style={{
                      borderColor: active ? accent.hex : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (active && lut.id !== 'original') {
                          onUpdateSettings({ activeLutId: 'original' });
                          onNotify('LUT dimatikan — kamera asli');
                        } else {
                          onUpdateSettings({
                            activeLutId: lut.id,
                            ...(lut.id !== 'original' && settings.lutIntensity <= 0
                              ? { lutIntensity: 100 }
                              : {}),
                          });
                          onNotify(
                            lut.id === 'original'
                              ? 'LUT dimatikan — kamera asli'
                              : `LUT aktif: ${lut.name}`
                          );
                        }
                      }}
                      className="liquid-pill-btn flex w-full flex-col text-left"
                    >
                      <div
                        className="relative h-14 w-full"
                        style={{ background: lut.swatchGradient }}
                      >
                        {active && (
                          <span
                            className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full"
                            style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between bg-zinc-900/85 px-2.5 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-zinc-100">
                            {lut.name}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            {lut.category === 'cube'
                              ? `.cube ${lut.cubeData?.size || 33}³`
                              : lut.category === 'custom'
                                ? t.lut.custom
                                : t.lut.builtin}
                          </div>
                        </div>
                      </div>
                    </button>
                    {lut.category !== 'builtin' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLut(lut.id);
                          onNotify(t.lut.deletedOk);
                        }}
                        className="absolute top-1.5 left-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/75 text-rose-200 shadow-lg hover:bg-red-600 hover:text-white active:scale-95"
                        aria-label={`Delete ${lut.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Intensity */}
            <div className="border-t border-white/8 pt-4">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-zinc-200">{t.lut.intensity}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-zinc-300">
                    {settings.lutIntensity}%
                  </span>
                  {renderResetBtn(() => onUpdateSettings({ lutIntensity: 100 }))}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.lutIntensity}
                onChange={(e) =>
                  onUpdateSettings({ lutIntensity: Number(e.target.value) })
                }
                className="void-slider w-full"
              />
            </div>

            {/* Fine Tone Adjustments */}
            <div className="space-y-3 border-t border-white/8 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">
                  {t.lut.toneAdjust}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ tone: { ...DEFAULT_TONE } })}
                  className="flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  {t.lut.resetTone}
                </button>
              </div>

              {([
                ['exposure', t.lut.exposure, -2, 2, 0.1],
                ['contrast', t.lut.contrast, -50, 50, 1],
                ['saturation', t.lut.saturation, -100, 100, 1],
                ['warmth', t.lut.warmth, -50, 50, 1],
                ['tint', t.lut.tint, -50, 50, 1],
                ['vignette', t.lut.vignette, 0, 100, 1],
                ['grain', t.lut.grain, 0, 100, 1],
              ] as const).map(([key, label, min, max, step]) => (
                <div key={key}>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300">{label}</span>
                    <span className="font-mono-num text-zinc-100">
                      {key === 'exposure'
                        ? `${settings.tone[key] > 0 ? '+' : ''}${settings.tone[key].toFixed(1)}`
                        : settings.tone[key]}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={settings.tone[key]}
                    onChange={(e) =>
                      onUpdateSettings({
                        tone: {
                          ...settings.tone,
                          [key]: parseFloat(e.target.value),
                        },
                      })
                    }
                    className="void-slider w-full"
                  />
                </div>
              ))}

              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder={t.lut.presetNamePlaceholder}
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2 text-xs text-white placeholder-zinc-400 focus:border-white/35 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomPreset}
                  className="liquid-pill-btn rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap"
                >
                  {t.lut.saveCustom}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CUSTOM ZOOM & SMOOTHNESS */}
        {activeTab === 'zoom' && (
          <div className="animate-menu-in space-y-4">
            <div className="flex items-center justify-between border-b border-white/8 pb-2">
              <span className="text-[11px] font-medium text-zinc-400">
                {t.zoom.title}
              </span>
              {renderResetBtn(handleResetAllZoom, t.ui.resetAll)}
            </div>
            <p className="text-xs leading-relaxed text-zinc-300">
              {t.zoom.desc}
            </p>

            {/* Zoom Smoothness Slider */}
            <div className="space-y-3 rounded-2xl bg-white/[0.06] p-3.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-white">{t.zoom.smoothness}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-zinc-200">
                      {settings.zoomSmoothness}%
                    </span>
                    {renderResetBtn(() =>
                      onUpdateSettings({ zoomSmoothness: DEFAULT_SETTINGS.zoomSmoothness })
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={settings.zoomSmoothness}
                  onChange={(e) =>
                    onUpdateSettings({ zoomSmoothness: Number(e.target.value) })
                  }
                  className="void-slider w-full"
                />
                <p className="mt-1.5 text-[11px] text-zinc-400">
                  {t.zoom.smoothnessHint}
                </p>
              </div>

              {/* NEW FEATURE 1: Max Zoom Limit */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-zinc-200">
                  <span>{t.zoom.maxLimit}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-white">{settings.maxZoomLimit}×</span>
                    {renderResetBtn(() =>
                      onUpdateSettings({ maxZoomLimit: DEFAULT_SETTINGS.maxZoomLimit })
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {([5, 8, 10, 15, 20] as const).map((lim) => (
                    <button
                      key={lim}
                      type="button"
                      onClick={() => onUpdateSettings({ maxZoomLimit: lim })}
                      className="liquid-pill-btn font-mono-num min-h-[36px] rounded-xl text-xs font-semibold"
                      style={
                        settings.maxZoomLimit === lim
                          ? { backgroundColor: accent.hex, color: accent.onAccent }
                          : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                      }
                    >
                      {lim}×
                    </button>
                  ))}
                </div>
              </div>

              {/* NEW FEATURE 2: Preset Glide Speed */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-200">
                  <span>{t.zoom.glideSpeed}</span>
                  {renderResetBtn(() =>
                    onUpdateSettings({ zoomGlideSpeed: DEFAULT_SETTINGS.zoomGlideSpeed })
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['fast', t.zoom.glideFast],
                    ['smooth', t.zoom.glideSmooth],
                    ['cinema', t.zoom.glideCinema],
                  ] as const).map(([gs, label]) => (
                    <button
                      key={gs}
                      type="button"
                      onClick={() => onUpdateSettings({ zoomGlideSpeed: gs })}
                      className="liquid-pill-btn min-h-[36px] rounded-xl text-xs font-semibold"
                      style={
                        settings.zoomGlideSpeed === gs
                          ? { backgroundColor: accent.hex, color: accent.onAccent }
                          : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* NEW FEATURE 3: Double-Tap Reset 1x & Focal Length Bar (mm) + quick reset */}
              <div className="divide-y divide-white/8 border-t border-white/10 pt-1">
                {renderToggleRow(
                  t.zoom.doubleTapReset,
                  settings.doubleTapResetZoom,
                  () =>
                    onUpdateSettings({
                      doubleTapResetZoom: !settings.doubleTapResetZoom,
                    }),
                  t.zoom.doubleTapResetHint
                )}
                {renderToggleRow(
                  t.zoom.focalBar,
                  settings.showFocalBar,
                  () =>
                    onUpdateSettings({
                      showFocalBar: !settings.showFocalBar,
                    }),
                  t.zoom.focalBarHint
                )}
              </div>

              {onResetZoom && (
                <button
                  type="button"
                  onClick={onResetZoom}
                  className="liquid-pill-btn flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.09] text-xs font-semibold text-white hover:bg-white/[0.16]"
                >
                  <Crosshair className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                  {t.zoom.resetToOne}
                </button>
              )}
            </div>

            {/* Hardware detection summary */}
            <div className="rounded-2xl bg-white/[0.05] p-3.5 text-xs">
              <div className="mb-2 font-semibold text-zinc-100">
                {t.zoom.hardwareInfo}
              </div>
              <div className="space-y-1.5 text-zinc-300">
                <div className="flex justify-between">
                  <span>{t.zoom.sensorOutput}</span>
                  <span className="font-mono-num text-zinc-100">
                    {hardwareInfo.actualWidth > 0
                      ? `${hardwareInfo.actualWidth}×${hardwareInfo.actualHeight}${
                          hardwareInfo.actualFps > 0 ? ` · ${hardwareInfo.actualFps}p` : ''
                        }`
                      : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{t.zoom.rearLenses}</span>
                  <span className="font-mono-num text-zinc-100">
                    {hardwareInfo.rearCameraCount || 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{t.zoom.ultraWide}</span>
                  <span
                    className="font-medium"
                    style={{
                      color: hardwareInfo.hasUltraWideLens ? '#34d399' : '#a1a1aa',
                    }}
                  >
                    {hardwareInfo.hasUltraWideLens
                      ? t.zoom.supported
                      : t.zoom.notSupported}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{t.zoom.nativeZoom}</span>
                  <span className="font-mono-num text-zinc-100">
                    {hardwareInfo.hasNativeZoom
                      ? `${hardwareInfo.nativeMin.toFixed(1)}× – ${hardwareInfo.nativeMax.toFixed(1)}×`
                      : t.zoom.notSupported}
                  </span>
                </div>
              </div>
            </div>

            {renderToggleRow(
              t.zoom.hideUnsupported,
              settings.autoHideUnsupportedUltraWide,
              () =>
                onUpdateSettings({
                  autoHideUnsupportedUltraWide: !settings.autoHideUnsupportedUltraWide,
                }),
              t.zoom.hideUnsupportedHint
            )}

            {/* Editable preset rows */}
            <div className="space-y-2 pt-1">
              {zoomDraft.map((val, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={val}
                      onChange={(e) => {
                        const next = [...zoomDraft];
                        next[idx] = e.target.value;
                        setZoomDraft(next);
                      }}
                      className="font-mono-num min-h-[44px] w-full rounded-xl border border-white/15 bg-white/[0.08] px-3.5 pr-9 text-sm font-medium text-white focus:border-white/35 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 font-mono-num text-xs text-zinc-300">
                      ×
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (zoomDraft.length <= 1) return;
                      setZoomDraft(zoomDraft.filter((_, i) => i !== idx));
                    }}
                    disabled={zoomDraft.length <= 1}
                    className="liquid-pill-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-200 hover:bg-red-500/25 hover:text-red-200 disabled:opacity-30"
                    aria-label="Remove zoom preset"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={handleAddHalfZoom}
                className="liquid-pill-btn font-mono-num flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-white/14 px-2 text-xs font-semibold text-white hover:bg-white/22"
              >
                <Plus className="h-3.5 w-3.5" />
                0,5×
              </button>
              <button
                type="button"
                onClick={() => {
                  const last = parseFloat((zoomDraft[zoomDraft.length - 1] || '1').replace(',', '.')) || 1;
                  const nextVal = Math.min(settings.maxZoomLimit, Number((last + 1).toFixed(1)));
                  setZoomDraft([...zoomDraft, String(nextVal)]);
                }}
                className="liquid-pill-btn flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-white/12 px-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.zoom.add}
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomDraft(DEFAULT_ZOOM_PRESETS.map(String));
                  onUpdateSettings({ customZoomPresets: DEFAULT_ZOOM_PRESETS });
                }}
                className="liquid-pill-btn flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-white/[0.08] px-2 text-xs font-medium text-zinc-200 hover:bg-white/14"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="truncate">{t.zoom.reset}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleApplyZoomDraft}
              className="liquid-pill-btn min-h-[46px] w-full rounded-2xl text-sm font-semibold"
              style={{ backgroundColor: accent.hex, color: accent.onAccent }}
            >
              {t.zoom.apply}
            </button>
          </div>
        )}

        {/* TAB 4: DISPLAY, LIQUID GLASS SLIDERS & ABOUT */}
        {activeTab === 'display' && (
          <div className="animate-menu-in space-y-5">
            <div className="flex items-center justify-between border-b border-white/8 pb-2">
              <span className="text-[11px] font-medium text-zinc-400">
                {t.tabs.display}
              </span>
              {renderResetBtn(handleResetAllDisplay, t.ui.resetAll)}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                <span>{t.settings.accentTheme}</span>
                {renderResetBtn(() =>
                  onUpdateSettings({ accentTheme: DEFAULT_SETTINGS.accentTheme })
                )}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(ACCENT_THEMES) as AccentThemeId[]).map((id) => {
                  const theme = ACCENT_THEMES[id];
                  const active = settings.accentTheme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdateSettings({ accentTheme: id })}
                      className="liquid-pill-btn flex flex-col items-center gap-1.5 rounded-xl bg-white/[0.06] p-2 hover:bg-white/[0.12]"
                      style={
                        active ? { outline: `2px solid ${theme.hex}`, outlineOffset: '-2px' } : undefined
                      }
                      title={theme.name}
                    >
                      <span
                        className="h-6 w-6 rounded-full"
                        style={{ backgroundColor: theme.hex }}
                      />
                      <span className="max-w-full truncate text-[10px] text-zinc-200">
                        {id === 'purple'
                          ? t.ui.purple
                          : id === 'pink'
                            ? t.ui.pink
                            : theme.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dual Liquid Glass Sliders: Transparency + Blur Thickness */}
            <div className="space-y-3.5 rounded-2xl bg-white/[0.06] p-3.5">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="text-[11px] font-semibold text-zinc-200">
                  Liquid Glass
                </span>
                {renderResetBtn(() =>
                  onUpdateSettings({
                    glassOpacity: DEFAULT_SETTINGS.glassOpacity,
                    glassBlur: DEFAULT_SETTINGS.glassBlur,
                  })
                )}
              </div>

              {/* Instant Live Liquid Glass Preview Card */}
              <div className="relative overflow-hidden rounded-xl border border-white/15 p-3">
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(135deg, #f59e0b 0%, #ef4444 35%, #3b82f6 70%, #10b981 100%)',
                  }}
                />
                <div className="liquid-glass relative flex items-center justify-between rounded-full px-3.5 py-2 text-[11px] font-semibold text-white">
                  <span>Pratinjau Kaca</span>
                  <span className="font-mono-num">
                    {Math.round(settings.glassOpacity * 100)}% · {settings.glassBlur}px
                  </span>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-white">
                    {t.settings.glassOpacity}
                  </span>
                  <span className="font-mono-num text-zinc-200">
                    {Math.round(settings.glassOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.04}
                  max={0.88}
                  step={0.02}
                  value={settings.glassOpacity}
                  onChange={(e) =>
                    onUpdateSettings({ glassOpacity: parseFloat(e.target.value) })
                  }
                  className="void-slider w-full"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-white">
                    {t.settings.glassBlur}
                  </span>
                  <span className="font-mono-num text-zinc-200">
                    {settings.glassBlur}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  step={2}
                  value={settings.glassBlur}
                  onChange={(e) =>
                    onUpdateSettings({ glassBlur: Number(e.target.value) })
                  }
                  className="void-slider w-full"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-300">
                <span>{t.settings.viewfinderStyle}</span>
                {renderResetBtn(() =>
                  onUpdateSettings({ viewfinderStyle: DEFAULT_SETTINGS.viewfinderStyle })
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['minimal', 'Minimal'],
                  ['pro', 'Pro Optical'],
                  ['cinema', 'Cinema'],
                ] as const).map(([style, label]) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onUpdateSettings({ viewfinderStyle: style })}
                    className="liquid-pill-btn min-h-[40px] rounded-xl text-xs font-semibold"
                    style={
                      settings.viewfinderStyle === style
                        ? { backgroundColor: accent.hex, color: accent.onAccent }
                        : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Watermark Voidcam + 7 Liquid Glass Templates */}
            <div className="space-y-3 rounded-2xl bg-white/[0.06] p-3.5">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="text-[11px] font-semibold text-zinc-200">
                  Watermark · 7 Template
                </span>
                {renderResetBtn(() =>
                  onUpdateSettings({
                    showWatermark: false,
                    customDeviceName: '',
                    watermarkTemplate: DEFAULT_SETTINGS.watermarkTemplate,
                    watermarkShowTime: DEFAULT_SETTINGS.watermarkShowTime,
                    watermarkShowLocation: DEFAULT_SETTINGS.watermarkShowLocation,
                    watermarkShowDay: DEFAULT_SETTINGS.watermarkShowDay,
                    watermarkCustomLocation: '',
                    watermarkGlassAlpha: DEFAULT_SETTINGS.watermarkGlassAlpha,
                  })
                )}
              </div>
              {renderToggleRow(
                t.settings.watermark,
                settings.showWatermark,
                () => onUpdateSettings({ showWatermark: !settings.showWatermark }),
                t.settings.watermarkHint
              )}
              {settings.showWatermark && (() => {
                const now = new Date();
                const previewDevice = settings.customDeviceName.trim() || detectedDeviceName;
                const previewMeta: string[] = [];
                if (settings.watermarkShowDay) {
                  try {
                    previewMeta.push(
                      now.toLocaleDateString(settings.language || 'id-ID', {
                        weekday: 'short',
                        day: '2-digit',
                        month: 'short',
                      })
                    );
                  } catch {
                    previewMeta.push(
                      now.toLocaleDateString('en-US', {
                        weekday: 'short',
                        day: '2-digit',
                        month: 'short',
                      })
                    );
                  }
                }
                if (settings.watermarkShowTime) {
                  previewMeta.push(
                    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
                  );
                }
                if (settings.watermarkShowLocation && settings.watermarkCustomLocation.trim()) {
                  previewMeta.push(settings.watermarkCustomLocation.trim());
                }
                const previewMetaLine = previewMeta.join(' · ');
                const tpl = settings.watermarkTemplate || 'liquid_glass';
                const glassA = Math.min(0.72, Math.max(0.12, settings.watermarkGlassAlpha ?? 0.28));
                const previewScale = Math.max(0.55, Math.min(1.45, (settings.watermarkScale || 100) / 100));

                return (
                  <div className="space-y-3 pt-1">
                    {/* Compact Live Template Preview */}
                    <div className="relative flex min-h-[104px] flex-col items-center justify-end overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br from-slate-800 via-zinc-900 to-purple-950/60 p-2.5">
                      <div
                        className="transition-all duration-150 ease-out"
                        style={{
                          width: previewScale > 1 ? `${(100 / previewScale).toFixed(2)}%` : '100%',
                          transform: `scale(${previewScale})`,
                          transformOrigin: 'center bottom',
                        }}
                      >
                      {tpl === 'polaroid' || tpl === 'leica_bar' ? (
                        <div className="space-y-1.5">
                          <div className="h-9 rounded-md bg-gradient-to-r from-sky-900/50 via-zinc-700/40 to-amber-700/40" />
                          <div
                            className={`flex items-center justify-between rounded-md px-2.5 py-2 ${
                              tpl === 'polaroid' ? 'bg-stone-100 text-zinc-900' : 'bg-zinc-950 text-white'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 text-[10px] font-bold tracking-wide">
                                <span>VOIDCAM</span>
                                <span
                                  className="inline-block h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: accent.hex }}
                                />
                              </div>
                              <div className="truncate text-[9px] opacity-70">
                                {previewDevice}
                              </div>
                            </div>
                            <div className="text-right font-mono-num">
                              <div className="text-[9px] font-semibold">24mm · 1.0×</div>
                              {previewMetaLine && (
                                <div className="max-w-[125px] truncate text-[8px] opacity-70">
                                  {previewMetaLine}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : tpl === 'dual_glass' ? (
                        <div className="flex h-16 items-end justify-between gap-2">
                          <div
                            className="rounded-lg border border-white/35 px-2 py-1 backdrop-blur-sm"
                            style={{ backgroundColor: `rgba(18,22,32,${glassA + 0.14})` }}
                          >
                            <div className="text-[10px] font-bold text-white">VOIDCAM</div>
                            <div className="max-w-[100px] truncate text-[8.5px] text-zinc-200">
                              {previewDevice}
                            </div>
                          </div>
                          <div
                            className="rounded-lg border border-white/35 px-2 py-1 text-right font-mono-num backdrop-blur-sm"
                            style={{ backgroundColor: `rgba(18,22,32,${glassA + 0.14})` }}
                          >
                            <div className="text-[9px] font-semibold text-white">24mm · 1.0×</div>
                            {previewMetaLine && (
                              <div className="max-w-[105px] truncate text-[8px] text-zinc-200">
                                {previewMetaLine}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : tpl === 'film_stamp' ? (
                        <div className="flex h-16 items-end justify-between">
                          <div className="text-[9px] font-semibold text-white/80">
                            VOIDCAM · <span className="font-normal opacity-80">{previewDevice}</span>
                          </div>
                          <div className="text-right font-mono-num text-[10px] font-bold tracking-wider text-amber-400">
                            {previewMetaLine || '24mm · 1.0×'}
                          </div>
                        </div>
                      ) : tpl === 'minimal_corner' ? (
                        <div className="flex h-16 flex-col items-end justify-end text-right">
                          <div className="text-[10px] font-bold tracking-wide text-white">
                            VOIDCAM <span style={{ color: accent.hex }}>•</span> {previewDevice}
                          </div>
                          <div className="font-mono-num text-[8.5px] text-zinc-200/85">
                            24mm · 1.0×{previewMetaLine ? ` · ${previewMetaLine}` : ''}
                          </div>
                        </div>
                      ) : tpl === 'editorial' ? (
                        <div className="flex h-16 items-end">
                          <div className="flex w-full items-center justify-between border-t border-white/40 pt-1.5">
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold tracking-widest text-white">
                                VOIDCAM
                              </div>
                              <div className="truncate text-[8.5px] text-zinc-200/80">
                                {previewDevice}
                              </div>
                            </div>
                            <div className="text-right font-mono-num">
                              <div className="text-[9px] font-semibold text-white">24mm · 1.0×</div>
                              {previewMetaLine && (
                                <div className="max-w-[120px] truncate text-[8px] text-zinc-300">
                                  {previewMetaLine}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-16 items-end">
                          <div
                            className="flex w-full items-center justify-between rounded-xl border border-white/40 px-2.5 py-1.5 backdrop-blur-sm"
                            style={{
                              background: `linear-gradient(180deg, rgba(255,255,255,${Math.min(0.4, glassA * 0.78)}), rgba(12,14,22,${Math.min(0.75, glassA + 0.2)}))`,
                            }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 text-[10px] font-bold text-white">
                                <span>VOIDCAM</span>
                                <span
                                  className="inline-block h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: accent.hex }}
                                />
                              </div>
                              <div className="max-w-[110px] truncate text-[8.5px] text-zinc-200/85">
                                {previewDevice}
                              </div>
                            </div>
                            <div className="text-right font-mono-num">
                              <div className="text-[9px] font-semibold text-white">24mm · 1.0×</div>
                              {previewMetaLine && (
                                <div className="max-w-[120px] truncate text-[8px] text-zinc-200/80">
                                  {previewMetaLine}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                      </div>
                    </div>

                    {/* 7 Template Selector Grid */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-medium text-zinc-300">
                        Template Watermark
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {WATERMARK_TEMPLATES.map((item) => {
                          const active = tpl === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onUpdateSettings({ watermarkTemplate: item.id })}
                              className="liquid-pill-btn min-h-[36px] rounded-xl px-1.5 text-[10px] font-semibold"
                              style={
                                active
                                  ? { backgroundColor: accent.hex, color: accent.onAccent }
                                  : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                              }
                              title={item.label}
                            >
                              {item.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Watermark Size Control (50% - 200%) */}
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-300">
                        <span>Ukuran Watermark</span>
                        <span className="font-mono-num font-semibold" style={{ color: accent.hex }}>
                          {settings.watermarkScale}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={200}
                        step={5}
                        value={settings.watermarkScale}
                        onChange={(e) =>
                          onUpdateSettings({ watermarkScale: Number(e.target.value) })
                        }
                        className="void-slider w-full"
                        aria-label="Ukuran Watermark"
                      />
                      <div className="mt-1.5 grid grid-cols-5 gap-1">
                        {([70, 100, 130, 160, 200] as const).map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => onUpdateSettings({ watermarkScale: pct })}
                            className="liquid-pill-btn font-mono-num min-h-[30px] rounded-lg text-[10px] font-semibold"
                            style={
                              settings.watermarkScale === pct
                                ? { backgroundColor: accent.hex, color: accent.onAccent }
                                : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                            }
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Liquid Glass Watermark Opacity (for Liquid Glass & Dual Glass templates) */}
                    {(tpl === 'liquid_glass' || tpl === 'dual_glass') && (
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-300">
                          <span>Transparansi Liquid Glass</span>
                          <span className="font-mono-num text-white">
                            {Math.round(glassA * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.12}
                          max={0.72}
                          step={0.02}
                          value={glassA}
                          onChange={(e) =>
                            onUpdateSettings({ watermarkGlassAlpha: Number(e.target.value) })
                          }
                          className="w-full accent-white"
                        />
                      </div>
                    )}

                    {/* Multi-select Fields: Jam, Lokasi, Hari */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-medium text-zinc-300">
                        Info Watermark (bisa pilih lebih dari 1)
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ watermarkShowTime: !settings.watermarkShowTime })
                          }
                          className="liquid-pill-btn flex min-h-[38px] items-center justify-center gap-1 rounded-xl text-[11px] font-semibold"
                          style={
                            settings.watermarkShowTime
                              ? { backgroundColor: accent.hex, color: accent.onAccent }
                              : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                          }
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Jam
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              watermarkShowLocation: !settings.watermarkShowLocation,
                            })
                          }
                          className="liquid-pill-btn flex min-h-[38px] items-center justify-center gap-1 rounded-xl text-[11px] font-semibold"
                          style={
                            settings.watermarkShowLocation
                              ? { backgroundColor: accent.hex, color: accent.onAccent }
                              : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                          }
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Lokasi
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ watermarkShowDay: !settings.watermarkShowDay })
                          }
                          className="liquid-pill-btn flex min-h-[38px] items-center justify-center gap-1 rounded-xl text-[11px] font-semibold"
                          style={
                            settings.watermarkShowDay
                              ? { backgroundColor: accent.hex, color: accent.onAccent }
                              : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                          }
                        >
                          <Calendar className="h-3.5 w-3.5" />
                          Hari
                        </button>
                      </div>
                    </div>

                    {/* Device Name Input */}
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                        {t.settings.deviceNameLabel}
                      </label>
                      <input
                        type="text"
                        value={settings.customDeviceName}
                        onChange={(e) =>
                          onUpdateSettings({ customDeviceName: e.target.value })
                        }
                        placeholder={detectedDeviceName}
                        className="min-h-[40px] w-full rounded-xl border border-white/15 bg-white/[0.08] px-3 text-xs text-white placeholder-zinc-400 focus:border-white/35 focus:outline-none"
                      />
                    </div>

                    {/* Optional Location Input + Real GPS Detect */}
                    {settings.watermarkShowLocation && (
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                          Lokasi / Kota
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={settings.watermarkCustomLocation}
                            onChange={(e) =>
                              onUpdateSettings({ watermarkCustomLocation: e.target.value })
                            }
                            placeholder="Contoh: Jakarta Selatan"
                            className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-xs text-white placeholder-zinc-400 focus:border-white/35 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleDetectLocation}
                            disabled={isDetectingGps}
                            className="liquid-pill-btn flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-white/12 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20 disabled:opacity-50"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            {isDetectingGps ? '...' : 'GPS'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Searchable 50-Language Picker */}
            <div className="space-y-2.5 rounded-2xl bg-white/[0.06] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-200">
                <span>{t.settings.language}</span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono-num text-[10px] text-zinc-100">
                    {activeLangMeta.flag} {activeLangMeta.code.toUpperCase()}
                  </span>
                  {renderResetBtn(() => {
                    setLangQuery('');
                    onUpdateSettings({ language: DEFAULT_SETTINGS.language });
                  })}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={langQuery}
                  onChange={(e) => setLangQuery(e.target.value)}
                  placeholder={t.settings.searchLanguage}
                  className="min-h-[38px] w-full rounded-xl border border-white/15 bg-black/30 pr-3 pl-9 text-xs text-white placeholder-zinc-400 focus:border-white/35 focus:outline-none"
                />
              </div>

              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 no-scrollbar">
                {filteredLanguages.map((lang) => {
                  const active = settings.language === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => onUpdateSettings({ language: lang.code })}
                      className="liquid-pill-btn flex min-h-[40px] items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px]"
                      style={
                        active
                          ? { backgroundColor: accent.hex, color: accent.onAccent }
                          : { backgroundColor: 'rgba(255,255,255,0.08)', color: '#e4e4e7' }
                      }
                    >
                      <span className="text-sm leading-none">{lang.flag}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold leading-tight">
                          {lang.nativeName}
                        </div>
                        <div
                          className="truncate text-[9px] leading-tight opacity-75"
                        >
                          {lang.englishName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Performa: Mode Ringan + Kamera Langsung + Respon Gerak Cepat + Kualitas Pratinjau + Target FPS + Hemat Efek */}
            <div className="space-y-3 rounded-2xl bg-white/[0.06] p-3.5">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                  <Gauge className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                  {t.ui.performance}
                </span>
                {renderResetBtn(() =>
                  onUpdateSettings({
                    liteMode: false,
                    directPreview: true,
                    snappyMotion: true,
                    previewQuality: 'auto',
                    previewFpsCap: 'auto',
                    reduceMotionEffects: false,
                  })
                )}
              </div>

              {renderToggleRow(
                t.settings.liteMode,
                settings.liteMode,
                () => {
                  const next = !settings.liteMode;
                  onUpdateSettings({ liteMode: next });
                  onNotify(
                    next
                      ? 'Mode Ringan aktif — kamera & menu lebih ngebut'
                      : 'Mode Ringan dimatikan — kualitas penuh'
                  );
                },
                t.settings.liteModeHint
              )}

              {renderToggleRow(
                'Kamera Langsung (Ultra Responsif)',
                Boolean(settings.directPreview ?? true),
                () => {
                  const next = !(settings.directPreview ?? true);
                  onUpdateSettings({ directPreview: next });
                  onNotify(
                    next
                      ? 'Kamera Langsung aktif — 0ms lag tanpa filter'
                      : 'Kamera selalu lewat shader WebGL'
                  );
                },
                'Tampilkan umpan kamera asli tanpa delay saat tidak memakai filter/LUT/bokeh'
              )}

              {renderToggleRow(
                'Respon Gerak Cepat (Anti-Ngambang)',
                Boolean(settings.snappyMotion ?? true),
                () => {
                  const next = !(settings.snappyMotion ?? true);
                  onUpdateSettings({ snappyMotion: next });
                  onNotify(
                    next
                      ? 'Gerak kamera lebih instan & tajam'
                      : 'Gerak kamera lebih halus (sinematik)'
                  );
                },
                'Kurangi efek terlalu smooth/terlambat saat menggeser kamera atau zoom'
              )}

              {/* Kualitas Pratinjau (resolusi layar live, hasil foto/video tetap tajam) */}
              <div className="border-b border-white/8 pb-3">
                <div className="mb-1 text-xs font-medium text-zinc-100">
                  Kualitas Pratinjau
                </div>
                <div className="mb-2 text-[11px] text-zinc-400">
                  Pilih ukuran pratinjau live (hasil jepretan tetap tajam penuh)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['hemat', 'Hemat'],
                    ['auto', 'Auto'],
                    ['tajam', 'Tajam'],
                  ] as const).map(([q, label]) => {
                    const active = (settings.previewQuality ?? 'auto') === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ previewQuality: q });
                          onNotify(`Kualitas Pratinjau: ${label}`);
                        }}
                        className="liquid-pill-btn min-h-[38px] rounded-xl text-xs font-semibold"
                        style={
                          active
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Target Frame Rate Preview */}
              <div className="border-b border-white/8 pb-3">
                <div className="mb-1 text-xs font-medium text-zinc-100">
                  Target FPS Preview
                </div>
                <div className="mb-2 text-[11px] text-zinc-400">
                  Batasi frame rate pratinjau agar suhu stabil &amp; baterai lebih hemat
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['auto', 'Auto'],
                    [30, '30p'],
                    [24, '24p'],
                  ] as [PreviewFpsCap, string][]).map(([cap, label]) => {
                    const active = (settings.previewFpsCap ?? 'auto') === cap;
                    return (
                      <button
                        key={String(cap)}
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ previewFpsCap: cap });
                          onNotify(`Target FPS Preview: ${label}`);
                        }}
                        className="liquid-pill-btn font-mono-num min-h-[38px] rounded-xl text-xs font-semibold"
                        style={
                          active
                            ? { backgroundColor: accent.hex, color: accent.onAccent }
                            : { backgroundColor: 'rgba(255,255,255,0.09)', color: '#e4e4e7' }
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode Hemat Animasi & Efek */}
              {renderToggleRow(
                'Mode Hemat Animasi & Efek',
                Boolean(settings.reduceMotionEffects),
                () => {
                  const next = !settings.reduceMotionEffects;
                  onUpdateSettings({ reduceMotionEffects: next });
                  onNotify(
                    next
                      ? 'Efek berat & animasi dimatikan — lebih ringan'
                      : 'Animasi & efek penuh diaktifkan'
                  );
                },
                'Matikan bayangan berat, transisi & histogram live untuk anti-lag maksimal'
              )}
            </div>

            {/* Install as App (PWA / Home Screen) Card */}
            <div className="border-t border-white/8 pt-4">
              <PWAInstallButton
                variant="card"
                accentHex={accent.hex}
                accentText={accent.onAccent}
              />
            </div>

            {/* Developer Credit Card */}
            <div className="border-t border-white/8 pt-4">
              <button
                type="button"
                onClick={onOpenAbout}
                className="liquid-pill-btn flex w-full items-center justify-between rounded-2xl bg-white/[0.06] p-3.5 text-left hover:bg-white/[0.12]"
              >
                <div className="flex items-center gap-3">
                  <img
                    src="/app-icon.png"
                    alt="Voidcam"
                    className="h-10 w-10 rounded-xl object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {t.settings.about}
                    </div>
                    <div className="text-xs text-zinc-300">
                      {t.developerLabel}: <span className="text-white">{t.developerName}</span>
                    </div>
                  </div>
                </div>
                <Info className="h-4 w-4 text-zinc-300" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 5: XML (GCAM CONFIGS) — Permanently saved & stacks live with LUT! */}
        {activeTab === 'xml' && (
          <div className="animate-menu-in space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-2">
              <span className="text-[11px] font-medium text-zinc-400">
                {t.ui.xmlTitle}
              </span>
              {renderResetBtn(() => {
                onUpdateSettings({ activeXmlId: null, xmlIntensity: 100 });
                onNotify(t.ui.xmlOff);
              }, t.ui.xmlOff)}
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs leading-relaxed text-zinc-300">
                {t.ui.xmlTitle} · <span className="font-semibold text-white">LUT + XML</span>
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowXmlPaste((v) => !v)}
                  className="liquid-pill-btn flex min-h-[38px] items-center rounded-xl bg-white/10 px-2.5 py-2 text-[11px] font-semibold text-zinc-100"
                >
                  Tempel
                </button>
                <label
                  htmlFor={xmlInputId}
                  className="liquid-pill-btn flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap select-none"
                  style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {t.ui.xmlImport}
                </label>
              </div>
              <input
                id={xmlInputId}
                ref={xmlInputRef}
                type="file"
                onChange={handleXmlFile}
                className="sr-only"
              />
            </div>

            {showXmlPaste && (
              <div className="space-y-2 rounded-2xl border border-white/15 bg-white/[0.06] p-3">
                <input
                  type="text"
                  value={xmlPasteName}
                  onChange={(e) => setXmlPasteName(e.target.value)}
                  placeholder="Nama XML (opsional, misal LMC Leica)"
                  className="w-full rounded-xl bg-black/35 px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none"
                />
                <textarea
                  value={xmlPasteText}
                  onChange={(e) => setXmlPasteText(e.target.value)}
                  placeholder="Tempel isi file .xml GCam di sini..."
                  rows={3}
                  className="w-full rounded-xl bg-black/35 px-3 py-2 font-mono text-[11px] text-white placeholder:text-zinc-500 outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowXmlPaste(false);
                      setXmlPasteText('');
                    }}
                    className="rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-zinc-200"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (importXmlText(xmlPasteText, `${xmlPasteName.trim() || 'GCam_Paste'}.xml`)) {
                        setShowXmlPaste(false);
                        setXmlPasteText('');
                        setXmlPasteName('');
                      }
                    }}
                    className="rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                    style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                  >
                    Pasang XML
                  </button>
                </div>
              </div>
            )}

            {/* Active Stack Status (LUT + XML together!) */}
            <div className="rounded-2xl bg-white/[0.06] p-3 text-xs">
              <div className="mb-1.5 font-semibold text-zinc-100">
                {t.ui.xmlStackStatus}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span
                  className="rounded-full px-2.5 py-0.5 font-semibold"
                  style={
                    settings.activeXmlId
                      ? { backgroundColor: accent.hex, color: accent.onAccent }
                      : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#d4d4d8' }
                  }
                >
                  XML: {xmlConfigs.find((x) => x.id === settings.activeXmlId)?.name || 'Mati'}
                </span>
                <span className="text-zinc-400">+</span>
                <span
                  className="rounded-full px-2.5 py-0.5 font-semibold"
                  style={
                    settings.activeLutId !== 'original'
                      ? { backgroundColor: 'rgba(255,255,255,0.22)', color: '#ffffff' }
                      : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#d4d4d8' }
                  }
                >
                  LUT: {luts.find((l) => l.id === settings.activeLutId)?.name || 'Original'}
                </span>
              </div>
              {!settings.activeXmlId && settings.activeLutId === 'original' && (
                <p className="mt-1.5 text-[10px] text-zinc-400">
                  Keduanya mati — kamera kembali ke bawaan asli.
                </p>
              )}
            </div>

            {/* XML Intensity Slider */}
            <div className="rounded-2xl bg-white/[0.06] p-3.5">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-white">{t.ui.xmlStrength}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-zinc-200">
                    {settings.xmlIntensity}%
                  </span>
                  {renderResetBtn(() => onUpdateSettings({ xmlIntensity: 100 }))}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.xmlIntensity}
                onChange={(e) =>
                  onUpdateSettings({ xmlIntensity: Number(e.target.value) })
                }
                className="void-slider w-full"
              />
            </div>

            {/* Saved XML Library */}
            {xmlConfigs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-8 text-center text-xs text-zinc-400">
                <FileCode2 className="mx-auto mb-2 h-7 w-7 opacity-60" />
                <p className="font-medium text-zinc-200">{t.ui.xmlEmpty}</p>
                <p className="mt-1 text-[11px]">
                  Tekan <strong>Impor .xml</strong> untuk menambahkan config GCam / LMC / BSG. XML &amp; LUT yang aktif akan otomatis terpakai lagi saat aplikasi dibuka kembali.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {xmlConfigs.map((xml) => {
                  const active = settings.activeXmlId === xml.id;
                  return (
                    <div
                      key={xml.id}
                      className="overflow-hidden rounded-2xl border transition-colors"
                      style={{
                        borderColor: active ? accent.hex : 'rgba(255,255,255,0.14)',
                        backgroundColor: 'rgba(255,255,255,0.05)',
                      }}
                    >
                      <div className="flex items-center gap-3 p-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow"
                          style={{ background: xml.swatchGradient }}
                        >
                          <FileCode2 className="h-5 w-5" />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextId = active ? null : xml.id;
                            onUpdateSettings({
                              activeXmlId: nextId,
                              ...(nextId && settings.xmlIntensity <= 0
                                ? { xmlIntensity: 100 }
                                : {}),
                            });
                            onNotify(
                              nextId ? `XML aktif: ${xml.name}` : 'XML dimatikan'
                            );
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-white">
                              {xml.name}
                            </span>
                            {active && (
                              <span
                                className="rounded-full px-1.5 py-0.5 text-[9px] font-bold"
                                style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                              >
                                AKTIF
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] text-zinc-400">
                            {xml.params.profileHint} · {xml.params.detectedKeys} key
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1 font-mono-num text-[9px] text-zinc-300">
                            <span>C:{xml.params.contrast >= 0 ? `+${xml.params.contrast}` : xml.params.contrast}</span>
                            <span>S:{xml.params.saturation >= 0 ? `+${xml.params.saturation}` : xml.params.saturation}</span>
                            <span>SH:{xml.params.sharpness}</span>
                            <span>WB:{xml.params.warmth >= 0 ? `+${xml.params.warmth}` : xml.params.warmth}</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteXml(xml.id);
                            onNotify('XML dihapus');
                          }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-rose-200 hover:bg-red-600 hover:text-white"
                          aria-label={`Hapus ${xml.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onUpdateSettings({
                  activeXmlId: null,
                  activeLutId: 'original',
                  xmlIntensity: 100,
                  lutIntensity: 100,
                });
                onNotify('Kembali ke kamera bawaan (LUT & XML mati)');
              }}
              className="liquid-pill-btn flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl bg-white/[0.09] text-xs font-semibold text-zinc-100 hover:bg-white/[0.16]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.ui.turnOffBoth}
            </button>
          </div>
        )}

        {/* TAB 6: INFO & PEMBERITAHUAN UPDATE */}
        {activeTab === 'info' && (
          <div className="animate-menu-in space-y-4">
            {/* Hero Version Card */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.07] p-3.5">
              <div className="flex items-center gap-3">
                <img
                  src="/app-icon.png"
                  alt="Voidcam"
                  className="h-12 w-12 rounded-2xl object-cover shadow-lg"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">Voidcam</span>
                    <span
                      className="rounded-full px-2 py-0.5 font-mono-num text-[10px] font-bold"
                      style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                    >
                      v5.8
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-300">
                    Developer: <span className="font-semibold text-white">Alfaaa1300</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAbout}
                className="liquid-pill-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-zinc-100 hover:bg-white/20"
                aria-label="About Voidcam"
              >
                <Info className="h-4 w-4" />
              </button>
            </div>

            {/* Dedicated Sub-Room Switcher: Update vs Tentang */}
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1">
              <button
                type="button"
                onClick={() => setInfoSubTab('update')}
                className="rounded-lg py-1.5 text-xs font-semibold transition-colors"
                style={
                  infoSubTab === 'update'
                    ? { backgroundColor: accent.hex, color: accent.onAccent }
                    : { color: '#d4d4d8' }
                }
              >
                Update &amp; Perangkat
              </button>
              <button
                type="button"
                onClick={() => setInfoSubTab('about')}
                className="rounded-lg py-1.5 text-xs font-semibold transition-colors"
                style={
                  infoSubTab === 'about'
                    ? { backgroundColor: accent.hex, color: accent.onAccent }
                    : { color: '#d4d4d8' }
                }
              >
                Tentang Voidcam
              </button>
            </div>

            {infoSubTab === 'about' ? (
              <div className="animate-menu-in space-y-3">
                <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-3.5">
                  <p className="text-[12px] leading-relaxed text-zinc-100">
                    Selamat datang di <span className="font-semibold text-white">Voidcam Camera</span>, aplikasi kamera yang dikembangkan untuk menghadirkan pengalaman fotografi dan videografi dalam satu aplikasi.
                  </p>
                </div>

                <div className="rounded-2xl bg-white/[0.06] p-3.5">
                  <div className="mb-2.5 flex items-center gap-1.5 border-b border-white/8 pb-2 text-[11px] font-semibold text-zinc-200">
                    <Info className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    <span>Informasi Aplikasi</span>
                  </div>
                  <div className="divide-y divide-white/[0.06] text-[11px]">
                    {[
                      { label: 'Nama Aplikasi', value: 'Voidcam Camera' },
                      { label: 'Versi', value: 'V5.8' },
                      { label: 'Developer', value: 'Alfaaa1300' },
                      { label: 'Tanggal Rilis', value: '29 Desember 2026' },
                      { label: 'Status', value: 'Public Release' },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <span className="text-zinc-400">{row.label}</span>
                        <span className="text-right font-semibold text-white">
                          {row.value}
                        </span>
                      </div>
                    ))}
                    <div className="pt-2">
                      <div className="text-zinc-400">Kompatibilitas</div>
                      <div className="mt-0.5 leading-relaxed font-medium text-white">
                        Dirancang untuk mendukung berbagai perangkat Android.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white/[0.06] p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 border-b border-white/8 pb-2 text-[11px] font-semibold text-zinc-200">
                    <Smartphone className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    <span>Tentang Developer</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-zinc-200">
                    Voidcam dikembangkan oleh <span className="font-semibold text-white">Alfaaa1300</span>, dengan tujuan menghadirkan aplikasi kamera yang praktis, menarik, dan dapat digunakan oleh banyak pengguna Android.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Install App (PWA / Home Screen) Card */}
                <PWAInstallButton
                  variant="card"
                  accentHex={accent.hex}
                  accentText={accent.onAccent}
                />

                {/* Update Notice Banner */}
                <div
                  className="rounded-2xl border border-white/15 p-3.5"
                  style={{
                    background: `linear-gradient(135deg, ${accent.soft}, rgba(255,255,255,0.04))`,
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Bell className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    <span>Pemberitahuan Update Terbaru</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-200">
                    Pembaruan besar untuk kualitas bokeh optik, stabilisasi video 360° lurus &amp; halus seperti gimbal, serta 7 template watermark Liquid Glass.
                  </p>
                </div>

                {/* Changelog List */}
                <div className="space-y-2.5 rounded-2xl bg-white/[0.06] p-3.5">
                  <div className="flex items-center gap-1.5 border-b border-white/8 pb-2 text-[11px] font-semibold text-zinc-200">
                    <Zap className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    <span>Daftar Pembaruan (v5.8)</span>
                  </div>

                  {([
                    {
                      badge: 'v5.8',
                      title: 'Mesin Ringan Anti-Delay & Anti-Crash APK',
                      desc: 'Optimasi memori canvas, perlindungan pemulihan layar otomatis, simpan pengaturan tanpa patah-patah, dan mode tempel teks langsung untuk impor LUT/XML di APK.',
                    },
                    {
                      badge: 'v5.8',
                      title: 'HDR GCam iPhone 18 & Ketajaman 100%',
                      desc: 'Mode HDR sinematik natural untuk semua kamera dan akhir foto Live, dengan ketajaman otomatis 100% saat masuk aplikasi.',
                    },
                    {
                      badge: 'BARU',
                      title: 'Bokeh Optik Alami + Fokus Sentuh',
                      desc: 'Blur halus 20-titik ala lensa bioskop (tidak lagi di 1 titik sempit). Ketuk layar di mode Sinematik atau Potret untuk pindah area fokus tajam.',
                    },
                    {
                      badge: 'UPGRADE',
                      title: 'Stabilizer 360° & Gimbal Lurus Halus',
                      desc: 'Pakai sensor gravitasi ganda tanpa macet di 90°. Layar tetap lurus saat dipegang normal, otomatis berputar penuh 360° saat HP diputar, dan gerakan kamera lebih mulus.',
                    },
                    {
                      badge: 'BARU',
                      title: 'Menu Info & Pemberitahuan Update',
                      desc: 'Pusat informasi resmi Voidcam di sebelah menu XML untuk memantau pembaruan fitur dan status kamera perangkat.',
                    },
                    {
                      badge: 'v2.7',
                      title: '7 Template Watermark Liquid Glass',
                      desc: 'Liquid Glass Pill, Dual Glass, Editorial, Cinema Strip, Polaroid, Minimal, dan 35mm Stamp dengan pilihan Jam, Lokasi/GPS & Hari.',
                    },
                    {
                      badge: 'v2.7',
                      title: 'Galeri Voidcam & Stabilizer Video',
                      desc: 'Tombol hasil foto langsung membuka grid Galeri Voidcam terlebih dahulu. Video goyang bisa distabilkan ulang (Halus / Kuat / Ekstra) langsung dari galeri.',
                    },
                    {
                      badge: 'v2.7',
                      title: 'Mode Performa & Foto Live 2.4s',
                      desc: 'Tambahan Target FPS Preview & Mode Hemat Animasi. Foto Live tetap ON selama aplikasi dibuka dan otomatis kembali OFF saat aplikasi ditutup.',
                    },
                    {
                      badge: 'v2.6',
                      title: 'HDR+ Tajam, 50 Bahasa & LUT + XML',
                      desc: 'HDR+ kontras jernih (tidak pucat), anti-blur gerak, 50 bahasa lengkap, serta LUT (.cube) dan config GCam (.xml) tersimpan permanen.',
                    },
                  ] as const).map((entry) => (
                    <div
                      key={entry.title}
                      className="flex items-start gap-2.5 border-b border-white/6 pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        style={{ color: accent.hex }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-white">
                            {entry.title}
                          </span>
                          <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono-num text-[9px] font-semibold text-zinc-200">
                            {entry.badge}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-300">
                          {entry.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Hardware & Camera Summary */}
                <div className="space-y-2 rounded-2xl bg-white/[0.06] p-3.5">
                  <div className="flex items-center gap-1.5 border-b border-white/8 pb-2 text-[11px] font-semibold text-zinc-200">
                    <Smartphone className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    <span>Info Perangkat</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-xl bg-black/25 px-2.5 py-2">
                      <div className="text-[10px] text-zinc-400">Perangkat</div>
                      <div className="mt-0.5 truncate font-semibold text-white">
                        {detectedDeviceName}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/25 px-2.5 py-2">
                      <div className="text-[10px] text-zinc-400">Status Kamera</div>
                      <div className="mt-0.5 font-semibold text-white">
                        {isLiveCamera ? 'Aktif (Sensor Asli)' : 'Menunggu Izin'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/25 px-2.5 py-2">
                      <div className="text-[10px] text-zinc-400">Status Mikrofon</div>
                      <div className="mt-0.5 flex items-center justify-between gap-1 font-semibold">
                        <span
                          className={
                            micPermission === 'granted'
                              ? 'text-emerald-400'
                              : micPermission === 'denied'
                                ? 'text-rose-400'
                                : 'text-amber-300'
                          }
                        >
                          {micPermission === 'granted'
                            ? 'Diizinkan'
                            : micPermission === 'denied'
                              ? 'Ditolak'
                              : 'Belum Izin'}
                        </span>
                        {micPermission !== 'granted' && onRequestMicPermission && (
                          <button
                            type="button"
                            onClick={onRequestMicPermission}
                            className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                          >
                            Izinkan
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/25 px-2.5 py-2">
                      <div className="text-[10px] text-zinc-400">Resolusi Sensor</div>
                      <div className="mt-0.5 font-mono-num font-semibold text-white">
                        {hardwareInfo.actualWidth > 0
                          ? `${hardwareInfo.actualWidth}×${hardwareInfo.actualHeight}`
                          : 'Otomatis'}
                      </div>
                    </div>
                    <div className="col-span-2 rounded-xl bg-black/25 px-2.5 py-2">
                      <div className="text-[10px] text-zinc-400">Frame Rate / Lensa</div>
                      <div className="mt-0.5 font-mono-num font-semibold text-white">
                        {hardwareInfo.actualFps > 0 ? `${hardwareInfo.actualFps} fps` : '—'} ·{' '}
                        {hardwareInfo.rearCameraCount}B/{hardwareInfo.frontCameraCount}D
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (variant === 'sidebar') {
    return (
      <aside className="liquid-glass-sheet flex h-full w-[340px] shrink-0 flex-col border-y-0 border-r-0 border-l border-white/15">
        {content}
      </aside>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-end bg-black/30 backdrop-blur-[2px] lg:hidden"
      onClick={onClose}
    >
      <div
        className="liquid-glass-sheet animate-sheet-up max-h-[82vh] w-full rounded-t-3xl border-b-0 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/40" />
        <div className="h-[72vh]">{content}</div>
      </div>
    </div>
  );
};
