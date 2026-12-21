import React, { useState } from 'react';
import { Check, Coins, Copy, Download, Grid3X3, KeyRound, Package, ShieldCheck, UserPlus } from 'lucide-react';
import {
  ActivationPackage,
  CartelaUnlockPackage,
  CoinRechargePackage,
  IssuedPackageRecord,
} from '../types/bingo';
import { downloadTextFile, formatIdRanges } from '../utils/packageCrypto';

interface PackageStudioViewProps {
  authToken: string;
  issuedPackages: IssuedPackageRecord[];
  onRecordIssued: (rec: IssuedPackageRecord) => void;
  onSessionExpired: () => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export const PackageStudioView: React.FC<PackageStudioViewProps> = ({
  authToken,
  issuedPackages,
  onRecordIssued,
  onSessionExpired,
  onNotify,
}) => {
  const [tab, setTab] = useState<'kmtf' | 'bmn' | 'code' | 'hba'>('kmtf');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Shared device-lock + commission fields
  const [hallIdLock, setHallIdLock] = useState('*');
  const [commissionNote, setCommissionNote] = useState('');

  // KMTF cartela package state
  const [kTarget, setKTarget] = useState('*');
  const [kFrom, setKFrom] = useState(1);
  const [kTo, setKTo] = useState(50);
  const [kLabel, setKLabel] = useState('');

  // BMN coin file state
  const [bTarget, setBTarget] = useState('*');
  const [bCoins, setBCoins] = useState(1000);
  const [bLabel, setBLabel] = useState('');

  // Recharge text code state
  const [cCoins, setCCoins] = useState(500);
  const [lastCode, setLastCode] = useState<string | null>(null);

  // HBA activation state
  const [aUsername, setAUsername] = useState('');
  const [aDisplayName, setADisplayName] = useState('');
  const [aCoins, setACoins] = useState(500);
  const [aCardsCount, setACardsCount] = useState(50);

  const copyText = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    onNotify('Copied to clipboard', 'info');
    setTimeout(() => setCopiedId(null), 1600);
  };

