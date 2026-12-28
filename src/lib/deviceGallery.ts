import { CapturedMedia } from '../types/camera';

interface DirectoryHandlePermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

export interface VoidDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc?: DirectoryHandlePermissionDescriptor) => Promise<PermissionState>;
  requestPermission?: (desc?: DirectoryHandlePermissionDescriptor) => Promise<PermissionState>;
}

const HANDLE_DB_NAME = 'voidcam_gallery_sync_v1';
const HANDLE_STORE = 'handles';
const ALBUM_KEY = 'album_folder';

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(HANDLE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDLE_STORE)) {
        db.createObjectStore(HANDLE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveAlbumHandle(handle: VoidDirectoryHandle | null): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE, 'readwrite');
    const store = tx.objectStore(HANDLE_STORE);
    if (handle) {
      store.put(handle, ALBUM_KEY);
    } else {
      store.delete(ALBUM_KEY);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadAlbumHandle(): Promise<VoidDirectoryHandle | null> {
  try {
    const db = await openHandleDb();
    return await new Promise<VoidDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(HANDLE_STORE, 'readonly');
      const req = tx.objectStore(HANDLE_STORE).get(ALBUM_KEY);
      req.onsuccess = () => resolve((req.result as VoidDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function isDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export async function getSavedAlbumFolderName(): Promise<string | null> {
  const handle = await loadAlbumHandle();
  return handle?.name || null;
}

export async function connectDeviceAlbumFolder(): Promise<{ name: string } | null> {
  if (!isDirectoryPickerSupported()) return null;
  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: {
        id?: string;
        mode?: 'read' | 'readwrite';
        startIn?: string;
      }) => Promise<VoidDirectoryHandle>;
    }
  ).showDirectoryPicker;
  const handle = await picker({
    id: 'voidcam-album',
    mode: 'readwrite',
    startIn: 'pictures',
  });
  await saveAlbumHandle(handle);
  return { name: handle.name || 'Voidcam' };
}

export async function disconnectDeviceAlbumFolder(): Promise<void> {
  await saveAlbumHandle(null);
}

function formatStamp(ts: number): string {
  const d = new Date(ts || Date.now());
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function getMediaExtension(mime?: string): string {
  const m = (mime || '').toLowerCase();
  if (m.includes('mp4')) return 'mp4';
  if (m.includes('quicktime') || m.includes('mov')) return 'mov';
  return 'webm';
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const header = parts[0];
    const mimeMatch = header.match(/data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

/**
 * Builds an Android / Google Photos compatible Motion Photo JPEG (MVIMG_*.jpg)
 * by injecting standard XMP MotionPhoto + Container:Directory APP1 metadata and
 * appending the raw MP4 video bytes after EOI.
 */
export async function buildMotionPhotoBlob(
  jpegBlob: Blob,
  videoBlob: Blob,
  presentationUs = 1_000_000
): Promise<Blob> {
  const jpegBuf = new Uint8Array(await jpegBlob.arrayBuffer());
  const videoBuf = new Uint8Array(await videoBlob.arrayBuffer());
  // Ensure valid JPEG SOI marker (0xFF 0xD8)
  if (jpegBuf.length < 4 || jpegBuf[0] !== 0xff || jpegBuf[1] !== 0xd8) {
    return videoBlob;
  }
  const offset = videoBuf.byteLength;
  const xmpXml = [
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about=""',
    ' xmlns:GCamera="http://ns.google.com/photos/1.0/camera/"',
    ' xmlns:Container="http://ns.google.com/photos/1.0/container/"',
    ' xmlns:Item="http://ns.google.com/photos/1.0/container/item/"',
    ' GCamera:MotionPhoto="1"',
    ' GCamera:MotionPhotoVersion="1"',
    ` GCamera:MotionPhotoPresentationTimestampUs="${Math.round(presentationUs)}"`,
    ' GCamera:MicroVideo="1"',
    ' GCamera:MicroVideoVersion="1"',
    ` GCamera:MicroVideoOffset="${offset}"`,
    ` GCamera:MicroVideoPresentationTimestampUs="${Math.round(presentationUs)}">`,
    '<Container:Directory><rdf:Seq>',
    '<rdf:li rdf:parseType="Resource">',
    '<Container:Item Item:Semantic="Primary" Item:Mime="image/jpeg"/>',
    '</rdf:li>',
    '<rdf:li rdf:parseType="Resource">',
    `<Container:Item Item:Semantic="MotionPhoto" Item:Mime="video/mp4" Item:Length="${offset}"/>`,
    '</rdf:li>',
    '</rdf:Seq></Container:Directory>',
    '</rdf:Description></rdf:RDF></x:xmpmeta>',
  ].join('');

  const encoder = new TextEncoder();
  const nsHeader = encoder.encode('http://ns.adobe.com/xap/1.0/\0');
  const xmpBytes = encoder.encode(xmpXml);
  const segPayloadLen = 2 + nsHeader.length + xmpBytes.length;

  // Insert APP1 XMP segment immediately after SOI (2 bytes)
  const app1 = new Uint8Array(4 + nsHeader.length + xmpBytes.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1[2] = (segPayloadLen >> 8) & 0xff;
  app1[3] = segPayloadLen & 0xff;
  app1.set(nsHeader, 4);
  app1.set(xmpBytes, 4 + nsHeader.length);

  return new Blob(
    [jpegBuf.slice(0, 2), app1, jpegBuf.slice(2), videoBuf],
    { type: 'image/jpeg' }
  );
}

async function writeBlobToFolder(
  handle: VoidDirectoryHandle,
  filename: string,
  blob: Blob
): Promise<boolean> {
  try {
    if (handle.queryPermission) {
      const state = await handle.queryPermission({ mode: 'readwrite' });
      if (state !== 'granted') {
        if (!handle.requestPermission) return false;
        const reqState = await handle.requestPermission({ mode: 'readwrite' });
        if (reqState !== 'granted') return false;
      }
    }
    const fileHandle = await handle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export interface GallerySaveResult {
  method: 'folder' | 'download' | 'none';
  folderName?: string;
}

/**
 * Exports captured Photo, Live Photo (cover JPEG + motion video), or Video
 * straight to the connected Voidcam album folder, or falls back to automatic
 * device download so Android Gallery / Google Photos indexes it immediately.
 */
export async function exportMediaToDeviceGallery(
  item: CapturedMedia
): Promise<GallerySaveResult> {
  const stamp = formatStamp(item.createdAt);
  const files: { filename: string; blob: Blob }[] = [];

  if (item.type === 'video' && item.videoBlob) {
    const ext = getMediaExtension(item.videoMimeType || item.videoBlob.type);
    const prefix =
      item.mode === 'slomo'
        ? 'Voidcam_SLOMO'
        : item.mode === 'waktu'
          ? 'Voidcam_TIMELAPSE'
          : item.mode === 'sinematik'
            ? 'Voidcam_CINEMA'
            : 'Voidcam_VIDEO';
    files.push({ filename: `${prefix}_${stamp}.${ext}`, blob: item.videoBlob });
  } else if (item.type === 'live') {
    const coverBlob = dataUrlToBlob(item.dataUrl);
    const liveMime = item.liveVideoMimeType || item.liveVideoBlob?.type || '';
    const isMp4 = liveMime.toLowerCase().includes('mp4');
    if (coverBlob && item.liveVideoBlob && isMp4) {
      // Save genuine Android Motion Photo (Google Photos / Gallery plays it when pressed!)
      const mvimg = await buildMotionPhotoBlob(
        coverBlob,
        item.liveVideoBlob,
        Math.round((item.liveDurationMs || 1500) * 500)
      );
      files.push({ filename: `MVIMG_${stamp}.jpg`, blob: mvimg });
      // Also save standalone MP4 clip so sharing on WhatsApp plays moving video/GIF
      files.push({ filename: `Voidcam_LIVE_${stamp}.mp4`, blob: item.liveVideoBlob });
    } else {
      if (coverBlob) {
        files.push({ filename: `Voidcam_LIVE_${stamp}.jpg`, blob: coverBlob });
      }
      if (item.liveVideoBlob) {
        const ext = getMediaExtension(liveMime);
        files.push({ filename: `Voidcam_LIVE_${stamp}.${ext}`, blob: item.liveVideoBlob });
      }
    }
  } else {
    const photoBlob = dataUrlToBlob(item.dataUrl);
    if (photoBlob) {
      files.push({ filename: `Voidcam_${stamp}.jpg`, blob: photoBlob });
    }
  }

  if (files.length === 0) return { method: 'none' };

  const folderHandle = await loadAlbumHandle();
  if (folderHandle) {
    let allOk = true;
    for (const f of files) {
      const ok = await writeBlobToFolder(folderHandle, f.filename, f.blob);
      if (!ok) {
        allOk = false;
        break;
      }
    }
    if (allOk) {
      return { method: 'folder', folderName: folderHandle.name };
    }
  }

  // Automatic download fallback so files enter device Downloads / Gallery automatically
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (i === 0) {
      triggerBlobDownload(f.blob, f.filename);
    } else {
      window.setTimeout(() => triggerBlobDownload(f.blob, f.filename), i * 320);
    }
  }
  return { method: 'download' };
}
