import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getModeLabels } from '../lib/i18n';
import { CameraMode, Language } from '../types/camera';

/**
 * Mode ordering places primary modes (Video, Foto, Potret, XPan, Malam) in the
 * central window, while Slo-Mo, Selang Waktu (Timelapse), and Sinematik stay tucked
 * cleanly off-edge and glide into view with a fluid Liquid Glass magnifier when swiping!
 */
export const CAROUSEL_MODES: CameraMode[] = [
  'slomo',
  'waktu',
  'sinematik',
  'video',
  'foto',
  'potret',
  'xpan',
  'malam',
];

interface ModeCarouselProps {
  language: Language;
  activeMode: CameraMode;
  disabled?: boolean;
  accentHex: string;
  accentText: string;
  onChangeMode: (mode: CameraMode) => void;
}

export const ModeCarousel: React.FC<ModeCarouselProps> = ({
  language,
  activeMode,
  disabled = false,
  accentHex,
  accentText,
  onChangeMode,
}) => {
  const modeLabels = getModeLabels(language);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const scrollTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const isProgrammaticRef = useRef(false);
  const dragRef = useRef<{ startX: number; startScroll: number; moved: boolean } | null>(null);

  const [itemScales, setItemScales] = useState<Record<string, number>>({});
  const [pillRect, setPillRect] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 64,
    ready: false,
  });
  const [morphPulse, setMorphPulse] = useState(false);

  // Measure active button for the silky gliding Liquid Glass pill
  const syncActivePill = useCallback(() => {
    const btn = itemRefs.current[activeMode];
    if (!btn) return;
    setPillRect({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [activeMode]);

  useLayoutEffect(() => {
    syncActivePill();
    setMorphPulse(true);
    const timer = window.setTimeout(() => setMorphPulse(false), 320);
    return () => window.clearTimeout(timer);
  }, [activeMode, language, syncActivePill]);

  // Smooth RAF-throttled fisheye / wheel magnification based on distance from center
  const updateWheelVisuals = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const el = scrollerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const next: Record<string, number> = {};
      for (const mode of CAROUSEL_MODES) {
        const btn = itemRefs.current[mode];
        if (!btn) continue;
        const bRect = btn.getBoundingClientRect();
        const bCenter = bRect.left + bRect.width / 2;
        const dist = Math.abs(bCenter - center);
        const norm = Math.min(1, dist / Math.max(95, rect.width * 0.44));
        // Smooth cosine ease for ultra-natural Liquid Glass optical lens bulge
        const ease = Math.cos(norm * Math.PI * 0.5);
        next[mode] = Number((0.82 + ease * 0.18).toFixed(3));
      }
      setItemScales(next);
    });
  }, []);

  const centerMode = useCallback(
    (mode: CameraMode, smooth = true) => {
      const el = scrollerRef.current;
      const btn = itemRefs.current[mode];
      if (!el || !btn) return;
      const targetLeft =
        btn.offsetLeft - el.clientWidth / 2 + btn.offsetWidth / 2;
      isProgrammaticRef.current = true;
      el.scrollTo({
        left: targetLeft,
        behavior: smooth ? 'smooth' : 'auto',
      });
      window.setTimeout(() => {
        isProgrammaticRef.current = false;
        updateWheelVisuals();
      }, smooth ? 380 : 40);
    },
    [updateWheelVisuals]
  );

  // Center active mode on mount & external swipe changes
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      centerMode(activeMode, true);
      syncActivePill();
    });
    return () => cancelAnimationFrame(id);
  }, [activeMode, centerMode, syncActivePill]);

  useEffect(() => {
    updateWheelVisuals();
    const onResize = () => {
      syncActivePill();
      updateWheelVisuals();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [syncActivePill, updateWheelVisuals]);

  // Snap & select closest mode when user stops scrolling the Liquid Glass wheel
  const handleScroll = () => {
    updateWheelVisuals();
    if (disabled || isProgrammaticRef.current) return;
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      const el = scrollerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      let closestMode: CameraMode = activeMode;
      let minDist = Infinity;
      for (const mode of CAROUSEL_MODES) {
        const btn = itemRefs.current[mode];
        if (!btn) continue;
        const bRect = btn.getBoundingClientRect();
        const d = Math.abs(bRect.left + bRect.width / 2 - center);
        if (d < minDist) {
          minDist = d;
          closestMode = mode;
        }
      }
      if (closestMode !== activeMode) {
        onChangeMode(closestMode);
      }
    }, 95);
  };

  // Smooth desktop pointer drag support
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.pointerType === 'touch') return;
    const el = scrollerRef.current;
    if (!el) return;
    dragRef.current = {
      startX: e.clientX,
      startScroll: el.scrollLeft,
      moved: false,
    };
    el.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !scrollerRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    if (Math.abs(dx) > 4) dragRef.current.moved = true;
    scrollerRef.current.scrollLeft = dragRef.current.startScroll - dx;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !scrollerRef.current) return;
    try {
      scrollerRef.current.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const wasMoved = dragRef.current.moved;
    dragRef.current = null;
    if (wasMoved) handleScroll();
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled || !scrollerRef.current) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      scrollerRef.current.scrollLeft += e.deltaY * 0.72;
    }
  };

  return (
    <div className="relative flex w-full max-w-[396px] flex-col items-center">
      <div className="relative w-full">
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className="liquid-glass-subtle liquid-glass-mask-x relative flex w-full cursor-grab items-center overflow-x-auto scroll-smooth rounded-full py-1.5 snap-x snap-mandatory no-scrollbar active:cursor-grabbing"
          aria-label="Camera mode carousel"
        >
          <div
            ref={trackRef}
            className="relative flex items-center gap-1 px-[38%]"
          >
            {/* Gliding Specular Liquid Glass Active Pill */}
            {pillRect.ready && (
              <div
                aria-hidden="true"
                className="liquid-sliding-pill pointer-events-none absolute top-0 bottom-0 left-0 rounded-full"
                style={{
                  width: `${pillRect.width}px`,
                  transform: `translate3d(${pillRect.left}px, 0, 0) scaleX(${
                    morphPulse ? 1.07 : 1
                  }) scaleY(${morphPulse ? 0.96 : 1})`,
                  backgroundColor: accentHex,
                }}
              />
            )}

            {CAROUSEL_MODES.map((m) => {
              const active = m === activeMode;
              const scale = itemScales[m] ?? (active ? 1 : 0.88);
              const opacity = active ? 1 : Math.max(0.46, Math.min(0.88, scale));
              return (
                <button
                  key={m}
                  ref={(el) => {
                    itemRefs.current[m] = el;
                  }}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (dragRef.current?.moved) return;
                    onChangeMode(m);
                    centerMode(m, true);
                  }}
                  className="relative z-10 shrink-0 snap-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-[transform,opacity,color] duration-120 ease-out active:scale-92"
                  style={{
                    transform: `scale(${active ? (morphPulse ? 1.08 : 1.03) : scale})`,
                    opacity,
                    color: active ? accentText : '#f4f4f5',
                  }}
                >
                  {modeLabels[m]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
