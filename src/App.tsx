import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Menu, X } from 'lucide-react';
import { AdminGeneratorPage } from './components/AdminGeneratorPage';
import { AudioSettingsModal } from './components/AudioSettingsModal';
import { AudioSlicerModal } from './components/AudioSlicerModal';
import { BetModal } from './components/BetModal';
import { CallerBoard } from './components/CallerBoard';
import { CartelaEditorModal } from './components/CartelaEditorModal';
import { CartelaPickerModal } from './components/CartelaPickerModal';
import { CartelaViewerModal } from './components/CartelaViewerModal';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PrintableCartelasModal } from './components/PrintableCartelasModal';
import { RechargeModal } from './components/RechargeModal';
import { ReportsView } from './components/ReportsView';
import { SessionStatsModal } from './components/SessionStatsModal';
import { SettingsView } from './components/SettingsView';
import { SpectatorPhoneView } from './components/SpectatorPhoneView';
import { SpectatorQRModal } from './components/SpectatorQRModal';
import { WinnerCheckerModal } from './components/WinnerCheckerModal';
import { THEME_PRESETS } from './data/constants';
import {
  ActiveGameSnapshot,
  AppSettings,
  AppView,
  Cartela,
  GamePhase,
  IssuedPackageRecord,
  RoundRecord,
  SessionStats,
  ToastMessage,
  UsedPackageRecord,
  UserAccount,
  WinPatternMode,
  WinnerCheckResult,
} from './types/bingo';
import {
  announceBallCall,
  announceGameStart,
  announceWinnerResult,
  extractAnnounceConfig,
  playShuffleDrum,
  playTone,
  stopAllVoice,
  stopAmbience,
  updateAmbience,
  warmAradaClips,
} from './utils/audioEngine';
import { checkCartelaWinner, getDefaultDeck } from './utils/cartelaDeck';
import {
  formatIdRanges,
  markPackageUsedOnServer,
  syncDeveloperPublicKey,
  verifyCartelaPackage,
  verifyCoinPackage,
  verifyRechargeCodeOnline,
} from './utils/packageCrypto';
import { parsePhoneHashRoute, PhoneRoute } from './utils/qrLinks';
import {
  ensureSeedUsers,
  getOrCreateHallId,
  getTodayDateKey,
  isUsingCustomDeck,
  loadActiveGame,
  loadDeck,
  loadIssuedPackages,
  loadRounds,
  loadSessionUsername,
  loadSettings,
  loadUsedPackages,
  loadUsers,
  saveActiveGame,
  saveCustomDeck,
  saveIssuedPackages,
  saveRounds,
  saveSessionUsername,
  saveSettings,
  saveUsedPackages,
  saveUsers,
} from './utils/storage';

