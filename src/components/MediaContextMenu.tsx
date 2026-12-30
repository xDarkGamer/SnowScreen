import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Download,
  Gauge,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { MediaItem, SelectionTarget, ShapeItem } from '../types/canvas';
import { savePngDataUrl } from '../utils/exportUtils';
import type { SelectionBounds } from './SnowCanvas';

export interface ActiveBgRemovalState {
  itemId: string;
  stage: string;
  percent: number;
}

interface MediaContextMenuProps {
  selection: SelectionTarget;
  bounds: SelectionBounds | null;
  mediaItems: MediaItem[];
  shapes: ShapeItem[];
  isClickThrough: boolean;
  bgRemovalState: ActiveBgRemovalState | null;
  onRemoveBackground: (itemId: string) => void;
  onBeginHistorySnapshot: () => void;
  onUpdateMediaItem: (id: string, patch: Partial<MediaItem>, recordHistory?: boolean) => void;
  onUpdateShape: (id: string, patch: Partial<ShapeItem>, recordHistory?: boolean) => void;
  onReorderMedia: (id: string, dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onDelete: () => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const SPEED_PRESETS = [0.5, 1, 2, 3];

export function MediaContextMenu({
  selection,
  bounds,
  mediaItems,
  shapes,
  isClickThrough,
  bgRemovalState,
  onRemoveBackground,
  onBeginHistorySnapshot,
  onUpdateMediaItem,
  onUpdateShape,
  onReorderMedia,
  onDelete,
  onToast,
}: MediaContextMenuProps) {
  if (!selection || !bounds || isClickThrough) return null;

  const selectedMedia =
    selection.kind === 'media'
      ? mediaItems.find((item) => item.id === selection.id) ?? null
      : null;

  const selectedShape =
    selection.kind === 'shape'
      ? shapes.find((shape) => shape.id === selection.id) ?? null
      : null;

  if (!selectedMedia && !selectedShape) return null;

  const barApproxWidth = selectedShape ? 240 : 410;
  const barApproxHeight = selectedMedia?.kind === 'gif' ? 92 : selectedMedia ? 86 : 48;
  const preferTop = bounds.y - barApproxHeight - 16;
  const top =
    preferTop >= 12
      ? preferTop
      : Math.min(Math.max(12, window.innerHeight - barApproxHeight - 14), bounds.y + bounds.height + 16);

  const halfW = Math.min(barApproxWidth / 2, Math.max(110, (window.innerWidth - 24) / 2));
  const centerX = bounds.x + bounds.width / 2;
  const clampedLeft = Math.max(halfW + 12, Math.min(Math.max(halfW + 12, window.innerWidth - halfW - 12), centerX));

  const handleDownloadPng = async () => {
    if (!selectedMedia || selectedMedia.kind !== 'image') return;
    const baseName = selectedMedia.name.replace(/\.[^.]+$/, '') || 'snowscreen-gorsel';
    const suffix = selectedMedia.bgRemoved ? '-seffaf.png' : '.png';
    try {
      const res = await savePngDataUrl(selectedMedia.dataUrl, `${baseName}${suffix}`);
      if (!res.canceled) {
        onToast(res.message, res.ok ? 'success' : 'error');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PNG kaydedilemedi.', 'error');
    }
  };

  const isBusy = bgRemovalState?.itemId === selectedMedia?.id;
  const anyBgBusy = bgRemovalState !== null;

  return (
    <div
      data-snow-ui="true"
      className="snow-panel-elevated fixed z-30 flex max-w-[calc(100vw-24px)] flex-col gap-2 rounded-2xl px-3 py-2.5 text-xs"
      style={{
        left: `${clampedLeft}px`,
        top: `${Math.max(12, top)}px`,
        transform: 'translateX(-50%)',
        minWidth: selectedShape ? '230px' : 'min(390px, calc(100vw - 24px))',
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* IMAGE CONTROLS */}
      {selectedMedia?.kind === 'image' && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={anyBgBusy}
              onClick={() => onRemoveBackground(selectedMedia.id)}
              className="snow-btn-active flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-semibold transition disabled:opacity-75"
              title="Yerel WASM/ONNX ile arka planı şeffaf PNG'ye dönüştür"
            >
              {isBusy && bgRemovalState ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {bgRemovalState.stage}
                    {bgRemovalState.percent > 0 ? ` %${bgRemovalState.percent}` : '...'}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Arka Planı Temizle (PNG)</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleDownloadPng}
              className="snow-btn flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-medium"
              style={{ background: 'var(--snow-surface-subtle)' }}
              title="Görseli şeffaf PNG olarak bilgisayara kaydet"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PNG İndir</span>
            </button>

            <button
              type="button"
              onClick={onDelete}
              className="snow-btn snow-btn-danger ml-auto rounded-xl p-1.5"
              title="Sil (Delete)"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-3 pt-0.5">
            <label className="flex flex-1 items-center gap-2">
              <span className="text-[11px]" style={{ color: 'var(--snow-text-muted)' }}>
                Opaklık
              </span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={selectedMedia.opacity}
                onPointerDown={onBeginHistorySnapshot}
                onChange={(e) =>
                  onUpdateMediaItem(selectedMedia.id, { opacity: Number(e.target.value) }, false)
                }
                className="snow-slider flex-1"
              />
              <span className="w-8 text-right font-mono text-[11px]">
                {Math.round(selectedMedia.opacity * 100)}%
              </span>
            </label>

            <div className="snow-divider h-4 w-px" />

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'front')}
                className="snow-btn rounded-lg p-1"
                title="En Öne Getir"
              >
                <ArrowUpToLine className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'forward')}
                className="snow-btn rounded-lg p-1"
                title="Bir Öne Getir"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'backward')}
                className="snow-btn rounded-lg p-1"
                title="Bir Arkaya Gönder"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'back')}
                className="snow-btn rounded-lg p-1"
                title="En Arkaya Gönder"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* GIF CONTROLS */}
      {selectedMedia?.kind === 'gif' && (
        <>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateMediaItem(selectedMedia.id, { isPlaying: !selectedMedia.isPlaying }, true)
              }
              className="snow-btn-active flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-semibold"
              title={selectedMedia.isPlaying ? 'Duraklat' : 'Oynat'}
            >
              {selectedMedia.isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Duraklat</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Oynat</span>
                </>
              )}
            </button>

            <div className="flex flex-1 items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--snow-accent)' }} />
              <input
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={selectedMedia.speed}
                onPointerDown={onBeginHistorySnapshot}
                onChange={(e) =>
                  onUpdateMediaItem(selectedMedia.id, { speed: Number(e.target.value) }, false)
                }
                className="snow-slider flex-1"
                title="GIF Oynatma Hızı (0.25x - 4.0x)"
              />
              <span
                className="w-11 rounded-md px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold"
                style={{ background: 'var(--snow-accent-soft)', color: 'var(--snow-accent)' }}
              >
                {selectedMedia.speed.toFixed(2)}x
              </span>
            </div>

            <button
              type="button"
              onClick={onDelete}
              className="snow-btn snow-btn-danger rounded-xl p-1.5"
              title="Sil (Delete)"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1">
              {SPEED_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateMediaItem(selectedMedia.id, { speed: preset }, true)}
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                    Math.abs(selectedMedia.speed - preset) < 0.03 ? 'snow-btn-active' : 'snow-btn'
                  }`}
                  style={
                    Math.abs(selectedMedia.speed - preset) >= 0.03
                      ? { background: 'var(--snow-surface-subtle)' }
                      : undefined
                  }
                >
                  {preset}x
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5">
              <span className="text-[11px]" style={{ color: 'var(--snow-text-muted)' }}>
                Opaklık
              </span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={selectedMedia.opacity}
                onPointerDown={onBeginHistorySnapshot}
                onChange={(e) =>
                  onUpdateMediaItem(selectedMedia.id, { opacity: Number(e.target.value) }, false)
                }
                className="snow-slider w-14"
              />
            </label>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'front')}
                className="snow-btn rounded-lg p-1"
                title="En Öne Getir"
              >
                <ArrowUpToLine className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'forward')}
                className="snow-btn rounded-lg p-1"
                title="Bir Öne Getir"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'backward')}
                className="snow-btn rounded-lg p-1"
                title="Bir Arkaya Gönder"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReorderMedia(selectedMedia.id, 'back')}
                className="snow-btn rounded-lg p-1"
                title="En Arkaya Gönder"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* SHAPE CONTROLS */}
      {selectedShape && (
        <div className="flex items-center gap-2.5">
          <label className="flex flex-1 items-center gap-2">
            <span className="text-[11px]" style={{ color: 'var(--snow-text-muted)' }}>
              Opaklık
            </span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={selectedShape.opacity}
              onPointerDown={onBeginHistorySnapshot}
              onChange={(e) =>
                onUpdateShape(selectedShape.id, { opacity: Number(e.target.value) }, false)
              }
              className="snow-slider flex-1"
            />
            <span className="w-8 text-right font-mono text-[11px]">
              {Math.round(selectedShape.opacity * 100)}%
            </span>
          </label>
          <button
            type="button"
            onClick={onDelete}
            className="snow-btn snow-btn-danger rounded-xl p-1.5"
            title="Şekli Sil (Delete)"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
