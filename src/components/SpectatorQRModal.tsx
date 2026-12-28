import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  QrCode,
  RefreshCw,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { Cartela } from '../types/bingo';
import {
  buildCartelaPhoneUrl,
  buildSpectatorWatchUrl,
  getRecommendedShareBaseUrl,
  isPrivateDevOrigin,
} from '../utils/qrLinks';

interface SpectatorQRModalProps {
  open: boolean;
  roomCode: string | null;
  roomBusy: boolean;
  roomError: string | null;
  hallName: string;
  deck: Cartela[];
  selectedCartelaIds: number[];
  onClose: () => void;
  onRegenerateRoom: () => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export const SpectatorQRModal: React.FC<SpectatorQRModalProps> = ({
  open,
  roomCode,
  roomBusy,
  roomError,
  hallName,
  deck,
  selectedCartelaIds,
  onClose,
  onRegenerateRoom,
  onNotify,
}) => {
  const [tab, setTab] = useState<'hall' | 'card'>('hall');
  const [cardIdInput, setCardIdInput] = useState<number>(() => selectedCartelaIds[0] || 1);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [includeOfflineGrid, setIncludeOfflineGrid] = useState(false);
  const [customBaseUrl, setCustomBaseUrl] = useState<string>(() => getRecommendedShareBaseUrl());
  const [showBaseEditor, setShowBaseEditor] = useState(false);

  const runningOnPrivateDev = useMemo(() => isPrivateDevOrigin(), []);

  useEffect(() => {
    if (open && selectedCartelaIds.length > 0 && !selectedCartelaIds.includes(cardIdInput)) {
      setCardIdInput(selectedCartelaIds[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedCartelaIds]);

  const selectedCard = useMemo(() => {
    return deck.find((c) => c.id === cardIdInput) || deck[0] || null;
  }, [deck, cardIdInput]);

  const shareUrl = useMemo(() => {
    if (tab === 'hall') {
      return roomCode ? buildSpectatorWatchUrl(roomCode, customBaseUrl) : '';
    }
    if (!selectedCard) return '';
    return buildCartelaPhoneUrl({
      card: selectedCard,
      hallName,
      roomCode,
      baseUrl: customBaseUrl,
      includeOfflineGrid,
    });
  }, [tab, roomCode, selectedCard, hallName, customBaseUrl, includeOfflineGrid]);

  useEffect(() => {
    let active = true;
    if (!open || !shareUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(shareUrl, {
      width: 360,
      margin: 3,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, shareUrl]);

  if (!open) return null;

  const copyLink = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    onNotify('Phone link copied to clipboard', 'info');
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Sticky Header with Back + X always visible */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              aria-label="Back to Caller Board"
              title="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <QrCode className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold leading-tight">
                Phone Live Board &amp; Cartela QR
              </h2>
              <p className="truncate text-[11px] text-[var(--fg-muted)]">
                Scan to watch called balls live or open a phone cartela
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close QR modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Private Dev Origin Helper Banner */}
          {runningOnPrivateDev && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <div className="min-w-0 flex-1">
                Using public preview link (<strong className="font-mono-num">ais-pre-</strong>) so phones can scan without login walls.{' '}
                <button
                  type="button"
                  onClick={() => setShowBaseEditor((v) => !v)}
                  className="font-bold underline cursor-pointer"
                >
                  {showBaseEditor ? 'Hide URL' : 'Change base URL'}
                </button>
              </div>
            </div>
          )}

          {showBaseEditor && (
            <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3">
              <label className="block text-[11px] font-bold text-[var(--fg-muted)]">
                QR Base URL (for hall Wi-Fi IP or deployed domain)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="https://your-hall-domain.com/"
                  className="font-mono-num min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setCustomBaseUrl(getRecommendedShareBaseUrl())}
                  className="shrink-0 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] font-bold hover:border-amber-500 cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {/* Segmented Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab('hall')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                tab === 'hall'
                  ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Live Hall Board
            </button>
            <button
              type="button"
              onClick={() => setTab('card')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                tab === 'card'
                  ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Single Cartela QR
            </button>
          </div>

          {tab === 'card' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--fg-muted)]">
                  Cartela Number to Share
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fg-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeOfflineGrid}
                    onChange={(e) => setIncludeOfflineGrid(e.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  Embed custom grid (denser QR)
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={deck.length}
                  value={cardIdInput}
                  onChange={(e) => {
                    const n = Math.max(1, Math.min(deck.length, Number(e.target.value) || 1));
                    setCardIdInput(n);
                  }}
                  className="font-mono-num w-20 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-sm font-bold"
                />
                {selectedCartelaIds.slice(0, 6).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCardIdInput(id)}
                    className={`font-mono-num rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                      cardIdInput === id
                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500'
                    }`}
                  >
                    #{id}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Crisp QR Code Showcase */}
          <div className="flex flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-center">
            {tab === 'hall' && roomError && (
              <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                {roomError}
              </div>
            )}

            <div className="flex h-[204px] w-[204px] items-center justify-center rounded-2xl bg-white p-2.5 shadow-md">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={tab === 'hall' ? 'Live hall spectator QR code' : `Cartela #${cardIdInput} QR code`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs font-semibold text-slate-500">
                  {roomBusy ? 'Creating live room...' : 'Generating QR code...'}
                </span>
              )}
            </div>

            <div className="mt-2.5 text-xs">
              {tab === 'hall' && roomCode ? (
                <span>
                  Room Code:{' '}
                  <strong className="font-mono-num text-base tracking-widest text-amber-600 dark:text-amber-400">
                    {roomCode}
                  </strong>
                </span>
              ) : (
                <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                  Cartela #{cardIdInput} {roomCode ? `· Room ${roomCode}` : '· Built-in Card'}
                </span>
              )}
            </div>

            {shareUrl && (
              <div className="mt-2.5 flex w-full items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="font-mono-num min-w-0 flex-1 bg-transparent text-[11px] text-[var(--fg-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}

            {!runningOnPrivateDev && (
              <button
                type="button"
                onClick={() => setShowBaseEditor((v) => !v)}
                className="mt-2 text-[11px] font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] underline cursor-pointer"
              >
                {showBaseEditor ? 'Hide base URL' : 'Edit QR base URL (for LAN / custom domain)'}
              </button>
            )}
          </div>
        </div>

        {/* Sticky Footer with Back / Close always visible */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3">
          <button
            type="button"
            onClick={onRegenerateRoom}
            disabled={roomBusy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${roomBusy ? 'animate-spin' : ''}`} />
            New Room Code
          </button>

          <div className="flex items-center gap-2">
            {shareUrl && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs font-bold hover:border-amber-500"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[var(--fg)] px-4 py-2 text-xs font-bold text-[var(--bg)] hover:opacity-90 cursor-pointer"
            >
              Back to Board
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