function shuffleNumbers(list: number[]): number[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const ALL_75 = Array.from({ length: 75 }, (_, i) => i + 1);

export default function App() {
  const [booted, setBooted] = useState(false);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [activeUsername, setActiveUsername] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [deck, setDeck] = useState<Cartela[]>(() => loadDeck());
  const [customDeckActive, setCustomDeckActive] = useState<boolean>(() => isUsingCustomDeck());
  const [rounds, setRounds] = useState<RoundRecord[]>(() => loadRounds());
  const [usedPackages, setUsedPackages] = useState<UsedPackageRecord[]>(() => loadUsedPackages());
  const [issuedPackages, setIssuedPackages] = useState<IssuedPackageRecord[]>(() => loadIssuedPackages());

  const [hallId] = useState<string>(() => getOrCreateHallId());
  const [view, setView] = useState<AppView>('play');
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.hash.startsWith('#/admin'),
  );
  const [phoneRoute, setPhoneRoute] = useState<PhoneRoute>(
    () => (typeof window !== 'undefined' ? parsePhoneHashRoute(window.location.hash) : null),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live spectator room credentials (strictly in memory)
  const [liveRoom, setLiveRoom] = useState<{ roomCode: string; hostSecret: string } | null>(null);
  const [liveRoomBusy, setLiveRoomBusy] = useState(false);
  const [liveRoomError, setLiveRoomError] = useState<string | null>(null);

  // Sync URL hash for #/admin, #/watch/:room, and #/card/:id
  useEffect(() => {
    const onHashChange = () => {
      setIsAdminRoute(window.location.hash.startsWith('#/admin'));
      setPhoneRoute(parsePhoneHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openAdminPage = () => {
    stopAllVoice();
    window.location.hash = '#/admin';
    setIsAdminRoute(true);
    setPhoneRoute(null);
  };

  const closeAdminPage = () => {
    window.location.hash = '';
    setIsAdminRoute(false);
    setPhoneRoute(null);
  };

  // Game state
  const [phase, setPhase] = useState<GamePhase>('PRE_GAME');
  const [selectedCartelaIds, setSelectedCartelaIds] = useState<number[]>([]);
  const [calledNumbers, setCalledNumbers] = useState<number[]>([]);
  const [remainingNumbers, setRemainingNumbers] = useState<number[]>(ALL_75);
  const [stakePerCard, setStakePerCard] = useState<number>(30);
  const [roundDeductionPct, setRoundDeductionPct] = useState<number>(settings.deductionPercent);
  const [patternMode, setPatternMode] = useState<WinPatternMode>(settings.defaultPatternMode);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [autoPlayEnabled, setAutoPlayEnabled] = useState<boolean>(true);
  const [startedAt, setStartedAt] = useState<string | null>(null);

  // Modals
  const [pickerOpen, setPickerOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [betOpen, setBetOpen] = useState(false);
  const [winnerOpen, setWinnerOpen] = useState(false);
  const [winnerPresetCardId, setWinnerPresetCardId] = useState<number | null>(null);
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [slicerOpen, setSlicerOpen] = useState(false);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [spectatorQrOpen, setSpectatorQrOpen] = useState(false);
  const [sessionStatsOpen, setSessionStatsOpen] = useState(false);
  const [previewShuffling, setPreviewShuffling] = useState(false);
  const [audioClipsVersion, setAudioClipsVersion] = useState(0);

  // Live session stats tracking
  const [sessionRoundsPlayed, setSessionRoundsPlayed] = useState(0);
  const [sessionBallsCalled, setSessionBallsCalled] = useState(0);
  const [ballCallIntervalsMs, setBallCallIntervalsMs] = useState<number[]>([]);
  const [sessionPot, setSessionPot] = useState(0);
  const [sessionHouseIncome, setSessionHouseIncome] = useState(0);
  const lastBallDrawnAtRef = useRef<number | null>(null);
  const roundStartMsRef = useRef<number | null>(null);
  const previewShuffleTimerRef = useRef<number | null>(null);

  // Toast queue
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Boot accounts + recover active game snapshot
  useEffect(() => {
    (async () => {
      await ensureSeedUsers();
      const loadedUsers = loadUsers();
      setUsers(loadedUsers);
      const sess = loadSessionUsername();
      if (sess && loadedUsers.some((u) => u.username.toLowerCase() === sess.toLowerCase())) {
        setActiveUsername(sess);
      }

      const savedRounds = loadRounds();
      const maxRound = savedRounds.reduce((m, r) => Math.max(m, r.roundNumber), 0);

      const snap = loadActiveGame();
      if (snap && snap.phase !== 'PRE_GAME' && snap.phase !== 'SHUFFLING') {
        setPhase(snap.phase === 'RUNNING' ? 'PAUSED' : snap.phase);
        setSelectedCartelaIds(snap.selectedCartelaIds);
        setCalledNumbers(snap.calledNumbers);
        setRemainingNumbers(snap.remainingNumbers);
        setStakePerCard(snap.stakePerCard);
        setRoundDeductionPct(snap.deductionPercent);
        setPatternMode(snap.patternMode);
        setRoundNumber(snap.roundNumber);
        setAutoPlayEnabled(snap.autoPlayEnabled);
        setStartedAt(snap.startedAt);
      } else {
        setRoundNumber(maxRound + 1);
      }
      setBooted(true);
    })();
  }, []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.colorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSettings(settings);
  }, [settings]);

  // Pre-warm Arada voice clips and sync developer ECDSA public key on boot
  useEffect(() => {
    warmAradaClips();
    syncDeveloperPublicKey().catch(() => {});
    return () => {
      stopAmbience();
      if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
    };
  }, []);

  // Sync continuous background hall atmosphere with mixer settings
  useEffect(() => {
    if (!activeUsername || isAdminRoute) {
      stopAmbience();
      return;
    }
    updateAmbience(settings.ambienceEnabled, settings.ambienceStyle, settings.ambienceVolume);
  }, [activeUsername, isAdminRoute, settings.ambienceEnabled, settings.ambienceStyle, settings.ambienceVolume]);

  // Persist active game snapshot for crash/refresh recovery
  useEffect(() => {
    if (!booted) return;
    if (phase === 'PRE_GAME') {
      saveActiveGame(null);
      return;
    }
    if (phase === 'SHUFFLING') return;
    const snap: ActiveGameSnapshot = {
      phase,
      selectedCartelaIds,
      calledNumbers,
      remainingNumbers,
      stakePerCard,
      deductionPercent: roundDeductionPct,
      patternMode,
      roundNumber,
      autoPlayEnabled,
      startedAt,
      lastCheck: null,
    };
    saveActiveGame(snap);
  }, [
    booted,
    phase,
    selectedCartelaIds,
    calledNumbers,
    remainingNumbers,
    stakePerCard,
    roundDeductionPct,
    patternMode,
    roundNumber,
    autoPlayEnabled,
    startedAt,
  ]);

  const activeUser = useMemo(
    () => users.find((u) => u.username.toLowerCase() === activeUsername?.toLowerCase()) ?? null,
    [users, activeUsername],
  );

  const usedPkgIdSet = useMemo(() => new Set(usedPackages.map((p) => p.pkgId)), [usedPackages]);

  const activeTheme = useMemo(
    () => THEME_PRESETS.find((t) => t.id === settings.themeId) ?? THEME_PRESETS[0],
    [settings.themeId],
  );

  const activeCards = useMemo(() => {
    const byId = new Map(deck.map((c) => [c.id, c]));
    return selectedCartelaIds.map((id) => byId.get(id)).filter((c): c is Cartela => !!c);
  }, [deck, selectedCartelaIds]);

  const { liveWinners, nearWinCount } = useMemo(() => {
    if (calledNumbers.length === 0 || activeCards.length === 0) {
      return { liveWinners: [] as WinnerCheckResult[], nearWinCount: 0 };
    }
    const calledSet = new Set(calledNumbers);
    const winners: WinnerCheckResult[] = [];
    let near = 0;
    for (const card of activeCards) {
      const res = checkCartelaWinner(card, calledSet, patternMode);
      if (res.isWinner) winners.push(res);
      else if (res.missingForClosestLine === 1) near++;
    }
    return { liveWinners: winners, nearWinCount: near };
  }, [activeCards, calledNumbers, patternMode]);

  // Compute hot balls drawn in the last 3 completed rounds
  const { lastThreeRoundBallSet, hotBallCounts } = useMemo(() => {
    const recent = rounds.slice(0, 3);
    const counts = new Map<number, number>();
    for (const r of recent) {
      if (!r.calledNumbers) continue;
      for (const n of r.calledNumbers) {
        counts.set(n, (counts.get(n) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .map(([num, count]) => ({ num, count }))
      .sort((a, b) => b.count - a.count || a.num - b.num);
    return {
      lastThreeRoundBallSet: new Set(counts.keys()),
      hotBallCounts: sorted,
    };
  }, [rounds]);

  const sessionStats: SessionStats = useMemo(() => {
    const avgMs =
      ballCallIntervalsMs.length > 0
        ? ballCallIntervalsMs.reduce((sum, v) => sum + v, 0) / ballCallIntervalsMs.length
        : null;
    const minMs = ballCallIntervalsMs.length > 0 ? Math.min(...ballCallIntervalsMs) : null;
    const maxMs = ballCallIntervalsMs.length > 0 ? Math.max(...ballCallIntervalsMs) : null;
    const currentRoundDurationSec =
      roundStartMsRef.current && phase !== 'PRE_GAME'
        ? Math.max(0, Math.floor((Date.now() - roundStartMsRef.current) / 1000))
        : 0;
    return {
      roundsPlayed: sessionRoundsPlayed,
      totalBallsCalled: sessionBallsCalled,
      avgCallTimeSec: avgMs !== null ? avgMs / 1000 : null,
      fastestCallSec: minMs !== null ? minMs / 1000 : null,
      slowestCallSec: maxMs !== null ? maxMs / 1000 : null,
      currentRoundDurationSec,
      sessionPot,
      sessionHouseIncome,
      lastThreeRoundBalls: Array.from(lastThreeRoundBallSet),
      hotBallCounts,
    };
  }, [
    ballCallIntervalsMs,
    sessionRoundsPlayed,
    sessionBallsCalled,
    sessionPot,
    sessionHouseIncome,
    lastThreeRoundBallSet,
    hotBallCounts,
    phase,
    calledNumbers.length,
    sessionStatsOpen,
  ]);

  // Auto-pause & notify when a brand-new winner appears during live play
  const prevWinnerCountRef = useRef(0);
  useEffect(() => {
    if (phase === 'PRE_GAME' || phase === 'SHUFFLING') {
      prevWinnerCountRef.current = 0;
      return;
    }
    if (liveWinners.length > prevWinnerCountRef.current && settings.autoAlertOnWin) {
      if (settings.autoPauseOnWin && phase === 'RUNNING') {
        setPhase('PAUSED');
      }
      playTone('coin', settings.sfxEnabled, settings.sfxVolume);
    }
    prevWinnerCountRef.current = liveWinners.length;
  }, [liveWinners.length, phase, settings.autoAlertOnWin, settings.autoPauseOnWin, settings.sfxEnabled, settings.sfxVolume]);

  // Create/regenerate a host-locked read-only live spectator room
  const createLiveRoom = useCallback(async () => {
    setLiveRoomBusy(true);
    setLiveRoomError(null);
    try {
      const res = await fetch('/api/live/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hallName: settings.hallName || 'Happy Bingo',
          hallLogoDataUrl: settings.customLogoDataUrl,
        }),
      });
      if (!res.ok) throw new Error('Could not create live room');
      const data = (await res.json()) as { roomCode: string; hostSecret: string };
      setLiveRoom({ roomCode: data.roomCode, hostSecret: data.hostSecret });
    } catch {
      setLiveRoomError('Live room needs a connection to the server. Individual cartela QR codes still work 100% offline.');
    } finally {
      setLiveRoomBusy(false);
    }
  }, [settings.hallName, settings.customLogoDataUrl]);

  const handleOpenSpectatorQR = useCallback(() => {
    setSpectatorQrOpen(true);
    if (!liveRoom && !liveRoomBusy) {
      createLiveRoom();
    }
  }, [liveRoom, liveRoomBusy, createLiveRoom]);

  // Push live read-only board updates to spectator room when active
  useEffect(() => {
    if (!liveRoom) return;
    const timer = window.setTimeout(() => {
      fetch('/api/live/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode: liveRoom.roomCode,
          hostSecret: liveRoom.hostSecret,
          hallName: settings.hallName || 'Happy Bingo',
          hallLogoDataUrl: settings.customLogoDataUrl,
          phase,
          roundNumber,
          calledNumbers,
          selectedCount: selectedCartelaIds.length,
          stakePerCard,
          deductionPercent: roundDeductionPct,
          patternMode,
          winningCardIds: liveWinners.map((w) => w.cardId),
          winningPattern: liveWinners[0]?.patternName || null,
          showAmharicNicknames: settings.showAmharicNicknames,
        }),
      }).catch(() => {});
    }, 180);
    return () => window.clearTimeout(timer);
  }, [
    liveRoom,
    settings.hallName,
    settings.customLogoDataUrl,
    settings.showAmharicNicknames,
    phase,
    roundNumber,
    calledNumbers,
    selectedCartelaIds.length,
    stakePerCard,
    roundDeductionPct,
    patternMode,
    liveWinners,
  ]);

  const updateUser = useCallback(
    (username: string, updater: (u: UserAccount) => UserAccount) => {
      setUsers((prev) => {
        const next = prev.map((u) => (u.username.toLowerCase() === username.toLowerCase() ? updater(u) : u));
        saveUsers(next);
        return next;
      });
    },
    [],
  );

  // Draw next random ball safely
  const remainingRef = useRef(remainingNumbers);
  remainingRef.current = remainingNumbers;

  const recordBallCallTiming = useCallback(() => {
    const now = Date.now();
    if (lastBallDrawnAtRef.current !== null) {
      const elapsed = now - lastBallDrawnAtRef.current;
      if (elapsed >= 300 && elapsed <= 120_000) {
        setBallCallIntervalsMs((prev) => [...prev.slice(-299), elapsed]);
      }
    }
    lastBallDrawnAtRef.current = now;
    setSessionBallsCalled((n) => n + 1);
  }, []);

  const drawNextBall = useCallback(() => {
    const rem = remainingRef.current;
    if (rem.length === 0) {
      setPhase('PAUSED');
      notify('All 75 numbers have been called!', 'info');
      return;
    }
    const [nextNum, ...rest] = rem;
    setRemainingNumbers(rest);
    setCalledNumbers((prev) => [...prev, nextNum]);
    recordBallCallTiming();
    announceBallCall(nextNum, extractAnnounceConfig(settings));
  }, [settings, notify, recordBallCallTiming]);

  // Auto-play timer
  useEffect(() => {
    if (phase !== 'RUNNING' || !autoPlayEnabled || remainingNumbers.length === 0) return;
    const ms = Math.max(1000, settings.autoPlaySeconds * 1000);
    const id = window.setInterval(drawNextBall, ms);
    return () => window.clearInterval(id);
  }, [phase, autoPlayEnabled, settings.autoPlaySeconds, remainingNumbers.length, drawNextBall]);

  // Keyboard shortcuts on Play screen
  useEffect(() => {
    if (!activeUser || view !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        pickerOpen ||
        viewerOpen ||
        betOpen ||
        winnerOpen ||
        rechargeOpen ||
        printOpen ||
        editorOpen ||
        slicerOpen ||
        audioModalOpen ||
        spectatorQrOpen ||
        sessionStatsOpen ||
        previewShuffling
      ) {
        if (e.key === 'Escape') {
          setPickerOpen(false);
          setViewerOpen(false);
          setBetOpen(false);
          setWinnerOpen(false);
          setRechargeOpen(false);
          setPrintOpen(false);
          setEditorOpen(false);
          setSlicerOpen(false);
          setAudioModalOpen(false);
          setSpectatorQrOpen(false);
          setSessionStatsOpen(false);
          if (previewShuffling) {
            if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
            setPreviewShuffling(false);
            setPhase('PRE_GAME');
          }
        }
        return;
      }
      if (e.code === 'Space' && (phase === 'RUNNING' || phase === 'PAUSED')) {
        e.preventDefault();
        setPhase((p) => (p === 'RUNNING' ? 'PAUSED' : 'RUNNING'));
      } else if ((e.key === 'n' || e.key === 'N') && (phase === 'RUNNING' || phase === 'PAUSED')) {
        e.preventDefault();
        drawNextBall();
      } else if ((e.key === 'w' || e.key === 'W') && (phase === 'RUNNING' || phase === 'PAUSED')) {
        e.preventDefault();
        setPhase('PAUSED');
        setWinnerPresetCardId(null);
        setWinnerOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeUser,
    view,
    phase,
    pickerOpen,
    viewerOpen,
    betOpen,
    winnerOpen,
    rechargeOpen,
    printOpen,
    editorOpen,
    slicerOpen,
    audioModalOpen,
    spectatorQrOpen,
    sessionStatsOpen,
    previewShuffling,
    drawNextBall,
  ]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleLogin = (user: UserAccount) => {
    setActiveUsername(user.username);
    saveSessionUsername(user.username);
    setView('play');
    notify(`Welcome back, ${user.displayName}`, 'success');
  };

  const handleCreateAccount = (newUser: UserAccount, pkgId?: string) => {
    setUsers((prev) => {
      const next = [...prev, newUser];
      saveUsers(next);
      return next;
    });
    if (pkgId) {
      const rec: UsedPackageRecord = {
        pkgId,
        kind: 'hba',
        redeemedAt: new Date().toISOString(),
        redeemedBy: newUser.username,
        summary: `Activated account with ${newUser.balance} ETB & ${newUser.unlockedCartelas.length} cartelas`,
      };
      setUsedPackages((prev) => {
        const next = [rec, ...prev];
        saveUsedPackages(next);
        return next;
      });
      markPackageUsedOnServer(pkgId, hallId);
    }
    setActiveUsername(newUser.username);
    saveSessionUsername(newUser.username);
    setView('play');
    notify(`Account "${newUser.username}" activated!`, 'success');
  };

  const handleLogout = () => {
    stopAllVoice();
    setPhase((p) => (p === 'RUNNING' ? 'PAUSED' : p));
    setActiveUsername(null);
    saveSessionUsername(null);
  };

  const handleConfirmStartGame = (stake: number, mode: WinPatternMode) => {
    if (!activeUser) return;
    const totalPot = stake * selectedCartelaIds.length;
    const deduction = Math.round((totalPot * settings.deductionPercent) / 100);
    if (deduction > activeUser.balance) {
      notify('Insufficient balance for house deduction.', 'error');
      return;
    }

    updateUser(activeUser.username, (u) => ({
      ...u,
      balance: Math.max(0, u.balance - deduction),
    }));

    setStakePerCard(stake);
    setRoundDeductionPct(settings.deductionPercent);
    setPatternMode(mode);
    setCalledNumbers([]);
    setRemainingNumbers(shuffleNumbers(ALL_75));
    setStartedAt(new Date().toISOString());
    roundStartMsRef.current = Date.now();
    lastBallDrawnAtRef.current = null;
    setPreviewShuffling(false);
    setBetOpen(false);
    setPhase('SHUFFLING');
    const audioCfg = extractAnnounceConfig(settings);
    announceGameStart(audioCfg);

    setTimeout(() => {
      setPhase('RUNNING');
      setTimeout(() => {
        // Draw first ball right after shuffling completes
        const curr = remainingRef.current;
        if (curr.length === 0) return;
        const [first, ...rest] = curr;
        setRemainingNumbers(rest);
        setCalledNumbers([first]);
        recordBallCallTiming();
        announceBallCall(first, audioCfg);
      }, 280);
    }, 2200);
  };

  const handlePreviewShuffle = useCallback(() => {
    if (phase !== 'PRE_GAME') return;
    if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
    setPreviewShuffling(true);
    setPhase('SHUFFLING');
    if (settings.soundEnabled && settings.sfxEnabled) {
      playShuffleDrum(true, settings.sfxVolume, 2400);
    }
    previewShuffleTimerRef.current = window.setTimeout(() => {
      setPreviewShuffling(false);
      setPhase('PRE_GAME');
    }, 2800);
  }, [phase, settings.soundEnabled, settings.sfxEnabled, settings.sfxVolume]);

  const handleCloseShufflePreview = useCallback(() => {
    if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
    setPreviewShuffling(false);
    setPhase('PRE_GAME');
  }, []);

  const handleManualCallNumber = (num: number) => {
    if (phase !== 'RUNNING' && phase !== 'PAUSED') return;
    if (calledNumbers.includes(num)) return;
    setRemainingNumbers((prev) => prev.filter((n) => n !== num));
    setCalledNumbers((prev) => [...prev, num]);
    recordBallCallTiming();
    announceBallCall(num, extractAnnounceConfig(settings));
  };

  const handleAcceptWinner = (result: WinnerCheckResult) => {
    if (!activeUser) return;
    const totalPot = stakePerCard * selectedCartelaIds.length;
    const houseIncome = Math.round((totalPot * roundDeductionPct) / 100);
    const winnerPayout = Math.max(0, totalPot - houseIncome);

    const record: RoundRecord = {
      id: `R-${Date.now()}`,
      roundNumber,
      timestamp: new Date().toISOString(),
      dateKey: getTodayDateKey(),
      stakePerCard,
      playerCount: selectedCartelaIds.length,
      totalPot,
      deductionPercent: roundDeductionPct,
      houseIncome,
      winnerPayout,
      winningCardId: result.cardId,
      winningPattern: result.patternName || 'Winning Pattern',
      patternMode,
      ballsCalled: calledNumbers.length,
      calledNumbers: [...calledNumbers],
      operatorUsername: activeUser.username,
    };

    setRounds((prev) => {
      const next = [record, ...prev];
      saveRounds(next);
      return next;
    });

    setSessionRoundsPlayed((n) => n + 1);
    setSessionPot((p) => p + totalPot);
    setSessionHouseIncome((h) => h + houseIncome);
    lastBallDrawnAtRef.current = null;
    roundStartMsRef.current = null;

    setWinnerOpen(false);
    stopAllVoice();
    setPhase('PRE_GAME');
    setCalledNumbers([]);
    setRemainingNumbers(ALL_75);
    setRoundNumber((n) => n + 1);
    notify(
      `Good Bingo! Cartela #${result.cardId} won ${winnerPayout.toLocaleString()} ብር · Round saved to Reports`,
      'success',
    );
  };

  const handleNewRound = () => {
    stopAllVoice();
    lastBallDrawnAtRef.current = null;
    roundStartMsRef.current = null;
    setPhase('PRE_GAME');
    setCalledNumbers([]);
    setRemainingNumbers(ALL_75);
    notify('Board cleared and ready for a new round', 'info');
  };

  // Developer-signed package redemption handlers
  const handleRedeemCode = async (code: string) => {
    if (!activeUser) return { ok: false, message: 'Please sign in first.' };
    const res = await verifyRechargeCodeOnline(code, hallId);
    if (!res.ok) return { ok: false, message: res.error };
    if (usedPkgIdSet.has(res.pkgId)) {
      return { ok: false, message: 'This recharge code has already been used.' };
    }
    updateUser(activeUser.username, (u) => ({ ...u, balance: u.balance + res.coins }));
    const rec: UsedPackageRecord = {
      pkgId: res.pkgId,
      kind: 'code',
      redeemedAt: new Date().toISOString(),
      redeemedBy: activeUser.username,
      summary: `+${res.coins.toLocaleString()} ETB via code ${res.normalizedCode}`,
    };
    setUsedPackages((prev) => {
      const next = [rec, ...prev];
      saveUsedPackages(next);
      return next;
    });
    playTone('coin', settings.sfxEnabled, settings.sfxVolume);
    notify(`Recharged +${res.coins.toLocaleString()} ብር`, 'success');
    return { ok: true, message: `Added ${res.coins.toLocaleString()} ብር to your coin balance!` };
  };

  const handleRedeemCoinFile = async (rawText: string, fileName: string) => {
    if (!activeUser) return { ok: false, message: 'Please sign in first.' };
    const res = await verifyCoinPackage(rawText, activeUser.username, hallId);
    if (!res.ok) return { ok: false, message: res.error };
    if (usedPkgIdSet.has(res.pkg.pkgId)) {
      return { ok: false, message: `Package "${fileName}" has already been redeemed.` };
    }
    updateUser(activeUser.username, (u) => ({ ...u, balance: u.balance + res.pkg.coins }));
    const rec: UsedPackageRecord = {
      pkgId: res.pkg.pkgId,
      kind: 'bmn',
      redeemedAt: new Date().toISOString(),
      redeemedBy: activeUser.username,
      summary: `+${res.pkg.coins.toLocaleString()} ETB (${res.pkg.label})`,
    };
    setUsedPackages((prev) => {
      const next = [rec, ...prev];
      saveUsedPackages(next);
      return next;
    });
    markPackageUsedOnServer(res.pkg.pkgId, hallId);
    playTone('coin', settings.sfxEnabled, settings.sfxVolume);
    notify(`Recharged +${res.pkg.coins.toLocaleString()} ብር from .bmn file`, 'success');
    return { ok: true, message: `Successfully added ${res.pkg.coins.toLocaleString()} ብር!` };
  };

  const handleUploadCartelaPackage = async (rawText: string, fileName: string) => {
    if (!activeUser) return { ok: false, message: 'Please sign in first.' };
    const res = await verifyCartelaPackage(rawText, activeUser.username, hallId);
    if (!res.ok) return { ok: false, message: res.error };
    if (usedPkgIdSet.has(res.pkg.pkgId)) {
      return { ok: false, message: `Package "${fileName}" has already been used.` };
    }
    const merged = Array.from(new Set([...activeUser.unlockedCartelas, ...res.pkg.cartelaIds])).sort((a, b) => a - b);
    updateUser(activeUser.username, (u) => ({ ...u, unlockedCartelas: merged }));
    const rec: UsedPackageRecord = {
      pkgId: res.pkg.pkgId,
      kind: 'kmtf',
      redeemedAt: new Date().toISOString(),
      redeemedBy: activeUser.username,
      summary: `Unlocked ${res.pkg.cartelaIds.length} cartelas (${formatIdRanges(res.pkg.cartelaIds)})`,
    };
    setUsedPackages((prev) => {
      const next = [rec, ...prev];
      saveUsedPackages(next);
      return next;
    });
    markPackageUsedOnServer(res.pkg.pkgId, hallId);
    playTone('coin', settings.sfxEnabled, settings.sfxVolume);
    notify(`Unlocked ${res.pkg.cartelaIds.length} cartelas!`, 'success');
    return {
      ok: true,
      message: `Unlocked ${res.pkg.cartelaIds.length} cartelas (${formatIdRanges(res.pkg.cartelaIds)}). Total unlocked: ${merged.length}.`,
    };
  };

  const handleCopyPhone = () => {
    navigator.clipboard?.writeText(settings.contactPhone.replace(/\s+/g, '')).catch(() => {});
    notify(`Phone copied: ${settings.contactPhone}`, 'info');
  };

  if (!booted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1120] text-white">
        <div className="text-sm font-semibold tracking-wide text-slate-300">Loading Happy Bingo...</div>
      </div>
    );
  }

  if (phoneRoute) {
    return (
      <SpectatorPhoneView
        route={phoneRoute}
        localDeck={deck}
        onBackToApp={closeAdminPage}
      />
    );
  }

  if (isAdminRoute) {
    return (
      <>
        <AdminGeneratorPage
          hallName={settings.hallName || 'Happy Bingo'}
          currentLogoDataUrl={settings.customLogoDataUrl}
          onApplyLogo={(dataUrl) => handleUpdateSettings({ customLogoDataUrl: dataUrl })}
          issuedPackages={issuedPackages}
          onRecordIssued={(rec) => {
            setIssuedPackages((prev) => {
              const next = [rec, ...prev];
              saveIssuedPackages(next);
              return next;
            });
          }}
          onBackToApp={closeAdminPage}
          onNotify={notify}
        />
        <OfflineIndicator />
        <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`animate-toast-in rounded-xl border px-4 py-2.5 text-xs font-bold shadow-xl backdrop-blur-md ${
                t.tone === 'success'
                  ? 'border-emerald-500/50 bg-emerald-600 text-white'
                  : t.tone === 'error'
                    ? 'border-red-500/50 bg-red-600 text-white'
                    : 'border-white/15 bg-slate-900 text-white'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </>
    );
  }

  if (!activeUser) {
    return (
      <>
        <LoginScreen
          users={users}
          hallId={hallId}
          contactPhone={settings.contactPhone}
          hallName={settings.hallName || 'Happy Bingo'}
          logoDataUrl={settings.customLogoDataUrl}
          onLogin={handleLogin}
          onCreateAccount={handleCreateAccount}
          usedPkgIds={usedPkgIdSet}
          onCopyPhone={handleCopyPhone}
          onOpenAdmin={openAdminPage}
        />
        <OfflineIndicator />
      </>
    );
  }

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'play', label: 'Play' },
    { id: 'reports', label: 'Reports' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--fg)]">
      {/* Clean 3-Zone Top Bar Contract (compact 52px height for zero-scroll laptop play) */}
      <header className="no-print sticky top-0 z-30 flex h-[53px] items-center justify-between gap-8 border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 backdrop-blur-md sm:px-6">
        {/* Zone 1: Single-line wordmark with optional custom branded logo */}
        <button
          type="button"
          onClick={() => setView('play')}
          className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[var(--fg)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {settings.customLogoDataUrl && (
            <img
              src={settings.customLogoDataUrl}
              alt={settings.hallName || 'Happy Bingo'}
              className="h-8 w-8 rounded-lg object-cover shadow-sm"
            />
          )}
          <span>{settings.hallName || 'Happy Bingo'}</span>
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-semibold">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-1 transition whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[var(--brand)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[11px] h-0.5 rounded-full bg-[var(--brand)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (Balance / Recharge) + compact mobile menu trigger */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:block">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={() => setRechargeOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Coins className="h-3.5 w-3.5 text-amber-200" />
            <span className="font-mono-num">{activeUser.balance.toLocaleString()} ብር</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-[var(--border)] p-2 md:hidden cursor-pointer"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <div className="no-print flex flex-wrap gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 md:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                view === item.id
                  ? 'bg-[var(--brand)] text-white'
                  : 'bg-[var(--surface-raised)] text-[var(--fg-muted)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col">
        {view === 'play' && (
          <CallerBoard
            phase={phase}
            theme={activeTheme}
            settings={settings}
            selectedCartelaIds={selectedCartelaIds}
            calledNumbers={calledNumbers}
            stakePerCard={stakePerCard}
            deductionPercent={roundDeductionPct}
            patternMode={patternMode}
            autoPlayEnabled={autoPlayEnabled}
            roundNumber={roundNumber}
            liveWinners={liveWinners}
            nearWinCount={nearWinCount}
            onSelectCartelas={() => setPickerOpen(true)}
            onViewCartelas={() => setViewerOpen(true)}
            onStartGameClick={() => setBetOpen(true)}
            onTogglePause={() => setPhase((p) => (p === 'RUNNING' ? 'PAUSED' : 'RUNNING'))}
            onNextBall={drawNextBall}
            onManualCallNumber={handleManualCallNumber}
            onOpenWinnerChecker={(cardId) => {
              setPhase('PAUSED');
              setWinnerPresetCardId(cardId ?? null);
              setWinnerOpen(true);
            }}
            onNewRound={handleNewRound}
            onToggleAutoPlay={() => setAutoPlayEnabled((v) => !v)}
            onChangeSpeed={(delta) =>
              handleUpdateSettings({
                autoPlaySeconds: Math.max(1, Math.min(10, settings.autoPlaySeconds + delta)),
              })
            }
            onToggleSound={() => {
              const next = !settings.soundEnabled;
              if (!next) stopAllVoice();
              handleUpdateSettings({ soundEnabled: next });
            }}
            onOpenAudioSettings={() => setAudioModalOpen(true)}
            onOpenSpectatorQR={handleOpenSpectatorQR}
            onOpenSessionStats={() => setSessionStatsOpen(true)}
            onPreviewShuffle={handlePreviewShuffle}
            previewShuffling={previewShuffling}
            onCloseShufflePreview={handleCloseShufflePreview}
            lastThreeRoundBallSet={lastThreeRoundBallSet}
            onCopyPhone={handleCopyPhone}
          />
        )}

        {view === 'reports' && (
          <ReportsView
            rounds={rounds}
            onClearRounds={() => {
              setRounds([]);
              saveRounds([]);
              setRoundNumber(1);
              notify('Report history cleared', 'info');
            }}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            user={activeUser}
            hallId={hallId}
            settings={settings}
            deck={deck}
            usingCustomDeck={customDeckActive}
            usedPackages={usedPackages}
            onUpdateSettings={handleUpdateSettings}
            onLogout={handleLogout}
            onOpenRecharge={() => setRechargeOpen(true)}
            onUploadCartelaPackage={handleUploadCartelaPackage}
            onImportCustomDeck={(newDeck) => {
              setDeck(newDeck);
              saveCustomDeck(newDeck);
              setCustomDeckActive(true);
            }}
            onResetDeck={() => {
              const def = getDefaultDeck(200);
              setDeck(def);
              saveCustomDeck(null);
              setCustomDeckActive(false);
              notify('Restored built-in validated 200-card deck', 'info');
            }}
            onOpenPrintableDeck={() => setPrintOpen(true)}
            onOpenCartelaEditor={() => setEditorOpen(true)}
            onOpenAudioSlicer={() => setSlicerOpen(true)}
            onOpenAudioSettings={() => setAudioModalOpen(true)}
            onOpenAdminGenerator={openAdminPage}
            audioClipsVersion={audioClipsVersion}
            onNotify={notify}
          />
        )}
      </main>

      {/* Modals */}
      <CartelaPickerModal
        open={pickerOpen}
        unlockedIds={activeUser.unlockedCartelas}
        initialSelected={selectedCartelaIds}
        totalDeckSize={deck.length}
        onClose={() => setPickerOpen(false)}
        onConfirm={(ids) => {
          setSelectedCartelaIds(ids);
          setPickerOpen(false);
          if (ids.length > 0) notify(`${ids.length} cartelas selected`, 'success');
        }}
      />

      <CartelaViewerModal
        open={viewerOpen}
        cards={activeCards}
        calledNumbers={calledNumbers}
        patternMode={patternMode}
        onClose={() => setViewerOpen(false)}
        onCheckCard={(cardId) => {
          setViewerOpen(false);
          setPhase('PAUSED');
          setWinnerPresetCardId(cardId);
          setWinnerOpen(true);
        }}
      />

      <BetModal
        open={betOpen}
        playerCount={selectedCartelaIds.length}
        currentBalance={activeUser.balance}
        deductionPercent={settings.deductionPercent}
        defaultPatternMode={settings.defaultPatternMode}
        onClose={() => setBetOpen(false)}
        onConfirmStart={handleConfirmStartGame}
      />

      <WinnerCheckerModal
        open={winnerOpen}
        activeCards={activeCards}
        calledNumbers={calledNumbers}
        patternMode={patternMode}
        initialCardId={winnerPresetCardId}
        gameStatusLabel={phase === 'PAUSED' ? 'PAUSED' : phase === 'RUNNING' ? 'RUNNING' : phase}
        onClose={() => setWinnerOpen(false)}
        onCheckAnnounce={(res) =>
          announceWinnerResult(res.isWinner, res.cardId, extractAnnounceConfig(settings))
        }
        onAcceptWinner={handleAcceptWinner}
      />

      <RechargeModal
        open={rechargeOpen}
        currentBalance={activeUser.balance}
        onClose={() => setRechargeOpen(false)}
        onRedeemCode={handleRedeemCode}
        onRedeemFile={handleRedeemCoinFile}
      />

      <PrintableCartelasModal
        open={printOpen}
        deck={deck}
        hallName={settings.hallName || 'Happy Bingo'}
        logoDataUrl={settings.customLogoDataUrl}
        onClose={() => setPrintOpen(false)}
      />

      <CartelaEditorModal
        open={editorOpen}
        deck={deck}
        onClose={() => setEditorOpen(false)}
        onSaveCard={(updatedCard) => {
          setDeck((prev) => {
            const exists = prev.some((c) => c.id === updatedCard.id);
            const next = exists
              ? prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
              : [...prev, updatedCard].sort((a, b) => a.id - b.id);
            saveCustomDeck(next);
            return next;
          });
          setCustomDeckActive(true);
        }}
        onNotify={notify}
      />

      <AudioSlicerModal
        open={slicerOpen}
        onClose={() => setSlicerOpen(false)}
        onClipSaved={() => {
          setAudioClipsVersion((v) => v + 1);
          handleUpdateSettings({ voicePack: 'custom_clips' });
        }}
        onNotify={notify}
      />

      <AudioSettingsModal
        open={audioModalOpen}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onOpenAudioSlicer={() => setSlicerOpen(true)}
        onClose={() => setAudioModalOpen(false)}
      />

      <SpectatorQRModal
        open={spectatorQrOpen}
        roomCode={liveRoom?.roomCode ?? null}
        roomBusy={liveRoomBusy}
        roomError={liveRoomError}
        hallName={settings.hallName || 'Happy Bingo'}
        deck={deck}
        selectedCartelaIds={selectedCartelaIds}
        onClose={() => setSpectatorQrOpen(false)}
        onRegenerateRoom={createLiveRoom}
        onNotify={notify}
      />

      <SessionStatsModal
        open={sessionStatsOpen}
        stats={sessionStats}
        roundNumber={roundNumber}
        autoPlaySeconds={settings.autoPlaySeconds}
        onClose={() => setSessionStatsOpen(false)}
      />

      {/* Offline Status & Toasts */}
      <OfflineIndicator />
      <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-toast-in rounded-xl border px-4 py-2.5 text-xs font-bold shadow-xl backdrop-blur-md ${
              t.tone === 'success'
                ? 'border-emerald-500/50 bg-emerald-600 text-white'
                : t.tone === 'error'
                  ? 'border-red-500/50 bg-red-600 text-white'
                  : t.tone === 'warning'
                    ? 'border-amber-500/50 bg-amber-500 text-slate-950'
                    : 'border-white/15 bg-slate-900 text-white'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
