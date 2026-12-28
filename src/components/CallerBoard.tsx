import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Eye,
  Filter,
  Grid3X3,
  Minus,
  Palette,
  Pause,
  PenSquare,
  Phone,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Shuffle,
  SkipForward,
  SlidersHorizontal,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AMHARIC_NUMBERS,
  ARADA_NICKNAMES,
  BINGO_COLUMN_THEMES,
  BINGO_LETTERS,
  LETTER_RANGES,
  PATTERN_OPTIONS,
  getBingoColumnTheme,
  getLetterForNumber,
} from '../data/constants';
import {
  AppSettings,
  BingoColumnThemeId,
  BingoLetter,
  DerashRoundingMode,
  GamePhase,
  ThemePreset,
  WinPatternMode,
  WinnerCheckResult,
} from '../types/bingo';
import { calculateRoundEconomics } from '../utils/gameRules';
import { getTranslations } from '../utils/i18n';
import { AudioWaveformWidget } from './AudioWaveformWidget';
import { LotteryDrum3D } from './LotteryDrum3D';

interface CallerBoardProps {
  phase: GamePhase;
  theme: ThemePreset;
  settings: AppSettings;
  selectedCartelaIds: number[];
  calledNumbers: number[];
  stakePerCard: number;
  deductionPercent: number;
  derashRounding?: DerashRoundingMode;
  patternMode: WinPatternMode;
  autoPlayEnabled: boolean;
  roundNumber: number;
  liveWinners: WinnerCheckResult[];
  nearWinCount: number;
  remainingCount?: number;
  isMidRoundShuffle?: boolean;
  onSelectCartelas: () => void;
  onViewCartelas: () => void;
  onStartGameClick: () => void;
  onTogglePause: () => void;
  onNextBall: () => void;
  onManualCallNumber: (num: number) => void;
  onOpenWinnerChecker: (cardId?: number) => void;
  onNewRound: () => void;
  onToggleAutoPlay: () => void;
  onChangeSpeed: (delta: number) => void;
  onToggleSound: () => void;
  onOpenAudioSettings: () => void;
  onOpenSpectatorQR: () => void;
  onOpenSessionStats: () => void;
  onOpenTvDisplay: () => void;
  onPreviewShuffle?: () => void;
  onShuffleRemaining?: () => void;
  previewShuffling?: boolean;
  onCloseShufflePreview?: () => void;
  lastThreeRoundBallSet: Set<number>;
  onCopyPhone: () => void;
  canOperate: boolean;
  canManualCall: boolean;
  canUndoLastBall: boolean;
  shuffleCommitHash?: string;
  onUndoLastBall?: () => void;
  onOpenShuffleProof?: () => void;
  onChangeColumnTheme?: (id: BingoColumnThemeId) => void;
  onChangePattern?: (mode: WinPatternMode) => void;
  onOpenCardEditor?: () => void;
}

