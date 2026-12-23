import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Radio, RotateCcw, Star, Trophy, WifiOff } from 'lucide-react';
import {
  AMHARIC_NUMBERS,
  ARADA_NICKNAMES,
  BINGO_LETTERS,
  LETTER_RANGES,
  PATTERN_OPTIONS,
  getLetterForNumber,
} from '../data/constants';
import { Cartela, GamePhase, WinPatternMode } from '../types/bingo';
import {
  checkCartelaWinner,
  getBlockedCardReason,
  getDefaultDeck,
  isCardBlocked,
} from '../utils/cartelaDeck';
import { decodeCartelaGrid, PhoneRoute } from '../utils/qrLinks';
import { ConfettiBurst } from './ConfettiBurst';

interface LiveSnapshot {
  roomCode: string;
  hallName: string;
  hallLogoDataUrl: string | null;
  phase: GamePhase;
  roundNumber: number;
  calledNumbers: number[];
  selectedCount: number;
  stakePerCard: number;
  deductionPercent: number;
  patternMode: WinPatternMode;
  winningCardIds: number[];
  winningPattern: string | null;
  showAmharicNicknames: boolean;
  updatedAt: string;
}

interface SpectatorPhoneViewProps {
  route: Exclude<PhoneRoute, null>;
  localDeck: Cartela[];
  onBackToApp: () => void;
}

