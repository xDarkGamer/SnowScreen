import { useEffect, useState } from 'react';

interface SpotlightOverlayProps {
  enabled: boolean;
  radius: number;
  onChangeRadius: (next: number) => void;
}

/**
 * Presentation spotlight dimming everything outside a soft circular beam around the pointer.
 * Unmounts completely when disabled (0 bytes RAM overhead).
 */
export function SpotlightOverlay({
  enabled,
  radius,
  onChangeRadius,
}: SpotlightOverlayProps) {
  const [pos, setPos] = useState(() => ({
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 640,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 360,
  }));

  useEffect(() => {
    if (!enabled) return;

    const handleMove = (e: MouseEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
    };

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      const delta = e.deltaY < 0 ? 18 : -18;
      onChangeRadius(Math.max(60, Math.min(360, radius + delta)));
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [enabled, onChangeRadius, radius]);

  if (!enabled) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[25]"
      style={{
        background: `radial-gradient(circle ${radius}px at ${pos.x}px ${pos.y}px, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 78%, rgba(2, 6, 23, 0.72) 100%)`,
      }}
      aria-hidden="true"
    >
      <div
        className="fixed rounded-full border border-sky-200/60"
        style={{
          left: `${pos.x - radius}px`,
          top: `${pos.y - radius}px`,
          width: `${radius * 2}px`,
          height: `${radius * 2}px`,
          boxShadow: '0 0 28px rgba(56, 189, 248, 0.35), inset 0 0 20px rgba(255, 255, 255, 0.14)',
        }}
      />
    </div>
  );
}
