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

const decodedGifCache = new Map<string, Promise<DecodedGif>>();

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Decodes a GIF data URL into pre-composited full-frame HTMLCanvasElements
 * with accurate handling of partial frame patches and GIF disposal methods (0, 1, 2, 3).
 */
export function decodeGifDataUrl(dataUrl: string): Promise<DecodedGif> {
  const cached = decodedGifCache.get(dataUrl);
  if (cached) return cached;

  const task = (async (): Promise<DecodedGif> => {
    const buffer = dataUrlToArrayBuffer(dataUrl);
    const parsed = parseGIF(buffer);
    const rawFrames: ParsedFrame[] = decompressFrames(parsed, true);

    if (rawFrames.length === 0) {
      throw new Error('GIF dosyasında oynatılabilir kare bulunamadı.');
    }

    const width = parsed.lsd.width || rawFrames[0].dims.width;
    const height = parsed.lsd.height || rawFrames[0].dims.height;

    const workCanvas = document.createElement('canvas');
    workCanvas.width = width;
    workCanvas.height = height;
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
        previousState = workCtx.getImageData(0, 0, width, height);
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

      // Snapshot the fully composited frame into its own canvas
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = width;
      frameCanvas.height = height;
      const frameCtx = frameCanvas.getContext('2d');
      if (frameCtx) {
        frameCtx.drawImage(workCanvas, 0, 0);
      }

      // Browsers treat 0ms or <20ms GIF frame delays as 100ms
      const rawDelay = typeof frame.delay === 'number' ? frame.delay : 100;
      const delayMs = rawDelay < 20 ? 100 : rawDelay;

      frames.push({ canvas: frameCanvas, delayMs });

      prevDisposal = frame.disposalType;
      prevDims = frame.dims;
    }

    return { width, height, frames };
  })();

  decodedGifCache.set(dataUrl, task);
  // Evict failed decodes so transient errors are never cached permanently
  task.catch(() => {
    if (decodedGifCache.get(dataUrl) === task) {
      decodedGifCache.delete(dataUrl);
    }
  });

  // Keep cache bounded so very large sessions don't leak memory
  if (decodedGifCache.size > 30) {
    const firstKey = decodedGifCache.keys().next().value;
    if (firstKey) decodedGifCache.delete(firstKey);
  }

  return task;
}
