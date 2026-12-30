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

function createSnowflakeSprite(): HTMLCanvasElement {
  const size = 24;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext('2d');
  if (sctx) {
    const center = size / 2;
    const grad = sctx.createRadialGradient(center, center, 1, center, center, center);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(240, 249, 255, 0.92)');
    grad.addColorStop(0.65, 'rgba(186, 230, 253, 0.35)');
    grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, size, size);
  }
  return sprite;
}

/**
 * Lightweight, non-blocking snowfall canvas easter egg.
 * Uses a pre-rendered glow sprite and delta-time normalization so high-refresh
 * displays animate smoothly at low CPU/GPU overhead.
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

    const sprite = createSnowflakeSprite();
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
    let lastTs = performance.now();
    let elapsedTicks = 0;

    const render = (now: number) => {
      const dt = Math.min(Math.max((now - lastTs) / 16.667, 0.05), 3);
      lastTs = now;
      elapsedTicks += dt;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const f of flakes) {
        f.y += f.speedY * dt;
        f.x += Math.sin(elapsedTicks * f.swaySpeed + f.phase) * f.swayAmp * dt;

        if (f.y > canvas.height + f.radius * 3) {
          f.y = -f.radius * 3;
          f.x = Math.random() * canvas.width;
        }
        if (f.x < -12) f.x = canvas.width + 12;
        if (f.x > canvas.width + 12) f.x = -12;

        const drawSize = f.radius * 4.4;
        ctx.globalAlpha = f.opacity;
        ctx.drawImage(sprite, f.x - drawSize / 2, f.y - drawSize / 2, drawSize, drawSize);
      }
      ctx.globalAlpha = 1;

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
