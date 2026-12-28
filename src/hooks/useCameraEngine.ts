import { useCallback, useEffect, useRef, useState } from 'react';
import {
  detectDeviceNameSync,
  FlashMode,
  getVideoTargetDims,
  VideoFps,
  VideoResSize,
  ZoomHardwareInfo,
} from '../types/camera';

export interface CameraStartOptions {
  facing?: 'environment' | 'user';
  specificDeviceId?: string | null;
  resSize?: VideoResSize;
  fps?: VideoFps;
  preferNativeSensor?: boolean;
}

export interface LiveOrientation {
  /** Clamped horizon roll (-45..45 deg) for waterpass UI */
  clampedRollDeg: number;
  /** Full continuous 360° roll (-180..180 deg) for Horizon Lock & 360° Lock */
  fullRollDeg: number;
  /** Device pitch (-180..180 deg) */
  pitchDeg: number;
  /** Device compass yaw (0..360 deg) */
  yawDeg: number;
  /** Smoothed high-frequency gyro offsets for EIS/Super/Gyro stabilization */
  shakeX: number;
  shakeY: number;
}

const DEFAULT_HARDWARE: ZoomHardwareInfo = {
  hasNativeZoom: false,
  nativeMin: 1,
  nativeMax: 1,
  nativeStep: 0.1,
  hasUltraWideLens: false,
  ultraWideDeviceId: null,
  mainRearDeviceId: null,
  telephotoDeviceId: null,
  rearCameraCount: 0,
  frontCameraCount: 0,
  activeDeviceLabel: '-',
  actualWidth: 0,
  actualHeight: 0,
  actualFps: 0,
};

