import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Hand, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { getLetterForNumber } from '../data/constants';
import { calculateCancelRefund, validateCancelReason, verifyShuffleCommit } from '../utils/gameRules';

interface CancelRoundModalProps {
  open: boolean;
  roundNumber: number;
  deductedFee: number;
  ballsCalled: number;
  hasWinningCard: boolean;
  onClose: () => void;
  onConfirmCancel: (reason: string) => void;
}

export const CancelRoundModal: React.FC<CancelRoundModalProps> = ({
  open,
  roundNumber,
  deductedFee,
  ballsCalled,
  hasWinningCard,
  onClose,
  onConfirmCancel,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const { refundAmount, eligible, reason: refundNote } = calculateCancelRefund(
    deductedFee,
    ballsCalled,
    hasWinningCard,
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCancelReason(reason);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    onConfirmCancel(check.reason);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-red-500/40 bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="text-base font-extrabold">Cancel Round #{roundNumber}</h2>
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-4 p-5">
          <div
            className={`rounded-xl border p-3.5 text-xs space-y-1 ${
              eligible
                ? 'border-amber-500/35 bg-amber-500/10'
                : 'border-red-500/40 bg-red-500/10'
            }`}
          >
            <div
              className={`font-bold ${
                eligible ? 'text-amber-800 dark:text-amber-300' : 'text-red-700 dark:text-red-300'
              }`}
            >
              {eligible ? 'Bet Credit Refund Eligible' : 'No Credit Refund'}
            </div>
            <p className="text-[var(--fg)]">
              Package balance refund:{' '}
              <strong className="font-mono-num">{refundAmount.toLocaleString()} ብር</strong>.{' '}
              {refundNote} Refund applies only if fewer than 5 balls were called and no card has
              won. The cancellation ({ballsCalled} ball(s) drawn) and reason will always be saved in
              Reports.
            </p>
          </div>

          <div>
            <label htmlFor="cancel-reason-input" className="mb-1.5 block text-xs font-bold text-[var(--fg-muted)]">
              Reason for cancelling (required)
            </label>
            <textarea
              id="cancel-reason-input"
              rows={3}
              autoFocus
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Wrong cartela count entered, power outage, audio failure..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-sm focus:border-red-500 focus:outline-none"
            />
            {error && <p className="mt-1.5 text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Keep Round Active
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-red-500 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {eligible ? 'Confirm Cancel & Refund' : 'Confirm Cancel (No Refund)'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ManualCallConfirmModalProps {
  ballNumber: number | null;
  onCancel: () => void;
  onConfirm: (num: number) => void;
}

export const ManualCallConfirmModal: React.FC<ManualCallConfirmModalProps> = ({
  ballNumber,
  onCancel,
  onConfirm,
}) => {
  if (ballNumber === null) return null;
  const letter = getLetterForNumber(ballNumber);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <Hand className="h-5 w-5" />
            <h2 className="text-base font-extrabold">Confirm Manual Ball Call</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 p-5 text-center">
          <div className="mx-auto flex h-20 w-20 flex-col items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow-lg">
            <span className="text-xs font-extrabold">{letter}</span>
            <span className="font-mono-num text-3xl font-black leading-none">{ballNumber}</span>
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Call <strong>{letter}-{ballNumber}</strong> manually? This overrides the shuffled draw order
            and will be permanently marked as <strong className="text-[var(--fg)]">manual</strong> in the round log.
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(ballNumber)}
              className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Call {letter}-{ballNumber} (Manual)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ShuffleProofModalProps {
  open: boolean;
  roundNumber: number;
  commitHash?: string;
  nonce?: string;
  revealedOrder?: number[];
  isRoundActive: boolean;
  onClose: () => void;
}

export const ShuffleProofModal: React.FC<ShuffleProofModalProps> = ({
  open,
  roundNumber,
  commitHash,
  nonce,
  revealedOrder,
  isRoundActive,
  onClose,
}) => {
  const [verifyState, setVerifyState] = useState<'idle' | 'valid' | 'invalid'>('idle');

  useEffect(() => {
    setVerifyState('idle');
  }, [open, commitHash, nonce]);

  if (!open) return null;

  const canReveal = !isRoundActive && Array.isArray(revealedOrder) && revealedOrder.length === 75 && !!nonce;

  const handleVerify = async () => {
    if (!canReveal || !commitHash || !nonce || !revealedOrder) return;
    const ok = await verifyShuffleCommit(revealedOrder, nonce, commitHash);
    setVerifyState(ok ? 'valid' : 'invalid');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
            <h2 className="text-base font-extrabold">Fairness Proof · Round #{roundNumber}</h2>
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

        <div className="flex-1 overflow-y-auto space-y-4 p-5 text-xs">
          <div>
            <div className="mb-1 font-bold text-[var(--fg-muted)]">Pre-round SHA-256 Commit Hash</div>
            <div className="break-all rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 font-mono-num text-[11px]">
              {commitHash || 'No commitment recorded for this round.'}
            </div>
            <p className="mt-1 text-[var(--fg-muted)]">
              Saved before ball #1 using <span className="font-mono-num">crypto.getRandomValues</span>.
            </p>
          </div>

          {canReveal ? (
            <>
              <div>
                <div className="mb-1 font-bold text-[var(--fg-muted)]">Revealed Nonce</div>
                <div className="break-all rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 font-mono-num text-[11px]">
                  {nonce}
                </div>
              </div>
              <div>
                <div className="mb-1 font-bold text-[var(--fg-muted)]">Revealed 75-Ball Order</div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 font-mono-num text-[11px] leading-relaxed">
                  {revealedOrder!.map((n) => `${getLetterForNumber(n)}-${n}`).join(', ')}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleVerify}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500 cursor-pointer"
                >
                  Verify SHA-256 Match
                </button>
                {verifyState === 'valid' && (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Verified exact match
                  </span>
                )}
                {verifyState === 'invalid' && (
                  <span className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400">
                    <AlertTriangle className="h-4 w-4" />
                    Hash mismatch!
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
              {isRoundActive
                ? 'The full shuffled order and nonce remain hidden while the round is active, and will be revealed automatically when the round finishes or is cancelled.'
                : 'No shuffle reveal was stored for this legacy round.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
