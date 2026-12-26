import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Settings2 } from 'lucide-react';
import { zoomToFocalMm } from '../lib/mediaCapture';
import { getTexts } from '../lib/i18n';
import { Language } from '../types/camera';

interface ZoomDialProps {
  language: Language;
  currentZoom: number;
  visiblePresets: number[];
  maxZoom: number;
  minZoom: number;
  isNativeHardwareZoom: boolean;
  accentHex: string;
  accentText: string;
  /** Called continuously during drag/slide (instant zero-lag GPU WebGL zoom) */
  onChangeZoom: (zoom: number) => void;
  /** Called ONLY when tapping a discrete preset button (allows physical lens switching) */
  onSelectPreset?: (zoom: number) => void;
  onOpenZoomEditor: () => void;
}

export const ZoomDial: React.FC<ZoomDialProps> = ({
  language,
  currentZoom,
  visiblePresets,
  maxZoom,
  minZoom,
  isNativeHardwareZoom,
  accentHex,
  accentText,
  onChangeZoom,
  onSelectPreset,
  onOpenZoomEditor,
}) => {
  const t = getTexts(language);
  const [dialOpen, setDialOpen] = useState(false);
  const [scrubbingHold, setScrubbingHold] = useState(false);
  const [presetPill, setPresetPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 42,
    ready: false,
  });

  const trackRef = useRef<HTMLDivElement | null>(null);
  const presetBarRef = useRef<HTMLDivElement | null>(null);
  const presetBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const liveZoomRef = useRef(currentZoom);
  const lastDetentRef = useRef<number | null>(null);

  // Hold-and-scrub state on preset pills (hold 1x -> drag smoothly across all zoom levels!)
  const holdTimerRef = useRef<number | null>(null);
  const holdActiveRef = useRef(false);
  const openedByHoldRef = useRef(false);
  const holdStartXRef = useRef(0);
  const holdStartZoomRef = useRef(currentZoom);
  const holdMovedRef = useRef(false);

  // Sync ref when props change outside drag
  if (!draggingRef.current && !holdActiveRef.current) {
    liveZoomRef.current = currentZoom;
  }

  // Find nearest preset for the glowing sliding Liquid Glass pill
  const activePreset = useMemo(() => {
    let best = visiblePresets[0] ?? 1;
    let bestDist = Infinity;
    for (const p of visiblePresets) {
      const d = Math.abs(p - currentZoom);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return bestDist < 0.14 ? best : null;
  }, [currentZoom, visiblePresets]);

  const syncPresetPill = useCallback(() => {
    if (activePreset === null) {
      setPresetPill((prev) => ({ ...prev, ready: false }));
      return;
    }
    const btn = presetBtnRefs.current[activePreset];
    if (!btn) return;
    setPresetPill({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [activePreset]);

  useLayoutEffect(() => {
    syncPresetPill();
  }, [syncPresetPill, visiblePresets]);

  const ticks = useMemo(() => {
    const arr: { value: number; isMajor: boolean; label?: string }[] = [];
    const start = Math.max(0.4, Math.min(minZoom, 1));
    const end = Math.max(maxZoom, 5);
    const step = 0.1;
    for (let v = start; v <= end + 0.001; v += step) {
      const rounded = Number(v.toFixed(1));
      const isPreset = visiblePresets.some((p) => Math.abs(p - rounded) < 0.05);
      const isInt = Math.abs(rounded - Math.round(rounded)) < 0.02;
      arr.push({
        value: rounded,
        isMajor: isPreset || isInt,
        label: isPreset || (isInt && rounded % 2 === 0) ? `${rounded}` : undefined,
      });
    }
    return arr;
  }, [maxZoom, minZoom, visiblePresets]);

  const fireHaptic = (ms = 8) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      // ignore unsupported
    }
  };

  const applyScrubDelta = (dx: number) => {
    const base = liveZoomRef.current;
    const speedFactor = base > 4 ? 1.8 : base > 2 ? 1.15 : 0.65;
    // Right (+dx) increases zoom, Left (-dx) decreases zoom
    const delta = (dx / 46) * speedFactor;
    const next = Math.min(maxZoom, Math.max(minZoom, base + delta));
    liveZoomRef.current = next;

    // Gentle haptic click when gliding past a major preset stop
    const hit = visiblePresets.find((p) => Math.abs(p - next) < 0.045);
    if (hit !== undefined && lastDetentRef.current !== hit) {
      lastDetentRef.current = hit;
      fireHaptic(8);
    } else if (hit === undefined) {
      lastDetentRef.current = null;
    }

    onChangeZoom(Number(next.toFixed(2)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    liveZoomRef.current = currentZoom;
    lastXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    applyScrubDelta(dx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // HOLD & DRAG on the Liquid Glass Zoom Pill Bar (e.g. hold 1× and slide right/left!)
  const handleBarPointerDown = (e: React.PointerEvent<HTMLElement>, preset?: number) => {
    holdStartXRef.current = e.clientX;
    holdStartZoomRef.current = currentZoom;
    liveZoomRef.current = currentZoom;
    holdMovedRef.current = false;
    holdActiveRef.current = false;

    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      holdActiveRef.current = true;
      setScrubbingHold(true);
      setDialOpen((prev) => {
        if (!prev) openedByHoldRef.current = true;
        return true;
      });
      fireHaptic(12);
      if (preset !== undefined && Math.abs(currentZoom - preset) > 0.1) {
        liveZoomRef.current = preset;
      }
    }, 240);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleBarPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const totalDx = e.clientX - holdStartXRef.current;
    // Require deliberate horizontal slide (> 18px) so natural 1-tap thumb presses never get swallowed!
    if (!holdActiveRef.current && Math.abs(totalDx) > 18) {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
      holdActiveRef.current = true;
      holdMovedRef.current = true;
      setScrubbingHold(true);
      setDialOpen((prev) => {
        if (!prev) openedByHoldRef.current = true;
        return true;
      });
      fireHaptic(10);
      lastXRef.current = e.clientX;
      return;
    }

    if (holdActiveRef.current) {
      holdMovedRef.current = true;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      applyScrubDelta(dx);
    } else {
      lastXRef.current = e.clientX;
    }
  };

  const handleBarPointerUp = (e: React.PointerEvent<HTMLElement>, tappedPreset?: number) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const wasHoldScrub = holdActiveRef.current || holdMovedRef.current;
    const shouldAutoClose = openedByHoldRef.current;
    holdActiveRef.current = false;
    holdMovedRef.current = false;
    openedByHoldRef.current = false;

    if (wasHoldScrub) {
      setScrubbingHold(false);
      // Fold away smoothly only if opened via hold-scrub (keep open if toggled via slider button)
      if (shouldAutoClose) {
        window.setTimeout(() => {
          if (!draggingRef.current && !holdActiveRef.current) {
            setDialOpen(false);
          }
        }, 650);
      }
    } else if (tappedPreset !== undefined) {
      if (onSelectPreset) onSelectPreset(tappedPreset);
      else onChangeZoom(tappedPreset);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.deltaY > 0 ? -0.15 : 0.15;
    const next = Math.min(maxZoom, Math.max(minZoom, Number((currentZoom + step).toFixed(2))));
    onChangeZoom(next);
  };

  const focalMm = zoomToFocalMm(currentZoom);
  const formatZoomBtn = (val: number) => {
    const clean = Number.isInteger(val) ? `${val}` : val.toString().replace('.', ',');
    return Math.abs(currentZoom - val) < 0.08 ? `${clean}×` : clean;
  };

  return (
    <div className="flex w-full flex-col items-center gap-2">
      {/* Liquid Glass Optical Scrub Dial (morphs open on tap OR hold-and-slide from 1×!) */}
      {(dialOpen || scrubbingHold) && (
        <div
          className="animate-glass-morph liquid-glass relative w-full max-w-md rounded-2xl px-3 py-2.5"
          style={
            scrubbingHold
              ? {
                  borderColor: accentHex,
                  boxShadow: `0 12px 34px rgba(0,0,0,0.45), 0 0 24px ${accentHex}38`,
                }
              : undefined
          }
          onWheel={handleWheel}
        >
          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px]">
            <span className="font-mono-num text-zinc-300">
              {isNativeHardwareZoom ? t.zoom.optical : t.zoom.digital}
              <span aria-hidden="true"> · </span>
              {focalMm}mm
            </span>
            <span
              className="font-mono-num text-sm font-bold transition-transform duration-150"
              style={{
                color: accentHex,
                transform: scrubbingHold ? 'scale(1.12)' : 'scale(1)',
              }}
            >
              {currentZoom.toFixed(1).replace('.', ',')}×
            </span>
            <span className="text-zinc-300">
              {scrubbingHold ? 'Geser kiri / kanan' : t.zoom.sliderHint}
            </span>
          </div>

          <div
            ref={trackRef}
            className="liquid-glass-mask-x relative h-11 w-full cursor-ew-resize touch-none select-none overflow-hidden"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="slider"
            aria-label={t.zoom.dialMode}
            aria-valuemin={minZoom}
            aria-valuemax={maxZoom}
            aria-valuenow={currentZoom}
          >
            <div
              className="pointer-events-none absolute top-0 left-1/2 z-10 h-6 w-0.5 -translate-x-1/2 rounded-full transition-transform duration-150"
              style={{
                backgroundColor: accentHex,
                transform: `translateX(-50%) scaleY(${scrubbingHold ? 1.18 : 1})`,
              }}
            />

            <div
              className="pointer-events-none absolute top-1 left-1/2 flex items-start will-change-transform"
              style={{
                transform: `translate3d(${-((currentZoom - minZoom) * 140)}px, 0, 0)`,
                transition:
                  draggingRef.current || scrubbingHold
                    ? 'none'
                    : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {ticks.map((tick) => {
                const offsetPx = (tick.value - minZoom) * 140;
                const active = Math.abs(tick.value - currentZoom) < 0.08;
                return (
                  <div
                    key={tick.value}
                    className="absolute flex -translate-x-1/2 flex-col items-center"
                    style={{ left: `${offsetPx}px` }}
                  >
                    <div
                      className={`rounded-full ${
                        tick.isMajor ? 'h-4 w-[1.5px]' : 'h-2.5 w-px'
                      }`}
                      style={{
                        backgroundColor: active
                          ? accentHex
                          : tick.isMajor
                            ? 'rgba(255,255,255,0.82)'
                            : 'rgba(255,255,255,0.36)',
                      }}
                    />
                    {tick.label && (
                      <span
                        className="mt-1 font-mono-num text-[10px] drop-shadow"
                        style={{
                          color: active ? accentHex : 'rgba(255,255,255,0.8)',
                        }}
                      >
                        {tick.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-1 flex items-center gap-2 px-1">
            <span className="font-mono-num text-[10px] text-zinc-300">
              {minZoom.toFixed(1).replace('.', ',')}×
            </span>
            <input
              type="range"
              min={minZoom}
              max={maxZoom}
              step={0.02}
              value={currentZoom}
              onChange={(e) => onChangeZoom(parseFloat(e.target.value))}
              className="void-slider w-full"
              aria-label="Zoom slider"
            />
            <span className="font-mono-num text-[10px] text-zinc-300">
              {maxZoom.toFixed(0)}×
            </span>
          </div>
        </div>
      )}

      {/* Main Zoom Pill Capsule — HOLD & SLIDE on 1× or any pill to morph & scrub smoothly! */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setDialOpen((prev) => !prev)}
          className="liquid-glass-subtle flex h-10 min-w-[40px] items-center justify-center rounded-full px-2.5 text-zinc-100"
          style={
            dialOpen
              ? { backgroundColor: accentHex, color: accentText, borderColor: accentHex }
              : undefined
          }
          title={t.zoom.dialMode}
          aria-label={t.zoom.dialMode}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>

        <div
          ref={presetBarRef}
          onPointerMove={handleBarPointerMove}
          onPointerUp={(e) => handleBarPointerUp(e)}
          onPointerCancel={(e) => handleBarPointerUp(e)}
          className="liquid-glass relative flex touch-none select-none items-center gap-1 rounded-full p-1 transition-transform duration-200"
          style={{
            transform: scrubbingHold ? 'scale(1.06)' : 'scale(1)',
          }}
        >
          {/* Gliding Specular Liquid Glass Indicator inside Zoom Bar */}
          {presetPill.ready && (
            <div
              aria-hidden="true"
              className="liquid-sliding-pill pointer-events-none absolute top-1 bottom-1 left-0 rounded-full"
              style={{
                width: `${presetPill.width}px`,
                transform: `translate3d(${presetPill.left}px, 0, 0)`,
                backgroundColor: accentHex,
              }}
            />
          )}

          {visiblePresets.map((preset) => {
            const isActive = activePreset === preset;
            return (
              <button
                key={preset}
                ref={(el) => {
                  presetBtnRefs.current[preset] = el;
                }}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  handleBarPointerDown(e, preset);
                }}
                onPointerMove={(e) => {
                  e.stopPropagation();
                  handleBarPointerMove(e);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  handleBarPointerUp(e, preset);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  handleBarPointerUp(e);
                }}
                className="relative z-10 font-mono-num flex h-9 min-w-[42px] items-center justify-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap transition-transform duration-200 active:scale-90"
                style={{
                  color: isActive ? accentText : '#f4f4f5',
                }}
                aria-label={`Zoom ${preset}x`}
                title="Ketuk atau tahan lalu geser untuk zoom halus"
              >
                {formatZoomBtn(preset)}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenZoomEditor}
          className="liquid-glass-subtle flex h-10 min-w-[40px] items-center justify-center rounded-full px-2.5 text-zinc-100"
          title={t.zoom.title}
          aria-label={t.zoom.title}
        >
          <Settings2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
