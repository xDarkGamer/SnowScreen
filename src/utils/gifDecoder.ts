import { decompressFrames, parseGIF, type ParsedFrame } from 'gifuct-js';

export interface DecodedGifFrame {
  canvas: HTMLCanvasElement;
  delayMs: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  frames: DecodedGifFrame[];
}

const MAX_CACHE_ENTRIES = 10;
const MAX_FRAME_DIM = 480;

const decodedGifCache = new Map<string, Promise<DecodedGif>>();
const activeGifRefs = new Map<string, number>();

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function disposeDecodedGif(gif: DecodedGif): void {
  for (const frame of gif.frames) {
    frame.canvas.width = 0;
    frame.canvas.height = 0;
  }
}

export function retainGifDataUrl(dataUrl: string): void {
  activeGifRefs.set(dataUrl, (activeGifRefs.get(dataUrl) ?? 0) + 1);
}

export function releaseGifDataUrl(dataUrl: string): void {
  const next = (activeGifRefs.get(dataUrl) ?? 0) - 1;
  if (next > 0) {
    activeGifRefs.set(dataUrl, next);
    return;
  }
  activeGifRefs.delete(dataUrl);
  // If cache exceeded limit while this GIF was active, evict idle entries now
  evictIdleGifEntries();
}

function evictIdleGifEntries(): void {
  if (decodedGifCache.size <= MAX_CACHE_ENTRIES) return;
  for (const [key, entry] of Array.from(decodedGifCache.entries())) {
    if (decodedGifCache.size <= MAX_CACHE_ENTRIES) break;
    if ((activeGifRefs.get(key) ?? 0) > 0) continue;
    decodedGifCache.delete(key);
    entry.then(disposeDecodedGif).catch(() => {});
  }
}

/**
 * Decodes a GIF data URL into memory-bounded pre-composited HTMLCanvasElements
 * with accurate handling of partial frame patches and GIF disposal methods (0, 1, 2, 3).
 * Downscales frames exceeding 480px and releases evicted idle canvas bitmaps immediately.
 */
export function decodeGifDataUrl(dataUrl: string): Promise<DecodedGif> {
  const cached = decodedGifCache.get(dataUrl);
  if (cached) {
    // Refresh LRU order on cache hit
    decodedGifCache.delete(dataUrl);
    decodedGifCache.set(dataUrl, cached);
    return cached;
  }

  const task = (async (): Promise<DecodedGif> => {
    const buffer = dataUrlToArrayBuffer(dataUrl);
    const parsed = parseGIF(buffer);
    const rawFrames: ParsedFrame[] = decompressFrames(parsed, true);

    if (rawFrames.length === 0) {
      throw new Error('GIF dosyasında oynatılabilir kare bulunamadı.');
    }

    const srcWidth = parsed.lsd.width || rawFrames[0].dims.width;
    const srcHeight = parsed.lsd.height || rawFrames[0].dims.height;

    const scale =
      srcWidth > MAX_FRAME_DIM || srcHeight > MAX_FRAME_DIM
        ? Math.min(MAX_FRAME_DIM / srcWidth, MAX_FRAME_DIM / srcHeight)
        : 1;
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = srcWidth;
    workCanvas.height = srcHeight;
    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    if (!workCtx) {
      throw new Error('Canvas 2D bağlamı oluşturulamadı.');
    }

    const patchCanvas = document.createElement('canvas');
    const patchCtx = patchCanvas.getContext('2d');
    if (!patchCtx) {
      throw new Error('GIF yama tuvali oluşturulamadı.');
    }

    const frames: DecodedGifFrame[] = [];
    let previousState: ImageData | null = null;
    let prevDisposal = 0;
    let prevDims: ParsedFrame['dims'] | null = null;

    for (const frame of rawFrames) {
      // Apply previous frame's disposal rule before compositing the next frame
      if (prevDisposal === 2 && prevDims) {
        workCtx.clearRect(prevDims.left, prevDims.top, prevDims.width, prevDims.height);
      } else if (prevDisposal === 3 && previousState) {
        workCtx.putImageData(previousState, 0, 0);
      }

      if (frame.disposalType === 3) {
        previousState = workCtx.getImageData(0, 0, srcWidth, srcHeight);
      } else {
        previousState = null;
      }

      const { left, top, width: pw, height: ph } = frame.dims;
      if (pw > 0 && ph > 0 && frame.patch.length === pw * ph * 4) {
        if (patchCanvas.width !== pw || patchCanvas.height !== ph) {
          patchCanvas.width = pw;
          patchCanvas.height = ph;
        }
        const imageData = patchCtx.createImageData(pw, ph);
        imageData.data.set(frame.patch);
        patchCtx.putImageData(imageData, 0, 0);
        workCtx.drawImage(patchCanvas, left, top);
      }

      // Snapshot the composited frame (downscaled if oversized to save RAM)
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = targetWidth;
      frameCanvas.height = targetHeight;
      const frameCtx = frameCanvas.getContext('2d');
      if (frameCtx) {
        frameCtx.drawImage(workCanvas, 0, 0, targetWidth, targetHeight);
      }

      const rawDelay = typeof frame.delay === 'number' ? frame.delay : 100;
      const delayMs = rawDelay < 20 ? 100 : rawDelay;

      frames.push({ canvas: frameCanvas, delayMs });

      prevDisposal = frame.disposalType;
      prevDims = frame.dims;
    }

    // Release temporary working canvases immediately
    workCanvas.width = 0;
    workCanvas.height = 0;
    patchCanvas.width = 0;
    patchCanvas.height = 0;

    return { width: srcWidth, height: srcHeight, frames };
  })();

  decodedGifCache.set(dataUrl, task);
  task.catch(() => {
    if (decodedGifCache.get(dataUrl) === task) {
      decodedGifCache.delete(dataUrl);
    }
  });

  // Cap cache to 10 idle entries without disposing GIFs currently mounted on canvas
  evictIdleGifEntries();

  return task;
}
