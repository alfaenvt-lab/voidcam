import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Aperture,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Grid3x3,
  Info,
  Orbit,
  Palette,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Sliders,
  Sun,
  SunDim,
  Timer,
  Zap,
  ZapOff,
} from 'lucide-react';
import { GalleryViewer } from './components/GalleryViewer';
import { LivePhotoIcon } from './components/LivePhotoIcon';
import { CAROUSEL_MODES, ModeCarousel } from './components/ModeCarousel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PortraitControls } from './components/PortraitControls';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StudioDrawer, StudioTab } from './components/StudioDrawer';
import { WelcomeModal } from './components/WelcomeModal';
import { ZoomDial } from './components/ZoomDial';
import { useCameraEngine } from './hooks/useCameraEngine';
import { getStabilizerLabels, getTexts } from './lib/i18n';
import { isRtlLanguage } from './lib/languages';
import {
  connectDeviceAlbumFolder,
  disconnectDeviceAlbumFolder,
  exportMediaToDeviceGallery,
  getSavedAlbumFolderName,
  isDirectoryPickerSupported,
} from './lib/deviceGallery';
import { BUILTIN_LUTS, computeCombinedCssFilter } from './lib/lutEngine';
import {
  applyComputationalHdrHd,
  captureSharpestFrame,
  checkMicrophonePermissionState,
  drawWatermarkStamp,
  encodeSpeedVideoFromFrames,
  isCanvasNearlyBlack,
  MicPermissionState,
  pickSupportedAudioMimeType,
  pickSupportedVideoMimeType,
  playShutterSound,
  renderSourceToCanvas,
  requestMicrophonePermission,
  requestMicStream,
  zoomToFocalMm,
} from './lib/mediaCapture';
import {
  deleteCustomLut,
  deleteCustomXml,
  deleteMediaItem,
  hasSeenWelcome,
  loadAllMedia,
  loadCustomLuts,
  loadCustomXmls,
  loadSettings,
  markWelcomeSeen,
  saveCustomLut,
  saveCustomXml,
  saveMediaItem,
  saveSettings,
} from './lib/storage';
import { VoidWebGLRenderer } from './lib/webglFilter';
import { GcamXmlConfig, mergeXmlIntoTone } from './lib/xmlConfig';
import {
  getXpanFilterById,
  mergeXpanFilmIntoTone,
  XPAN_FILM_FILTERS,
} from './lib/xpanFilters';
import {
  ACCENT_THEMES,
  AspectRatio,
  CameraMode,
  CameraSettings,
  CapturedMedia,
  FlashMode,
  getVideoResLabel,
  getVideoTargetDims,
  GridMode,
  isVideoCameraMode,
  LutPreset,
  StabilizerMode,
  VideoFps,
  VideoResSize,
} from './types/camera';

const PHOTO_FLASH_ORDER: FlashMode[] = ['off', 'auto', 'on', 'flash1', 'flash2', 'flash3'];
const STABILIZER_ORDER: StabilizerMode[] = [
  'off',
  'eis',
  'super',
  'gyro',
  'horizon_lock',
  'lock_360',
];

