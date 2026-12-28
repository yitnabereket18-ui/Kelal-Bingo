import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Palette, Trophy, X } from 'lucide-react';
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
  derashRounding?: DerashRoundingMode;
  patternMode: WinPatternMode;
  roundNumber: number;
  liveWinners: WinnerCheckResult[];
  lastThreeRoundBallSet: Set<number>;
  onCopyTvLink?: () => void;
  onChangeColumnTheme?: (id: BingoColumnThemeId) => void;
  onExit: () => void;
}

/** Tiny visual 5×5 pattern diagram so every hall player immediately sees the winning shape */
function getPatternPreviewMask(mode: WinPatternMode): boolean[][] {
  const empty = () => Array.from({ length: 5 }, () => Array(5).fill(false));
  const m = empty();
  switch (mode) {
    case 'four_corners':
      m[0][0] = m[0][4] = m[4][0] = m[4][4] = true;
      break;
    case 'x_pattern':
      for (let i = 0; i < 5; i += 1) {
        m[i][i] = true;
        m[i][4 - i] = true;
      }
      break;
    case 't_pattern':
      for (let i = 0; i < 5; i += 1) {
        m[0][i] = true;
        m[i][2] = true;
      }
      break;
    case 'plus_pattern':
      for (let i = 0; i < 5; i += 1) {
        m[2][i] = true;
        m[i][2] = true;
      }
      break;
    case 'two_lines':
      for (let i = 0; i < 5; i += 1) {
        m[1][i] = true;
        m[3][i] = true;
      }
      break;
    case 'line_or_corners':
      for (let i = 0; i < 5; i += 1) m[2][i] = true;
      m[0][0] = m[0][4] = m[4][0] = m[4][4] = true;
      break;
    case 'full_house':
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) m[r][c] = true;
      }
      break;
    case 'any_line':
    default:
      for (let i = 0; i < 5; i += 1) m[2][i] = true;
      break;
  }
  return m;
}

