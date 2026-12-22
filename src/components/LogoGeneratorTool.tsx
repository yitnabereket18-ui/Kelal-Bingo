import React, { useCallback, useEffect, useRef, useState } from 'react';
import { appAssetUrl } from '../data/constants';
import { Check, Download, Image as ImageIcon, RotateCcw, Shuffle, Upload } from 'lucide-react';

type LogoTemplateId = 'royal_seal' | 'happy_badge' | 'shield_crest' | 'star_ring' | 'diamond_emblem' | 'minimal_mono';
type LogoIconId = 'ball' | 'star' | 'crown' | 'trophy' | 'diamond' | 'clover';

interface Palette {
  id: string;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
}

const PALETTES: Palette[] = [
  { id: 'crimson_gold', label: 'Crimson Gold', primary: '#b91c1c', secondary: '#7f1d1d', accent: '#fbbf24', text: '#ffffff' },
  { id: 'emerald_gold', label: 'Emerald Hall', primary: '#047857', secondary: '#064e3b', accent: '#fbbf24', text: '#ffffff' },
  { id: 'midnight_gold', label: 'Midnight Navy', primary: '#1e2e4f', secondary: '#0b1120', accent: '#f59e0b', text: '#f8fafc' },
  { id: 'highland_tri', label: 'Highland Crest', primary: '#15803d', secondary: '#b91c1c', accent: '#facc15', text: '#ffffff' },
  { id: 'royal_amber', label: 'Royal Amber', primary: '#d97706', secondary: '#78350f', accent: '#fef08a', text: '#ffffff' },
  { id: 'obsidian', label: 'Obsidian Clean', primary: '#1e293b', secondary: '#090d16', accent: '#e2e8f0', text: '#ffffff' },
];

const TEMPLATES: Array<{ id: LogoTemplateId; label: string }> = [
  { id: 'royal_seal', label: 'Gold Seal' },
  { id: 'happy_badge', label: 'Classic Badge' },
  { id: 'shield_crest', label: 'Hall Shield' },
  { id: 'star_ring', label: 'Starburst' },
  { id: 'diamond_emblem', label: 'Diamond' },
  { id: 'minimal_mono', label: 'Minimal' },
];

const ICONS: Array<{ id: LogoIconId; label: string }> = [
  { id: 'ball', label: 'Ball 75' },
  { id: 'star', label: 'Star' },
  { id: 'crown', label: 'Crown' },
  { id: 'trophy', label: 'Trophy' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'clover', label: 'Clover' },
];

function drawIconPath(
  ctx: CanvasRenderingContext2D,
  icon: LogoIconId,
  cx: number,
  cy: number,
  r: number,
  color: string,
  primary: string,
  initials: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  if (icon === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.45;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 0.55);
    ctx.lineTo(-r * 0.95, -r * 0.45);
    ctx.lineTo(-r * 0.42, r * 0.05);
    ctx.lineTo(0, -r * 0.72);
    ctx.lineTo(r * 0.42, r * 0.05);
    ctx.lineTo(r * 0.95, -r * 0.45);
    ctx.lineTo(r * 0.95, r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-r * 0.95, r * 0.65, r * 1.9, r * 0.18);
  } else if (icon === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.95);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r * 0.95);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'trophy') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, -r * 0.75);
    ctx.lineTo(r * 0.58, -r * 0.75);
    ctx.lineTo(r * 0.42, r * 0.05);
    ctx.quadraticCurveTo(0, r * 0.35, -r * 0.42, r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-r * 0.14, r * 0.18, r * 0.28, r * 0.45);
    ctx.fillRect(-r * 0.48, r * 0.6, r * 0.96, r * 0.2);
    ctx.lineWidth = r * 0.14;
    ctx.beginPath();
    ctx.arc(-r * 0.56, -r * 0.35, r * 0.26, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.56, -r * 0.35, r * 0.26, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
  } else if (icon === 'clover') {
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * r * 0.38, Math.sin(ang) * r * 0.38, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(-r * 0.08, r * 0.35, r * 0.16, r * 0.55);
  } else {
    // Classic 3D glossy Bingo Ball
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.1, 0, 0, r * 0.98);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#f1f5f9');
    grad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = r * 0.11;
    ctx.stroke();

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(r * 0.62)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials.slice(0, 2).toUpperCase() || '75', 0, r * 0.04);
  }

  ctx.restore();
}

