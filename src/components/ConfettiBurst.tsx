import React, { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  /** Increment or change this key whenever you want to fire a fresh confetti burst */
  triggerKey: string | number | boolean;
  /** Optional className for placement (defaults to fixed viewport overlay) */
  className?: string;
  /** 'celebration' adds a richer dual-wave burst with stars, sparkles, and radial shockwave rings */
  intensity?: 'normal' | 'celebration';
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
  gravity: number;
  delayMs: number;
  shape: 'rect' | 'circle' | 'ribbon' | 'star' | 'sparkle';
}

const COLORS = [
  '#fbbf24', // gold
  '#f59e0b', // amber
  '#fef08a', // bright lemon
  '#10b981', // emerald
  '#34d399', // mint
  '#ef4444', // crimson
  '#f97316', // coral orange
  '#38bdf8', // sky cyan
  '#a855f7', // royal violet
  '#ec4899', // magenta pink
  '#84cc16', // lime
  '#ffffff', // sparkle white
];

function drawStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const outer = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const inner = outer + Math.PI / 5;
    if (i === 0) ctx.moveTo(Math.cos(outer) * r, Math.sin(outer) * r);
    else ctx.lineTo(Math.cos(outer) * r, Math.sin(outer) * r);
    ctx.lineTo(Math.cos(inner) * r * 0.45, Math.sin(inner) * r * 0.45);
  }
  ctx.closePath();
  ctx.fill();
}

