/**
 * Photo preparation for AI meal estimates.
 *
 * - Decodes with createImageBitmap (EXIF orientation applied), falling back to an <img> element.
 * - Downscales so the long edge is at most 1280 px and re-encodes as JPEG (q 0.82). Because the pixels are
 *   redrawn on a canvas, EXIF/GPS metadata is stripped by construction and iPhone HEIC becomes plain JPEG.
 * - Photos only ever live in memory (Blob + object URL). They are NEVER written to localStorage / IndexedDB.
 */

export const MAX_EDGE = 1280;
export const JPEG_QUALITY = 0.82;
/** Refuse absurdly large inputs before decoding (the browser would struggle, and it is surely not a meal photo). */
export const MAX_INPUT_BYTES = 60 * 1024 * 1024;

export interface PreparedImage {
  blob: Blob;
  /** Base64 of the JPEG, WITHOUT the "data:" prefix (what the API expects). */
  dataBase64: string;
  mimeType: 'image/jpeg';
  /** Object URL for an <img>. Release it with revokePreview() when done. */
  previewUrl: string;
  width: number;
  height: number;
}

export type ImageErrorCode = 'not_image' | 'too_large' | 'decode_failed' | 'encode_failed';

export class ImageError extends Error {
  constructor(public code: ImageErrorCode, message: string) { super(message); this.name = 'ImageError'; }
}

/** Largest size with the same aspect ratio whose long edge is <= max (never upscales). */
export function fitWithin(width: number, height: number, max = MAX_EDGE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max || long <= 0) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const scale = max / long;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Strip a "data:...;base64," prefix if present. */
export function stripDataUrlPrefix(dataUrl: string): string {
  const i = dataUrl.indexOf('base64,');
  return i >= 0 ? dataUrl.slice(i + 'base64,'.length) : dataUrl;
}

interface Decoded { source: CanvasImageSource; width: number; height: number; close: () => void }

async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close?.() };
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    const loaded = new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('img decode failed'));
    });
    img.src = url;
    await loaded;
    if (typeof img.decode === 'function') { try { await img.decode(); } catch { /* already loaded */ } }
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('empty image');
    return { source: img, width: w, height: h, close: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))), 'image/jpeg', quality);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.onload = () => resolve(stripDataUrlPrefix(String(reader.result)));
    reader.readAsDataURL(blob);
  });
}

/** Turn a camera / library file into a small, metadata-free JPEG ready to send to the server. */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const looksImage = file.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp|gif|bmp)$/i.test(file.name);
  if (!looksImage) throw new ImageError('not_image', "That file doesn't look like a photo. Please choose an image.");
  if (file.size > MAX_INPUT_BYTES) throw new ImageError('too_large', 'That photo is very large. Please choose a smaller one.');

  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new ImageError('decode_failed', "I couldn't open that photo. Try taking it again, or choose a different one.");
  }

  try {
    const { width, height } = fitWithin(decoded.width, decoded.height, MAX_EDGE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.fillStyle = '#ffffff'; // JPEG has no alpha: flatten transparent PNGs onto white
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);

    const blob = await canvasToBlob(canvas, JPEG_QUALITY);
    canvas.width = 0; // release the pixel buffer early (iOS Safari is stingy with canvas memory)
    canvas.height = 0;
    const dataBase64 = await blobToBase64(blob);
    return { blob, dataBase64, mimeType: 'image/jpeg', previewUrl: URL.createObjectURL(blob), width, height };
  } catch {
    throw new ImageError('encode_failed', "I couldn't prepare that photo. Please try another one.");
  } finally {
    decoded.close();
  }
}

/** Release the object URL of a prepared image (call on unmount / when replacing or discarding the photo). */
export function revokePreview(img: Pick<PreparedImage, 'previewUrl'> | null | undefined): void {
  if (img?.previewUrl) { try { URL.revokeObjectURL(img.previewUrl); } catch { /* ignore */ } }
}
