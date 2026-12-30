import { useEffect, useRef } from 'react';

interface SnowfallOverlayProps {
  enabled: boolean;
}

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  opacity: number;
}

/**
 * Lightweight, non-blocking snowfall canvas easter egg.
 * Runs at low overhead and pauses completely when disabled.
 */
export function SnowfallOverlay({ enabled }: SnowfallOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!enabled) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const flakeCount = 58;
    const flakes: Snowflake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      radius: 1.4 + Math.random() * 2.8,
      speedY: 0.45 + Math.random() * 1.15,
      swayAmp: 0.3 + Math.random() * 0.9,
      swaySpeed: 0.008 + Math.random() * 0.018,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.32 + Math.random() * 0.55,
    }));

    let rafId = 0;
    let tickCount = 0;

    const render = () => {
      tickCount += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const f of flakes) {
        f.y += f.speedY;
        f.x += Math.sin(tickCount * f.swaySpeed + f.phase) * f.swayAmp;

        if (f.y > canvas.height + f.radius * 2) {
          f.y = -f.radius * 2;
          f.x = Math.random() * canvas.width;
        }
        if (f.x < -10) f.x = canvas.width + 10;
        if (f.x > canvas.width + 10) f.x = -10;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(240, 249, 255, ${f.opacity})`;
        ctx.shadowColor = 'rgba(186, 230, 253, 0.7)';
        ctx.shadowBlur = 5;
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [enabled]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-20"
      aria-hidden="true"
    />
  );
}
