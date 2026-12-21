import React, { useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Phone, Upload, User, UserPlus } from 'lucide-react';
import { UserAccount } from '../types/bingo';
import { verifyActivationPackage } from '../utils/packageCrypto';
import { hashPassword } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  users: UserAccount[];
  hallId: string;
  contactPhone: string;
  hallName?: string;
  logoDataUrl?: string | null;
  onLogin: (user: UserAccount) => void;
  onCreateAccount: (user: UserAccount, pkgId?: string) => void;
  usedPkgIds: Set<string>;
  onCopyPhone: () => void;
  onOpenAdmin: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  hallId,
  contactPhone,
  hallName = 'Happy Bingo',
  logoDataUrl,
  onLogin,
  onCreateAccount,
  usedPkgIds,
  onCopyPhone,
  onOpenAdmin,
}) => {
  const [mode, setMode] = useState<'login' | 'activate'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        setError('Account not found on this device. Activate an account first.');
        return;
      }
      const pwHash = await hashPassword(password);
      if (found.passwordHash !== pwHash) {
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
    if (password.length < 4) {
      setError('Password must be at least 4 characters.');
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
        unlockedCartelas: Array.from({ length: 10 }, (_, i) => i + 1), // Starter 10 cards, unlock more via .kmtf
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
    if (pw.length < 4) {
      setError('Please enter your new password (at least 4 characters) above, then import your .hba file.');
      return;
    }
    const newUser: UserAccount = {
      username: res.pkg.username.toLowerCase(),
      passwordHash: await hashPassword(pw),
      displayName: res.pkg.displayName,
      role: 'player',
      balance: res.pkg.initialCoins,
      unlockedCartelas: res.pkg.initialCartelas,
      createdAt: new Date().toISOString(),
      active: true,
    };
    onCreateAccount(newUser, res.pkg.pkgId);
  };

  const quickFill = (u: string, p: string) => {
    setMode('login');
    setUsername(u);
    setPassword(p);
    setError(null);
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-slate-950 text-white">
      <img
        src="/src/assets/images/theme_lake_tana_1797870960747.jpg"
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
            <img src={logoDataUrl || '/icon.svg'} alt={hallName} className="h-9 w-9 rounded-xl object-cover shadow-lg" />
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
              Call numbers with Amharic &amp; Arada nicknames, verify winners in one tap, unlock cartelas and recharge coins with signed single-use packages—no internet needed.
            </p>

            <div className="flex flex-wrap items-center gap-8 pt-2 text-sm text-slate-200/85">
              <div>
                <div className="font-mono-num text-2xl font-bold text-white">200</div>
                <div className="text-xs text-slate-300">Validated cartelas</div>
              </div>
              <div className="h-9 w-px bg-white/15" />
              <div>
                <div className="font-mono-num text-2xl font-bold text-white">.kmtf / .bmn</div>
                <div className="text-xs text-slate-300">Signed offline packages</div>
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
                  <h2 className="text-xl font-bold text-white">
                    {mode === 'login' ? 'Welcome back' : 'Activate account'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">
                    {mode === 'login'
                      ? 'Sign in to start calling rounds offline.'
                      : 'Create a local player account or upload an .hba package.'}
                  </p>
                </div>
              </div>

              {error && (
                <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-200">
                  {error}
                </div>
              )}

              <form onSubmit={mode === 'login' ? handleLogin : handleLocalActivate} className="mt-5 space-y-4">
                {mode === 'activate' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-200">Hall / Display Name</label>
                    <div className="relative">
                      <UserPlus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Addis Bingo Lounge"
                        className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">Username</label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter username"
                      className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    {mode === 'activate' ? 'Set Password' : 'Password'}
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

                <button
                  type="submit"
                  disabled={busy}
                  className="mt-2 w-full rounded-lg bg-red-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-900/30 transition hover:bg-red-500 disabled:opacity-60 cursor-pointer"
                >
                  {mode === 'login' ? 'Sign In' : 'Create Local Account'}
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
                <button
                  type="button"
                  onClick={() => {
                    setMode((m) => (m === 'login' ? 'activate' : 'login'));
                    setError(null);
                  }}
                  className="font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  {mode === 'login' ? 'New user? Activate account' : 'Back to sign in'}
                </button>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <KeyRound className="h-3 w-3" />
                  Local only
                </span>
              </div>

              {mode === 'login' && (
                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="mb-2 text-[11px] font-medium text-slate-400">Quick demo access (password: 1234)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => quickFill('bereket', '1234')}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:bg-white/10 cursor-pointer"
                    >
                      <div className="text-xs font-bold text-white">bereket</div>
                      <div className="text-[11px] text-amber-300">Operator · 200 cards</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => quickFill('client006', '1234')}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:bg-white/10 cursor-pointer"
                    >
                      <div className="text-xs font-bold text-white">client006</div>
                      <div className="text-[11px] text-slate-300">Player · 50 cards</div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom quiet line */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>Happy Bingo — Standalone 75-Ball Hall System</span>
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
