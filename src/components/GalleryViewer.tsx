import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  ImagePlus,
  Info,
  Play,
  Plus,
  Share2,
  SlidersHorizontal,
  SmilePlus,
  Square,
  Trash2,
  Volume2,
  VolumeX,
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
  buildMotionPhotoBlob,
  dataUrlToBlob,
  getMediaExtension,
} from '../lib/deviceGallery';
import {
  applyComputationalHdrHd,
  exportLiveFramesToWebM,
  isCanvasNearlyBlack,
  triggerDownload,
} from '../lib/mediaCapture';
import {
  CustomStickerShape,
  EMOJI_STICKER_PACKS,
  PlacedSticker,
  SavedCustomSticker,
  createStickerFromImageFile,
  drawPlacedStickersOnCanvas,
  loadCustomStickers,
  saveCustomStickers,
} from '../lib/customStickers';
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
  onDeleteMany?: (ids: string[]) => void;
  onSaveEditedCopy: (item: CapturedMedia) => void;
  onNotify: (msg: string) => void;
  autoSaveToGallery?: boolean;
  onToggleAutoSaveToGallery?: () => void;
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
  onDeleteMany,
  onSaveEditedCopy,
  onNotify,
  autoSaveToGallery = true,
  onToggleAutoSaveToGallery,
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

  // Multi-select batch delete state (grid view)
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

  // Horizontal touch swipe state (viewer)
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  // Emoji & custom photo sticker editor state
  const [isStickerMode, setIsStickerMode] = useState(false);
  const [placedStickers, setPlacedStickers] = useState<PlacedSticker[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [stickerTab, setStickerTab] = useState<string>('seru');
  const [customStickers, setCustomStickers] = useState<SavedCustomSticker[]>(() =>
    loadCustomStickers()
  );
  const [newStickerShape, setNewStickerShape] = useState<CustomStickerShape>('circle');
  const [isSavingStickers, setIsSavingStickers] = useState(false);
  const [isCreatingSticker, setIsCreatingSticker] = useState(false);
  const [stickerStageSize, setStickerStageSize] = useState({ width: 320, height: 320 });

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
  const liveHoldTimerRef = useRef<number | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const [liveVideoUrl, setLiveVideoUrl] = useState<string | null>(null);
  const [liveFrameVisible, setLiveFrameVisible] = useState(false);
  const [liveMuted, setLiveMuted] = useState(false);
  const [exportingLive, setExportingLive] = useState(false);

  // Post-capture Video Stabilizer state
  const [showStabPanel, setShowStabPanel] = useState(false);
  const [stabStrength, setStabStrength] = useState<PostStabilizeStrength>('strong');
  const [isStabilizing, setIsStabilizing] = useState(false);
  const [stabProgress, setStabProgress] = useState(0);

  const lastTapRef = useRef<number>(0);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const gridPointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchSwipeRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lockedAxis: 'x' | 'y' | null;
  } | null>(null);
  const stickerInputRef = useRef<HTMLInputElement | null>(null);
  const stickerStageRef = useRef<HTMLDivElement | null>(null);
  const stickerDragRef = useRef<{
    id: string;
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const clearLiveHoldTimer = useCallback(() => {
    if (liveHoldTimerRef.current) {
      window.clearTimeout(liveHoldTimerRef.current);
      liveHoldTimerRef.current = null;
    }
  }, []);

  const stopLivePlayback = useCallback(() => {
    clearLiveHoldTimer();
    if (liveTimerRef.current) {
      window.clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    const v = liveVideoRef.current;
    if (v) {
      try {
        if (!v.paused) {
          v.pause();
        }
        if (v.currentTime > 0.05) {
          v.currentTime = 0;
        }
      } catch {
        // ignore
      }
    }
    setIsPlayingLive(false);
    setLiveFrameVisible(false);
    setLiveFrameIdx(0);
  }, [clearLiveHoldTimer]);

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
      setIsStickerMode(false);
      setPlacedStickers([]);
      setSelectedStickerId(null);
      setSelectMode(false);
      setSelectedIds([]);
      setConfirmBatchDelete(false);
      setSwipeOffsetX(0);
      setIsSwiping(false);
      setShowStabPanel(false);
      setShowInfo(false);
      setConfirmDeleteId(null);
      setImgErrorId(null);
      setViewerZoom(1);
    } else {
      clearLongPressTimer();
      stopLivePlayback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMediaId]);

  useEffect(() => {
    if (!isStickerMode) return;
    const el = stickerStageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        setStickerStageSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isStickerMode, selectedId]);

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
      clearLiveHoldTimer();
      if (liveTimerRef.current) {
        window.clearInterval(liveTimerRef.current);
        liveTimerRef.current = null;
      }

      // Priority 1: Instant 30fps Live Photo video clip (skip slow seek if already parked at 0)
      if (liveVideoUrl && liveVideoRef.current) {
        const v = liveVideoRef.current;
        v.loop = !once;
        v.muted = liveMuted;
        if (v.ended || v.currentTime > 0.06) {
          try {
            v.currentTime = 0;
          } catch {
            // ignore
          }
        }
        setIsPlayingLive(true);
        if (v.readyState >= 2) {
          setLiveFrameVisible(true);
        }
        v.play().catch(() => {
          // If mobile browser blocks unmuted autoplay, gracefully fall back to muted playback
          if (!v.muted) {
            v.muted = true;
            setLiveMuted(true);
            v.play().catch(() => {
              setIsPlayingLive(false);
              setLiveFrameVisible(false);
            });
          } else {
            setIsPlayingLive(false);
            setLiveFrameVisible(false);
          }
        });
        return;
      }

      // Priority 2: Legacy burst frame fallback
      if (!activeMedia.liveFrames || activeMedia.liveFrames.length < 2) return;
      setIsPlayingLive(true);
      setLiveFrameIdx(0);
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
    [activeMedia, clearLiveHoldTimer, liveMuted, liveVideoUrl, stopLivePlayback]
  );

  // Smooth one-shot Live preview when opening a Live Photo
  useEffect(() => {
    stopLivePlayback();
    setIsEditing(false);
    setIsStickerMode(false);
    setPlacedStickers([]);
    setSelectedStickerId(null);
    setSwipeOffsetX(0);
    setIsSwiping(false);
    setConfirmDeleteId(null);
    setViewerZoom(1);
    setImgErrorId(null);
    if (
      open &&
      viewMode === 'viewer' &&
      activeMedia?.type === 'live' &&
      (liveVideoUrl || (activeMedia.liveFrames && activeMedia.liveFrames.length > 1))
    ) {
      const delay = window.setTimeout(() => startLivePlayback(true), 60);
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
      const ext = getMediaExtension(activeMedia.videoMimeType || activeMedia.videoBlob?.type);
      triggerDownload(videoObjectUrl, `Voidcam_${stamp}.${ext}`);
      return;
    }
    if (activeMedia.type === 'live' && activeMedia.liveVideoBlob) {
      const liveMime = activeMedia.liveVideoMimeType || activeMedia.liveVideoBlob.type || '';
      const coverBlob = dataUrlToBlob(activeMedia.dataUrl);
      if (coverBlob && liveMime.toLowerCase().includes('mp4')) {
        const mvimg = await buildMotionPhotoBlob(
          coverBlob,
          activeMedia.liveVideoBlob,
          Math.round((activeMedia.liveDurationMs || 1500) * 500)
        );
        const url = URL.createObjectURL(mvimg);
        triggerDownload(url, `MVIMG_${stamp}.jpg`);
        window.setTimeout(() => URL.revokeObjectURL(url), 3000);
        onNotify(
          language === 'id'
            ? 'Foto Live disimpan sebagai Motion Photo (MVIMG)!'
            : 'Saved as Motion Photo (MVIMG)!'
        );
        return;
      }
      // Fallback: save moving clip so it still moves in Gallery & WhatsApp
      const ext = getMediaExtension(liveMime);
      const url = URL.createObjectURL(activeMedia.liveVideoBlob);
      triggerDownload(url, `Voidcam_LIVE_${stamp}.${ext}`);
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      return;
    }
    triggerDownload(activeMedia.dataUrl, `Voidcam_${stamp}.jpg`);
  };

  const handleDownloadLiveVideo = async () => {
    if (!activeMedia || activeMedia.type !== 'live') return;
    setExportingLive(true);
    try {
      if (liveVideoUrl) {
        const ext = getMediaExtension(
          activeMedia.liveVideoMimeType || activeMedia.liveVideoBlob?.type
        );
        triggerDownload(liveVideoUrl, `Voidcam_LIVE_${activeMedia.id}.${ext}`);
        onNotify(
          language === 'id'
            ? `Video Foto Live (.${ext}) siap dikirim ke WA!`
            : `Live Photo video (.${ext}) downloaded!`
        );
        return;
      }
      if (activeMedia.liveFrames && activeMedia.liveFrames.length > 1) {
        const blob = await exportLiveFramesToWebM(
          activeMedia.liveFrames,
          activeMedia.liveDurationMs || 1600
        );
        if (blob) {
          const ext = getMediaExtension(blob.type);
          const url = URL.createObjectURL(blob);
          triggerDownload(url, `Voidcam_LIVE_${activeMedia.id}.${ext}`);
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
    const stamp = new Date(activeMedia.createdAt)
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, '-');
    try {
      let fileToShare: File | null = null;
      if (activeMedia.type === 'live' && activeMedia.liveVideoBlob) {
        const mime =
          activeMedia.liveVideoMimeType || activeMedia.liveVideoBlob.type || 'video/mp4';
        const ext = getMediaExtension(mime);
        fileToShare = new File(
          [activeMedia.liveVideoBlob],
          `Voidcam_LIVE_${stamp}.${ext}`,
          { type: mime.split(';')[0] }
        );
      } else if (activeMedia.type === 'video' && activeMedia.videoBlob) {
        const mime =
          activeMedia.videoMimeType || activeMedia.videoBlob.type || 'video/mp4';
        const ext = getMediaExtension(mime);
        fileToShare = new File(
          [activeMedia.videoBlob],
          `Voidcam_${stamp}.${ext}`,
          { type: mime.split(';')[0] }
        );
      } else {
        const blob = dataUrlToBlob(activeMedia.dataUrl);
        if (blob) {
          fileToShare = new File([blob], `Voidcam_${stamp}.jpg`, { type: 'image/jpeg' });
        }
      }

      if (fileToShare && navigator.share) {
        const canShareFiles =
          typeof navigator.canShare === 'function'
            ? navigator.canShare({ files: [fileToShare] })
            : true;
        if (canShareFiles) {
          await navigator.share({
            files: [fileToShare],
            title: activeMedia.type === 'live' ? 'Voidcam Live Photo' : 'Voidcam Media',
          });
          return;
        }
      }
      if (navigator.share) {
        await navigator.share({
          title: 'Voidcam Media',
          text: `${modeLabels[activeMedia.mode]} · ${activeMedia.zoom.toFixed(1)}× (${activeMedia.focalLengthMm}mm)`,
        });
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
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

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
    setConfirmBatchDelete(false);
  };

  const handleToggleSelectAll = () => {
    const visibleIds = filteredItems.map((i) => i.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const handleBatchDeleteConfirm = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const idsToDelete = [...selectedIds];
    if (onDeleteMany) {
      onDeleteMany(idsToDelete);
    } else {
      idsToDelete.forEach((id) => onDelete(id));
    }
    setSelectedIds([]);
    setSelectMode(false);
    setConfirmBatchDelete(false);
    const remaining = items.filter((i) => !idsToDelete.includes(i.id));
    setSelectedId(remaining[0]?.id || null);
    onNotify(
      language === 'id'
        ? `${count} item berhasil dihapus`
        : `${count} item${count > 1 ? 's' : ''} deleted`
    );
  };

  // Sticker & Emoji editor helpers
  const addEmojiSticker = (emoji: string) => {
    const jitterX = (Math.random() - 0.5) * 0.1;
    const jitterY = (Math.random() - 0.5) * 0.1;
    const sticker: PlacedSticker = {
      id: `p_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      kind: 'emoji',
      content: emoji,
      x: Math.min(0.85, Math.max(0.15, 0.5 + jitterX)),
      y: Math.min(0.85, Math.max(0.15, 0.45 + jitterY)),
      scale: 1,
      rotation: 0,
    };
    setPlacedStickers((prev) => [...prev, sticker]);
    setSelectedStickerId(sticker.id);
  };

  const addImageSticker = (custom: SavedCustomSticker) => {
    const jitterX = (Math.random() - 0.5) * 0.08;
    const jitterY = (Math.random() - 0.5) * 0.08;
    const sticker: PlacedSticker = {
      id: `p_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      kind: 'image',
      content: custom.dataUrl,
      shape: custom.shape,
      x: Math.min(0.85, Math.max(0.15, 0.5 + jitterX)),
      y: Math.min(0.85, Math.max(0.15, 0.45 + jitterY)),
      scale: 1.05,
      rotation: 0,
    };
    setPlacedStickers((prev) => [...prev, sticker]);
    setSelectedStickerId(sticker.id);
  };

  const handleCreateCustomSticker = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsCreatingSticker(true);
    try {
      const created = await createStickerFromImageFile(file, newStickerShape);
      const next = [created, ...customStickers].slice(0, 24);
      setCustomStickers(next);
      saveCustomStickers(next);
      addImageSticker(created);
      setStickerTab('custom');
      onNotify(
        language === 'id' ? 'Stiker kustom dibuat!' : 'Custom sticker created!'
      );
    } catch {
      onNotify(
        language === 'id'
          ? 'Gagal membuat stiker dari foto'
          : 'Failed to create sticker from photo'
      );
    } finally {
      setIsCreatingSticker(false);
    }
  };

  const handleDeleteSavedSticker = (id: string) => {
    const next = customStickers.filter((s) => s.id !== id);
    setCustomStickers(next);
    saveCustomStickers(next);
  };

  const updateSelectedSticker = (patch: Partial<PlacedSticker>) => {
    if (!selectedStickerId) return;
    setPlacedStickers((prev) =>
      prev.map((s) => (s.id === selectedStickerId ? { ...s, ...patch } : s))
    );
  };

  const removePlacedSticker = (id: string) => {
    setPlacedStickers((prev) => prev.filter((s) => s.id !== id));
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const handleSaveStickers = async () => {
    if (!activeMedia || activeMedia.type === 'video' || isSavingStickers) return;
    if (placedStickers.length === 0) {
      setIsStickerMode(false);
      return;
    }
    setIsSavingStickers(true);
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
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      await drawPlacedStickersOnCanvas(canvas, placedStickers);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      const copy: CapturedMedia = {
        ...activeMedia,
        id: `stk_img_${Date.now()}`,
        type: 'photo',
        liveVideoBlob: undefined,
        liveFrames: undefined,
        createdAt: Date.now(),
        dataUrl,
        lutName: `${activeMedia.lutName} · Stiker`,
        favorite: false,
      };
      onSaveEditedCopy(copy);
      setSelectedId(copy.id);
      setIsStickerMode(false);
      setPlacedStickers([]);
      setSelectedStickerId(null);
      onNotify(
        language === 'id'
          ? 'Foto dengan stiker tersimpan!'
          : 'Photo with stickers saved!'
      );
    } catch {
      onNotify(
        language === 'id' ? 'Gagal menyimpan stiker' : 'Failed to save stickers'
      );
    } finally {
      setIsSavingStickers(false);
    }
  };

  const selectedSticker =
    placedStickers.find((s) => s.id === selectedStickerId) || null;
  const stickerBasePx = Math.max(
    42,
    Math.min(stickerStageSize.width, stickerStageSize.height) * 0.2
  );

  const handleStageDoubleTap = () => {
    if (isStickerMode || isEditing) return;
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      setViewerZoom((z) => (z > 1.2 ? 1 : 2.4));
    }
    lastTapRef.current = now;
  };

  const handleStagePointerDown = () => {
    if (isStickerMode) return;
    if (isEditing) {
      setCompareOriginal(true);
    } else if (activeMedia?.type === 'live' && viewerZoom === 1) {
      clearLiveHoldTimer();
      liveHoldTimerRef.current = window.setTimeout(() => {
        startLivePlayback(false);
      }, 85);
    }
  };

  const handleStagePointerUp = () => {
    clearLiveHoldTimer();
    if (isEditing) setCompareOriginal(false);
    if (activeMedia?.type === 'live' && isPlayingLive) stopLivePlayback();
  };

  const handleStageTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      e.touches.length !== 1 ||
      viewerZoom > 1.05 ||
      isEditing ||
      isStickerMode ||
      items.length <= 1
    ) {
      touchSwipeRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchSwipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      lockedAxis: null,
    };
    setIsSwiping(true);
  };

  const handleStageTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = touchSwipeRef.current;
    if (!state || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;

    if (!state.lockedAxis) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        state.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        if (state.lockedAxis === 'x') {
          clearLiveHoldTimer();
          if (isPlayingLive) stopLivePlayback();
        }
      }
    }

    if (state.lockedAxis === 'x') {
      const atStart = activeIndex <= 0 && dx > 0;
      const atEnd = activeIndex >= items.length - 1 && dx < 0;
      setSwipeOffsetX(atStart || atEnd ? dx * 0.28 : dx);
    }
  };

  const handleStageTouchEnd = () => {
    const state = touchSwipeRef.current;
    touchSwipeRef.current = null;
    setIsSwiping(false);
    clearLiveHoldTimer();

    if (!state || state.lockedAxis !== 'x') {
      setSwipeOffsetX(0);
      return;
    }

    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocity = Math.abs(swipeOffsetX) / elapsed;
    const threshold = Math.max(52, window.innerWidth * 0.16);

    if (swipeOffsetX <= -threshold || (swipeOffsetX < -28 && velocity > 0.35)) {
      if (activeIndex < items.length - 1) {
        goNext();
      }
    } else if (swipeOffsetX >= threshold || (swipeOffsetX > 28 && velocity > 0.35)) {
      if (activeIndex > 0) {
        goPrev();
      }
    }
    setSwipeOffsetX(0);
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
        {selectMode && viewMode === 'grid' ? (
          <>
            <button
              type="button"
              onClick={exitSelectMode}
              className="liquid-glass flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white"
            >
              <span>{t.gallery.cancel}</span>
            </button>

            <div className="liquid-glass-subtle rounded-full px-4 py-1.5 text-center">
              <div className="text-xs font-semibold text-white">
                {language === 'id'
                  ? `${selectedIds.length} dipilih`
                  : `${selectedIds.length} selected`}
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="liquid-glass flex min-h-[40px] items-center rounded-full px-3.5 text-xs font-semibold text-white"
            >
              {filteredItems.length > 0 &&
              filteredItems.every((i) => selectedIds.includes(i.id))
                ? language === 'id'
                  ? 'Batal Semua'
                  : 'Clear'
                : language === 'id'
                  ? 'Pilih Semua'
                  : 'Select All'}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                if (isStickerMode) {
                  setIsStickerMode(false);
                  setPlacedStickers([]);
                  setSelectedStickerId(null);
                  return;
                }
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
                {isStickerMode
                  ? t.gallery.cancel
                  : viewMode === 'viewer' && items.length > 1
                    ? t.gallery.title
                    : t.gallery.backToCam}
              </span>
            </button>

            <div className="liquid-glass-subtle rounded-full px-4 py-1.5 text-center">
              <div className="text-xs font-semibold text-white">
                {isStickerMode
                  ? language === 'id'
                    ? 'Stiker & Emoji'
                    : 'Stickers & Emoji'
                  : viewMode === 'viewer' && activeMedia
                    ? `${t.gallery.today} · ${formatTime(activeMedia.createdAt)}`
                    : t.gallery.title}
              </div>
              {viewMode === 'grid' && (
                <div className="font-mono-num text-[10px] text-zinc-200/80">
                  {filteredItems.length} item
                </div>
              )}
              {viewMode === 'viewer' && !isStickerMode && items.length > 1 && activeIndex >= 0 && (
                <div className="font-mono-num text-[10px] text-zinc-200/80">
                  {activeIndex + 1} / {items.length}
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
          </>
        )}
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

            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (selectMode) exitSelectMode();
                  else setSelectMode(true);
                }}
                className="liquid-glass-subtle ml-auto flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-white"
                style={selectMode ? { boxShadow: `0 0 0 1.5px ${accent.hex}` } : undefined}
              >
                <CheckSquare className="h-3.5 w-3.5" style={selectMode ? { color: accent.hex } : undefined} />
                <span>{language === 'id' ? 'Pilih' : 'Select'}</span>
              </button>
            )}
          </div>

          {!selectMode && (
            <div className="flex items-center justify-between gap-2 px-3.5 pb-1.5">
              <div className="text-[11px] text-zinc-300/80 truncate">
                {filteredItems.length > 0
                  ? language === 'id'
                    ? 'Tahan lama foto untuk pilih & hapus cepat'
                    : 'Hold any item to multi-select & delete'
                  : language === 'id'
                    ? 'Atur simpan otomatis ke galeri HP'
                    : 'Device gallery auto-save'}
              </div>
              {onToggleAutoSaveToGallery && (
                <button
                  type="button"
                  onClick={onToggleAutoSaveToGallery}
                  className="flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-transform active:scale-95"
                  style={
                    autoSaveToGallery
                      ? {
                          backgroundColor: 'rgba(16,185,129,0.2)',
                          color: '#6ee7b7',
                          border: '1px solid rgba(16,185,129,0.35)',
                        }
                      : {
                          backgroundColor: 'rgba(255,255,255,0.1)',
                          color: '#d4d4d8',
                          border: '1px solid rgba(255,255,255,0.16)',
                        }
                  }
                >
                  <Download className="h-3 w-3" />
                  <span>
                    {language === 'id'
                      ? autoSaveToGallery
                        ? 'Auto Galeri: ON'
                        : 'Auto Galeri: OFF'
                      : autoSaveToGallery
                        ? 'Auto Gallery: ON'
                        : 'Auto Gallery: OFF'}
                  </span>
                </button>
              )}
            </div>
          )}

          <div className={`grid min-h-0 flex-1 grid-cols-3 gap-1.5 overflow-y-auto px-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 content-start ${selectMode ? 'pb-28' : 'pb-6'}`}>
            {filteredItems.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    longPressTriggeredRef.current = false;
                    gridPointerStartRef.current = { x: e.clientX, y: e.clientY };
                    if (selectMode) return;
                    clearLongPressTimer();
                    longPressTimerRef.current = window.setTimeout(() => {
                      longPressTriggeredRef.current = true;
                      setSelectMode(true);
                      setSelectedIds((prev) =>
                        prev.includes(item.id) ? prev : [...prev, item.id]
                      );
                      try {
                        navigator.vibrate?.(25);
                      } catch {
                        // ignore
                      }
                    }, 420);
                  }}
                  onPointerMove={(e) => {
                    if (!gridPointerStartRef.current || !longPressTimerRef.current) return;
                    const dx = e.clientX - gridPointerStartRef.current.x;
                    const dy = e.clientY - gridPointerStartRef.current.y;
                    if (Math.hypot(dx, dy) > 10) {
                      clearLongPressTimer();
                    }
                  }}
                  onPointerUp={() => {
                    clearLongPressTimer();
                    gridPointerStartRef.current = null;
                  }}
                  onPointerCancel={() => {
                    clearLongPressTimer();
                    gridPointerStartRef.current = null;
                  }}
                  onClick={() => {
                    if (longPressTriggeredRef.current) {
                      longPressTriggeredRef.current = false;
                      return;
                    }
                    if (selectMode) {
                      toggleSelectItem(item.id);
                      return;
                    }
                    setSelectedId(item.id);
                    setViewMode('viewer');
                  }}
                  className={`no-callout group relative aspect-[3/4] w-full overflow-hidden rounded-xl border bg-zinc-900/60 shadow-lg transition-all duration-150 ${
                    isSelected ? 'scale-[0.95]' : 'border-white/15'
                  }`}
                  style={
                    isSelected
                      ? {
                          borderColor: accent.hex,
                          boxShadow: `0 0 0 2.5px ${accent.hex}`,
                        }
                      : undefined
                  }
                >
                  <img
                    src={item.dataUrl}
                    alt={modeLabels[item.mode]}
                    onContextMenu={(e) => e.preventDefault()}
                    draggable={false}
                    className={`no-callout pointer-events-none h-full w-full object-cover transition-transform duration-200 ${
                      isSelected ? 'brightness-90' : 'group-hover:scale-105'
                    }`}
                    referrerPolicy="no-referrer"
                  />
                  {item.type === 'live' && (
                    <span className="liquid-glass-subtle absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[9px] font-bold tracking-wide text-white">
                      LIVE
                    </span>
                  )}
                  {item.hdrEnhanced && !selectMode && (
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
                  {item.favorite && !selectMode && (
                    <Heart className="absolute right-1.5 bottom-1.5 h-3.5 w-3.5 fill-rose-500 text-rose-500 drop-shadow" />
                  )}
                  {selectMode && (
                    <span
                      className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-md transition-colors"
                      style={
                        isSelected
                          ? {
                              backgroundColor: accent.hex,
                              borderColor: '#ffffff',
                              color: accent.onAccent,
                            }
                          : {
                              backgroundColor: 'rgba(0,0,0,0.45)',
                              borderColor: 'rgba(255,255,255,0.85)',
                              color: 'transparent',
                            }
                      }
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Floating batch delete bar */}
          {selectMode && selectedIds.length > 0 && !confirmBatchDelete && (
            <div className="pb-safe pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-4">
              <div className="liquid-glass pointer-events-auto flex items-center gap-3 rounded-full py-2 pr-2 pl-4 shadow-2xl">
                <span className="text-xs font-semibold text-white">
                  {language === 'id'
                    ? `${selectedIds.length} dipilih`
                    : `${selectedIds.length} selected`}
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmBatchDelete(true)}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-full bg-red-600 px-4 text-xs font-semibold text-white shadow-lg active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {language === 'id'
                      ? `Hapus (${selectedIds.length})`
                      : `Delete (${selectedIds.length})`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Batch delete confirmation */}
          {confirmBatchDelete && (
            <div className="absolute inset-0 z-30 flex items-end justify-center bg-black/45 p-4 pb-8">
              <div className="liquid-glass-sheet flex w-full max-w-xs flex-col gap-3 rounded-2xl p-4 text-center">
                <div className="text-sm font-semibold text-white">
                  {language === 'id'
                    ? `Hapus ${selectedIds.length} item terpilih?`
                    : `Delete ${selectedIds.length} selected item${selectedIds.length > 1 ? 's' : ''}?`}
                </div>
                <p className="text-xs text-zinc-300">
                  {language === 'id'
                    ? 'Tindakan ini tidak bisa dibatalkan.'
                    : 'This action cannot be undone.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmBatchDelete(false)}
                    className="liquid-glass-subtle min-h-[42px] rounded-xl text-xs font-semibold text-white"
                  >
                    {t.gallery.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={handleBatchDeleteConfirm}
                    className="min-h-[42px] rounded-xl bg-red-600 text-xs font-semibold text-white"
                  >
                    {t.gallery.delete}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        activeMedia && (
          <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Stage */}
            <div
              className="no-callout relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3"
              style={{
                touchAction:
                  viewerZoom > 1.05 || isStickerMode ? 'none' : 'pan-y',
              }}
              onClick={handleStageDoubleTap}
              onPointerDown={handleStagePointerDown}
              onPointerUp={handleStagePointerUp}
              onTouchStart={handleStageTouchStart}
              onTouchMove={handleStageTouchMove}
              onTouchEnd={handleStageTouchEnd}
              onTouchCancel={handleStageTouchEnd}
              onContextMenu={(e) => e.preventDefault()}
              onPointerCancel={() => {
                clearLiveHoldTimer();
                setCompareOriginal(false);
                stopLivePlayback();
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
                <div
                  style={{
                    transform: `translate3d(${swipeOffsetX}px, 0, 0)`,
                    transition: isSwiping ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className="flex max-h-full max-w-full items-center justify-center"
                >
                  <video
                    key={activeMedia.id}
                    src={videoObjectUrl}
                    controls
                    playsInline
                    preload="auto"
                    poster={activeMedia.dataUrl}
                    className="max-h-full max-w-full transform-gpu rounded-2xl object-contain shadow-2xl ring-1 ring-white/15 will-change-transform"
                  />
                </div>
              ) : (
                <div
                  ref={stickerStageRef}
                  className="no-callout relative inline-flex max-h-full max-w-full items-center justify-center"
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => {
                    if (isStickerMode) setSelectedStickerId(null);
                  }}
                  style={{
                    transform: `translate3d(${swipeOffsetX}px, 0, 0)`,
                    transition: isSwiping ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <img
                    key={activeMedia.id}
                    src={currentDisplaySrc}
                    alt={modeLabels[activeMedia.mode]}
                    onError={() => setImgErrorId(activeMedia.id)}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{
                      filter: isEditing ? previewEditFilter : 'none',
                      transform: `scale(${viewerZoom})`,
                    }}
                    className={`no-callout pointer-events-none block max-w-full rounded-2xl object-contain shadow-2xl ring-1 ring-white/20 transition-[opacity,transform] duration-[110ms] ease-out ${
                      isStickerMode
                        ? 'max-h-[calc(100dvh-330px)]'
                        : 'max-h-[calc(100dvh-215px)]'
                    } ${isPlayingLive && liveFrameVisible && liveVideoUrl ? 'opacity-0' : 'opacity-100'}`}
                    draggable={false}
                    referrerPolicy="no-referrer"
                  />

                  {/* Smooth 30fps Live Photo video overlay that responds immediately on hold */}
                  {activeMedia.type === 'live' && liveVideoUrl && (
                    <video
                      ref={liveVideoRef}
                      src={liveVideoUrl}
                      muted={liveMuted}
                      playsInline
                      preload="auto"
                      onContextMenu={(e) => e.preventDefault()}
                      onPlaying={() => setLiveFrameVisible(true)}
                      onEnded={() => {
                        setIsPlayingLive(false);
                        setLiveFrameVisible(false);
                        if (liveVideoRef.current && liveVideoRef.current.currentTime > 0.05) {
                          try {
                            liveVideoRef.current.currentTime = 0;
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      style={{
                        transform: `scale(${
                          isPlayingLive && liveFrameVisible ? viewerZoom * 1.02 : viewerZoom
                        })`,
                      }}
                      className={`no-callout pointer-events-none absolute inset-0 h-full w-full rounded-2xl object-contain shadow-2xl transition-[opacity,transform] duration-[110ms] ease-out ${
                        isPlayingLive && liveFrameVisible ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  )}

                  {/* Interactive sticker overlay inside measured photo container */}
                  {isStickerMode && (
                    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                      {placedStickers.map((stk) => {
                        const isPicked = stk.id === selectedStickerId;
                        const sizePx = stickerBasePx * stk.scale;
                        return (
                          <div
                            key={stk.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStickerId(stk.id);
                            }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const rect = stickerStageRef.current?.getBoundingClientRect();
                              if (!rect || rect.width < 10 || rect.height < 10) return;
                              setSelectedStickerId(stk.id);
                              try {
                                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                              } catch {
                                // ignore
                              }
                              const px = (e.clientX - rect.left) / rect.width;
                              const py = (e.clientY - rect.top) / rect.height;
                              stickerDragRef.current = {
                                id: stk.id,
                                pointerId: e.pointerId,
                                offsetX: px - stk.x,
                                offsetY: py - stk.y,
                              };
                            }}
                            onPointerMove={(e) => {
                              const drag = stickerDragRef.current;
                              if (!drag || drag.id !== stk.id) return;
                              const rect = stickerStageRef.current?.getBoundingClientRect();
                              if (!rect || rect.width < 10 || rect.height < 10) return;
                              const nx = (e.clientX - rect.left) / rect.width - drag.offsetX;
                              const ny = (e.clientY - rect.top) / rect.height - drag.offsetY;
                              const clampedX = Math.min(0.95, Math.max(0.05, nx));
                              const clampedY = Math.min(0.95, Math.max(0.05, ny));
                              setPlacedStickers((prev) =>
                                prev.map((item) =>
                                  item.id === stk.id
                                    ? { ...item, x: clampedX, y: clampedY }
                                    : item
                                )
                              );
                            }}
                            onPointerUp={() => {
                              stickerDragRef.current = null;
                            }}
                            onPointerCancel={() => {
                              stickerDragRef.current = null;
                            }}
                            style={{
                              left: `${stk.x * 100}%`,
                              top: `${stk.y * 100}%`,
                              width: `${sizePx}px`,
                              height: `${sizePx}px`,
                              transform: `translate(-50%, -50%) rotate(${stk.rotation}deg)`,
                              touchAction: 'none',
                            }}
                            className={`pointer-events-auto absolute flex cursor-grab select-none items-center justify-center active:cursor-grabbing ${
                              isPicked
                                ? 'rounded-xl ring-2 ring-white/90 ring-offset-2 ring-offset-black/20'
                                : ''
                            }`}
                          >
                            {stk.kind === 'emoji' ? (
                              <span
                                className="pointer-events-none leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                                style={{ fontSize: `${Math.round(sizePx * 0.86)}px` }}
                              >
                                {stk.content}
                              </span>
                            ) : (
                              <img
                                src={stk.content}
                                alt="sticker"
                                draggable={false}
                                className="pointer-events-none h-full w-full object-contain"
                              />
                            )}
                            {isPicked && (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removePlacedSticker(stk.id);
                                }}
                                className="absolute -top-2.5 -right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white shadow-lg ring-1 ring-white/80"
                                aria-label="Remove sticker"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Subtle crisp HDR finale indicator when a Live Photo ends on its enhanced HDR still */}
                  {activeMedia.type === 'live' && activeMedia.hdrEnhanced && !isPlayingLive && !isEditing && !isStickerMode && (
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
              {items.length > 1 && !isEditing && !isStickerMode && (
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
              {activeMedia.type === 'live' && !isEditing && !isStickerMode && !isInvalidSrc && (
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
                    onClick={() => {
                      const next = !liveMuted;
                      setLiveMuted(next);
                      if (liveVideoRef.current) {
                        liveVideoRef.current.muted = next;
                      }
                    }}
                    className="liquid-glass flex h-8 w-8 items-center justify-center rounded-full text-white"
                    title={liveMuted ? 'Nyalakan Suara' : 'Bisukan Suara'}
                    aria-label={liveMuted ? 'Unmute Live Photo' : 'Mute Live Photo'}
                  >
                    {liveMuted ? (
                      <VolumeX className="h-3.5 w-3.5 text-zinc-300" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLiveVideo}
                    disabled={exportingLive}
                    className="liquid-glass rounded-full px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                    title={
                      language === 'id'
                        ? 'Simpan klip video Foto Live untuk dikirim ke WA'
                        : 'Export Live Photo video clip for WhatsApp'
                    }
                  >
                    {exportingLive
                      ? '...'
                      : getMediaExtension(
                          activeMedia.liveVideoMimeType || activeMedia.liveVideoBlob?.type
                        ).toUpperCase()}
                  </button>
                </div>
              )}

              {/* Zoom toggle + Metadata */}
              {!isInvalidSrc && activeMedia.type !== 'video' && !isStickerMode && (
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

            {/* Sticker & Emoji Editor Sheet */}
            {isStickerMode && activeMedia.type !== 'video' ? (
              <div className="liquid-glass-sheet pb-safe mx-2 mb-2 space-y-2.5 rounded-3xl px-4 py-3">
                <input
                  ref={stickerInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCreateCustomSticker}
                  className="hidden"
                />

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {language === 'id' ? 'Stiker & Emoji' : 'Stickers & Emoji'}
                    </div>
                    <div className="text-[10px] text-zinc-300">
                      {language === 'id'
                        ? 'Ketuk untuk tambah, seret stiker di atas foto'
                        : 'Tap to add, drag sticker on photo'}
                    </div>
                  </div>
                  {placedStickers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPlacedStickers([]);
                        setSelectedStickerId(null);
                      }}
                      className="liquid-glass-subtle rounded-full px-2.5 py-1 text-[10px] font-semibold text-rose-300"
                    >
                      {language === 'id' ? 'Hapus Semua' : 'Clear All'}
                    </button>
                  )}
                </div>

                {/* Selected sticker controls */}
                {selectedSticker && (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-2xl bg-black/25 px-3 py-2 text-[10px]">
                    <div>
                      <div className="flex justify-between text-zinc-200">
                        <span>{language === 'id' ? 'Ukuran' : 'Size'}</span>
                        <span className="font-mono-num">
                          {Math.round(selectedSticker.scale * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={2.6}
                        step={0.05}
                        value={selectedSticker.scale}
                        onChange={(e) =>
                          updateSelectedSticker({ scale: parseFloat(e.target.value) })
                        }
                        className="void-slider w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-zinc-200">
                        <span>{language === 'id' ? 'Putar' : 'Rotate'}</span>
                        <span className="font-mono-num">
                          {Math.round(selectedSticker.rotation)}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={selectedSticker.rotation}
                        onChange={(e) =>
                          updateSelectedSticker({ rotation: parseInt(e.target.value, 10) })
                        }
                        className="void-slider w-full"
                      />
                    </div>
                  </div>
                )}

                {/* Category tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {EMOJI_STICKER_PACKS.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setStickerTab(pack.id)}
                      className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
                      style={
                        stickerTab === pack.id
                          ? { backgroundColor: accent.hex, color: accent.onAccent }
                          : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#e4e4e7' }
                      }
                    >
                      {pack.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setStickerTab('custom')}
                    className="flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
                    style={
                      stickerTab === 'custom'
                        ? { backgroundColor: accent.hex, color: accent.onAccent }
                        : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#e4e4e7' }
                    }
                  >
                    <ImagePlus className="h-3 w-3" />
                    <span>{language === 'id' ? 'Kustom' : 'Custom'}</span>
                  </button>
                </div>

                {/* Picker body */}
                {stickerTab === 'custom' ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {([
                          ['circle', language === 'id' ? 'Bulat' : 'Circle'],
                          ['rounded', language === 'id' ? 'Melengkung' : 'Rounded'],
                          ['square', language === 'id' ? 'Kotak' : 'Square'],
                        ] as [CustomStickerShape, string][]).map(([shapeId, shapeLabel]) => (
                          <button
                            key={shapeId}
                            type="button"
                            onClick={() => setNewStickerShape(shapeId)}
                            className="rounded-full px-2.5 py-1 text-[10px] font-semibold"
                            style={
                              newStickerShape === shapeId
                                ? {
                                    backgroundColor: 'rgba(255,255,255,0.24)',
                                    color: '#ffffff',
                                    boxShadow: `0 0 0 1px ${accent.hex}`,
                                  }
                                : { backgroundColor: 'rgba(255,255,255,0.08)', color: '#d4d4d8' }
                            }
                          >
                            {shapeLabel}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={isCreatingSticker}
                        onClick={() => stickerInputRef.current?.click()}
                        className="flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold shadow-md disabled:opacity-50"
                        style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {isCreatingSticker
                            ? '...'
                            : language === 'id'
                              ? 'Buat dari Foto'
                              : 'From Photo'}
                        </span>
                      </button>
                    </div>

                    {customStickers.length === 0 ? (
                      <div className="flex h-20 items-center justify-center rounded-2xl bg-black/20 px-4 text-center text-[11px] text-zinc-300">
                        {language === 'id'
                          ? 'Pilih foto dari perangkatmu untuk diubah jadi stiker kustom.'
                          : 'Pick any photo from your device to turn it into a custom sticker.'}
                      </div>
                    ) : (
                      <div className="grid max-h-24 grid-cols-5 gap-2 overflow-y-auto py-1">
                        {customStickers.map((cs) => (
                          <div key={cs.id} className="relative aspect-square">
                            <button
                              type="button"
                              onClick={() => addImageSticker(cs)}
                              className="h-full w-full overflow-hidden rounded-xl bg-white/10 p-1 hover:bg-white/20"
                            >
                              <img
                                src={cs.dataUrl}
                                alt="custom sticker"
                                className="h-full w-full object-contain"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedSticker(cs.id)}
                              className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-zinc-900/90 text-zinc-200 ring-1 ring-white/40"
                              aria-label="Delete saved sticker"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid max-h-28 grid-cols-8 gap-1 overflow-y-auto py-0.5">
                    {(
                      EMOJI_STICKER_PACKS.find((p) => p.id === stickerTab) ||
                      EMOJI_STICKER_PACKS[0]
                    ).emojis.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => addEmojiSticker(emoji)}
                        className="flex h-10 items-center justify-center rounded-xl text-2xl transition-transform hover:bg-white/15 active:scale-90"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsStickerMode(false);
                      setPlacedStickers([]);
                      setSelectedStickerId(null);
                    }}
                    className="liquid-glass-subtle min-h-[40px] flex-1 rounded-full text-xs font-semibold text-white"
                  >
                    {t.gallery.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={isSavingStickers}
                    onClick={handleSaveStickers}
                    className="liquid-pill-btn min-h-[40px] flex-1 rounded-full text-xs font-semibold shadow-lg disabled:opacity-50"
                    style={{ backgroundColor: accent.hex, color: accent.onAccent }}
                  >
                    {isSavingStickers
                      ? '...'
                      : language === 'id'
                        ? 'Simpan Foto'
                        : 'Save Photo'}
                  </button>
                </div>
              </div>
            ) : isEditing && activeMedia.type !== 'video' ? (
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
                          onContextMenu={(e) => e.preventDefault()}
                          draggable={false}
                          className="no-callout pointer-events-none h-full w-full object-cover"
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
                        onClick={() => {
                          stopLivePlayback();
                          setViewerZoom(1);
                          setIsEditing(false);
                          setShowInfo(false);
                          setPlacedStickers([]);
                          setSelectedStickerId(null);
                          setIsStickerMode(true);
                        }}
                        className="liquid-pill-btn flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-white hover:bg-white/15"
                        title={language === 'id' ? 'Stiker & Emoji' : 'Stickers & Emoji'}
                      >
                        <SmilePlus className="h-5 w-5" />
                      </button>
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
