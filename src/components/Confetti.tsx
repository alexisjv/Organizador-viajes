import { useEffect, useRef } from 'react';

// Festejo con papelitos. Se dispara desde cualquier parte con celebrate().
const COLORS = ['#fbc444', '#00a0f0', '#10b981', '#f43f5e', '#a78bfa', '#ffffff'];

export function celebrate(power = 1) {
  window.dispatchEvent(new CustomEvent('rc:celebrate', { detail: power }));
}

export function ConfettiLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let parts: { x: number; y: number; vx: number; vy: number; r: number; c: string; s: number; w: number }[] = [];
    let raf = 0;
    const resize = () => {
      canvas.width = innerWidth * devicePixelRatio;
      canvas.height = innerHeight * devicePixelRatio;
    };
    resize();
    addEventListener('resize', resize);
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts = parts.filter((p) => p.y < canvas.height + 40);
      for (const p of parts) {
        p.vy += 0.18 * devicePixelRatio;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.s;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2);
        ctx.restore();
      }
      raf = parts.length ? requestAnimationFrame(tick) : 0;
    };
    const on = (e: Event) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const n = Math.round(120 * ((e as CustomEvent).detail ?? 1));
      const d = devicePixelRatio;
      for (let i = 0; i < n; i++) {
        const fromLeft = i % 2 === 0;
        parts.push({
          x: fromLeft ? 0 : canvas.width,
          y: canvas.height * 0.7,
          vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 9) * d,
          vy: -(9 + Math.random() * 10) * d,
          r: Math.random() * 6,
          s: (Math.random() - 0.5) * 0.3,
          c: COLORS[i % COLORS.length],
          w: (7 + Math.random() * 7) * d,
        });
      }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    addEventListener('rc:celebrate', on);
    return () => {
      removeEventListener('rc:celebrate', on);
      removeEventListener('resize', resize);
      cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[2000] h-full w-full" aria-hidden />;
}
