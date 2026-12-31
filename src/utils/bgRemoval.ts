import { removeBackground, type Config } from '@imgly/background-removal';

export interface BgRemovalProgress {
  stage: string;
  percent: number;
}

const MAX_INFERENCE_DIM = 1280;

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Geçersiz görsel verisi (base64 bulunamadı).');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1).trim();
  if (!base64 || !header.includes(';base64')) {
    throw new Error('Görsel verisi base64 formatında değil.');
  }
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('PNG verisi okunamadı.'));
      }
    };
    reader.onerror = () => reject(new Error('PNG dönüştürme hatası.'));
    reader.readAsDataURL(blob);
  });
}

async function rasterizeSvgBlobToPng(blob: Blob): Promise<Blob> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('SVG görseli yüklenemedi.'));
      el.src = objectUrl;
    });
    const rawW = img.naturalWidth || img.width || 512;
    const rawH = img.naturalHeight || img.height || 512;
    const ratio =
      rawW > MAX_INFERENCE_DIM || rawH > MAX_INFERENCE_DIM
        ? Math.min(MAX_INFERENCE_DIM / rawW, MAX_INFERENCE_DIM / rawH)
        : 1;
    const nextW = Math.max(1, Math.round(rawW * ratio));
    const nextH = Math.max(1, Math.round(rawH * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = nextW;
    canvas.height = nextH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob;
    ctx.drawImage(img, 0, 0, nextW, nextH);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((out) => resolve(out), 'image/png'),
    );
    canvas.width = 0;
    canvas.height = 0;
    return pngBlob ?? blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function downscaleBlobIfNeeded(blob: Blob): Promise<Blob> {
  try {
    if (blob.type === 'image/svg+xml') {
      return await rasterizeSvgBlobToPng(blob);
    }
    const bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;
    if (width <= MAX_INFERENCE_DIM && height <= MAX_INFERENCE_DIM) {
      bitmap.close();
      return blob;
    }

    const ratio = Math.min(MAX_INFERENCE_DIM / width, MAX_INFERENCE_DIM / height);
    const nextW = Math.max(1, Math.round(width * ratio));
    const nextH = Math.max(1, Math.round(height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = nextW;
    canvas.height = nextH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return blob;
    }
    ctx.drawImage(bitmap, 0, 0, nextW, nextH);
    bitmap.close();

    const resized = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((out) => resolve(out), 'image/png'),
    );
    canvas.width = 0;
    canvas.height = 0;
    return resized ?? blob;
  } catch {
    return blob;
  }
}

/**
 * Removes image background locally via @imgly/background-removal (WASM/ONNX)
 * using the lighter quantized isnet_quint8 model and input downscaling
 * to minimize RAM footprint.
 */
export async function removeImageBackgroundLocal(
  sourceDataUrl: string,
  onProgress?: (progress: BgRemovalProgress) => void,
): Promise<string> {
  const rawBlob = dataUrlToBlob(sourceDataUrl);
  const inputBlob = await downscaleBlobIfNeeded(rawBlob);

  const config: Config = {
    model: 'isnet_quint8',
    fetchArgs: { cache: 'force-cache' },
    output: {
      format: 'image/png',
      quality: 1,
    },
    progress: (key, current, total) => {
      if (!onProgress) return;
      const ratio = total > 0 ? Math.min(1, current / total) : 0;
      const stage = key.includes('fetch')
        ? 'Model yükleniyor'
        : key.includes('compute')
          ? 'Arka plan siliniyor'
          : 'İşleniyor';
      onProgress({
        stage,
        percent: Math.round(ratio * 100),
      });
    },
  };

  try {
    const resultBlob = await removeBackground(inputBlob, config);
    return await blobToDataUrl(resultBlob);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (/fetch|network|failed to load|err_internet|offline|enotfound|timeout/i.test(rawMsg)) {
      throw new Error(
        'Model indirilemedi. İlk kullanımda internet bağlantısı gerekir; indirildikten sonra çevrimdışı önbellekten çalışır.',
      );
    }
    throw err instanceof Error ? err : new Error(rawMsg || 'Arka plan temizlenemedi.');
  }
}
