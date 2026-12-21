import React, { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  /** Increment or change this key whenever you want to fire a fresh confetti burst */
  triggerKey: string | number | boolean;
  /** Optional className for placement (defaults to fixed viewport overlay) */
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vr: number;
  opacity: number;
  shape: 'rect' | 'circle' | 'ribbon';
}

const COLORS = ['#fbbf24', '#f59e0b', '#fef08a', '#10b981', '#dc2626', '#ffffff', '#38bdf8'];

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({ triggerKey, className }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!triggerKey) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const particles: Particle[] = [];
    const total = 150;

    // Dual celebratory side cannons + top shower
    for (let i = 0; i < total; i++) {
      const origin = i % 3;
      let startX = width * 0.5 + (Math.random() - 0.5) * width * 0.35;
      let startY = -20 - Math.random() * 60;
      let vx = (Math.random() - 0.5) * 8;
      let vy = 2 + Math.random() * 5;

      if (origin === 1) {
        startX = width * 0.14;
        startY = height * 0.52;
        vx = 4 + Math.random() * 10;
        vy = -(8 + Math.random() * 11);
      } else if (origin === 2) {
        startX = width * 0.86;
        startY = height * 0.52;
        vx = -(4 + Math.random() * 10);
        vy = -(8 + Math.random() * 11);
      }

      const shapes: Particle['shape'][] = ['rect', 'ribbon', 'circle'];
      particles.push({
        x: startX,
        y: startY,
        vx,
        vy,
        w: 6 + Math.random() * 8,
        h: 5 + Math.random() * 10,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.24,
        opacity: 1,
        shape: shapes[i % shapes.length],
      });
    }

    const startTime = performance.now();
    const duration = 3600;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      const fadeProgress = Math.max(0, (elapsed - duration * 0.6) / (duration * 0.4));

      for (const p of particles) {
        p.vy += 0.24; // gravity
        p.vx *= 0.99; // air drag
        p.x += p.vx + Math.sin(elapsed * 0.004 + p.rotation) * 0.5;
        p.y += p.vy;
        p.rotation += p.vr;
        p.opacity = Math.max(0, 1 - fadeProgress);

        if (p.opacity <= 0.01) continue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ribbon') {
          ctx.fillRect(-p.w * 0.25, -p.h, p.w * 0.5, p.h * 1.8);
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * 0.72);
        }
        ctx.restore();
      }

      if (elapsed < duration) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      ctx.clearRect(0, 0, width, height);
    };
  }, [triggerKey]);

  if (!triggerKey) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className || 'pointer-events-none fixed inset-0 z-[70] h-full w-full'}
    />
  );
};
