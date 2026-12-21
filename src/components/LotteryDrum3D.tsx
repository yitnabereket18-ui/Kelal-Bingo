import React, { useEffect, useRef } from 'react';

interface LotteryDrum3DProps {
  /** Number preview shown on the hero ejected ball if desired */
  active?: boolean;
  /** Optional diameter in px (defaults to 270 on desktop) */
  size?: number;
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

function createBalls(): SimBall[] {
  const balls: SimBall[] = [];
  const used = new Set<number>();
  for (let i = 0; i < 24; i++) {
    let n = Math.floor(Math.random() * 75) + 1;
    while (used.has(n)) n = (n % 75) + 1;
    used.add(n);
    const colIdx = Math.min(4, Math.floor((n - 1) / 15));
    const pal = PALETTES[colIdx];
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const dist = 0.25 + Math.random() * 0.52;
    balls.push({
      x: dist * Math.sin(phi) * Math.cos(theta),
      y: dist * Math.cos(phi),
      z: dist * Math.sin(phi) * Math.sin(theta),
      vx: (Math.random() - 0.5) * 0.055,
      vy: (Math.random() - 0.5) * 0.055,
      vz: (Math.random() - 0.5) * 0.055,
      radius: 0.145,
      label: LETTERS[colIdx],
      num: n,
      colorTop: pal.top,
      colorMid: pal.mid,
      colorBot: pal.bot,
      textColor: pal.text,
      spin: Math.random() * Math.PI * 2,
      spinSpeed: (Math.random() - 0.5) * 0.22,
    });
  }
  return balls;
}

/**
 * Ultra-realistic 60fps 3D perspective spherical glass & brass lottery blower machine
 * with depth-sorted wire ribs, air-jet turbulence, elastic ball collisions, and specular lighting.
 */
export const LotteryDrum3D: React.FC<LotteryDrum3DProps> = ({ active = true, size = 270 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = size;
    const height = size + 34; // extra space for brass stand & floor shadow
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = width / 2;
    const cy = size / 2 + 2;
    const sphereR = size * 0.43;
    const balls = createBalls();
    let angle = 0;
    let rafId = 0;
    let lastTime = performance.now();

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

    const stepPhysics = (dt: number) => {
      const step = Math.min(dt, 2.2);
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        // Realistic air-jet blower swirl from the bottom pushing balls upward & spinning around
        const distXZ = Math.hypot(b.x, b.z) + 0.001;
        const jetBoost = b.y > 0.35 ? -0.0052 : -0.0018;
        b.vy += (0.0019 + jetBoost) * step; // balance gravity with blower jet
        // Tangential vortex swirl
        b.vx += (-b.z / distXZ) * 0.0028 * step;
        b.vz += (b.x / distXZ) * 0.0028 * step;
        // Occasional puff turbulence near bottom vent
        if (b.y > 0.55 && Math.random() < 0.28) {
          b.vy -= 0.018 + Math.random() * 0.016;
          b.vx += (Math.random() - 0.5) * 0.02;
          b.vz += (Math.random() - 0.5) * 0.02;
        }
        // Air drag
        b.vx *= 0.992;
        b.vy *= 0.992;
        b.vz *= 0.992;

        b.x += b.vx * step;
        b.y += b.vy * step;
        b.z += b.vz * step;
        b.spin += b.spinSpeed * step;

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

      if (!prefersReduced) {
        angle += 0.042 * Math.min(dt, 2);
        stepPhysics(dt);
      }

      ctx.clearRect(0, 0, width, height);

      // 1. Floor ambient drop shadow under drum stand
      const shadowGrad = ctx.createRadialGradient(cx, height - 10, 6, cx, height - 10, sphereR * 0.85);
      shadowGrad.addColorStop(0, 'rgba(245, 158, 11, 0.34)');
      shadowGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.48)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, height - 10, sphereR * 0.82, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Brushed gold pedestal stand + air nozzle at bottom
      const standGrad = ctx.createLinearGradient(cx - 42, cy + sphereR - 4, cx + 42, height - 10);
      standGrad.addColorStop(0, '#b45309');
      standGrad.addColorStop(0.5, '#fbbf24');
      standGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = standGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy + sphereR - 6);
      ctx.lineTo(cx + 22, cy + sphereR - 6);
      ctx.lineTo(cx + 50, height - 10);
      ctx.lineTo(cx - 50, height - 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Left/right spinning brass axle supports
      const postGrad = ctx.createLinearGradient(cx - sphereR - 12, cy, cx - sphereR, cy);
      postGrad.addColorStop(0, '#78350f');
      postGrad.addColorStop(0.5, '#fcd34d');
      postGrad.addColorStop(1, '#92400e');
      ctx.fillStyle = postGrad;
      ctx.fillRect(cx - sphereR - 11, cy - 10, 10, 20);
      ctx.fillRect(cx + sphereR + 1, cy - 10, 10, 20);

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

      // Subtle rising golden air-stream glow from bottom blower
      const airGrad = ctx.createRadialGradient(cx, cy + sphereR * 0.85, 4, cx, cy + sphereR * 0.5, sphereR * 0.65);
      airGrad.addColorStop(0, 'rgba(251, 191, 36, 0.25)');
      airGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = airGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
      ctx.fill();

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
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR - 11, Math.PI * 1.12, Math.PI * 1.44);
      ctx.stroke();

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size + 34 }}
      className="block drop-shadow-[0_18px_45px_rgba(245,158,11,0.38)]"
      aria-label="3D Lottery drum shuffling 75 balls"
    />
  );
};
