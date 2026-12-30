import { useState } from 'react';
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
import { removeImageBackgroundLocal, type BgRemovalProgress } from '../utils/bgRemoval';
import { savePngDataUrl } from '../utils/exportUtils';
import type { SelectionBounds } from './SnowCanvas';

interface MediaContextMenuProps {
  selection: SelectionTarget;
  bounds: SelectionBounds | null;
  mediaItems: MediaItem[];
  shapes: ShapeItem[];
  isClickThrough: boolean;
  onUpdateMediaItem: (id: string, patch: Partial<MediaItem>, recordHistory?: boolean) => void;
  onUpdateShape: (id: string, patch: Partial<ShapeItem>, recordHistory?: boolean) => void;
  onReorderMedia: (id: string, dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onDelete: () => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  onUiHoverChange: (hovering: boolean) => void;
}

const SPEED_PRESETS = [0.5, 1, 2, 3];

export function MediaContextMenu({
  selection,
  bounds,
  mediaItems,
  shapes,
  isClickThrough,
  onUpdateMediaItem,
  onUpdateShape,
  onReorderMedia,
  onDelete,
  onToast,
  onUiHoverChange,
}: MediaContextMenuProps) {
  const [bgProgress, setBgProgress] = useState<BgRemovalProgress | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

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

  // Position floating action bar cleanly above selection (or below if near top edge)
  const barApproxHeight = selectedMedia?.kind === 'gif' ? 92 : 84;
  const preferTop = bounds.y - barApproxHeight - 16;
  const top =
    preferTop >= 12
      ? preferTop
      : Math.min(window.innerHeight - barApproxHeight - 14, bounds.y + bounds.height + 16);
  const centerX = bounds.x + bounds.width / 2;
  const clampedLeft = Math.max(210, Math.min(window.innerWidth - 210, centerX));

  const handleRemoveBg = async () => {
    if (!selectedMedia || selectedMedia.kind !== 'image' || removingId) return;
    setRemovingId(selectedMedia.id);
    setBgProgress({ stage: 'Başlatılıyor', percent: 5 });

    try {
      const transparentPng = await removeImageBackgroundLocal(selectedMedia.dataUrl, (p) => {
        setBgProgress(p);
      });
      onUpdateMediaItem(
        selectedMedia.id,
        {
          dataUrl: transparentPng,
          bgRemoved: true,
        },
        true,
      );
      onToast('Arka plan başarıyla temizlendi (Şeffaf PNG)!', 'success');
    } catch (err) {
      console.error('[SnowScreen] Background removal failed:', err);
      onToast(
        `Arka plan temizlenemedi: ${err instanceof Error ? err.message : 'Bilinmeyen hata'}`,
        'error',
      );
    } finally {
      setRemovingId(null);
      setBgProgress(null);
    }
  };

  const handleDownloadPng = async () => {
    if (!selectedMedia || selectedMedia.kind !== 'image') return;
    const baseName = selectedMedia.name.replace(/\.[^.]+$/, '') || 'snowscreen-gorsel';
    const suffix = selectedMedia.bgRemoved ? '-seffaf.png' : '.png';
    const res = await savePngDataUrl(selectedMedia.dataUrl, `${baseName}${suffix}`);
    if (!res.canceled) {
      onToast(res.message, res.ok ? 'success' : 'error');
    }
  };

  const isBusy = removingId === selectedMedia?.id;

  return (
    <div
      className="snow-panel-elevated fixed z-30 flex flex-col gap-2 rounded-2xl px-3 py-2.5 text-xs"
      style={{
        left: `${clampedLeft}px`,
        top: `${Math.max(12, top)}px`,
        transform: 'translateX(-50%)',
        minWidth: selectedShape ? '230px' : '380px',
      }}
      onMouseEnter={() => onUiHoverChange(true)}
      onMouseLeave={() => onUiHoverChange(false)}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* IMAGE CONTROLS */}
      {selectedMedia?.kind === 'image' && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleRemoveBg}
              className="snow-btn-active flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-semibold transition disabled:opacity-75"
              title="Yerel WASM/ONNX ile arka planı şeffaf PNG'ye dönüştür"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {bgProgress?.stage ?? 'İşleniyor'}
                    {bgProgress && bgProgress.percent > 0 ? ` %${bgProgress.percent}` : '...'}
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

          <div className="flex items-center justify-between gap-2 pt-0.5">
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
                onChange={(e) =>
                  onUpdateMediaItem(selectedMedia.id, { opacity: Number(e.target.value) }, false)
                }
                className="snow-slider w-16"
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
