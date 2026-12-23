import React, { useEffect, useRef } from 'react';

interface LotteryDrum3DProps {
  /** Whether the drum animation loop is running */
  active?: boolean;
  /** Optional diameter in px (defaults to 270 on desktop) */
  size?: number;
  /** Number of uncalled balls still inside the drum (capped visually at 32) */
  remainingCount?: number;
}

interface SimBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  label: string;
  num: number;
  colorTop: string;
  colorMid: string;
  colorBot: string;
  textColor: string;
  spin: number;
  spinSpeed: number;
}

const PALETTES = [
  { top: '#fef08a', mid: '#f59e0b', bot: '#92400e', text: '#0f172a' }, // Gold
  { top: '#fb7185', mid: '#dc2626', bot: '#7f1d1d', text: '#ffffff' }, // Crimson
  { top: '#60a5fa', mid: '#2563eb', bot: '#1e3a8a', text: '#ffffff' }, // Royal Blue
  { top: '#6ee7b7', mid: '#059669', bot: '#064e3b', text: '#ffffff' }, // Emerald
  { top: '#f8fafc', mid: '#cbd5e1', bot: '#64748b', text: '#0f172a' }, // Pearl
];

const LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;

function createBalls(targetCount = 30): SimBall[] {
  const count = Math.max(4, Math.min(32, targetCount));
  const balls: SimBall[] = [];
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    let n = Math.floor(Math.random() * 75) + 1;
    while (used.has(n)) n = (n % 75) + 1;
    used.add(n);
    const colIdx = Math.min(4, Math.floor((n - 1) / 15));
    const pal = PALETTES[colIdx];
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const dist = 0.2 + Math.random() * 0.56;
    balls.push({
      x: dist * Math.sin(phi) * Math.cos(theta),
      y: dist * Math.cos(phi),
      z: dist * Math.sin(phi) * Math.sin(theta),
      vx: (Math.random() - 0.5) * 0.09,
      vy: (Math.random() - 0.5) * 0.09,
      vz: (Math.random() - 0.5) * 0.09,
      radius: count > 24 ? 0.132 : 0.145,
      label: LETTERS[colIdx],
      num: n,
      colorTop: pal.top,
      colorMid: pal.mid,
      colorBot: pal.bot,
      textColor: pal.text,
      spin: Math.random() * Math.PI * 2,
      spinSpeed: (Math.random() - 0.5) * 0.34,
    });
  }
  return balls;
}

/**
 * Ultra-realistic 60fps 3D perspective spherical glass & brass lottery blower machine
 * with depth-sorted wire ribs, air-jet turbulence, elastic ball collisions, and specular lighting.
 */
