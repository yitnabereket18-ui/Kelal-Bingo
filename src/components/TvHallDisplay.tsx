import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Trophy, X } from 'lucide-react';
import {
  AMHARIC_NUMBERS,
  ARADA_NICKNAMES,
  BINGO_LETTERS,
  LETTER_RANGES,
  PATTERN_OPTIONS,
  getLetterForNumber,
} from '../data/constants';
import { AppSettings, GamePhase, ThemePreset, WinPatternMode, WinnerCheckResult } from '../types/bingo';
import { getTranslations } from '../utils/i18n';
import { AudioWaveformWidget } from './AudioWaveformWidget';
import { ConfettiBurst } from './ConfettiBurst';
import { LotteryDrum3D } from './LotteryDrum3D';

interface TvHallDisplayProps {
  open: boolean;
  hallName: string;
  logoDataUrl?: string | null;
  phase: GamePhase;
  theme: ThemePreset;
  settings: AppSettings;
  calledNumbers: number[];
  selectedCount: number;
  stakePerCard: number;
  deductionPercent: number;
  patternMode: WinPatternMode;
  roundNumber: number;
  liveWinners: WinnerCheckResult[];
  lastThreeRoundBallSet: Set<number>;
  onCopyTvLink?: () => void;
  onExit: () => void;
}

/**
 * Full-screen distraction-free TV / projector display for the bingo hall.
 * Shows zero host controls, zero account balances, and giant readable balls.
 */
