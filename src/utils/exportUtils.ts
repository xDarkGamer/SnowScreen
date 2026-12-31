import type Konva from 'konva';
import type {
  CanvasDocument,
  MediaItem,
  ShapeItem,
  SnowProjectFile,
  StepStampItem,
  StrokeItem,
  TextItem,
} from '../types/canvas';
import { desktopBridge } from './desktopBridge';

const VALID_STROKE_TOOLS = new Set<StrokeItem['tool']>([
  'pen',
  'highlighter',
  'neon',
  'calligraphy',
  'dashed',
  'rainbow',
  'eraser',
]);
const VALID_SHAPE_TYPES = new Set<ShapeItem['type']>(['arrow', 'rect', 'circle', 'line']);

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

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

async function ensurePngDataUrl(dataUrl: string): Promise<string> {
  if (/^data:image\/png[;,]/i.test(dataUrl)) {
    return dataUrl;
  }
  const img = await loadHtmlImage(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  if (canvas.width === 0 || canvas.height === 0) {
    throw new Error('Görsel PNG formatına dönüştürülemedi.');
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('PNG dönüştürme tuvali oluşturulamadı.');
  }
  ctx.drawImage(img, 0, 0);
  const result = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return result;
}

/**
 * Exports a Konva stage to a crisp transparent PNG data URL (capped at 1.5x pixel ratio for RAM efficiency).
 */
export function exportStageToPngDataUrl(stage: Konva.Stage): string {
  return stage.toDataURL({
    mimeType: 'image/png',
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
  });
}

/**
 * Saves any image data URL as genuine PNG bytes via Tauri native dialog (or browser download fallback).
 */
export async function savePngDataUrl(
  dataUrl: string,
  defaultFileName = `snowscreen-${timestampSuffix()}.png`,
): Promise<{ ok: boolean; canceled?: boolean; message: string }> {
  const pngDataUrl = await ensurePngDataUrl(dataUrl);

  if (desktopBridge.isNative()) {
    const res = await desktopBridge.saveFile({
      defaultFileName,
      filters: [{ name: 'PNG Görsel', extensions: ['png'] }],
      content: pngDataUrl,
      encoding: 'base64-data-url',
    });
    if (res.canceled) return { ok: false, canceled: true, message: 'Kaydetme iptal edildi.' };
    if (res.error) return { ok: false, message: `Hata: ${res.error}` };
    return { ok: true, message: 'PNG başarıyla kaydedildi!' };
  }

  triggerBrowserDownload(pngDataUrl, defaultFileName);
  return { ok: true, message: 'PNG indirildi!' };
}

/**
 * Captures the underlying desktop via native Win32 BitBlt capture and composites
 * the SnowScreen transparent canvas on top into a single PNG.
 */
export async function saveFullDesktopScreenshot(
  overlayDataUrl: string,
): Promise<{ ok: boolean; canceled?: boolean; message: string }> {
  if (!desktopBridge.isNative()) {
    return savePngDataUrl(overlayDataUrl, `snowscreen-ekran-${timestampSuffix()}.png`);
  }

  const capture = await desktopBridge.captureDesktop();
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

  if (desktopImg.naturalWidth <= 0 || desktopImg.naturalHeight <= 0) {
    return {
      ok: false,
      message: 'Yakalanan masaüstü görüntüsü boş veya geçersiz.',
    };
  }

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
  composite.width = 0;
  composite.height = 0;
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

  if (desktopBridge.isNative()) {
    const res = await desktopBridge.saveFile({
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

function sanitizeStroke(raw: unknown): StrokeItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== 'string' || !s.id) return null;
  if (!VALID_STROKE_TOOLS.has(s.tool as StrokeItem['tool'])) return null;
  if (!Array.isArray(s.points) || s.points.length < 2) return null;

  const points: number[] = [];
  for (const pt of s.points) {
    if (typeof pt !== 'number' || !Number.isFinite(pt)) return null;
    points.push(pt);
  }
  if (points.length % 2 !== 0) {
    points.pop();
  }
  if (points.length < 2) return null;

  let widths: number[] | undefined;
  if (Array.isArray(s.widths)) {
    const cleanWidths: number[] = [];
    for (const w of s.widths) {
      if (typeof w === 'number' && Number.isFinite(w)) {
        cleanWidths.push(clamp(w, 0.5, 160));
      }
    }
    if (cleanWidths.length > 0) {
      widths = cleanWidths;
    }
  }

  return {
    id: s.id,
    tool: s.tool as StrokeItem['tool'],
    points,
    widths,
    color: typeof s.color === 'string' && s.color ? s.color : '#0ea5e9',
    strokeWidth: clamp(finiteOr(s.strokeWidth, 5), 1, 160),
    opacity: clamp(finiteOr(s.opacity, 1), 0.1, 1),
  };
}

function sanitizeShape(raw: unknown): ShapeItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== 'string' || !s.id) return null;
  if (!VALID_SHAPE_TYPES.has(s.type as ShapeItem['type'])) return null;

  return {
    id: s.id,
    type: s.type as ShapeItem['type'],
    x: finiteOr(s.x, 0),
    y: finiteOr(s.y, 0),
    width: Math.max(0, finiteOr(s.width, 0)),
    height: Math.max(0, finiteOr(s.height, 0)),
    endX: s.endX !== undefined ? finiteOr(s.endX, 0) : undefined,
    endY: s.endY !== undefined ? finiteOr(s.endY, 0) : undefined,
    rotation: finiteOr(s.rotation, 0),
    scaleX: finiteOr(s.scaleX, 1) || 1,
    scaleY: finiteOr(s.scaleY, 1) || 1,
    color: typeof s.color === 'string' && s.color ? s.color : '#0ea5e9',
    strokeWidth: clamp(finiteOr(s.strokeWidth, 5), 1, 160),
    opacity: clamp(finiteOr(s.opacity, 1), 0.1, 1),
    presetId: typeof s.presetId === 'string' ? s.presetId : undefined,
  };
}

function sanitizeMediaItem(raw: unknown): MediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.id !== 'string' || !m.id) return null;
  if (typeof m.dataUrl !== 'string' || !m.dataUrl.startsWith('data:image/')) return null;

  const base = {
    id: m.id,
    name: typeof m.name === 'string' && m.name ? m.name : 'medya',
    dataUrl: m.dataUrl,
    x: finiteOr(m.x, 40),
    y: finiteOr(m.y, 40),
    width: Math.max(16, finiteOr(m.width, 200)),
    height: Math.max(16, finiteOr(m.height, 200)),
    rotation: finiteOr(m.rotation, 0),
    scaleX: finiteOr(m.scaleX, 1) || 1,
    scaleY: finiteOr(m.scaleY, 1) || 1,
    opacity: clamp(finiteOr(m.opacity, 1), 0.1, 1),
    presetId: typeof m.presetId === 'string' ? m.presetId : undefined,
  };

  if (m.kind === 'gif') {
    return {
      ...base,
      kind: 'gif',
      speed: clamp(finiteOr(m.speed, 1), 0.25, 4),
      isPlaying: typeof m.isPlaying === 'boolean' ? m.isPlaying : true,
    };
  }

  if (m.kind === 'image') {
    return {
      ...base,
      kind: 'image',
      bgRemoved: Boolean(m.bgRemoved),
    };
  }

  return null;
}

