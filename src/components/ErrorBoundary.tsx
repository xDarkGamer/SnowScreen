import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, Snowflake } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Prevents silent invisible crashes on a transparent overlay window by
 * rendering a compact recovery panel when an unexpected UI error occurs.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Beklenmeyen bir arayüz hatası oluştu.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[SnowScreen] Uncaught UI error:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm">
        <div
          data-snow-ui="true"
          className="snow-panel-elevated flex max-w-sm flex-col items-center gap-3 rounded-2xl p-6 text-center"
        >
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ background: 'var(--snow-accent-soft)', color: 'var(--snow-accent)' }}
          >
            <Snowflake className="h-6 w-6" />
          </div>
          <h1 className="text-base font-semibold">SnowScreen kurtarma modu</h1>
          <p className="text-xs opacity-75">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="snow-btn-active flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Yeniden Yükle
          </button>
        </div>
      </div>
    );
  }
}
