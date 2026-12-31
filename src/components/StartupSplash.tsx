import { useEffect, useState } from 'react';

interface StartupSplashProps {
  version?: string;
}

/**
 * Lightweight, non-blocking crystalline startup intro animation (~1.75s).
 * Unmounts completely once finished so it holds zero memory at idle.
 */
export function StartupSplash({ version = 'v2.0.1' }: StartupSplashProps) {
  const [visible, setVisible] = useState(true);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, 1250);
    const doneTimer = window.setTimeout(() => {
      setVisible(false);
    }, 1780);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`snow-splash pointer-events-none fixed inset-0 z-50 flex items-center justify-center ${
        exiting ? 'snow-splash-exit' : ''
      }`}
      aria-hidden="true"
    >
      <div className="snow-splash-card flex flex-col items-center gap-3 rounded-3xl px-10 py-8">
        <div className="relative flex h-20 w-20 items-center justify-center">
          <div className="snow-splash-ring absolute inset-0 rounded-full" />
          <svg
            viewBox="0 0 64 64"
            className="snow-splash-flake h-14 w-14"
            fill="none"
          >
            <g stroke="#e0f2fe" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M32 6V58" />
              <path d="M9.5 19L54.5 45" />
              <path d="M54.5 19L9.5 45" />
              <path d="M26 12L32 18L38 12" />
              <path d="M26 52L32 46L38 52" />
              <path d="M13 28L20 26L18 19" />
              <path d="M46 45L44 38L51 36" />
              <path d="M51 28L44 26L46 19" />
              <path d="M18 45L20 38L13 36" />
            </g>
            <circle cx="32" cy="32" r="4.5" fill="#38bdf8" stroke="#f0f9ff" strokeWidth="2" />
          </svg>
        </div>

        <div className="text-center">
          <div className="flex items-baseline justify-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow">
              SnowScreen
            </h1>
            <span className="rounded-full bg-sky-400/25 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-100 ring-1 ring-sky-300/50">
              {version}
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-sky-100/85">
            Geçiş Modu Hazır · Rust + Tauri v2
          </p>
        </div>
      </div>
    </div>
  );
}