  const postSigned = async <T,>(url: string, body: Record<string, unknown>): Promise<T | null> => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        onSessionExpired();
        return null;
      }
      const data = (await res.json()) as T & { error?: string };
      if (!res.ok) {
        onNotify(data.error || 'Could not sign package.', 'error');
        return null;
      }
      return data;
    } catch {
      onNotify('Server unreachable. Connect to sign packages.', 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateKmtf = async (e: React.FormEvent) => {
    e.preventDefault();
    const min = Math.max(1, Math.min(kFrom, kTo));
    const max = Math.min(200, Math.max(kFrom, kTo));
    const ids = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    const pkg = await postSigned<CartelaUnlockPackage>('/api/admin/sign/kmtf', {
      targetUsername: kTarget || '*',
      hallId: hallIdLock || '*',
      cartelaIds: ids,
      label: kLabel || `Cartelas ${min}-${max}`,
      commissionNote: commissionNote || undefined,
    });
    if (!pkg) return;

    const raw = JSON.stringify(pkg, null, 2);
    const filename = `cartelas-${min}-${max}-${pkg.pkgId}.kmtf`;
    downloadTextFile(filename, raw);
    onRecordIssued({
      pkgId: pkg.pkgId,
      kind: 'kmtf',
      issuedAt: pkg.issuedAt,
      targetUsername: pkg.targetUsername,
      hallId: pkg.hallId,
      commissionNote: pkg.commissionNote,
      summary: `Unlock ${ids.length} cartelas (${formatIdRanges(ids)})`,
      codeOrFileName: filename,
      rawPayload: raw,
    });
    onNotify(`Signed & downloaded ${filename}`, 'success');
  };

  const handleGenerateBmn = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeCoins = Math.max(10, Math.round(bCoins));
    const pkg = await postSigned<CoinRechargePackage>('/api/admin/sign/bmn', {
      targetUsername: bTarget || '*',
      hallId: hallIdLock || '*',
      coins: safeCoins,
      label: bLabel || `${safeCoins} ETB Recharge`,
      commissionNote: commissionNote || undefined,
    });
    if (!pkg) return;

    const raw = JSON.stringify(pkg, null, 2);
    const filename = `recharge-${safeCoins}etb-${pkg.pkgId}.bmn`;
    downloadTextFile(filename, raw);
    onRecordIssued({
      pkgId: pkg.pkgId,
      kind: 'bmn',
      issuedAt: pkg.issuedAt,
      targetUsername: pkg.targetUsername,
      hallId: pkg.hallId,
      commissionNote: pkg.commissionNote,
      summary: `Recharge ${safeCoins.toLocaleString()} ETB`,
      codeOrFileName: filename,
      rawPayload: raw,
    });
    onNotify(`Signed & downloaded ${filename}`, 'success');
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await postSigned<{
      code: string;
      pkgId: string;
      coins: number;
      hallId: string;
      commissionNote?: string;
      issuedAt: string;
    }>('/api/admin/sign/code', {
      coins: cCoins,
      hallId: hallIdLock || '*',
      commissionNote: commissionNote || undefined,
    });
    if (!res) return;

    setLastCode(res.code);
    onRecordIssued({
      pkgId: res.pkgId,
      kind: 'code',
      issuedAt: res.issuedAt,
      targetUsername: '*',
      hallId: res.hallId,
      commissionNote: res.commissionNote,
      summary: `Code for ${res.coins.toLocaleString()} ETB`,
      codeOrFileName: res.code,
      rawPayload: res.code,
    });
    onNotify(`Signed code ${res.code}`, 'success');
  };

  const handleGenerateHba = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aUsername.trim().length < 3) {
      onNotify('Enter a username of at least 3 characters.', 'error');
      return;
    }
    const ids = Array.from({ length: Math.min(200, Math.max(1, aCardsCount)) }, (_, i) => i + 1);
    const pkg = await postSigned<ActivationPackage>('/api/admin/sign/hba', {
      username: aUsername,
      displayName: aDisplayName || aUsername,
      hallId: hallIdLock || '*',
      initialCoins: aCoins,
      initialCartelas: ids,
      commissionNote: commissionNote || undefined,
    });
    if (!pkg) return;

    const raw = JSON.stringify(pkg, null, 2);
    const filename = `activate-${pkg.username}-${pkg.pkgId}.hba`;
    downloadTextFile(filename, raw);
    onRecordIssued({
      pkgId: pkg.pkgId,
      kind: 'hba',
      issuedAt: pkg.issuedAt,
      targetUsername: pkg.username,
      hallId: pkg.hallId,
      commissionNote: pkg.commissionNote,
      summary: `Account + ${pkg.initialCoins} ETB + ${ids.length} cards`,
      codeOrFileName: filename,
      rawPayload: raw,
    });
    onNotify(`Signed & downloaded ${filename}`, 'success');
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Developer Package Studio</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--fg-muted)]">
            Issue cryptographically signed single-use packages for bingo hall operators. Files (.kmtf, .bmn, .hba) verify 100% offline using your public certificate — no one can mint or alter them.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          ECDSA P-256 Server Signing Active
        </div>
      </div>

      {/* Device Lock & Seller Note */}
      <div className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--fg-muted)]">
            Lock to Hall Device ID (* = any device)
          </label>
          <input
            type="text"
            value={hallIdLock}
            onChange={(e) => setHallIdLock(e.target.value.toUpperCase())}
            placeholder="HB-XXXX-XXXX or *"
            className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs font-bold"
          />
          <p className="mt-1 text-[11px] text-[var(--fg-muted)]">
            Ask the hall operator for their Device ID inside Settings to prevent file sharing between halls.
          </p>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--fg-muted)]">
            Seller / Commission Note (optional)
          </label>
          <input
            type="text"
            value={commissionNote}
            onChange={(e) => setCommissionNote(e.target.value)}
            placeholder="e.g. 20% fee settled · Telebirr ref #1234"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs"
          />
          <p className="mt-1 text-[11px] text-[var(--fg-muted)]">
            Recorded inside the issued log for tracking sales and house percentage agreements.
          </p>
        </div>
      </div>

      {/* Selector tabs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { id: 'kmtf' as const, label: 'Cartela File', ext: '.kmtf (Offline)', icon: Grid3X3 },
          { id: 'bmn' as const, label: 'Coin File', ext: '.bmn (Offline)', icon: Coins },
          { id: 'code' as const, label: 'Recharge Code', ext: 'HB2 (Online)', icon: KeyRound },
          { id: 'hba' as const, label: 'Activation File', ext: '.hba (Offline)', icon: UserPlus },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                active
                  ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-amber-500/50'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  active ? 'bg-[var(--brand)] text-white' : 'bg-[var(--surface-raised)]'
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--fg)]">{item.label}</div>
                <div className="font-mono-num text-[11px] opacity-75">{item.ext}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Form panel */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        {tab === 'kmtf' && (
          <form onSubmit={handleGenerateKmtf} className="space-y-4">
            <h2 className="text-lg font-extrabold">Sign Cartela Unlock Package (.kmtf)</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Send this signed file to a hall operator to unlock a specific range of physical cartelas offline.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                  Target Username (* = any)
                </label>
                <input
                  type="text"
                  value={kTarget}
                  onChange={(e) => setKTarget(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">From Card #</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={kFrom}
                  onChange={(e) => setKFrom(Number(e.target.value) || 1)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">To Card #</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={kTo}
                  onChange={(e) => setKTo(Number(e.target.value) || 50)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Label (optional)</label>
              <input
                type="text"
                value={kLabel}
                onChange={(e) => setKLabel(e.target.value)}
                placeholder="e.g. Hall Branch A — Cards 1 to 100"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {busy ? 'Signing...' : 'Sign & Download .kmtf'}
            </button>
          </form>
        )}

        {tab === 'bmn' && (
          <form onSubmit={handleGenerateBmn} className="space-y-4">
            <h2 className="text-lg font-extrabold">Sign Coin Recharge File (.bmn)</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Best for offline halls. Operators upload this signed file to add coins with zero internet needed.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                  Target Username (* = any)
                </label>
                <input
                  type="text"
                  value={bTarget}
                  onChange={(e) => setBTarget(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Coins (ETB)</label>
                <input
                  type="number"
                  min={10}
                  value={bCoins}
                  onChange={(e) => setBCoins(Number(e.target.value) || 0)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[250, 500, 1000, 2500, 5000, 10000].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setBCoins(n)}
                  className="font-mono-num rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-bold hover:border-amber-500 cursor-pointer"
                >
                  {n.toLocaleString()} ETB
                </button>
              ))}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Note (optional)</label>
              <input
                type="text"
                value={bLabel}
                onChange={(e) => setBLabel(e.target.value)}
                placeholder="e.g. Paid via Telebirr ref #..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {busy ? 'Signing...' : 'Sign & Download .bmn'}
            </button>
          </form>
        )}

        {tab === 'code' && (
          <form onSubmit={handleGenerateCode} className="space-y-4">
            <h2 className="text-lg font-extrabold">Issue Single-Use Recharge Code (HB2)</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Send over SMS or Telegram. Short codes are verified directly by your server so they cannot be guessed or forged.
            </p>
            <div className="max-w-xs">
              <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Amount (ETB)</label>
              <input
                type="number"
                min={10}
                value={cCoins}
                onChange={(e) => setCCoins(Number(e.target.value) || 0)}
                className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5 text-lg font-bold"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {[100, 300, 500, 1000, 2000, 5000].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCCoins(n)}
                  className="font-mono-num rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-bold hover:border-amber-500 cursor-pointer"
                >
                  {n.toLocaleString()} ETB
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" />
              {busy ? 'Signing...' : 'Generate Signed Code'}
            </button>

            {lastCode && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
                <div>
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Ready to send</div>
                  <div className="font-mono-num mt-0.5 break-all text-lg font-extrabold tracking-wider">{lastCode}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(lastCode, 'last')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {copiedId === 'last' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === 'last' ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            )}
          </form>
        )}

        {tab === 'hba' && (
          <form onSubmit={handleGenerateHba} className="space-y-4">
            <h2 className="text-lg font-extrabold">Sign Account Activation Package (.hba)</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Onboard a new bingo hall operator with pre-loaded starting coins and unlocked cartelas in one verified file.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Username</label>
                <input
                  type="text"
                  required
                  value={aUsername}
                  onChange={(e) => setAUsername(e.target.value)}
                  placeholder="e.g. hawassahall01"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Display Name</label>
                <input
                  type="text"
                  value={aDisplayName}
                  onChange={(e) => setADisplayName(e.target.value)}
                  placeholder="e.g. Hawassa Happy Bingo"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Starting Coins (ETB)</label>
                <input
                  type="number"
                  min={0}
                  value={aCoins}
                  onChange={(e) => setACoins(Number(e.target.value) || 0)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Starting Cartelas (1–N)</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={aCardsCount}
                  onChange={(e) => setACardsCount(Number(e.target.value) || 1)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {busy ? 'Signing...' : 'Sign & Download .hba'}
            </button>
          </form>
        )}
      </div>

      {/* Issued history */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold">Recently Issued Packages ({issuedPackages.length})</h2>
          </div>
        </div>
        {issuedPackages.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--fg-muted)]">
            Packages you sign will appear here so you can re-copy codes or re-download files anytime.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {issuedPackages.slice(0, 25).map((item) => (
              <div key={item.pkgId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <div>
                  <div className="font-semibold">
                    <span className="font-mono-num text-xs uppercase text-amber-600 dark:text-amber-400">
                      {item.kind}
                    </span>{' '}
                    · {item.summary}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--fg-muted)]">
                    Target: <strong>{item.targetUsername}</strong>
                    {item.hallId && item.hallId !== '*' ? ` · Device ${item.hallId}` : ''}
                    {item.commissionNote ? ` · ${item.commissionNote}` : ''} ·{' '}
                    {new Date(item.issuedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {item.kind === 'code' ? (
                    <button
                      type="button"
                      onClick={() => copyText(item.rawPayload, item.pkgId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === item.pkgId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => downloadTextFile(item.codeOrFileName, item.rawPayload)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
