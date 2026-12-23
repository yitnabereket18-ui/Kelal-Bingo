import React, { useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Phone, ShieldCheck, Upload, User, UserPlus } from 'lucide-react';
import { TRIAL_STARTING_BALANCE_ETB, appAssetUrl } from '../data/constants';
import { ActivationPackage, UserAccount } from '../types/bingo';
import { BLOCKED_CARTELA_IDS, OFFICIAL_DECK_COUNT, isCardBlocked } from '../utils/cartelaDeck';
import { verifyActivationPackage } from '../utils/packageCrypto';
import { MIN_PASSWORD_LENGTH, hashPassword, verifyPassword } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  users: UserAccount[];
  hallId: string;
  contactPhone: string;
  hallName?: string;
  logoDataUrl?: string | null;
  onLogin: (user: UserAccount) => void;
  onCreateAccount: (user: UserAccount, pkgId?: string, signedPkg?: ActivationPackage) => void;
  usedPkgIds: Set<string>;
  onCopyPhone: () => void;
  onOpenAdmin: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  hallId,
  contactPhone,
  hallName = 'Kelal Bingo',
  logoDataUrl,
  onLogin,
  onCreateAccount,
  usedPkgIds,
  onCopyPhone,
  onOpenAdmin,
}) => {
  const isFirstRun = users.length === 0;
  const [mode, setMode] = useState<'setup' | 'login' | 'activate'>(isFirstRun ? 'setup' : 'login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isFirstRun && mode !== 'setup') {
      setMode('setup');
    } else if (!isFirstRun && mode === 'setup') {
      setMode('login');
    }
  }, [isFirstRun, mode]);

  const handleFirstRunOwnerSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const uname = username.trim().toLowerCase();
    if (uname.length < 3) {
      setError('Owner username must be at least 3 characters.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Owner password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const validCardIds = Array.from({ length: OFFICIAL_DECK_COUNT }, (_, i) => i + 1).filter(
        (id) => !isCardBlocked(id),
      );
      const owner: UserAccount = {
        username: uname,
        passwordHash: await hashPassword(password),
        displayName: displayName.trim() || `${hallName} Owner`,
        role: 'owner',
        balance: TRIAL_STARTING_BALANCE_ETB,
        unlockedCartelas: validCardIds,
        createdAt: new Date().toISOString(),
        active: true,
      };
      onCreateAccount(owner);
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const uname = username.trim().toLowerCase();
    if (!uname || !password) {
      setError('Enter both username and password.');
      return;
    }
    setBusy(true);
    try {
      const found = users.find((u) => u.username.toLowerCase() === uname);
      if (!found) {
        setError('Account not found on this device.');
        return;
      }
      const valid = await verifyPassword(password, found.passwordHash);
      if (!valid) {
        setError('Incorrect password. Please try again.');
        return;
      }
      onLogin(found);
    } finally {
      setBusy(false);
    }
  };

  const handleLocalActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const uname = username.trim().toLowerCase();
    if (uname.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (users.some((u) => u.username.toLowerCase() === uname)) {
      setError('That username already exists on this device.');
      return;
    }
    setBusy(true);
    try {
      const newUser: UserAccount = {
        username: uname,
        passwordHash: await hashPassword(password),
        displayName: displayName.trim() || uname,
        role: 'player',
        balance: 0,
        unlockedCartelas: Array.from({ length: OFFICIAL_DECK_COUNT }, (_, i) => i + 1).filter(
          (id) => !isCardBlocked(id),
        ),
        createdAt: new Date().toISOString(),
        active: true,
      };
      onCreateAccount(newUser);
    } finally {
      setBusy(false);
    }
  };

  const handleActivationFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    const text = await file.text();
    const res = await verifyActivationPackage(text, hallId);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (usedPkgIds.has(res.pkg.pkgId)) {
      setError('This activation package (.hba) has already been used.');
      return;
    }
    const existing = users.find((u) => u.username.toLowerCase() === res.pkg.username.toLowerCase());
    if (existing) {
      setError(`Account "${res.pkg.username}" already exists on this device. Please sign in.`);
      return;
    }
    const pw = password.trim();
    if (pw.length < MIN_PASSWORD_LENGTH) {
      setError(`Please enter a password (at least ${MIN_PASSWORD_LENGTH} characters) above, then import your .hba file.`);
      return;
    }
    const newUser: UserAccount = {
      username: res.pkg.username.toLowerCase(),
      passwordHash: await hashPassword(pw),
      displayName: res.pkg.displayName,
      role: 'player',
      balance: res.pkg.initialCoins,
      unlockedCartelas: res.pkg.initialCartelas.filter((id) => !isCardBlocked(id)),
      createdAt: new Date().toISOString(),
      active: true,
    };
    onCreateAccount(newUser, res.pkg.pkgId, res.pkg);
  };

  const usableCardCount = OFFICIAL_DECK_COUNT - BLOCKED_CARTELA_IDS.length;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-slate-950 text-white">
      <img
        src={appAssetUrl('src/assets/images/theme_lake_tana_1797870960747.jpg')}
        alt="Lake Tana golden hour backdrop"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(110deg, rgba(9,14,26,0.92) 0%, rgba(9,14,26,0.72) 48%, rgba(9,14,26,0.88) 100%)',
        }}
      />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-6 py-8 lg:px-10">
        {/* Top strip */}
        <div className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src={logoDataUrl || appAssetUrl('icon.svg')}
              alt={hallName}
              className="h-9 w-9 rounded-xl object-cover shadow-lg"
            />
            <span className="text-xl font-extrabold tracking-tight text-white">{hallName}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onCopyPhone}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white/95 backdrop-blur-sm transition hover:bg-white/20 cursor-pointer"
            >
              <Phone className="h-3.5 w-3.5 text-amber-300" />
              <span className="font-mono-num">{contactPhone}</span>
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* Center split layout */}
        <div className="grid items-center gap-12 py-10 lg:grid-cols-12">
          {/* Left hero presentation */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-300">
              <span>75-BALL HALL SOFTWARE</span>
              <span aria-hidden="true">·</span>
              <span>OFFLINE PACKAGE READY</span>
            </div>
            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl text-balance">
              Run your bingo hall with speed, clarity, and total control.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-200/90 sm:text-lg">
              Call numbers with Amharic &amp; Arada nicknames, verify winners on the last ball called, and manage your hall 100% locally with zero default passwords.
            </p>

            <div className="flex flex-wrap items-center gap-8 pt-2 text-sm text-slate-200/85">
              <div>
                <div className="font-mono-num text-2xl font-bold text-white">{usableCardCount}</div>
                <div className="text-xs text-slate-300">
                  Active PDF cards{BLOCKED_CARTELA_IDS.length > 0 ? ` (${BLOCKED_CARTELA_IDS.length} blocked)` : ''}
                </div>
              </div>
              <div className="h-9 w-px bg-white/15" />
              <div>
                <div className="font-mono-num text-2xl font-bold text-white">.kmtf / .bmn</div>
                <div className="text-xs text-slate-300">Built-in key verified</div>
              </div>
              <div className="h-9 w-px bg-white/15" />
              <div>
                <div className="font-mono-num text-2xl font-bold text-white">100%</div>
                <div className="text-xs text-slate-300">Local offline storage</div>
              </div>
            </div>
          </div>

          {/* Right auth card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/15 bg-slate-950/80 p-7 shadow-2xl backdrop-blur-xl sm:p-8">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    {mode === 'setup' && <ShieldCheck className="h-5 w-5 text-emerald-400" />}
                    {mode === 'setup'
                      ? 'First-Run Owner Setup'
                      : mode === 'login'
                        ? 'Welcome back'
                        : 'Activate account'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">
                    {mode === 'setup'
                      ? `No default accounts exist. Set your owner password (min ${MIN_PASSWORD_LENGTH} characters) to initialize this hall. Includes ${TRIAL_STARTING_BALANCE_ETB.toLocaleString()} ETB trial credit.`
                      : mode === 'login'
                        ? 'Sign in with your account to call rounds offline.'
                        : 'Create a local player account or import a signed .hba package.'}
                  </p>
                </div>
              </div>

              {error && (
                <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-200">
                  {error}
                </div>
              )}

              <form
                onSubmit={
                  mode === 'setup'
                    ? handleFirstRunOwnerSetup
                    : mode === 'login'
                      ? handleLogin
                      : handleLocalActivate
                }
                className="mt-5 space-y-4"
              >
                {(mode === 'setup' || mode === 'activate') && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                      {mode === 'setup' ? 'Hall / Owner Name' : 'Display Name'}
                    </label>
                    <div className="relative">
                      <UserPlus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder={mode === 'setup' ? 'e.g. Addis Bingo Hall' : 'e.g. Operator Desk'}
                        className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    {mode === 'setup' ? 'Owner Username' : 'Username'}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={mode === 'setup' ? 'Choose owner username' : 'Enter username'}
                      className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    {mode === 'login' ? 'Password' : `New Password (min ${MIN_PASSWORD_LENGTH} chars)`}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {(mode === 'setup' || mode === 'activate') && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-200">Confirm Password</label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="mt-2 w-full rounded-lg bg-red-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-900/30 transition hover:bg-red-500 disabled:opacity-60 cursor-pointer"
                >
                  {busy
                    ? 'Securing...'
                    : mode === 'setup'
                      ? 'Create Owner Account & Start'
                      : mode === 'login'
                        ? 'Sign In'
                        : 'Create Local Account'}
                </button>
              </form>

              {mode === 'activate' && (
                <div className="mt-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".hba,.json"
                    className="hidden"
                    onChange={handleActivationFile}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/10 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import Activation Package (.hba)
                  </button>
                </div>
              )}

              <div className="mt-5 flex items-center justify-between text-xs text-slate-300">
                {mode === 'setup' ? (
                  <span className="text-[11px] text-emerald-300">PBKDF2-SHA256 salted hash (120,000 rounds)</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMode((m) => (m === 'login' ? 'activate' : 'login'));
                      setError(null);
                      setConfirmPassword('');
                    }}
                    className="font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    {mode === 'login' ? 'New user? Activate account' : 'Back to sign in'}
                  </button>
                )}
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <KeyRound className="h-3 w-3" />
                  Local only
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom quiet line */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>Kelal Bingo — Standalone 75-Ball Hall System</span>
          <div className="flex items-center gap-4">
            <span className="sm:hidden font-mono-num">Support: {contactPhone}</span>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="font-semibold text-slate-300 underline-offset-4 hover:text-amber-300 hover:underline cursor-pointer"
            >
              Developer Package Portal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
