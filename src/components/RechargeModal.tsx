import React, { useCallback, useRef, useState } from 'react';
import { CheckCircle2, Coins, FileUp, KeyRound, QrCode, X } from 'lucide-react';
import { QrPackageScanner } from './QrPackageScanner';

interface RechargeModalProps {
  open: boolean;
  currentBalance: number;
  onClose: () => void;
  onRedeemCode: (code: string) => Promise<{ ok: boolean; message: string }>;
  onRedeemFile: (rawText: string, fileName: string) => Promise<{ ok: boolean; message: string }>;
  onRedeemCartelaFile?: (rawText: string, fileName: string) => Promise<{ ok: boolean; message: string }>;
}

export const RechargeModal: React.FC<RechargeModalProps> = ({
  open,
  currentBalance,
  onClose,
  onRedeemCode,
  onRedeemFile,
  onRedeemCartelaFile,
}) => {
  const [tab, setTab] = useState<'code' | 'file' | 'qr'>('code');
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setCode('');
      setFeedback(null);
    }
  }, [open]);

  const routePackageText = useCallback(
    async (rawText: string, sourceName: string) => {
      let format: string | undefined;
      try {
        const parsed = JSON.parse(rawText) as { format?: string };
        format = parsed?.format;
      } catch {
        // Let verifyCoinPackage return a helpful error below
      }

      if (format === 'HAPPY_BINGO_KMTF_V1') {
        if (!onRedeemCartelaFile) {
          return {
            ok: false,
            message: 'Cartela unlock (.kmtf) QR detected. Open Settings → Cartela Deck to unlock.',
          };
        }
        return onRedeemCartelaFile(rawText, sourceName);
      }
      return onRedeemFile(rawText, sourceName);
    },
    [onRedeemCartelaFile, onRedeemFile],
  );

  const handleQrDecoded = useCallback(
    async (rawText: string, sourceName: string) => {
      if (busy) return;
      setBusy(true);
      setFeedback(null);
      try {
        const res = await routePackageText(rawText, sourceName);
        setFeedback(res);
      } finally {
        setBusy(false);
      }
    },
    [busy, routePackageText],
  );

  if (!open) return null;

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onRedeemCode(code);
      setFeedback(res);
      if (res.ok) setCode('');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const res = await routePackageText(text, file.name);
      setFeedback(res);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/65 p-3 sm:p-4 backdrop-blur-sm">
      <div className="my-auto flex max-h-[92vh] max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Coins className="h-5 w-5 text-amber-500" />
            <div>
              <h2 className="text-lg font-extrabold">Recharge Coins</h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Current balance:{' '}
                <strong className="font-mono-num">{currentBalance.toLocaleString()} ብር</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* 3-tab Segmented control */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('code');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                tab === 'code'
                  ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Code</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('file');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                tab === 'file'
                  ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <FileUp className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('qr');
                setFeedback(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                tab === 'qr'
                  ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Scan QR</span>
            </button>
          </div>

          {tab === 'code' && (
            <form onSubmit={submitCode} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                  Enter developer-issued recharge code
                </label>
                <input
                  type="text"
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="HB2-500-ALL-XXXXXX-XXXXXXXXXXXX"
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5 text-xs font-bold tracking-wider uppercase focus:border-[var(--brand)] focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-[var(--fg-muted)]">
                  Short codes verify online. For 100% offline halls, switch to{' '}
                  <strong>File (.bmn)</strong> or <strong>Scan QR</strong>.
                </p>
              </div>
              <button
                type="submit"
                disabled={busy || !code.trim()}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
              >
                {busy ? 'Verifying...' : 'Redeem Code'}
              </button>
            </form>
          )}

          {tab === 'file' && (
            <div className="space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept=".bmn,.kmtf,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleFile(f);
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFile(e.dataTransfer.files?.[0]);
                }}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-raised)] px-6 py-10 text-center transition hover:border-amber-500 hover:bg-amber-500/5 cursor-pointer"
              >
                <FileUp className="h-8 w-8 text-amber-500" />
                <div className="text-sm font-bold">Select or drop a .bmn or .kmtf file</div>
                <div className="text-xs text-[var(--fg-muted)]">
                  Signed single-use offline coin recharge or cartela unlock package
                </div>
              </button>
            </div>
          )}

          {tab === 'qr' && (
            <QrPackageScanner
              active={open && tab === 'qr'}
              onDecoded={(raw, src) => {
                void handleQrDecoded(raw, src);
              }}
              onError={(msg) => setFeedback({ ok: false, message: msg })}
            />
          )}

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-300'
              }`}
            >
              {feedback.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
