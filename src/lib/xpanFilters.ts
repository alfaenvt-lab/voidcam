import { ToneSettings } from '../types/camera';

export interface XpanFilmFilter {
  id: string;
  name: string;
  shortName: string;
  iso: string;
  swatch: string;
  mono?: boolean;
  halation?: number; // 0..100
  fade?: number; // 0..100
  sharpness?: number; // 0..100
  tone: Partial<ToneSettings>;
}

/**
 * 8 exclusive Hasselblad XPan panoramic film filters (+ Normal off).
 * Only accessible & applied when camera mode === 'xpan'.
 */
export const XPAN_FILM_FILTERS: XpanFilmFilter[] = [
  {
    id: 'xpan_normal',
    name: 'Normal',
    shortName: 'Asli',
    iso: 'STD',
    swatch: 'linear-gradient(135deg, #3f3f46, #18181b)',
    tone: {},
  },
  {
    id: 'xpan_trix400',
    name: 'Tri-X 400',
    shortName: 'Tri-X',
    iso: '400',
    swatch: 'linear-gradient(135deg, #e4e4e7, #09090b)',
    mono: true,
    fade: 10,
    sharpness: 18,
    tone: { contrast: 34, highlights: 10, shadows: -12, grain: 38, vignette: 24 },
  },
  {
    id: 'xpan_portra400',
    name: 'Portra 400',
    shortName: 'Portra',
    iso: '400',
    swatch: 'linear-gradient(135deg, #f3d5b5, #b07d62)',
    fade: 18,
    halation: 14,
    tone: { exposure: 0.15, contrast: -6, saturation: -8, warmth: 16, tint: 6, shadows: 18, highlights: -14, grain: 16 },
  },
  {
    id: 'xpan_cinestill800',
    name: 'CineStill 800T',
    shortName: '800T',
    iso: '800',
    swatch: 'linear-gradient(135deg, #0ea5e9, #f97316)',
    halation: 55,
    fade: 12,
    tone: { contrast: 18, saturation: 12, warmth: -18, tint: -8, shadows: 10, highlights: -6, grain: 28, vignette: 20 },
  },
  {
    id: 'xpan_velvia50',
    name: 'Velvia 50',
    shortName: 'Velvia',
    iso: '50',
    swatch: 'linear-gradient(135deg, #10b981, #eab308)',
    sharpness: 22,
    tone: { contrast: 26, saturation: 36, warmth: 6, tint: 8, shadows: -10, highlights: 6, grain: 6, vignette: 18 },
  },
  {
    id: 'xpan_kodachrome64',
    name: 'Kodachrome 64',
    shortName: 'Koda 64',
    iso: '64',
    swatch: 'linear-gradient(135deg, #dc2626, #f59e0b)',
    fade: 8,
    halation: 18,
    sharpness: 16,
    tone: { contrast: 24, saturation: 18, warmth: 20, tint: 4, shadows: -14, highlights: -8, grain: 14, vignette: 22 },
  },
  {
    id: 'xpan_gold200',
    name: 'Gold 200',
    shortName: 'Gold',
    iso: '200',
    swatch: 'linear-gradient(135deg, #fbbf24, #92400e)',
    fade: 14,
    halation: 20,
    tone: { exposure: 0.1, contrast: 8, saturation: 16, warmth: 28, tint: 2, shadows: 10, highlights: -10, grain: 22, vignette: 16 },
  },
  {
    id: 'xpan_ektar100',
    name: 'Ektar 100',
    shortName: 'Ektar',
    iso: '100',
    swatch: 'linear-gradient(135deg, #2563eb, #ef4444)',
    sharpness: 24,
    tone: { contrast: 22, saturation: 28, warmth: -4, tint: 6, shadows: -8, highlights: 4, grain: 10, vignette: 15 },
  },
  {
    id: 'xpan_hp5',
    name: 'Ilford HP5',
    shortName: 'HP5',
    iso: '400',
    swatch: 'linear-gradient(135deg, #a1a1aa, #27272a)',
    mono: true,
    fade: 24,
    sharpness: 10,
    tone: { contrast: 14, shadows: 18, highlights: -12, grain: 32, vignette: 18 },
  },
];

export function getXpanFilterById(id: string | undefined): XpanFilmFilter {
  if (!id) return XPAN_FILM_FILTERS[0];
  return XPAN_FILM_FILTERS.find((f) => f.id === id) || XPAN_FILM_FILTERS[0];
}

export function mergeXpanFilmIntoTone(base: ToneSettings, filter: XpanFilmFilter): ToneSettings {
  if (filter.id === 'xpan_normal') return base;
  const f = filter.tone;
  return {
    exposure: Math.max(-2, Math.min(2, base.exposure + (f.exposure ?? 0))),
    contrast: Math.max(-100, Math.min(100, base.contrast + (f.contrast ?? 0))),
    saturation: filter.mono
      ? -100
      : Math.max(-100, Math.min(100, base.saturation + (f.saturation ?? 0))),
    warmth: Math.max(-100, Math.min(100, base.warmth + (f.warmth ?? 0))),
    tint: Math.max(-100, Math.min(100, base.tint + (f.tint ?? 0))),
    highlights: Math.max(-100, Math.min(100, base.highlights + (f.highlights ?? 0))),
    shadows: Math.max(-100, Math.min(100, base.shadows + (f.shadows ?? 0))),
    vignette: Math.max(0, Math.min(100, base.vignette + (f.vignette ?? 0))),
    grain: Math.max(0, Math.min(100, base.grain + (f.grain ?? 0))),
  };
}