function renderLogoCanvas(
  canvas: HTMLCanvasElement,
  opts: {
    template: LogoTemplateId;
    palette: Palette;
    icon: LogoIconId;
    title: string;
    tagline: string;
    monogram: string;
  },
) {
  const size = 512;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { template, palette, icon, title, tagline, monogram } = opts;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const bgGrad = ctx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, palette.primary);
  bgGrad.addColorStop(1, palette.secondary);

  if (template === 'royal_seal') {
    // Scalloped outer gold seal
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    const teeth = 28;
    for (let i = 0; i <= teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const rad = i % 2 === 0 ? 242 : 224;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 208, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 188, 0, Math.PI * 2);
    ctx.stroke();

    drawIconPath(ctx, icon, cx, cy - 42, 74, palette.accent, palette.primary, monogram);

    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.font = '900 42px system-ui, -apple-system, sans-serif';
    ctx.fillText(title.toUpperCase().slice(0, 14), cx, cy + 86);

    if (tagline.trim()) {
      ctx.fillStyle = palette.accent;
      ctx.font = '800 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(tagline.toUpperCase().slice(0, 18), cx, cy + 124);
    }
  } else if (template === 'shield_crest') {
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.moveTo(cx, 28);
    ctx.lineTo(448, 86);
    ctx.lineTo(426, 290);
    ctx.quadraticCurveTo(380, 424, cx, 486);
    ctx.quadraticCurveTo(132, 424, 86, 290);
    ctx.lineTo(64, 86);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 18;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, 54);
    ctx.lineTo(420, 106);
    ctx.lineTo(400, 284);
    ctx.quadraticCurveTo(360, 400, cx, 456);
    ctx.quadraticCurveTo(152, 400, 112, 284);
    ctx.lineTo(92, 106);
    ctx.closePath();
    ctx.stroke();

    drawIconPath(ctx, icon, cx, 190, 74, palette.accent, palette.primary, monogram);

    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.font = '900 40px system-ui, -apple-system, sans-serif';
    ctx.fillText(title.toUpperCase().slice(0, 12), cx, 326);
    if (tagline.trim()) {
      ctx.fillStyle = palette.accent;
      ctx.font = '800 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(tagline.toUpperCase().slice(0, 16), cx, 364);
    }
  } else if (template === 'diamond_emblem') {
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.moveTo(cx, 22);
    ctx.lineTo(490, cy);
    ctx.lineTo(cx, 490);
    ctx.lineTo(22, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 18;
    ctx.stroke();

    drawIconPath(ctx, icon, cx, cy - 52, 68, palette.accent, palette.primary, monogram);

    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.font = '900 36px system-ui, -apple-system, sans-serif';
    ctx.fillText(title.toUpperCase().slice(0, 12), cx, cy + 72);
    if (tagline.trim()) {
      ctx.fillStyle = palette.accent;
      ctx.font = '800 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(tagline.toUpperCase().slice(0, 14), cx, cy + 108);
    }
  } else if (template === 'star_ring') {
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.fill();

    // Sunburst rays
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-22, -230);
      ctx.lineTo(22, -230);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    drawIconPath(ctx, icon, cx, cy - 48, 78, palette.accent, palette.primary, monogram);

    ctx.fillStyle = '#0f172a';
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.roundRect(72, cy + 44, 368, 74, 18);
    ctx.fill();

    ctx.fillStyle = palette.secondary;
    ctx.textAlign = 'center';
    ctx.font = '900 38px system-ui, -apple-system, sans-serif';
    ctx.fillText(title.toUpperCase().slice(0, 14), cx, cy + 94);

    if (tagline.trim()) {
      ctx.fillStyle = palette.text;
      ctx.font = '800 21px system-ui, -apple-system, sans-serif';
      ctx.fillText(tagline.toUpperCase().slice(0, 18), cx, cy + 158);
    }
  } else if (template === 'minimal_mono') {
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(28, 28, 456, 456, 108);
    ctx.fill();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(56, 56, 400, 400, 84);
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.textAlign = 'center';
    ctx.font = '900 176px system-ui, -apple-system, sans-serif';
    ctx.fillText(monogram.toUpperCase().slice(0, 2) || 'HB', cx, cy + 28);

    ctx.fillStyle = palette.text;
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(title.toUpperCase().slice(0, 14), cx, 396);
  } else {
    // Classic Happy Badge rounded square
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(26, 26, 460, 460, 96);
    ctx.fill();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 16;
    ctx.stroke();

    drawIconPath(ctx, icon, cx, 192, 84, palette.accent, palette.primary, monogram);

    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.font = '900 48px system-ui, -apple-system, sans-serif';
    ctx.fillText(title.toUpperCase().slice(0, 12), cx, 344);

    if (tagline.trim()) {
      ctx.fillStyle = palette.accent;
      ctx.font = '800 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(tagline.toUpperCase().slice(0, 18), cx, 394);
    }
  }
}

interface LogoGeneratorToolProps {
  hallName: string;
  currentLogoDataUrl: string | null;
  onApplyLogo: (dataUrl: string | null) => void;
  onNotify?: (text: string, tone?: 'success' | 'info' | 'error') => void;
  compact?: boolean;
}

