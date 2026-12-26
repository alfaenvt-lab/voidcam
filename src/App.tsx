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
import { BUILTIN_LUTS, computeCombinedCssFilter } from './lib/lutEngine';
import {
  applyComputationalHdrHd,
  captureSharpestFrame,
  drawWatermarkStamp,
  isCanvasNearlyBlack,
  pickSupportedVideoMimeType,
  playShutterSound,
  renderSourceToCanvas,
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
  const [settings, setSettings] = useState<CameraSettings>(() => loadSettings());
  const [mode, setMode] = useState<CameraMode>('foto');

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

  const [flashOverlay, setFlashOverlay] = useState(false);
  const [softFlashLit, setSoftFlashLit] = useState(false);
  const [cameraBlinkLit, setCameraBlinkLit] = useState(false);
  const [videoTorchOn, setVideoTorchOn] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [liveRecProgress, setLiveRecProgress] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const lastViewTapRef = useRef<number>(0);
  const histogramCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // GPU WebGL live canvas renderer
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRendererRef = useRef<VoidWebGLRenderer | null>(null);
  const [webglActive, setWebglActive] = useState(false);
  const compareLutOriginalRef = useRef(false);

  // Video recording state
  const [isRecording, setIsRecording] = useState(false);
  const isRecordingRef = useRef(false);
  isRecordingRef.current = isRecording;
  const liveRecProgressRef = useRef(false);
  liveRecProgressRef.current = liveRecProgress;
  const [recordingSec, setRecordingSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordIntervalRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordFallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordRafRef = useRef<number | null>(null);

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

  // Keep latest values accessible inside 60fps WebGL loop with ZERO effect teardown
  const stateRef = useRef({
    settings,
    mode,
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
      (mode === 'potret' && settings.portraitAperture < 12);
    const hasStab = isVideo && settings.stabilizerMode !== 'off';
    return Boolean(
      hasLut ||
        hasXml ||
        hasTone ||
        hasBokeh ||
        hasStab ||
        settings.logProfile ||
        settings.hdrPlus ||
        settings.aiHdrBoost ||
        settings.highlightDim > 0 ||
        settings.sharpness > 0 ||
        settings.halation > 0 ||
        settings.fade > 0 ||
        mode === 'malam' ||
        mode === 'potret' ||
        effectiveAspectRatio === 'xpan' ||
        currentZoom < 0.99 ||
        isRecording ||
        liveRecProgress
    );
  }, [
    activeLut.id,
    activeXml,
    currentZoom,
    effectiveAspectRatio,
    isRecording,
    isVideo,
    liveRecProgress,
    mode,
    settings.aiHdrBoost,
    settings.cinematicBokeh,
    settings.fade,
    settings.halation,
    settings.hdrPlus,
    settings.highlightDim,
    settings.logProfile,
    settings.lutIntensity,
    settings.portraitAperture,
    settings.sharpness,
    settings.stabilizerMode,
    settings.tone,
    settings.xmlIntensity,
  ]);
  const directVideoActive = Boolean(settings.directPreview && !needsWebglFx);

  // Persist settings & apply dynamic Liquid Glass CSS variables
  useEffect(() => {
    saveSettings(settings);
    const root = document.documentElement;
    root.style.setProperty('--void-accent', accent.hex);
    root.style.setProperty('--void-accent-soft', accent.soft);
    root.style.setProperty('--void-accent-text', accent.onAccent);
    root.style.setProperty('--void-glass-alpha', String(settings.glassOpacity));
    root.style.setProperty('--void-glass-blur', `${settings.glassBlur}px`);
    root.dir = isRtlLanguage(settings.language) ? 'rtl' : 'ltr';
    root.classList.toggle('void-lite', Boolean(settings.liteMode));
    root.classList.toggle('void-reduce-fx', Boolean(settings.reduceMotionEffects));
  }, [accent, settings]);

  // Turn off continuous video torch if leaving video mode
  useEffect(() => {
    if (!isVideo && videoTorchOn) {
      setVideoTorchOn(false);
      camera.setTorch(false);
    }
  }, [camera, isVideo, videoTorchOn]);

  // Initial load of IndexedDB media + custom LUTs + saved GCam XML configs
  useEffect(() => {
    loadAllMedia().then(setMediaItems).catch(() => {});
    loadCustomLuts().then(setCustomLuts).catch(() => {});
    loadCustomXmls().then(setXmlConfigs).catch(() => {});
  }, []);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const updateSettings = useCallback((patch: Partial<CameraSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      tone: patch.tone ? patch.tone : prev.tone,
    }));
  }, []);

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

    const loop = (ts: number) => {
      if (stopped) return;
      rafId = requestAnimationFrame(loop);

      const st = stateRef.current;
      const fpsCap = st.settings.previewFpsCap;
      // Default 'auto' runs at smooth native 60fps so camera movement never feels sluggish/trailing!
      const effectiveFps = fpsCap === 24 ? 24 : fpsCap === 30 ? 30 : 60;
      const minFrameMs = effectiveFps >= 60 ? 12 : effectiveFps <= 24 ? 40 : 31;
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
            (st.mode === 'potret' && st.settings.portraitAperture < 12);
          const anyFx =
            anyTone ||
            anyLut ||
            anyXml ||
            anyBokeh ||
            stab !== 'off' ||
            st.settings.logProfile ||
            st.settings.hdrPlus ||
            st.settings.aiHdrBoost ||
            st.settings.highlightDim > 0 ||
            st.settings.sharpness > 0 ||
            st.settings.halation > 0 ||
            st.settings.fade > 0 ||
            st.mode === 'malam' ||
            st.mode === 'potret' ||
            st.effectiveAspectRatio === 'xpan' ||
            smoothZoomRef.current < 0.99;
          if (!anyFx) {
            if (Math.abs(lastDisplayedScale - liveDigital) > 0.002) {
              lastDisplayedScale = liveDigital;
              setDisplayDigitalScale(liveDigital);
            }
            return;
          }
        }

        const qMode = st.settings.previewQuality || 'auto';
        const userPreviewW = qMode === 'hemat' ? 640 : qMode === 'tajam' ? 1080 : 840;
        const previewMaxW = isLite
          ? isRecordingRef.current
            ? 960
            : Math.min(640, userPreviewW)
          : isRecordingRef.current
            ? isHighFps
              ? 1280
              : st.settings.videoResSize === '1080p'
                ? 1280
                : 1600
            : userPreviewW;

        const comparingOrig = compareLutOriginalRef.current;
        const xmlFactor = st.activeXml ? Math.max(0, Math.min(1, (st.settings.xmlIntensity ?? 100) / 100)) : 0;
        const stackedTone = comparingOrig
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

        const xmlSharp = comparingOrig || !st.activeXml ? 0 : st.activeXml.params.sharpness * xmlFactor;
        const xmlHiDim = comparingOrig || !st.activeXml ? 0 : st.activeXml.params.highlightDim * xmlFactor;
        const sharpBoost = Math.min(
          100,
          st.settings.sharpness + xmlSharp + (stab === 'super' ? 12 : 0)
        );
        const highlightDimCombined = Math.min(100, st.settings.highlightDim + xmlHiDim);
        const xmlHdrActive = Boolean(!comparingOrig && st.activeXml?.params.hdrBoost && xmlFactor > 0.25);

        const bokehStrength =
          st.mode === 'sinematik'
            ? Math.min(1, Math.max(0, (st.settings.cinematicBokeh || 0) / 100))
            : st.mode === 'potret' && st.settings.portraitAperture < 12
              ? Math.min(0.75, Math.max(0, (12 - st.settings.portraitAperture) / 13))
              : 0;

        renderer.render(
          vid,
          {
            zoom: liveDigital,
            aspectRatio: st.effectiveAspectRatio,
            mirror: st.facingMode === 'user',
            lut: comparingOrig ? BUILTIN_LUTS[0] : st.activeLut,
            lutIntensity: comparingOrig ? 0 : st.settings.lutIntensity,
            tone: stackedTone,
            logProfile: comparingOrig ? false : st.settings.logProfile,
            hdrPlus: st.settings.hdrPlus || xmlHdrActive,
            aiHdrBoost: st.settings.aiHdrBoost,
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
            bokehMode: st.mode === 'potret' ? 1 : 0,
            halation: comparingOrig || isLite ? 0 : (st.settings.halation || 0) / 100,
            fade: comparingOrig ? 0 : (st.settings.fade || 0) / 100,
            wideExpand,
          },
          previewMaxW
        );
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      renderer.dispose();
      glRendererRef.current = null;
    };
  }, [camera.activeHardwareZoomRef, camera.orientationRef, camera.videoRef]);

  // CSS fallback filter (only used if WebGL is unavailable)
  const previewCssFilter = useMemo(() => {
    let base = computeCombinedCssFilter(
      activeLut,
      settings.lutIntensity,
      settings.tone,
      settings.logProfile,
      settings.hdrPlus
    );
    if (settings.highlightDim > 5) {
      const b = Math.max(0.45, 1 - (settings.highlightDim / 100) * 0.42);
      base = `${base} brightness(${b.toFixed(2)})`;
    }
    if (settings.sharpness > 15) {
      const c = 1 + (settings.sharpness / 100) * 0.12;
      base = `${base} contrast(${c.toFixed(2)})`;
    }
    if (mode === 'malam') {
      base = `${base} brightness(1.12) contrast(1.06)`;
    }
    if (mode === 'potret' && settings.portraitLight === 'mono') {
      base = `${base} grayscale(1) contrast(1.25)`;
    }
    return base;
  }, [
    activeLut,
    mode,
    settings.hdrPlus,
    settings.highlightDim,
    settings.logProfile,
    settings.lutIntensity,
    settings.portraitLight,
    settings.sharpness,
    settings.tone,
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
   * High-quality 30fps Live Photo clip recorder directly from the GPU WebGL canvas (8 Mbps crisp video!)
   */
  const recordSmoothLiveClip = useCallback(
    async (durationMs: number): Promise<{ blob: Blob; mimeType: string } | null> => {
      if (typeof MediaRecorder === 'undefined') return null;

      const glCanvas = glCanvasRef.current;
      const vid = getRealVideoSource();
      let targetCanvas: HTMLCanvasElement;
      let stopDrawLoop: (() => void) | null = null;

      if (glCanvas && webglActive && glCanvas.width > 10) {
        targetCanvas = glCanvas;
      } else if (vid) {
        const tmp = document.createElement('canvas');
        targetCanvas = tmp;
        let active = true;
        const draw = () => {
          if (!active) return;
          renderSourceToCanvas(tmp, vid, {
            zoom: digitalScaleRef.current,
            aspectRatio: effectiveAspectRatio,
            mirror: camera.facingMode === 'user',
            lut: activeLut,
            lutIntensity: settings.lutIntensity,
            tone: settings.tone,
            logProfile: settings.logProfile,
            hdrPlus: settings.hdrPlus,
            highlightDim: settings.highlightDim,
            sharpness: settings.sharpness,
            targetWidth: 1280,
          });
          requestAnimationFrame(draw);
        };
        draw();
        stopDrawLoop = () => {
          active = false;
        };
      } else {
        return null;
      }

      try {
        const stream = targetCanvas.captureStream(30);
        const mimeType = pickSupportedVideoMimeType();
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 8_000_000,
        });
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        const finished = new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        });

        recorder.start(80);
        await new Promise((r) => setTimeout(r, durationMs));
        if (recorder.state !== 'inactive') recorder.stop();
        const blob = await finished;
        stopDrawLoop?.();
        if (blob.size < 1000) return null;
        return { blob, mimeType };
      } catch {
        stopDrawLoop?.();
        return null;
      }
    },
    [
      activeLut,
      camera.facingMode,
      effectiveAspectRatio,
      getRealVideoSource,
      settings.hdrPlus,
      settings.highlightDim,
      settings.logProfile,
      settings.lutIntensity,
      settings.sharpness,
      settings.tone,
      webglActive,
    ]
  );

  const executePhotoOrLiveCapture = useCallback(async () => {
    if (isVideo) return; // Strict video-only separation guard
    const vid = getRealVideoSource();
    if (!vid) {
      notify(t.quick.noCamTitle);
      return;
    }

    setIsCapturing(true);

    try {
      // Soft synchronized flash pulse sequence (1x / 2x / 3x Live Flash — camera blinks on EVERY pulse!)
      if (settings.flashMode !== 'off' && settings.flashMode !== 'auto') {
        await camera.runFlashSequence(settings.flashMode, (lit) => {
          setSoftFlashLit(lit);
          setCameraBlinkLit(lit);
        });
        await new Promise((r) => setTimeout(r, 45));
      }

      if (settings.shutterSound) playShutterSound('shutter');
      setFlashOverlay(true);
      window.setTimeout(() => setFlashOverlay(false), 160);

      const targetW =
        settings.photoResolution === '48 MP'
          ? 2560
          : settings.photoResolution === '24 MP'
            ? 1920
            : 1280;

      const mainCanvas = document.createElement('canvas');
      const isMirror = camera.facingMode === 'user';
      const isPortrait = mode === 'potret';
      const anyHdrOn = Boolean(settings.hdrPlus || settings.aiHdrBoost || activeXml?.params.hdrBoost);
      const shouldLive = settings.livePhoto && !isVideo && mode !== 'malam';

      let dims = { width: 0, height: 0 };
      const glCanvas = glCanvasRef.current;

      // Capture high-bitrate 30fps Live Photo clip FIRST when live mode is active,
      // so the final keyframe shown at the END of the Live Photo matches the crisp ending moment!
      let liveClip: { blob: Blob; mimeType: string } | null = null;
      if (shouldLive) {
        setLiveRecProgress(true);
        notify(t.quick.processingLive);
        liveClip = await recordSmoothLiveClip(Math.round(settings.liveDuration * 1000));
        setLiveRecProgress(false);
      }

      // Real anti-blur multi-frame sharpest-frame capture (picks clearest frame on slight movement!)
      if (glCanvas && webglActive && glCanvas.width > 10 && !isPortrait) {
        mainCanvas.width = Math.min(targetW, Math.max(glCanvas.width, 1280));
        mainCanvas.height = Math.round(
          (mainCanvas.width * glCanvas.height) / Math.max(1, glCanvas.width)
        );
        const burstSamples = settings.liteMode ? 1 : 4;
        dims = await captureSharpestFrame(glCanvas, mainCanvas, burstSamples, 30);
      }

      if (dims.width === 0 || isCanvasNearlyBlack(mainCanvas)) {
        dims = renderSourceToCanvas(mainCanvas, vid, {
          zoom: digitalScaleRef.current,
          aspectRatio: effectiveAspectRatio,
          mirror: isMirror,
          lut: activeLut,
          lutIntensity: settings.lutIntensity,
          tone: {
            ...settings.tone,
            exposure: mode === 'malam' ? settings.tone.exposure + 0.35 : settings.tone.exposure,
          },
          logProfile: settings.logProfile,
          hdrPlus: settings.hdrPlus,
          aiHdrBoost: false,
          highlightDim: settings.highlightDim,
          sharpness: settings.sharpness,
          isPortrait,
          portraitLight: settings.portraitLight,
          portraitAperture: settings.portraitAperture,
          portraitFocusX: settings.cinematicFocusX ?? 0.5,
          portraitFocusY: settings.cinematicFocusY ?? 0.48,
          targetWidth: targetW,
        });
      }

      // Apply vivid crisp HDR HD+ on photo capture OR at the finale of a Live Photo when HDR is ON!
      if (
        (settings.aiHdrBoost || (liveClip && anyHdrOn)) &&
        dims.width > 0 &&
        !isCanvasNearlyBlack(mainCanvas)
      ) {
        applyComputationalHdrHd(mainCanvas, {
          hdrBoost: true,
          highlightDim: Math.max(18, settings.highlightDim),
          sharpness: Math.max(liveClip ? 38 : 26, settings.sharpness),
        });
      }

      if (dims.width === 0 || isCanvasNearlyBlack(mainCanvas)) {
        await new Promise((r) => setTimeout(r, 120));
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

      const captureTs = Date.now();

      // Sleek Voidcam + Device Name watermark stamp
      if (settings.showWatermark && dims.width > 0) {
        const badges: string[] = [];
        if (mode === 'xpan') badges.push('XPAN');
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
        });
      }

      const dataUrl = mainCanvas.toDataURL('image/jpeg', 0.96);
      if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 500) {
        throw new Error('empty_capture');
      }

      const media: CapturedMedia = {
        id: `void_${captureTs}`,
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
        lutName: activeLut?.name || 'Original',
        ev: settings.tone.exposure,
        aperture: isPortrait ? settings.portraitAperture : undefined,
        portraitLight: isPortrait ? settings.portraitLight : undefined,
        hdrEnhanced: anyHdrOn,
        logProfile: settings.logProfile,
        favorite: false,
      };

      await saveMediaItem(media);
      setMediaItems((prev) => [media, ...prev]);
      notify(
        media.type === 'live'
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
      setSoftFlashLit(false);
      setCameraBlinkLit(false);
      setFlashOverlay(false);
      setLiveRecProgress(false);
      setIsCapturing(false);
    }
  }, [
    activeDeviceName,
    activeLut,
    activeXml,
    camera,
    currentZoom,
    effectiveAspectRatio,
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

  const stopVideoRecording = useCallback(() => {
    if (recordIntervalRef.current) {
      window.clearInterval(recordIntervalRef.current);
      recordIntervalRef.current = null;
    }
    if (recordRafRef.current) {
      cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
    if (settings.shutterSound) playShutterSound('videoStop');
  }, [settings.shutterSound]);

  const startVideoRecording = useCallback(() => {
    const vid = getRealVideoSource();
    if (!vid) {
      notify(t.quick.noCamTitle);
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      notify('MediaRecorder unavailable on this browser');
      return;
    }

    const targetDims = getVideoTargetDims(settings.videoResSize);
    const fps = mode === 'slomo' ? 24 : mode === 'waktu' ? 12 : settings.videoFps;
    const glCanvas = glCanvasRef.current;

    let streamCanvas: HTMLCanvasElement;
    if (glCanvas && webglActive && glCanvas.width > 10) {
      streamCanvas = glCanvas;
    } else {
      const fb = document.createElement('canvas');
      recordFallbackCanvasRef.current = fb;
      renderSourceToCanvas(fb, vid, {
        zoom: digitalScaleRef.current,
        aspectRatio: effectiveAspectRatio,
        mirror: camera.facingMode === 'user',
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

      const drawFb = () => {
        if (!recorderRef.current || recorderRef.current.state === 'inactive') return;
        const curVid = getRealVideoSource();
        if (curVid && recordFallbackCanvasRef.current) {
          renderSourceToCanvas(recordFallbackCanvasRef.current, curVid, {
            zoom: digitalScaleRef.current,
            aspectRatio: effectiveAspectRatio,
            mirror: camera.facingMode === 'user',
            lut: activeLut,
            lutIntensity: settings.lutIntensity,
            tone: settings.tone,
            logProfile: settings.logProfile,
            hdrPlus: settings.hdrPlus,
            highlightDim: settings.highlightDim,
            sharpness: settings.sharpness,
            targetWidth: Math.min(targetDims.width, 1280),
          });
        }
        recordRafRef.current = requestAnimationFrame(drawFb);
      };
      recordRafRef.current = requestAnimationFrame(drawFb);
    }

    const posterDataUrl = streamCanvas.toDataURL('image/jpeg', 0.78);
    const outW = streamCanvas.width;
    const outH = streamCanvas.height;

    const stream = streamCanvas.captureStream(fps);
    const mimeType = pickSupportedVideoMimeType();
    const bitrate =
      settings.videoResSize === '8K'
        ? 11_000_000
        : settings.videoResSize === '4K'
          ? 9_000_000
          : settings.videoResSize === '2K'
            ? 6_500_000
            : 4_500_000;

    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: bitrate,
    });
    recordChunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
    };

    recordStartRef.current = Date.now();
    recorder.onstop = async () => {
      const durationSec = Math.max(0.5, (Date.now() - recordStartRef.current) / 1000);
      const blob = new Blob(recordChunksRef.current, { type: mimeType });
      const item: CapturedMedia = {
        id: `vid_${Date.now()}`,
        type: 'video',
        mode,
        createdAt: Date.now(),
        dataUrl: posterDataUrl,
        videoBlob: blob,
        videoMimeType: mimeType,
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
      notify(t.quick.videoSaved);
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setIsRecording(true);
    setRecordingSec(0);
    if (settings.shutterSound) playShutterSound('videoStart');

    recordIntervalRef.current = window.setInterval(() => {
      setRecordingSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
    }, 300);
  }, [
    activeDeviceName,
    activeLut,
    camera.facingMode,
    currentZoom,
    effectiveAspectRatio,
    getRealVideoSource,
    mode,
    notify,
    settings,
    t.quick.noCamTitle,
    t.quick.videoSaved,
    webglActive,
  ]);

  const handleShutter = useCallback(() => {
    if (isCapturing || countdown !== null) return;
    if (isVideo) {
      if (isRecording) stopVideoRecording();
      else startVideoRecording();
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
          executePhotoOrLiveCapture();
        } else {
          setCountdown(left);
          if (settings.shutterSound) playShutterSound('tick');
        }
      }, 1000);
      return;
    }

    executePhotoOrLiveCapture();
  }, [
    countdown,
    executePhotoOrLiveCapture,
    isCapturing,
    isRecording,
    isVideo,
    settings.shutterSound,
    settings.timerSec,
    startVideoRecording,
    stopVideoRecording,
  ]);

  // Hardware Volume Button Shutter (captures photo or toggles video recording!)
  useEffect(() => {
    if (!settings.volumeShutter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const code = e.keyCode || e.which;
      const isVolumeKey =
        e.key === 'AudioVolumeUp' ||
        e.key === 'AudioVolumeDown' ||
        e.key === 'VolumeUp' ||
        e.key === 'VolumeDown' ||
        code === 175 ||
        code === 174 ||
        code === 24 ||
        code === 25;
      if (isVolumeKey) {
        e.preventDefault();
        if (!drawerOpen && !galleryOpen && !welcomeOpen) {
          handleShutter();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, galleryOpen, handleShutter, settings.volumeShutter, welcomeOpen]);

  // Real-time mini luminance histogram in Pro Optical mode (paused in Lite / Reduce FX / menu / recording)
  useEffect(() => {
    if (
      settings.viewfinderStyle !== 'pro' ||
      settings.liteMode ||
      settings.reduceMotionEffects ||
      drawerOpen ||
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
    }, 340);

    return () => window.clearInterval(timer);
  }, [
    drawerOpen,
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
    // Move optical bokeh focal plane directly to the tapped point in Sinematik & Potret modes!
    if (mode === 'sinematik' || mode === 'potret') {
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

  const handleImportLut = async (lut: LutPreset) => {
    await saveCustomLut(lut);
    setCustomLuts((prev) => [lut, ...prev]);
  };

  const handleDeleteLut = async (id: string) => {
    await deleteCustomLut(id);
    setCustomLuts((prev) => prev.filter((l) => l.id !== id));
    if (settings.activeLutId === id) {
      updateSettings({ activeLutId: 'original' });
    }
  };

  const handleImportXml = async (xml: GcamXmlConfig) => {
    await saveCustomXml(xml);
    setXmlConfigs((prev) => [xml, ...prev]);
  };

  const handleDeleteXml = async (id: string) => {
    await deleteCustomXml(id);
    setXmlConfigs((prev) => prev.filter((x) => x.id !== id));
    if (settings.activeXmlId === id) {
      updateSettings({ activeXmlId: null });
    }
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

  const handleSaveEditedCopy = async (copy: CapturedMedia) => {
    await saveMediaItem(copy);
    setMediaItems((prev) => [copy, ...prev]);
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
            className={`absolute inset-0 h-full w-full ${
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
              transform: `${camera.facingMode === 'user' ? 'scaleX(-1) ' : ''}scale(${displayDigitalScale})`,
            }}
          />

          {/* 60fps GPU WebGL Processed Live Stream (real LUT .cube + LOG + 360° Lock + Highlight Dim + Sharpen!) */}
          <canvas
            ref={glCanvasRef}
            className={`absolute inset-0 h-full w-full ${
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

          {/* Soft camera blink pulse layer synchronized with 1x/2x/3x Live flash */}
          {cameraBlinkLit && (
            <div className="animate-camera-blink pointer-events-none absolute inset-0 z-30 bg-amber-50/45" />
          )}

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
                {settings.aiHdrBoost ? ' · HDR+' : ''}
              </span>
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
          </div>
          )}

          {flashOverlay && (
            <div className="animate-shutter-flash pointer-events-none absolute inset-0 z-40 bg-white/80" />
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
              disabled={isCapturing || !camera.isLiveCamera}
              className="liquid-shutter-ring relative flex h-[78px] w-[78px] items-center justify-center rounded-full p-1 disabled:opacity-70"
              style={{
                boxShadow: `0 0 0 2.5px ${isVideo ? '#ef4444' : accent.hex}, 0 12px 32px rgba(0,0,0,0.42)`,
              }}
              aria-label={isVideo ? 'Record video' : 'Take photo'}
            >
              {(isCapturing || liveRecProgress) && (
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
                <div className="relative h-full w-full overflow-hidden rounded-[13px]">
                  <img
                    src={latestMedia.dataUrl}
                    alt="Latest capture"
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

      {/* Soft Warm Live Flash Overlay */}
      {softFlashLit && (
        <div className="pointer-events-none fixed inset-0 z-50 bg-amber-50/45 transition-opacity duration-75" />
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
        onSaveEditedCopy={handleSaveEditedCopy}
        onNotify={notify}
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