export function useCameraEngine(initialResSize: VideoResSize = '4K', initialFps: VideoFps = 30) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const currentDeviceIdRef = useRef<string | null>(null);
  const activeHardwareZoomRef = useRef<number>(1);
  const hwZoomTimerRef = useRef<number | null>(null);

  // Zero-render high-frequency orientation ref read directly inside 60fps WebGL loop!
  const orientationRef = useRef<LiveOrientation>({
    clampedRollDeg: 0,
    fullRollDeg: 0,
    pitchDeg: 0,
    yawDeg: 0,
    shakeX: 0,
    shakeY: 0,
  });
  const prevGammaRef = useRef<number | null>(null);
  const prevBetaRef = useRef<number | null>(null);
  const filteredRollRef = useRef<number>(0);
  const filteredFullRollRef = useRef<number>(0);
  const hasMotionGravityRef = useRef<boolean>(false);
  const filteredGravXRef = useRef<number>(0);
  const filteredGravYRef = useRef<number>(-9.8);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isLiveCamera, setIsLiveCamera] = useState(false);
  const [hasVideoFrame, setHasVideoFrame] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hardwareInfo, setHardwareInfo] = useState<ZoomHardwareInfo>(DEFAULT_HARDWARE);
  const [activeHardwareZoom, setActiveHardwareZoom] = useState(1);
  const [tiltAngleDeg, setTiltAngleDeg] = useState(0);
  const motionTrackingActiveRef = useRef<boolean>(false);
  const levelUiActiveRef = useRef<boolean>(false);
  const lastEmittedTiltRef = useRef<number>(0);
  const setMotionTrackingMode = useCallback((stabActive: boolean, uiTiltActive: boolean) => {
    motionTrackingActiveRef.current = stabActive || uiTiltActive;
    levelUiActiveRef.current = uiTiltActive;
    if (!stabActive && !uiTiltActive) {
      const cur = orientationRef.current;
      cur.shakeX = 0;
      cur.shakeY = 0;
    }
  }, []);
  const [torchSupported, setTorchSupported] = useState(false);
  const torchSupportedRef = useRef(false);
  const [detectedDeviceName, setDetectedDeviceName] = useState<string>(() =>
    detectDeviceNameSync()
  );

  // Try richer device model detection via User-Agent Client Hints (Android Chrome)
  useEffect(() => {
    const navAny = navigator as Navigator & {
      userAgentData?: {
        getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string }>;
      };
    };
    if (navAny.userAgentData?.getHighEntropyValues) {
      navAny.userAgentData
        .getHighEntropyValues(['model'])
        .then((res) => {
          const model = (res?.model || '').trim();
          if (model.length >= 2) {
            setDetectedDeviceName(model);
          }
        })
        .catch(() => {
          // keep sync UA fallback
        });
    }
  }, []);

  const stopStream = useCallback(() => {
    setHasVideoFrame(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
  }, []);

  const waitForVideoFrame = useCallback(async (video: HTMLVideoElement): Promise<boolean> => {
    if (video.readyState >= 2 && video.videoWidth > 0) return true;
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('playing', onReady);
        window.clearTimeout(timeout);
        resolve(ok);
      };
      const onReady = () => {
        if (video.videoWidth > 0) done(true);
      };
      const timeout = window.setTimeout(() => {
        done(video.readyState >= 2 && video.videoWidth > 0);
      }, 4500);
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('playing', onReady);
    });
  }, []);

  const inspectDevicesAndTrack = useCallback(async (track: MediaStreamTrack | null) => {
    const info: ZoomHardwareInfo = { ...DEFAULT_HARDWARE };

    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videos = devices.filter((d) => d.kind === 'videoinput');
        let rearCount = 0;
        let frontCount = 0;

        for (const d of videos) {
          const label = (d.label || '').toLowerCase();
          const isFront =
            label.includes('front') ||
            label.includes('user') ||
            label.includes('selfie') ||
            label.includes('depan');
          if (isFront) {
            frontCount += 1;
            continue;
          }
          rearCount += 1;
          if (
            label.includes('ultra') ||
            label.includes('0.5') ||
            label.includes('0.6') ||
            (label.includes('wide angle') && !label.includes('tele'))
          ) {
            if (!info.ultraWideDeviceId) info.ultraWideDeviceId = d.deviceId;
            info.hasUltraWideLens = true;
          } else if (label.includes('tele') || label.includes('zoom') || label.includes('periscope')) {
            if (!info.telephotoDeviceId) info.telephotoDeviceId = d.deviceId;
          } else {
            if (!info.mainRearDeviceId) info.mainRearDeviceId = d.deviceId;
          }
        }
        info.rearCameraCount = rearCount;
        info.frontCameraCount = frontCount;
      }
    } catch {
      // ignore enumeration errors
    }

    if (track) {
      info.activeDeviceLabel = track.label || 'Active Camera';
      try {
        const settings = typeof track.getSettings === 'function' ? track.getSettings() || {} : {};
        info.actualWidth = settings.width || 0;
        info.actualHeight = settings.height || 0;
        info.actualFps = Math.round(settings.frameRate || 0);
      } catch {
        // ignore quirky getSettings implementations
      }

      let hasTorch = false;
      try {
        if (typeof track.getCapabilities === 'function') {
          const caps = (track.getCapabilities() || {}) as MediaTrackCapabilities & {
            zoom?: { min: number; max: number; step?: number };
            torch?: boolean;
          };
          if (caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number') {
            info.hasNativeZoom = caps.zoom.max > caps.zoom.min;
            info.nativeMin = caps.zoom.min;
            info.nativeMax = caps.zoom.max;
            info.nativeStep = caps.zoom.step || 0.1;
            if (caps.zoom.min < 0.95) {
              info.hasUltraWideLens = true;
            }
          }
          hasTorch = Boolean(caps.torch);
        }
      } catch {
        hasTorch = false;
      }
      torchSupportedRef.current = hasTorch;
      setTorchSupported(hasTorch);
    } else {
      torchSupportedRef.current = false;
      setTorchSupported(false);
    }

    setHardwareInfo(info);
    return info;
  }, []);

  const startCamera = useCallback(
    async (opts: CameraStartOptions = {}) => {
      const targetFacing = opts.facing ?? facingMode;
      const targetRes = getVideoTargetDims(opts.resSize ?? initialResSize);
      const targetFps = opts.fps ?? initialFps;

      setIsLoading(true);
      setErrorMessage(null);
      stopStream();

      if (!navigator.mediaDevices?.getUserMedia) {
        setIsLiveCamera(false);
        setHasVideoFrame(false);
        setIsLoading(false);
        setErrorMessage('media_unsupported');
        await inspectDevicesAndTrack(null);
        return false;
      }

      // Prefer full native 4:3 phone camera sensor framing on startup (zero forced 16:9 crop!)
      const useNativeSensor = opts.preferNativeSensor !== false;
      const baseVideoConstraints: MediaTrackConstraints = useNativeSensor
        ? {
            width: { ideal: 1920 },
            height: { ideal: 1440 },
            aspectRatio: { ideal: 4 / 3 },
            frameRate: { ideal: Math.max(30, targetFps) },
          }
        : {
            width: { ideal: targetRes.width },
            height: { ideal: targetRes.height },
            frameRate: { ideal: Math.max(30, targetFps) },
          };

      const candidateConstraints: MediaStreamConstraints[] = [
        {
          audio: false,
          video: opts.specificDeviceId
            ? {
                ...baseVideoConstraints,
                deviceId: { exact: opts.specificDeviceId },
              }
            : {
                ...baseVideoConstraints,
                facingMode: { ideal: targetFacing },
              },
        },
        {
          audio: false,
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        {
          audio: false,
          video: { facingMode: { ideal: targetFacing } },
        },
        {
          audio: false,
          video: true,
        },
      ];

      const applyAntiBlurTrackHints = async (track: MediaStreamTrack | null) => {
        if (!track || typeof track.getCapabilities !== 'function') return;
        try {
          const caps = (track.getCapabilities() || {}) as MediaTrackCapabilities & {
            focusMode?: string[];
            exposureMode?: string[];
            whiteBalanceMode?: string[];
            sharpness?: { min: number; max: number };
            zoom?: { min: number; max: number; step?: number };
          };
          const adv: Record<string, unknown> = {};
          if (
            caps.zoom &&
            typeof caps.zoom.min === 'number' &&
            typeof caps.zoom.max === 'number' &&
            caps.zoom.min <= 1 &&
            caps.zoom.max >= 1
          ) {
            const currentZoomSetting = (track.getSettings?.() as { zoom?: number })?.zoom;
            if (typeof currentZoomSetting === 'number' && Math.abs(currentZoomSetting - 1) > 0.02) {
              adv.zoom = 1;
            }
          }
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            adv.focusMode = 'continuous';
          }
          if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
            adv.exposureMode = 'continuous';
          }
          if (
            Array.isArray(caps.whiteBalanceMode) &&
            caps.whiteBalanceMode.includes('continuous')
          ) {
            adv.whiteBalanceMode = 'continuous';
          }
          if (caps.sharpness && typeof caps.sharpness.max === 'number') {
            adv.sharpness = Math.round(
              caps.sharpness.min + (caps.sharpness.max - caps.sharpness.min) * 0.88
            );
          }
          if (Object.keys(adv).length > 0) {
            await track.applyConstraints({
              advanced: [adv as MediaTrackConstraintSet],
            });
          }
        } catch {
          // Device ISP does not expose optional tuning keys; keep native stream
        }
      };

      const attachStream = async (stream: MediaStream): Promise<boolean> => {
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] || null;
        try {
          currentDeviceIdRef.current =
            track?.getSettings?.().deviceId || opts.specificDeviceId || null;
        } catch {
          currentDeviceIdRef.current = opts.specificDeviceId || null;
        }

        await applyAntiBlurTrackHints(track);

        let gotFrame = false;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          videoRef.current.setAttribute('webkit-playsinline', 'true');
          videoRef.current.muted = true;
          videoRef.current.defaultMuted = true;
          try {
            await videoRef.current.play();
          } catch {
            // allow delayed metadata play on iOS/Android WebViews
          }
          gotFrame = await waitForVideoFrame(videoRef.current);
        }

        await inspectDevicesAndTrack(track);
        setFacingMode(targetFacing);
        setIsLiveCamera(true);
        setHasVideoFrame(gotFrame);
        setIsLoading(false);
        setActiveHardwareZoom(1);
        activeHardwareZoomRef.current = 1;
        return true;
      };

      let lastErr: unknown = null;
      for (const c of candidateConstraints) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(c);
          return await attachStream(stream);
        } catch (err) {
          lastErr = err;
          // If permission explicitly denied, stop retrying immediately
          const name = (err as { name?: string })?.name;
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            break;
          }
        }
      }

      setIsLiveCamera(false);
      setHasVideoFrame(false);
      setIsLoading(false);
      setErrorMessage(
        (lastErr as { name?: string })?.name === 'NotAllowedError'
          ? 'permission_denied'
          : 'camera_unavailable'
      );
      await inspectDevicesAndTrack(null);
      return false;
    },
    [facingMode, initialFps, initialResSize, inspectDevicesAndTrack, stopStream, waitForVideoFrame]
  );

  const applySensorFormat = useCallback(
    async (resSize: VideoResSize, fps: VideoFps) => {
      const track = streamRef.current?.getVideoTracks()[0];
      if (!track) return;
      const target = getVideoTargetDims(resSize);
      // Cap raw browser stream dimensions so mobile ISPs stay silky smooth even when 4K/8K or 60p is selected
      const safeMaxW = fps >= 60 ? 1920 : 2560;
      const safeW = Math.min(target.width, safeMaxW);
      const safeH = Math.round((safeW * 9) / 16);
      try {
        await track.applyConstraints({
          width: { ideal: safeW },
          height: { ideal: safeH },
          frameRate: { ideal: fps, max: fps >= 60 ? 60 : Math.max(30, fps) },
        });
        await inspectDevicesAndTrack(track);
      } catch {
        // Keep active stream if device rejects constraint
      }
    },
    [inspectDevicesAndTrack]
  );

  useEffect(() => {
    startCamera({ facing: 'environment', resSize: initialResSize, fps: initialFps });
    return () => {
      if (hwZoomTimerRef.current) window.clearTimeout(hwZoomTimerRef.current);
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dual-sensor 360° Horizon Lock & Smooth Gimbal engine (zero-render ref read at 60fps!)
  useEffect(() => {
    let lastUiUpdate = 0;

    const getScreenAngle = (): number => {
      try {
        const ang =
          typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number'
            ? screen.orientation.angle
            : typeof (window as Window & { orientation?: number }).orientation === 'number'
              ? Number((window as Window & { orientation?: number }).orientation)
              : 0;
        return ang || 0;
      } catch {
        return 0;
      }
    };

    const applyContinuousRoll = (rawDeg: number, smoothGain: number) => {
      // Generous straight-lock deadzone: when phone is held normally straight (<3.5°), keep DEAD-LEVEL 0°!
      let targetDeg = rawDeg;
      const signedNorm = (((rawDeg % 360) + 540) % 360) - 180;
      const absNorm = Math.abs(signedNorm);
      if (absNorm < 3.5) {
        targetDeg = Math.round(rawDeg / 360) * 360;
      }

      // Unwrap shortest delta so rotating past ±180° flows effortlessly around the full 360°!
      let rollDelta = targetDeg - filteredFullRollRef.current;
      while (rollDelta > 180) rollDelta -= 360;
      while (rollDelta < -180) rollDelta += 360;
      filteredFullRollRef.current += rollDelta * smoothGain;

      // Clamped roll (-32..32) with deadzone so Horizon Lock stays natural & never aggressively skewed
      const clampedTarget = Math.max(-32, Math.min(32, absNorm < 3.5 ? 0 : signedNorm));
      filteredRollRef.current += (clampedTarget - filteredRollRef.current) * smoothGain;

      const cur = orientationRef.current;
      cur.fullRollDeg = filteredFullRollRef.current;
      cur.clampedRollDeg = filteredRollRef.current;

      if (!levelUiActiveRef.current) return;
      const now = performance.now();
      if (now - lastUiUpdate > 160) {
        const nextTilt = Number(cur.clampedRollDeg.toFixed(1));
        if (Math.abs(nextTilt - lastEmittedTiltRef.current) >= 0.5) {
          lastUiUpdate = now;
          lastEmittedTiltRef.current = nextTilt;
          setTiltAngleDeg(nextTilt);
        }
      }
    };

    // Detect proper acceleration sign convention: W3C/Android reports y=+9.8 upright, iOS reports y=-9.8 upright
    const isIosMotion =
      typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const gravSign = isIosMotion ? -1 : 1;

    // PRIMARY: Gravity vector via DeviceMotion — ZERO gimbal lock & ZERO upside-down 180° flip!
    const handleMotion = (e: DeviceMotionEvent) => {
      if (!motionTrackingActiveRef.current) return;
      const ag = e.accelerationIncludingGravity;
      if (!ag || (ag.x === null && ag.y === null)) return;
      const ax = typeof ag.x === 'number' ? ag.x : 0;
      const ay = typeof ag.y === 'number' ? ag.y : 0;

      hasMotionGravityRef.current = true;
      // Responsive gravity tracking so Horizon Lock follows phone crisply with zero rubbery lag
      filteredGravXRef.current += (ax - filteredGravXRef.current) * 0.34;
      filteredGravYRef.current += (ay - filteredGravYRef.current) * 0.34;

      const inPlaneMag = Math.hypot(filteredGravXRef.current, filteredGravYRef.current);
      // Only compute roll when phone is held reasonably upright (> ~4.2 m/s² in screen plane),
      // avoiding crooked tilt when aiming downward/upward or resting flat.
      if (inPlaneMag > 4.2) {
        const rawGravDeg =
          (Math.atan2(gravSign * filteredGravXRef.current, gravSign * filteredGravYRef.current) * 180) /
            Math.PI -
          getScreenAngle();
        applyContinuousRoll(rawGravDeg, 0.34);
      } else {
        // Gently relax toward straight 0° when tilted nearly flat
        applyContinuousRoll(0, 0.22);
      }

      // Snappy inertial shake offset that settles fast when camera stops panning
      const rotRate = e.rotationRate;
      const cur = orientationRef.current;
      const clampOff = (v: number) => Math.max(-0.015, Math.min(0.015, v));
      if (rotRate && (typeof rotRate.beta === 'number' || typeof rotRate.alpha === 'number')) {
        const rAlpha = typeof rotRate.alpha === 'number' ? rotRate.alpha : 0;
        const rBeta = typeof rotRate.beta === 'number' ? rotRate.beta : 0;
        cur.shakeX = clampOff(cur.shakeX * 0.68 - rAlpha * 0.00022);
        cur.shakeY = clampOff(cur.shakeY * 0.68 + rBeta * 0.00022);
      } else {
        const linX = ax - filteredGravXRef.current;
        const linY = ay - filteredGravYRef.current;
        cur.shakeX = clampOff(cur.shakeX * 0.65 - linX * 0.0022);
        cur.shakeY = clampOff(cur.shakeY * 0.65 + linY * 0.0022);
      }
    };

    // FALLBACK: DeviceOrientation (used on devices without accelerationIncludingGravity)
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (!motionTrackingActiveRef.current) return;
      const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
      const beta = typeof e.beta === 'number' ? e.beta : 0;
      const alpha = typeof e.alpha === 'number' ? e.alpha : 0;

      const cur = orientationRef.current;
      cur.pitchDeg = beta;
      cur.yawDeg = alpha;

      if (hasMotionGravityRef.current) return;

      // Avoid wild gamma jumps when phone is held vertically near beta = 90°
      if (Math.abs(beta) > 78 && Math.abs(beta) < 102) {
        applyContinuousRoll(0, 0.25);
      } else {
        let fullRoll = gamma - getScreenAngle();
        if (Math.abs(beta) > 102) {
          fullRoll = (beta > 0 ? 180 - gamma : -180 - gamma) - getScreenAngle();
        }
        applyContinuousRoll(fullRoll, 0.34);
      }

      const dGamma = prevGammaRef.current === null ? 0 : gamma - prevGammaRef.current;
      const dBeta = prevBetaRef.current === null ? 0 : beta - prevBetaRef.current;
      prevGammaRef.current = gamma;
      prevBetaRef.current = beta;
      const clampOff = (v: number) => Math.max(-0.015, Math.min(0.015, v));
      cur.shakeX = clampOff(cur.shakeX * 0.68 - dGamma * 0.0012);
      cur.shakeY = clampOff(cur.shakeY * 0.68 - dBeta * 0.0012);
    };

    if (typeof window !== 'undefined') {
      if ('DeviceMotionEvent' in window) {
        window.addEventListener('devicemotion', handleMotion, { capture: true, passive: true });
      }
      if ('DeviceOrientationEvent' in window) {
        window.addEventListener('deviceorientation', handleOrientation, { capture: true, passive: true });
      }
    }
    return () => {
      if (typeof window !== 'undefined') {
        if ('DeviceMotionEvent' in window) {
          window.removeEventListener('devicemotion', handleMotion, true);
        }
        if ('DeviceOrientationEvent' in window) {
          window.removeEventListener('deviceorientation', handleOrientation, true);
        }
      }
    };
  }, []);

  const requestGyroPermission = useCallback(async () => {
    try {
      const DOE = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof DOE?.requestPermission === 'function') {
        await DOE.requestPermission();
      }
      const DME = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof DME?.requestPermission === 'function') {
        await DME.requestPermission();
      }
    } catch {
      // ignore if unsupported or declined
    }
  }, []);

  const flipCamera = useCallback(
    async (resSize?: VideoResSize, fps?: VideoFps) => {
      const next = facingMode === 'environment' ? 'user' : 'environment';
      setFacingMode(next);
      await startCamera({ facing: next, specificDeviceId: null, resSize, fps });
    },
    [facingMode, startCamera]
  );

  /**
   * Switch physical rear lens ONLY when user taps discrete preset button (e.g. 0.6× ↔ 1×).
   * Never invoked continuously during slider drag so zooming stays silky smooth!
   */
  const switchPhysicalLensForPreset = useCallback(
    async (requestedZoom: number): Promise<boolean> => {
      if (!isLiveCamera || facingMode !== 'environment') return false;

      if (
        requestedZoom < 0.9 &&
        hardwareInfo.ultraWideDeviceId &&
        currentDeviceIdRef.current !== hardwareInfo.ultraWideDeviceId
      ) {
        await startCamera({
          facing: 'environment',
          specificDeviceId: hardwareInfo.ultraWideDeviceId,
        });
        setActiveHardwareZoom(requestedZoom);
        return true;
      }

      if (
        requestedZoom >= 0.95 &&
        hardwareInfo.ultraWideDeviceId &&
        currentDeviceIdRef.current === hardwareInfo.ultraWideDeviceId &&
        hardwareInfo.mainRearDeviceId
      ) {
        await startCamera({
          facing: 'environment',
          specificDeviceId: hardwareInfo.mainRearDeviceId,
        });
        return true;
      }
      return false;
    },
    [facingMode, hardwareInfo.mainRearDeviceId, hardwareInfo.ultraWideDeviceId, isLiveCamera, startCamera]
  );

  /**
   * Reset any hardware track zoom back to 1x so WebGL performs exact, zero-lag,
   * zero-double-zoom optical-smooth scaling!
   */
  const scheduleHardwareZoom = useCallback((_requestedZoom: number) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hardwareInfo.hasNativeZoom) return;
    if (Math.abs(activeHardwareZoomRef.current - 1) > 0.02) {
      if (hwZoomTimerRef.current) window.clearTimeout(hwZoomTimerRef.current);
      hwZoomTimerRef.current = window.setTimeout(() => {
        track
          .applyConstraints({
            advanced: [{ zoom: 1 } as MediaTrackConstraintSet],
          })
          .then(() => {
            activeHardwareZoomRef.current = 1;
            setActiveHardwareZoom(1);
          })
          .catch(() => {});
      }, 60);
    }
  }, [hardwareInfo.hasNativeZoom]);

  const setTorch = useCallback(async (on: boolean) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupportedRef.current) return;
    try {
      await track.applyConstraints({
        advanced: [{ torch: on } as MediaTrackConstraintSet],
      });
    } catch {
      // ignore unsupported torch
    }
  }, []);

  const setAeLock = useCallback(async (locked: boolean) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return false;
    try {
      const caps = track.getCapabilities() as MediaTrackCapabilities & {
        exposureMode?: string[];
      };
      if (Array.isArray(caps.exposureMode)) {
        const target = locked ? 'manual' : 'continuous';
        if (caps.exposureMode.includes(target)) {
          await track.applyConstraints({
            advanced: [{ exposureMode: target } as MediaTrackConstraintSet],
          });
          return true;
        }
      }
    } catch {
      // Fallback handled cleanly in app state
    }
    return false;
  }, []);

  const runFlashSequence = useCallback(
    async (
      mode: FlashMode,
      onPulse?: (lit: boolean) => void,
      opts?: { isLive?: boolean; isLowLight?: boolean; speed?: number; brightness?: number }
    ): Promise<void> => {
      if (mode === 'off') return;
      if (mode === 'auto' && !opts?.isLowLight) return;

      const isLive = Boolean(opts?.isLive);
      const speed = Math.max(0.4, Math.min(3.0, opts?.speed ?? 1.0));
      const brightness = Math.max(10, Math.min(100, opts?.brightness ?? 75));
      const pulseCount = mode === 'flash3' ? 3 : mode === 'flash2' ? 2 : 1;
      // Base durations scaled inversely by flashSpeed (higher = faster, lower = slower)
      const baseOnMs = isLive
        ? mode === 'flash3'
          ? 560
          : mode === 'flash2'
            ? 900
            : 2000
        : mode === 'flash3'
          ? 52
          : mode === 'flash2'
            ? 58
            : mode === 'flash1'
              ? 64
              : 85;
      const baseGapMs = isLive ? (mode === 'flash3' ? 160 : 200) : mode === 'flash3' ? 65 : 72;
      const onMs = Math.max(isLive ? 140 : 22, Math.round(baseOnMs / speed));
      const gapMs = Math.max(isLive ? 55 : 28, Math.round(baseGapMs / speed));
      const useHardwareTorch = torchSupportedRef.current;

      // Apply real sensor exposureCompensation boost scaled by flashBrightness when supported
      const track = streamRef.current?.getVideoTracks()[0];
      let savedExp: number | null = null;
      let canAdjustExp = false;
      let targetExp = 0;
      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities() as MediaTrackCapabilities & {
            exposureCompensation?: { min: number; max: number; step?: number };
          };
          const settings = track.getSettings() as MediaTrackSettings & {
            exposureCompensation?: number;
          };
          if (
            caps.exposureCompensation &&
            typeof caps.exposureCompensation.min === 'number' &&
            typeof caps.exposureCompensation.max === 'number' &&
            caps.exposureCompensation.max > caps.exposureCompensation.min
          ) {
            canAdjustExp = true;
            savedExp =
              typeof settings.exposureCompensation === 'number'
                ? settings.exposureCompensation
                : 0;
            const norm = (brightness - 50) / 50; // -0.8 (10%) .. 0 (50%) .. +1.0 (100%)
            const maxRange = caps.exposureCompensation.max;
            const minRange = caps.exposureCompensation.min;
            targetExp =
              norm >= 0
                ? savedExp + norm * (maxRange - savedExp) * 0.72
                : savedExp + norm * (savedExp - minRange) * 0.55;
            targetExp = Math.max(minRange, Math.min(maxRange, targetExp));
          }
        } catch {
          canAdjustExp = false;
        }
      }

      const applyExp = async (val: number) => {
        if (!track || !canAdjustExp) return;
        try {
          await track.applyConstraints({
            advanced: [{ exposureCompensation: val } as MediaTrackConstraintSet],
          });
        } catch {
          // ignore unsupported runtime adjustment
        }
      };

      try {
        if (canAdjustExp) {
          await applyExp(targetExp);
        }
        for (let i = 0; i < pulseCount; i++) {
          if (useHardwareTorch) {
            await setTorch(true);
          } else {
            onPulse?.(true);
          }
          await new Promise((r) => setTimeout(r, onMs));
          if (useHardwareTorch) {
            await setTorch(false);
          } else {
            onPulse?.(false);
          }
          if (i < pulseCount - 1) {
            await new Promise((r) => setTimeout(r, gapMs));
          }
        }
      } finally {
        onPulse?.(false);
        if (useHardwareTorch) await setTorch(false);
        if (canAdjustExp && savedExp !== null) {
          await applyExp(savedExp);
        }
      }
    },
    [setTorch]
  );

  return {
    videoRef,
    orientationRef,
    activeHardwareZoomRef,
    stream: streamRef.current,
    facingMode,
    isLiveCamera,
    hasVideoFrame,
    isLoading,
    errorMessage,
    hardwareInfo,
    activeHardwareZoom,
    tiltAngleDeg,
    torchSupported,
    detectedDeviceName,
    startCamera,
    applySensorFormat,
    flipCamera,
    switchPhysicalLensForPreset,
    scheduleHardwareZoom,
    requestGyroPermission,
    runFlashSequence,
    setTorch,
    setAeLock,
    setMotionTrackingMode,
  };
}
