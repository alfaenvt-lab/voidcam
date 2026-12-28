export type CustomStickerShape = 'circle' | 'rounded' | 'square';

export interface SavedCustomSticker {
  id: string;
  dataUrl: string;
  shape: CustomStickerShape;
  createdAt: number;
}

export interface PlacedSticker {
  id: string;
  kind: 'emoji' | 'image';
  content: string;
  shape?: CustomStickerShape;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  scale: number; // 0.35..2.8
  rotation: number; // degrees
}

const STORAGE_KEY = 'voidcam_custom_stickers_v1';
const MAX_STICKERS = 24;

export const EMOJI_STICKER_PACKS: { id: string; label: string; emojis: string[] }[] = [
  {
    id: 'seru',
    label: 'Seru',
    emojis: ['❤️', '😍', '😂', '🔥', '✨', '🥺', '🥰', '😎', '💯', '🎉', '🌸', '🫶', '⭐', '🦋', '🌙', '☀️'],
  },
  {
    id: 'vibes',
    label: 'Vibes',
    emojis: ['☕', '🎧', '📷', '🎞️', '🎬', '💫', '🌈', '🤍', '🖤', '💜', '💗', '🎀', '🧸', '🍃', '🌊', '🍓'],
  },
  {
    id: 'ekspresi',
    label: 'Ekspresi',
    emojis: ['😊', '😘', '😋', '🤭', '😴', '🤯', '😭', '🤗', '✌️', '🤟', '👍', '👏', '🙌', '💪', '🫡', '🫠'],
  },
];

export function loadCustomStickers(): SavedCustomSticker[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is SavedCustomSticker =>
        Boolean(s && typeof s.id === 'string' && typeof s.dataUrl === 'string')
    );
  } catch {
    return [];
  }
}

export function saveCustomStickers(list: SavedCustomSticker[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_STICKERS)));
  } catch {
    // ignore storage quota errors gracefully
  }
}

/**
 * Turns any user-selected image file into a crisp, compact die-cut sticker data URL.
 */
export async function createStickerFromImageFile(
  file: File,
  shape: CustomStickerShape = 'circle'
): Promise<SavedCustomSticker> {
  const srcUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('decode_failed'));
    el.src = srcUrl;
  });

  const size = 256;
  const pad = 12;
  const inner = size - pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no_ctx');

  // Center-crop square from source image
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  const cropSide = Math.min(sw, sh);
  const sx = (sw - cropSide) / 2;
  const sy = (sh - cropSide) / 2;

  const traceShape = (x: number, y: number, w: number, h: number) => {
    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    } else if (shape === 'rounded') {
      const r = Math.min(w, h) * 0.22;
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.closePath();
  };

  // White die-cut sticker border
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  traceShape(pad - 6, pad - 6, inner + 12, inner + 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // Clipped photo inside sticker border
  ctx.save();
  traceShape(pad, pad, inner, inner);
  ctx.clip();
  ctx.drawImage(img, sx, sy, cropSide, cropSide, pad, pad, inner, inner);
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  return {
    id: `stk_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    dataUrl,
    shape,
    createdAt: Date.now(),
  };
}

/**
 * Draws all placed emoji & custom photo stickers permanently onto a photo canvas.
 */
export async function drawPlacedStickersOnCanvas(
  canvas: HTMLCanvasElement,
  stickers: PlacedSticker[]
): Promise<void> {
  if (!stickers.length) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const baseUnit = Math.min(w, h) * 0.2;

  for (const s of stickers) {
    const cx = s.x * w;
    const cy = s.y * h;
    const drawSize = baseUnit * s.scale;
    const rad = (s.rotation * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);

    if (s.kind === 'emoji') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(drawSize * 0.92)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = Math.max(4, drawSize * 0.08);
      ctx.fillText(s.content, 0, 0);
    } else {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('sticker_load_failed'));
          el.src = s.content;
        });
        ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      } catch {
        // skip broken sticker gracefully
      }
    }

    ctx.restore();
  }
}