export const LogoGeneratorTool: React.FC<LogoGeneratorToolProps> = ({
  hallName,
  currentLogoDataUrl,
  onApplyLogo,
  onNotify,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const defaultMonogram = (hallName || 'HB')
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'HB';

  const [template, setTemplate] = useState<LogoTemplateId>('royal_seal');
  const [paletteId, setPaletteId] = useState<string>('crimson_gold');
  const [icon, setIcon] = useState<LogoIconId>('ball');
  const [title, setTitle] = useState(hallName || 'Happy Bingo');
  const [tagline, setTagline] = useState('75-BALL HALL');
  const [monogram, setMonogram] = useState(defaultMonogram);
  const [justApplied, setJustApplied] = useState(false);

  const palette = PALETTES.find((p) => p.id === paletteId) ?? PALETTES[0];

  useEffect(() => {
    setTitle(hallName || 'Happy Bingo');
  }, [hallName]);

  const redraw = useCallback(() => {
    if (!canvasRef.current) return;
    renderLogoCanvas(canvasRef.current, { template, palette, icon, title, tagline, monogram });
  }, [template, palette, icon, title, tagline, monogram]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const handleApplyGenerated = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    onApplyLogo(dataUrl);
    setJustApplied(true);
    setTimeout(() => setJustApplied(false), 1800);
    onNotify?.('Custom hall logo applied to headers & printed cartelas', 'success');
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const a = document.createElement('a');
    a.href = canvasRef.current.toDataURL('image/png');
    a.download = `${(title || 'happy-bingo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-logo.png`;
    a.click();
    onNotify?.('Downloaded 512×512 PNG hall logo', 'info');
  };

  const handleUploadImage = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onApplyLogo(reader.result);
        onNotify?.('Uploaded custom logo image and applied everywhere', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRandomize = () => {
    const t = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)];
    const p = PALETTES[Math.floor(Math.random() * PALETTES.length)];
    const ic = ICONS[Math.floor(Math.random() * ICONS.length)];
    setTemplate(t.id);
    setPaletteId(p.id);
    setIcon(ic.id);
  };

  return (
    <div className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${compact ? 'p-5' : 'p-6'} space-y-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Hall Logo Generator</h2>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            Design or upload a branded emblem for screen headers, login screen, and printed cartela cards. Works 100% offline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRandomize}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-semibold hover:border-amber-500 cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Shuffle Style
          </button>
          {currentLogoDataUrl && (
            <button
              type="button"
              onClick={() => {
                onApplyLogo(null);
                onNotify?.('Reset to default Happy Bingo icon', 'info');
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Preview Column */}
        <div className="flex flex-col items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 lg:col-span-5">
          <canvas
            ref={canvasRef}
            className="h-48 w-48 rounded-2xl shadow-xl sm:h-56 sm:w-56"
            aria-label="Live logo preview"
          />

          <div className="flex w-full items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={currentLogoDataUrl || appAssetUrl('icon.svg')}
                alt="Currently active hall logo"
                className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] object-cover bg-white/5"
              />
              <div className="min-w-0">
                <div className="truncate text-[11px] font-bold">Currently Applied</div>
                <div className="truncate text-[10px] text-[var(--fg-muted)]">
                  {currentLogoDataUrl ? 'Custom branded logo' : 'Default icon'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold hover:border-amber-500 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              PNG
            </button>
          </div>
        </div>

        {/* Controls Column */}
        <div className="flex flex-col justify-between gap-4 lg:col-span-7">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[var(--fg-muted)]">Brand / Hall Name</label>
                <input
                  type="text"
                  maxLength={18}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--fg-muted)]">Monogram</label>
                <input
                  type="text"
                  maxLength={3}
                  value={monogram}
                  onChange={(e) => setMonogram(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-center text-sm font-extrabold uppercase"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--fg-muted)]">Tagline (optional)</label>
              <input
                type="text"
                maxLength={20}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. 75-BALL HALL"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold"
              />
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--fg-muted)]">Emblem Shape</div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      template === t.id
                        ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500/50'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--fg-muted)]">Color Palette</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PALETTES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPaletteId(p.id)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                        paletteId === p.id
                          ? 'border-amber-500 ring-1 ring-amber-500/40 bg-[var(--surface-raised)]'
                          : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500/50'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                        style={{ background: `linear-gradient(135deg, ${p.primary}, ${p.accent})` }}
                      />
                      <span className="truncate">{p.label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--fg-muted)]">Center Emblem</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ICONS.map((ic) => (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => setIcon(ic.id)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                        icon === ic.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500/50'
                      }`}
                    >
                      {ic.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleApplyGenerated}
              className="inline-flex flex-1 min-w-[180px] items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--brand-hover)] cursor-pointer"
            >
              {justApplied ? <Check className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
              {justApplied ? 'Applied to App & Cards!' : 'Apply Logo Everywhere'}
            </button>
            <input
              ref={uploadRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                handleUploadImage(f);
              }}
            />
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2.5 text-xs font-bold hover:border-amber-500 cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Image
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
