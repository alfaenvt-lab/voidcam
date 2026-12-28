import { pickSupportedVideoMimeType } from './mediaCapture';

export type PostStabilizeStrength = 'soft' | 'strong' | 'extra';

export interface StabilizeResult {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  durationSec: number;
}

/**
 * Estimates frame-to-frame (dx, dy) camera shake in probe coordinates via fast
 * SAD (Sum of Absolute Differences) block matching on downsampled luminance grids.
 */
function estimateMotion(
  prev: Uint8Array,
  curr: Uint8Array,
  w: number,
  h: number,
  maxShift: number
): { dx: number; dy: number } {
  let bestDx = 0;
  let bestDy = 0;
  let bestErr = Infinity;
  const margin = maxShift + 2;

  for (let dy = -maxShift; dy <= maxShift; dy += 2) {
    for (let dx = -maxShift; dx <= maxShift; dx += 2) {
      let err = 0;
      for (let y = margin; y < h - margin; y += 3) {
        const rowA = y * w;
        const rowB = (y + dy) * w;
        for (let x = margin; x < w - margin; x += 3) {
          err += Math.abs(prev[rowA + x] - curr[rowB + x + dx]);
        }
      }
      if (err < bestErr) {
        bestErr = err;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Refine ±1px around coarse match for silky sub-pixel feel
  const cx = bestDx;
  const cy = bestDy;
  for (let dy = cy - 1; dy <= cy + 1; dy++) {
    for (let dx = cx - 1; dx <= cx + 1; dx++) {
      if (Math.abs(dx) > maxShift || Math.abs(dy) > maxShift) continue;
      let err = 0;
      for (let y = margin; y < h - margin; y += 2) {
        const rowA = y * w;
        const rowB = (y + dy) * w;
        for (let x = margin; x < w - margin; x += 2) {
          err += Math.abs(prev[rowA + x] - curr[rowB + x + dx]);
        }
      }
      if (err < bestErr) {
        bestErr = err;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  return { dx: bestDx, dy: bestDy };
}

/**
 * Real client-side post-capture Video Stabilizer:
 * Plays the recorded video blob through a hidden <video> element, measures actual
 * inter-frame camera shake via block matching, applies smoothed trajectory compensation
 * with dynamic overscan crop (zero black borders!), and encodes a brand-new stabilized WebM!
 */
export async function stabilizeVideoBlob(
  videoBlob: Blob,
  strength: PostStabilizeStrength = 'strong',
  onProgress?: (pct: number) => void
): Promise<StabilizeResult> {
  const srcUrl = URL.createObjectURL(videoBlob);
  const video = document.createElement('video');
  video.src = srcUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const cleanup = () => {
    try {
      video.pause();
      video.src = '';
    } catch {
      // ignore
    }
    URL.revokeObjectURL(srcUrl);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const t = window.setTimeout(() => reject(new Error('timeout')), 6000);
      video.onloadedmetadata = () => {
        window.clearTimeout(t);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(t);
        reject(new Error('video_load_error'));
      };
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0.2 ? video.duration : 2;
    const outW = Math.max(320, Math.min(1080, video.videoWidth || 720) & ~1);
    const outH = Math.max(
      180,
      Math.round((outW * (video.videoHeight || 1280)) / Math.max(1, video.videoWidth || 720)) & ~1
    );

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext('2d', { alpha: false });
    if (!octx) throw new Error('canvas_unavailable');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'medium';

    const probeW = 64;
    const probeH = Math.max(36, Math.round((probeW * outH) / outW));
    const probe = document.createElement('canvas');
    probe.width = probeW;
    probe.height = probeH;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    if (!pctx) throw new Error('probe_unavailable');

    const strengthCfg =
      strength === 'extra'
        ? { zoom: 1.24, maxShift: 7, damping: 0.78, gain: 0.88 }
        : strength === 'soft'
          ? { zoom: 1.1, maxShift: 4, damping: 0.65, gain: 0.6 }
          : { zoom: 1.16, maxShift: 6, damping: 0.74, gain: 0.76 };

    const readLum = (): Uint8Array => {
      pctx.drawImage(video, 0, 0, probeW, probeH);
      const data = pctx.getImageData(0, 0, probeW, probeH).data;
      const lum = new Uint8Array(probeW * probeH);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        lum[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      }
      return lum;
    };

    const mimeType = pickSupportedVideoMimeType(false);
    const stream = outCanvas.captureStream(30);
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 4_200_000,
      });
    } catch {
      recorder = new MediaRecorder(stream);
    }
    let resolvedMime = recorder.mimeType || mimeType;
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolvedMime = recorder.mimeType || mimeType;
        resolve(new Blob(chunks, { type: resolvedMime }));
      };
    });

    const maxPxOffX = ((outW * (strengthCfg.zoom - 1)) / 2) * 0.92;
    const maxPxOffY = ((outH * (strengthCfg.zoom - 1)) / 2) * 0.92;

    let prevLum: Uint8Array | null = null;
    let lastVidTime = -1;
    let compX = 0;
    let compY = 0;
    let finished = false;
    let rafId = 0;

    const renderLoop = () => {
      if (finished) return;
      if (video.readyState >= 2 && video.currentTime !== lastVidTime) {
        lastVidTime = video.currentTime;
        const currLum = readLum();
        if (prevLum) {
          const { dx, dy } = estimateMotion(prevLum, currLum, probeW, probeH, strengthCfg.maxShift);
          // Scale probe motion back to output pixels and damp shake smoothly while recentering on pans
          const pxDx = (dx / probeW) * outW;
          const pxDy = (dy / probeH) * outH;
          compX = Math.max(-maxPxOffX, Math.min(maxPxOffX, compX * strengthCfg.damping + pxDx * strengthCfg.gain));
          compY = Math.max(-maxPxOffY, Math.min(maxPxOffY, compY * strengthCfg.damping + pxDy * strengthCfg.gain));
        }
        prevLum = currLum;

        const drawW = outW * strengthCfg.zoom;
        const drawH = outH * strengthCfg.zoom;
        const originX = (outW - drawW) / 2 + compX;
        const originY = (outH - drawH) / 2 + compY;
        octx.fillStyle = '#000000';
        octx.fillRect(0, 0, outW, outH);
        octx.drawImage(video, originX, originY, drawW, drawH);

        if (duration > 0) {
          onProgress?.(Math.min(98, Math.round((video.currentTime / duration) * 100)));
        }
      }

      if (video.ended) {
        finished = true;
        onProgress?.(100);
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    video.currentTime = 0;
    recorder.start(400);
    await video.play();
    rafId = requestAnimationFrame(renderLoop);

    const blob = await new Promise<Blob>((resolve, reject) => {
      const guard = window.setTimeout(() => {
        finished = true;
        cancelAnimationFrame(rafId);
        if (recorder.state !== 'inactive') recorder.stop();
      }, Math.max(8000, duration * 1000 + 3500));
      stopped
        .then((b) => {
          window.clearTimeout(guard);
          resolve(b);
        })
        .catch((err) => {
          window.clearTimeout(guard);
          reject(err);
        });
    });

    if (blob.size < 800) {
      throw new Error('empty_stabilized_video');
    }

    return {
      blob,
      mimeType: resolvedMime,
      width: outW,
      height: outH,
      durationSec: duration,
    };
  } finally {
    cleanup();
  }
}
