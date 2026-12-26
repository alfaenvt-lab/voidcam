import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Info,
  Play,
  Share2,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
  Film,
  Sparkles,
  Wand2,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
} from 'lucide-react';
import { getModeLabels, getTexts } from '../lib/i18n';
import {
  computeCombinedCssFilter,
  applyCubeLutToImageData,
} from '../lib/lutEngine';
import {
  applyComputationalHdrHd,
  exportLiveFramesToWebM,
  isCanvasNearlyBlack,
  triggerDownload,
} from '../lib/mediaCapture';
import {
  PostStabilizeStrength,
  stabilizeVideoBlob,
} from '../lib/videoStabilizer';
import {
  ACCENT_THEMES,
  AccentThemeId,
  CapturedMedia,
  DEFAULT_TONE,
  Language,
  LutPreset,
} from '../types/camera';

interface GalleryViewerProps {
  open: boolean;
  items: CapturedMedia[];
  initialMediaId: string | null;
  luts: LutPreset[];
  language: Language;
  accentTheme: AccentThemeId;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
  onSaveEditedCopy: (item: CapturedMedia) => void;
  onNotify: (msg: string) => void;
}

type GalleryFilter = 'all' | 'photo' | 'live' | 'video' | 'favorites';

export const GalleryViewer: React.FC<GalleryViewerProps> = ({
  open,
  items,
  initialMediaId,
  luts,
  language,
  accentTheme,
  onClose,
  onToggleFavorite,
  onDelete,
  onSaveEditedCopy,
  onNotify,
}) => {
  const t = getTexts(language);
  const modeLabels = getModeLabels(language);
  const accent = ACCENT_THEMES[accentTheme];

  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialMediaId);
  const [viewMode, setViewMode] = useState<'grid' | 'viewer'>(
    initialMediaId ? 'viewer' : 'grid'
  );
  const [showInfo, setShowInfo] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [imgErrorId, setImgErrorId] = useState<string | null>(null);
  const [viewerZoom, setViewerZoom] = useState(1);

  // Post-editing & HDR HD+ state
  const [isEditing, setIsEditing] = useState(false);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [isEnhancingHdr, setIsEnhancingHdr] = useState(false);
  const [editLutId, setEditLutId] = useState('original');
  const [editContrast, setEditContrast] = useState(0);
  const [editSat, setEditSat] = useState(0);
  const [editWarmth, setEditWarmth] = useState(0);
  const [editExposure, setEditExposure] = useState(0);

  // Live Photo smooth 30fps video & legacy frame playback state
  const [isPlayingLive, setIsPlayingLive] = useState(false);
  const [liveFrameIdx, setLiveFrameIdx] = useState(0);
  const liveTimerRef = useRef<number | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const [liveVideoUrl, setLiveVideoUrl] = useState<string | null>(null);
  const [exportingLive, setExportingLive] = useState(false);

  // Post-capture Video Stabilizer state
  const [showStabPanel, setShowStabPanel] = useState(false);
  const [stabStrength, setStabStrength] = useState<PostStabilizeStrength>('strong');
  const [isStabilizing, setIsStabilizing] = useState(false);
  const [stabProgress, setStabProgress] = useState(0);

  const swipeStartXRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);

  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);

  const stopLivePlayback = useCallback(() => {
    if (liveTimerRef.current) {
      window.clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    if (liveVideoRef.current) {
      try {
        liveVideoRef.current.pause();
        liveVideoRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    setIsPlayingLive(false);
    setLiveFrameIdx(0);
  }, []);

  useEffect(() => {
    if (open) {
      if (initialMediaId) {
        setSelectedId(initialMediaId);
        setViewMode('viewer');
      } else {
        setSelectedId(items[0]?.id || null);
        setViewMode('grid');
      }
      setIsEditing(false);
      setShowStabPanel(false);
      setShowInfo(false);
      setConfirmDeleteId(null);
      setImgErrorId(null);
      setViewerZoom(1);
    } else {
      stopLivePlayback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMediaId]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'photo') return item.type === 'photo';
      if (filter === 'live') return item.type === 'live';
      if (filter === 'video') return item.type === 'video';
      if (filter === 'favorites') return item.favorite;
      return true;
    });
  }, [filter, items]);

  const activeMedia = useMemo(() => {
    return (
      items.find((i) => i.id === selectedId) ||
      filteredItems[0] ||
      items[0] ||
      null
    );
  }, [filteredItems, items, selectedId]);

  const activeIndex = useMemo(() => {
    if (!activeMedia) return -1;
    return items.findIndex((i) => i.id === activeMedia.id);
  }, [activeMedia, items]);

  const goPrev = useCallback(() => {
    if (activeIndex > 0) setSelectedId(items[activeIndex - 1].id);
  }, [activeIndex, items]);

  const goNext = useCallback(() => {
    if (activeIndex >= 0 && activeIndex < items.length - 1) {
      setSelectedId(items[activeIndex + 1].id);
    }
  }, [activeIndex, items]);

  useEffect(() => {
    if (!open || viewMode !== 'viewer') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, onClose, open, viewMode]);

  // Create safe Object URL for regular recorded videos
  useEffect(() => {
    if (activeMedia?.type === 'video' && activeMedia.videoBlob) {
      const url = URL.createObjectURL(activeMedia.videoBlob);
      setVideoObjectUrl(url);
      return () => {
        URL.revokeObjectURL(url);
        setVideoObjectUrl(null);
      };
    }
    setVideoObjectUrl(null);
  }, [activeMedia]);

  // Create safe Object URL for smooth 30fps Live Photo motion clips
  useEffect(() => {
    if (activeMedia?.type === 'live' && activeMedia.liveVideoBlob) {
      const url = URL.createObjectURL(activeMedia.liveVideoBlob);
      setLiveVideoUrl(url);
      return () => {
        URL.revokeObjectURL(url);
        setLiveVideoUrl(null);
      };
    }
    setLiveVideoUrl(null);
  }, [activeMedia]);

  const startLivePlayback = useCallback(
    (once = false) => {
      if (!activeMedia || activeMedia.type !== 'live') return;
      stopLivePlayback();

      // Priority 1: Silky smooth 30fps Live Photo video clip!
      if (liveVideoUrl && liveVideoRef.current) {
        const v = liveVideoRef.current;
        v.loop = !once;
        v.currentTime = 0;
        setIsPlayingLive(true);
        v.play().catch(() => {
          setIsPlayingLive(false);
        });
        return;
      }

      // Priority 2: Legacy burst frame fallback
      if (!activeMedia.liveFrames || activeMedia.liveFrames.length < 2) return;
      setIsPlayingLive(true);
      let idx = 0;
      const total = activeMedia.liveFrames.length;
      const interval = Math.max(
        40,
        Math.round((activeMedia.liveDurationMs || 1500) / total)
      );
      liveTimerRef.current = window.setInterval(() => {
        idx += 1;
        if (idx >= total) {
          if (once) {
            stopLivePlayback();
            return;
          }
          idx = 0;
        }
        setLiveFrameIdx(idx);
      }, interval);
    },
    [activeMedia, liveVideoUrl, stopLivePlayback]
  );

  // Smooth one-shot Live preview when opening a Live Photo
  useEffect(() => {
    stopLivePlayback();
    setIsEditing(false);
    setConfirmDeleteId(null);
    setViewerZoom(1);
    setImgErrorId(null);
    if (
      open &&
      viewMode === 'viewer' &&
      activeMedia?.type === 'live' &&
      (liveVideoUrl || (activeMedia.liveFrames && activeMedia.liveFrames.length > 1))
    ) {
      const delay = window.setTimeout(() => startLivePlayback(true), 160);
      return () => window.clearTimeout(delay);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, open, viewMode, liveVideoUrl]);

  const previewEditFilter = useMemo(() => {
    if (compareOriginal) return 'none';
    const lut = luts.find((l) => l.id === editLutId);
    return computeCombinedCssFilter(
      lut,
      100,
      {
        ...DEFAULT_TONE,
        exposure: editExposure,
        contrast: editContrast,
        saturation: editSat,
        warmth: editWarmth,
      },
      false,
      false
    );
  }, [compareOriginal, editContrast, editExposure, editLutId, editSat, editWarmth, luts]);

  if (!open) return null;

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    try {
      return d.toLocaleTimeString(language || 'id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  };

  const handleDownload = async () => {
    if (!activeMedia) return;
    const stamp = new Date(activeMedia.createdAt)
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, '-');
    if (activeMedia.type === 'video' && videoObjectUrl) {
      triggerDownload(videoObjectUrl, `Voidcam_${stamp}.webm`);
      return;
    }
    triggerDownload(activeMedia.dataUrl, `Voidcam_${stamp}.jpg`);
  };

  const handleDownloadLiveVideo = async () => {
    if (!activeMedia || activeMedia.type !== 'live') return;
    setExportingLive(true);
    try {
      if (liveVideoUrl) {
        triggerDownload(liveVideoUrl, `Voidcam_LIVE_${activeMedia.id}.webm`);
        return;
      }
      if (activeMedia.liveFrames && activeMedia.liveFrames.length > 1) {
        const blob = await exportLiveFramesToWebM(
          activeMedia.liveFrames,
          activeMedia.liveDurationMs || 1600
        );
        if (blob) {
          const url = URL.createObjectURL(blob);
          triggerDownload(url, `Voidcam_LIVE_${activeMedia.id}.webm`);
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          return;
        }
      }
      triggerDownload(activeMedia.dataUrl, `Voidcam_${activeMedia.id}.jpg`);
    } finally {
      setExportingLive(false);
    }
  };

  const handleShare = async () => {
    if (!activeMedia) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Voidcam Media',
          text: `${modeLabels[activeMedia.mode]} · ${activeMedia.zoom.toFixed(1)}× (${activeMedia.focalLengthMm}mm)`,
        });
        return;
      }
    } catch {
      // fallback below
    }
    onNotify(t.gallery.shareCopied);
  };

  // One-tap On-Device Computational HDR HD+ Enhancement
  const handleEnhanceHdrHd = async () => {
    if (!activeMedia || activeMedia.type === 'video' || isEnhancingHdr) return;
    setIsEnhancingHdr(true);
    onNotify(t.quick.processingHdr);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej();
        img.src = activeMedia.dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      applyComputationalHdrHd(canvas, {
        hdrBoost: true,
        highlightDim: 34,
        sharpness: 52,
      });

      const enhancedUrl = canvas.toDataURL('image/jpeg', 0.94);
      const copy: CapturedMedia = {
        ...activeMedia,
        id: `hdr_${Date.now()}`,
        type: 'photo',
        liveVideoBlob: undefined,
        liveFrames: undefined,
        createdAt: Date.now(),
        dataUrl: enhancedUrl,
        lutName: `${activeMedia.lutName} · HDR HD+`,
        hdrEnhanced: true,
        favorite: false,
      };
      onSaveEditedCopy(copy);
      setSelectedId(copy.id);
      onNotify(t.quick.hdrSaved);
    } catch {
      onNotify(language === 'id' ? 'Gagal memproses HDR HD+' : 'Failed HDR HD+');
    } finally {
      setIsEnhancingHdr(false);
    }
  };

  const handleAutoEnhance = () => {
    setEditExposure(0.12);
    setEditContrast(14);
    setEditSat(12);
    setEditWarmth(4);
    onNotify(language === 'id' ? 'Auto Enhance diterapkan' : 'Auto Enhance applied');
  };

  // Real client-side post-capture video stabilization (block matching + smooth trajectory + overscan crop)
  const handleStabilizeVideo = async () => {
    if (!activeMedia || activeMedia.type !== 'video' || !activeMedia.videoBlob || isStabilizing) {
      return;
    }
    setIsStabilizing(true);
    setStabProgress(2);
    onNotify(language === 'id' ? 'Menstabilkan video...' : 'Stabilizing video...');
    try {
      const res = await stabilizeVideoBlob(
        activeMedia.videoBlob,
        stabStrength,
        (pct) => setStabProgress(pct)
      );
      const copy: CapturedMedia = {
        ...activeMedia,
        id: `vid_stab_${Date.now()}`,
        createdAt: Date.now(),
        videoBlob: res.blob,
        videoMimeType: res.mimeType,
        videoDurationSec: res.durationSec,
        width: res.width,
        height: res.height,
        stabilizerMode:
          stabStrength === 'extra' ? 'super' : stabStrength === 'strong' ? 'gyro' : 'eis',
        stabilized: true,
        favorite: false,
      };
      onSaveEditedCopy(copy);
      setSelectedId(copy.id);
      setShowStabPanel(false);
      onNotify(
        language === 'id'
          ? 'Video stabil tersimpan di galeri!'
          : 'Stabilized video saved to gallery!'
      );
    } catch {
      onNotify(
        language === 'id'
          ? 'Gagal menstabilkan video di perangkat ini'
          : 'Failed to stabilize video on this device'
      );
    } finally {
      setIsStabilizing(false);
      setStabProgress(0);
    }
  };

  const handleSaveEdit = async () => {
    if (!activeMedia || activeMedia.type === 'video') return;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej();
        img.src = activeMedia.dataUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const lut = luts.find((l) => l.id === editLutId);
      const tone = {
        ...DEFAULT_TONE,
        exposure: editExposure,
        contrast: editContrast,
        saturation: editSat,
        warmth: editWarmth,
      };
      try {
        ctx.filter = computeCombinedCssFilter(lut, 100, tone, false, false);
      } catch {
        ctx.filter = 'none';
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      if (isCanvasNearlyBlack(canvas)) {
        ctx.filter = 'none';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }

      if (lut?.cubeData) {
        try {
          const idata = ctx.getImageData(0, 0, canvas.width, canvas.height);
          applyCubeLutToImageData(idata, lut.cubeData, 100);
          ctx.putImageData(idata, 0, 0);
        } catch {
          // ignore
        }
      }

      const editedDataUrl = canvas.toDataURL('image/jpeg', 0.93);
      const copy: CapturedMedia = {
        ...activeMedia,
        id: `media_${Date.now()}`,
        type: 'photo',
        liveVideoBlob: undefined,
        liveFrames: undefined,
        createdAt: Date.now(),
        dataUrl: editedDataUrl,
        lutName: lut?.name || 'Original',
        favorite: false,
      };
      onSaveEditedCopy(copy);
      setSelectedId(copy.id);
      setIsEditing(false);
      onNotify(t.gallery.savedCopyToast);
    } catch {
      onNotify(language === 'id' ? 'Gagal menyimpan editan' : 'Failed to save edit');
    }
  };

  const currentDisplaySrc =
    isPlayingLive && !liveVideoUrl && activeMedia?.liveFrames?.[liveFrameIdx]
      ? activeMedia.liveFrames[liveFrameIdx]
      : activeMedia?.dataUrl || '';

  const isInvalidSrc =
    !currentDisplaySrc ||
    currentDisplaySrc === 'data:,' ||
    currentDisplaySrc.length < 40 ||
    (activeMedia && imgErrorId === activeMedia.id);

  const handleStageDoubleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      setViewerZoom((z) => (z > 1.2 ? 1 : 2.4));
    }
    lastTapRef.current = now;
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    swipeStartXRef.current = e.clientX;
    if (isEditing) {
      setCompareOriginal(true);
    } else if (activeMedia?.type === 'live' && viewerZoom === 1) {
      startLivePlayback(false);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isEditing) setCompareOriginal(false);
    if (activeMedia?.type === 'live') stopLivePlayback();

    if (swipeStartXRef.current !== null && viewerZoom === 1 && !isEditing) {
      const dx = e.clientX - swipeStartXRef.current;
      if (dx > 65) goPrev();
      else if (dx < -65) goNext();
    }
    swipeStartXRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0c0d12] text-zinc-100">
      {/* Ambient blurred active photo backdrop */}
      {activeMedia?.dataUrl && !isInvalidSrc && (
        <div
          className="pointer-events-none absolute inset-0 z-0 scale-125 opacity-60 blur-[52px] saturate-150 transition-all duration-500"
          style={{
            backgroundImage: `url(${activeMedia.dataUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      <div className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-b from-black/35 via-black/22 to-black/52" />

      {/* Top Bar */}
      <div className="pt-safe relative z-20 flex items-center justify-between gap-2 px-3.5 pb-2.5">
        <button
          type="button"
          onClick={() => {
            if (viewMode === 'viewer' && items.length > 1) {
              setViewMode('grid');
            } else {
              onClose();
            }
          }}
          className="liquid-glass flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>
            {viewMode === 'viewer' && items.length > 1
              ? t.gallery.title
              : t.gallery.backToCam}
          </span>
        </button>

        <div className="liquid-glass-subtle rounded-full px-4 py-1.5 text-center">
          <div className="text-xs font-semibold text-white">
            {viewMode === 'viewer' && activeMedia
              ? `${t.gallery.today} · ${formatTime(activeMedia.createdAt)}`
              : t.gallery.title}
          </div>
          {viewMode === 'grid' && (
            <div className="font-mono-num text-[10px] text-zinc-200/80">
              {filteredItems.length} item
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="liquid-glass flex h-10 w-10 items-center justify-center rounded-full text-white"
          aria-label="Close gallery"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Empty State */}
      {items.length === 0 ? (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="liquid-glass mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-zinc-200">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold text-white">
            {t.gallery.emptyTitle}
          </h2>
          <p className="mt-1.5 max-w-xs text-sm text-zinc-300">
            {t.gallery.emptyDesc}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="liquid-pill-btn mt-6 min-h-[46px] rounded-full px-6 text-sm font-semibold shadow-lg"
            style={{ backgroundColor: accent.hex, color: accent.onAccent }}
          >
            {t.gallery.backToCam}
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-1.5 overflow-x-auto px-3.5 py-2.5 no-scrollbar">
            {([
              ['all', t.gallery.all],
              ['photo', t.gallery.photos],
              ['live', t.gallery.live],
              ['video', t.gallery.videos],
              ['favorites', t.gallery.favorites],
            ] as [GalleryFilter, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`${
                  filter === key ? 'liquid-pill-btn' : 'liquid-glass-subtle text-white'
                } whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold`}
                style={
                  filter === key
                    ? { backgroundColor: accent.hex, color: accent.onAccent }
                    : undefined
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-3 gap-1.5 overflow-y-auto px-2 pb-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 content-start">
            {filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setViewMode('viewer');
                }}
                className="group relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/15 bg-zinc-900/60 shadow-lg"
              >
                <img
                  src={item.dataUrl}
                  alt={modeLabels[item.mode]}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
                {item.type === 'live' && (
                  <span className="liquid-glass-subtle absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[9px] font-bold tracking-wide text-white">
                    LIVE
                  </span>
                )}
                {item.hdrEnhanced && (
                  <span className="absolute top-1.5 right-1.5 rounded-full bg-amber-400/90 px-1.5 py-0.5 text-[8px] font-bold text-zinc-950">
                    HDR
                  </span>
                )}
                {item.type === 'video' && (
                  <span className="liquid-glass-subtle absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-num text-[9px] font-semibold text-white">
                    <Film className="h-2.5 w-2.5" />
                    {item.videoDurationSec
                      ? `${item.videoDurationSec.toFixed(0)}s`
                      : 'VID'}
                  </span>
                )}
                {item.favorite && (
                  <Heart className="absolute right-1.5 bottom-1.5 h-3.5 w-3.5 fill-rose-500 text-rose-500 drop-shadow" />
                )}
              </button>
            ))}
          </div>
        </div>
      ) : (
        activeMedia && (
          <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Stage */}
            <div
              className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3"
              onClick={handleStageDoubleTap}
              onPointerDown={handleStagePointerDown}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={() => {
                setCompareOriginal(false);
                stopLivePlayback();
                swipeStartXRef.current = null;
              }}
            >
              {isInvalidSrc ? (
                <div className="liquid-glass flex max-w-xs flex-col items-center gap-3 rounded-3xl p-6 text-center">
                  <AlertTriangle className="h-8 w-8 text-amber-400" />
                  <p className="text-sm font-medium text-white">
                    {language === 'id'
                      ? 'Foto ini gagal dimuat atau kosong.'
                      : 'This photo failed to load or is empty.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeMedia.id)}
                    className="rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    {t.gallery.delete}
                  </button>
                </div>
              ) : activeMedia.type === 'video' && videoObjectUrl ? (
                <video
                  src={videoObjectUrl}
                  controls
                  playsInline
                  poster={activeMedia.dataUrl}
                  className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl ring-1 ring-white/15"
                />
              ) : (
                <div className="relative flex max-h-full max-w-full items-center justify-center">
                  <img
                    key={activeMedia.id}
                    src={currentDisplaySrc}
                    alt={modeLabels[activeMedia.mode]}
                    onError={() => setImgErrorId(activeMedia.id)}
                    style={{
                      filter: isEditing ? previewEditFilter : 'none',
                      transform: `scale(${viewerZoom})`,
                    }}
                    className={`max-h-[calc(100dvh-215px)] max-w-full rounded-2xl object-contain shadow-2xl ring-1 ring-white/20 transition-all duration-[420ms] ease-out select-none ${
                      isPlayingLive && liveVideoUrl ? 'opacity-0' : 'opacity-100'
                    }`}
                    draggable={false}
                    referrerPolicy="no-referrer"
                  />

                  {/* Smooth 30fps Live Photo video overlay that settles smoothly into crisp HDR finale */}
                  {activeMedia.type === 'live' && liveVideoUrl && (
                    <video
                      ref={liveVideoRef}
                      src={liveVideoUrl}
                      muted
                      playsInline
                      preload="auto"
                      onEnded={() => setIsPlayingLive(false)}
                      style={{
                        transform: `scale(${
                          isPlayingLive ? viewerZoom * 1.024 : viewerZoom
                        })`,
                      }}
                      className={`pointer-events-none absolute inset-0 h-full w-full rounded-2xl object-contain shadow-2xl transition-all duration-[420ms] ease-out ${
                        isPlayingLive ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  )}

                  {/* Subtle crisp HDR finale indicator when a Live Photo ends on its enhanced HDR still */}
                  {activeMedia.type === 'live' && activeMedia.hdrEnhanced && !isPlayingLive && !isEditing && (
                    <span
                      className="liquid-glass-subtle pointer-events-none absolute bottom-3 left-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide"
                      style={{ color: accent.hex }}
                    >
                      HDR HD+
                    </span>
                  )}
                </div>
              )}

              {/* Desktop prev/next */}
              {items.length > 1 && !isEditing && (
                <>
                  {activeIndex > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        goPrev();
                      }}
                      className="liquid-glass absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-white md:flex"
                      aria-label="Previous"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                  )}
                  {activeIndex < items.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        goNext();
                      }}
                      className="liquid-glass absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-white md:flex"
                      aria-label="Next"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  )}
                </>
              )}

              {/* Live Photo controls */}
              {activeMedia.type === 'live' && !isEditing && !isInvalidSrc && (
                <div
                  className="absolute top-3 left-3 flex items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() =>
                      isPlayingLive ? stopLivePlayback() : startLivePlayback(false)
                    }
                    className="liquid-glass flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    {isPlayingLive ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        <span>{t.gallery.stopLive}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-current" />
                        <span>LIVE · 30fps</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLiveVideo}
                    disabled={exportingLive}
                    className="liquid-glass rounded-full px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                  >
                    {exportingLive ? '...' : 'WebM'}
                  </button>
                </div>
              )}

              {/* Zoom toggle + Metadata */}
              {!isInvalidSrc && activeMedia.type !== 'video' && (
                <div
                  className="absolute top-3 right-3 flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {isEditing && compareOriginal && (
                    <span className="liquid-glass rounded-full px-2.5 py-1 text-[10px] font-bold text-amber-300">
                      Original
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewerZoom((z) => (z > 1.2 ? 1 : 2.2))}
                    className="liquid-glass flex h-8 w-8 items-center justify-center rounded-full text-white"
                    aria-label="Toggle zoom"
                  >
                    {viewerZoom > 1.2 ? (
                      <ZoomOut className="h-3.5 w-3.5" />
                    ) : (
                      <ZoomIn className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <div className="liquid-glass-subtle pointer-events-none rounded-full px-2.5 py-1 font-mono-num text-[10px] font-medium text-white">
                    {modeLabels[activeMedia.mode]} · {activeMedia.zoom.toFixed(1)}× · {activeMedia.focalLengthMm}mm
                  </div>
                </div>
              )}

              {/* Info Drawer */}
              {showInfo && (
                <div
                  className="liquid-glass-sheet absolute right-3 bottom-3 left-3 mx-auto max-w-md rounded-2xl p-4 text-xs"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="mb-2 flex items-center justify-between font-semibold text-white">
                    <span>{t.gallery.info}</span>
                    <button type="button" onClick={() => setShowInfo(false)}>
                      <X className="h-4 w-4 text-zinc-300" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 text-zinc-300">
                    <span>Dimensi</span>
                    <span className="font-mono-num text-right text-white">
                      {activeMedia.width} × {activeMedia.height}
                    </span>
                    <span>LUT</span>
                    <span className="text-right text-white">{activeMedia.lutName}</span>
                    <span>Zoom / Focal</span>
                    <span className="font-mono-num text-right text-white">
                      {activeMedia.zoom.toFixed(1)}× · {activeMedia.focalLengthMm}mm
                    </span>
                    <span>Resolusi</span>
                    <span className="font-mono-num text-right text-white">
                      {activeMedia.resolutionLabel}
                    </span>
                    <span>Rasio</span>
                    <span className="font-mono-num text-right text-white">
                      {activeMedia.aspectRatio}
                    </span>
                    <span>EV</span>
                    <span className="font-mono-num text-right text-white">
                      {activeMedia.ev > 0
                        ? `+${activeMedia.ev.toFixed(1)}`
                        : activeMedia.ev.toFixed(1)}
                    </span>
                    {activeMedia.deviceName && (
                      <>
                        <span>Device</span>
                        <span className="text-right text-white">
                          {activeMedia.deviceName}
                        </span>
                      </>
                    )}
                    {activeMedia.logProfile && (
                      <>
                        <span>Profil</span>
                        <span className="text-right font-mono-num text-amber-300">
                          LOG
                        </span>
                      </>
                    )}
                    {activeMedia.stabilizerMode && (
                      <>
                        <span>Stabilizer</span>
                        <span className="text-right text-white">
                          {activeMedia.stabilizerMode.toUpperCase()}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Delete confirmation */}
              {confirmDeleteId === activeMedia.id && (
                <div
                  className="liquid-glass-sheet absolute inset-x-4 bottom-4 mx-auto flex max-w-xs flex-col gap-3 rounded-2xl p-4 text-center"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="text-sm font-medium text-white">
                    {t.gallery.confirmDelete}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="liquid-glass-subtle min-h-[40px] rounded-xl text-xs font-semibold text-white"
                    >
                      {t.gallery.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const deletingId = activeMedia.id;
                        setConfirmDeleteId(null);
                        onDelete(deletingId);
                        const remaining = items.filter((i) => i.id !== deletingId);
                        if (remaining.length > 0) setSelectedId(remaining[0].id);
                        else setViewMode('grid');
                      }}
                      className="min-h-[40px] rounded-xl bg-red-600 text-xs font-semibold text-white"
                    >
                      {t.gallery.delete}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Editor panel */}
            {isEditing && activeMedia.type !== 'video' ? (
              <div className="liquid-glass-sheet mx-2 mb-2 space-y-3 rounded-3xl px-4 py-3 pb-safe">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    {t.gallery.edit}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-zinc-300">
                      {language === 'id' ? 'Tahan foto = Asli' : 'Hold photo = Original'}
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoEnhance}
                      className="liquid-glass-subtle flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <Wand2 className="h-3 w-3" style={{ color: accent.hex }} />
                      Auto
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {luts.map((lut) => (
                    <button
                      key={lut.id}
                      type="button"
                      onClick={() => setEditLutId(lut.id)}
                      className="liquid-pill-btn shrink-0 overflow-hidden rounded-xl border text-center"
                      style={{
                        borderColor:
                          editLutId === lut.id ? accent.hex : 'rgba(255,255,255,0.2)',
                      }}
                    >
                      <div
                        className="h-9 w-16"
                        style={{ background: lut.swatchGradient }}
                      />
                      <div className="bg-black/45 px-1.5 py-1 text-[10px] font-medium text-white max-w-[64px] truncate">
                        {lut.name}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                  <div>
                    <div className="flex justify-between text-zinc-200">
                      <span>EV</span>
                      <span className="font-mono-num">{editExposure.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={-1.5}
                      max={1.5}
                      step={0.1}
                      value={editExposure}
                      onChange={(e) => setEditExposure(parseFloat(e.target.value))}
                      className="void-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-200">
                      <span>{t.lut.contrast}</span>
                      <span className="font-mono-num">{editContrast}</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={editContrast}
                      onChange={(e) => setEditContrast(parseInt(e.target.value, 10))}
                      className="void-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-200">
                      <span>{t.lut.saturation}</span>
                      <span className="font-mono-num">{editSat}</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={60}
                      value={editSat}
                      onChange={(e) => setEditSat(parseInt(e.target.value, 10))}
                      className="void-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-200">
                      <span>{t.lut.warmth}</span>
                      <span className="font-mono-num">{editWarmth}</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={editWarmth}
                      onChange={(e) => setEditWarmth(parseInt(e.target.value, 10))}
                      className="void-slider w-full"
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="liquid-glass-subtle min-h-[42px] flex-1 rounded-full text-xs font-semibold text-white"
                  >
                    {t.gallery.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="liquid-pill-btn min-h-[42px] flex-1 rounded-full text-xs font-semibold shadow-lg"
                    style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                  >
                    {t.gallery.saveCopy}
                  </button>
                </div>
              </div>
            ) : (
              <div className="pb-safe px-3 pt-1">
                {/* Filmstrip */}
                <div className="mb-2.5 flex items-center justify-center gap-1.5 overflow-x-auto px-2 no-scrollbar">
                  {items.slice(0, 24).map((thumb) => {
                    const isCurrent = thumb.id === activeMedia.id;
                    return (
                      <button
                        key={thumb.id}
                        type="button"
                        onClick={() => setSelectedId(thumb.id)}
                        className={`liquid-pill-btn relative h-12 w-10 shrink-0 overflow-hidden rounded-lg ${
                          isCurrent ? 'scale-105' : 'opacity-65 hover:opacity-95'
                        }`}
                        style={
                          isCurrent
                            ? { boxShadow: `0 0 0 2px ${accent.hex}` }
                            : { boxShadow: '0 0 0 1px rgba(255,255,255,0.22)' }
                        }
                      >
                        <img
                          src={thumb.dataUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Action Capsule */}
                <div className="liquid-glass mx-auto flex max-w-md items-center justify-around rounded-full px-2 py-1.5">
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="liquid-pill-btn flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-white hover:bg-white/15"
                    title={
                      activeMedia.type === 'video'
                        ? t.gallery.downloadVideo
                        : t.gallery.downloadPhoto
                    }
                  >
                    <Download className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="liquid-pill-btn flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-white hover:bg-white/15"
                    title={t.gallery.share}
                  >
                    <Share2 className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(activeMedia.id)}
                    className="liquid-pill-btn flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-white hover:bg-white/15"
                    title={t.gallery.favorite}
                  >
                    <Heart
                      className={`h-5 w-5 ${
                        activeMedia.favorite ? 'fill-rose-500 text-rose-500' : ''
                      }`}
                    />
                  </button>
                  {activeMedia.type !== 'video' && !isInvalidSrc && (
                    <>
                      <button
                        type="button"
                        onClick={handleEnhanceHdrHd}
                        disabled={isEnhancingHdr}
                        className="liquid-pill-btn flex min-h-[44px] items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-bold disabled:opacity-50 hover:bg-white/15"
                        style={{ color: accent.hex }}
                        title={t.gallery.enhanceHdr}
                      >
                        <Sparkles className="h-4 w-4" />
                        <span className="hidden sm:inline">HDR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditLutId('original');
                          setEditExposure(0);
                          setEditContrast(0);
                          setEditSat(0);
                          setEditWarmth(0);
                          setIsEditing(true);
                        }}
                        className="liquid-pill-btn flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-white hover:bg-white/15"
                        title={t.gallery.edit}
                      >
                        <SlidersHorizontal className="h-5 w-5" />
                      </button>
                    </>
                  )}
                  {activeMedia.type === 'video' && activeMedia.videoBlob && !isInvalidSrc && (
                    <button
                      type="button"
                      onClick={() => setShowStabPanel((v) => !v)}
                      disabled={isStabilizing}
                      className="liquid-pill-btn flex min-h-[44px] items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-bold hover:bg-white/15 disabled:opacity-50"
                      style={{ color: showStabPanel || activeMedia.stabilized ? accent.hex : '#ffffff' }}
                      title={language === 'id' ? 'Stabilkan Video' : 'Stabilize Video'}
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span className="hidden sm:inline">
                        {language === 'id' ? 'Stabil' : 'Stab'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowInfo((s) => !s)}
                    className="liquid-pill-btn flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-white hover:bg-white/15"
                    title={t.gallery.info}
                  >
                    <Info className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeMedia.id)}
                    className="liquid-pill-btn flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-rose-300 hover:bg-rose-500/25"
                    title={t.gallery.delete}
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>

                {/* Post-Capture Video Stabilizer Panel */}
                {activeMedia.type === 'video' && showStabPanel && (
                  <div className="liquid-glass-sheet mx-auto mt-2 max-w-md space-y-2.5 rounded-2xl p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-white">
                        <ShieldCheck className="h-4 w-4" style={{ color: accent.hex }} />
                        {language === 'id' ? 'Stabilkan Video' : 'Stabilize Video'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowStabPanel(false)}
                        disabled={isStabilizing}
                        className="text-zinc-300 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        ['soft', language === 'id' ? 'Halus' : 'Soft'],
                        ['strong', language === 'id' ? 'Kuat' : 'Strong'],
                        ['extra', language === 'id' ? 'Ekstra' : 'Extra'],
                      ] as const).map(([stKey, stLabel]) => (
                        <button
                          key={stKey}
                          type="button"
                          disabled={isStabilizing}
                          onClick={() => setStabStrength(stKey)}
                          className="liquid-pill-btn min-h-[36px] rounded-xl text-xs font-semibold"
                          style={
                            stabStrength === stKey
                              ? { backgroundColor: accent.hex, color: accent.onAccent }
                              : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#f4f4f5' }
                          }
                        >
                          {stLabel}
                        </button>
                      ))}
                    </div>

                    {isStabilizing ? (
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-[11px] text-zinc-200">
                          <span>
                            {language === 'id'
                              ? 'Memproses stabilisasi...'
                              : 'Stabilizing frames...'}
                          </span>
                          <span className="font-mono-num font-bold">{stabProgress}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{
                              width: `${stabProgress}%`,
                              backgroundColor: accent.hex,
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStabilizeVideo}
                        className="liquid-pill-btn min-h-[40px] w-full rounded-xl text-xs font-semibold shadow-lg"
                        style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                      >
                        {language === 'id'
                          ? 'Terapkan & Simpan Salinan Stabil'
                          : 'Apply & Save Stabilized Copy'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
};
