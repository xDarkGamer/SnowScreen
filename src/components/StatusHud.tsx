import { MousePointerClick, PenTool, Undo2, X } from 'lucide-react';
import type { ToastMessage } from '../types/canvas';

interface StatusHudProps {
  isClickThrough: boolean;
  toasts: ToastMessage[];
  onUndo: () => void;
  onDismissToast: (id: string) => void;
  onToggleMode: () => void;
  onUiHoverChange: (hovering: boolean) => void;
}

export function StatusHud({
  isClickThrough,
  toasts,
  onUndo,
  onDismissToast,
  onToggleMode,
  onUiHoverChange,
}: StatusHudProps) {
  return (
    <>
      {/* Subtle top-right mode badge so the user always knows whether Click-Through is active */}
      <div
        className="fixed right-4 top-4 z-30 flex items-center gap-2"
        onMouseEnter={() => onUiHoverChange(true)}
        onMouseLeave={() => onUiHoverChange(false)}
      >
        <button
          type="button"
          onClick={onToggleMode}
          title="Mod Değiştir (Ctrl+Shift+D)"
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
            </>
          ) : (
            <>
              <PenTool className="h-3.5 w-3.5" style={{ color: 'var(--snow-accent)' }} />
              <span>Çizim Modu</span>
            </>
          )}
          <kbd
            className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
            style={{
              background: 'var(--snow-surface-subtle)',
              color: 'var(--snow-text-muted)',
            }}
          >
            Ctrl+Shift+D
          </kbd>
        </button>
      </div>

      {/* Bottom-center toast stack */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-2"
          onMouseEnter={() => onUiHoverChange(true)}
          onMouseLeave={() => onUiHoverChange(false)}
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="snow-panel-elevated flex items-center gap-3 rounded-xl px-4 py-2 text-xs font-medium"
            >
              <span>{toast.text}</span>
              {toast.canUndo && (
                <button
                  type="button"
                  onClick={() => {
                    onUndo();
                    onDismissToast(toast.id);
                  }}
                  className="snow-btn-active flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                >
                  <Undo2 className="h-3 w-3" />
                  Geri Al
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismissToast(toast.id)}
                className="snow-btn rounded p-0.5"
                aria-label="Kapat"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
