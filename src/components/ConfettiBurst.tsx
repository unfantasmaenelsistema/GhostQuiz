import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vRot: number;
  opacity: number;
}

const PALETTE = ['#22d3ee', '#22c55e', '#fbbf24', '#a78bfa', '#f8fafc', '#38bdf8'];

/**
 * Lightweight, discreet celebratory confetti overlay using canvas.
 * Automatically respects prefers-reduced-motion and cleans up cleanly.
 */
export function ConfettiBurst({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const count = 85;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const startX = fromLeft ? canvas.width * 0.2 : canvas.width * 0.8;
      return {
        x: startX + (Math.random() - 0.5) * 140,
        y: canvas.height * 0.35 + (Math.random() - 0.5) * 60,
        vx: (fromLeft ? 1 : -1) * (2.5 + Math.random() * 5.5) + (Math.random() - 0.5) * 3,
        vy: -7.5 - Math.random() * 6.5,
        w: 6 + Math.random() * 5,
        h: 4 + Math.random() * 3,
        color: PALETTE[i % PALETTE.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        opacity: 0.92,
      };
    });

    let frameId = 0;
    const startTime = performance.now();
    const durationMs = 3400;

    const render = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const fadeProgress = Math.max(0, (elapsed - 1600) / (durationMs - 1600));

      for (const p of particles) {
        p.vy += 0.19; // gentle gravity
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        const alpha = Math.max(0, p.opacity * (1 - fadeProgress));

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < durationMs) {
        frameId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    frameId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50"
    />
  );
}