function sanitizeTextItem(raw: unknown): TextItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  if (typeof t.id !== 'string' || !t.id) return null;
  if (typeof t.text !== 'string' || !t.text.trim()) return null;

  return {
    id: t.id,
    text: t.text.slice(0, 500),
    x: finiteOr(t.x, 40),
    y: finiteOr(t.y, 40),
    fontSize: clamp(finiteOr(t.fontSize, 28), 12, 144),
    color: typeof t.color === 'string' && t.color ? t.color : '#0ea5e9',
    rotation: finiteOr(t.rotation, 0),
    scaleX: finiteOr(t.scaleX, 1) || 1,
    scaleY: finiteOr(t.scaleY, 1) || 1,
    opacity: clamp(finiteOr(t.opacity, 1), 0.1, 1),
    presetId: typeof t.presetId === 'string' ? t.presetId : undefined,
  };
}

function sanitizeStepItem(raw: unknown): StepStampItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const st = raw as Record<string, unknown>;
  if (typeof st.id !== 'string' || !st.id) return null;

  return {
    id: st.id,
    number: Math.max(1, Math.round(finiteOr(st.number, 1))),
    x: finiteOr(st.x, 40),
    y: finiteOr(st.y, 40),
    radius: clamp(finiteOr(st.radius, 18), 12, 48),
    color: typeof st.color === 'string' && st.color ? st.color : '#0ea5e9',
    opacity: clamp(finiteOr(st.opacity, 1), 0.1, 1),
    presetId: typeof st.presetId === 'string' ? st.presetId : undefined,
  };
}

/**
 * Validates, sanitizes, and parses a .snow JSON string into a CanvasDocument.
 * Backwards compatible with v1/v2.0.0 files missing texts/steps arrays.
 */
export function parseSnowProjectJson(rawJson: string): CanvasDocument {
  let parsed: Partial<SnowProjectFile>;
  try {
    parsed = JSON.parse(rawJson) as Partial<SnowProjectFile>;
  } catch {
    throw new Error('Proje dosyası bozuk veya geçersiz JSON içeriyor.');
  }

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

  const rawDoc = parsed.document as unknown as Record<string, unknown>;

  return {
    strokes: parsed.document.strokes
      .map(sanitizeStroke)
      .filter((item): item is StrokeItem => item !== null),
    shapes: parsed.document.shapes
      .map(sanitizeShape)
      .filter((item): item is ShapeItem => item !== null),
    mediaItems: parsed.document.mediaItems
      .map(sanitizeMediaItem)
      .filter((item): item is MediaItem => item !== null),
    texts: Array.isArray(rawDoc.texts)
      ? rawDoc.texts
          .map(sanitizeTextItem)
          .filter((item): item is TextItem => item !== null)
      : [],
    steps: Array.isArray(rawDoc.steps)
      ? rawDoc.steps
          .map(sanitizeStepItem)
          .filter((item): item is StepStampItem => item !== null)
      : [],
  };
}
