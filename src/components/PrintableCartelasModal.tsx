import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, QrCode, Star, X } from 'lucide-react';
import { BINGO_LETTERS } from '../data/constants';
import { Cartela } from '../types/bingo';
import { buildCartelaPhoneUrl } from '../utils/qrLinks';

interface PrintableCartelasModalProps {
  open: boolean;
  deck: Cartela[];
  hallName: string;
  logoDataUrl?: string | null;
  onClose: () => void;
}

export const PrintableCartelasModal: React.FC<PrintableCartelasModalProps> = ({
  open,
  deck,
  hallName,
  logoDataUrl,
  onClose,
}) => {
  const [fromId, setFromId] = useState(1);
  const [toId, setToId] = useState(12);
  const [showQr, setShowQr] = useState(true);
  const [qrMap, setQrMap] = useState<Record<number, string>>({});

  const cardsToPrint = useMemo(() => {
    const min = Math.max(1, Math.min(fromId, toId));
    const max = Math.min(deck.length, Math.max(fromId, toId));
    return deck.filter((c) => c.id >= min && c.id <= max);
  }, [deck, fromId, toId]);

  useEffect(() => {
    if (!open || !showQr) return;
    let cancelled = false;
    const missing = cardsToPrint.filter((c) => !qrMap[c.id]);
    if (missing.length === 0) return;

    (async () => {
      const updates: Record<number, string> = {};
      for (const card of missing) {
        if (cancelled) return;
        const url = buildCartelaPhoneUrl({ card, hallName, includeOfflineGrid: true });
        try {
          updates[card.id] = await QRCode.toDataURL(url, {
            width: 128,
            margin: 1,
            color: { dark: '#0f172a', light: '#ffffff' },
            errorCorrectionLevel: 'L',
          });
        } catch {
          // skip failed card
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setQrMap((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, showQr, cardsToPrint, hallName, qrMap]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-5 backdrop-blur-sm">
      <div className="my-auto flex max-h-[92vh] max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Toolbar (hidden in print) */}
        <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-lg font-extrabold">Printable Cartela Deck</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Clean red-gradient {hallName} cards with gold star FREE space — zero print errors or logo overlap.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)]">
              From
              <input
                type="number"
                min={1}
                max={deck.length}
                value={fromId}
                onChange={(e) => setFromId(Number(e.target.value) || 1)}
                className="font-mono-num w-16 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1.5 text-xs font-bold text-[var(--fg)]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)]">
              To
              <input
                type="number"
                min={1}
                max={deck.length}
                value={toId}
                onChange={(e) => setToId(Number(e.target.value) || 1)}
                className="font-mono-num w-16 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1.5 text-xs font-bold text-[var(--fg)]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setFromId(1);
                setToId(150);
              }}
              className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
            >
              1–150
            </button>
            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                showQr
                  ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-[var(--border)] text-[var(--fg-muted)]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              QR Codes
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF ({cardsToPrint.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable area */}
        <div className="flex-1 overflow-y-auto bg-slate-200/60 p-5 dark:bg-slate-900">
          <div
            id="printable-cartela-area"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {cardsToPrint.map((card) => (
              <div
                key={card.id}
                className="print-card-page overflow-hidden rounded-xl p-4 text-white shadow-lg"
                style={{
                  background: 'linear-gradient(160deg, #b91c1c 0%, #dc2626 48%, #7f1d1d 100%)',
                }}
              >
                {/* Clean separated brand row (zero overlap over B/I headers!) */}
                <div className="mb-2.5 flex items-center justify-between border-b border-white/20 pb-2">
                  <div className="flex items-center gap-1.5">
                    {logoDataUrl ? (
                      <img
                        src={logoDataUrl}
                        alt={hallName}
                        className="h-7 w-7 rounded-md bg-white/95 object-cover shadow-sm"
                      />
                    ) : (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white text-xs font-black text-red-700">
                        B
                      </span>
                    )}
                    <span className="text-xs font-extrabold tracking-wide text-white">
                      {hallName}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-amber-200">
                    75-BALL
                  </span>
                </div>

                {/* B I N G O header */}
                <div className="mb-1.5 grid grid-cols-5 gap-1.5 text-center text-xl font-black tracking-widest text-white">
                  {BINGO_LETTERS.map((l) => (
                    <div key={l}>{l}</div>
                  ))}
                </div>

                {/* 5x5 White Rounded Grid */}
                <div className="grid grid-cols-5 gap-1.5">
                  {card.grid.map((row, r) =>
                    row.map((val, c) => {
                      const isFree = r === 2 && c === 2;
                      return (
                        <div
                          key={`${r}-${c}`}
                          className="font-mono-num flex aspect-square items-center justify-center rounded-lg bg-white text-lg font-extrabold text-[#16223c] shadow-inner"
                        >
                          {isFree ? (
                            <Star className="h-6 w-6 fill-amber-400 text-amber-500" />
                          ) : (
                            val
                          )}
                        </div>
                      );
                    }),
                  )}
                </div>

                {/* Bottom yellow Card No label + Optional Offline Phone QR Code */}
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/20 pt-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold text-amber-300">
                      FREE = GOLD STAR
                    </div>
                    <div className="font-mono-num text-sm font-black text-white">
                      Card No {card.id}
                    </div>
                    {showQr && (
                      <div className="mt-0.5 text-[9px] font-semibold text-white/80 leading-tight">
                        Scan QR to play on phone
                      </div>
                    )}
                  </div>
                  {showQr && qrMap[card.id] && (
                    <div className="shrink-0 rounded-md bg-white p-1 shadow-sm">
                      <img
                        src={qrMap[card.id]}
                        alt={`QR code for cartela ${card.id}`}
                        className="h-14 w-14 block"
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