export const SpectatorPhoneView: React.FC<SpectatorPhoneViewProps> = ({
  route,
  localDeck,
  onBackToApp,
}) => {
  const [liveData, setLiveData] = useState<LiveSnapshot | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [autoSync, setAutoSync] = useState(true);

  // Manual marks for offline cartela play
  const markStorageKey =
    route.kind === 'card' ? `hb_phone_marks_v1_${route.cardId}_${route.roomCode || 'offline'}` : '';
  const [manualMarks, setManualMarks] = useState<number[]>(() => {
    if (!markStorageKey) return [];
    try {
      const saved = localStorage.getItem(markStorageKey);
      return saved ? (JSON.parse(saved) as number[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!markStorageKey) return;
    try {
      localStorage.setItem(markStorageKey, JSON.stringify(manualMarks));
    } catch {
      // ignore quota
    }
  }, [markStorageKey, manualMarks]);

  const roomCode = route.roomCode;

  useEffect(() => {
    if (!roomCode || !autoSync) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/live/${encodeURIComponent(roomCode)}`, { cache: 'no-store' });
        if (!res.ok) {
          if (active) setSyncError(res.status === 404 ? 'Waiting for the host hall to start broadcasting.' : 'Offline — tap squares manually.');
          return;
        }
        const data = (await res.json()) as LiveSnapshot;
        if (active) {
          setLiveData(data);
          setSyncError(null);
        }
      } catch {
        if (active) setSyncError('Offline mode — live updates paused until reconnected.');
      }
    };
    poll();
    const id = window.setInterval(poll, 2000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [roomCode, autoSync]);

  // Resolve cartela grid from QR payload first (100% offline), then local deck fallback
  const phoneCard: Cartela | null = useMemo(() => {
    if (route.kind !== 'card') return null;
    const decoded = decodeCartelaGrid(route.encodedGrid);
    if (decoded) return { id: route.cardId, grid: decoded };
    const fromLocal = localDeck.find((c) => c.id === route.cardId);
    if (fromLocal) return fromLocal;
    return getDefaultDeck(200).find((c) => c.id === route.cardId) || null;
  }, [route, localDeck]);

  const calledNumbers = liveData?.calledNumbers ?? [];
  const calledSet = useMemo(() => new Set(calledNumbers), [calledNumbers]);
  const currentBall = calledNumbers.length > 0 ? calledNumbers[calledNumbers.length - 1] : null;
  const lastFive = calledNumbers.slice(-6, -1).reverse();

  // Combined marked set on phone digital cartela (auto-called when live + player's own manual taps)
  const effectiveMarkedSet = useMemo(() => {
    const s = new Set<number>(manualMarks);
    if (autoSync && liveData) {
      for (const n of liveData.calledNumbers) s.add(n);
    }
    return s;
  }, [manualMarks, autoSync, liveData]);

  const cardResult = useMemo(() => {
    if (!phoneCard) return null;
    return checkCartelaWinner(
      phoneCard,
      effectiveMarkedSet,
      liveData?.patternMode ?? 'any_line',
    );
  }, [phoneCard, effectiveMarkedSet, liveData?.patternMode]);

  const toggleManualMark = (val: number) => {
    if (val === 0) return;
    setManualMarks((prev) =>
      prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val],
    );
  };

  const isWinningCard = Boolean(cardResult?.isWinner);
  const hallTitle =
    liveData?.hallName || (route.kind === 'card' && route.hallName) || 'Kelal Bingo';
  const totalPot = (liveData?.selectedCount ?? 0) * (liveData?.stakePerCard ?? 0);
  const houseDeduction = Math.round((totalPot * (liveData?.deductionPercent ?? 20)) / 100);
  const winnerPayout = Math.max(0, totalPot - houseDeduction);
  const activePattern =
    PATTERN_OPTIONS.find((p) => p.id === (liveData?.patternMode ?? 'any_line')) ?? PATTERN_OPTIONS[0];

  const winCellSet = new Set(cardResult?.winningCells.map(([r, c]) => `${r}-${c}`) ?? []);
  const winBurstKey = isWinningCard
    ? `${route.kind === 'card' ? route.cardId : 'watch'}-${calledNumbers.length}-${manualMarks.length}`
    : liveData?.phase === 'WINNER_SHOWN'
      ? `hall-win-${liveData.roundNumber}`
      : false;

  return (
    <div className="min-h-screen bg-[#0b1120] text-white">
      <ConfettiBurst triggerKey={winBurstKey} />

      {/* Compact mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/95 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          {liveData?.hallLogoDataUrl ? (
            <img src={liveData.hallLogoDataUrl} alt={hallTitle} className="h-8 w-8 rounded-lg object-cover" />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-red-600 to-red-800 text-sm font-black text-white">
              B
            </span>
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold">{hallTitle}</div>
            <div className="text-[11px] text-slate-400">
              {route.kind === 'watch'
                ? `Live Spectator · Room ${route.roomCode}`
                : `Digital Cartela #${route.cardId}${roomCode ? ` · Room ${roomCode}` : ' · Offline'}`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/10 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Host
        </button>
      </header>

      <main className="mx-auto w-full max-w-2xl space-y-4 p-4 pb-10">
        {route.kind === 'card' && isCardBlocked(route.cardId) && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-500/60 bg-red-600/20 px-4 py-3 text-xs font-bold text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <div className="text-sm font-extrabold text-red-100">
                Cartela #{route.cardId} is Blocked Until Reprinted
              </div>
              <p className="mt-0.5 font-normal text-red-200/90">
                {getBlockedCardReason(route.cardId)} Do not use this card for live rounds.
              </p>
            </div>
          </div>
        )}

        {/* Sync status line (only when roomCode present) */}
        {roomCode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2">
              {syncError ? (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-amber-300">{syncError}</span>
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300 font-semibold">
                    Live synced · Round #{liveData?.roundNumber ?? 1} · {calledNumbers.length}/75 called
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAutoSync((v) => !v)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                autoSync ? 'bg-emerald-600/25 text-emerald-300' : 'bg-white/10 text-slate-300'
              }`}
            >
              {autoSync ? 'Sync On' : 'Manual Only'}
            </button>
          </div>
        )}

        {/* Current Ball Hero (shown on watch view or when synced with a live room) */}
        {(route.kind === 'watch' || (roomCode && liveData)) && (
          <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                  <div
                    className={`absolute inset-0 rounded-full ${liveData?.phase === 'RUNNING' ? 'animate-halo-spin' : ''}`}
                    style={{
                      background: 'conic-gradient(from 0deg, #f59e0b, #fef08a, #b45309, #fbbf24, #f59e0b)',
                      padding: '3px',
                    }}
                  >
                    <div className="h-full w-full rounded-full bg-slate-950" />
                  </div>
                  <div
                    key={currentBall ?? 'idle'}
                    className={`relative z-10 flex h-16 w-16 flex-col items-center justify-center rounded-full text-white ${
                      currentBall ? 'animate-ball-pop bingo-ball-called' : 'bingo-ball-idle-dark'
                    }`}
                  >
                    {currentBall ? (
                      <>
                        <span className="text-[10px] font-extrabold text-amber-200 leading-none">
                          {getLetterForNumber(currentBall)}
                        </span>
                        <span className="font-mono-num text-2xl font-extrabold leading-none">
                          {currentBall}
                        </span>
                      </>
                    ) : (
                      <span className="font-mono-num text-lg font-bold text-slate-400">--</span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-lg font-extrabold leading-tight">
                    {currentBall ? (
                      <>
                        {getLetterForNumber(currentBall)}-{currentBall}{' '}
                        <span className="text-amber-300">{AMHARIC_NUMBERS[currentBall]}</span>
                      </>
                    ) : (
                      'Waiting for draw'
                    )}
                  </div>
                  {currentBall && liveData?.showAmharicNicknames && ARADA_NICKNAMES[currentBall] && (
                    <div className="mt-0.5 text-xs text-slate-300">
                      “{ARADA_NICKNAMES[currentBall].am}” · {ARADA_NICKNAMES[currentBall].translit}
                    </div>
                  )}
                  <div className="mt-1 text-[11px] text-slate-400">
                    {activePattern.label} · Payout:{' '}
                    <strong className="font-mono-num text-amber-300">
                      {winnerPayout > 0 ? `${winnerPayout.toLocaleString()} ብር` : '--'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {lastFive.length > 0 && (
              <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
                <span className="text-[10px] font-semibold text-slate-400">Last 5</span>
                {lastFive.map((num, idx) => (
                  <div
                    key={`${num}-${idx}`}
                    className="bingo-ball-idle-dark flex h-8 w-8 flex-col items-center justify-center rounded-full text-white"
                  >
                    <span className="text-[7px] font-bold text-amber-300 leading-none">
                      {getLetterForNumber(num)}
                    </span>
                    <span className="font-mono-num text-[11px] font-bold leading-tight">{num}</span>
                  </div>
                ))}
              </div>
            )}

            {liveData && liveData.winningCardIds.length > 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/70 bg-emerald-600/25 px-3 py-2 text-xs font-extrabold text-emerald-200">
                <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  BINGO! Cartela {liveData.winningCardIds.map((id) => `#${id}`).join(', ')}
                  {liveData.winningPattern ? ` · ${liveData.winningPattern}` : ''}
                </span>
              </div>
            )}
          </section>
        )}

        {/* Phone Digital Cartela View */}
        {route.kind === 'card' && phoneCard && (
          <section
            className={`rounded-2xl border-2 p-4 shadow-2xl transition-all ${
              isWinningCard
                ? 'animate-win-gold border-amber-400 bg-emerald-950/70'
                : 'border-white/12 bg-slate-900/95'
            }`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono-num text-xl font-black text-amber-300">
                  Cartela #{phoneCard.id}
                </div>
                <div className="text-[11px] text-slate-300">
                  {isWinningCard
                    ? `BINGO! ${cardResult?.patternName} — ቢንጎ!`
                    : 'Tap any number to mark it offline'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isWinningCard ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-extrabold text-white">
                    <Trophy className="h-3.5 w-3.5 text-amber-200" />
                    WINNER
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setManualMarks([])}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2 text-center">
              {BINGO_LETTERS.map((l) => (
                <div key={l} className="rounded-lg bg-red-700 py-1.5 text-base font-black tracking-widest">
                  {l}
                </div>
              ))}
              {phoneCard.grid.map((row, r) =>
                row.map((val, c) => {
                  const isFree = r === 2 && c === 2;
                  const isMarked = isFree || effectiveMarkedSet.has(val);
                  const isWin = winCellSet.has(`${r}-${c}`);
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => toggleManualMark(val)}
                      className={`font-mono-num flex aspect-square items-center justify-center rounded-xl text-xl font-extrabold transition cursor-pointer active:scale-95 ${
                        isFree
                          ? 'bg-amber-400 text-slate-950'
                          : isWin
                            ? 'bg-emerald-500 text-white ring-2 ring-amber-300 shadow-lg'
                            : isMarked
                              ? 'bg-emerald-600 text-white shadow-inner'
                              : 'bg-white text-slate-950 hover:bg-amber-50'
                      }`}
                    >
                      {isFree ? <Star className="h-6 w-6 fill-slate-950" /> : val}
                    </button>
                  );
                }),
              )}
            </div>

            {isWinningCard && (
              <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-black text-slate-950">
                <CheckCircle2 className="h-5 w-5" />
                Show this phone to the hall host to verify Cartela #{phoneCard.id}!
              </div>
            )}
          </section>
        )}

        {/* Read-only 5x15 Master Board (always shown on watch view) */}
        {route.kind === 'watch' && (
          <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-3 shadow-xl">
            <div className="overflow-x-auto">
              <div className="space-y-1.5 min-w-[540px]">
                {BINGO_LETTERS.map((letter) => {
                  const [start, end] = LETTER_RANGES[letter];
                  const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
                  return (
                    <div
                      key={letter}
                      className="grid grid-cols-[36px_repeat(15,minmax(0,1fr))] items-center gap-1"
                    >
                      <div className="flex h-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-sm font-black text-slate-950">
                        {letter}
                      </div>
                      {nums.map((num) => {
                        const isCalled = calledSet.has(num);
                        const isLatest = currentBall === num;
                        return (
                          <div
                            key={num}
                            className={`font-mono-num flex h-8 items-center justify-center rounded-full text-xs font-extrabold ${
                              isLatest
                                ? 'bingo-ball-latest text-slate-950'
                                : isCalled
                                  ? 'bingo-ball-called text-white'
                                  : 'bingo-ball-idle-dark text-slate-300'
                            }`}
                          >
                            {num}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
