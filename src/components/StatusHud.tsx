import {
  Loader2,
  Minus,
  MousePointerClick,
  Move,
  PenTool,
  Plus,
  Presentation,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import type { BoardMode, ToastMessage } from '../types/canvas';
import type { ActiveBgRemovalState } from './MediaContextMenu';

interface StatusHudProps {
  isClickThrough: boolean;
  unlockedMediaId: string | null;
  spotlightEnabled: boolean;
  boardMode: BoardMode;
  toasts: ToastMessage[];
  bgRemovalState: ActiveBgRemovalState | null;
  onUndo: () => void;
  onDismissToast: (id: string) => void;
  onToggleMode: () => void;
  onLockUnlockedMedia: () => void;
  onDisableSpotlight: () => void;
  onAdjustSpotlightRadius: (delta: number) => void;
  onResetBoardMode: () => void;
}

const TONE_COLOR: Record<NonNullable<ToastMessage['tone']>, string> = {
  info: '#38bdf8',
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
};

export function StatusHud({
  isClickThrough,
  unlockedMediaId,
  spotlightEnabled,
  boardMode,
  toasts,
  bgRemovalState,
  onUndo,
  onDismissToast,
  onToggleMode,
  onLockUnlockedMedia,
  onDisableSpotlight,
  onAdjustSpotlightRadius,
  onResetBoardMode,
}: StatusHudProps) {
  return (
    <>
      {!isClickThrough && (
        <div
          className="pointer-events-none fixed inset-0 z-20"
          style={{
            boxShadow: 'inset 0 0 0 2px var(--snow-accent), inset 0 0 18px var(--snow-accent-soft)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Top-right mode badge + active state indicators */}
      <div
        data-snow-ui="true"
        className="fixed right-4 top-4 z-30 flex flex-col items-end gap-1.5"
      >
        <button
          type="button"
          onClick={onToggleMode}
          title={
            isClickThrough
              ? 'Çizim Moduna Geç (Ctrl+Shift+D)'
              : 'Geçiş Moduna Geç (Esc / Ctrl+Shift+D)'
          }
          className="snow-panel flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition hover:scale-[1.02]"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{
              background: isClickThrough ? '#f59e0b' : 'var(--snow-success)',
              boxShadow: isClickThrough
                ? '0 0 8px rgba(245, 158, 11, 0.7)'
                : '0 0 8px rgba(16, 185, 129, 0.7)',
            }}
          />
          {isClickThrough ? (
            <>
              <MousePointerClick className="h-3.5 w-3.5" style={{ color: '#f59e0b' }} />
              <span>Geçiş Modu</span>
              <kbd
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  background: 'var(--snow-surface-subtle)',
                  color: 'var(--snow-text-muted)',
                }}
              >
                Ctrl+Shift+D
              </kbd>
            </>
          ) : (
            <>
              <PenTool className="h-3.5 w-3.5" style={{ color: 'var(--snow-accent)' }} />
              <span>Çizim Modu</span>
              <kbd
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  background: 'var(--snow-surface-subtle)',
                  color: 'var(--snow-text-muted)',
                }}
              >
                Esc
              </kbd>
            </>
          )}
        </button>

        {isClickThrough && unlockedMediaId && (
          <button
            type="button"
            onClick={onLockUnlockedMedia}
            className="snow-panel-elevated flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition hover:scale-[1.02]"
            title="Kilitle (Esc veya tekrar çift tıkla)"
          >
            <Move className="h-3.5 w-3.5" style={{ color: '#f59e0b' }} />
            <span>Serbest Taşıma · Kilitle</span>
            <X className="h-3 w-3 opacity-70" />
          </button>
        )}

        {spotlightEnabled && (
          <div className="snow-panel-elevated flex items-center gap-1 rounded-full py-1 pl-3 pr-1.5 text-[11px] font-medium">
            <Sun className="h-3.5 w-3.5 shrink-0" style={{ color: '#facc15' }} />
            <span className="mr-0.5">Spot Işığı</span>
            <button
              type="button"
              onClick={() => onAdjustSpotlightRadius(-25)}
              className="snow-btn flex h-5 w-5 items-center justify-center rounded-full"
              title="Spot çapını küçült"
              aria-label="Spot çapını küçült"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onAdjustSpotlightRadius(25)}
              className="snow-btn flex h-5 w-5 items-center justify-center rounded-full"
              title="Spot çapını büyüt"
              aria-label="Spot çapını büyüt"
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onDisableSpotlight}
              className="snow-btn snow-btn-danger flex h-5 w-5 items-center justify-center rounded-full"
              title="Spot ışığını kapat (S / Esc)"
              aria-label="Spot ışığını kapat"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {boardMode !== 'transparent' && (
          <button
            type="button"
            onClick={onResetBoardMode}
            className="snow-panel-elevated flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition hover:scale-[1.02]"
            title="Şeffaf overlay moduna dön"
          >
            <Presentation className="h-3.5 w-3.5" style={{ color: 'var(--snow-accent)' }} />
            <span>{boardMode === 'whiteboard' ? 'Beyaz Tahta' : 'Kara Tahta'}</span>
            <X className="h-3 w-3 opacity-70" />
          </button>
        )}

        {bgRemovalState && (
          <div className="snow-panel-elevated flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium">
            <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--snow-accent)' }} />
            <span>
              {bgRemovalState.stage}
              {bgRemovalState.percent > 0 ? ` %${bgRemovalState.percent}` : '...'}
            </span>
          </div>
        )}
      </div>

      {/* Bottom-center toast stack */}
      {toasts.length > 0 && (
        <div
          data-snow-ui="true"
          className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-32px)] -translate-x-1/2 flex-col items-center gap-2"
        >
          {toasts.map((toast) => {
            const toneColor = TONE_COLOR[toast.tone ?? 'info'];
            return (
              <div
                key={toast.id}
                className="snow-panel-elevated flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                style={{ borderLeft: `3px solid ${toneColor}` }}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: toneColor }}
                />
                <span>{toast.text}</span>
                {toast.canUndo && (
                  <button
                    type="button"
                    onClick={() => {
                      onUndo();
                      onDismissToast(toast.id);
                    }}
                    className="snow-btn-active flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                  >
                    <Undo2 className="h-3 w-3" />
                    Geri Al
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDismissToast(toast.id)}
                  className="snow-btn shrink-0 rounded p-0.5"
                  aria-label="Kapat"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