function drawSparkle(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const mid = angle + Math.PI / 4;
    if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
    else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    ctx.lineTo(Math.cos(mid) * r * 0.22, Math.sin(mid) * r * 0.22);
  }
  ctx.closePath();
  ctx.fill();
}

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({
  triggerKey,
  className,
  intensity = 'normal',
}) => {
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

    const isBig = intensity === 'celebration';
    const total = isBig ? 240 : 150;
    const particles: Particle[] = [];
    const shapes: Particle['shape'][] = isBig
      ? ['rect', 'ribbon', 'circle', 'star', 'sparkle']
      : ['rect', 'ribbon', 'circle', 'star'];

    const spawnFountainParticle = (side: 'left' | 'right' | 'center', idx: number, delayMs: number): Particle => {
      const shape = shapes[idx % shapes.length];
      if (side === 'left') {
        const angle = (-68 + (Math.random() - 0.5) * 34) * (Math.PI / 180);
        const speed = 13 + Math.random() * 12;
        return {
          x: width * 0.08 + (Math.random() - 0.5) * 24,
          y: height * 0.96,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: shape === 'star' || shape === 'sparkle' ? 9 + Math.random() * 8 : 6 + Math.random() * 8,
          h: 5 + Math.random() * 10,
          color: COLORS[(idx + Math.floor(Math.random() * COLORS.length)) % COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.28,
          opacity: 1,
          gravity: 0.24,
          delayMs,
          shape,
        };
      }
      if (side === 'right') {
        const angle = (-112 + (Math.random() - 0.5) * 34) * (Math.PI / 180);
        const speed = 13 + Math.random() * 12;
        return {
          x: width * 0.92 + (Math.random() - 0.5) * 24,
          y: height * 0.96,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: shape === 'star' || shape === 'sparkle' ? 9 + Math.random() * 8 : 6 + Math.random() * 8,
          h: 5 + Math.random() * 10,
          color: COLORS[(idx + Math.floor(Math.random() * COLORS.length)) % COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.28,
          opacity: 1,
          gravity: 0.24,
          delayMs,
          shape,
        };
      }
      // Center upward celebration fountain
      const angle = (-90 + (Math.random() - 0.5) * 58) * (Math.PI / 180);
      const speed = 10 + Math.random() * 11;
      return {
        x: width * 0.5 + (Math.random() - 0.5) * 80,
        y: height * 0.88,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: shape === 'star' || shape === 'sparkle' ? 10 + Math.random() * 9 : 6 + Math.random() * 8,
        h: 5 + Math.random() * 10,
        color: COLORS[(idx + Math.floor(Math.random() * COLORS.length)) % COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.24,
        opacity: 1,
        gravity: 0.22,
        delayMs,
        shape,
      };
    };

    for (let i = 0; i < total; i++) {
      const origin = isBig ? i % 4 : i % 3;
      const isSecondWave = isBig && i >= total * 0.68;
      let startX = width * 0.5 + (Math.random() - 0.5) * width * 0.35;
      let startY = -20 - Math.random() * 60;
      let vx = (Math.random() - 0.5) * 8;
      let vy = 2 + Math.random() * 5;
      let gravity = 0.24;

      if (origin === 1) {
        // Left cannon
        startX = width * 0.1;
        startY = height * 0.56;
        vx = 5 + Math.random() * (isBig ? 13 : 10);
        vy = -(9 + Math.random() * (isBig ? 13 : 11));
      } else if (origin === 2) {
        // Right cannon
        startX = width * 0.9;
        startY = height * 0.56;
        vx = -(5 + Math.random() * (isBig ? 13 : 10));
        vy = -(9 + Math.random() * (isBig ? 13 : 11));
      } else if (origin === 3) {
        // Center radial explosion burst
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 14;
        startX = width * 0.5;
        startY = height * 0.44;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed - 4;
        gravity = 0.18;
      }

      const shape = shapes[i % shapes.length];
      particles.push({
        x: startX,
        y: startY,
        vx,
        vy,
        w: shape === 'star' || shape === 'sparkle' ? 8 + Math.random() * 8 : 6 + Math.random() * 8,
        h: 5 + Math.random() * 10,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * (shape === 'sparkle' ? 0.16 : 0.26),
        opacity: 1,
        gravity,
        delayMs: isSecondWave ? 260 + Math.random() * 180 : 0,
        shape,
      });
    }

    // Continuous multi-colored corner & center fountains in celebration mode
    if (isBig) {
      const fountainDurationMs = 2100;
      const fountainCount = 135;
      for (let i = 0; i < fountainCount; i++) {
        const delayMs = (i / fountainCount) * fountainDurationMs;
        const side: 'left' | 'right' | 'center' =
          i % 5 === 0 ? 'center' : i % 2 === 0 ? 'left' : 'right';
        particles.push(spawnFountainParticle(side, i, delayMs));
      }
    }

    const startTime = performance.now();
    const duration = isBig ? 4800 : 3600;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      // Subtle glowing celebratory shockwave rings from center on big accept burst
      if (isBig && elapsed < 1050) {
        const ringProgress = elapsed / 1050;
        const maxR = Math.min(width, height) * 0.48;
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.globalAlpha = Math.max(0, (1 - ringProgress) * 0.55);
        ctx.lineWidth = Math.max(1, 7 * (1 - ringProgress));
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.44, maxR * (0.15 + ringProgress * 0.85), 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#10b981';
        ctx.globalAlpha = Math.max(0, (1 - ringProgress) * 0.4);
        ctx.lineWidth = Math.max(1, 5 * (1 - ringProgress));
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.44, maxR * (0.08 + ringProgress * 0.65), 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#38bdf8';
        ctx.globalAlpha = Math.max(0, (1 - ringProgress) * 0.32);
        ctx.lineWidth = Math.max(1, 4 * (1 - ringProgress));
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.44, maxR * (0.04 + ringProgress * 0.5), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const p of particles) {
        const localElapsed = elapsed - p.delayMs;
        if (localElapsed < 0) continue;

        const fadeStart = (duration - p.delayMs) * 0.58;
        const fadeLen = (duration - p.delayMs) * 0.42;
        const fadeProgress = Math.max(0, (localElapsed - fadeStart) / Math.max(1, fadeLen));

        p.vy += p.gravity;
        p.vx *= 0.992;
        p.x += p.vx + Math.sin(localElapsed * 0.0045 + p.rotation) * 0.48;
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
        } else if (p.shape === 'star') {
          drawStar(ctx, p.w * 0.68);
        } else if (p.shape === 'sparkle') {
          drawSparkle(ctx, p.w * 0.78);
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
  }, [triggerKey, intensity]);

  if (!triggerKey) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className || 'pointer-events-none fixed inset-0 z-[70] h-full w-full'}
    />
  );
};