export const LotteryDrum3D: React.FC<LotteryDrum3DProps> = ({
  active = true,
  size = 380,
  remainingCount = 75,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const padX = 34; // room for spinning brass crank handle on the right
    const width = size + padX * 2;
    const height = size + 56; // extra space for brass pedestal, exit chute & floor glow
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = width / 2;
    const cy = size / 2 + 4;
    const sphereR = size * 0.43;
    const balls = createBalls(Math.min(32, Math.max(4, remainingCount)));
    const sparks = Array.from({ length: 28 }, () => ({
      x: (Math.random() - 0.5) * 0.72,
      y: Math.random() * 1.5 - 0.55,
      speed: 0.03 + Math.random() * 0.045,
      alpha: 0.25 + Math.random() * 0.6,
      r: 1.5 + Math.random() * 2.6,
    }));
    const startTime = performance.now();
    let angle = 0;
    let rafId = 0;
    let lastTime = startTime;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const project = (x: number, y: number, z: number) => {
      const fov = 3.1;
      const scale = fov / (fov - z * 0.85);
      return {
        sx: cx + x * sphereR * scale,
        sy: cy + y * sphereR * scale,
        scale,
        z,
      };
    };

    const drawRing3D = (
      ringAngle: number,
      tiltX: number,
      frontOnly: boolean,
      strokeColor: string,
      lineWidth: number,
    ) => {
      const segs = 48;
      ctx.beginPath();
      let penDown = false;
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * Math.PI * 2;
        const x0 = Math.cos(t);
        const y0 = Math.sin(t);
        // Rotate around Y then tilt X
        const x1 = x0 * Math.cos(ringAngle);
        const z1 = x0 * Math.sin(ringAngle);
        const y2 = y0 * Math.cos(tiltX) - z1 * Math.sin(tiltX);
        const z2 = y0 * Math.sin(tiltX) + z1 * Math.cos(tiltX);

        const visible = frontOnly ? z2 >= -0.02 : z2 < 0.02;
        if (visible) {
          const p = project(x1, y2, z2);
          if (!penDown) {
            ctx.moveTo(p.sx, p.sy);
            penDown = true;
          } else {
            ctx.lineTo(p.sx, p.sy);
          }
        } else {
          penDown = false;
        }
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const drawLatitude3D = (lat: number, rotY: number, frontOnly: boolean, strokeColor: string, lineWidth: number) => {
      const rLat = Math.cos(lat);
      const yLat = Math.sin(lat);
      const segs = 44;
      ctx.beginPath();
      let penDown = false;
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * Math.PI * 2 + rotY;
        const x = Math.cos(t) * rLat;
        const z = Math.sin(t) * rLat;
        const visible = frontOnly ? z >= -0.02 : z < 0.02;
        if (visible) {
          const p = project(x, yLat, z);
          if (!penDown) {
            ctx.moveTo(p.sx, p.sy);
            penDown = true;
          } else {
            ctx.lineTo(p.sx, p.sy);
          }
        } else {
          penDown = false;
        }
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const stepPhysics = (dt: number, power: number) => {
      const step = Math.min(dt, 2.2);
      for (const sp of sparks) {
        sp.y -= sp.speed * (0.65 + power * 0.75) * step;
        if (sp.y < -0.92) {
          sp.y = 0.88;
          sp.x = (Math.random() - 0.5) * 0.58;
        }
      }
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        // Realistic air-jet blower swirl from the bottom pushing balls upward & spinning around
        const distXZ = Math.hypot(b.x, b.z) + 0.001;
        const jetBoost = (b.y > 0.3 ? -0.0085 : -0.0024) * power;
        b.vy += (0.0032 + jetBoost) * step; // stronger gravity + blower jet bounce
        // Tangential vortex swirl that spins up smoothly
        b.vx += (-b.z / distXZ) * (0.0056 * power) * step;
        b.vz += (b.x / distXZ) * (0.0056 * power) * step;
        // Occasional puff turbulence near bottom vent
        if (b.y > 0.45 && Math.random() < 0.36 * power) {
          b.vy -= (0.028 + Math.random() * 0.026) * power;
          b.vx += (Math.random() - 0.5) * 0.032 * power;
          b.vz += (Math.random() - 0.5) * 0.032 * power;
        }
        // Air drag
        b.vx *= 0.991;
        b.vy *= 0.991;
        b.vz *= 0.991;

        b.x += b.vx * step;
        b.y += b.vy * step;
        b.z += b.vz * step;
        b.spin += b.spinSpeed * (0.7 + power * 0.9) * step;

        // Constrain inside spherical glass drum
        const maxR = 1 - b.radius - 0.03;
        const d = Math.hypot(b.x, b.y, b.z);
        if (d > maxR) {
          const nx = b.x / d;
          const ny = b.y / d;
          const nz = b.z / d;
          b.x = nx * maxR;
          b.y = ny * maxR;
          b.z = nz * maxR;
          const dot = b.vx * nx + b.vy * ny + b.vz * nz;
          if (dot > 0) {
            const bounce = 0.88;
            b.vx -= (1 + bounce) * dot * nx;
            b.vy -= (1 + bounce) * dot * ny;
            b.vz -= (1 + bounce) * dot * nz;
          }
        }
      }

      // Pairwise elastic ball-to-ball collisions
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i];
          const b = balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = b.z - a.z;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq > 0.00001 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const nz = dz / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            a.z -= nz * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
            b.z += nz * overlap;

            const dvx = b.vx - a.vx;
            const dvy = b.vy - a.vy;
            const dvz = b.vz - a.vz;
            const vn = dvx * nx + dvy * ny + dvz * nz;
            if (vn < 0) {
              const imp = -0.92 * vn;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              a.vz -= imp * nz;
              b.vx += imp * nx;
              b.vy += imp * ny;
              b.vz += imp * nz;
            }
          }
        }
      }
    };

    const drawFrame = (now: number) => {
      const dt = (now - lastTime) / 16.6667;
      lastTime = now;
      const elapsedSec = (now - startTime) / 1000;
      // Smooth mechanical ramp-up then full vigorous tumbling swirl
      const ramp = Math.min(1, 0.5 + elapsedSec * 1.6);
      const power = 1.05 + Math.sin(elapsedSec * 5.8) * 0.16;
      const effectivePower = ramp * power;

      if (!prefersReduced) {
        angle += 0.088 * ramp * Math.min(dt, 2);
        stepPhysics(dt, effectivePower);
      }

      ctx.clearRect(0, 0, width, height);

      // Subtle machine vibration micro-shake while vigorously spinning
      const shakeX = prefersReduced ? 0 : Math.sin(elapsedSec * 42) * 1.2 * ramp;
      const shakeY = prefersReduced ? 0 : Math.cos(elapsedSec * 37) * 0.9 * ramp;
      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 0. Radiant golden studio aura behind the glass drum
      const haloGrad = ctx.createRadialGradient(cx, cy, sphereR * 0.45, cx, cy, sphereR * 1.28);
      haloGrad.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
      haloGrad.addColorStop(0.65, 'rgba(217, 119, 6, 0.10)');
      haloGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR * 1.28, 0, Math.PI * 2);
      ctx.fill();

      // 1. Floor ambient drop shadow under drum stand
      const shadowGrad = ctx.createRadialGradient(cx, height - 14, 8, cx, height - 14, sphereR * 0.95);
      shadowGrad.addColorStop(0, 'rgba(245, 158, 11, 0.42)');
      shadowGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.56)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, height - 14, sphereR * 0.92, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Brushed gold pedestal stand + blower housing at bottom
      const standGrad = ctx.createLinearGradient(cx - 56, cy + sphereR - 6, cx + 56, height - 14);
      standGrad.addColorStop(0, '#92400e');
      standGrad.addColorStop(0.35, '#fbbf24');
      standGrad.addColorStop(0.65, '#f59e0b');
      standGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = standGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy + sphereR - 8);
      ctx.lineTo(cx + 28, cy + sphereR - 8);
      ctx.lineTo(cx + 66, height - 14);
      ctx.lineTo(cx - 66, height - 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Left/right spinning brass axle supports + crank arm on right
      const postGrad = ctx.createLinearGradient(cx - sphereR - 14, cy, cx - sphereR, cy);
      postGrad.addColorStop(0, '#78350f');
      postGrad.addColorStop(0.5, '#fcd34d');
      postGrad.addColorStop(1, '#92400e');
      ctx.fillStyle = postGrad;
      ctx.fillRect(cx - sphereR - 14, cy - 12, 12, 24);
      ctx.fillRect(cx + sphereR + 2, cy - 12, 12, 24);

      // Rotating brass hand-crank on right axle
      const crankX = cx + sphereR + 14;
      const crankArmLen = 28;
      const crankTipX = crankX + Math.cos(angle * 1.15) * 8;
      const crankTipY = cy + Math.sin(angle * 1.15) * crankArmLen;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(crankX, cy);
      ctx.lineTo(crankTipX, crankTipY);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(crankTipX, crankTipY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(crankTipX, crankTipY, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // 3. Dark glass chamber backdrop
      const bgGrad = ctx.createRadialGradient(
        cx - sphereR * 0.3,
        cy - sphereR * 0.3,
        sphereR * 0.1,
        cx,
        cy,
        sphereR,
      );
      bgGrad.addColorStop(0, 'rgba(51, 65, 85, 0.55)');
      bgGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.84)');
      bgGrad.addColorStop(1, 'rgba(2, 6, 23, 0.96)');
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle rising golden air-stream glow + shimmering air-jet particles from bottom blower
      const airGrad = ctx.createRadialGradient(cx, cy + sphereR * 0.85, 4, cx, cy + sphereR * 0.45, sphereR * 0.72);
      airGrad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
      airGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.1)');
      airGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = airGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
      ctx.fill();

      for (const sp of sparks) {
        const px = cx + sp.x * sphereR;
        const py = cy + sp.y * sphereR;
        if (Math.hypot(px - cx, py - cy) < sphereR - 6) {
          ctx.fillStyle = `rgba(254, 240, 138, ${sp.alpha * 0.42})`;
          ctx.beginPath();
          ctx.arc(px, py, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Back half of rotating 3D brass cage ribs
      for (let k = 0; k < 4; k++) {
        drawRing3D(angle + (k * Math.PI) / 4, 0.22, false, 'rgba(217, 119, 6, 0.35)', 1.4);
      }
      drawLatitude3D(-0.45, angle * 0.7, false, 'rgba(251, 191, 36, 0.24)', 1.1);
      drawLatitude3D(0.0, angle * 0.7, false, 'rgba(251, 191, 36, 0.28)', 1.2);
      drawLatitude3D(0.45, angle * 0.7, false, 'rgba(251, 191, 36, 0.24)', 1.1);

      // 5. Depth-sorted 3D glossy bingo balls
      const sorted = [...balls].sort((a, b) => a.z - b.z);
      for (const b of sorted) {
        const p = project(b.x, b.y, b.z);
        const pr = b.radius * sphereR * p.scale;
        const depthFade = Math.max(0.48, Math.min(1, 0.76 + b.z * 0.36));

        ctx.save();
        ctx.globalAlpha = depthFade;

        // Subtle motion-blur velocity trail behind fast tumbling balls
        const speed = Math.hypot(b.vx, b.vy);
        if (speed > 0.045 && !prefersReduced) {
          const trailX = p.sx - b.vx * sphereR * 1.4;
          const trailY = p.sy - b.vy * sphereR * 1.4;
          ctx.strokeStyle = b.colorMid;
          ctx.globalAlpha = depthFade * Math.min(0.28, speed * 2.2);
          ctx.lineWidth = pr * 1.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(trailX, trailY);
          ctx.lineTo(p.sx, p.sy);
          ctx.stroke();
          ctx.globalAlpha = depthFade;
        }

        // 3D sphere shading
        const g = ctx.createRadialGradient(
          p.sx - pr * 0.34,
          p.sy - pr * 0.34,
          pr * 0.08,
          p.sx,
          p.sy,
          pr,
        );
        g.addColorStop(0, b.colorTop);
        g.addColorStop(0.5, b.colorMid);
        g.addColorStop(1, b.colorBot);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, pr, 0, Math.PI * 2);
        ctx.fill();

        // Crisp white inner circle stamp with letter & number
        const stampR = pr * 0.62;
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.rotate(Math.sin(b.spin) * 0.45);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, stampR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.max(6, Math.round(pr * 0.38))}px "JetBrains Mono", monospace`;
        ctx.fillText(b.label, 0, -pr * 0.22);
        ctx.font = `900 ${Math.max(8, Math.round(pr * 0.62))}px "JetBrains Mono", monospace`;
        ctx.fillText(String(b.num), 0, pr * 0.16);
        ctx.restore();

        // Glossy specular highlight dot
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.ellipse(p.sx - pr * 0.32, p.sy - pr * 0.34, pr * 0.26, pr * 0.15, -0.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // 6. Front half of rotating 3D brass cage ribs
      for (let k = 0; k < 4; k++) {
        drawRing3D(angle + (k * Math.PI) / 4, 0.22, true, 'rgba(251, 191, 36, 0.6)', 1.7);
      }
      drawLatitude3D(-0.45, angle * 0.7, true, 'rgba(253, 224, 71, 0.4)', 1.3);
      drawLatitude3D(0.0, angle * 0.7, true, 'rgba(253, 224, 71, 0.5)', 1.6);
      drawLatitude3D(0.45, angle * 0.7, true, 'rgba(253, 224, 71, 0.4)', 1.3);

      // 7. Outer glass dome specular reflection + gold bevel rim
      const glassGrad = ctx.createRadialGradient(
        cx - sphereR * 0.38,
        cy - sphereR * 0.42,
        sphereR * 0.05,
        cx - sphereR * 0.25,
        cy - sphereR * 0.25,
        sphereR * 0.75,
      );
      glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      glassGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.08)');
      glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glassGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR - 2, 0, Math.PI * 2);
      ctx.fill();

      // Brushed gold rim
      const rimGrad = ctx.createLinearGradient(cx - sphereR, cy - sphereR, cx + sphereR, cy + sphereR);
      rimGrad.addColorStop(0, '#fef08a');
      rimGrad.addColorStop(0.35, '#d97706');
      rimGrad.addColorStop(0.65, '#fbbf24');
      rimGrad.addColorStop(1, '#92400e');
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle inner crescent highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR - 12, Math.PI * 1.1, Math.PI * 1.46);
      ctx.stroke();

      // Front brass exit chute hopper plate at the bottom rim
      const chuteGrad = ctx.createLinearGradient(cx - 24, cy + sphereR - 16, cx + 24, cy + sphereR + 12);
      chuteGrad.addColorStop(0, '#92400e');
      chuteGrad.addColorStop(0.5, '#fde68a');
      chuteGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = chuteGrad;
      ctx.beginPath();
      ctx.roundRect(cx - 22, cy + sphereR - 12, 44, 18, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.restore(); // end vibration translate

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, size, remainingCount]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size + 68, height: size + 56, maxWidth: '94vw', maxHeight: '62vh', objectFit: 'contain' }}
      className="block drop-shadow-[0_28px_65px_rgba(245,158,11,0.5)]"
      aria-label={`3D Lottery drum shuffling ${remainingCount} balls`}
    />
  );
};
