import type Konva from 'konva';
import type { CanvasDocument, SnowProjectFile } from '../types/canvas';

function timestampSuffix(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function triggerBrowserDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
    img.src = src;
  });
}

/**
 * Exports a Konva stage to a high-DPI transparent PNG data URL.
 */
export function exportStageToPngDataUrl(stage: Konva.Stage): string {
  return stage.toDataURL({
    mimeType: 'image/png',
    pixelRatio: window.devicePixelRatio || 1,
  });
}

/**
 * Saves any PNG data URL via Electron native dialog (or browser download fallback).
 */
export async function savePngDataUrl(
  dataUrl: string,
  defaultFileName = `snowscreen-${timestampSuffix()}.png`,
): Promise<{ ok: boolean; canceled?: boolean; message: string }> {
  if (window.snowAPI) {
    const res = await window.snowAPI.saveFile({
      defaultFileName,
      filters: [{ name: 'PNG Görsel', extensions: ['png'] }],
      content: dataUrl,
      encoding: 'base64-data-url',
    });
    if (res.canceled) return { ok: false, canceled: true, message: 'Kaydetme iptal edildi.' };
    if (res.error) return { ok: false, message: `Hata: ${res.error}` };
    return { ok: true, message: 'PNG başarıyla kaydedildi!' };
  }

  triggerBrowserDownload(dataUrl, defaultFileName);
  return { ok: true, message: 'PNG indirildi!' };
}

/**
 * Captures the underlying desktop via Electron desktopCapturer and composites
 * the SnowScreen transparent canvas on top into a single PNG.
 */
export async function saveFullDesktopScreenshot(
  overlayDataUrl: string,
): Promise<{ ok: boolean; canceled?: boolean; message: string }> {
  if (!window.snowAPI) {
    return savePngDataUrl(overlayDataUrl, `snowscreen-ekran-${timestampSuffix()}.png`);
  }

  const capture = await window.snowAPI.captureDesktop();
  if (!capture.ok || !capture.dataUrl) {
    return {
      ok: false,
      message: capture.error ?? 'Masaüstü görüntüsü yakalanamadı.',
    };
  }

  const [desktopImg, overlayImg] = await Promise.all([
    loadHtmlImage(capture.dataUrl),
    loadHtmlImage(overlayDataUrl),
  ]);

  const composite = document.createElement('canvas');
  composite.width = desktopImg.naturalWidth;
  composite.height = desktopImg.naturalHeight;
  const ctx = composite.getContext('2d');
  if (!ctx) {
    return { ok: false, message: 'Birleştirme tuvali oluşturulamadı.' };
  }

  ctx.drawImage(desktopImg, 0, 0, composite.width, composite.height);
  ctx.drawImage(overlayImg, 0, 0, composite.width, composite.height);

  const mergedDataUrl = composite.toDataURL('image/png');
  return savePngDataUrl(mergedDataUrl, `snowscreen-tam-ekran-${timestampSuffix()}.png`);
}

/**
 * Exports the entire SnowScreen canvas document as a .snow (JSON) file.
 */
export async function saveSnowProject(
  documentData: CanvasDocument,
): Promise<{ ok: boolean; canceled?: boolean; message: string }> {
  const project: SnowProjectFile = {
    version: 1,
    app: 'SnowScreen',
    savedAt: new Date().toISOString(),
    document: documentData,
  };

  const json = JSON.stringify(project, null, 2);
  const defaultFileName = `snowscreen-proje-${timestampSuffix()}.snow`;

  if (window.snowAPI) {
    const res = await window.snowAPI.saveFile({
      defaultFileName,
      filters: [{ name: 'SnowScreen Projesi (.snow)', extensions: ['snow'] }],
      content: json,
      encoding: 'utf8',
    });
    if (res.canceled) return { ok: false, canceled: true, message: 'Kaydetme iptal edildi.' };
    if (res.error) return { ok: false, message: `Hata: ${res.error}` };
    return { ok: true, message: 'Proje (.snow) kaydedildi!' };
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  triggerBrowserDownload(url, defaultFileName);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, message: 'Proje (.snow) indirildi!' };
}

/**
 * Validates and parses a .snow JSON string into a CanvasDocument.
 */
export function parseSnowProjectJson(rawJson: string): CanvasDocument {
  const parsed = JSON.parse(rawJson) as Partial<SnowProjectFile>;
  if (
    !parsed ||
    parsed.app !== 'SnowScreen' ||
    !parsed.document ||
    !Array.isArray(parsed.document.strokes) ||
    !Array.isArray(parsed.document.shapes) ||
    !Array.isArray(parsed.document.mediaItems)
  ) {
    throw new Error('Geçersiz .snow proje dosyası.');
  }
  return {
    strokes: parsed.document.strokes,
    shapes: parsed.document.shapes,
    mediaItems: parsed.document.mediaItems,
  };
}