export default function App() {
  const [settings, setSettings] = useState<CameraSettings>(() => ({
    ...loadSettings(),
    liveDuration: 3.0,
    accentTheme: 'purple',
    gridMode: 'off',
    showLevel: false,
    hdrPlus: true,
    aiHdrBoost: true,
  }));
  const [mode, setMode] = useState<CameraMode>('foto');
  const [fotoBokeh, setFotoBokeh] = useState<number>(0);

  // Target zoom vs smoothly interpolated display/render zoom
  const [currentZoom, setCurrentZoom] = useState<number>(1);
  const targetZoomRef = useRef<number>(1);
  const smoothZoomRef = useRef<number>(1);
  const digitalScaleRef = useRef<number>(1);
  const [displayDigitalScale, setDisplayDigitalScale] = useState<number>(1);

  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => !hasSeenWelcome());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTab>('camera');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const galleryOpenRef = useRef(false);
  galleryOpenRef.current = galleryOpen;
  const flashProbeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [galleryInitialId, setGalleryInitialId] = useState<string | null>(null);
  const [showEvBar, setShowEvBar] = useState(false);
  const [hideControls, setHideControls] = useState(false);
  const [bokehPanelCollapsed, setBokehPanelCollapsed] = useState(false);
  const lastHighlightDimRef = useRef<number>(75);

  const [mediaItems, setMediaItems] = useState<CapturedMedia[]>([]);
  const [customLuts, setCustomLuts] = useState<LutPreset[]>([]);
  const [xmlConfigs, setXmlConfigs] = useState<GcamXmlConfig[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [micPermission, setMicPermission] = useState<MicPermissionState>('unknown');
  const micAutoPromptedRef = useRef(false);
  const [albumFolderName, setAlbumFolderName] = useState<string | null>(null);
  const folderPickerSupported = useMemo(() => isDirectoryPickerSupported(), []);

  const [flashOverlay, setFlashOverlay] = useState(false);
  const [softFlashLit, setSoftFlashLit] = useState(false);
  const [videoTorchOn, setVideoTorchOn] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [liveRecProgress, setLiveRecProgress] = useState(false);
  const [albumRingSeq, setAlbumRingSeq] = useState(0);
  const [albumRingPhase, setAlbumRingPhase] = useState<'idle' | 'spinning' | 'closing'>('idle');
  const albumRingTimerRef = useRef<number | null>(null);
  const albumRingCloseTimerRef = useRef<number | null>(null);
  const triggerAlbumSaveAnim = useCallback(() => {
    setAlbumRingSeq((n) => n + 1);
    setAlbumRingPhase('spinning');
    if (albumRingTimerRef.current) {
      window.clearTimeout(albumRingTimerRef.current);
    }
    if (albumRingCloseTimerRef.current) {
      window.clearTimeout(albumRingCloseTimerRef.current);
    }
    // Phase 1: guaranteed visible bright blue circular spin like GCam HDR processing (~820ms)
    albumRingTimerRef.current = window.setTimeout(() => {
      setAlbumRingPhase('closing');
      // Phase 2: smooth clockwise fill to 100% + hold + fade (~900ms)
      albumRingCloseTimerRef.current = window.setTimeout(() => {
        setAlbumRingPhase('idle');
        albumRingCloseTimerRef.current = null;
      }, 900);
      albumRingTimerRef.current = null;
    }, 820);
  }, []);
  useEffect(() => {
    return () => {
      if (albumRingTimerRef.current) {
        window.clearTimeout(albumRingTimerRef.current);
      }
      if (albumRingCloseTimerRef.current) {
        window.clearTimeout(albumRingCloseTimerRef.current);
      }
    };
  }, []);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const lastViewTapRef = useRef<number>(0);
  const histogramCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // GPU WebGL live canvas renderer
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRendererRef = useRef<VoidWebGLRenderer | null>(null);
  const glCanvasFreshRef = useRef<boolean>(false);
  const [webglActive, setWebglActive] = useState(false);
  const compareLutOriginalRef = useRef(false);

  // Video recording state
  const [isRecording, setIsRecording] = useState(false);
  const isRecordingRef = useRef(false);
  isRecordingRef.current = isRecording;
  const liveRecProgressRef = useRef(false);
  liveRecProgressRef.current = liveRecProgress;
  const [recordingSec, setRecordingSec] = useState(0);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [slomoSpeed, setSlomoSpeed] = useState<0.5 | 0.25 | 0.125>(0.25);
  const [timelapseSpeed, setTimelapseSpeed] = useState<2 | 4 | 8 | 15>(8);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordIntervalRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordMicStreamRef = useRef<MediaStream | null>(null);
  const recordFallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordRafRef = useRef<number | null>(null);
  const isStartingRecordRef = useRef<boolean>(false);
  // Real speed-shifted Slow-Mo / Time-lapse frame capture refs
  const speedModeRef = useRef<'none' | 'slomo' | 'waktu'>('none');
  const speedFramesRef = useRef<Blob[]>([]);
  const speedCaptureTimerRef = useRef<number | null>(null);
  const speedCaptureBusyRef = useRef<boolean>(false);
  const speedPosterRef = useRef<string>('');
  const speedDimsRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const speedFactorRef = useRef<number>(1);
  const speedMicStreamRef = useRef<MediaStream | null>(null);
  const speedAudioRecorderRef = useRef<MediaRecorder | null>(null);
  const speedAudioChunksRef = useRef<BlobPart[]>([]);
  const speedAudioMimeRef = useRef<string>('audio/webm');
  const speedMetaRef = useRef<{
    lutName: string;
    ev: number;
    logProfile: boolean;
    stabilizerMode: CameraSettings['stabilizerMode'];
    deviceName: string;
    zoom: number;
    focalMm: number;
    resolutionLabel: string;
    aspectRatio: AspectRatio;
    videoFps: VideoFps;
  }>({
    lutName: 'Original',
    ev: 0,
    logProfile: false,
    stabilizerMode: 'off',
    deviceName: '',
    zoom: 1,
    focalMm: 24,
    resolutionLabel: '1080p · 30p',
    aspectRatio: 'full',
    videoFps: 30,
  });

  // Touch gestures (two-finger pinch-to-zoom + single-finger horizontal swipe between modes)
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const modeSwipeRef = useRef<{ startX: number; startY: number; active: boolean } | null>(null);

  const camera = useCameraEngine(settings.videoResSize, settings.videoFps);
  const t = getTexts(settings.language);
  const stabLabels = getStabilizerLabels(settings.language);
  const accent = ACCENT_THEMES[settings.accentTheme];
  const isVideo = isVideoCameraMode(mode);

  // Effective aspect ratio: XPan mode always enforces classic 65:24 panoramic ratio!
  const effectiveAspectRatio: AspectRatio =
    mode === 'xpan' ? 'xpan' : settings.aspectRatio;

  const activeDeviceName = (
    settings.customDeviceName.trim() || camera.detectedDeviceName
  ).slice(0, 32);

  const allLuts = useMemo(() => [...BUILTIN_LUTS, ...customLuts], [customLuts]);
  const activeLut = useMemo(
    () => allLuts.find((l) => l.id === settings.activeLutId) || BUILTIN_LUTS[0],
    [allLuts, settings.activeLutId]
  );
  const activeXml = useMemo(
    () =>
      settings.activeXmlId
        ? xmlConfigs.find((x) => x.id === settings.activeXmlId)
        : undefined,
    [xmlConfigs, settings.activeXmlId]
  );
  // 8 exclusive film filters only active inside XPan mode!
  const activeXpanFilter = useMemo(
    () => (mode === 'xpan' ? getXpanFilterById(settings.activeXpanFilterId) : XPAN_FILM_FILTERS[0]),
    [mode, settings.activeXpanFilterId]
  );

  // Sync hardware Exposure Lock (AE Lock) whenever toggled
  useEffect(() => {
    if (camera.isLiveCamera) {
      void camera.setAeLock(settings.aeLock);
    }
  }, [camera.isLiveCamera, camera.setAeLock, settings.aeLock]);

  // Keep latest values accessible inside 60fps WebGL loop with ZERO effect teardown
  const stateRef = useRef({
    settings,
    mode,
    fotoBokeh,
    effectiveAspectRatio,
    activeLut,
    activeXml,
    facingMode: camera.facingMode,
    isLiveCamera: camera.isLiveCamera,
    hasVideoFrame: camera.hasVideoFrame,
    hasNativeZoom: camera.hardwareInfo.hasNativeZoom,
    hasUltraWideLens: camera.hardwareInfo.hasUltraWideLens,
    nativeMin: camera.hardwareInfo.nativeMin,
    nativeMax: camera.hardwareInfo.nativeMax,
  });
  stateRef.current = {
    settings,
    mode,
    fotoBokeh,
    effectiveAspectRatio,
    activeLut,
    activeXml,
    facingMode: camera.facingMode,
    isLiveCamera: camera.isLiveCamera,
    hasVideoFrame: camera.hasVideoFrame,
    hasNativeZoom: camera.hardwareInfo.hasNativeZoom,
    hasUltraWideLens: camera.hardwareInfo.hasUltraWideLens,
    nativeMin: camera.hardwareInfo.nativeMin,
    nativeMax: camera.hardwareInfo.nativeMax,
  };

  // True zero-latency direct hardware <video> feed when no GPU shader effects are active!
  const needsWebglFx = useMemo(() => {
    const t = settings.tone;
    const hasTone =
      t.exposure !== 0 ||
      t.contrast !== 0 ||
      t.saturation !== 0 ||
      t.warmth !== 0 ||
      t.tint !== 0 ||
      t.highlights !== 0 ||
      t.shadows !== 0 ||
      t.vignette !== 0 ||
      t.grain !== 0;
    const hasLut = activeLut.id !== 'original' && settings.lutIntensity > 0;
    const hasXml = Boolean(activeXml && (settings.xmlIntensity ?? 100) > 0);
    const hasBokeh =
      (mode === 'sinematik' && settings.cinematicBokeh > 0) ||
      ((mode === 'foto' || mode === 'potret') && fotoBokeh > 0);
    const hasStab = isVideo && settings.stabilizerMode !== 'off';
    const hasPortraitLight = mode === 'potret' && settings.portraitLight !== 'natural';
    return Boolean(
      hasLut ||
        hasXml ||
        hasTone ||
        hasBokeh ||
        hasStab ||
        hasPortraitLight ||
        settings.logProfile ||
        settings.hdrPlus ||
        settings.aiHdrBoost ||
        settings.iphone18Hdr ||
        settings.highlightDim > 0 ||
        settings.sharpness > 0 ||
        settings.halation > 0 ||
        settings.fade > 0 ||
        settings.focusPeaking ||
        activeXpanFilter.id !== 'xpan_normal' ||
        mode === 'malam' ||
        effectiveAspectRatio === 'xpan' ||
        currentZoom < 0.99 ||
        isRecording ||
        liveRecProgress
    );
  }, [
    activeLut.id,
    activeXml,
    activeXpanFilter.id,
    currentZoom,
    effectiveAspectRatio,
    fotoBokeh,
    isRecording,
    isVideo,
    liveRecProgress,
    mode,
    settings.aiHdrBoost,
    settings.cinematicBokeh,
    settings.fade,
    settings.focusPeaking,
    settings.halation,
    settings.hdrPlus,
    settings.highlightDim,
    settings.iphone18Hdr,
    settings.logProfile,
    settings.lutIntensity,
    settings.portraitLight,
    settings.sharpness,
    settings.stabilizerMode,
    settings.tone,
    settings.xmlIntensity,
  ]);
  const directVideoActive = Boolean(settings.directPreview && !needsWebglFx);

  // Gate gyro/orientation sensor math & UI tilt re-renders to zero when stabilizer & waterpass are OFF!
  useEffect(() => {
    const stabActive = isVideo && settings.stabilizerMode !== 'off';
    const uiTiltActive =
      settings.showLevel ||
      (isVideo &&
        (settings.stabilizerMode === 'horizon_lock' || settings.stabilizerMode === 'lock_360'));
    camera.setMotionTrackingMode(stabActive, uiTiltActive);
  }, [camera.setMotionTrackingMode, isVideo, settings.showLevel, settings.stabilizerMode]);

  // Apply dynamic Liquid Glass CSS variables immediately & debounce localStorage write to eliminate slider stutter
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--void-accent', accent.hex);
    root.style.setProperty('--void-accent-soft', accent.soft);
    root.style.setProperty('--void-accent-text', accent.onAccent);
    root.style.setProperty('--void-glass-alpha', String(settings.glassOpacity));
    root.style.setProperty('--void-glass-blur', `${settings.glassBlur}px`);
    root.dir = isRtlLanguage(settings.language) ? 'rtl' : 'ltr';
    root.classList.toggle('void-lite', Boolean(settings.liteMode));
    root.classList.toggle('void-reduce-fx', Boolean(settings.reduceMotionEffects));

    const timer = window.setTimeout(() => {
      saveSettings(settings);
    }, 220);
    const flushOnHide = () => saveSettings(settings);
    window.addEventListener('pagehide', flushOnHide);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flushOnHide);
    };
  }, [accent, settings]);

  // Turn off continuous video torch if leaving video mode
  useEffect(() => {
    if (!isVideo && videoTorchOn) {
      setVideoTorchOn(false);
      camera.setTorch(false);
    }
  }, [camera, isVideo, videoTorchOn]);

  // Initial load of IndexedDB media + custom LUTs + saved GCam XML configs (merge to never overwrite fresh imports)
  useEffect(() => {
    loadAllMedia().then(setMediaItems).catch(() => {});
    loadCustomLuts()
      .then((loaded) => {
        setCustomLuts((prev) => {
          const map = new Map<string, LutPreset>();
          for (const l of loaded) map.set(l.id, l);
          for (const l of prev) map.set(l.id, l);
          return Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        });
      })
      .catch(() => {});
    loadCustomXmls()
      .then((loaded) => {
        setXmlConfigs((prev) => {
          const map = new Map<string, GcamXmlConfig>();
          for (const x of loaded) map.set(x.id, x);
          for (const x of prev) map.set(x.id, x);
          return Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        });
      })
      .catch(() => {});
  }, []);

  // Safety guard: never allow compare-original hold state to stay stuck after closing drawer / switching tab
  useEffect(() => {
    compareLutOriginalRef.current = false;
  }, [drawerOpen, studioTab]);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  // Check current microphone permission state and saved Voidcam album folder on mount
  useEffect(() => {
    let active = true;
    void checkMicrophonePermissionState().then((state) => {
      if (active) setMicPermission(state);
    });
    void getSavedAlbumFolderName().then((name) => {
      if (active) setAlbumFolderName(name);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<CameraSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      tone: patch.tone ? patch.tone : prev.tone,
    }));
  }, []);

  const handleConnectAlbumFolder = useCallback(async () => {
    try {
      const result = await connectDeviceAlbumFolder();
      if (result) {
        setAlbumFolderName(result.name);
        updateSettings({ autoSaveToGallery: true });
        notify(
          settings.language === 'id'
            ? `Album terhubung ke folder "${result.name}"`
            : `Connected to "${result.name}" folder`
        );
      }
    } catch {
      notify(
        settings.language === 'id'
          ? 'Pemilihan folder dibatalkan'
          : 'Folder selection cancelled'
      );
    }
  }, [notify, settings.language, updateSettings]);

  const handleDisconnectAlbumFolder = useCallback(async () => {
    await disconnectDeviceAlbumFolder();
    setAlbumFolderName(null);
    notify(
      settings.language === 'id'
        ? 'Folder album diputus — beralih ke unduh otomatis'
        : 'Album folder disconnected'
    );
  }, [notify, settings.language]);

  // Prompt Android APK / WebView / browser for microphone permission once after camera is live
  useEffect(() => {
    if (!camera.isLiveCamera || welcomeOpen || micAutoPromptedRef.current) return;
    micAutoPromptedRef.current = true;
    void (async () => {
      const current = await checkMicrophonePermissionState();
      if (current === 'granted') {
        setMicPermission('granted');
        return;
      }
      if (current === 'denied') {
        setMicPermission('denied');
        return;
      }
      const res = await requestMicrophonePermission();
      setMicPermission(res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'unknown');
    })();
  }, [camera.isLiveCamera, welcomeOpen]);

  const handleRequestMicPermission = useCallback(async () => {
    const res = await requestMicrophonePermission();
    if (res === 'granted') {
      setMicPermission('granted');
      notify(
        settings.language === 'id'
          ? 'Izin mikrofon aktif! Suara siap direkam.'
          : 'Microphone permission granted!'
      );
    } else if (res === 'denied') {
      setMicPermission('denied');
      notify(
        settings.language === 'id'
          ? 'Izin mikrofon ditolak — aktifkan di Pengaturan HP'
          : 'Microphone denied — enable in device settings'
      );
    } else {
      notify(
        settings.language === 'id'
          ? 'Perangkat ini tidak mendukung mikrofon web'
          : 'Microphone unsupported on this device'
      );
    }
  }, [notify, settings.language]);

  const handleModeChange = useCallback(
    (nextMode: CameraMode) => {
      if (isRecording) return;
      setMode(nextMode);
      if (nextMode === 'xpan') {
        notify('XPan · 65:24');
      }
    },
    [isRecording, notify]
  );

  const handleVideoFormatChange = useCallback(
    async (resSize: VideoResSize, fps: VideoFps) => {
      updateSettings({ videoResSize: resSize, videoFps: fps });
      if (camera.isLiveCamera) {
        await camera.applySensorFormat(resSize, fps);
      }
      notify(getVideoResLabel(resSize, fps));
    },
    [camera, notify, updateSettings]
  );

  const handleSelectStabilizer = useCallback(
    (sm: StabilizerMode) => {
      if (sm === 'gyro' || sm === 'horizon_lock' || sm === 'lock_360') {
        camera.requestGyroPermission();
      }
      updateSettings({
        stabilizerMode: sm,
        eisEnabled: sm === 'eis' || sm === 'super',
        gyroEisEnabled: sm === 'gyro' || sm === 'horizon_lock' || sm === 'lock_360',
      });
      notify(
        `${settings.language === 'id' ? 'Stabilizer' : 'Stabilizer'}: ${stabLabels[sm]}`
      );
    },
    [camera, notify, settings.language, stabLabels, updateSettings]
  );

  // Visible zoom presets honoring real device < 1x support
  const visibleZoomPresets = useMemo(() => {
    const raw = settings.customZoomPresets;
    const ultraWideSupported =
      camera.hardwareInfo.hasUltraWideLens ||
      (camera.hardwareInfo.hasNativeZoom && camera.hardwareInfo.nativeMin < 0.95);

    const filtered = settings.autoHideUnsupportedUltraWide
      ? raw.filter((z) => z >= 1 || ultraWideSupported)
      : raw;

    return filtered.length > 0 ? filtered : [1];
  }, [
    camera.hardwareInfo.hasNativeZoom,
    camera.hardwareInfo.hasUltraWideLens,
    camera.hardwareInfo.nativeMin,
    settings.autoHideUnsupportedUltraWide,
    settings.customZoomPresets,
  ]);

  const minAllowedZoom = useMemo(() => {
    const ultraWideSupported =
      camera.hardwareInfo.hasUltraWideLens ||
      (camera.hardwareInfo.hasNativeZoom && camera.hardwareInfo.nativeMin < 0.95);
    if (settings.autoHideUnsupportedUltraWide && !ultraWideSupported) return 1;
    return Math.min(1, ...visibleZoomPresets);
  }, [
    camera.hardwareInfo.hasNativeZoom,
    camera.hardwareInfo.hasUltraWideLens,
    camera.hardwareInfo.nativeMin,
    settings.autoHideUnsupportedUltraWide,
    visibleZoomPresets,
  ]);

  const maxAllowedZoom = useMemo(() => {
    return Math.max(
      settings.maxZoomLimit || 10,
      camera.hardwareInfo.nativeMax || 1,
      ...settings.customZoomPresets
    );
  }, [camera.hardwareInfo.nativeMax, settings.customZoomPresets, settings.maxZoomLimit]);

  // Instant, zero-lag continuous zoom handler (WebGL handles every frame, HW zoom settles gently!)
  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const clamped = Math.max(minAllowedZoom, Math.min(maxAllowedZoom, nextZoom));
      targetZoomRef.current = clamped;
      setCurrentZoom(clamped);
      if (settings.zoomSmoothness <= 3) {
        smoothZoomRef.current = clamped;
      }
      camera.scheduleHardwareZoom(clamped);
    },
    [camera, maxAllowedZoom, minAllowedZoom, settings.zoomSmoothness]
  );

  // Discrete preset tap (can switch physical ultrawide/main camera cleanly)
  const handlePresetZoom = useCallback(
    async (presetZoom: number) => {
      const clamped = Math.max(minAllowedZoom, Math.min(maxAllowedZoom, presetZoom));
      targetZoomRef.current = clamped;
      setCurrentZoom(clamped);
      const switched = await camera.switchPhysicalLensForPreset(clamped);
      if (!switched) {
        camera.scheduleHardwareZoom(clamped);
      }
    },
    [camera, maxAllowedZoom, minAllowedZoom]
  );

  useEffect(() => {
    if (currentZoom < minAllowedZoom) {
      targetZoomRef.current = minAllowedZoom;
      smoothZoomRef.current = minAllowedZoom;
      digitalScaleRef.current = 1;
      setCurrentZoom(minAllowedZoom);
      setDisplayDigitalScale(1);
    }
  }, [currentZoom, minAllowedZoom]);

  // Silky frame-delta exponential damped zoom + 60fps Gyro/360° Stabilizer + WebGL LUT render loop
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;

    const renderer = new VoidWebGLRenderer(canvas);
    glRendererRef.current = renderer;
    setWebglActive(renderer.isSupported);

    let stopped = false;
    let rafId = 0;
    let lastTs = performance.now();
    let smoothedRotRad = 0;
    let smoothedPanX = 0;
    let smoothedPanY = 0;
    let smoothedStabZoom = 1;
    let lastDisplayedScale = 1;
    let lastVideoTime = -1;
    let lastRenderScale = 1;
    let lastRenderRot = 0;
    let lastRenderPanX = 0;
    let lastRenderPanY = 0;
    let lastFxKey = '';

    const loop = (ts: number) => {
      if (stopped) return;
      rafId = requestAnimationFrame(loop);

      if (document.hidden || (galleryOpenRef.current && !isRecordingRef.current)) {
        return;
      }

      const st = stateRef.current;
      const fpsCap = st.settings.previewFpsCap;
      // Solid 30fps matches real phone camera sensors and eliminates GPU heat/lag on 120Hz screens!
      // Only push 60fps when actively recording 60fps video.
      const recordingHighFps = isRecordingRef.current && st.settings.videoFps >= 60;
      const effectiveFps =
        fpsCap === 24
          ? 24
          : fpsCap === 30
            ? 30
            : recordingHighFps
              ? 60
              : 30;
      const minFrameMs = effectiveFps >= 60 ? 15 : effectiveFps <= 24 ? 40 : 32;
      if (ts - lastTs < minFrameMs) {
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const smoothPct = Math.min(100, Math.max(0, st.settings.zoomSmoothness));
      const glideMode = st.settings.zoomGlideSpeed || 'smooth';
      const isSnappy = Boolean(st.settings.snappyMotion);
      // Frame-rate independent exponential damping (instant & zero-sluggish when snappyMotion is ON!)
      if (smoothPct <= 1) {
        smoothZoomRef.current = targetZoomRef.current;
      } else {
        const baseLambda =
          glideMode === 'fast'
            ? 36 - (smoothPct / 100) * 14
            : glideMode === 'cinema'
              ? 16 - (smoothPct / 100) * 9
              : 30 - (smoothPct / 100) * 18;
        const lambda = isSnappy ? Math.max(20, baseLambda * 1.35) : Math.max(2.4, baseLambda);
        const factor = 1 - Math.exp(-lambda * dt);
        const diff = targetZoomRef.current - smoothZoomRef.current;
        if (Math.abs(diff) > 0.001) {
          smoothZoomRef.current += diff * factor;
        } else {
          smoothZoomRef.current = targetZoomRef.current;
        }
      }

      // Compute exact smooth GPU crop scale divided by any physical track zoom (ZERO artificial crop at 1×!)
      // 1× is ALWAYS 1.00× pure native stock camera framing; < 1× uses full uncropped sensor + optical pullback.
      const hwZ = Math.max(1, camera.activeHardwareZoomRef.current || 1);
      const hasSubOneEnabled =
        !st.settings.autoHideUnsupportedUltraWide &&
        st.settings.customZoomPresets.some((p) => p < 0.99);
      const hasPhysicalUltraWide =
        st.hasUltraWideLens ||
        (st.hasNativeZoom && st.nativeMin < 0.95);

      const liveDigital = Math.max(1, smoothZoomRef.current / hwZ);
      let wideExpand = 0;

      if (smoothZoomRef.current < 1) {
        if (hasSubOneEnabled && !hasPhysicalUltraWide && hwZ <= 1.02) {
          wideExpand = Math.max(0, Math.min(1.0, (1 - smoothZoomRef.current) / 0.5));
        } else {
          wideExpand = Math.max(0, Math.min(0.95, (1 - smoothZoomRef.current) * 1.65));
        }
      }

      digitalScaleRef.current = liveDigital;
      if (!renderer.isSupported) {
        setDisplayDigitalScale(liveDigital);
      }

      const vid = camera.videoRef.current;
      if (!st.isLiveCamera || !st.hasVideoFrame || !vid || vid.readyState < 2 || !vid.videoWidth) {
        return;
      }

      // Compute real-time stabilizer rotation, overscan zoom & gyro shake offset
      const videoActive = isVideoCameraMode(st.mode);
      const stab = videoActive ? st.settings.stabilizerMode : 'off';
      const ori = camera.orientationRef.current;

      let targetRotRad = 0;
      let targetStabZoom = 1;
      let targetPanX = 0;
      let targetPanY = 0;

      // Compute exact aspect-aware bounding zoom so straight cameras stay at ~1.00–1.06 (ZERO over-zoom!)
      const outAspect =
        canvas.width > 0 && canvas.height > 0 ? canvas.width / canvas.height : 9 / 16;

      const calcBoundingZoom = (rad: number, extra: number) => {
        if (Math.abs(rad) < 0.008) return 1 + extra;
        const s = Math.abs(Math.sin(rad));
        const c = Math.abs(Math.cos(rad));
        const zX = c + (1 / Math.max(0.35, outAspect)) * s;
        const zY = c + outAspect * s;
        return Math.min(1.85, Math.max(1 + extra, zX, zY) + extra);
      };

      const clampSafePan = (val: number, z: number) => {
        const maxSafe = Math.max(0, ((z - 1) / (2 * Math.max(1, z))) * 0.85);
        return Math.max(-maxSafe, Math.min(maxSafe, val));
      };

      if (stab === 'eis') {
        // Straight normal video — zero tilt/skew, gentle micro-shake absorption
        targetRotRad = 0;
        targetStabZoom = 1.03;
        targetPanX = clampSafePan(ori.shakeX * 0.45, targetStabZoom);
        targetPanY = clampSafePan(ori.shakeY * 0.45, targetStabZoom);
      } else if (stab === 'super') {
        // Straight normal video — smooth walking shake absorption, minimal crop
        targetRotRad = 0;
        targetStabZoom = 1.05;
        targetPanX = clampSafePan(ori.shakeX * 0.7, targetStabZoom);
        targetPanY = clampSafePan(ori.shakeY * 0.7, targetStabZoom);
      } else if (stab === 'gyro') {
        // Straight gimbal-style gyro video — zero skew, silky pan stabilization
        targetRotRad = 0;
        targetStabZoom = 1.06;
        targetPanX = clampSafePan(ori.shakeX * 0.9, targetStabZoom);
        targetPanY = clampSafePan(ori.shakeY * 0.9, targetStabZoom);
      } else if (stab === 'horizon_lock') {
        // Horizon Lock: stays dead-straight at 0° when upright, counter-rotates real horizon tilts cleanly
        const deadRoll = Math.abs(ori.clampedRollDeg) < 3.5 ? 0 : ori.clampedRollDeg;
        targetRotRad = (deadRoll * Math.PI) / 180;
        targetStabZoom = calcBoundingZoom(targetRotRad, 0.03);
        targetPanX = clampSafePan(ori.shakeX * 0.4, targetStabZoom);
        targetPanY = clampSafePan(ori.shakeY * 0.4, targetStabZoom);
      } else if (stab === 'lock_360') {
        // 360° Lock: straight normal video when held upright, smoothly counter-rotates full 360° when spun
        const normFull = (((ori.fullRollDeg % 360) + 540) % 360) - 180;
        const deadFull = Math.abs(normFull) < 3.5 ? 0 : ori.fullRollDeg;
        targetRotRad = (deadFull * Math.PI) / 180;
        targetStabZoom = calcBoundingZoom(targetRotRad, 0.04);
        targetPanX = clampSafePan(ori.shakeX * 0.35, targetStabZoom);
        targetPanY = clampSafePan(ori.shakeY * 0.35, targetStabZoom);
      }

      // Shortest-angle delta so 360° transitions never jump backwards
      let rotDiff = targetRotRad - smoothedRotRad;
      while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
      while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;

      const isSnappyStab = Boolean(st.settings.snappyMotion);
      const rotLerp = 1 - Math.exp(-(isSnappyStab ? 24 : stab === 'lock_360' ? 12 : 10) * dt);
      const panLerp = 1 - Math.exp(-(isSnappyStab ? 22 : 10) * dt);
      const zoomLerp = 1 - Math.exp(-(isSnappyStab ? 26 : 12) * dt);
      smoothedRotRad += rotDiff * rotLerp;
      smoothedPanX += (targetPanX - smoothedPanX) * panLerp;
      smoothedPanY += (targetPanY - smoothedPanY) * panLerp;
      smoothedStabZoom += (targetStabZoom - smoothedStabZoom) * zoomLerp;

      if (renderer.isSupported) {
        const recordingNow = isRecordingRef.current || liveRecProgressRef.current;
        const isLite = Boolean(st.settings.liteMode);
        const isHighFps = st.settings.videoFps >= 60;

        // Skip expensive WebGL shader pass completely when direct hardware preview is active!
        if (!recordingNow && st.settings.directPreview) {
          const stTone = st.settings.tone;
          const anyTone =
            stTone.exposure !== 0 ||
            stTone.contrast !== 0 ||
            stTone.saturation !== 0 ||
            stTone.warmth !== 0 ||
            stTone.tint !== 0 ||
            stTone.highlights !== 0 ||
            stTone.shadows !== 0 ||
            stTone.vignette !== 0 ||
            stTone.grain !== 0;
          const anyLut = st.activeLut.id !== 'original' && st.settings.lutIntensity > 0;
          const anyXml = Boolean(st.activeXml && (st.settings.xmlIntensity ?? 100) > 0);
          const anyBokeh =
            (st.mode === 'sinematik' && st.settings.cinematicBokeh > 0) ||
            ((st.mode === 'foto' || st.mode === 'potret') && st.fotoBokeh > 0);
          const anyPortraitLight =
            st.mode === 'potret' && st.settings.portraitLight !== 'natural';
          const anyFx =
            anyTone ||
            anyLut ||
            anyXml ||
            anyBokeh ||
            anyPortraitLight ||
            stab !== 'off' ||
            st.settings.logProfile ||
            st.settings.hdrPlus ||
            st.settings.aiHdrBoost ||
            st.settings.iphone18Hdr ||
            st.settings.highlightDim > 0 ||
            st.settings.sharpness > 0 ||
            st.settings.halation > 0 ||
            st.settings.fade > 0 ||
            st.settings.focusPeaking ||
            (st.mode === 'xpan' && st.settings.activeXpanFilterId !== 'xpan_normal') ||
            st.mode === 'malam' ||
            st.effectiveAspectRatio === 'xpan' ||
            smoothZoomRef.current < 0.99;
          if (!anyFx) {
            glCanvasFreshRef.current = false;
            if (Math.abs(lastDisplayedScale - liveDigital) > 0.002) {
              lastDisplayedScale = liveDigital;
              setDisplayDigitalScale(liveDigital);
            }
            return;
          }
        }

        // Skip duplicate WebGL pass ONLY when video frame, motion, AND LUT/XML/FX params are unchanged
        const curVidTime = vid.currentTime;
        const motionChanged =
          Math.abs(liveDigital - lastRenderScale) > 0.003 ||
          Math.abs(smoothedRotRad - lastRenderRot) > 0.003 ||
          (stab !== 'off' &&
            (Math.abs(smoothedPanX - lastRenderPanX) > 0.0008 ||
              Math.abs(smoothedPanY - lastRenderPanY) > 0.0008));
        const fxKey = `${st.activeLut.id}|${st.activeLut.cubeData?.size || 0}|${st.settings.lutIntensity}|${st.activeXml?.id || ''}|${st.settings.xmlIntensity ?? 100}|${compareLutOriginalRef.current ? 1 : 0}|${st.mode}|${st.settings.activeXpanFilterId}|${st.effectiveAspectRatio}|${st.settings.iphone18Hdr ? 1 : 0}|${st.settings.hdrPlus ? 1 : 0}|${st.settings.aiHdrBoost ? 1 : 0}|${st.settings.logProfile ? 1 : 0}|${st.settings.sharpness}|${st.settings.highlightDim}|${st.settings.halation}|${st.settings.fade}|${st.settings.focusPeaking ? 1 : 0}|${st.settings.portraitLight}|${st.settings.cinematicBokeh}|${st.fotoBokeh}|${st.settings.tone.exposure}|${st.settings.tone.contrast}|${st.settings.tone.saturation}|${st.settings.tone.warmth}|${st.settings.tone.tint}|${st.settings.tone.shadows}|${st.settings.tone.highlights}|${st.settings.tone.vignette}|${st.settings.tone.grain}`;
        const fxChanged = fxKey !== lastFxKey;
        if (curVidTime === lastVideoTime && !motionChanged && !fxChanged && glCanvasFreshRef.current) {
          return;
        }
        lastVideoTime = curVidTime;
        lastRenderScale = liveDigital;
        lastRenderRot = smoothedRotRad;
        lastRenderPanX = smoothedPanX;
        lastRenderPanY = smoothedPanY;
        lastFxKey = fxKey;

        const qMode = st.settings.previewQuality || 'auto';
        const userPreviewW = qMode === 'hemat' ? 600 : qMode === 'tajam' ? 1280 : 960;
        const previewMaxW = isLite
          ? isRecordingRef.current || liveRecProgressRef.current
            ? 720
            : Math.min(540, userPreviewW)
          : liveRecProgressRef.current
            ? 960
            : isRecordingRef.current
              ? isHighFps || st.settings.videoResSize === '1080p'
                ? 1080
                : 1280
              : userPreviewW;

        const comparingOrig = compareLutOriginalRef.current;
        const xmlFactor = st.activeXml ? Math.max(0, Math.min(1, (st.settings.xmlIntensity ?? 100) / 100)) : 0;
        const xpanF =
          st.mode === 'xpan' && !comparingOrig
            ? getXpanFilterById(st.settings.activeXpanFilterId)
            : XPAN_FILM_FILTERS[0];
        const baseStackedTone = comparingOrig
          ? {
              exposure: st.settings.tone.exposure,
              contrast: 0,
              saturation: 0,
              warmth: 0,
              tint: 0,
              highlights: 0,
              shadows: 0,
              vignette: 0,
              grain: 0,
            }
          : mergeXmlIntoTone(st.settings.tone, st.activeXml, st.settings.xmlIntensity ?? 100);
        const stackedTone =
          st.mode === 'xpan' && !comparingOrig
            ? mergeXpanFilmIntoTone(baseStackedTone, xpanF)
            : baseStackedTone;

        const xmlSharp = comparingOrig || !st.activeXml ? 0 : st.activeXml.params.sharpness * xmlFactor;
        const xmlHiDim = comparingOrig || !st.activeXml ? 0 : st.activeXml.params.highlightDim * xmlFactor;
        const liveMotionSharp = liveRecProgressRef.current ? 20 : isRecordingRef.current ? 14 : 12;
        const sharpBoost = Math.min(
          100,
          Math.max(st.settings.sharpness, liveMotionSharp) +
            xmlSharp +
            (xpanF.sharpness || 0) +
            (stab === 'super' ? 12 : 0)
        );
        const highlightDimCombined = Math.min(100, st.settings.highlightDim + xmlHiDim);
        const xmlHdrActive = Boolean(!comparingOrig && st.activeXml?.params.hdrBoost && xmlFactor > 0.25);
        const combinedHalation = Math.min(
          1,
          ((st.settings.halation || 0) + (xpanF.halation || 0)) / 100
        );
        const combinedFade = Math.min(
          1,
          ((st.settings.fade || 0) + (xpanF.fade || 0)) / 100
        );

        const bokehStrength =
          st.mode === 'sinematik'
            ? Math.min(1, Math.max(0, (st.settings.cinematicBokeh || 0) / 100))
            : st.mode === 'foto' || st.mode === 'potret'
              ? Math.min(1, Math.max(0, st.fotoBokeh / 100))
              : 0;

        let rendered = false;
        try {
          rendered = renderer.render(
            vid,
            {
              zoom: liveDigital,
              aspectRatio: st.effectiveAspectRatio,
              mirror: st.facingMode === 'user' && st.settings.mirrorSelfie,
              lut: comparingOrig ? BUILTIN_LUTS[0] : st.activeLut,
              lutIntensity: comparingOrig ? 0 : st.settings.lutIntensity,
              tone: stackedTone,
              logProfile: comparingOrig ? false : st.settings.logProfile,
              hdrPlus: st.settings.hdrPlus || xmlHdrActive,
              aiHdrBoost: st.settings.aiHdrBoost,
              iphone18Hdr: st.settings.iphone18Hdr,
              highlightDim: highlightDimCombined,
              sharpness: sharpBoost,
              isNightMode: st.mode === 'malam',
              isPortrait: st.mode === 'potret',
              portraitLight: st.settings.portraitLight,
              lockSize: recordingNow,
              rotationRad: smoothedRotRad,
              stabZoom: smoothedStabZoom,
              panOffsetX: smoothedPanX,
              panOffsetY: smoothedPanY,
              bokehStrength,
              bokehFocusX: st.settings.cinematicFocusX ?? 0.5,
              bokehFocusY: st.settings.cinematicFocusY ?? 0.48,
              bokehMode: st.mode === 'foto' || st.mode === 'potret' ? 2 : 0,
              halation: comparingOrig || isLite ? 0 : combinedHalation,
              fade: comparingOrig ? 0 : combinedFade,
              wideExpand,
              focusPeaking: Boolean(st.settings.focusPeaking),
              monoFilm: Boolean(st.mode === 'xpan' && !comparingOrig && xpanF.mono),
            },
            previewMaxW
          );
        } catch {
          rendered = false;
        }
        glCanvasFreshRef.current = Boolean(rendered);
        if (!rendered && !renderer.isSupported) {
          setWebglActive(false);
        }
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      stopped = true;
      glCanvasFreshRef.current = false;
      cancelAnimationFrame(rafId);
      renderer.dispose();
      glRendererRef.current = null;
    };
  }, [camera.activeHardwareZoomRef, camera.orientationRef, camera.videoRef]);

  // CSS fallback filter (used if WebGL is unavailable — supports BOTH .cube approx tone AND GCam XML!)
  const previewCssFilter = useMemo(() => {
    const xmlFactor = activeXml
      ? Math.max(0, Math.min(1, (settings.xmlIntensity ?? 100) / 100))
      : 0;
    const stackedTone = mergeXmlIntoTone(
      settings.tone,
      activeXml,
      settings.xmlIntensity ?? 100
    );
    const xmlHdr = Boolean(activeXml?.params.hdrBoost && xmlFactor > 0.25);
    let base = computeCombinedCssFilter(
      activeLut,
      settings.lutIntensity,
      stackedTone,
      settings.logProfile,
      settings.hdrPlus || xmlHdr
    );
    const combinedHiDim = Math.min(
      100,
      settings.highlightDim + (activeXml ? activeXml.params.highlightDim * xmlFactor : 0)
    );
    const combinedSharp = Math.min(
      100,
      settings.sharpness + (activeXml ? activeXml.params.sharpness * xmlFactor : 0)
    );
    if (combinedHiDim > 5) {
      const b = Math.max(0.45, 1 - (combinedHiDim / 100) * 0.42);
      base = `${base} brightness(${b.toFixed(2)})`;
    }
    if (combinedSharp > 15) {
      const c = 1 + (combinedSharp / 100) * 0.12;
      base = `${base} contrast(${c.toFixed(2)})`;
    }
    if (mode === 'malam') {
      base = `${base} brightness(1.12) contrast(1.06)`;
    }
    if (mode === 'potret' && settings.portraitLight === 'mono') {
      base = `${base} grayscale(1) contrast(1.25)`;
    }
    if (mode === 'xpan' && activeXpanFilter.mono) {
      base = `${base} grayscale(1) contrast(1.2)`;
    }
    return base;
  }, [
    activeLut,
    activeXml,
    activeXpanFilter.mono,
    mode,
    settings.hdrPlus,
    settings.highlightDim,
    settings.logProfile,
    settings.lutIntensity,
    settings.portraitLight,
    settings.sharpness,
    settings.tone,
    settings.xmlIntensity,
  ]);

  const getRealVideoSource = useCallback((): HTMLVideoElement | null => {
    const vid = camera.videoRef.current;
    if (
      camera.isLiveCamera &&
      camera.hasVideoFrame &&
      vid &&
      vid.readyState >= 2 &&
      vid.videoWidth > 0
    ) {
      return vid;
    }
    return null;
  }, [camera.hasVideoFrame, camera.isLiveCamera, camera.videoRef]);

  /**
   * Smooth, lag-free 30fps Live Photo clip recorder (2.5 Mbps MP4/WebM)
   * with optional crisp HDR finale crossfade + hold baked directly into the video!
   */
  const recordSmoothLiveClip = useCallback(
    async (
      durationMs: number,
      onBuildFinale?: () => Promise<HTMLCanvasElement | null>
    ): Promise<{ blob: Blob; mimeType: string } | null> => {
      if (typeof MediaRecorder === 'undefined') return null;

      const glCanvas = glCanvasRef.current;
      const vid = getRealVideoSource();
      if (!vid && !(glCanvas && glCanvas.width > 10)) return null;

      const useGl = Boolean(
        glCanvas &&
          webglActive &&
          glCanvasFreshRef.current &&
          !directVideoActive &&
          glCanvas.width > 10
      );

      const srcW = useGl && glCanvas ? glCanvas.width : vid?.videoWidth || 1280;
      const srcH = useGl && glCanvas ? glCanvas.height : vid?.videoHeight || 720;
      const maxLiveW = 960;
      const scale = Math.min(1, maxLiveW / Math.max(1, srcW));
      const recCanvas = document.createElement('canvas');
      recCanvas.width = Math.max(160, Math.round(srcW * scale) & ~1);
      recCanvas.height = Math.max(120, Math.round(srcH * scale) & ~1);
      const ctx = recCanvas.getContext('2d', { alpha: false });
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const mirror = camera.facingMode === 'user' && settings.mirrorSelfie;
      let active = true;
      let lastDrawTs = 0;
      let lastSrcTime = -1;
      let rafId = 0;

      const drawLiveFrame = (force = false): boolean => {
        const curGl = glCanvasRef.current;
        const curVid = getRealVideoSource();
        if (!force && curVid && curVid.currentTime === lastSrcTime) {
          return false;
        }
        if (curVid) lastSrcTime = curVid.currentTime;
        if (
          curGl &&
          webglActive &&
          glCanvasFreshRef.current &&
          !directVideoActive &&
          curGl.width > 10
        ) {
          ctx.drawImage(curGl, 0, 0, recCanvas.width, recCanvas.height);
          return true;
        }
        if (curVid && curVid.readyState >= 2) {
          const vw = curVid.videoWidth || srcW;
          const vh = curVid.videoHeight || srcH;
          const z = Math.max(1, digitalScaleRef.current || 1);
          const cropW = vw / z;
          const cropH = vh / z;
          const sx = (vw - cropW) / 2;
          const sy = (vh - cropH) / 2;
          ctx.save();
          if (mirror) {
            ctx.translate(recCanvas.width, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(curVid, sx, sy, cropW, cropH, 0, 0, recCanvas.width, recCanvas.height);
          ctx.restore();
          return true;
        }
        return false;
      };

      // Draw frame 0 immediately so clip starts sharp from millisecond 0
      drawLiveFrame(true);

      let videoTrackRef: (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
      const drawLoop = (ts: number) => {
        if (!active) return;
        if (ts - lastDrawTs >= 28) {
          lastDrawTs = ts;
          if (drawLiveFrame(false)) {
            videoTrackRef?.requestFrame?.();
          }
        }
        rafId = requestAnimationFrame(drawLoop);
      };
      rafId = requestAnimationFrame(drawLoop);

      let micStream: MediaStream | null = null;
      const stopMic = () => {
        if (micStream) {
          micStream.getTracks().forEach((track) => track.stop());
          micStream = null;
        }
      };

      try {
        if (typeof recCanvas.captureStream !== 'function') {
          active = false;
          cancelAnimationFrame(rafId);
          return null;
        }
        const stream = recCanvas.captureStream(30);
        const videoTrack = stream.getVideoTracks()[0] as
          | (MediaStreamTrack & { requestFrame?: () => void })
          | undefined;
        videoTrackRef = videoTrack;
        if (settings.livePhotoSound) {
          micStream = await requestMicStream();
          if (micStream) {
            micStream.getAudioTracks().forEach((track) => stream.addTrack(track));
          }
        }
        const hasAudio = stream.getAudioTracks().length > 0;
        const mimeType = pickSupportedVideoMimeType(hasAudio);
        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: 4_800_000,
            ...(hasAudio ? { audioBitsPerSecond: 160_000 } : {}),
          });
        } catch {
          recorder = new MediaRecorder(stream);
        }
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        const finished = new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
        });

        recorder.start(500);
        await new Promise((r) => setTimeout(r, durationMs));

        // Freeze the live loop right before the crisp HDR finale so we can crossfade cleanly!
        active = false;
        cancelAnimationFrame(rafId);

        if (onBuildFinale) {
          try {
            const finaleCanvas = await onBuildFinale();
            if (finaleCanvas && finaleCanvas.width > 10 && finaleCanvas.height > 10) {
              // Snapshot last live frame to crossfade smoothly into crisp HDR result
              const lastLive = document.createElement('canvas');
              lastLive.width = recCanvas.width;
              lastLive.height = recCanvas.height;
              const lctx = lastLive.getContext('2d');
              lctx?.drawImage(recCanvas, 0, 0);

              // Snappy ease-out cubic 4-step (~180ms) dissolve into crisp HDR finale
              const steps = 4;
              for (let i = 1; i <= steps; i++) {
                const tNorm = i / steps;
                const alpha = 1 - Math.pow(1 - tNorm, 3);
                ctx.globalAlpha = 1;
                if (lctx) ctx.drawImage(lastLive, 0, 0, recCanvas.width, recCanvas.height);
                ctx.globalAlpha = alpha;
                ctx.drawImage(finaleCanvas, 0, 0, recCanvas.width, recCanvas.height);
                ctx.globalAlpha = 1;
                videoTrack?.requestFrame?.();
                await new Promise((r) => setTimeout(r, 42));
              }

              // Hold the crisp HDR final frame clearly (~520ms) without bloating clip size
              ctx.globalAlpha = 1;
              ctx.drawImage(finaleCanvas, 0, 0, recCanvas.width, recCanvas.height);
              videoTrack?.requestFrame?.();
              await new Promise((r) => setTimeout(r, 520));
            }
          } catch {
            // keep recorded live motion cleanly if finale build fails
          }
        }

        if (recorder.state !== 'inactive') recorder.stop();
        const blob = await finished;
        if (blob.size < 1000) return null;
        return { blob, mimeType: recorder.mimeType || mimeType };
      } catch {
        return null;
      } finally {
        active = false;
        cancelAnimationFrame(rafId);
        stopMic();
      }
    },
    [
      activeLut,
      camera.facingMode,
      directVideoActive,
      effectiveAspectRatio,
      getRealVideoSource,
      settings.hdrPlus,
      settings.highlightDim,
      settings.livePhotoSound,
      settings.logProfile,
      settings.lutIntensity,
      settings.mirrorSelfie,
      settings.sharpness,
      settings.tone,
      webglActive,
    ]
  );

  const executePhotoOrLiveCapture = useCallback(async (opts?: { burstLabel?: string; skipLive?: boolean }) => {
    if (isVideo) return; // Strict video-only separation guard
    const vid = getRealVideoSource();
    if (!vid) {
      notify(t.quick.noCamTitle);
      return;
    }

    setIsCapturing(true);

    let liveTorchActive = false;
    try {
      const targetW =
        settings.photoResolution === '48 MP'
          ? settings.liteMode
            ? 1920
            : 2560
          : settings.photoResolution === '24 MP'
            ? 1920
            : 1280;

      const mainCanvas = document.createElement('canvas');
      const isMirror = camera.facingMode === 'user' && settings.mirrorSelfie;
      const isPortrait = mode === 'potret';
      const anyHdrOn = Boolean(
        settings.hdrPlus ||
          settings.aiHdrBoost ||
          settings.iphone18Hdr ||
          activeXml?.params.hdrBoost
      );
      const shouldLive = !opts?.skipLive && settings.livePhoto && !isVideo && mode !== 'malam';

      // Lightweight low-light luminance probe so Flash "Auto" fires naturally ONLY in dim scenes
      let isLowLight = false;
      if (settings.flashMode === 'auto') {
        try {
          let probe = flashProbeCanvasRef.current;
          if (!probe) {
            probe = document.createElement('canvas');
            probe.width = 24;
            probe.height = 18;
            flashProbeCanvasRef.current = probe;
          }
          const pctx = probe.getContext('2d', { willReadFrequently: true });
          if (pctx) {
            pctx.drawImage(vid, 0, 0, 24, 18);
            const data = pctx.getImageData(0, 0, 24, 18).data;
            let lumSum = 0;
            const pxCount = data.length / 4;
            for (let i = 0; i < data.length; i += 4) {
              lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            }
            isLowLight = lumSum / Math.max(1, pxCount) < 68;
          }
        } catch {
          isLowLight = false;
        }
      }

      const willFireFlash =
        settings.flashMode !== 'off' && (settings.flashMode !== 'auto' || isLowLight);

      let dims = { width: 0, height: 0 };
      const glCanvas = glCanvasRef.current;

      const captureTs = Date.now();
      let stillPrepared = false;

      const buildFinalStillCanvas = async (isLiveFinale: boolean): Promise<HTMLCanvasElement | null> => {
        if (stillPrepared && dims.width > 0) return mainCanvas;

        // Only read WebGL canvas when it is actively rendering live FX (never read stale frozen canvas when HDR/LUT/XML are OFF!)
        const useFreshGlCanvas = Boolean(
          glCanvas &&
            webglActive &&
            glCanvasFreshRef.current &&
            !directVideoActive &&
            glCanvas.width > 10
        );

        if (useFreshGlCanvas && glCanvas) {
          mainCanvas.width = Math.min(targetW, Math.max(glCanvas.width, 1280));
          mainCanvas.height = Math.round(
            (mainCanvas.width * glCanvas.height) / Math.max(1, glCanvas.width)
          );
          const burstSamples = isLiveFinale ? 1 : 1;
          dims = await captureSharpestFrame(glCanvas, mainCanvas, burstSamples, 0);
        }

        let frameValid = dims.width > 0 && !isCanvasNearlyBlack(mainCanvas);
        if (!frameValid) {
          const baseFallbackTone = mergeXmlIntoTone(
            {
              ...settings.tone,
              exposure: mode === 'malam' ? settings.tone.exposure + 0.35 : settings.tone.exposure,
            },
            activeXml,
            settings.xmlIntensity ?? 100
          );
          const fallbackTone =
            mode === 'xpan' && activeXpanFilter.id !== 'xpan_normal'
              ? mergeXpanFilmIntoTone(baseFallbackTone, activeXpanFilter)
              : baseFallbackTone;
          const applyCircleBokeh = (mode === 'foto' || mode === 'potret') && fotoBokeh > 0;
          const applyCinemaBokeh = mode === 'sinematik' && settings.cinematicBokeh > 0;
          dims = renderSourceToCanvas(mainCanvas, vid, {
            zoom: digitalScaleRef.current,
            aspectRatio: effectiveAspectRatio,
            mirror: isMirror,
            lut: activeLut,
            lutIntensity: settings.lutIntensity,
            tone: fallbackTone,
            logProfile: settings.logProfile,
            hdrPlus: settings.hdrPlus || Boolean(activeXml?.params.hdrBoost),
            aiHdrBoost: false,
            highlightDim: Math.min(
              100,
              settings.highlightDim +
                (activeXml ? activeXml.params.highlightDim * ((settings.xmlIntensity ?? 100) / 100) : 0)
            ),
            sharpness: Math.min(
              100,
              settings.sharpness +
                (activeXml ? activeXml.params.sharpness * ((settings.xmlIntensity ?? 100) / 100) : 0) +
                (activeXpanFilter.sharpness || 0)
            ),
            isPortrait: applyCinemaBokeh || applyCircleBokeh || (isPortrait && settings.portraitLight !== 'natural'),
            portraitLight: isPortrait ? settings.portraitLight : 'natural',
            portraitAperture: applyCircleBokeh
              ? Math.max(2.2, 12 - (fotoBokeh / 100) * 9.0)
              : applyCinemaBokeh
                ? Math.max(1.2, 12 - (settings.cinematicBokeh / 100) * 10.8)
                : 12,
            portraitFocusX: settings.cinematicFocusX ?? 0.5,
            portraitFocusY: settings.cinematicFocusY ?? 0.48,
            targetWidth: targetW,
          });
          frameValid = dims.width > 0 && !isCanvasNearlyBlack(mainCanvas);
        }

        // Real Flash Brightness exposure illumination lift (makes 10%–100% slider visibly effective on ALL phones!)
        if (willFireFlash && frameValid) {
          const pct = Math.max(10, Math.min(100, settings.flashBrightness ?? 75));
          const gain = 0.84 + (pct / 100) * 0.48;
          if (Math.abs(gain - 1) > 0.02) {
            const tmpFlash = document.createElement('canvas');
            try {
              tmpFlash.width = mainCanvas.width;
              tmpFlash.height = mainCanvas.height;
              const fctx = tmpFlash.getContext('2d');
              const mctx = mainCanvas.getContext('2d');
              if (fctx && mctx) {
                fctx.drawImage(mainCanvas, 0, 0);
                mctx.save();
                mctx.filter = `brightness(${gain.toFixed(3)})`;
                mctx.drawImage(tmpFlash, 0, 0);
                mctx.restore();
                if (pct >= 70) {
                  mctx.save();
                  mctx.globalCompositeOperation = 'screen';
                  mctx.fillStyle = `rgba(255, 248, 236, ${(((pct - 65) / 35) * 0.14).toFixed(3)})`;
                  mctx.fillRect(0, 0, mainCanvas.width, mainCanvas.height);
                  mctx.restore();
                }
              }
            } catch {
              // ignore if canvas filter unsupported
            } finally {
              tmpFlash.width = 0;
              tmpFlash.height = 0;
            }
          }
        }

        // Apply fast LUT-based HDR HD+ / GCam iPhone 18 only when GPU WebGL did NOT already render it!
        const gpuAlreadyHdr = Boolean(
          useFreshGlCanvas &&
            (settings.hdrPlus || settings.aiHdrBoost || settings.iphone18Hdr)
        );
        if (
          !gpuAlreadyHdr &&
          (settings.aiHdrBoost || settings.iphone18Hdr || (isLiveFinale && anyHdrOn)) &&
          frameValid
        ) {
          applyComputationalHdrHd(mainCanvas, {
            hdrBoost: true,
            iphone18Hdr: settings.iphone18Hdr,
            highlightDim: Math.max(18, settings.highlightDim),
            sharpness: Math.max(isLiveFinale ? 32 : 22, settings.sharpness),
            skipSharpen: Boolean(useFreshGlCanvas),
          });
        }

        if (!frameValid) {
          await new Promise((r) => setTimeout(r, 80));
          dims = renderSourceToCanvas(mainCanvas, vid, {
            zoom: digitalScaleRef.current,
            aspectRatio: effectiveAspectRatio,
            mirror: isMirror,
            lut: undefined,
            lutIntensity: 0,
            tone: settings.tone,
            logProfile: settings.logProfile,
            hdrPlus: false,
            targetWidth: targetW,
          });
        }

        // Sleek Voidcam + Device Name watermark stamp (resizable 50%–200%!)
        if (settings.showWatermark && dims.width > 0) {
          const badges: string[] = [];
          if (mode === 'xpan') {
            badges.push(
              activeXpanFilter.id !== 'xpan_normal'
                ? `XPAN · ${activeXpanFilter.shortName.toUpperCase()}`
                : 'XPAN'
            );
          }
          if (settings.logProfile) badges.push('LOG');
          if (anyHdrOn) badges.push('HDR+');
          drawWatermarkStamp(mainCanvas, {
            appName: 'VOIDCAM',
            deviceName: activeDeviceName,
            focalMm: zoomToFocalMm(currentZoom),
            zoom: currentZoom,
            badgeText: badges.join(' · ') || undefined,
            timestamp: captureTs,
            template: settings.watermarkTemplate,
            showTime: settings.watermarkShowTime,
            showLocation: settings.watermarkShowLocation,
            showDay: settings.watermarkShowDay,
            locationText: settings.watermarkCustomLocation,
            language: settings.language,
            glassAlpha: settings.watermarkGlassAlpha,
            accentHex: accent.hex,
            scale: Math.max(0.5, Math.min(2, (settings.watermarkScale || 100) / 100)),
          });
        }

        stillPrepared = dims.width > 0;
        return stillPrepared ? mainCanvas : null;
      };

      // Live Photo flash: scales smoothly with user's saved Kecepatan Flash & Kecerahan Flash settings!
      let liveClip: { blob: Blob; mimeType: string } | null = null;
      if (shouldLive) {
        setLiveRecProgress(true);
        notify(t.quick.processingLive);
        const flashSpd = Math.max(0.4, Math.min(3.0, settings.flashSpeed || 1.0));
        const flashWindowMs = willFireFlash
          ? Math.min(5200, Math.round(2200 / flashSpd))
          : 0;
        const effectiveLiveMs = Math.max(
          Math.round(settings.liveDuration * 1000),
          flashWindowMs
        );
        let flashTask: Promise<void> | null = null;
        if (willFireFlash) {
          if (camera.torchSupported) liveTorchActive = true;
          flashTask = (async () => {
            await new Promise((r) => setTimeout(r, 20));
            await camera.runFlashSequence(
              settings.flashMode,
              (lit) => {
                if (!camera.torchSupported) {
                  setSoftFlashLit(lit);
                }
              },
              {
                isLive: true,
                isLowLight,
                speed: flashSpd,
                brightness: settings.flashBrightness,
              }
            );
          })();
        }
        liveClip = await recordSmoothLiveClip(effectiveLiveMs, async () => {
          if (flashTask) {
            await flashTask;
            flashTask = null;
          }
          if (settings.shutterSound) playShutterSound('shutter');
          return await buildFinalStillCanvas(true);
        });
        if (flashTask) {
          await flashTask;
        }
        setLiveRecProgress(false);
      } else if (willFireFlash) {
        await camera.runFlashSequence(
          settings.flashMode,
          (lit) => {
            if (!camera.torchSupported) {
              setSoftFlashLit(lit);
            }
          },
          {
            isLive: false,
            isLowLight,
            speed: settings.flashSpeed,
            brightness: settings.flashBrightness,
          }
        );
        await new Promise((r) => setTimeout(r, 30));
      }

      if (!shouldLive) {
        if (settings.shutterSound) playShutterSound('shutter');
        setFlashOverlay(true);
        window.setTimeout(() => setFlashOverlay(false), 125);
      }

      if (!stillPrepared) {
        await buildFinalStillCanvas(Boolean(liveClip));
      }

      const dataUrl = mainCanvas.toDataURL('image/jpeg', 0.93);
      if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 500) {
        throw new Error('empty_capture');
      }

      const media: CapturedMedia = {
        id: `void_${captureTs}_${Math.floor(Math.random() * 1000)}`,
        type: liveClip ? 'live' : 'photo',
        mode,
        createdAt: captureTs,
        dataUrl,
        liveVideoBlob: liveClip?.blob,
        liveVideoMimeType: liveClip?.mimeType,
        liveDurationMs: liveClip ? Math.round(settings.liveDuration * 1000) : undefined,
        deviceName: activeDeviceName,
        width: dims.width,
        height: dims.height,
        zoom: currentZoom,
        focalLengthMm: zoomToFocalMm(currentZoom),
        resolutionLabel: mode === 'xpan' ? 'XPAN 65:24' : settings.photoResolution,
        aspectRatio: effectiveAspectRatio,
        lutName:
          mode === 'xpan' && activeXpanFilter.id !== 'xpan_normal'
            ? `XPan · ${activeXpanFilter.name}`
            : activeLut?.name || 'Original',
        ev: settings.tone.exposure,
        aperture: isPortrait ? settings.portraitAperture : undefined,
        portraitLight: isPortrait ? settings.portraitLight : undefined,
        hdrEnhanced: anyHdrOn,
        logProfile: settings.logProfile,
        favorite: false,
      };

      // Push into UI & run album blue ring immediately — persist to IndexedDB & gallery in background!
      setMediaItems((prev) => [media, ...prev]);
      triggerAlbumSaveAnim();
      void saveMediaItem(media).catch(() => {});
      if (settings.autoSaveToGallery) {
        void exportMediaToDeviceGallery(media);
      }
      notify(
        opts?.burstLabel
          ? opts.burstLabel
          : media.type === 'live'
            ? anyHdrOn
              ? t.quick.hdrSaved
              : t.quick.liveSaved
            : anyHdrOn
              ? t.quick.hdrSaved
              : t.quick.photoSaved
      );
    } catch {
      notify(t.quick.noCamTitle);
    } finally {
      if (liveTorchActive) {
        void camera.setTorch(false);
      }
      setSoftFlashLit(false);
      setFlashOverlay(false);
      setLiveRecProgress(false);
      setIsCapturing(false);
    }
  }, [
    accent.hex,
    activeDeviceName,
    activeLut,
    activeXml,
    activeXpanFilter,
    camera,
    currentZoom,
    directVideoActive,
    effectiveAspectRatio,
    fotoBokeh,
    getRealVideoSource,
    isVideo,
    mode,
    notify,
    recordSmoothLiveClip,
    settings,
    t.quick.hdrSaved,
    t.quick.liveSaved,
    t.quick.noCamTitle,
    t.quick.photoSaved,
    t.quick.processingLive,
    webglActive,
  ]);

  // Guarantee microphone indicator turns off if the component unmounts mid-recording
  useEffect(() => {
    return () => {
      if (recordMicStreamRef.current) {
        recordMicStreamRef.current.getTracks().forEach((track) => track.stop());
        recordMicStreamRef.current = null;
      }
      if (speedMicStreamRef.current) {
        speedMicStreamRef.current.getTracks().forEach((track) => track.stop());
        speedMicStreamRef.current = null;
      }
      if (speedAudioRecorderRef.current && speedAudioRecorderRef.current.state !== 'inactive') {
        try {
          speedAudioRecorderRef.current.stop();
        } catch {
          // ignore
        }
        speedAudioRecorderRef.current = null;
      }
    };
  }, []);

  const stopVideoRecording = useCallback(() => {
    if (recordIntervalRef.current) {
      window.clearInterval(recordIntervalRef.current);
      recordIntervalRef.current = null;
    }
    if (recordRafRef.current) {
      cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }

    // Real Slow-Mo / Time-lapse frame-paced export
    const activeSpeedMode = speedModeRef.current;
    if (activeSpeedMode !== 'none') {
      if (speedCaptureTimerRef.current) {
        window.clearInterval(speedCaptureTimerRef.current);
        speedCaptureTimerRef.current = null;
      }
      speedModeRef.current = 'none';
      setIsRecording(false);
      if (settings.shutterSound) playShutterSound('videoStop');

      const frames = speedFramesRef.current.slice();
      speedFramesRef.current = [];
      const dims = speedDimsRef.current;
      const meta = speedMetaRef.current;
      const factor = speedFactorRef.current;
      const poster = speedPosterRef.current;

      const audioRec = speedAudioRecorderRef.current;
      const audioChunks = speedAudioChunksRef.current;
      const audioMime = speedAudioMimeRef.current;
      const speedMic = speedMicStreamRef.current;
      speedAudioRecorderRef.current = null;
      speedAudioChunksRef.current = [];
      speedMicStreamRef.current = null;

      const finalizeAudioBlob = async (): Promise<Blob | null> => {
        try {
          if (audioRec && audioRec.state !== 'inactive') {
            await new Promise<void>((resolve) => {
              let settled = false;
              const done = () => {
                if (!settled) {
                  settled = true;
                  resolve();
                }
              };
              const prevOnStop = audioRec.onstop;
              audioRec.onstop = (ev) => {
                prevOnStop?.call(audioRec, ev);
                done();
              };
              window.setTimeout(done, 600);
              try {
                audioRec.stop();
              } catch {
                done();
              }
            });
          }
          if (audioChunks.length > 0) {
            const blob = new Blob(audioChunks, { type: audioRec?.mimeType || audioMime });
            return blob.size > 400 ? blob : null;
          }
          return null;
        } finally {
          if (speedMic) {
            speedMic.getTracks().forEach((track) => track.stop());
          }
        }
      };

      if (frames.length === 0 || dims.width < 16) {
        void finalizeAudioBlob();
        notify(t.quick.noCamTitle);
        return;
      }

      setIsProcessingVideo(true);
      notify(
        activeSpeedMode === 'slomo'
          ? `Memproses Slow-Mo ${factor}×...`
          : `Merender Selang Waktu ${factor}×...`
      );
      void (async () => {
        try {
          const audioBlob = await finalizeAudioBlob();
          const encoded = await encodeSpeedVideoFromFrames({
            frames,
            mode: activeSpeedMode,
            fps: 30,
            slomoSpeed: factor === 0.125 ? 0.125 : factor === 0.25 ? 0.25 : 0.5,
            speedFactor: factor,
            width: dims.width,
            height: dims.height,
            audioBlob,
            onProgress: (pct) => {
              if (pct === 25 || pct === 50 || pct === 75 || pct === 95) {
                notify(
                  activeSpeedMode === 'slomo'
                    ? `Memproses Slow-Mo ${pct}%...`
                    : `Merender Selang Waktu ${pct}%...`
                );
              }
            },
          });
          if (!encoded) {
            notify(
              settings.language === 'id'
                ? 'Gagal memproses video, coba rekam ulang'
                : 'Failed to process video'
            );
            return;
          }
          const item: CapturedMedia = {
            id: `vid_${Date.now()}`,
            type: 'video',
            mode: activeSpeedMode,
            createdAt: Date.now(),
            dataUrl: poster,
            videoBlob: encoded.blob,
            videoMimeType: encoded.mimeType,
            videoDurationSec: encoded.durationSec,
            videoFps: 30,
            stabilizerMode: meta.stabilizerMode,
            deviceName: meta.deviceName,
            width: dims.width,
            height: dims.height,
            zoom: meta.zoom,
            focalLengthMm: meta.focalMm,
            resolutionLabel:
              activeSpeedMode === 'slomo'
                ? `Slo-Mo ${factor}×`
                : `Timelapse ${factor}×`,
            aspectRatio: meta.aspectRatio,
            lutName: meta.lutName,
            ev: meta.ev,
            logProfile: meta.logProfile,
            favorite: false,
          };
          await saveMediaItem(item);
          setMediaItems((prev) => [item, ...prev]);
          triggerAlbumSaveAnim();
          if (settings.autoSaveToGallery) {
            void exportMediaToDeviceGallery(item);
          }
          notify(
            activeSpeedMode === 'slomo'
              ? `Slow-Mo ${factor}× tersimpan!`
              : `Selang Waktu ${factor}× tersimpan!`
          );
        } finally {
          frames.length = 0;
          setIsProcessingVideo(false);
        }
      })();
      return;
    }

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else if (recordMicStreamRef.current) {
      recordMicStreamRef.current.getTracks().forEach((track) => track.stop());
      recordMicStreamRef.current = null;
    }
    setIsRecording(false);
    if (settings.shutterSound) playShutterSound('videoStop');
  }, [notify, settings.autoSaveToGallery, settings.language, settings.shutterSound, t.quick.noCamTitle]);

  const startVideoRecording = useCallback(async () => {
    if (isStartingRecordRef.current || isRecordingRef.current) return;
    isStartingRecordRef.current = true;
    try {
      const vid = getRealVideoSource();
      if (!vid) {
        notify(t.quick.noCamTitle);
        return;
      }
      if (typeof MediaRecorder === 'undefined') {
        notify('MediaRecorder unavailable on this browser');
        return;
      }

      const micStream = await requestMicStream();
      if (micStream) {
        setMicPermission('granted');
      } else {
        setMicPermission('denied');
        notify(
          settings.language === 'id'
            ? 'Mikrofon tidak diizinkan — merekam tanpa suara'
            : 'Microphone unavailable — recording without audio'
        );
      }

      const liveVid = getRealVideoSource();
      if (!liveVid) {
        micStream?.getTracks().forEach((track) => track.stop());
        notify(t.quick.noCamTitle);
        return;
      }

      const targetDims = getVideoTargetDims(settings.videoResSize);
      const glCanvas = glCanvasRef.current;

      // Genuine Slow-Mo (0.5× / 0.25×) & Time-lapse (2× / 4× / 8× / 15×) super-light frame-capture pipeline
      if (mode === 'slomo' || mode === 'waktu') {
        const capCanvas = document.createElement('canvas');
        const maxCapW = settings.liteMode ? 540 : 720;
        const evenTargetW = Math.max(160, Math.min(targetDims.width, maxCapW) & ~1);
        const initialDims = renderSourceToCanvas(capCanvas, liveVid, {
          zoom: digitalScaleRef.current,
          aspectRatio: effectiveAspectRatio,
          mirror: camera.facingMode === 'user' && settings.mirrorSelfie,
          lut: activeLut,
          lutIntensity: settings.lutIntensity,
          tone: settings.tone,
          logProfile: settings.logProfile,
          hdrPlus: settings.hdrPlus,
          highlightDim: settings.highlightDim,
          sharpness: settings.sharpness,
          targetWidth: evenTargetW,
        });
        if (initialDims.width < 16) {
          micStream?.getTracks().forEach((track) => track.stop());
          notify(t.quick.noCamTitle);
          return;
        }
        const posterDataUrl = capCanvas.toDataURL('image/jpeg', 0.8);
        const evenW = Math.max(160, capCanvas.width & ~1);
        const evenH = Math.max(120, capCanvas.height & ~1);
        if (capCanvas.width !== evenW || capCanvas.height !== evenH) {
          capCanvas.width = evenW;
          capCanvas.height = evenH;
        }

        speedModeRef.current = mode;
        speedFramesRef.current = [];
        speedCaptureBusyRef.current = false;
        speedDimsRef.current = { width: evenW, height: evenH };
        speedFactorRef.current = mode === 'slomo' ? slomoSpeed : timelapseSpeed;
        speedPosterRef.current = posterDataUrl;
        speedMetaRef.current = {
          lutName: activeLut?.name || 'Original',
          ev: settings.tone.exposure,
          logProfile: settings.logProfile,
          stabilizerMode: settings.stabilizerMode,
          deviceName: activeDeviceName,
          zoom: currentZoom,
          focalMm: zoomToFocalMm(currentZoom),
          resolutionLabel: getVideoResLabel(settings.videoResSize, settings.videoFps),
          aspectRatio: effectiveAspectRatio,
          videoFps: settings.videoFps,
        };

        // Record microphone audio in parallel to speed-shift & mux on export
        speedMicStreamRef.current = micStream;
        speedAudioRecorderRef.current = null;
        const speedAudioChunks: BlobPart[] = [];
        speedAudioChunksRef.current = speedAudioChunks;
        if (micStream) {
          try {
            const audioMime = pickSupportedAudioMimeType();
            speedAudioMimeRef.current = audioMime;
            let audioRec: MediaRecorder;
            try {
              audioRec = new MediaRecorder(micStream, {
                mimeType: audioMime,
                audioBitsPerSecond: 160_000,
              });
            } catch {
              audioRec = new MediaRecorder(micStream);
            }
            speedAudioMimeRef.current = audioRec.mimeType || audioMime;
            audioRec.ondataavailable = (e) => {
              if (e.data && e.data.size > 0) speedAudioChunks.push(e.data);
            };
            audioRec.start(500);
            speedAudioRecorderRef.current = audioRec;
          } catch {
            micStream.getTracks().forEach((track) => track.stop());
            speedMicStreamRef.current = null;
            speedAudioRecorderRef.current = null;
          }
        }

        const maxFrames =
          mode === 'slomo'
            ? slomoSpeed === 0.125
              ? 120
              : slomoSpeed === 0.25
                ? 180
                : 240
            : 260;
        const intervalMs =
          mode === 'slomo'
            ? 33
            : Math.max(66, Math.round((timelapseSpeed * 1000) / 30));

        const grabFrame = () => {
          if (speedModeRef.current === 'none' || speedCaptureBusyRef.current) return;
          if (speedFramesRef.current.length >= maxFrames) return;
          const curVid = getRealVideoSource();
          if (!curVid) return;
          speedCaptureBusyRef.current = true;

          const curGl = glCanvasRef.current;
          if (
            curGl &&
            webglActive &&
            glCanvasFreshRef.current &&
            !directVideoActive &&
            curGl.width > 10
          ) {
            const ctx = capCanvas.getContext('2d', { alpha: false });
            ctx?.drawImage(curGl, 0, 0, evenW, evenH);
          } else {
            renderSourceToCanvas(capCanvas, curVid, {
              zoom: digitalScaleRef.current,
              aspectRatio: effectiveAspectRatio,
              mirror: camera.facingMode === 'user' && settings.mirrorSelfie,
              lut: activeLut,
              lutIntensity: settings.lutIntensity,
              tone: settings.tone,
              logProfile: settings.logProfile,
              hdrPlus: settings.hdrPlus,
              highlightDim: settings.highlightDim,
              sharpness: settings.sharpness,
              targetWidth: evenW,
            });
          }

          capCanvas.toBlob(
            (blob) => {
              speedCaptureBusyRef.current = false;
              if (blob && blob.size > 200 && speedModeRef.current !== 'none') {
                speedFramesRef.current.push(blob);
              }
            },
            'image/jpeg',
            0.8
          );
        };

        grabFrame();
        speedCaptureTimerRef.current = window.setInterval(grabFrame, intervalMs);
        recordStartRef.current = Date.now();
        setIsRecording(true);
        setRecordingSec(0);
        if (settings.shutterSound) playShutterSound('videoStart');
        recordIntervalRef.current = window.setInterval(() => {
          setRecordingSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
        }, 300);
        return;
      }

      const fps = settings.videoFps;
      let streamCanvas: HTMLCanvasElement;
      if (
        glCanvas &&
        webglActive &&
        glCanvasFreshRef.current &&
        !directVideoActive &&
        glCanvas.width > 10
      ) {
        streamCanvas = glCanvas;
      } else {
        const fb = document.createElement('canvas');
        recordFallbackCanvasRef.current = fb;
        renderSourceToCanvas(fb, liveVid, {
          zoom: digitalScaleRef.current,
          aspectRatio: effectiveAspectRatio,
          mirror: camera.facingMode === 'user' && settings.mirrorSelfie,
          lut: activeLut,
          lutIntensity: settings.lutIntensity,
          tone: settings.tone,
          logProfile: settings.logProfile,
          hdrPlus: settings.hdrPlus,
          highlightDim: settings.highlightDim,
          sharpness: settings.sharpness,
          targetWidth: Math.min(targetDims.width, 1280),
        });
        streamCanvas = fb;

        let lastFbTime = -1;
        const drawFb = () => {
          if (!recorderRef.current || recorderRef.current.state === 'inactive') return;
          const curVid = getRealVideoSource();
          if (curVid && recordFallbackCanvasRef.current && curVid.currentTime !== lastFbTime) {
            lastFbTime = curVid.currentTime;
            renderSourceToCanvas(recordFallbackCanvasRef.current, curVid, {
              zoom: digitalScaleRef.current,
              aspectRatio: effectiveAspectRatio,
              mirror: camera.facingMode === 'user' && settings.mirrorSelfie,
              lut: activeLut,
              lutIntensity: settings.lutIntensity,
              tone: settings.tone,
              logProfile: settings.logProfile,
              hdrPlus: settings.hdrPlus,
              highlightDim: settings.highlightDim,
              sharpness: settings.sharpness,
              targetWidth: Math.min(targetDims.width, 960),
            });
          }
          recordRafRef.current = requestAnimationFrame(drawFb);
        };
        recordRafRef.current = requestAnimationFrame(drawFb);
      }

      const posterDataUrl = streamCanvas.toDataURL('image/jpeg', 0.74);
      const outW = streamCanvas.width;
      const outH = streamCanvas.height;

      if (typeof streamCanvas.captureStream !== 'function') {
        micStream?.getTracks().forEach((track) => track.stop());
        if (recordRafRef.current) {
          cancelAnimationFrame(recordRafRef.current);
          recordRafRef.current = null;
        }
        notify(
          settings.language === 'id'
            ? 'Perangkat ini belum mendukung rekam video web'
            : 'Canvas recording unsupported on this browser'
        );
        return;
      }

      const stream = streamCanvas.captureStream(fps);
      if (micStream) {
        micStream.getAudioTracks().forEach((track) => stream.addTrack(track));
      }
      recordMicStreamRef.current = micStream;
      const hasAudio = stream.getAudioTracks().length > 0;
      const mimeType = pickSupportedVideoMimeType(hasAudio);
      const bitrate =
        settings.videoResSize === '8K'
          ? 18_000_000
          : settings.videoResSize === '4K'
            ? 14_000_000
            : settings.videoResSize === '2K'
              ? 10_500_000
              : 8_000_000;

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: bitrate,
          ...(hasAudio ? { audioBitsPerSecond: 160_000 } : {}),
        });
      } catch {
        recorder = new MediaRecorder(stream);
      }
      recordChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
      };

      const savedMime = recorder.mimeType || mimeType;
      recordStartRef.current = Date.now();
      recorder.onstop = async () => {
        if (recordMicStreamRef.current) {
          recordMicStreamRef.current.getTracks().forEach((track) => track.stop());
          recordMicStreamRef.current = null;
        } else if (micStream) {
          micStream.getTracks().forEach((track) => track.stop());
        }
        const durationSec = Math.max(0.5, (Date.now() - recordStartRef.current) / 1000);
        const blob = new Blob(recordChunksRef.current, { type: savedMime });
        const item: CapturedMedia = {
          id: `vid_${Date.now()}`,
          type: 'video',
          mode,
          createdAt: Date.now(),
          dataUrl: posterDataUrl,
          videoBlob: blob,
          videoMimeType: savedMime,
          videoDurationSec: durationSec,
          videoFps: settings.videoFps,
          stabilizerMode: settings.stabilizerMode,
          deviceName: activeDeviceName,
          width: outW,
          height: outH,
          zoom: currentZoom,
          focalLengthMm: zoomToFocalMm(currentZoom),
          resolutionLabel: getVideoResLabel(settings.videoResSize, settings.videoFps),
          aspectRatio: effectiveAspectRatio,
          lutName: activeLut?.name || 'Original',
          ev: settings.tone.exposure,
          logProfile: settings.logProfile,
          favorite: false,
        };
        await saveMediaItem(item);
        setMediaItems((prev) => [item, ...prev]);
        triggerAlbumSaveAnim();
        if (settings.autoSaveToGallery) {
          void exportMediaToDeviceGallery(item);
        }
        notify(t.quick.videoSaved);
      };

      try {
        recorderRef.current = recorder;
        recorder.start(500);
      } catch {
        if (recordMicStreamRef.current) {
          recordMicStreamRef.current.getTracks().forEach((track) => track.stop());
          recordMicStreamRef.current = null;
        }
        if (recordRafRef.current) {
          cancelAnimationFrame(recordRafRef.current);
          recordRafRef.current = null;
        }
        recorderRef.current = null;
        notify(
          settings.language === 'id'
            ? 'Gagal memulai perekaman video'
            : 'Failed to start video recording'
        );
        return;
      }

      setIsRecording(true);
      setRecordingSec(0);
      if (settings.shutterSound) playShutterSound('videoStart');

      recordIntervalRef.current = window.setInterval(() => {
        setRecordingSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 300);
    } finally {
      isStartingRecordRef.current = false;
    }
  }, [
    activeDeviceName,
    activeLut,
    camera.facingMode,
    currentZoom,
    directVideoActive,
    effectiveAspectRatio,
    getRealVideoSource,
    mode,
    notify,
    settings,
    slomoSpeed,
    t.quick.noCamTitle,
    t.quick.videoSaved,
    timelapseSpeed,
    webglActive,
  ]);

  const triggerPhotoBurstOrSingle = useCallback(async () => {
    const count = !settings.livePhoto && settings.burstCount > 1 ? settings.burstCount : 1;
    if (count === 1) {
      await executePhotoOrLiveCapture();
      return;
    }
    for (let i = 0; i < count; i++) {
      await executePhotoOrLiveCapture({
        burstLabel: `Burst ${i + 1}/${count}`,
        skipLive: true,
      });
      if (i < count - 1) {
        await new Promise((r) => setTimeout(r, 180));
      }
    }
  }, [executePhotoOrLiveCapture, settings.burstCount, settings.livePhoto]);

  const handleShutter = useCallback(() => {
    if (isCapturing || isProcessingVideo || countdown !== null) return;
    if (isVideo) {
      if (isRecording) stopVideoRecording();
      else void startVideoRecording();
      return;
    }

    if (settings.timerSec > 0) {
      let left = settings.timerSec;
      setCountdown(left);
      if (settings.shutterSound) playShutterSound('tick');
      const iv = window.setInterval(() => {
        left -= 1;
        if (left <= 0) {
          window.clearInterval(iv);
          setCountdown(null);
          void triggerPhotoBurstOrSingle();
        } else {
          setCountdown(left);
          if (settings.shutterSound) playShutterSound('tick');
        }
      }, 1000);
      return;
    }

    void triggerPhotoBurstOrSingle();
  }, [
    countdown,
    isCapturing,
    isProcessingVideo,
    isRecording,
    isVideo,
    settings.shutterSound,
    settings.timerSec,
    startVideoRecording,
    stopVideoRecording,
    triggerPhotoBurstOrSingle,
  ]);

  // Hardware Volume Button & Bluetooth Shutter Remote (capture-phase, repeat-guarded!)
  const handleShutterRef = useRef(handleShutter);
  handleShutterRef.current = handleShutter;

  useEffect(() => {
    if (!settings.volumeShutter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const code = e.keyCode || e.which;
      const isVolumeKey =
        e.key === 'AudioVolumeUp' ||
        e.key === 'AudioVolumeDown' ||
        e.key === 'VolumeUp' ||
        e.key === 'VolumeDown' ||
        e.key === 'Camera' ||
        e.key === 'CameraFocus' ||
        e.code === 'AudioVolumeUp' ||
        e.code === 'AudioVolumeDown' ||
        code === 175 ||
        code === 174 ||
        code === 24 ||
        code === 25 ||
        (code === 27 && e.key !== 'Escape');
      if (isVolumeKey) {
        e.preventDefault();
        e.stopPropagation();
        if (!drawerOpen && !galleryOpen && !welcomeOpen) {
          handleShutterRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [drawerOpen, galleryOpen, settings.volumeShutter, welcomeOpen]);

  // Real-time mini luminance histogram in Pro Optical mode (paused in Lite / Reduce FX / menu / recording)
  useEffect(() => {
    if (
      settings.viewfinderStyle !== 'pro' ||
      settings.liteMode ||
      settings.reduceMotionEffects ||
      drawerOpen ||
      galleryOpen ||
      isRecording
    ) {
      return;
    }
    const canvas = histogramCanvasRef.current;
    if (!canvas) return;
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 64;
    sampleCanvas.height = 48;
    const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return;

    const timer = window.setInterval(() => {
      const vid = getRealVideoSource();
      if (!vid) return;

      try {
        sctx.drawImage(vid, 0, 0, 64, 48);
        const data = sctx.getImageData(0, 0, 64, 48).data;
        const bins = new Uint32Array(32);
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          bins[Math.min(31, Math.floor(lum / 8))] += 1;
        }
        let max = 1;
        for (let i = 0; i < 32; i++) if (bins[i] > max) max = bins[i];

        const hctx = canvas.getContext('2d');
        if (!hctx) return;
        const cw = canvas.width;
        const ch = canvas.height;
        hctx.clearRect(0, 0, cw, ch);
        hctx.beginPath();
        hctx.moveTo(0, ch);
        for (let i = 0; i < 32; i++) {
          const x = (i / 31) * cw;
          const y = ch - (bins[i] / max) * (ch - 3);
          hctx.lineTo(x, y);
        }
        hctx.lineTo(cw, ch);
        hctx.closePath();
        hctx.fillStyle = 'rgba(255,255,255,0.65)';
        hctx.fill();
      } catch {
        // ignore transient draw
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [
    drawerOpen,
    galleryOpen,
    getRealVideoSource,
    isRecording,
    settings.liteMode,
    settings.reduceMotionEffects,
    settings.viewfinderStyle,
  ]);

  const handleViewfinderClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!camera.isLiveCamera) return;
    const now = Date.now();
    if (now - lastViewTapRef.current < 280) {
      updateSettings({
        tone: { ...settings.tone, exposure: 0 },
        cinematicFocusX: 0.5,
        cinematicFocusY: 0.48,
      });
      setFocusPoint(null);
      if (settings.doubleTapResetZoom) {
        handlePresetZoom(1);
        notify(settings.language === 'id' ? 'Fokus, EV & Zoom 1× direset' : 'Focus, EV & 1× Zoom reset');
      } else {
        notify(settings.language === 'id' ? 'Fokus & EV direset' : 'Focus & EV reset');
      }
      lastViewTapRef.current = 0;
      return;
    }
    lastViewTapRef.current = now;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.min(84, Math.max(16, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.min(82, Math.max(16, ((e.clientY - rect.top) / rect.height) * 100));
    setFocusPoint({ x: xPct, y: yPct });
    // Move optical bokeh focal plane directly to the tapped point in Sinematik, Foto & Potret Bokeh modes!
    if (mode === 'sinematik' || ((mode === 'foto' || mode === 'potret') && fotoBokeh > 0)) {
      updateSettings({
        cinematicFocusX: Number((xPct / 100).toFixed(3)),
        cinematicFocusY: Number((yPct / 100).toFixed(3)),
      });
    }
    if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => setFocusPoint(null), 3200);
  };

  // Two-finger pinch-to-zoom + Single-finger swipe left/right between camera modes!
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      modeSwipeRef.current = null;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        startDist: Math.hypot(dx, dy),
        startZoom: currentZoom,
      };
    } else if (e.touches.length === 1 && !isRecording) {
      modeSwipeRef.current = {
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        active: true,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scale = dist / Math.max(1, pinchRef.current.startDist);
      handleZoomChange(Number((pinchRef.current.startZoom * scale).toFixed(2)));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    pinchRef.current = null;
    if (modeSwipeRef.current?.active && e.changedTouches.length === 1 && !isRecording) {
      const dx = e.changedTouches[0].clientX - modeSwipeRef.current.startX;
      const dy = e.changedTouches[0].clientY - modeSwipeRef.current.startY;
      modeSwipeRef.current = null;
      if (Math.abs(dx) > 68 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        const idx = CAROUSEL_MODES.indexOf(mode);
        const nextIdx = dx < 0 ? idx + 1 : idx - 1;
        if (nextIdx >= 0 && nextIdx < CAROUSEL_MODES.length) {
          handleModeChange(CAROUSEL_MODES[nextIdx]);
        }
      }
    }
  };

  const handleFlashOrTorch = () => {
    if (isVideo) {
      const next = !videoTorchOn;
      setVideoTorchOn(next);
      camera.setTorch(next);
      notify(next ? 'Video Lamp On' : 'Video Lamp Off');
      return;
    }
    const next =
      PHOTO_FLASH_ORDER[
        (PHOTO_FLASH_ORDER.indexOf(settings.flashMode) + 1) % PHOTO_FLASH_ORDER.length
      ];
    updateSettings({ flashMode: next });
    const msgMap: Record<FlashMode, string> = {
      off: t.quick.flashOff,
      auto: t.quick.flashAuto,
      on: t.quick.flashOn,
      flash1: t.quick.flash1,
      flash2: t.quick.flash2,
      flash3: t.quick.flash3,
    };
    notify(msgMap[next]);
  };

  const cycleGrid = () => {
    const order: GridMode[] = ['off', 'thirds', 'golden', 'crosshair'];
    const next = order[(order.indexOf(settings.gridMode) + 1) % order.length];
    updateSettings({ gridMode: next });
  };

  const cycleTimer = () => {
    const order: (0 | 3 | 10)[] = [0, 3, 10];
    const next = order[(order.indexOf(settings.timerSec) + 1) % order.length];
    updateSettings({ timerSec: next });
  };

  const openStudioTab = (tab: StudioTab) => {
    setStudioTab(tab);
    setDrawerOpen(true);
  };

  const handleImportLut = (lut: LutPreset) => {
    setCustomLuts((prev) => [lut, ...prev.filter((l) => l.id !== lut.id)]);
    void saveCustomLut(lut);
  };

  const handleDeleteLut = async (id: string) => {
    setCustomLuts((prev) => prev.filter((l) => l.id !== id));
    if (settings.activeLutId === id) {
      updateSettings({ activeLutId: 'original' });
    }
    await deleteCustomLut(id);
  };

  const handleImportXml = (xml: GcamXmlConfig) => {
    setXmlConfigs((prev) => [xml, ...prev.filter((x) => x.id !== xml.id)]);
    void saveCustomXml(xml);
  };

  const handleDeleteXml = async (id: string) => {
    setXmlConfigs((prev) => prev.filter((x) => x.id !== id));
    if (settings.activeXmlId === id) {
      updateSettings({ activeXmlId: null });
    }
    await deleteCustomXml(id);
  };

  const handleToggleFavorite = async (id: string) => {
    const item = mediaItems.find((m) => m.id === id);
    if (!item) return;
    const updated = { ...item, favorite: !item.favorite };
    await saveMediaItem(updated);
    setMediaItems((prev) => prev.map((m) => (m.id === id ? updated : m)));
  };

  const handleDeleteMedia = async (id: string) => {
    await deleteMediaItem(id);
    setMediaItems((prev) => prev.filter((m) => m.id !== id));
  };

  const handleDeleteManyMedia = async (ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    await Promise.all(ids.map((id) => deleteMediaItem(id)));
    setMediaItems((prev) => prev.filter((m) => !idSet.has(m.id)));
  };

  const handleSaveEditedCopy = async (copy: CapturedMedia) => {
    await saveMediaItem(copy);
    setMediaItems((prev) => [copy, ...prev]);
    if (settings.autoSaveToGallery) {
      void exportMediaToDeviceGallery(copy);
    }
  };

  const latestMedia = mediaItems[0] || null;
  const isLevelFlat = Math.abs(camera.tiltAngleDeg) <= settings.levelPrecisionDeg;
  const formatRecTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const flashBadgeText =
    !isVideo && settings.flashMode === 'flash1'
      ? '1×'
      : !isVideo && settings.flashMode === 'flash2'
        ? '2×'
        : !isVideo && settings.flashMode === 'flash3'
          ? '3×'
          : null;

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#050507] text-zinc-100 select-none">
      {/* PRIMARY REAL CAMERA VIEWFINDER + FLOATING LIQUID GLASS CHROME */}
      <div className="relative h-full min-w-0 flex-1 overflow-hidden">
        <main
          className="absolute inset-0 z-0 overflow-hidden bg-[#09090d]"
          onClick={handleViewfinderClick}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {/* Native zero-latency hardware video element (shown directly when Direct Preview is active!) */}
          <video
            ref={camera.videoRef}
            autoPlay
            playsInline
            muted
            controls={false}
            disablePictureInPicture
            disableRemotePlayback
            className={`void-viewfinder-video absolute inset-0 h-full w-full will-change-transform ${
              effectiveAspectRatio === 'xpan' ||
              effectiveAspectRatio === '4:3' ||
              effectiveAspectRatio === '1:1' ||
              effectiveAspectRatio === 'open-gate'
                ? 'bg-black object-contain'
                : 'object-cover'
            } ${
              camera.isLiveCamera && camera.hasVideoFrame && (!webglActive || directVideoActive)
                ? 'opacity-100'
                : 'pointer-events-none opacity-0'
            }`}
            style={{
              filter: directVideoActive ? 'none' : previewCssFilter,
              transform: `${camera.facingMode === 'user' && settings.mirrorSelfie ? 'scaleX(-1) ' : ''}scale(${displayDigitalScale}) translateZ(0)`,
            }}
          />

          {/* 60fps GPU WebGL Processed Live Stream (real LUT .cube + LOG + 360° Lock + Highlight Dim + Sharpen!) */}
          <canvas
            ref={glCanvasRef}
            className={`absolute inset-0 h-full w-full will-change-transform ${
              effectiveAspectRatio === 'xpan' ||
              effectiveAspectRatio === '4:3' ||
              effectiveAspectRatio === '1:1' ||
              effectiveAspectRatio === 'open-gate'
                ? 'bg-black object-contain'
                : 'object-cover'
            } ${
              camera.isLiveCamera && camera.hasVideoFrame && webglActive && !directVideoActive
                ? 'opacity-100'
                : 'pointer-events-none opacity-0'
            }`}
            style={{ transform: 'translateZ(0)' }}
          />

          {/* Honest Real-Camera Required Screen */}
          {(!camera.isLiveCamera || !camera.hasVideoFrame) && (
            <div className="relative z-10 flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,rgba(56,189,248,0.12),transparent_45%),radial-gradient(circle_at_75%_80%,rgba(245,158,11,0.12),transparent_50%),#09090d] px-6">
              <div className="liquid-glass flex w-full max-w-xs flex-col items-center rounded-3xl p-6 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-zinc-100">
                  <CameraOff className="h-6 w-6" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  {camera.isLoading
                    ? settings.language === 'id'
                      ? 'Menyiapkan Kamera...'
                      : 'Starting Camera...'
                    : t.quick.noCamTitle}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                  {t.quick.noCamDesc}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    camera.startCamera({
                      facing: camera.facingMode,
                      resSize: settings.videoResSize,
                      fps: settings.videoFps,
                    })
                  }
                  className="liquid-pill-btn mt-5 min-h-[44px] w-full rounded-full text-xs font-semibold"
                  style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                >
                  {t.quick.enableCamera}
                </button>
              </div>
            </div>
          )}

          {/* Zero screen blink overlay during flash */}

          {/* XPan 65:24 iconic panoramic letterbox frame */}
          {camera.isLiveCamera && camera.hasVideoFrame && effectiveAspectRatio === 'xpan' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative aspect-[65/24] w-full max-w-full border-y border-white/30">
                <span className="font-mono-num absolute -top-6 left-3 text-[10px] font-semibold tracking-[0.2em] text-amber-300/95">
                  XPAN · 65:24 · FILM
                </span>
                <span className="font-mono-num absolute -bottom-5 right-3 text-[9px] font-medium tracking-widest text-white/45">
                  PANORAMIC 2.71:1
                </span>
              </div>
            </div>
          )}

          {/* Standard Aspect Ratio framing guide */}
          {camera.isLiveCamera &&
            camera.hasVideoFrame &&
            effectiveAspectRatio !== 'full' &&
            effectiveAspectRatio !== 'open-gate' &&
            effectiveAspectRatio !== 'xpan' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`relative rounded-2xl border border-white/25 shadow-[0_0_0_9999px_rgba(5,5,8,0.28)] ${
                    effectiveAspectRatio === '1:1'
                      ? 'aspect-square w-[min(92vw,62vh)]'
                      : effectiveAspectRatio === '16:9'
                        ? 'aspect-[9/16] max-h-[84%] w-auto lg:aspect-[16/9] lg:w-[88%] lg:h-auto'
                        : 'aspect-[3/4] max-h-[76%] w-auto lg:aspect-[4/3] lg:w-[82%] lg:h-auto'
                  }`}
                />
              </div>
            )}

          {/* Stabilizer Horizon / 360° Lock indicator ring (only when active in Video mode!) */}
          {camera.isLiveCamera &&
            camera.hasVideoFrame &&
            isVideo &&
            (settings.stabilizerMode === 'horizon_lock' ||
              settings.stabilizerMode === 'lock_360') && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`flex items-center justify-center rounded-full border transition-colors ${
                    settings.stabilizerMode === 'lock_360'
                      ? 'h-[min(62vw,42vh)] w-[min(62vw,42vh)] border-dashed border-cyan-300/50'
                      : 'h-[min(48vw,32vh)] w-[min(48vw,32vh)] border-white/25'
                  }`}
                >
                  <div className="h-[1.5px] w-16 rounded-full bg-cyan-300/80 shadow" />
                </div>
              </div>
            )}

          {/* Cinema letterbox bars */}
          {settings.viewfinderStyle === 'cinema' && effectiveAspectRatio !== 'xpan' && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[10%] bg-black/80" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[10%] bg-black/80" />
            </>
          )}

          {/* Composition Grid */}
          {camera.isLiveCamera && camera.hasVideoFrame && settings.gridMode === 'thirds' && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              <div className="border-r border-b border-white/20" />
              <div className="border-r border-b border-white/20" />
              <div className="border-b border-white/20" />
              <div className="border-r border-b border-white/20" />
              <div className="border-r border-b border-white/20" />
              <div className="border-b border-white/20" />
              <div className="border-r border-white/20" />
              <div className="border-r border-white/20" />
              <div />
            </div>
          )}
          {camera.isLiveCamera && camera.hasVideoFrame && settings.gridMode === 'golden' && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute inset-y-0 left-[38.2%] w-px bg-white/22" />
              <div className="absolute inset-y-0 left-[61.8%] w-px bg-white/22" />
              <div className="absolute inset-x-0 top-[38.2%] h-px bg-white/22" />
              <div className="absolute inset-x-0 top-[61.8%] h-px bg-white/22" />
            </div>
          )}
          {camera.isLiveCamera && camera.hasVideoFrame && settings.gridMode === 'crosshair' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-px w-10 bg-white/55" />
              <div className="absolute h-10 w-px bg-white/55" />
            </div>
          )}

          {/* Horizon Waterpass Level */}
          {camera.isLiveCamera && camera.hasVideoFrame && settings.showLevel && (
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <div
                className="h-[1.5px] w-28 rounded-full transition-all duration-100 drop-shadow"
                style={{
                  transform: `rotate(${camera.tiltAngleDeg}deg)`,
                  backgroundColor: isLevelFlat ? accent.hex : 'rgba(255,255,255,0.75)',
                }}
              />
            </div>
          )}

          {/* Compact active status metadata (top-left under header) */}
          {!hideControls && camera.isLiveCamera && camera.hasVideoFrame && (
            <div className="pointer-events-none absolute top-16 left-3.5 flex flex-col gap-0.5 text-[11px] font-medium text-white/95 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] sm:left-5">
              <span className="font-mono-num">
                {effectiveAspectRatio === 'open-gate'
                  ? 'OPEN GATE'
                  : effectiveAspectRatio === 'xpan'
                    ? 'XPAN 65:24'
                    : effectiveAspectRatio.toUpperCase()}
                {settings.logProfile ? ' · LOG' : ''}
                {settings.iphone18Hdr
                  ? ' · HDR i18'
                  : settings.aiHdrBoost
                    ? ' · HDR+'
                    : ''}
                {settings.aeLock ? ' · AE-L' : ''}
                {settings.focusPeaking ? ' · PEAK' : ''}
              </span>
              {mode === 'xpan' && activeXpanFilter.id !== 'xpan_normal' && (
                <span className="text-[10px] font-semibold text-amber-300">
                  FILM · {activeXpanFilter.name}
                </span>
              )}
              {activeLut.id !== 'original' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateSettings({ activeLutId: 'original' });
                    notify('LUT dimatikan — kamera asli');
                  }}
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                  className="pointer-events-auto mt-0.5 inline-flex w-fit items-center gap-1 rounded-full border border-white/25 bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm active:scale-95"
                  style={{ color: accent.hex }}
                  title="Ketuk untuk matikan LUT"
                >
                  <span>LUT · {activeLut.name}</span>
                  <span className="ml-0.5 text-white/90">×</span>
                </button>
              )}
              {activeXml && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateSettings({ activeXmlId: null });
                    notify('XML dimatikan');
                  }}
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                  className="pointer-events-auto mt-0.5 inline-flex w-fit items-center gap-1 rounded-full border border-white/25 bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-200 backdrop-blur-sm active:scale-95"
                  title="Ketuk untuk matikan XML"
                >
                  <span>XML · {activeXml.name}</span>
                  <span className="ml-0.5 text-white/90">×</span>
                </button>
              )}
              {isVideo && settings.stabilizerMode !== 'off' && (
                <span className="text-[10px] text-cyan-200">
                  {stabLabels[settings.stabilizerMode]}
                </span>
              )}
              {settings.showWatermark && (
                <span className="text-[10px] text-white/70">
                  Voidcam · {activeDeviceName}
                </span>
              )}
            </div>
          )}

          {/* Tap-to-Focus Reticle + Inline EV Slider */}
          {focusPoint && (
            <div
              className={`animate-focus-snap absolute z-20 flex items-center gap-2 ${
                focusPoint.x > 70 ? 'flex-row-reverse' : 'flex-row'
              }`}
              style={{
                left: `${Math.min(Math.max(focusPoint.x, 16), 84)}%`,
                top: `${Math.min(Math.max(focusPoint.y, 18), 78)}%`,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="pointer-events-none h-16 w-16 rounded-xl border-[1.5px] shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
                style={{ borderColor: accent.hex }}
              />
              <div className="liquid-glass-subtle flex flex-col items-center gap-1 rounded-full px-1.5 py-2">
                <Sun className="h-3 w-3" style={{ color: accent.hex }} />
                <input
                  type="range"
                  min={-2}
                  max={2}
                  step={0.1}
                  value={settings.tone.exposure}
                  onChange={(e) => {
                    updateSettings({
                      tone: { ...settings.tone, exposure: parseFloat(e.target.value) },
                    });
                    if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
                    focusTimerRef.current = window.setTimeout(() => setFocusPoint(null), 3200);
                  }}
                  className="void-slider h-16 w-4 [writing-mode:vertical-lr] [direction:rtl]"
                  aria-label="Focus exposure"
                />
              </div>
            </div>
          )}

          {/* Timer Countdown */}
          {countdown !== null && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/35">
              <span
                className="font-mono-num text-8xl font-bold drop-shadow-2xl"
                style={{ color: accent.hex }}
              >
                {countdown}
              </span>
            </div>
          )}

          {/* Live Pro Optical HUD + Histogram */}
          {!hideControls && camera.isLiveCamera && settings.viewfinderStyle === 'pro' && (
            <div className="pointer-events-none absolute top-32 left-3.5 flex flex-col gap-1.5 sm:left-5">
              <div className="liquid-glass-subtle rounded-xl px-2.5 py-1.5">
                <canvas
                  ref={histogramCanvasRef}
                  width={96}
                  height={32}
                  className="block h-8 w-24"
                />
                <div className="mt-1 font-mono-num text-[9px] text-white/85">
                  {zoomToFocalMm(currentZoom)}mm · {currentZoom.toFixed(1)}× · ISO{' '}
                  {mode === 'malam' ? 1600 : 125}
                </div>
              </div>
            </div>
          )}

          {/* Side Vertical Optical Rail (LOG available on ALL cameras!) */}
          {!hideControls && (
            <div
              className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2.5"
              onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => openStudioTab('lut')}
              className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
              style={
                activeLut.id !== 'original'
                  ? { color: accent.hex, borderColor: accent.hex }
                  : undefined
              }
              title={t.quick.lut}
              aria-label={t.quick.lut}
            >
              <Palette className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSettings((prev) => {
                  const next = !prev.logProfile;
                  notify(next ? t.quick.logOn : t.quick.logOff);
                  return { ...prev, logProfile: next };
                });
              }}
              className="liquid-glass font-mono-num flex h-11 w-11 items-center justify-center rounded-full text-[10px] font-bold text-white"
              style={
                settings.logProfile
                  ? { color: accent.hex, borderColor: accent.hex }
                  : undefined
              }
              title="Profil LOG"
              aria-label="Profil LOG"
            >
              LOG
            </button>

            <div className="relative h-11 w-11">
              <button
                type="button"
                onClick={() => {
                  setSettings((prev) => {
                    if (prev.highlightDim > 0) {
                      lastHighlightDimRef.current = prev.highlightDim;
                      notify(`${t.lut.highlightDim}: Off`);
                      return { ...prev, highlightDim: 0 };
                    }
                    const next = Math.max(10, Math.min(100, lastHighlightDimRef.current || 75));
                    notify(`${t.lut.highlightDim}: ${next}%`);
                    return { ...prev, highlightDim: next };
                  });
                }}
                className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
                style={
                  settings.highlightDim > 0
                    ? { color: accent.hex, borderColor: accent.hex }
                    : undefined
                }
                title={t.lut.highlightDim}
                aria-label={t.lut.highlightDim}
              >
                <SunDim className="h-4 w-4" />
              </button>
              {settings.highlightDim > 0 && (
                <span className="font-mono-num pointer-events-none absolute -bottom-1 -right-1 rounded-full border border-white/30 bg-black/90 px-1 text-[8px] font-bold text-white shadow">
                  {settings.highlightDim}%
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={cycleGrid}
              className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
              style={
                settings.gridMode !== 'off'
                  ? { color: accent.hex, borderColor: accent.hex }
                  : undefined
              }
              title={t.quick.grid}
              aria-label={t.quick.grid}
            >
              <Grid3x3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSettings((prev) => ({ ...prev, showLevel: !prev.showLevel }));
              }}
              className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
              style={
                settings.showLevel
                  ? { color: accent.hex, borderColor: accent.hex }
                  : undefined
              }
              title={t.quick.level}
              aria-label={t.quick.level}
            >
              <Compass className="h-4 w-4" />
            </button>

            {/* Timer ONLY in Photo modes */}
            {!isVideo && (
              <div className="relative h-11 w-11">
                <button
                  type="button"
                  onClick={cycleTimer}
                  className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
                  style={
                    settings.timerSec > 0
                      ? { color: accent.hex, borderColor: accent.hex }
                      : undefined
                  }
                  title={t.quick.timer}
                  aria-label={t.quick.timer}
                >
                  <Timer className="h-4 w-4" />
                </button>
                {settings.timerSec > 0 && (
                  <span className="font-mono-num pointer-events-none absolute -bottom-1 -right-1 rounded-full border border-white/30 bg-black/85 px-1.5 text-[9px] font-bold text-white shadow">
                    {settings.timerSec}s
                  </span>
                )}
              </div>
            )}
            {/* Soft Small-Circle Bokeh Toggle in Photo & Portrait modes */}
            {(mode === 'foto' || mode === 'potret') && (
              <div className="relative h-11 w-11">
                <button
                  type="button"
                  onClick={() => {
                    const steps = [0, 40, 65, 90];
                    const nextIdx = (steps.indexOf(fotoBokeh) + 1) % steps.length;
                    const nextVal = steps[nextIdx];
                    setFotoBokeh(nextVal);
                    notify(
                      nextVal === 0
                        ? 'Bokeh Lingkaran: Off'
                        : `Bokeh Lingkaran: ${nextVal}%`
                    );
                  }}
                  className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
                  style={
                    fotoBokeh > 0
                      ? { color: accent.hex, borderColor: accent.hex }
                      : undefined
                  }
                  title="Bokeh Lingkaran Lembut"
                  aria-label="Bokeh Lingkaran Lembut"
                >
                  <Aperture className="h-4 w-4" />
                </button>
                {fotoBokeh > 0 && (
                  <span className="font-mono-num pointer-events-none absolute -bottom-1 -right-1 rounded-full border border-white/30 bg-black/90 px-1 text-[8px] font-bold text-white shadow">
                    {fotoBokeh}%
                  </span>
                )}
              </div>
            )}
          </div>
          )}

          {/* Slim Left-Edge Volume-Spot Thumb Shutter (toggleable ON/OFF in Camera settings) */}
          {!hideControls && camera.isLiveCamera && settings.showSideShutter && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleShutter();
              }}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              disabled={isCapturing}
              title={settings.language === 'id' ? 'Tombol Samping / Volume untuk Foto' : 'Side Volume Shutter'}
              aria-label={settings.language === 'id' ? 'Tombol Samping untuk Foto' : 'Side Shutter'}
              className="liquid-glass-subtle absolute left-0 top-[44%] z-20 flex h-24 w-7 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-r-2xl border-l-0 text-white/90 active:scale-95 disabled:opacity-50"
            >
              <span className="h-5 w-[2px] rounded-full bg-white/55" />
              <Camera className="h-3 w-3" style={{ color: isRecording ? '#fb7185' : accent.hex }} />
              <span className="h-5 w-[2px] rounded-full bg-white/55" />
            </button>
          )}

          {flashOverlay && (
            <div className="animate-shutter-flash pointer-events-none absolute inset-0 z-40" />
          )}
        </main>

        {/* FLOATING SHOW-CONTROLS PILL WHEN ALL CONTROLS ARE HIDDEN (Zoom & Shutter stay visible!) */}
        {hideControls && (
          <div className="pt-safe pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-end px-3 pt-2 sm:px-5">
            <button
              type="button"
              onClick={() => {
                setHideControls(false);
                notify('Kontrol ditampilkan');
              }}
              className="liquid-glass pointer-events-auto flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-semibold text-white shadow-lg"
              aria-label="Tampilkan semua kontrol"
              title="Tampilkan semua kontrol"
            >
              <Eye className="h-3.5 w-3.5" style={{ color: accent.hex }} />
              <span>Tampilkan Kontrol</span>
            </button>
          </div>
        )}

        {/* FLOATING TOP BAR */}
        {!hideControls && (
        <header className="pt-safe pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 pb-2 sm:px-5">
          <div className="liquid-glass-subtle pointer-events-auto flex items-center gap-1.5 rounded-full py-1 pl-3.5 pr-1.5 shrink-0">
            <span className="text-sm font-bold tracking-tight text-white drop-shadow">
              Voidcam
            </span>
            <button
              type="button"
              onClick={() => setWelcomeOpen(true)}
              className="liquid-pill-btn flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              title={`${t.developerLabel}: ${t.developerName}`}
              aria-label={t.settings.about}
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="pointer-events-auto absolute top-full left-3 mt-1.5 sm:left-5">
            <PWAInstallButton
              variant="pill"
              accentHex={accent.hex}
              accentText={accent.onAccent}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowEvBar((v) => !v)}
            className="liquid-glass pointer-events-auto flex min-h-[38px] items-center gap-2 rounded-full px-3.5 font-mono-num text-[11px] font-semibold text-white"
          >
            {isRecording ? (
              <span className="flex items-center gap-1.5 text-rose-400">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-live-pulse" />
                {formatRecTime(recordingSec)}
              </span>
            ) : (
              <>
                <span>
                  {isVideo
                    ? getVideoResLabel(settings.videoResSize, settings.videoFps)
                    : mode === 'xpan'
                      ? 'XPAN 65:24'
                      : settings.photoResolution}
                </span>
                <span className="text-zinc-400">·</span>
                <span
                  style={{
                    color: settings.tone.exposure !== 0 ? accent.hex : undefined,
                  }}
                >
                  EV{' '}
                  {settings.tone.exposure > 0
                    ? `+${settings.tone.exposure.toFixed(1)}`
                    : settings.tone.exposure.toFixed(1)}
                </span>
              </>
            )}
          </button>

          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowEvBar(false);
                setHideControls(true);
                notify('Kontrol disembunyikan (Zoom tetap tampil)');
              }}
              className="liquid-glass flex h-9 w-9 items-center justify-center rounded-full text-white"
              title="Sembunyikan kontrol (kecuali Zoom)"
              aria-label="Sembunyikan kontrol"
            >
              <EyeOff className="h-4 w-4" />
            </button>

            <div className="relative h-9 w-9">
              <button
                type="button"
                onClick={handleFlashOrTorch}
                className="liquid-glass flex h-9 w-9 items-center justify-center rounded-full"
                style={
                  (isVideo ? videoTorchOn : settings.flashMode !== 'off')
                    ? { color: accent.hex, borderColor: accent.hex }
                    : { color: '#ffffff' }
                }
                title={isVideo ? 'Video Lamp' : t.settings.flashMode}
                aria-label={isVideo ? 'Video Lamp' : t.settings.flashMode}
              >
                {(isVideo ? !videoTorchOn : settings.flashMode === 'off') ? (
                  <ZapOff className="h-4 w-4" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
              </button>
              {flashBadgeText && (
                <span className="font-mono-num pointer-events-none absolute -bottom-1 -right-1 rounded-full border border-white/30 bg-black/90 px-1 text-[8px] font-bold text-amber-300 shadow">
                  {flashBadgeText}
                </span>
              )}
            </div>

            {/* Unmistakable Live Photo toggle ONLY in Photo modes */}
            {!isVideo && (
              <button
                type="button"
                onClick={() => {
                  setSettings((prev) => {
                    const next = !prev.livePhoto;
                    notify(next ? t.quick.liveOn : t.quick.liveOff);
                    return { ...prev, livePhoto: next, matchFrameLive: next };
                  });
                }}
                className="liquid-glass flex h-9 min-w-[40px] flex-col items-center justify-center rounded-full px-1.5"
                style={
                  settings.livePhoto
                    ? { color: accent.hex, borderColor: accent.hex }
                    : { color: '#e4e4e7' }
                }
                title="Foto Live 30fps"
                aria-label="Foto Live 30fps"
              >
                <LivePhotoIcon
                  active={settings.livePhoto}
                  size={17}
                  color={settings.livePhoto ? accent.hex : '#e4e4e7'}
                />
                <span className="-mt-0.5 text-[7px] font-bold leading-none tracking-wider">
                  LIVE
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openStudioTab('camera')}
              className="liquid-glass flex h-9 w-9 items-center justify-center rounded-full text-white lg:hidden"
              title={t.quick.studio}
              aria-label={t.quick.studio}
            >
              <Sliders className="h-4 w-4" />
            </button>
          </div>
        </header>
        )}

        {/* Inline compact EV bar */}
        {!hideControls && showEvBar && (
          <div className="absolute top-[60px] left-1/2 z-30 w-[calc(100%-32px)] max-w-xs -translate-x-1/2">
            <div className="liquid-glass flex items-center gap-3 rounded-2xl px-4 py-2.5">
              <Sun className="h-4 w-4 shrink-0" style={{ color: accent.hex }} />
              <input
                type="range"
                min={-2}
                max={2}
                step={0.1}
                value={settings.tone.exposure}
                onChange={(e) =>
                  updateSettings({
                    tone: { ...settings.tone, exposure: parseFloat(e.target.value) },
                  })
                }
                className="void-slider w-full"
                aria-label="Exposure EV"
              />
              <span className="font-mono-num w-10 text-right text-xs text-zinc-200">
                {settings.tone.exposure > 0
                  ? `+${settings.tone.exposure.toFixed(1)}`
                  : settings.tone.exposure.toFixed(1)}
              </span>
            </div>
          </div>
        )}

        {/* Toast */}
        {toastMsg && (
          <div
            className="animate-toast-in liquid-glass pointer-events-none fixed top-16 left-1/2 z-50 rounded-full px-4 py-2 text-xs font-medium text-white shadow-xl"
            role="status"
          >
            {toastMsg}
          </div>
        )}

        {/* FLOATING BOTTOM CONTROL DECK */}
        <footer className="pb-safe pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 bg-gradient-to-t from-black/45 via-black/12 to-transparent px-3 pt-4">
          {/* Portrait Controls ONLY in Portrait mode */}
          {!hideControls && mode === 'potret' && (
            <div className="pointer-events-auto w-full">
              <PortraitControls
                language={settings.language}
                lightMode={settings.portraitLight}
                aperture={settings.portraitAperture}
                accentHex={accent.hex}
                accentText={accent.onAccent}
                onChangeLight={(m) => updateSettings({ portraitLight: m })}
                onChangeAperture={(val) => updateSettings({ portraitAperture: val })}
              />
            </div>
          )}

          {/* Cinematic Live Bokeh Control Capsule (collapsible pill once configured!) */}
          {!hideControls && mode === 'sinematik' && (
            <div className="pointer-events-auto flex w-full max-w-sm flex-col items-center gap-1.5 px-2">
              {bokehPanelCollapsed ? (
                <button
                  type="button"
                  onClick={() => setBokehPanelCollapsed(false)}
                  className="liquid-glass flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
                >
                  <Aperture className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                  <span>
                    Bokeh{' '}
                    <span className="font-mono-num" style={{ color: settings.cinematicBokeh > 0 ? accent.hex : '#d4d4d8' }}>
                      {settings.cinematicBokeh <= 0
                        ? 'Mati'
                        : `f/${(16 - (settings.cinematicBokeh / 100) * 14.6).toFixed(1)}`}
                    </span>
                  </span>
                  <span className="text-zinc-400">·</span>
                  <span className="text-[10px] text-zinc-200">Tampilkan</span>
                  <ChevronUp className="h-3.5 w-3.5 text-zinc-300" />
                </button>
              ) : (
                <div className="liquid-glass flex w-full flex-col gap-2 rounded-2xl px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                      <Aperture className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                      <span>Bokeh Sinematik</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="font-mono-num rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold"
                        style={{ color: settings.cinematicBokeh > 0 ? accent.hex : '#d4d4d8' }}
                      >
                        {settings.cinematicBokeh <= 0
                          ? 'Mati'
                          : `f/${(16 - (settings.cinematicBokeh / 100) * 14.6).toFixed(1)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBokehPanelCollapsed(true)}
                        className="liquid-pill-btn flex h-6 w-6 items-center justify-center rounded-full bg-white/12 text-zinc-200 hover:bg-white/25"
                        title="Sembunyikan pengaturan Bokeh"
                        aria-label="Sembunyikan pengaturan Bokeh"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={settings.cinematicBokeh}
                    onChange={(e) =>
                      updateSettings({ cinematicBokeh: Number(e.target.value) })
                    }
                    className="void-slider w-full"
                    aria-label="Cinematic Bokeh Aperture"
                  />

                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      {([
                        ['Mati', 0],
                        ['Lembut', 35],
                        ['f/1.8', 70],
                        ['f/1.4', 96],
                      ] as const).map(([label, val]) => {
                        const active = Math.abs(settings.cinematicBokeh - val) < 8;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => updateSettings({ cinematicBokeh: val })}
                            className="liquid-pill-btn rounded-full px-2 py-1 text-[10px] font-semibold"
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
                    <div className="flex items-center gap-1">
                      {([
                        ['Atas', 0.5, 0.3],
                        ['Tengah', 0.5, 0.48],
                        ['Bawah', 0.5, 0.68],
                      ] as const).map(([zLabel, fx, fy]) => {
                        const active =
                          Math.abs((settings.cinematicFocusY ?? 0.48) - fy) < 0.08 &&
                          Math.abs((settings.cinematicFocusX ?? 0.5) - fx) < 0.14;
                        return (
                          <button
                            key={zLabel}
                            type="button"
                            onClick={() =>
                              updateSettings({ cinematicFocusX: fx, cinematicFocusY: fy })
                            }
                            className="liquid-pill-btn rounded-full px-1.5 py-1 text-[9px] font-semibold"
                            style={
                              active
                                ? { backgroundColor: 'rgba(255,255,255,0.28)', color: '#ffffff' }
                                : { backgroundColor: 'rgba(255,255,255,0.06)', color: '#a1a1aa' }
                            }
                          >
                            {zLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="text-center text-[9.5px] text-zinc-300/80">
                    Ketuk layar untuk memindahkan titik fokus bokeh
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Real Slow-Mo Speed Selector */}
          {!hideControls && mode === 'slomo' && !isRecording && (
            <div className="pointer-events-auto flex items-center justify-center px-1">
              <div className="liquid-glass flex items-center gap-1 rounded-full p-1">
                {([
                  [0.5, '0.5× · 2×'],
                  [0.25, '0.25× · 4×'],
                  [0.125, '0.125× · 8×'],
                ] as const).map(([spd, label]) => {
                  const active = slomoSpeed === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setSlomoSpeed(spd)}
                      className="liquid-pill-btn rounded-full px-3 py-1 text-[10.5px] font-semibold"
                      style={
                        active
                          ? { backgroundColor: accent.hex, color: accent.onAccent }
                          : { color: '#e4e4e7' }
                      }
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Real Time-lapse Speed Selector */}
          {!hideControls && mode === 'waktu' && !isRecording && (
            <div className="pointer-events-auto flex items-center justify-center px-1">
              <div className="liquid-glass flex items-center gap-1 rounded-full p-1">
                {([
                  [2, '2× Cepat'],
                  [4, '4× Cepat'],
                  [8, '8× Cepat'],
                  [15, '15× Cepat'],
                ] as const).map(([spd, label]) => {
                  const active = timelapseSpeed === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setTimelapseSpeed(spd)}
                      className="liquid-pill-btn rounded-full px-3 py-1 text-[10.5px] font-semibold"
                      style={
                        active
                          ? { backgroundColor: accent.hex, color: accent.onAccent }
                          : { color: '#e4e4e7' }
                      }
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Polished Flagship Video Stabilizer Liquid Glass Strip */}
          {!hideControls && isVideo && (
            <div className="pointer-events-auto flex max-w-full items-center justify-center px-1">
              <div className="liquid-glass flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 no-scrollbar">
                {STABILIZER_ORDER.map((sm) => {
                  const active = settings.stabilizerMode === sm;
                  const icon =
                    sm === 'off' ? (
                      <ShieldOff className="h-3 w-3 shrink-0" />
                    ) : sm === 'eis' ? (
                      <Activity className="h-3 w-3 shrink-0" />
                    ) : sm === 'super' ? (
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                    ) : sm === 'gyro' ? (
                      <Compass className="h-3 w-3 shrink-0" />
                    ) : (
                      <Orbit className="h-3 w-3 shrink-0" />
                    );
                  return (
                    <button
                      key={sm}
                      type="button"
                      onClick={() => handleSelectStabilizer(sm)}
                      className="liquid-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-semibold tracking-tight"
                      style={
                        active
                          ? {
                              backgroundColor: accent.hex,
                              color: accent.onAccent,
                              boxShadow: '0 2px 12px rgba(0,0,0,0.28)',
                            }
                          : { color: '#f4f4f5' }
                      }
                    >
                      {icon}
                      <span>{stabLabels[sm]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Exclusive 8 Film Filters — ONLY visible & accessible inside XPan camera mode! */}
          {!hideControls && mode === 'xpan' && (
            <div className="pointer-events-auto flex w-full max-w-md flex-col items-center gap-1 px-2">
              <div className="flex w-full items-center justify-center gap-1.5 text-[9.5px] font-semibold tracking-[0.14em] text-amber-200/90 uppercase drop-shadow">
                <span>Eksklusif XPan · 8 Filter Film</span>
              </div>
              <div className="liquid-glass flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full px-2 py-1.5 no-scrollbar">
                {XPAN_FILM_FILTERS.map((f) => {
                  const active = activeXpanFilter.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        updateSettings({ activeXpanFilterId: f.id });
                        notify(f.id === 'xpan_normal' ? 'XPan: Asli' : `Film: ${f.name}`);
                      }}
                      className="liquid-pill-btn flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap"
                      style={
                        active
                          ? {
                              backgroundColor: accent.hex,
                              color: accent.onAccent,
                              boxShadow: '0 2px 10px rgba(0,0,0,0.32)',
                            }
                          : { color: '#f4f4f5', backgroundColor: 'rgba(255,255,255,0.06)' }
                      }
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/35"
                        style={{ background: f.swatch }}
                      />
                      <span>{f.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Swipeable Liquid Glass Mode Carousel (Slo-Mo & Selang Waktu tucked off-edge!) */}
          {!hideControls && (
            <div className="pointer-events-auto flex w-full justify-center">
              <ModeCarousel
                language={settings.language}
                activeMode={mode}
                disabled={isRecording}
                accentHex={accent.hex}
                accentText={accent.onAccent}
                onChangeMode={handleModeChange}
              />
            </div>
          )}

          {/* Optional Live Focal Length Readout Bar (from Zoom menu toggle) */}
          {!hideControls && settings.showFocalBar && (
            <div className="pointer-events-none flex items-center justify-center">
              <div className="liquid-glass-subtle flex items-center gap-2 rounded-full px-3 py-1 font-mono-num text-[10px] font-semibold text-white">
                <span style={{ color: accent.hex }}>{zoomToFocalMm(currentZoom)}mm</span>
                <span className="text-white/35">·</span>
                <span>{currentZoom.toFixed(1).replace('.', ',')}×</span>
                <span className="text-white/35">·</span>
                <span className="text-zinc-300">
                  {currentZoom < 0.95 ? 'ULTRAWIDE' : currentZoom >= 2.8 ? 'TELE' : 'WIDE'}
                </span>
              </div>
            </div>
          )}

          {/* Zoom Dock */}
          <div className="pointer-events-auto w-full">
            <ZoomDial
              language={settings.language}
              currentZoom={currentZoom}
              visiblePresets={visibleZoomPresets}
              minZoom={minAllowedZoom}
              maxZoom={maxAllowedZoom}
              isNativeHardwareZoom={camera.hardwareInfo.hasNativeZoom}
              accentHex={accent.hex}
              accentText={accent.onAccent}
              onChangeZoom={handleZoomChange}
              onSelectPreset={handlePresetZoom}
              onOpenZoomEditor={() => openStudioTab('zoom')}
            />
          </div>

          {/* Primary Shutter Row */}
          <div className="pointer-events-auto flex w-full max-w-sm items-center justify-between px-4 pt-0.5 pb-1">
            <button
              type="button"
              onClick={() =>
                camera.flipCamera(settings.videoResSize, settings.videoFps)
              }
              className="liquid-glass flex h-12 w-12 items-center justify-center rounded-full text-zinc-100 active:rotate-180"
              title="Flip camera"
              aria-label="Flip camera"
            >
              <RefreshCw className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleShutter}
              disabled={isCapturing || isProcessingVideo || !camera.isLiveCamera}
              className="liquid-shutter-ring relative flex h-[78px] w-[78px] items-center justify-center rounded-full p-1 disabled:opacity-70"
              style={{
                boxShadow: `0 0 0 2.5px ${isVideo ? '#ef4444' : accent.hex}, 0 12px 32px rgba(0,0,0,0.42)`,
              }}
              aria-label={isVideo ? 'Record video' : 'Take photo'}
            >
              {(isCapturing || liveRecProgress || isProcessingVideo) && (
                <span
                  className="pointer-events-none absolute inset-0 rounded-full border-2 animate-live-pulse"
                  style={{ borderColor: accent.hex }}
                />
              )}
              {isVideo ? (
                <div
                  className={`transition-all duration-200 ${
                    isRecording
                      ? 'h-7 w-7 rounded-md bg-rose-500 shadow-lg'
                      : 'h-[58px] w-[58px] rounded-full bg-rose-500 shadow-lg'
                  }`}
                />
              ) : (
                <div
                  className={`h-[58px] w-[58px] rounded-full bg-white shadow-inner transition-transform ${
                    isCapturing ? 'scale-85' : 'scale-100'
                  }`}
                />
              )}
            </button>

            <div className="relative flex h-12 w-12 items-center justify-center [contain:layout_style]">
              <button
                type="button"
                onClick={() => {
                  setGalleryInitialId(null);
                  setGalleryOpen(true);
                }}
                className="liquid-glass relative h-12 w-12 overflow-hidden rounded-2xl p-0.5"
                aria-label={t.gallery.title}
              >
                {latestMedia ? (
                  <div
                    className={`relative h-full w-full transform-gpu overflow-hidden rounded-[13px] transition-transform duration-150 ${
                      albumRingPhase === 'closing'
                        ? 'animate-album-thumb-pop'
                        : isCapturing || liveRecProgress || isProcessingVideo || albumRingPhase === 'spinning'
                          ? 'scale-[0.9]'
                          : ''
                    }`}
                  >
                    <img
                      src={latestMedia.dataUrl}
                      alt="Latest capture"
                      decoding="async"
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    {latestMedia.type === 'live' && (
                      <span className="absolute right-0.5 bottom-0.5 rounded bg-black/75 px-1 text-[8px] font-bold text-white">
                        LIVE
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-white/85">
                    <Camera className="h-5 w-5" />
                  </div>
                )}
              </button>

              {(isCapturing || liveRecProgress || isProcessingVideo || albumRingPhase !== 'idle') && (
                <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 h-[62px] w-[62px] -translate-x-1/2 -translate-y-1/2">
                  <svg
                    key={albumRingPhase === 'closing' ? `close_${albumRingSeq}` : `spin_${albumRingSeq}`}
                    viewBox="0 0 64 64"
                    className={`h-full w-full ${albumRingPhase === 'closing' ? '' : 'animate-album-blue-spin'}`}
                    aria-hidden="true"
                  >
                    <circle
                      cx="32"
                      cy="32"
                      r="28"
                      fill="none"
                      stroke="rgba(147, 197, 253, 0.3)"
                      strokeWidth="3.8"
                    />
                    {albumRingPhase === 'closing' ? (
                      <circle
                        cx="32"
                        cy="32"
                        r="28"
                        fill="none"
                        stroke="#60a5fa"
                        strokeWidth="4"
                        strokeLinecap="round"
                        transform="rotate(-90 32 32)"
                        className="animate-album-blue-fill"
                      />
                    ) : (
                      <circle
                        cx="32"
                        cy="32"
                        r="28"
                        fill="none"
                        stroke="#60a5fa"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray="96 80"
                        transform="rotate(-90 32 32)"
                      />
                    )}
                  </svg>
                </div>
              )}
            </div>
          </div>
        </footer>
      </div>

      {/* DESKTOP RIGHT STUDIO SIDEBAR */}
      <div className="hidden h-full lg:flex">
        <StudioDrawer
          variant="sidebar"
          open={true}
          activeTab={studioTab}
          activeMode={mode}
          detectedDeviceName={camera.detectedDeviceName}
          settings={settings}
          luts={allLuts}
          xmlConfigs={xmlConfigs}
          hardwareInfo={camera.hardwareInfo}
          isLiveCamera={camera.isLiveCamera}
          micPermission={micPermission}
          onRequestMicPermission={() => void handleRequestMicPermission()}
          albumFolderName={albumFolderName}
          folderPickerSupported={folderPickerSupported}
          onConnectAlbumFolder={() => void handleConnectAlbumFolder()}
          onDisconnectAlbumFolder={() => void handleDisconnectAlbumFolder()}
          onChangeTab={setStudioTab}
          onClose={() => {}}
          onUpdateSettings={updateSettings}
          onVideoFormatChange={handleVideoFormatChange}
          onImportLut={handleImportLut}
          onDeleteLut={handleDeleteLut}
          onImportXml={handleImportXml}
          onDeleteXml={handleDeleteXml}
          onOpenAbout={() => setWelcomeOpen(true)}
          onNotify={notify}
          onCompareChange={(holding) => {
            compareLutOriginalRef.current = holding;
          }}
          onResetZoom={() => handlePresetZoom(1)}
          onRetryCamera={() =>
            camera.startCamera({
              facing: camera.facingMode,
              resSize: settings.videoResSize,
              fps: settings.videoFps,
            })
          }
        />
      </div>

      {/* MOBILE BOTTOM SHEET STUDIO DRAWER */}
      <StudioDrawer
        variant="sheet"
        open={drawerOpen}
        activeTab={studioTab}
        activeMode={mode}
        detectedDeviceName={camera.detectedDeviceName}
        settings={settings}
        luts={allLuts}
        xmlConfigs={xmlConfigs}
        hardwareInfo={camera.hardwareInfo}
        isLiveCamera={camera.isLiveCamera}
        micPermission={micPermission}
        onRequestMicPermission={() => void handleRequestMicPermission()}
        albumFolderName={albumFolderName}
        folderPickerSupported={folderPickerSupported}
        onConnectAlbumFolder={() => void handleConnectAlbumFolder()}
        onDisconnectAlbumFolder={() => void handleDisconnectAlbumFolder()}
        onChangeTab={setStudioTab}
        onClose={() => setDrawerOpen(false)}
        onUpdateSettings={updateSettings}
        onVideoFormatChange={handleVideoFormatChange}
        onImportLut={handleImportLut}
        onDeleteLut={handleDeleteLut}
        onImportXml={handleImportXml}
        onDeleteXml={handleDeleteXml}
        onOpenAbout={() => {
          setDrawerOpen(false);
          setWelcomeOpen(true);
        }}
        onNotify={notify}
        onCompareChange={(holding) => {
          compareLutOriginalRef.current = holding;
        }}
        onResetZoom={() => handlePresetZoom(1)}
        onRetryCamera={() =>
          camera.startCamera({
            facing: camera.facingMode,
            resSize: settings.videoResSize,
            fps: settings.videoFps,
          })
        }
      />

      {/* Full warm-white screen fill flash used when device has no hardware LED torch */}
      {softFlashLit && !camera.torchSupported && (
        <div
          className="void-screen-flash-ring fixed inset-0 z-50"
          style={{ opacity: Math.max(0.12, Math.min(1, settings.flashBrightness / 100)) }}
        />
      )}

      {/* Full-Screen Gallery & Smooth 30fps Live Photo / Video Viewer */}
      <GalleryViewer
        open={galleryOpen}
        items={mediaItems}
        initialMediaId={galleryInitialId}
        luts={allLuts}
        language={settings.language}
        accentTheme={settings.accentTheme}
        onClose={() => setGalleryOpen(false)}
        onToggleFavorite={handleToggleFavorite}
        onDelete={handleDeleteMedia}
        onDeleteMany={handleDeleteManyMedia}
        onSaveEditedCopy={handleSaveEditedCopy}
        onNotify={notify}
        autoSaveToGallery={settings.autoSaveToGallery}
        onToggleAutoSaveToGallery={() => {
          const next = !settings.autoSaveToGallery;
          updateSettings({ autoSaveToGallery: next });
          notify(
            settings.language === 'id'
              ? next
                ? 'Auto simpan ke Galeri HP: ON'
                : 'Auto simpan ke Galeri HP: OFF'
              : next
                ? 'Auto-save to gallery: ON'
                : 'Auto-save to gallery: OFF'
          );
        }}
      />

      {/* Welcome & Developer Notice Modal (Alfaaa1300) */}
      <WelcomeModal
        open={welcomeOpen}
        language={settings.language}
        accentHex={accent.hex}
        accentText={accent.onAccent}
        onClose={() => {
          markWelcomeSeen();
          setWelcomeOpen(false);
        }}
      />
      {/* Subtle Offline Banner */}
      <OfflineIndicator />
    </div>
  );
}
