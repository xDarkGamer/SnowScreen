import { FileUp } from 'lucide-react';

interface DropZoneOverlayProps {
  visible: boolean;
}

export function DropZoneOverlay({ visible }: DropZoneOverlayProps) {
  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-[3px]">
      <div className="snow-panel-elevated flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-10 py-8 text-center">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{ background: 'var(--snow-accent-soft)', color: 'var(--snow-accent)' }}
        >
          <FileUp className="h-7 w-7" />
        </div>
        <div>
          <p className="text-base font-semibold">Görsel, GIF veya .snow Projesi Bırakın</p>
          <p className="mt-1 text-xs" style={{ color: 'var(--snow-text-muted)' }}>
            PNG, JPG, WEBP, GIF ve .snow dosyaları desteklenir
          </p>
        </div>
      </div>
    </div>
  );
}