export const TvHallDisplay: React.FC<TvHallDisplayProps> = ({
  open,
  hallName,
  logoDataUrl,
  phase,
  theme,
  settings,
  calledNumbers,
  selectedCount,
  stakePerCard,
  deductionPercent,
  patternMode,
  roundNumber,
  liveWinners,
  lastThreeRoundBallSet,
  onCopyTvLink,
  onExit,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const t = getTranslations(settings.language);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onExit]);

  if (!open) return null;

  const calledSet = new Set(calledNumbers);
  const currentBall = calledNumbers.length > 0 ? calledNumbers[calledNumbers.length - 1] : null;
  const lastFive = calledNumbers.slice(-6, -1).reverse();
  const totalPot = selectedCount * stakePerCard;
  const winnerPayout = Math.max(0, totalPot - Math.round((totalPot * deductionPercent) / 100));
  const activePattern = PATTERN_OPTIONS.find((p) => p.id === patternMode) ?? PATTERN_OPTIONS[0];
  const nickname = currentBall ? ARADA_NICKNAMES[currentBall] : undefined;
  const isGameActive = phase === 'RUNNING' || phase === 'PAUSED' || phase === 'WINNER_SHOWN';

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if browser blocks fullscreen
    }
  };

  const handleExit = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
    onExit();
  };

  const bgStyle: React.CSSProperties =
    settings.themeId === 'custom' && settings.customBgDataUrl
      ? { backgroundImage: `url(${settings.customBgDataUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : theme.image
        ? { backgroundImage: `url(${theme.image})`, backgroundSize: 'cover', backgroundPosition: 'center' }
        : { backgroundColor: '#070c18' };

  const winBurstKey = liveWinners.length > 0 ? `tv-${roundNumber}-${liveWinners.map((w) => w.cardId).join(',')}` : false;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#070c18] text-white"
      style={bgStyle}
    >
      <ConfettiBurst triggerKey={winBurstKey} />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 22% 18%, rgba(245,158,11,0.18) 0%, rgba(7,12,24,0.82) 52%, rgba(4,7,15,0.95) 100%)',
        }}
      />

      {/* Minimal hover-friendly top edge controls */}
      <div className="relative z-20 flex items-center justify-between gap-4 border-b border-white/10 bg-slate-950/65 px-6 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          {logoDataUrl ? (
            <img src={logoDataUrl} alt={hallName} className="h-10 w-10 rounded-xl object-cover shadow-lg" />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-red-600 to-amber-500 text-lg font-black text-white shadow-lg">
              B
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-xl font-black tracking-tight">{hallName}</div>
            <div className="text-xs font-semibold text-amber-300">
              Round #{roundNumber} · {activePattern.label} · {calledNumbers.length}/75 called
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-baseline gap-2 rounded-xl border border-amber-400/35 bg-amber-500/12 px-4 py-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              ደራሽ · Prize
            </span>
            <span className="font-mono-num text-2xl font-black text-white">
              {isGameActive ? winnerPayout.toLocaleString() : '--'}
            </span>
            <span className="text-xs font-bold text-amber-200">ብር</span>
          </div>

          <AudioWaveformWidget
            onClick={() => {}}
            isDark
            soundEnabled={settings.soundEnabled}
            ambienceActive={settings.ambienceEnabled && settings.ambienceStyle !== 'off'}
          />

          {onCopyTvLink && (
            <button
              type="button"
              onClick={onCopyTvLink}
              className="hidden sm:inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-sm font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
            >
              <span>{t.openTvScreen}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3.5 py-2 text-sm font-bold text-white/90 hover:bg-white/18 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>{isFullscreen ? t.tvExitWindow : t.tvFullscreen}</span>
          </button>

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm font-bold text-white hover:bg-red-600/80 cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>{t.tvExit}</span>
          </button>
        </div>
      </div>

      {/* Winner Celebration Strip */}
      {isGameActive && liveWinners.length > 0 && (
        <div className="relative z-20 flex items-center justify-center gap-3 border-b border-amber-400/60 bg-emerald-600/95 px-6 py-3 text-center shadow-2xl">
          <Trophy className="h-7 w-7 text-amber-200" />
          <div className="text-lg sm:text-2xl font-black tracking-wide text-white">
            ቢንጎ! BINGO! Cartela{' '}
            {liveWinners.map((w) => `#${w.cardId}`).join(', ')}
            {liveWinners[0].patternName ? ` · ${liveWinners[0].patternName}` : ''}
          </div>
        </div>
      )}

      {/* Main TV Stage: Giant Hero Ball Left + Huge 5x15 Board Right */}
      <div className="relative z-10 flex flex-1 flex-col gap-5 p-5 lg:flex-row lg:items-stretch lg:min-h-0">
        {/* Left Hero Column */}
        <div className="flex flex-col items-center justify-center gap-5 rounded-3xl border border-white/12 bg-slate-950/72 p-6 backdrop-blur-md lg:w-[360px] xl:w-[410px] shrink-0">
          {phase === 'SHUFFLING' ? (
            <div className="flex flex-col items-center gap-3">
              <LotteryDrum3D active size={260} />
              <div className="text-2xl font-black tracking-[0.2em] text-amber-300">
                SHUFFLING
              </div>
              <div className="text-sm font-semibold text-white/80">ጨዋታው እየተጀመረ ነው</div>
            </div>
          ) : (
            <>
              <div className="text-sm font-extrabold tracking-[0.18em] text-amber-300">
                {phase === 'RUNNING'
                  ? t.tvNowCalling
                  : phase === 'PAUSED'
                    ? t.tvPaused
                    : phase === 'WINNER_SHOWN'
                      ? t.winnerVerified
                      : t.tvWaiting}
              </div>

              {/* Giant Golden Ring Hero Ball */}
              <div className="relative flex h-48 w-48 xl:h-56 xl:w-56 items-center justify-center">
                <div
                  className={`absolute inset-0 rounded-full ${phase === 'RUNNING' ? 'animate-halo-spin' : ''}`}
                  style={{
                    background:
                      'conic-gradient(from 0deg, #f59e0b, #fef08a, #b45309, #fbbf24, #d97706, #f59e0b)',
                    padding: '6px',
                  }}
                >
                  <div className="h-full w-full rounded-full bg-slate-950" />
                </div>
                <div
                  key={currentBall ?? 'idle'}
                  className={`relative z-10 flex h-40 w-40 xl:h-48 xl:w-48 flex-col items-center justify-center rounded-full text-white shadow-2xl ${
                    currentBall ? 'animate-tumbler-drop bingo-ball-called' : 'bingo-ball-idle-dark'
                  }`}
                >
                  {currentBall ? (
                    <>
                      <span className="text-2xl xl:text-3xl font-black tracking-widest text-amber-200 leading-none">
                        {getLetterForNumber(currentBall)}
                      </span>
                      <span className="font-mono-num text-6xl xl:text-7xl font-black leading-none">
                        {currentBall}
                      </span>
                    </>
                  ) : (
                    <span className="font-mono-num text-5xl font-bold text-slate-400">--</span>
                  )}
                </div>
              </div>

              {currentBall ? (
                <div className="text-center">
                  <div className="text-2xl xl:text-3xl font-black text-amber-300">
                    {AMHARIC_NUMBERS[currentBall]}
                  </div>
                  {settings.showAmharicNicknames && nickname && (
                    <div className="mt-1 text-sm font-semibold text-slate-200">
                      “{nickname.am}” · {nickname.translit}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center text-sm text-slate-300">
                  Waiting for the next round to start
                </div>
              )}

              {/* Last 5 Balls */}
              <div className="w-full rounded-2xl border border-white/10 bg-slate-900/80 px-4 py-3">
                <div className="mb-2 text-center text-sm font-bold text-slate-300">
                  {t.tvPreviousBalls}
                </div>
                <div className="flex items-center justify-center gap-2.5">
                  {Array.from({ length: 5 }, (_, idx) => {
                    const num = lastFive[idx];
                    const isHot = num ? lastThreeRoundBallSet.has(num) : false;
                    return num ? (
                      <div
                        key={`tv-last-${num}-${idx}`}
                        className={`bingo-ball-idle-dark flex h-12 w-12 xl:h-14 xl:w-14 flex-col items-center justify-center rounded-full text-white shadow-lg ${
                          isHot ? 'ring-2 ring-amber-400' : ''
                        }`}
                      >
                        <span className="text-[10px] font-bold text-amber-300 leading-none">
                          {getLetterForNumber(num)}
                        </span>
                        <span className="font-mono-num text-base font-extrabold leading-tight">
                          {num}
                        </span>
                      </div>
                    ) : (
                      <div
                        key={`tv-empty-${idx}`}
                        className="flex h-12 w-12 xl:h-14 xl:w-14 items-center justify-center rounded-full border border-dashed border-white/20 font-mono-num text-xs text-slate-500"
                      >
                        --
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Huge 75-Number Master Board (zero horizontal scroll on narrow & wide screens) */}
        <div className="flex flex-1 flex-col justify-between gap-2 overflow-y-auto rounded-3xl border border-white/12 bg-slate-950/72 p-3 sm:p-5 backdrop-blur-md lg:min-h-0">
          {/* Portrait / Narrow 5-column vertical grid */}
          <div className="grid grid-cols-5 gap-1.5 lg:hidden">
            {BINGO_LETTERS.map((letter) => {
              const [start, end] = LETTER_RANGES[letter];
              const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
              return (
                <div key={`tv-m-${letter}`} className="flex flex-col gap-1">
                  <div className="flex min-h-[40px] items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-lg font-black text-slate-950">
                    {letter}
                  </div>
                  {nums.map((num) => {
                    const isCalled = calledSet.has(num);
                    const isLatest = currentBall === num;
                    return (
                      <div
                        key={`tv-m-${num}`}
                        className={`font-mono-num flex min-h-[36px] items-center justify-center rounded-lg text-sm font-black ${
                          isLatest
                            ? 'bingo-ball-latest text-slate-950'
                            : isCalled
                              ? 'bingo-ball-called text-white'
                              : 'bingo-ball-idle-dark text-slate-200/85'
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

          {/* Wide TV / Laptop 5 × 15 horizontal board */}
          <div className="hidden lg:flex flex-1 flex-col justify-between gap-2 lg:min-h-0">
            {BINGO_LETTERS.map((letter) => {
              const [start, end] = LETTER_RANGES[letter];
              const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
              return (
                <div
                  key={letter}
                  className="grid flex-1 grid-cols-[58px_repeat(15,minmax(0,1fr))] items-center gap-1.5 sm:gap-2"
                >
                  <div className="flex h-full min-h-[48px] items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-2xl xl:text-4xl font-black text-slate-950 shadow-lg">
                    {letter}
                  </div>
                  {nums.map((num) => {
                    const isCalled = calledSet.has(num);
                    const isLatest = currentBall === num;
                    const isHot = !isLatest && lastThreeRoundBallSet.has(num);
                    return (
                      <div
                        key={num}
                        className={`font-mono-num relative flex h-full min-h-[48px] items-center justify-center rounded-full text-[clamp(1.1rem,2vw,2.1rem)] font-black leading-none transition-all duration-200 ${
                          isLatest
                            ? 'bingo-ball-latest scale-105 text-slate-950 shadow-[0_0_25px_rgba(251,191,36,0.85)]'
                            : isCalled
                              ? 'bingo-ball-called text-white'
                              : 'bingo-ball-idle-dark text-slate-200/80'
                        }`}
                      >
                        {isHot && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.95)]"
                          />
                        )}
                        {num}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