/**
 * Full-screen cinema-grade TV / projector display for the bingo hall.
 * Synchronizes its backdrop, panels, uncalled balls, hero ring, and prize accents
 * with the selected B-I-N-G-O ball color theme and renders perfectly round spheres
 * across phone, tablet, laptop, and giant hall TVs.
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
  derashRounding,
  patternMode,
  roundNumber,
  liveWinners,
  onCopyTvLink,
  onChangeColumnTheme,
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
  const currentLetter = currentBall ? getLetterForNumber(currentBall) : null;
  const lastFive = calledNumbers.slice(-6, -1).reverse();
  const remainingCount = Math.max(0, 75 - calledNumbers.length);
  const progressPct = Math.min(100, Math.round((calledNumbers.length / 75) * 100));
  const { winnerPayout } = calculateRoundEconomics(
    stakePerCard,
    selectedCount,
    deductionPercent,
    derashRounding ?? settings.derashRounding ?? 'exact',
  );
  const activePattern = PATTERN_OPTIONS.find((p) => p.id === patternMode) ?? PATTERN_OPTIONS[0];
  const patternMask = getPatternPreviewMask(patternMode);
  const nickname = currentBall ? ARADA_NICKNAMES[currentBall] : undefined;
  const isGameActive = phase === 'RUNNING' || phase === 'PAUSED' || phase === 'WINNER_SHOWN';
  const colTheme = getBingoColumnTheme(settings.bingoColumnTheme);

  const getBallStyle = (
    letter: BingoLetter,
    isLatest: boolean,
    isCalled: boolean,
  ): React.CSSProperties => {
    const s = colTheme.letters[letter];
    if (isLatest) {
      if (colTheme.latestBg) {
        return {
          background: colTheme.latestBg,
          color: colTheme.latestText ?? '#0f172a',
          boxShadow: colTheme.latestShadow,
          border: '2px solid rgba(255,255,255,0.85)',
        };
      }
      return {
        background: 'radial-gradient(circle at 30% 25%, #fef9c3 0%, #fbbf24 46%, #b45309 100%)',
        color: '#0f172a',
        boxShadow: `inset 0 2px 3px rgba(255,255,255,0.68), 0 0 0 3px ${s.accentHex}, 0 0 26px rgba(251,191,36,0.75)`,
        border: '1px solid rgba(255,255,255,0.8)',
      };
    }
    if (isCalled) {
      return {
        background: s.calledBg,
        color: s.calledText,
        boxShadow: s.calledShadow,
        border: '1px solid rgba(255,255,255,0.28)',
      };
    }
    return {
      background: colTheme.idleDarkBg,
      color: 'rgba(241, 245, 249, 0.88)',
      boxShadow: `inset 0 1px 1px rgba(255,255,255,0.14), inset 0 -4px 8px rgba(0,0,0,0.28), 0 2px 6px rgba(0,0,0,0.25)`,
      border: `1px solid ${s.accentHex}38`,
    };
  };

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

  // Sync TV wallpaper with active ball theme when Sync mode is selected or no custom photo is set
  const usesPhotoBg =
    (settings.themeId === 'custom' && Boolean(settings.customBgDataUrl)) ||
    (!theme.syncsWithBalls && Boolean(theme.image));

  const rootBgStyle: React.CSSProperties =
    settings.themeId === 'custom' && settings.customBgDataUrl
      ? {
          backgroundImage: `url(${settings.customBgDataUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : theme.syncsWithBalls
        ? { background: colTheme.stageBg }
        : theme.gradientBg
          ? { background: theme.gradientBg }
          : theme.image
            ? {
                backgroundImage: `url(${theme.image})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : { background: colTheme.stageBg };

  const panelSurfaceStyle: React.CSSProperties = {
    background: colTheme.panelBg,
    borderColor: colTheme.panelBorder,
    boxShadow: `0 18px 48px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.08)`,
  };

  const winBurstKey =
    liveWinners.length > 0 ? `tv-${roundNumber}-${liveWinners.map((w) => w.cardId).join(',')}` : false;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-x-hidden overflow-y-auto text-white select-none"
      style={rootBgStyle}
    >
      <ConfettiBurst triggerKey={winBurstKey} />

      {/* Readability & synced spotlight overlay */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: usesPhotoBg
            ? `radial-gradient(circle at 20% 24%, ${colTheme.accentGlow} 0%, rgba(9,10,16,0.78) 54%, rgba(5,6,10,0.92) 100%)`
            : `radial-gradient(circle at 18% 28%, ${colTheme.accentGlow} 0%, transparent 48%), radial-gradient(circle at 82% 72%, ${colTheme.letters.O.accentHex}20 0%, transparent 46%)`,
        }}
      />

      {/* Sleek high-contrast top bar */}
      <div
        className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 sm:px-6 backdrop-blur-md"
        style={{
          background: colTheme.headerBg,
          borderColor: colTheme.panelBorder,
        }}
      >
        {/* Left: Hall identity & round status */}
        <div className="flex items-center gap-3 min-w-0">
          {logoDataUrl ? (
            <img
              src={logoDataUrl}
              alt={hallName}
              className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-xl object-cover shadow-lg ring-1 ring-white/20"
            />
          ) : (
            <div
              className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl text-lg font-black shadow-lg"
              style={{
                background: colTheme.letters.B.headerBg,
                color: colTheme.letters.B.headerText,
              }}
            >
              KB
            </div>
          )}
          <div className="min-w-0">
            <div
              className="truncate text-lg sm:text-2xl font-black tracking-tight leading-tight"
              style={{ color: '#ffffff' }}
            >
              {hallName}
            </div>
            <div
              className="flex flex-wrap items-center gap-x-2 text-xs sm:text-sm font-bold leading-snug"
              style={{ color: colTheme.accentText }}
            >
              <span>Round #{roundNumber}</span>
              <span aria-hidden="true" style={{ opacity: 0.5 }}>•</span>
              <span>{settings.language === 'am' ? activePattern.amharic : activePattern.label}</span>
              <span aria-hidden="true" style={{ opacity: 0.5 }}>•</span>
              <span className="font-mono-num">{calledNumbers.length}/75 called</span>
            </div>
          </div>
        </div>

        {/* Right: Hero Derash Prize + Compact Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div
            className="flex items-baseline gap-2 rounded-xl border px-3.5 py-1.5 shadow-lg"
            style={{
              background: 'rgba(255,255,255,0.08)',
              borderColor: `${colTheme.accentText}55`,
            }}
          >
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: colTheme.accentText }}
            >
              ደራሽ · Prize
            </span>
            <span
              className="font-mono-num text-xl sm:text-3xl font-black leading-none"
              style={{ color: '#ffffff' }}
            >
              {isGameActive ? winnerPayout.toLocaleString() : '--'}
            </span>
            <span className="text-xs font-bold" style={{ color: colTheme.accentText }}>
              ብር
            </span>
          </div>

          <div className="hidden md:flex">
            <AudioWaveformWidget
              onClick={() => {}}
              isDark
              soundEnabled={settings.soundEnabled}
              ambienceActive={settings.ambienceEnabled && settings.ambienceStyle !== 'off'}
            />
          </div>

          {onChangeColumnTheme && (
            <label
              title="Change TV ball & background colors"
              className="hidden sm:inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-2.5 text-xs font-bold text-white hover:bg-white/15"
            >
              <Palette className="h-4 w-4 shrink-0" style={{ color: colTheme.accentText }} />
              <select
                aria-label="TV color theme"
                value={colTheme.id}
                onChange={(e) => onChangeColumnTheme(e.target.value as BingoColumnThemeId)}
                className="bg-transparent text-xs font-bold outline-none cursor-pointer"
                style={{ color: '#ffffff' }}
              >
                {BINGO_COLUMN_THEMES.map((preset) => (
                  <option
                    key={preset.id}
                    value={preset.id}
                    style={{ background: '#0f172a', color: '#ffffff' }}
                  >
                    {preset.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {onCopyTvLink && (
            <button
              type="button"
              onClick={onCopyTvLink}
              className="hidden lg:inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:brightness-110 cursor-pointer"
              style={{
                borderColor: `${colTheme.accentText}55`,
                background: 'rgba(255,255,255,0.08)',
                color: colTheme.accentText,
              }}
            >
              <span>{t.openTvScreen}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs sm:text-sm font-bold text-white hover:bg-white/20 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden sm:inline">{isFullscreen ? t.tvExitWindow : t.tvFullscreen}</span>
          </button>

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs sm:text-sm font-bold text-white hover:bg-red-600/85 cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">{t.tvExit}</span>
          </button>
        </div>
      </div>

      {/* Slim synced call progress bar */}
      <div className="relative z-20 h-1 w-full bg-white/10">
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${progressPct}%`,
            background: colTheme.haloGradient,
          }}
        />
      </div>

      {/* Winner Celebration Strip */}
      {isGameActive && liveWinners.length > 0 && (
        <div className="relative z-20 flex items-center justify-center gap-3 border-b border-amber-300/60 bg-emerald-600/95 px-6 py-3 text-center shadow-2xl">
          <Trophy className="h-7 w-7 text-amber-200" />
          <div className="text-lg sm:text-2xl font-black tracking-wide text-white">
            ቢንጎ! BINGO! Cartela {liveWinners.map((w) => `#${w.cardId}`).join(', ')}
            {liveWinners[0].patternName ? ` · ${liveWinners[0].patternName}` : ''}
          </div>
        </div>
      )}

      {/* Main Cinema Stage: Left Hero Column + Right Round-Sphere 75-Ball Board */}
      <div className="relative z-10 flex flex-1 flex-col gap-3.5 p-3 sm:p-5 lg:flex-row lg:items-stretch lg:min-h-0 overflow-y-auto">
        {/* Left Hero Stage */}
        <div
          className="flex flex-col items-center justify-between gap-4 rounded-3xl border p-5 sm:p-6 backdrop-blur-md lg:w-[320px] xl:w-[360px] shrink-0"
          style={panelSurfaceStyle}
        >
          {phase === 'SHUFFLING' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
              <LotteryDrum3D active size={300} remainingCount={remainingCount > 0 ? remainingCount : 75} />
              <div
                className="text-2xl font-black tracking-[0.2em]"
                style={{ color: colTheme.accentText }}
              >
                {calledNumbers.length > 0 ? 'RESHUFFLING' : 'SHUFFLING'}
              </div>
              <div className="text-sm font-semibold text-white/85">
                {calledNumbers.length > 0
                  ? `Mixing ${remainingCount} remaining balls`
                  : 'ጨዋታው እየተጀመረ ነው'}
              </div>
            </div>
          ) : (
            <>
              {/* Status label */}
              <div className="flex flex-col items-center gap-1">
                <div
                  className="inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-extrabold uppercase tracking-[0.18em]"
                  style={{
                    color: colTheme.accentText,
                    borderColor: `${colTheme.accentText}45`,
                    background: 'rgba(255,255,255,0.06)',
                  }}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${phase === 'RUNNING' ? 'animate-pulse' : ''}`}
                    style={{
                      background: phase === 'RUNNING' ? '#34d399' : colTheme.accentText,
                    }}
                  />
                  {phase === 'RUNNING'
                    ? t.tvNowCalling
                    : phase === 'PAUSED'
                      ? t.tvPaused
                      : phase === 'WINNER_SHOWN'
                        ? t.winnerVerified
                        : t.tvWaiting}
                </div>
              </div>

              {/* Giant Halo Hero Sphere */}
              <div className="relative flex h-44 w-44 xl:h-56 xl:w-56 items-center justify-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 rounded-full blur-2xl opacity-70"
                  style={{
                    background: currentLetter
                      ? colTheme.letters[currentLetter].accentHex
                      : colTheme.accentGlow,
                  }}
                />
                <div
                  className={`absolute inset-0 rounded-full ${phase === 'RUNNING' ? 'animate-halo-spin' : ''}`}
                  style={{
                    background: colTheme.haloGradient,
                    padding: '6px',
                    boxShadow: `0 0 36px ${colTheme.accentGlow}`,
                  }}
                >
                  <div
                    className="h-full w-full rounded-full"
                    style={{ background: colTheme.headerBg }}
                  />
                </div>
                <div
                  key={currentBall ?? 'idle'}
                  style={
                    currentBall && currentLetter
                      ? getBallStyle(currentLetter, false, true)
                      : {
                          background: colTheme.idleDarkBg,
                          border: `1px solid ${colTheme.panelBorder}`,
                          boxShadow: 'inset 0 8px 20px rgba(255,255,255,0.08), inset 0 -14px 28px rgba(0,0,0,0.45)',
                        }
                  }
                  className={`relative z-10 flex h-36 w-36 xl:h-48 xl:w-48 flex-col items-center justify-center rounded-full shadow-2xl ${
                    currentBall ? 'animate-tumbler-drop' : ''
                  }`}
                >
                  {currentBall && currentLetter ? (
                    <>
                      <span
                        className="text-2xl xl:text-3xl font-black tracking-widest leading-none opacity-95"
                        style={{ color: colTheme.letters[currentLetter].calledText }}
                      >
                        {currentLetter}
                      </span>
                      <span
                        className="font-mono-num text-6xl xl:text-7xl font-black leading-none"
                        style={{ color: colTheme.letters[currentLetter].calledText }}
                      >
                        {currentBall}
                      </span>
                    </>
                  ) : (
                    <span className="font-mono-num text-5xl font-black text-white/60">--</span>
                  )}
                </div>
              </div>

              {/* Callout text */}
              <div className="text-center">
                {currentBall ? (
                  <>
                    <div
                      className="text-2xl xl:text-3xl font-black leading-tight"
                      style={{ color: colTheme.accentText }}
                    >
                      {AMHARIC_NUMBERS[currentBall]}
                    </div>
                    {settings.showAmharicNicknames && nickname && (
                      <div className="mt-1 text-sm font-semibold text-white/80">
                        “{nickname.am}” · {nickname.translit}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm font-semibold text-white/75">
                    {selectedCount > 0
                      ? `${selectedCount} cartelas ready for draw`
                      : 'Waiting for the next round to start'}
                  </div>
                )}
              </div>

              {/* Visual 5x5 Winning Pattern Card */}
              <div
                className="flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  borderColor: colTheme.panelBorder,
                }}
              >
                <div className="min-w-0">
                  <div
                    className="text-[10px] font-extrabold uppercase tracking-wider"
                    style={{ color: colTheme.accentText }}
                  >
                    Winning Pattern
                  </div>
                  <div className="truncate text-sm font-black text-white">
                    {activePattern.label}
                  </div>
                  <div className="truncate text-xs font-semibold text-white/70">
                    {activePattern.amharic}
                  </div>
                </div>
                <div className="grid shrink-0 grid-cols-5 gap-1 rounded-xl bg-black/35 p-1.5 ring-1 ring-white/10">
                  {patternMask.map((row, rIdx) =>
                    row.map((hit, cIdx) => {
                      const isFree = rIdx === 2 && cIdx === 2;
                      return (
                        <span
                          key={`pm-${rIdx}-${cIdx}`}
                          className="h-3 w-3 rounded-[3px]"
                          style={{
                            background: isFree
                              ? '#fbbf24'
                              : hit
                                ? colTheme.letters[BINGO_LETTERS[cIdx]].accentHex
                                : 'rgba(255,255,255,0.14)',
                            boxShadow: hit || isFree ? '0 0 6px rgba(255,255,255,0.35)' : undefined,
                          }}
                        />
                      );
                    }),
                  )}
                </div>
              </div>

              {/* Last 5 Balls */}
              <div
                className="w-full rounded-2xl border px-3.5 py-3"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  borderColor: colTheme.panelBorder,
                }}
              >
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-white/75">
                  <span>{t.tvPreviousBalls}</span>
                  <span className="font-mono-num" style={{ color: colTheme.accentText }}>
                    {remainingCount} left
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  {Array.from({ length: 5 }, (_, idx) => {
                    const num = lastFive[idx];
                    const numLetter = num ? getLetterForNumber(num) : null;
                    return num && numLetter ? (
                      <div
                        key={`tv-last-${num}-${idx}`}
                        style={{
                          ...getBallStyle(numLetter, false, true),
                          boxShadow: `0 0 0 2px ${colTheme.letters[numLetter].accentHex}AA, 0 4px 12px rgba(0,0,0,0.4)`,
                        }}
                        className="flex h-11 w-11 xl:h-12 xl:w-12 shrink-0 flex-col items-center justify-center rounded-full shadow-lg"
                      >
                        <span
                          className="text-[9px] font-black leading-none opacity-90"
                          style={{ color: colTheme.letters[numLetter].calledText }}
                        >
                          {numLetter}
                        </span>
                        <span
                          className="font-mono-num text-sm xl:text-base font-black leading-tight"
                          style={{ color: colTheme.letters[numLetter].calledText }}
                        >
                          {num}
                        </span>
                      </div>
                    ) : (
                      <div
                        key={`tv-empty-${idx}`}
                        className="flex h-11 w-11 xl:h-12 xl:w-12 shrink-0 items-center justify-center rounded-full border border-dashed border-white/20 font-mono-num text-xs text-white/40"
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

        {/* Right 75-Number Master Board — Perfectly ROUND glossy spheres on TV & zero scroll */}
        <div
          className="flex flex-1 flex-col justify-center rounded-3xl border p-3 sm:p-5 backdrop-blur-md lg:min-h-0"
          style={panelSurfaceStyle}
        >
          {/* Phone / Portrait vertical 5-column board */}
          <div className="grid grid-cols-5 gap-1.5 lg:hidden">
            {BINGO_LETTERS.map((letter) => {
              const [start, end] = LETTER_RANGES[letter];
              const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
              const letterStyle = colTheme.letters[letter];
              return (
                <div key={`tv-m-${letter}`} className="flex flex-col items-center gap-1.5">
                  <div
                    style={{ background: letterStyle.headerBg, color: letterStyle.headerText }}
                    className="flex h-10 w-full items-center justify-center rounded-xl text-lg font-black shadow-md"
                  >
                    {letter}
                  </div>
                  {nums.map((num) => {
                    const isCalled = calledSet.has(num);
                    const isLatest = currentBall === num;
                    return (
                      <div
                        key={`tv-m-${num}`}
                        style={{
                          ...getBallStyle(letter, isLatest, isCalled),
                          width: 'min(100%, 44px)',
                          height: 'min(14vw, 44px)',
                        }}
                        className={`font-mono-num flex items-center justify-center rounded-full text-sm font-black transition-transform duration-200 ${
                          isLatest ? 'scale-105 z-10' : ''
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

          {/* Wide TV / Laptop / Landscape Tablet: 5 × 15 perfectly circular spheres */}
          <div className="hidden lg:flex flex-1 flex-col justify-evenly gap-2 xl:gap-3 lg:min-h-0">
            {BINGO_LETTERS.map((letter) => {
              const [start, end] = LETTER_RANGES[letter];
              const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
              const letterStyle = colTheme.letters[letter];
              return (
                <div
                  key={letter}
                  className="grid grid-cols-[58px_repeat(15,minmax(0,1fr))] items-center gap-1 xl:gap-2"
                >
                  <div
                    style={{
                      background: letterStyle.headerBg,
                      color: letterStyle.headerText,
                      width: 'clamp(38px, min(3.6vw, 10.5vh), 58px)',
                      height: 'clamp(38px, min(3.6vw, 10.5vh), 58px)',
                    }}
                    className="mx-auto flex shrink-0 items-center justify-center rounded-2xl text-2xl xl:text-4xl font-black shadow-lg ring-1 ring-white/25"
                  >
                    {letter}
                  </div>
                  {nums.map((num) => {
                    const isCalled = calledSet.has(num);
                    const isLatest = currentBall === num;
                    return (
                      <div key={num} className="flex items-center justify-center">
                        <div
                          style={{
                            ...getBallStyle(letter, isLatest, isCalled),
                            width: 'clamp(30px, min(3.5vw, 10.5vh), 66px)',
                            height: 'clamp(30px, min(3.5vw, 10.5vh), 66px)',
                          }}
                          className={`font-mono-num flex shrink-0 items-center justify-center rounded-full text-[clamp(0.95rem,1.55vw,1.85rem)] font-black leading-none transition-all duration-200 ${
                            isLatest ? 'scale-110 z-10' : ''
                          }`}
                        >
                          {num}
                        </div>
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
