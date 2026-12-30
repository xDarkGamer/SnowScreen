import { removeBackground, type Config } from '@imgly/background-removal';

export interface BgRemovalProgress {
  stage: string;
  percent: number;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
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

/**
 * Removes image background 100% locally via @imgly/background-removal (WASM/ONNX)
 * and returns a transparent PNG data URL.
 */
export async function removeImageBackgroundLocal(
  sourceDataUrl: string,
  onProgress?: (progress: BgRemovalProgress) => void,
): Promise<string> {
  const inputBlob = dataUrlToBlob(sourceDataUrl);

  const config: Config = {
    model: 'isnet_fp16',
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

  const resultBlob = await removeBackground(inputBlob, config);
  return blobToDataUrl(resultBlob);
}