export const CallerBoard: React.FC<CallerBoardProps> = ({
  phase,
  theme,
  settings,
  selectedCartelaIds,
  calledNumbers,
  stakePerCard,
  deductionPercent,
  derashRounding,
  patternMode,
  autoPlayEnabled,
  roundNumber,
  liveWinners,
  nearWinCount,
  remainingCount,
  isMidRoundShuffle = false,
  onSelectCartelas,
  onViewCartelas,
  onStartGameClick,
  onTogglePause,
  onNextBall,
  onManualCallNumber,
  onOpenWinnerChecker,
  onNewRound,
  onToggleAutoPlay,
  onChangeSpeed,
  onToggleSound,
  onOpenAudioSettings,
  onOpenSpectatorQR,
  onOpenSessionStats,
  onOpenTvDisplay,
  onPreviewShuffle,
  onShuffleRemaining,
  previewShuffling = false,
  onCloseShufflePreview,
  lastThreeRoundBallSet,
  onCopyPhone,
  canOperate,
  canManualCall,
  canUndoLastBall,
  shuffleCommitHash,
  onUndoLastBall,
  onOpenShuffleProof,
  onChangeColumnTheme,
  onChangePattern,
  onOpenCardEditor,
}) => {
  const isDark = settings.colorMode === 'dark';
  const t = getTranslations(settings.language);
  const calledSet = new Set(calledNumbers);
  const currentBall = calledNumbers.length > 0 ? calledNumbers[calledNumbers.length - 1] : null;
  const lastFive = calledNumbers.slice(-6, -1).reverse();
  const [columnFilter, setColumnFilter] = useState<'ALL' | BingoLetter>('ALL');
  const colTheme = getBingoColumnTheme(settings.bingoColumnTheme);

  const getBallInlineStyle = (
    letter: BingoLetter,
    isLatest: boolean,
    isCalled: boolean,
  ): React.CSSProperties | undefined => {
    if (isLatest) {
      if (colTheme.latestBg) {
        return {
          background: colTheme.latestBg,
          color: colTheme.latestText ?? '#0f172a',
          boxShadow: colTheme.latestShadow,
        };
      }
      return undefined;
    }
    if (isCalled) {
      const s = colTheme.letters[letter];
      return {
        background: s.calledBg,
        color: s.calledText,
        boxShadow: s.calledShadow,
      };
    }
    if (isDark && colTheme.idleDarkBg) {
      return {
        background: colTheme.idleDarkBg,
        border: `1px solid ${colTheme.letters[letter].accentHex}33`,
      };
    }
    if (!isDark && colTheme.idleLightBg) {
      return {
        background: colTheme.idleLightBg,
        border: `1px solid ${colTheme.letters[letter].accentHex}38`,
      };
    }
    return undefined;
  };

  const filteredColumnNumbers =
    columnFilter === 'ALL'
      ? []
      : (() => {
          const [start, end] = LETTER_RANGES[columnFilter];
          return Array.from({ length: end - start + 1 }, (_, i) => start + i);
        })();
  const filteredCalledNumbers =
    columnFilter === 'ALL'
      ? calledNumbers
      : filteredColumnNumbers.filter((n) => calledSet.has(n));

  // Smooth 3D tumbler rolling physics state triggered right before each new ball settles
  const [tumblingBall, setTumblingBall] = useState<number | null>(null);
  const [isTumbling, setIsTumbling] = useState(false);
  const [dropSeq, setDropSeq] = useState(0);
  const prevCountRef = useRef(calledNumbers.length);

  useEffect(() => {
    const prevCount = prevCountRef.current;
    prevCountRef.current = calledNumbers.length;

    if (calledNumbers.length <= prevCount || currentBall === null) {
      setIsTumbling(false);
      setTumblingBall(null);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setIsTumbling(false);
      setDropSeq((s) => s + 1);
      return;
    }

    setIsTumbling(true);
    setDropSeq((s) => s + 1);

    let tick = 0;
    const totalTicks = 5;
    const pickPreview = () => ((Math.floor(Math.random() * 75) + 1));
    setTumblingBall(pickPreview());

    const intervalId = window.setInterval(() => {
      tick += 1;
      if (tick >= totalTicks) {
        window.clearInterval(intervalId);
        setTumblingBall(null);
        setIsTumbling(false);
      } else {
        setTumblingBall(pickPreview());
      }
    }, 82);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [calledNumbers.length, currentBall]);

  const displayedBall = isTumbling && tumblingBall !== null ? tumblingBall : currentBall;
  const effectiveRounding: DerashRoundingMode = derashRounding ?? settings.derashRounding ?? 'exact';
  const econ = calculateRoundEconomics(
    stakePerCard,
    selectedCartelaIds.length,
    deductionPercent,
    effectiveRounding,
  );
  const winnerPayout = econ.winnerPayout;
  const uncalledCount = remainingCount ?? Math.max(0, 75 - calledNumbers.length);
  const activePattern = PATTERN_OPTIONS.find((p) => p.id === patternMode) ?? PATTERN_OPTIONS[0];

  const isGameActive = phase === 'RUNNING' || phase === 'PAUSED' || phase === 'WINNER_SHOWN';
  const showWinAlert = isGameActive && settings.autoAlertOnWin && liveWinners.length > 0;

  const bgStyle: React.CSSProperties =
    settings.themeId === 'custom' && settings.customBgDataUrl
      ? {
          backgroundImage: `url(${settings.customBgDataUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : theme.syncsWithBalls
        ? { background: isDark ? colTheme.stageBg : colTheme.idleLightBg }
        : theme.gradientBg
          ? { background: theme.gradientBg }
          : theme.image
            ? {
                backgroundImage: `url(${theme.image})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : { backgroundColor: theme.solidColor || (isDark ? '#0f1218' : '#f4f6f9') };

  const panelClass = isDark
    ? 'border-white/12 bg-slate-950/65 text-white backdrop-blur-md'
    : 'border-slate-900/12 bg-white/85 text-slate-900 backdrop-blur-md shadow-sm';

  const mutedText = isDark ? 'text-slate-300' : 'text-slate-600';
  const currentNickname = currentBall ? ARADA_NICKNAMES[currentBall] : undefined;

  return (
    <div
      className="relative flex flex-1 flex-col overflow-x-hidden overflow-y-auto lg:min-h-[calc(100vh-53px)]"
      style={bgStyle}
    >
      {/* Calibrated readability scrim */}
      {theme.scrim !== 'none' && !theme.syncsWithBalls && !theme.gradientBg && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              settings.themeId === 'custom'
                ? isDark
                  ? 'linear-gradient(180deg, rgba(9,14,26,0.62) 0%, rgba(9,14,26,0.78) 100%)'
                  : 'linear-gradient(180deg, rgba(248,250,252,0.68) 0%, rgba(241,245,249,0.82) 100%)'
                : theme.scrim,
          }}
        />
      )}

      {/* Zero-scroll flex column filling exact remaining viewport height on laptops */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1480px] flex-1 flex-col gap-2.5 px-3 py-2.5 sm:px-5 lg:min-h-0">
        {/* Live Auto-Alert Banner when 1+ active cartelas win */}
        {showWinAlert && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/70 bg-emerald-600/95 px-4 py-2.5 text-white shadow-xl backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 shrink-0 text-amber-200" />
              <div className="text-sm font-extrabold">
                {t.bingoAlert}: {liveWinners.length === 1 ? t.cards : `${liveWinners.length} ${t.cards}`}{' '}
                {liveWinners
                  .slice(0, 4)
                  .map((w) => `#${w.cardId}`)
                  .join(', ')}
                {liveWinners.length > 4 ? ` +${liveWinners.length - 4}` : ''}{' '}
                <span className="font-semibold text-emerald-100">
                  · {liveWinners[0].patternName}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {liveWinners.slice(0, 3).map((w) => (
                <button
                  key={w.cardId}
                  type="button"
                  onClick={() => onOpenWinnerChecker(w.cardId)}
                  className="min-h-[44px] rounded-lg bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-950 transition hover:bg-amber-300 cursor-pointer whitespace-nowrap"
                >
                  {t.verifyCard} #{w.cardId}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Compact Top Stage: Payout · Giant Current Ball + History · Controls */}
        <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-12 lg:items-stretch">
          {/* Top-Left: ደራሽ Payout Card */}
          <div className={`flex flex-col justify-between rounded-2xl border px-4 py-3 lg:col-span-3 ${panelClass}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className={`text-sm font-semibold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                  {t.payoutLabel}
                </div>
                <div className="mt-0.5 font-mono-num text-3xl xl:text-4xl font-extrabold leading-none tracking-tight">
                  {isGameActive ? (
                    <>
                      {winnerPayout.toLocaleString()}
                      <span className={`ml-1 text-base font-bold ${mutedText}`}>ብር</span>
                    </>
                  ) : (
                    <span className={mutedText}>--</span>
                  )}
                </div>
              </div>
              <div className={`text-right text-sm leading-snug ${mutedText}`}>
                <div className="font-mono-num font-bold">{t.round} #{roundNumber}</div>
                <div className="mt-0.5">{settings.language === 'am' ? activePattern.amharic : activePattern.label}</div>
                {isGameActive && nearWinCount > 0 && liveWinners.length === 0 && (
                  <div className="mt-0.5 font-bold text-amber-400">{nearWinCount} {t.oneAway}</div>
                )}
              </div>
            </div>

            <div>
              <div className={`mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-2 text-sm ${isDark ? 'border-white/10 text-slate-300' : 'border-slate-200 text-slate-600'}`}>
                <span>{t.cards} <strong className="font-mono-num">{selectedCartelaIds.length}</strong></span>
                <span aria-hidden="true">·</span>
                <span>{t.stake} <strong className="font-mono-num">{isGameActive ? `${stakePerCard}` : '--'}</strong></span>
                <span aria-hidden="true">·</span>
                <span>{t.called} <strong className="font-mono-num">{calledNumbers.length}/75</strong></span>
              </div>
              <div className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-red-500 transition-all duration-300"
                  style={{ width: `${(calledNumbers.length / 75) * 100}%` }}
                />
              </div>
            </div>
          </div>

          {/* Center Stage: Very Large Current Ball + Amharic Callout + Last 5 */}
          <div className={`flex flex-col justify-center rounded-2xl border px-4 py-3 lg:col-span-6 ${panelClass}`}>
            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm">
              <button
                type="button"
                onClick={onCopyPhone}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                  isDark ? 'bg-white/8 text-slate-200 hover:bg-white/15' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                title="Copy support phone number"
              >
                <Phone className="h-4 w-4 text-amber-500 shrink-0" />
                <span className="font-mono-num">{settings.contactPhone}</span>
              </button>

              <div className="font-semibold text-sm">
                {phase === 'PRE_GAME' && <span className={mutedText}>{t.readyToStart}</span>}
                {phase === 'SHUFFLING' && <span className="text-amber-400">{t.shuffling}</span>}
                {phase === 'RUNNING' && (
                  <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>
                    {t.live} · {autoPlayEnabled ? `${t.auto} ${settings.autoPlaySeconds}s` : t.manual}
                  </span>
                )}
                {phase === 'PAUSED' && <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>{t.paused}</span>}
                {phase === 'WINNER_SHOWN' && <span className="text-emerald-400">{t.winnerVerified}</span>}
                {isGameActive && shuffleCommitHash && onOpenShuffleProof && (
                  <button
                    type="button"
                    onClick={onOpenShuffleProof}
                    className="ml-2 inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono-num text-xs font-bold text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                    title="View pre-round SHA-256 shuffle commitment"
                  >
                    Fairness {shuffleCommitHash.slice(0, 6)}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <AudioWaveformWidget
                  onClick={onOpenAudioSettings}
                  isDark={isDark}
                  soundEnabled={settings.soundEnabled}
                  ambienceActive={settings.ambienceEnabled && settings.ambienceStyle !== 'off'}
                />
                <button
                  type="button"
                  onClick={onOpenTvDisplay}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                    isDark ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                  }`}
                >
                  <Tv className="h-4 w-4 shrink-0" />
                  <span>{t.tvDisplay}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSessionStats}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                    isDark ? 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30' : 'bg-sky-100 text-sky-800 hover:bg-sky-200'
                  }`}
                >
                  <BarChart3 className="h-4 w-4 shrink-0" />
                  <span>{t.stats}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSpectatorQR}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                    isDark ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30' : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                  }`}
                >
                  <QrCode className="h-4 w-4 shrink-0" />
                  <span>{t.qr}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAudioSettings}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                    isDark ? 'bg-white/8 text-amber-300 hover:bg-white/15' : 'bg-slate-100 text-amber-700 hover:bg-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4 shrink-0" />
                  <span>{t.audio}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleSound}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                    isDark ? 'bg-white/8 text-slate-200 hover:bg-white/15' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {settings.soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-500 shrink-0" /> : <VolumeX className="h-4 w-4 text-red-500 shrink-0" />}
                  <span>{settings.soundEnabled ? t.soundOn : t.soundOff}</span>
                </button>
              </div>
            </div>

            <div className="perspective-tumbler mt-2 flex w-full items-center justify-center gap-4 sm:gap-6">
              {/* Very large golden-ring 3D tumbler current ball */}
              <div className="perspective-tumbler relative flex h-28 w-28 sm:h-[118px] sm:w-[118px] shrink-0 items-center justify-center">
                {displayedBall && !isTumbling && (
                  <span
                    key={`shadow-${dropSeq}-${currentBall ?? 'idle'}`}
                    aria-hidden="true"
                    className="animate-drop-shadow pointer-events-none absolute -bottom-2 left-1/2 h-3.5 w-20 -translate-x-1/2 rounded-full bg-black/55 blur-[4px]"
                  />
                )}
                <div
                  className={`absolute inset-0 rounded-full ${
                    isTumbling
                      ? 'animate-drum-spin'
                      : phase === 'RUNNING'
                        ? 'animate-halo-spin'
                        : ''
                  }`}
                  style={{
                    background: colTheme.haloGradient,
                    padding: '5px',
                  }}
                >
                  <div className={`h-full w-full rounded-full ${isDark ? 'bg-slate-950' : 'bg-white'}`} />
                </div>
                <div
                  key={isTumbling ? `roll-${dropSeq}` : `settle-${dropSeq}-${currentBall ?? 'idle'}`}
                  style={
                    displayedBall && !isTumbling
                      ? getBallInlineStyle(getLetterForNumber(displayedBall), false, true)
                      : undefined
                  }
                  className={`relative z-10 flex h-[92px] w-[92px] sm:h-[98px] sm:w-[98px] flex-col items-center justify-center rounded-full text-white ${
                    displayedBall
                      ? isTumbling
                        ? 'animate-tumbler-spin bingo-ball-latest text-slate-950'
                        : 'animate-tumbler-drop bingo-ball-called'
                      : isDark
                        ? 'bingo-ball-idle-dark'
                        : 'bg-slate-800'
                  }`}
                >
                  {displayedBall ? (
                    <>
                      <span
                        className={`text-sm font-extrabold tracking-widest leading-none ${
                          isTumbling ? 'text-slate-900/80' : 'text-amber-200'
                        }`}
                      >
                        {getLetterForNumber(displayedBall)}
                      </span>
                      <span className="font-mono-num text-4xl sm:text-5xl font-black leading-none">
                        {displayedBall}
                      </span>
                    </>
                  ) : (
                    <span className="font-mono-num text-3xl font-bold text-slate-300">--</span>
                  )}
                </div>
              </div>

              {/* Callout text + 3D Tumbler Last 5 Ball Chute */}
              <div className="min-w-0 flex-1">
                {currentBall ? (
                  <div>
                    <div className="truncate text-lg xl:text-2xl font-extrabold leading-tight">
                      {isTumbling ? (
                        <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>
                          {t.rollingNext}
                        </span>
                      ) : (
                        <>
                          {getLetterForNumber(currentBall)}-{currentBall}{' '}
                          <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>
                            {AMHARIC_NUMBERS[currentBall]}
                          </span>
                        </>
                      )}
                    </div>
                    {!isTumbling && settings.showAmharicNicknames && currentNickname ? (
                      <div className={`truncate text-sm font-medium ${mutedText}`}>
                        “{currentNickname.am}” · {currentNickname.translit}
                      </div>
                    ) : (
                      <div className={`text-sm ${mutedText}`}>
                        {calledNumbers.length} {t.called} · {75 - calledNumbers.length} {t.left}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="text-sm xl:text-base font-bold">
                      {selectedCartelaIds.length > 0
                        ? `${selectedCartelaIds.length} cartelas ready`
                        : 'Select cartelas to begin'}
                    </div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Click Start Game to shuffle &amp; draw
                    </div>
                  </div>
                )}

                {/* Metallic curved tumbler return chute containing the rolling Last 5 balls */}
                <div
                  className={`perspective-tumbler relative mt-2 flex items-center gap-1.5 overflow-hidden rounded-full border px-2 py-1 sm:gap-2 sm:px-2.5 ${
                    isDark
                      ? 'border-amber-400/25 bg-gradient-to-b from-slate-900/90 via-slate-950/80 to-slate-900/95 shadow-inner'
                      : 'border-slate-300/90 bg-gradient-to-b from-slate-100 via-white to-slate-200/80 shadow-inner'
                  }`}
                >
                  {/* Animated specular shimmer sweep along the glass rail */}
                  {dropSeq > 0 && (
                    <span
                      key={`sweep-${dropSeq}`}
                      aria-hidden="true"
                      className="animate-rail-sweep pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-amber-300/35 to-transparent"
                    />
                  )}
                  <span className={`relative z-10 hidden sm:inline text-[10px] font-bold mr-0.5 ${mutedText}`}>
                    Last 5
                  </span>
                  {Array.from({ length: 5 }, (_, idx) => {
                    const num = lastFive[idx];
                    const numLetter = num ? getLetterForNumber(num) : null;
                    return num && numLetter ? (
                      <div
                        key={`last-${dropSeq}-${num}-${idx}`}
                        style={{
                          animationDelay: `${idx * 55}ms`,
                          boxShadow: `0 0 0 2px ${colTheme.letters[numLetter].accentHex}88, 0 4px 10px rgba(0,0,0,0.35)`,
                        }}
                        title={`${numLetter}-${num}`}
                        className="animate-recent-roll bingo-ball-idle-dark relative z-10 flex h-9 w-9 xl:h-10 xl:w-10 shrink-0 flex-col items-center justify-center rounded-full text-white shadow-md"
                      >
                        <span
                          className="text-[8px] font-black leading-none"
                          style={{ color: colTheme.letters[numLetter].accentHex }}
                        >
                          {numLetter}
                        </span>
                        <span className="font-mono-num text-xs font-bold leading-tight">{num}</span>
                      </div>
                    ) : (
                      <div
                        key={`empty-${idx}`}
                        className={`relative z-10 flex h-9 w-9 xl:h-10 xl:w-10 shrink-0 items-center justify-center rounded-full border border-dashed font-mono-num text-[10px] ${
                          isDark ? 'border-white/20 text-slate-500' : 'border-slate-300 text-slate-400'
                        }`}
                      >
                        --
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right Control Rail — Big >=44px targets, >=14px labels, every icon labeled */}
          <div className={`flex flex-col justify-between gap-2 rounded-2xl border p-3 lg:col-span-3 ${panelClass}`}>
            {!isGameActive ? (
              <>
                <button
                  type="button"
                  disabled={!canOperate}
                  onClick={selectedCartelaIds.length > 0 ? onStartGameClick : onSelectCartelas}
                  title={!canOperate ? 'Only owners and operators can start rounds' : undefined}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-base font-extrabold text-white shadow-lg shadow-red-900/25 transition hover:bg-red-500 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  {selectedCartelaIds.length > 0 ? (
                    <>
                      <Play className="h-5 w-5 fill-current" />
                      {canOperate ? t.startGame : 'View Only'}
                    </>
                  ) : (
                    <>
                      <Grid3X3 className="h-5 w-5" />
                      {canOperate ? t.selectCartelas : 'View Only'}
                    </>
                  )}
                </button>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={onSelectCartelas}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border px-2 py-2 text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
                      isDark
                        ? 'border-white/15 bg-white/6 text-white hover:bg-white/14'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Grid3X3 className="h-4 w-4 shrink-0" />
                    <span>{selectedCartelaIds.length > 0 ? t.changeCards : t.pickCards}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onViewCartelas}
                    disabled={selectedCartelaIds.length === 0}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border px-2 py-2 text-sm font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                      isDark
                        ? 'border-white/15 bg-white/6 text-white hover:bg-white/14'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Eye className="h-4 w-4 shrink-0" />
                    <span>{selectedCartelaIds.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onPreviewShuffle}
                    disabled={!onPreviewShuffle}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border px-2 py-2 text-sm font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                      isDark
                        ? 'border-amber-400/35 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                        : 'border-amber-400/60 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    <Shuffle className="h-4 w-4 shrink-0" />
                    <span>{t.shuffle}</span>
                  </button>
                </div>

                <div className={`flex min-h-[44px] items-center justify-between rounded-lg border px-3 py-1 ${isDark ? 'border-white/10 bg-white/5' : 'border-slate-200 bg-slate-50'}`}>
                  <span className={`text-sm font-semibold ${mutedText}`}>{t.autoSpeed}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeSpeed(-1)}
                      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg cursor-pointer ${isDark ? 'hover:bg-white/15' : 'hover:bg-slate-200'}`}
                      aria-label={t.faster}
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="font-mono-num min-w-[2.5rem] text-center text-sm font-bold">
                      {settings.autoPlaySeconds}s
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeSpeed(1)}
                      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg cursor-pointer ${isDark ? 'hover:bg-white/15' : 'hover:bg-slate-200'}`}
                      aria-label={t.slower}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenWinnerChecker(liveWinners[0]?.cardId)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-base font-extrabold text-slate-950 shadow-lg shadow-amber-900/25 transition hover:bg-amber-400 cursor-pointer whitespace-nowrap"
                >
                  <Trophy className="h-5 w-5 shrink-0" />
                  <span>{t.checkWinner}</span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className={`inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                      phase === 'PAUSED'
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                        : isDark
                          ? 'bg-white/14 text-white hover:bg-white/22'
                          : 'bg-slate-800 text-white hover:bg-slate-700'
                    }`}
                  >
                    {phase === 'PAUSED' ? (
                      <>
                        <Play className="h-4 w-4 fill-current shrink-0" />
                        <span>{t.resume}</span>
                      </>
                    ) : (
                      <>
                        <Pause className="h-4 w-4 shrink-0" />
                        <span>{t.pause}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onNextBall}
                    disabled={calledNumbers.length >= 75}
                    className={`inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-bold transition cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                      isDark ? 'border-white/15 bg-white/8 text-white hover:bg-white/16' : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <SkipForward className="h-4 w-4 shrink-0" />
                    <span>{t.nextBall}</span>
                  </button>
                </div>

                {/* Big Speed - / + row during active play */}
                <div className={`flex min-h-[44px] items-center justify-between rounded-xl border px-2 py-0.5 ${isDark ? 'border-white/12 bg-white/5' : 'border-slate-200 bg-slate-50'}`}>
                  <button
                    type="button"
                    disabled={!canOperate}
                    onClick={() => onChangeSpeed(-1)}
                    className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-sm font-bold cursor-pointer disabled:opacity-40 ${isDark ? 'hover:bg-white/15' : 'hover:bg-slate-200'}`}
                  >
                    <Minus className="h-4 w-4" />
                    <span>{t.faster}</span>
                  </button>
                  <span className="font-mono-num text-sm font-extrabold">{settings.autoPlaySeconds}s</span>
                  <button
                    type="button"
                    disabled={!canOperate}
                    onClick={() => onChangeSpeed(1)}
                    className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-sm font-bold cursor-pointer disabled:opacity-40 ${isDark ? 'hover:bg-white/15' : 'hover:bg-slate-200'}`}
                  >
                    <span>{t.slower}</span>
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div
                  className={`grid gap-1.5 ${
                    (onShuffleRemaining && (phase === 'RUNNING' || phase === 'PAUSED') && uncalledCount > 1 ? 1 : 0) +
                      (canUndoLastBall && onUndoLastBall ? 1 : 0) ===
                    2
                      ? 'grid-cols-4'
                      : (onShuffleRemaining && (phase === 'RUNNING' || phase === 'PAUSED') && uncalledCount > 1 ? 1 : 0) +
                            (canUndoLastBall && onUndoLastBall ? 1 : 0) ===
                          1
                        ? 'grid-cols-3'
                        : 'grid-cols-2'
                  }`}
                >
                  <button
                    type="button"
                    onClick={onViewCartelas}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border px-1.5 text-xs xl:text-sm font-semibold cursor-pointer ${
                      isDark ? 'border-white/12 bg-white/5 hover:bg-white/12' : 'border-slate-200 bg-white hover:bg-slate-100'
                    }`}
                  >
                    <Eye className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t.viewCards}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canOperate}
                    onClick={onToggleAutoPlay}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border px-1.5 text-xs xl:text-sm font-bold cursor-pointer disabled:opacity-40 ${
                      autoPlayEnabled
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                        : isDark
                          ? 'border-white/12 bg-white/5 text-slate-300'
                          : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t.auto}</span>
                  </button>
                  {onShuffleRemaining && (phase === 'RUNNING' || phase === 'PAUSED') && uncalledCount > 1 && (
                    <button
                      type="button"
                      disabled={!canOperate}
                      onClick={onShuffleRemaining}
                      title={`Reshuffle the ${uncalledCount} uncalled remaining balls`}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border px-1.5 text-xs xl:text-sm font-bold transition cursor-pointer disabled:opacity-40 ${
                        isDark
                          ? 'border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                          : 'border-amber-400/70 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      <Shuffle className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t.shuffle}</span>
                    </button>
                  )}
                  {canUndoLastBall && onUndoLastBall && (
                    <button
                      type="button"
                      onClick={onUndoLastBall}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-1.5 text-xs xl:text-sm font-bold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t.undo}</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Full 75-Number Master Board — ZERO sideways scroll on phone, laptop, AND TV */}
        <div className={`flex flex-1 flex-col gap-2 rounded-2xl border p-2.5 sm:p-3.5 lg:min-h-0 ${panelClass}`}>
          {/* Quick Board Toolbar: Column Filter + Color Theme + Pattern + Edit Card */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold ${
                  isDark
                    ? 'border-white/15 bg-slate-900/75 text-slate-200'
                    : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                <Filter className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <select
                  aria-label="Filter called numbers by letter column"
                  value={columnFilter}
                  onChange={(e) => setColumnFilter(e.target.value as 'ALL' | BingoLetter)}
                  className="bg-transparent text-xs font-extrabold outline-none cursor-pointer"
                >
                  <option value="ALL" className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>
                    All Columns (B-I-N-G-O)
                  </option>
                  {BINGO_LETTERS.map((letter) => {
                    const [start, end] = LETTER_RANGES[letter];
                    return (
                      <option
                        key={letter}
                        value={letter}
                        className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}
                      >
                        {letter} ({start}–{end})
                      </option>
                    );
                  })}
                </select>
              </label>

              <span
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 font-mono-num text-xs font-extrabold ${
                  isDark ? 'bg-white/8 text-slate-200' : 'bg-slate-100 text-slate-700'
                }`}
                style={
                  columnFilter !== 'ALL'
                    ? {
                        background: colTheme.letters[columnFilter].chipBg,
                        border: `1px solid ${colTheme.letters[columnFilter].accentHex}66`,
                      }
                    : undefined
                }
              >
                {columnFilter === 'ALL'
                  ? `${calledNumbers.length}/75 called`
                  : `${columnFilter} · ${filteredCalledNumbers.length}/15 called`}
              </span>

              {columnFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setColumnFilter('ALL')}
                  className={`inline-flex min-h-[34px] items-center rounded-lg border px-2.5 text-xs font-bold transition cursor-pointer ${
                    isDark
                      ? 'border-white/15 bg-white/8 text-amber-300 hover:bg-white/15'
                      : 'border-slate-300 bg-white text-amber-700 hover:bg-slate-100'
                  }`}
                >
                  Show All
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onChangeColumnTheme && (
                <label
                  title="Switch B-I-N-G-O ball column colors"
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold ${
                    isDark
                      ? 'border-white/15 bg-slate-900/75 text-slate-200'
                      : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <Palette className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <select
                    aria-label="Ball column color theme"
                    value={colTheme.id}
                    onChange={(e) => onChangeColumnTheme(e.target.value as BingoColumnThemeId)}
                    className="bg-transparent text-xs font-bold outline-none cursor-pointer"
                  >
                    {BINGO_COLUMN_THEMES.map((preset) => (
                      <option
                        key={preset.id}
                        value={preset.id}
                        className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}
                      >
                        {preset.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {onChangePattern && (
                <label
                  title={isGameActive ? 'Pattern locked while round is active' : 'Change winning pattern'}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold ${
                    isDark
                      ? 'border-white/15 bg-slate-900/75 text-slate-200'
                      : 'border-slate-300 bg-white text-slate-800'
                  } ${isGameActive ? 'opacity-65' : ''}`}
                >
                  <Trophy className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <select
                    aria-label="Winning pattern"
                    value={patternMode}
                    disabled={isGameActive || !canOperate}
                    onChange={(e) => onChangePattern(e.target.value as WinPatternMode)}
                    className="bg-transparent text-xs font-bold outline-none cursor-pointer disabled:cursor-not-allowed"
                  >
                    {PATTERN_OPTIONS.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}
                      >
                        {settings.language === 'am' ? p.amharic : p.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {onOpenCardEditor && (
                <button
                  type="button"
                  onClick={onOpenCardEditor}
                  disabled={isGameActive}
                  title={isGameActive ? 'Card editing locked during live round' : 'Edit or add cartela numbers'}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isDark
                      ? 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      : 'border-amber-400/70 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <PenSquare className="h-3.5 w-3.5 shrink-0" />
                  <span>{settings.language === 'am' ? 'ካርቴላ አርም' : 'Edit Card'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Focused single-column view with instant called-number verification chips */}
          {columnFilter !== 'ALL' ? (
            <div className="flex flex-1 flex-col gap-3 lg:min-h-0">
              <div
                className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${
                  isDark ? 'border-white/10 bg-slate-900/55' : 'border-slate-200 bg-slate-50/90'
                }`}
              >
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base font-black shadow"
                  style={{
                    background: colTheme.letters[columnFilter].headerBg,
                    color: colTheme.letters[columnFilter].headerText,
                  }}
                >
                  {columnFilter}
                </span>
                <span className={`text-xs font-bold ${mutedText}`}>Called:</span>
                {filteredCalledNumbers.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {filteredCalledNumbers.map((num) => (
                      <span
                        key={`chip-${num}`}
                        style={getBallInlineStyle(columnFilter, currentBall === num, true)}
                        className={`font-mono-num inline-flex h-8 min-w-[2.25rem] items-center justify-center rounded-full px-2 text-sm font-black shadow-sm ${
                          currentBall === num ? 'bingo-ball-latest text-slate-950' : 'text-white'
                        }`}
                      >
                        {columnFilter}-{num}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className={`text-xs italic ${mutedText}`}>
                    No {columnFilter} numbers called yet.
                  </span>
                )}
              </div>

              <div className="grid flex-1 grid-cols-3 gap-2 sm:grid-cols-5 lg:gap-3 lg:min-h-0">
                {filteredColumnNumbers.map((num) => {
                  const isCalled = calledSet.has(num);
                  const isLatest = currentBall === num;
                  return (
                    <button
                      key={`flt-${num}`}
                      type="button"
                      onClick={() => {
                        if (canManualCall && !isCalled) onManualCallNumber(num);
                      }}
                      disabled={!canManualCall || isCalled}
                      style={getBallInlineStyle(columnFilter, isLatest, isCalled)}
                      className={`font-mono-num relative flex min-h-[60px] flex-col items-center justify-center rounded-2xl text-2xl sm:text-3xl font-black leading-none transition-transform duration-150 ${
                        isLatest
                          ? 'bingo-ball-latest scale-[1.03] text-slate-950'
                          : isCalled
                            ? 'bingo-ball-called text-white'
                            : isDark
                              ? 'bingo-ball-idle-dark text-slate-100/95 hover:scale-[1.02]'
                              : 'bingo-ball-idle-light text-slate-900 hover:scale-[1.02]'
                      } ${canManualCall && !isCalled ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <span
                        className="text-[11px] font-bold opacity-80 leading-none mb-0.5"
                        style={
                          !isCalled && !isLatest
                            ? { color: colTheme.letters[columnFilter].accentHex }
                            : undefined
                        }
                      >
                        {columnFilter}
                      </span>
                      <span>{num}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {/* Mobile / Portrait vertical 5-column board (no horizontal scroll!) */}
              <div className="grid grid-cols-5 gap-1.5 lg:hidden">
                {BINGO_LETTERS.map((letter) => {
                  const [start, end] = LETTER_RANGES[letter];
                  const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
                  const letterStyle = colTheme.letters[letter];
                  return (
                    <div key={`mob-col-${letter}`} className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => setColumnFilter(letter)}
                        title={`Filter to ${letter} column`}
                        style={{ background: letterStyle.headerBg, color: letterStyle.headerText }}
                        className="flex min-h-[44px] items-center justify-center rounded-xl text-lg font-black shadow-sm cursor-pointer"
                      >
                        {letter}
                      </button>
                      {nums.map((num) => {
                        const isCalled = calledSet.has(num);
                        const isLatest = currentBall === num;
                        return (
                          <button
                            key={`mob-${num}`}
                            type="button"
                            onClick={() => {
                              if (canManualCall && !isCalled) onManualCallNumber(num);
                            }}
                            disabled={!canManualCall || isCalled}
                            style={getBallInlineStyle(letter, isLatest, isCalled)}
                            className={`font-mono-num relative flex min-h-[44px] w-full items-center justify-center rounded-xl text-base font-extrabold leading-none transition ${
                              isLatest
                                ? 'bingo-ball-latest text-slate-950'
                                : isCalled
                                  ? 'bingo-ball-called text-white'
                                  : isDark
                                    ? 'bingo-ball-idle-dark text-slate-100'
                                    : 'bingo-ball-idle-light text-slate-900'
                            }`}
                          >
                            {num}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Laptop / TV classic 5 × 15 landscape board (zero horizontal scroll!) */}
              <div className="hidden lg:flex flex-1 flex-col justify-between gap-1.5 sm:gap-2 lg:min-h-0">
                {BINGO_LETTERS.map((letter) => {
                  const [start, end] = LETTER_RANGES[letter];
                  const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
                  const letterStyle = colTheme.letters[letter];
                  return (
                    <div
                      key={letter}
                      className="grid flex-1 grid-cols-[52px_repeat(15,minmax(0,1fr))] items-center gap-1 sm:gap-1.5"
                    >
                      {/* Row anchor letter badge — click to filter to this column */}
                      <button
                        type="button"
                        onClick={() => setColumnFilter(letter)}
                        title={`Click to filter to ${letter} (${start}–${end})`}
                        style={{
                          background: letterStyle.headerBg,
                          color: letterStyle.headerText,
                          width: 'clamp(34px, min(3.2vw, 8.8vh), 52px)',
                          height: 'clamp(34px, min(3.2vw, 8.8vh), 52px)',
                        }}
                        className="mx-auto flex shrink-0 items-center justify-center rounded-xl text-2xl xl:text-3xl font-black shadow-md transition hover:brightness-110 cursor-pointer"
                      >
                        {letter}
                      </button>
                      {nums.map((num) => {
                        const isCalled = calledSet.has(num);
                        const isLatest = currentBall === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              if (canManualCall && !isCalled) onManualCallNumber(num);
                            }}
                            disabled={!canManualCall || isCalled}
                            style={{
                              ...getBallInlineStyle(letter, isLatest, isCalled),
                              width: 'clamp(28px, min(3.1vw, 8.8vh), 58px)',
                              height: 'clamp(28px, min(3.1vw, 8.8vh), 58px)',
                            }}
                            title={
                              isGameActive
                                ? isCalled
                                  ? `${letter}-${num} already called`
                                  : canManualCall
                                    ? `Click to manually call ${letter}-${num} (requires confirmation)`
                                    : 'Manual calling is disabled by owner'
                                : `Start a game to draw ${letter}-${num}`
                            }
                            className={`font-mono-num relative mx-auto flex shrink-0 items-center justify-center rounded-full text-[clamp(0.85rem,1.45vw,1.5rem)] font-extrabold leading-none transition-transform duration-150 ${
                              isLatest
                                ? 'bingo-ball-latest scale-105 text-slate-950'
                                : isCalled
                                  ? 'bingo-ball-called text-white'
                                  : isDark
                                    ? 'bingo-ball-idle-dark text-slate-100/95 hover:scale-105'
                                    : 'bingo-ball-idle-light text-slate-900 hover:scale-105'
                            } ${canManualCall && !isCalled ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            {num}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Realistic 3D Spherical Glass & Brass Lottery Drum Shuffling Overlay */}
      {phase === 'SHUFFLING' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/82 p-4 backdrop-blur-md"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 42%, rgba(245,158,11,0.22) 0%, rgba(15,23,42,0.86) 52%, rgba(2,6,23,0.96) 100%)',
          }}
          onClick={(e) => {
            if (previewShuffling && e.target === e.currentTarget && onCloseShufflePreview) {
              onCloseShufflePreview();
            }
          }}
        >
          <div className="flex flex-col items-center gap-5 px-4">
            <LotteryDrum3D
              active={phase === 'SHUFFLING'}
              size={380}
              remainingCount={isMidRoundShuffle ? uncalledCount : 75}
            />

            <div className="text-center">
              <div className="inline-flex items-center gap-2.5 text-3xl sm:text-4xl font-black tracking-[0.2em] text-white drop-shadow-lg">
                <Shuffle className="h-7 w-7 text-amber-400 animate-spin" />
                {isMidRoundShuffle ? 'RESHUFFLING' : 'SHUFFLING'}
              </div>
              <div className="mt-1 text-sm font-semibold text-amber-200">
                {isMidRoundShuffle
                  ? `ቀሪ ኳሶች እየተቀላቀሉ ነው · Mixing ${uncalledCount} remaining balls`
                  : 'ጨዋታው እየተጀመረ ነው · Mixing all 75 balls'}
              </div>
              {previewShuffling && onCloseShufflePreview && (
                <button
                  type="button"
                  onClick={onCloseShufflePreview}
                  className="mt-4 rounded-full border border-white/25 bg-white/10 px-5 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer"
                >
                  Close Preview
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
