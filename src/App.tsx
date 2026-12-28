import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Coins, Globe, Menu, X } from 'lucide-react';
import { AudioSettingsModal } from './components/AudioSettingsModal';
import { BetModal } from './components/BetModal';
import { CallerBoard } from './components/CallerBoard';
import { CartelaPickerModal } from './components/CartelaPickerModal';
import { CartelaViewerModal } from './components/CartelaViewerModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RechargeModal } from './components/RechargeModal';
import { SettingsView } from './components/SettingsView';
import { WinnerCheckerModal } from './components/WinnerCheckerModal';

/**
 * Resilient React.lazy wrapper: if a stale tab requests a hashed JS chunk that no
 * longer exists after a GitHub Pages deployment, reload once automatically so
 * operators never get trapped on a blank screen.
 */
function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  chunkKey: string,
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      try {
        const flagKey = `kelal_chunk_retry_${chunkKey}`;
        if (!sessionStorage.getItem(flagKey)) {
          sessionStorage.setItem(flagKey, '1');
          window.location.reload();
          return await new Promise<{ default: T }>(() => {});
        }
        sessionStorage.removeItem(flagKey);
      } catch {
        // ignore storage restrictions
      }
      throw err;
    }
  });
}

// Code-split heavy secondary views & modals to keep initial bundle lean on low-cost phones
const AdminGeneratorPage = lazyWithRetry(
  () => import('./components/AdminGeneratorPage').then((m) => ({ default: m.AdminGeneratorPage })),
  'admin',
);
const AudioSlicerModal = lazyWithRetry(
  () => import('./components/AudioSlicerModal').then((m) => ({ default: m.AudioSlicerModal })),
  'slicer',
);
const CartelaEditorModal = lazyWithRetry(
  () => import('./components/CartelaEditorModal').then((m) => ({ default: m.CartelaEditorModal })),
  'editor',
);
const PrintableCartelasModal = lazyWithRetry(
  () =>
    import('./components/PrintableCartelasModal').then((m) => ({
      default: m.PrintableCartelasModal,
    })),
  'print',
);
const ReportsView = lazyWithRetry(
  () => import('./components/ReportsView').then((m) => ({ default: m.ReportsView })),
  'reports',
);
const SessionStatsModal = lazyWithRetry(
  () => import('./components/SessionStatsModal').then((m) => ({ default: m.SessionStatsModal })),
  'stats',
);
const SpectatorPhoneView = lazyWithRetry(
  () => import('./components/SpectatorPhoneView').then((m) => ({ default: m.SpectatorPhoneView })),
  'spectator',
);
const SpectatorQRModal = lazyWithRetry(
  () => import('./components/SpectatorQRModal').then((m) => ({ default: m.SpectatorQRModal })),
  'spectator_qr',
);
const TvHallDisplay = lazyWithRetry(
  () => import('./components/TvHallDisplay').then((m) => ({ default: m.TvHallDisplay })),
  'tv_hall',
);
const StandaloneTvAudienceView = lazyWithRetry(
  () =>
    import('./components/StandaloneTvAudienceView').then((m) => ({
      default: m.StandaloneTvAudienceView,
    })),
  'tv_audience',
);
const VoiceRecorderModal = lazyWithRetry(
  () => import('./components/VoiceRecorderModal').then((m) => ({ default: m.VoiceRecorderModal })),
  'voice_rec',
);
import { FIREBASE_ENABLED } from './firebase';
import {
  checkPackageUsedInCloud,
  fetchIssuedPackagesFromCloud,
  fetchRedeemedPackagesFromCloud,
  fetchRoundReportsFromCloud,
  syncIssuedPackageToCloud,
  syncRedeemedPackageToCloud,
  syncRoundReportToCloud,
} from './utils/cloudSync';
import { THEME_PRESETS, TRIAL_STARTING_BALANCE_ETB } from './data/constants';
import {
  ActivationPackage,
  ActiveGameSnapshot,
  AppSettings,
  AppView,
  BallCallEvent,
  Cartela,
  GamePhase,
  IssuedPackageRecord,
  LedgerAnchor,
  LedgerEntry,
  RoundAuditEvent,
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
  warmVoiceClips,
} from './utils/audioEngine';
import { getBlockedCardReason, getDefaultDeck, isCardBlocked } from './utils/cartelaDeck';
import {
  LATE_CLAIM_RULE,
  ROUNDING_RULE,
  calculateRoundEconomics,
  calculateWinnerPayouts,
  canChangeCartelasOrStake,
  canEditDeckOrRules,
  canManualCallBall,
  canOperateCaller,
  canUndoLastBallEvent,
  checkCartelaWinnerWithClaimInfo,
  computeShuffleCommitHash,
  cryptoShuffleNumbers,
  findValidWinnersOnLastBall,
  generateShuffleNonce,
  getAllEverDrawnNumbers,
  isOwnerRole,
  isRoundActivePhase,
  reshuffleRemainingBalls,
} from './utils/gameRules';
import { ManualCallConfirmModal, ShuffleProofModal } from './components/RoundActionModals';
import {
  formatIdRanges,
  markPackageUsedOnServer,
  syncDeveloperPublicKey,
  verifyCartelaPackage,
  verifyCoinPackage,
  verifyRechargeCodeOnline,
} from './utils/packageCrypto';
import { parsePhoneHashRoute, PhoneRoute } from './utils/qrLinks';
import { getTranslations } from './utils/i18n';
import {
  TV_BROADCAST_CHANNEL,
  type TvBroadcastPayload,
} from './utils/tvBroadcast';
import { normalizeRecoveredActiveGame } from './utils/indexedDb';
import {
  LedgerIntegrityReport,
  appendSignedLedgerEntry,
  hasOnlySignatureIssues,
  reSignLedgerIfHashChainValid,
  verifyLedgerIntegrity,
} from './utils/ledger';
import {
  ensureSeedUsers,
  getOrCreateHallId,
  getTodayDateKey,
  hydrateStorageFromIndexedDb,
  isUsingCustomDeck,
  loadActiveGame,
  loadDeck,
  loadIssuedPackages,
  loadLedger,
  loadLedgerAnchor,
  loadRounds,
  loadSessionUsername,
  loadSettings,
  loadUsedPackages,
  loadUsers,
  saveActiveGame,
  saveCustomDeck,
  saveIssuedPackages,
  saveLedger,
  saveLedgerAnchor,
  saveRounds,
  saveSessionUsername,
  saveSettings,
  saveUsedPackages,
  saveUsers,
  subscribeStorageSaveErrors,
} from './utils/storage';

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
  const [ledger, setLedger] = useState<LedgerEntry[]>(() => loadLedger());
  const [ledgerAnchor, setLedgerAnchor] = useState<LedgerAnchor | null>(() => loadLedgerAnchor());
  const [ledgerIntegrity, setLedgerIntegrity] = useState<LedgerIntegrityReport | null>(null);
  const [checkingLedger, setCheckingLedger] = useState(false);

  const [hallId, setHallId] = useState<string>(() => getOrCreateHallId());
  const [storageSaveError, setStorageSaveError] = useState<string | null>(null);
  const [recoveryBanner, setRecoveryBanner] = useState<string | null>(null);
  const [view, setView] = useState<AppView>('play');
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.hash.startsWith('#/admin'),
  );
  const [isTvAudienceRoute, setIsTvAudienceRoute] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      (window.location.hash === '#tv' || window.location.hash.startsWith('#/tv')),
  );
  const [phoneRoute, setPhoneRoute] = useState<PhoneRoute>(
    () => (typeof window !== 'undefined' ? parsePhoneHashRoute(window.location.hash) : null),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live spectator room credentials (strictly in memory)
  const [liveRoom, setLiveRoom] = useState<{ roomCode: string; hostSecret: string } | null>(null);
  const [liveRoomBusy, setLiveRoomBusy] = useState(false);
  const [liveRoomError, setLiveRoomError] = useState<string | null>(null);
  const [lastFinishedRound, setLastFinishedRound] = useState<{
    roundNumber: number;
    dateKey: string;
    winningCardIds: number[];
    winningPattern: string | null;
    finishedAt: string;
  } | null>(null);
  const acceptedAnnouncedRef = useRef(false);

  // Sync URL hash for #/admin, #tv, #/watch/:room, and #/card/:id
  useEffect(() => {
    const onHashChange = () => {
      setIsAdminRoute(window.location.hash.startsWith('#/admin'));
      setIsTvAudienceRoute(
        window.location.hash === '#tv' || window.location.hash.startsWith('#/tv'),
      );
      setPhoneRoute(parsePhoneHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openAdminPage = () => {
    stopAllVoice();
    window.location.hash = '#/admin';
    setIsAdminRoute(true);
    setIsTvAudienceRoute(false);
    setPhoneRoute(null);
  };

  const closeAdminPage = () => {
    window.location.hash = '';
    setIsAdminRoute(false);
    setIsTvAudienceRoute(false);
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
  const [deductedFee, setDeductedFee] = useState<number>(0);
  const [shuffleCommitHash, setShuffleCommitHash] = useState<string | undefined>(undefined);
  const [shuffleNonce, setShuffleNonce] = useState<string | undefined>(undefined);
  const [fullShuffledOrder, setFullShuffledOrder] = useState<number[] | undefined>(undefined);
  const [callLog, setCallLog] = useState<BallCallEvent[]>([]);
  const [auditLog, setAuditLog] = useState<RoundAuditEvent[]>([]);
  const [isMidRoundShuffle, setIsMidRoundShuffle] = useState(false);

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
  const [tvDisplayOpen, setTvDisplayOpen] = useState(false);
  const [voiceRecorderOpen, setVoiceRecorderOpen] = useState(false);
  const [pendingManualBall, setPendingManualBall] = useState<number | null>(null);
  const [shuffleProofOpen, setShuffleProofOpen] = useState(false);
  const [previewShuffling, setPreviewShuffling] = useState(false);
  const [audioClipsVersion, setAudioClipsVersion] = useState(0);
  const [lastCloudSyncSummary, setLastCloudSyncSummary] = useState<string | null>(null);

  // Live session stats tracking
  const [sessionRoundsPlayed, setSessionRoundsPlayed] = useState(0);
  const [sessionBallsCalled, setSessionBallsCalled] = useState(0);
  const [ballCallIntervalsMs, setBallCallIntervalsMs] = useState<number[]>([]);
  const [sessionPot, setSessionPot] = useState(0);
  const [sessionHouseIncome, setSessionHouseIncome] = useState(0);
  const lastBallDrawnAtRef = useRef<number | null>(null);
  const roundStartMsRef = useRef<number | null>(null);
  const previewShuffleTimerRef = useRef<number | null>(null);
  const startShuffleTimerRef = useRef<number | null>(null);
  const firstBallTimerRef = useRef<number | null>(null);

  // Toast queue
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Subscribe to IndexedDB / storage save errors so failures are always visible
  useEffect(() => {
    return subscribeStorageSaveErrors((message) => {
      setStorageSaveError(message);
    });
  }, []);

  const reloadInFlightRef = useRef<Promise<void> | null>(null);

  const reloadStateFromStorage = useCallback(async (isInitialBoot: boolean) => {
    if (reloadInFlightRef.current) {
      return reloadInFlightRef.current;
    }
    const task = (async () => {
      await hydrateStorageFromIndexedDb();
      setHallId(getOrCreateHallId());
      setSettings(loadSettings());
      setDeck(loadDeck());
      setCustomDeckActive(isUsingCustomDeck());
      setUsedPackages(loadUsedPackages());
      setIssuedPackages(loadIssuedPackages());

      await ensureSeedUsers();
      const loadedUsers = loadUsers();
      setUsers(loadedUsers);
      const sess = loadSessionUsername();
      if (sess && loadedUsers.some((u) => u.username.toLowerCase() === sess.toLowerCase())) {
        setActiveUsername(sess);
      }

      let nextUsers = loadedUsers;
      let nextLedger = loadLedger();
      let nextAnchor = loadLedgerAnchor();
      let rep = await verifyLedgerIntegrity(nextLedger, nextUsers, nextAnchor);

      // One-time signed trial top-up for existing owner accounts created before the 10,000 ETB trial change.
      if (TRIAL_STARTING_BALANCE_ETB > 0 && rep.ok) {
        for (const u of nextUsers) {
          if (u.role !== 'owner') continue;
          const grantRef = `TRIAL-GRANT-10K-V1-${u.username.toLowerCase()}`;
          if (nextLedger.some((e) => e.reference === grantRef)) continue;
          const topUp = TRIAL_STARTING_BALANCE_ETB - u.balance;
          if (topUp <= 0) continue;
          const newBal = u.balance + topUp;
          nextUsers = nextUsers.map((x) =>
            x.username.toLowerCase() === u.username.toLowerCase() ? { ...x, balance: newBal } : x,
          );
          const appended = await appendSignedLedgerEntry({
            currentLedger: nextLedger,
            users: nextUsers,
            username: u.username,
            type: 'activation',
            amount: topUp,
            balanceAfter: newBal,
            reference: grantRef,
            note: `One-time testing trial credit (+${topUp.toLocaleString()} ETB to reach ${TRIAL_STARTING_BALANCE_ETB.toLocaleString()} ETB)`,
          });
          nextLedger = appended.nextLedger;
          nextAnchor = appended.nextAnchor;
          saveUsers(nextUsers);
          saveLedger(nextLedger);
          saveLedgerAnchor(nextAnchor);
        }
        rep = await verifyLedgerIntegrity(nextLedger, nextUsers, nextAnchor);
        setUsers(nextUsers);
      }

      setLedger(nextLedger);
      setLedgerAnchor(nextAnchor);
      setLedgerIntegrity(rep);

      const savedRounds = loadRounds();
      setRounds(savedRounds);
      const maxRound = savedRounds.reduce((m, r) => Math.max(m, r.roundNumber), 0);

      const rawSnap = loadActiveGame();
      const { snapshot: snap, recoveredWarning } = normalizeRecoveredActiveGame(rawSnap);
      if (snap && snap.phase !== 'PRE_GAME') {
        setPhase(snap.phase);
        setSelectedCartelaIds(snap.selectedCartelaIds.filter((id) => !isCardBlocked(id)));
        setCalledNumbers(snap.calledNumbers);
        setRemainingNumbers(snap.remainingNumbers);
        setStakePerCard(snap.stakePerCard);
        setRoundDeductionPct(snap.deductionPercent);
        setPatternMode(snap.patternMode);
        setRoundNumber(snap.roundNumber);
        setAutoPlayEnabled(snap.autoPlayEnabled);
        setStartedAt(snap.startedAt);
        setDeductedFee(snap.deductedFee ?? 0);
        setShuffleCommitHash(snap.shuffleCommitHash);
        setShuffleNonce(snap.shuffleNonce);
        setFullShuffledOrder(snap.fullShuffledOrder);
        setCallLog(snap.callLog ?? []);
        setAuditLog(snap.auditLog ?? []);
        if (isInitialBoot) {
          setRecoveryBanner(
            `Recovered active Round #${snap.roundNumber} (${snap.calledNumbers.length}/75 balls called, paused safely).${
              recoveredWarning ? ` ${recoveredWarning}` : ''
            }`,
          );
        }
      } else {
        setPhase('PRE_GAME');
        setCalledNumbers([]);
        setRemainingNumbers(ALL_75);
        setRoundNumber(maxRound + 1);
        if (recoveredWarning) setStorageSaveError(recoveredWarning);
      }
      setBooted(true);
    })();
    reloadInFlightRef.current = task;
    try {
      await task;
    } finally {
      reloadInFlightRef.current = null;
    }
  }, []);

  // Boot accounts + hydrate IndexedDB + recover active game snapshot
  useEffect(() => {
    void reloadStateFromStorage(true);
  }, [reloadStateFromStorage]);

  // Sync Tailwind v4 .dark class on <html> & save settings only after IndexedDB hydration
  useEffect(() => {
    const root = document.documentElement;
    if (settings.colorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (booted) {
      saveSettings(settings);
    }
  }, [settings, booted]);

  // Pre-warm active recorded voice pack clips + drum shuffle SFX and sync developer public key on boot
  useEffect(() => {
    warmVoiceClips(settings.voicePack);
    syncDeveloperPublicKey().catch(() => {});
    return () => {
      stopAmbience();
      if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!booted) return;
    warmVoiceClips(settings.voicePack);
  }, [settings.voicePack, booted]);

  const handleCloudSyncNow = useCallback(async () => {
    if (!FIREBASE_ENABLED) return;
    try {
      const [cloudUsed, cloudRounds, cloudIssued] = await Promise.all([
        fetchRedeemedPackagesFromCloud(),
        fetchRoundReportsFromCloud(),
        fetchIssuedPackagesFromCloud(),
      ]);

      if (cloudUsed.length > 0) {
        setUsedPackages((prev) => {
          const map = new Map<string, UsedPackageRecord>();
          for (const r of prev) map.set(r.pkgId, r);
          for (const r of cloudUsed) if (!map.has(r.pkgId)) map.set(r.pkgId, r);
          const merged = Array.from(map.values()).sort((a, b) =>
            b.redeemedAt.localeCompare(a.redeemedAt),
          );
          saveUsedPackages(merged);
          return merged;
        });
      }

      if (cloudRounds.length > 0) {
        setRounds((prev) => {
          const map = new Map<string, RoundRecord>();
          for (const r of prev) map.set(r.id, r);
          for (const r of cloudRounds) if (!map.has(r.id)) map.set(r.id, r);
          const merged = Array.from(map.values()).sort((a, b) =>
            b.timestamp.localeCompare(a.timestamp),
          );
          saveRounds(merged);
          return merged;
        });
      }

      if (cloudIssued.length > 0) {
        setIssuedPackages((prev) => {
          const map = new Map<string, IssuedPackageRecord>();
          for (const r of prev) map.set(r.pkgId, r);
          for (const r of cloudIssued) if (!map.has(r.pkgId)) map.set(r.pkgId, r);
          const merged = Array.from(map.values()).sort((a, b) =>
            b.issuedAt.localeCompare(a.issuedAt),
          );
          saveIssuedPackages(merged);
          return merged;
        });
      }

      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastCloudSyncSummary(
        `Synced at ${timeStr} · ${cloudUsed.length} redeemed · ${cloudRounds.length} rounds`,
      );
      notify('Cloud database synced', 'success');
    } catch {
      notify('Could not sync with cloud right now. Local data is safe.', 'error');
    }
  }, [notify]);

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
      deductedFee,
      shuffleCommitHash,
      shuffleNonce,
      fullShuffledOrder,
      callLog,
      auditLog,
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
    deductedFee,
    shuffleCommitHash,
    shuffleNonce,
    fullShuffledOrder,
    callLog,
    auditLog,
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

  const everCalledNumbers = useMemo(
    () => getAllEverDrawnNumbers(callLog, calledNumbers),
    [callLog, calledNumbers],
  );

  const canUndoLastBall = useMemo(
    () => (activeUser ? canUndoLastBallEvent(activeUser.role, calledNumbers, callLog) : false),
    [activeUser, calledNumbers, callLog],
  );

  const { liveWinners, nearWinCount } = useMemo(() => {
    if (calledNumbers.length === 0 || activeCards.length === 0) {
      return { liveWinners: [] as WinnerCheckResult[], nearWinCount: 0 };
    }
    const winners = findValidWinnersOnLastBall(activeCards, calledNumbers, patternMode, everCalledNumbers);
    let near = 0;
    for (const card of activeCards) {
      const res = checkCartelaWinnerWithClaimInfo(card, calledNumbers, patternMode, everCalledNumbers);
      if (!res.isWinner && !res.isLateClaim && res.missingForClosestLine === 1) near++;
    }
    return { liveWinners: winners, nearWinCount: near };
  }, [activeCards, calledNumbers, patternMode, everCalledNumbers]);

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

  // Broadcast live read-only game state to any open `#tv` audience display tab (100% offline).
  const tvSyncPayloadRef = useRef<TvBroadcastPayload | null>(null);
  useEffect(() => {
    if (isTvAudienceRoute) return;
    const payload: TvBroadcastPayload = {
      type: 'STATE_SYNC',
      hallName: settings.hallName || 'Kelal Bingo',
      logoDataUrl: settings.customLogoDataUrl,
      phase,
      themeId: settings.themeId,
      settings,
      calledNumbers,
      selectedCount: selectedCartelaIds.length,
      stakePerCard,
      deductionPercent: roundDeductionPct,
      patternMode,
      roundNumber,
      liveWinners,
      lastThreeRoundBallNumbers: Array.from(lastThreeRoundBallSet),
    };
    tvSyncPayloadRef.current = payload;
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(TV_BROADCAST_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  }, [
    isTvAudienceRoute,
    settings,
    phase,
    calledNumbers,
    selectedCartelaIds.length,
    stakePerCard,
    roundDeductionPct,
    patternMode,
    roundNumber,
    liveWinners,
    lastThreeRoundBallSet,
  ]);

  useEffect(() => {
    if (isTvAudienceRoute || typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(TV_BROADCAST_CHANNEL);
    ch.onmessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === 'REQUEST_SYNC' && tvSyncPayloadRef.current) {
        ch.postMessage(tvSyncPayloadRef.current);
      }
    };
    return () => ch.close();
  }, [isTvAudienceRoute]);

  const handleCopyTvLink = () => {
    const url = `${window.location.origin}${window.location.pathname}#tv`;
    navigator.clipboard?.writeText(url).catch(() => {});
    notify('TV Display link copied — open it in a new tab/window on the hall TV.', 'success');
  };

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
          hallId,
          hallName: settings.hallName || 'Kelal Bingo',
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
  }, [hallId, settings.hallName, settings.customLogoDataUrl]);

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
          hallName: settings.hallName || 'Kelal Bingo',
          hallLogoDataUrl: settings.customLogoDataUrl,
          phase,
          roundNumber,
          roundDate: getTodayDateKey(),
          roundStartedAt: startedAt,
          calledNumbers,
          selectedCount: selectedCartelaIds.length,
          stakePerCard,
          deductionPercent: roundDeductionPct,
          patternMode,
          winningCardIds: liveWinners.map((w) => w.cardId),
          winningPattern: liveWinners[0]?.patternName || null,
          lastFinishedRound,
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
    startedAt,
    calledNumbers,
    selectedCartelaIds.length,
    stakePerCard,
    roundDeductionPct,
    patternMode,
    liveWinners,
    lastFinishedRound,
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
    const nowIso = new Date().toISOString();
    setRemainingNumbers(rest);
    setCalledNumbers((prev) => {
      const next = [...prev, nextNum];
      setCallLog((log) => [
        ...log,
        {
          num: nextNum,
          seq: next.length,
          source: 'auto',
          calledAt: nowIso,
          calledBy: activeUser?.username ?? 'system',
        },
      ]);
      return next;
    });
    recordBallCallTiming();
    announceBallCall(nextNum, extractAnnounceConfig(settings));
  }, [settings, notify, recordBallCallTiming, activeUser?.username]);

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
        voiceRecorderOpen ||
        audioModalOpen ||
        spectatorQrOpen ||
        sessionStatsOpen ||
        tvDisplayOpen ||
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
          setVoiceRecorderOpen(false);
          setAudioModalOpen(false);
          setSpectatorQrOpen(false);
          setSessionStatsOpen(false);
          setTvDisplayOpen(false);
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
    voiceRecorderOpen,
    audioModalOpen,
    spectatorQrOpen,
    sessionStatsOpen,
    tvDisplayOpen,
    previewShuffling,
    drawNextBall,
  ]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const protectedKeys: Array<keyof AppSettings> = [
        'deductionPercent',
        'derashRounding',
        'defaultPatternMode',
        'manualCallingEnabled',
        'autoAlertOnWin',
        'autoPauseOnWin',
        'hallName',
        'hallCity',
        'hallAddress',
        'contactPhone',
      ];
      const touchesProtected = protectedKeys.some((k) => k in patch);
      if (touchesProtected) {
        if (!activeUser || !isOwnerRole(activeUser.role)) {
          notify('Only the hall owner can change game rules.', 'error');
          return;
        }
        if (isRoundActivePhase(phase)) {
          notify('Game rules are locked while a round is active.', 'warning');
          return;
        }
      }
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    [activeUser, phase, notify],
  );

  const handleLogin = (user: UserAccount) => {
    setActiveUsername(user.username);
    saveSessionUsername(user.username);
    setView('play');
    notify(`Welcome back, ${user.displayName}`, 'success');
  };

  const runLedgerCheck = useCallback(async () => {
    setCheckingLedger(true);
    try {
      const rep = await verifyLedgerIntegrity(loadLedger(), loadUsers(), loadLedgerAnchor());
      setLedgerIntegrity(rep);
      if (!rep.ok) {
        notify(`Ledger warning: ${rep.issues[0]?.message ?? 'Integrity mismatch detected.'}`, 'error');
      }
      return rep;
    } finally {
      setCheckingLedger(false);
    }
  }, [notify]);

  const handleRepairLedgerKey = useCallback(async () => {
    setCheckingLedger(true);
    try {
      const res = await reSignLedgerIfHashChainValid(loadLedger(), loadUsers(), loadLedgerAnchor());
      if (!res.ok) {
        notify(res.error, 'error');
        return;
      }
      saveLedger(res.nextLedger);
      saveLedgerAnchor(res.nextAnchor);
      setLedger(res.nextLedger);
      setLedgerAnchor(res.nextAnchor);
      const rep = await verifyLedgerIntegrity(res.nextLedger, loadUsers(), res.nextAnchor);
      setLedgerIntegrity(rep);
      if (rep.ok) {
        notify('Device signing key repaired — hash chain & balances verified!', 'success');
      }
    } finally {
      setCheckingLedger(false);
    }
  }, [notify]);

  const recordLedgerChange = useCallback(
    async (
      username: string,
      type: LedgerEntry['type'],
      amount: number,
      balanceAfter: number,
      reference: string,
      note: string,
      usersSnapshot: UserAccount[],
    ) => {
      const { nextLedger, nextAnchor } = await appendSignedLedgerEntry({
        currentLedger: loadLedger(),
        users: usersSnapshot,
        username,
        type,
        amount,
        balanceAfter,
        reference,
        note,
      });
      saveLedger(nextLedger);
      saveLedgerAnchor(nextAnchor);
      setLedger(nextLedger);
      setLedgerAnchor(nextAnchor);
      const rep = await verifyLedgerIntegrity(nextLedger, usersSnapshot, nextAnchor);
      setLedgerIntegrity(rep);
      return rep;
    },
    [],
  );

  const handleCreateAccount = async (
    newUser: UserAccount,
    pkgId?: string,
    signedPkg?: ActivationPackage,
  ) => {
    const nextUsers = [...users, newUser];
    saveUsers(nextUsers);
    setUsers(nextUsers);

    await recordLedgerChange(
      newUser.username,
      'activation',
      newUser.balance,
      newUser.balance,
      pkgId || (newUser.balance > 0 ? `TRIAL-GRANT-10K-V1-${newUser.username.toLowerCase()}` : `LOCAL-INIT-${newUser.username}`),
      `Account created (${newUser.role}) with ${newUser.balance} ETB${!pkgId && newUser.balance > 0 ? ' trial credit' : ''} & ${newUser.unlockedCartelas.length} cartelas`,
      nextUsers,
    );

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
      markPackageUsedOnServer(pkgId, hallId, signedPkg);
    }
    setActiveUsername(newUser.username);
    saveSessionUsername(newUser.username);
    setView('play');
    notify(
      newUser.balance > 0
        ? `Account "${newUser.username}" activated with ${newUser.balance.toLocaleString()} ብር!`
        : `Account "${newUser.username}" activated!`,
      'success',
    );
  };

  const handleLogout = () => {
    stopAllVoice();
    setPhase((p) => (p === 'RUNNING' ? 'PAUSED' : p));
    setActiveUsername(null);
    saveSessionUsername(null);
  };

  const handleConfirmStartGame = async (stake: number, mode: WinPatternMode) => {
    if (!activeUser) return;
    if (!canChangeCartelasOrStake(activeUser.role, phase)) {
      notify('Only owners and operators can start a round before play begins.', 'error');
      return;
    }
    const blockedSelected = selectedCartelaIds.filter((id) => isCardBlocked(id));
    if (blockedSelected.length > 0) {
      const firstId = blockedSelected[0];
      notify(
        `Cannot start: blocked misprinted card(s) ${blockedSelected.map((id) => `#${id}`).join(', ')} selected (${getBlockedCardReason(firstId) ?? 'reprint required'}).`,
        'error',
      );
      return;
    }
    const econ = calculateRoundEconomics(
      stake,
      selectedCartelaIds.length,
      settings.deductionPercent,
      settings.derashRounding ?? 'nearest_10',
    );
    // Host prepaid package decreases by the full bet amount (totalPot).
    // The Percent setting only controls the host's profit vs the winner prize (Derash).
    const deduction = econ.totalPot;

    // Verify signed append-only balance ledger before starting a money round
    const integrity = await verifyLedgerIntegrity(loadLedger(), loadUsers(), loadLedgerAnchor());
    setLedgerIntegrity(integrity);
    if (!integrity.ok) {
      notify(
        `Cannot start round: balance ledger check failed (${integrity.issues[0]?.message ?? 'tamper/rollback detected'}). Open Settings to review.`,
        'error',
      );
      return;
    }

    if (deduction > activeUser.balance) {
      notify('Insufficient package balance for this round total bet.', 'error');
      return;
    }

    let shuffledOrder: number[];
    let nonce: string;
    let commitHash: string;
    try {
      shuffledOrder = cryptoShuffleNumbers(ALL_75);
      nonce = generateShuffleNonce();
      commitHash = await computeShuffleCommitHash(shuffledOrder, nonce);
    } catch {
      notify('Secure random generator is unavailable in this browser.', 'error');
      return;
    }

    const startIso = new Date().toISOString();
    const startAudit: RoundAuditEvent = {
      id: `A-${Date.now()}-start`,
      timestamp: startIso,
      actor: activeUser.username,
      action: 'round_started',
      detail: `Started round #${roundNumber} · ${selectedCartelaIds.length} cards · ${stake} ETB stake · hash ${commitHash.slice(0, 12)}`,
    };

    const nextBalance = Math.max(0, activeUser.balance - deduction);
    const nextUsers = users.map((u) =>
      u.username.toLowerCase() === activeUser.username.toLowerCase()
        ? { ...u, balance: nextBalance }
        : u,
    );
    saveUsers(nextUsers);
    setUsers(nextUsers);
    await recordLedgerChange(
      activeUser.username,
      'round_deduction',
      -deduction,
      nextBalance,
      `R-${roundNumber}`,
      `Round #${roundNumber} bet deduction (${selectedCartelaIds.length} cards × ${stake} ETB; host profit @ ${settings.deductionPercent}%)`,
      nextUsers,
    );

    setStakePerCard(stake);
    setRoundDeductionPct(settings.deductionPercent);
    setPatternMode(mode);
    setDeductedFee(deduction);
    setCalledNumbers([]);
    setRemainingNumbers(shuffledOrder);
    setFullShuffledOrder(shuffledOrder);
    setShuffleNonce(nonce);
    setShuffleCommitHash(commitHash);
    setCallLog([]);
    setAuditLog([startAudit]);
    setStartedAt(startIso);
    roundStartMsRef.current = Date.now();
    lastBallDrawnAtRef.current = null;
    setPreviewShuffling(false);
    setBetOpen(false);
    setPhase('SHUFFLING');
    const audioCfg = extractAnnounceConfig(settings);
    announceGameStart(audioCfg);

    if (startShuffleTimerRef.current) window.clearTimeout(startShuffleTimerRef.current);
    if (firstBallTimerRef.current) window.clearTimeout(firstBallTimerRef.current);

    startShuffleTimerRef.current = window.setTimeout(() => {
      startShuffleTimerRef.current = null;
      setPhase('RUNNING');
      firstBallTimerRef.current = window.setTimeout(() => {
        firstBallTimerRef.current = null;
        const curr = remainingRef.current;
        if (curr.length === 0) return;
        const [first, ...rest] = curr;
        setRemainingNumbers(rest);
        setCalledNumbers([first]);
        setCallLog([
          {
            num: first,
            seq: 1,
            source: 'auto',
            calledAt: new Date().toISOString(),
            calledBy: activeUser.username,
          },
        ]);
        recordBallCallTiming();
        announceBallCall(first, audioCfg);
      }, 320);
    }, 2800);
  };

  const handlePreviewShuffle = useCallback(() => {
    if (phase !== 'PRE_GAME') return;
    if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
    setPreviewShuffling(true);
    setPhase('SHUFFLING');
    if (settings.soundEnabled && settings.sfxEnabled) {
      playShuffleDrum(true, settings.sfxVolume, 3000);
    }
    previewShuffleTimerRef.current = window.setTimeout(() => {
      setPreviewShuffling(false);
      setPhase('PRE_GAME');
    }, 3200);
  }, [phase, settings.soundEnabled, settings.sfxEnabled, settings.sfxVolume]);

  const handleCloseShufflePreview = useCallback(() => {
    if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
    setPreviewShuffling(false);
    setPhase('PRE_GAME');
  }, []);

  const handleShuffleRemaining = useCallback(async () => {
    if (!activeUser || !canOperateCaller(activeUser.role)) return;
    if (phase !== 'RUNNING' && phase !== 'PAUSED') return;
    if (remainingNumbers.length <= 1) {
      notify('Not enough remaining balls to reshuffle.', 'info');
      return;
    }

    const resumePhase: GamePhase = phase;
    let newRemaining: number[];
    let newFullOrder: number[];
    let newNonce: string;
    let newCommitHash: string;
    try {
      const reshuffled = reshuffleRemainingBalls(calledNumbers, remainingNumbers);
      newRemaining = reshuffled.newRemaining;
      newFullOrder = reshuffled.newFullOrder;
      newNonce = generateShuffleNonce();
      newCommitHash = await computeShuffleCommitHash(newFullOrder, newNonce);
    } catch {
      notify('Secure random generator is unavailable in this browser.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const auditEvent: RoundAuditEvent = {
      id: `A-${Date.now()}-reshuffle`,
      timestamp: nowIso,
      actor: activeUser.username,
      action: 'reshuffle',
      detail: `Reshuffled ${newRemaining.length} uncalled balls (${calledNumbers.length} called preserved) · hash ${newCommitHash.slice(0, 12)}`,
    };

    setRemainingNumbers(newRemaining);
    setFullShuffledOrder(newFullOrder);
    setShuffleNonce(newNonce);
    setShuffleCommitHash(newCommitHash);
    setAuditLog((prev) => [...prev, auditEvent]);
    setIsMidRoundShuffle(true);
    setPhase('SHUFFLING');

    if (settings.soundEnabled && settings.sfxEnabled) {
      playShuffleDrum(true, settings.sfxVolume, 3000);
    }

    if (previewShuffleTimerRef.current) window.clearTimeout(previewShuffleTimerRef.current);
    previewShuffleTimerRef.current = window.setTimeout(() => {
      setIsMidRoundShuffle(false);
      setPhase(resumePhase);
      notify(`Reshuffled ${newRemaining.length} remaining balls.`, 'success');
    }, 3000);
  }, [
    activeUser,
    phase,
    remainingNumbers,
    calledNumbers,
    settings.soundEnabled,
    settings.sfxEnabled,
    settings.sfxVolume,
    notify,
  ]);

  const handleRequestManualCallNumber = (num: number) => {
    if (!activeUser || !canManualCallBall(activeUser.role, settings.manualCallingEnabled, phase)) {
      notify('Manual calling is disabled. Only the owner can enable it before a round.', 'warning');
      return;
    }
    if (calledNumbers.includes(num)) return;
    setPhase('PAUSED');
    setPendingManualBall(num);
  };

  const handleConfirmManualCall = (num: number) => {
    setPendingManualBall(null);
    if (!activeUser || !canManualCallBall(activeUser.role, settings.manualCallingEnabled, phase)) return;
    if (calledNumbers.includes(num)) return;
    const nowIso = new Date().toISOString();
    setRemainingNumbers((prev) => prev.filter((n) => n !== num));
    setCalledNumbers((prev) => {
      const next = [...prev, num];
      setCallLog((log) => [
        ...log,
        {
          num,
          seq: next.length,
          source: 'manual',
          calledAt: nowIso,
          calledBy: activeUser.username,
        },
      ]);
      return next;
    });
    setAuditLog((prev) => [
      ...prev,
      {
        id: `A-${Date.now()}-manual-${num}`,
        timestamp: nowIso,
        actor: activeUser.username,
        action: 'manual_call',
        ball: num,
        detail: `Manually called ball ${num} (confirmed by owner)`,
      },
    ]);
    recordBallCallTiming();
    announceBallCall(num, extractAnnounceConfig(settings));
    notify(`Ball ${num} called manually and logged`, 'warning');
  };

  const handleUndoLastBall = () => {
    if (!activeUser || !canUndoLastBallEvent(activeUser.role, calledNumbers, callLog)) {
      notify('Undo is only allowed for the owner to correct the most recent manual call.', 'warning');
      return;
    }
    const lastBall = calledNumbers[calledNumbers.length - 1];
    const nowIso = new Date().toISOString();
    setCalledNumbers((prev) => prev.slice(0, -1));
    setRemainingNumbers((prev) => [lastBall, ...prev.filter((n) => n !== lastBall)]);
    setCallLog((prev) => {
      const idx = [...prev].reverse().findIndex((e) => e.num === lastBall && !e.undone);
      if (idx === -1) return prev;
      const realIdx = prev.length - 1 - idx;
      return prev.map((e, i) =>
        i === realIdx ? { ...e, undone: true, undoneAt: nowIso, undoneBy: activeUser.username } : e,
      );
    });
    setAuditLog((prev) => [
      ...prev,
      {
        id: `A-${Date.now()}-undo-${lastBall}`,
        timestamp: nowIso,
        actor: activeUser.username,
        action: 'undo_ball',
        ball: lastBall,
        detail: `Undid manual ball ${lastBall} and returned it to draw queue`,
      },
    ]);
    notify(`Undid manual ball ${lastBall} (logged)`, 'info');
  };

  const clearRoundRuntimeState = (preserveVoice = false) => {
    if (startShuffleTimerRef.current) {
      window.clearTimeout(startShuffleTimerRef.current);
      startShuffleTimerRef.current = null;
    }
    if (firstBallTimerRef.current) {
      window.clearTimeout(firstBallTimerRef.current);
      firstBallTimerRef.current = null;
    }
    if (!preserveVoice) {
      stopAllVoice();
    }
    lastBallDrawnAtRef.current = null;
    roundStartMsRef.current = null;
    setPhase('PRE_GAME');
    setCalledNumbers([]);
    setRemainingNumbers(ALL_75);
    setDeductedFee(0);
    setShuffleCommitHash(undefined);
    setShuffleNonce(undefined);
    setFullShuffledOrder(undefined);
    setCallLog([]);
    setAuditLog([]);
    setPendingManualBall(null);
  };

  const handleAcceptWinner = (
    winners: WinnerCheckResult[],
    _payoutMode: 'single' | 'split',
    _payoutPerWinner: number,
    allowLateOverride = false,
  ) => {
    if (!activeUser || winners.length === 0) return;
    const lastIndex = calledNumbers.length - 1;
    // Allow manual owner/caller override on late claims; otherwise enforce same last-ball check.
    const sameBallWinners = allowLateOverride
      ? winners.filter((w) => w.cardId > 0)
      : winners.filter(
          (w) => w.isWinner && (w.winningBallIndex === undefined || w.winningBallIndex === lastIndex),
        );
    if (sameBallWinners.length === 0) {
      notify('Claim rejected: winning line must complete on the last ball called.', 'error');
      return;
    }
    const primary = sameBallWinners[0];
    const winningCardIds = Array.from(new Set(sameBallWinners.map((w) => w.cardId))).sort((a, b) => a - b);
    const econ = calculateRoundEconomics(
      stakePerCard,
      selectedCartelaIds.length,
      roundDeductionPct,
      settings.derashRounding ?? 'nearest_10',
    );
    const split = calculateWinnerPayouts(econ.winnerPayout, winningCardIds.length);
    const nowIso = new Date().toISOString();

    const overrideEvents: RoundAuditEvent[] = allowLateOverride
      ? [
          {
            id: `A-${Date.now()}-override`,
            timestamp: nowIso,
            actor: activeUser.username,
            action: 'late_claim_override',
            detail: `Host manually approved late claim for card(s) ${winningCardIds.map((id) => `#${id}`).join(', ')}`,
          },
        ]
      : [];

    const completedAudit: RoundAuditEvent[] = [
      ...auditLog,
      ...overrideEvents,
      {
        id: `A-${Date.now()}-done`,
        timestamp: nowIso,
        actor: activeUser.username,
        action: 'round_completed',
        detail: `Winner(s): ${winningCardIds.map((id) => `#${id}`).join(', ')} · ${split.payoutPerWinner} ETB each${
          split.remainderToHouse > 0 ? ` (+${split.remainderToHouse} house remainder)` : ''
        }${allowLateOverride ? ' (late claim approved by host)' : ''}`,
      },
    ];

    const record: RoundRecord = {
      id: `R-${Date.now()}`,
      roundNumber,
      status: 'completed',
      timestamp: nowIso,
      dateKey: getTodayDateKey(),
      stakePerCard,
      playerCount: selectedCartelaIds.length,
      totalPot: econ.totalPot,
      deductionPercent: roundDeductionPct,
      houseIncome: econ.houseIncome,
      winnerPayout: econ.winnerPayout,
      winningCardId: primary.cardId,
      winningCardIds,
      payoutMode: split.payoutMode,
      payoutPerWinner: split.payoutPerWinner,
      roundingRemainder: split.remainderToHouse,
      roundingRule: ROUNDING_RULE,
      lateClaimRule: LATE_CLAIM_RULE,
      winningPattern: primary.patternName || 'Winning Pattern',
      patternMode,
      ballsCalled: calledNumbers.length,
      calledNumbers: [...calledNumbers],
      operatorUsername: activeUser.username,
      shuffleCommitHash,
      shuffleNonce,
      revealedOrder: fullShuffledOrder,
      callLog,
      auditLog: completedAudit,
    };

    setRounds((prev) => {
      const next = [record, ...prev];
      saveRounds(next);
      return next;
    });
    syncRoundReportToCloud(record, hallId).catch(() => {});

    setSessionRoundsPlayed((n) => n + 1);
    setSessionPot((p) => p + econ.totalPot);
    setSessionHouseIncome((h) => h + econ.houseIncome);

    setLastFinishedRound({
      roundNumber,
      dateKey: record.dateKey,
      winningCardIds,
      winningPattern: record.winningPattern || null,
      finishedAt: nowIso,
    });
    setWinnerOpen(false);
    clearRoundRuntimeState(true);
    setRoundNumber((n) => n + 1);
    // Announce "ይህ ካርቴላ አሸንፏል" once per win (either via onAcceptedAnnounce or fallback here)
    if (!acceptedAnnouncedRef.current) {
      announceWinnerResult(true, primary.cardId, extractAnnounceConfig(settings));
    }
    acceptedAnnouncedRef.current = false;
    notify(
      split.payoutMode === 'split'
        ? `Good Bingo! Split across ${winningCardIds.map((id) => `#${id}`).join(', ')} (${split.payoutPerWinner.toLocaleString()} ብር each${
            split.remainderToHouse > 0 ? `, +${split.remainderToHouse} house` : ''
          }) · Saved to Reports`
        : `Good Bingo! Cartela #${primary.cardId} won ${econ.winnerPayout.toLocaleString()} ብር · Round saved to Reports`,
      'success',
    );
  };

  const handleNewRound = () => {
    if (!activeUser || !canOperateCaller(activeUser.role)) return;
    clearRoundRuntimeState();
    notify('Board cleared and ready for a new round', 'info');
  };

  // Developer-signed package redemption handlers with cloud anti-replay check & signed ledger
  const handleRedeemCode = async (code: string) => {
    if (!activeUser) return { ok: false, message: 'Please sign in first.' };
    const integrity = await verifyLedgerIntegrity(loadLedger(), loadUsers(), loadLedgerAnchor());
    setLedgerIntegrity(integrity);
    if (!integrity.ok) {
      return { ok: false, message: 'Balance ledger integrity check failed. Review Settings before redeeming.' };
    }
    const res = await verifyRechargeCodeOnline(code, hallId);
    if (!res.ok) return { ok: false, message: res.error };
    if (usedPkgIdSet.has(res.pkgId)) {
      return { ok: false, message: 'This recharge code has already been used.' };
    }
    const alreadyInCloud = await checkPackageUsedInCloud(res.pkgId).catch(() => false);
    if (alreadyInCloud) {
      return { ok: false, message: 'This recharge code was already redeemed on another device.' };
    }
    const nextBalance = activeUser.balance + res.coins;
    const nextUsers = users.map((u) =>
      u.username.toLowerCase() === activeUser.username.toLowerCase()
        ? { ...u, balance: nextBalance }
        : u,
    );
    saveUsers(nextUsers);
    setUsers(nextUsers);
    await recordLedgerChange(
      activeUser.username,
      'recharge_code',
      res.coins,
      nextBalance,
      res.pkgId,
      `Recharge code ${res.normalizedCode}`,
      nextUsers,
    );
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
    syncRedeemedPackageToCloud(rec, hallId).catch(() => {});
    playTone('coin', settings.sfxEnabled, settings.sfxVolume);
    notify(`Recharged +${res.coins.toLocaleString()} ብር`, 'success');
    return { ok: true, message: `Added ${res.coins.toLocaleString()} ብር to your coin balance!` };
  };

  const handleRedeemCoinFile = async (rawText: string, fileName: string) => {
    if (!activeUser) return { ok: false, message: 'Please sign in first.' };
    const integrity = await verifyLedgerIntegrity(loadLedger(), loadUsers(), loadLedgerAnchor());
    setLedgerIntegrity(integrity);
    if (!integrity.ok) {
      return { ok: false, message: 'Balance ledger integrity check failed. Review Settings before redeeming.' };
    }
    const res = await verifyCoinPackage(rawText, activeUser.username, hallId);
    if (!res.ok) return { ok: false, message: res.error };
    if (usedPkgIdSet.has(res.pkg.pkgId)) {
      return { ok: false, message: `Package "${fileName}" has already been redeemed.` };
    }
    const alreadyInCloud = await checkPackageUsedInCloud(res.pkg.pkgId).catch(() => false);
    if (alreadyInCloud) {
      return { ok: false, message: `Package "${fileName}" was already redeemed in the cloud.` };
    }
    const nextBalance = activeUser.balance + res.pkg.coins;
    const nextUsers = users.map((u) =>
      u.username.toLowerCase() === activeUser.username.toLowerCase()
        ? { ...u, balance: nextBalance }
        : u,
    );
    saveUsers(nextUsers);
    setUsers(nextUsers);
    await recordLedgerChange(
      activeUser.username,
      'recharge_file',
      res.pkg.coins,
      nextBalance,
      res.pkg.pkgId,
      `Signed .bmn file (${res.pkg.label})`,
      nextUsers,
    );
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
    markPackageUsedOnServer(res.pkg.pkgId, hallId, res.pkg);
    syncRedeemedPackageToCloud(rec, hallId).catch(() => {});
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
    const alreadyInCloud = await checkPackageUsedInCloud(res.pkg.pkgId).catch(() => false);
    if (alreadyInCloud) {
      return { ok: false, message: `Package "${fileName}" was already redeemed in the cloud.` };
    }
    const merged = Array.from(new Set([...activeUser.unlockedCartelas, ...res.pkg.cartelaIds])).sort((a, b) => a - b);
    const nextUsers = users.map((u) =>
      u.username.toLowerCase() === activeUser.username.toLowerCase()
        ? { ...u, unlockedCartelas: merged }
        : u,
    );
    saveUsers(nextUsers);
    setUsers(nextUsers);
    await recordLedgerChange(
      activeUser.username,
      'cartela_unlock',
      0,
      activeUser.balance,
      res.pkg.pkgId,
      `Unlocked ${res.pkg.cartelaIds.length} cartelas (${formatIdRanges(res.pkg.cartelaIds)})`,
      nextUsers,
    );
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
    markPackageUsedOnServer(res.pkg.pkgId, hallId, res.pkg);
    syncRedeemedPackageToCloud(rec, hallId).catch(() => {});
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
        <div className="text-sm font-semibold tracking-wide text-slate-300">Loading Kelal Bingo...</div>
      </div>
    );
  }

  if (isTvAudienceRoute) {
    return (
      <ErrorBoundary onReset={closeAdminPage} resetLabel="Back to Caller">
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#060913] text-base font-bold text-slate-300">
              Loading audience display...
            </div>
          }
        >
          <StandaloneTvAudienceView onExit={closeAdminPage} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (phoneRoute) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#0b1120] text-sm font-semibold text-slate-300">
            Loading viewer...
          </div>
        }
      >
        <SpectatorPhoneView
          route={phoneRoute}
          localDeck={deck}
          onBackToApp={closeAdminPage}
        />
      </Suspense>
    );
  }

  if (isAdminRoute) {
    return (
      <>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#0b1120] text-sm font-semibold text-slate-300">
              Loading admin console...
            </div>
          }
        >
          <AdminGeneratorPage
            hallName={settings.hallName || 'Kelal Bingo'}
            currentLogoDataUrl={settings.customLogoDataUrl}
            onApplyLogo={(dataUrl) => handleUpdateSettings({ customLogoDataUrl: dataUrl })}
            issuedPackages={issuedPackages}
            onRecordIssued={(rec) => {
              setIssuedPackages((prev) => {
                const next = [rec, ...prev];
                saveIssuedPackages(next);
                return next;
              });
              syncIssuedPackageToCloud(rec).catch(() => {});
            }}
            onCloudSyncNow={handleCloudSyncNow}
            lastCloudSyncSummary={lastCloudSyncSummary}
            onBackToApp={closeAdminPage}
            onNotify={notify}
          />
        </Suspense>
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
          hallName={settings.hallName || 'Kelal Bingo'}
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

  const t = getTranslations(settings.language);
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'play', label: t.navPlay },
    { id: 'reports', label: t.navReports },
    { id: 'settings', label: t.navSettings },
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
              alt={settings.hallName || 'Kelal Bingo'}
              className="h-8 w-8 rounded-lg object-cover shadow-sm"
            />
          )}
          <span>{settings.hallName || 'Kelal Bingo'}</span>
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

        {/* Zone 3: Language toggle + Balance/Recharge + compact mobile menu trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={() =>
              handleUpdateSettings({
                language: settings.language === 'am' ? 'en' : 'am',
              })
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 text-sm font-bold text-[var(--fg)] transition hover:border-[var(--brand)] whitespace-nowrap shrink-0 cursor-pointer"
            title="Switch Language (English / አማርኛ)"
          >
            <Globe className="h-4 w-4 text-[var(--brand)]" />
            <span>{t.langToggle}</span>
          </button>
          <button
            type="button"
            onClick={() => setRechargeOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 text-sm font-bold text-white transition hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Coins className="h-4 w-4 text-amber-200" />
            <span className="font-mono-num">{activeUser.balance.toLocaleString()} ብር</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[var(--border)] p-2 md:hidden cursor-pointer"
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

      {/* Visible Storage Save Error, Ledger Tamper & Power-Loss Recovery Banners */}
      {ledgerIntegrity && !ledgerIntegrity.ok && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-red-400/50 bg-red-700 px-4 py-2 text-xs font-bold text-white">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Balance ledger warning: {ledgerIntegrity.issues[0]?.message ?? 'Editing or rollback detected.'} New rounds are paused until reviewed.
          </span>
          <div className="flex items-center gap-2">
            {hasOnlySignatureIssues(ledgerIntegrity) && (
              <button
                type="button"
                disabled={checkingLedger}
                onClick={handleRepairLedgerKey}
                className="rounded bg-emerald-500 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
              >
                {checkingLedger ? 'Verifying...' : 'Repair Device Key'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('settings')}
              className="rounded bg-white/15 px-2.5 py-0.5 text-[11px] hover:bg-white/25 cursor-pointer"
            >
              Inspect in Settings
            </button>
          </div>
        </div>
      )}
      {storageSaveError && (
        <div className="no-print flex items-center justify-between gap-3 border-b border-red-500/40 bg-red-600 px-4 py-2 text-xs font-bold text-white">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Save error: {storageSaveError} Export a backup from Settings immediately.
          </span>
          <button
            type="button"
            onClick={() => setStorageSaveError(null)}
            className="rounded bg-white/15 px-2 py-0.5 text-[11px] hover:bg-white/25 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {recoveryBanner && (
        <div className="no-print flex items-center justify-between gap-3 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-800 dark:text-amber-200">
          <span>{recoveryBanner}</span>
          <button
            type="button"
            onClick={() => setRecoveryBanner(null)}
            className="rounded border border-amber-500/40 px-2 py-0.5 text-[11px] hover:bg-amber-500/20 cursor-pointer"
          >
            OK
          </button>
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
            derashRounding={settings.derashRounding ?? 'nearest_10'}
            patternMode={patternMode}
            autoPlayEnabled={autoPlayEnabled}
            roundNumber={roundNumber}
            liveWinners={liveWinners}
            nearWinCount={nearWinCount}
            remainingCount={remainingNumbers.length}
            isMidRoundShuffle={isMidRoundShuffle}
            onSelectCartelas={() => {
              if (!canChangeCartelasOrStake(activeUser.role, phase)) {
                notify('Cartelas are locked while a round is active.', 'warning');
                return;
              }
              setPickerOpen(true);
            }}
            onViewCartelas={() => setViewerOpen(true)}
            onStartGameClick={() => {
              if (!canChangeCartelasOrStake(activeUser.role, phase)) return;
              setBetOpen(true);
            }}
            onTogglePause={() => {
              if (!canOperateCaller(activeUser.role)) return;
              setPhase((p) => (p === 'RUNNING' ? 'PAUSED' : 'RUNNING'));
            }}
            onNextBall={() => {
              if (!canOperateCaller(activeUser.role)) return;
              drawNextBall();
            }}
            onManualCallNumber={handleRequestManualCallNumber}
            onOpenWinnerChecker={(cardId) => {
              setPhase('PAUSED');
              setWinnerPresetCardId(cardId ?? null);
              setWinnerOpen(true);
            }}
            onNewRound={handleNewRound}
            onToggleAutoPlay={() => {
              if (!canOperateCaller(activeUser.role)) return;
              setAutoPlayEnabled((v) => !v);
            }}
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
            onOpenTvDisplay={() => setTvDisplayOpen(true)}
            onPreviewShuffle={handlePreviewShuffle}
            onShuffleRemaining={handleShuffleRemaining}
            previewShuffling={previewShuffling}
            onCloseShufflePreview={handleCloseShufflePreview}
            lastThreeRoundBallSet={lastThreeRoundBallSet}
            onCopyPhone={handleCopyPhone}
            canOperate={canOperateCaller(activeUser.role)}
            canManualCall={canManualCallBall(activeUser.role, settings.manualCallingEnabled, phase)}
            canUndoLastBall={canUndoLastBall}
            shuffleCommitHash={shuffleCommitHash}
            onUndoLastBall={handleUndoLastBall}
            onOpenShuffleProof={() => setShuffleProofOpen(true)}
            onChangeColumnTheme={(id) => handleUpdateSettings({ bingoColumnTheme: id })}
            onChangePattern={(mode) => {
              if (!canEditDeckOrRules(activeUser.role, phase)) {
                notify('Winning pattern can only be changed between rounds.', 'warning');
                return;
              }
              setPatternMode(mode);
              handleUpdateSettings({ defaultPatternMode: mode });
            }}
            onOpenCardEditor={() => {
              if (!canEditDeckOrRules(activeUser.role, phase)) {
                notify('Deck editing is locked during active rounds (owner only).', 'warning');
                return;
              }
              setEditorOpen(true);
            }}
          />
        )}

        {view === 'reports' && (
          <ErrorBoundary onReset={() => setView('play')} resetLabel="Back to Play">
            <Suspense
              fallback={
                <div className="flex flex-1 items-center justify-center p-10 text-sm font-semibold text-[var(--fg-muted)]">
                  Loading reports...
                </div>
              }
            >
              <ReportsView
                rounds={rounds}
                canClearRounds={isOwnerRole(activeUser.role)}
                language={settings.language}
                hallName={settings.hallName || 'Kelal Bingo'}
                hallCity={settings.hallCity || ''}
                hallAddress={settings.hallAddress || ''}
                contactPhone={settings.contactPhone || ''}
                hallId={hallId}
                exportedBy={activeUser.displayName || activeUser.username}
                deductionPercent={settings.deductionPercent}
                remainingBalance={activeUser.balance}
                canEditSettings={isOwnerRole(activeUser.role)}
                isRoundActive={isRoundActivePhase(phase)}
                onUpdatePercent={(nextPercent) => handleUpdateSettings({ deductionPercent: nextPercent })}
                onNotify={notify}
                onClearRounds={() => {
                  if (!isOwnerRole(activeUser.role)) {
                    notify('Only the hall owner can clear report history.', 'error');
                    return;
                  }
                  setRounds([]);
                  saveRounds([]);
                  setRoundNumber(1);
                  notify('Report history cleared', 'info');
                }}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {view === 'settings' && (
          <ErrorBoundary onReset={() => setView('play')} resetLabel="Back to Play">
            <SettingsView
              user={activeUser}
              hallId={hallId}
              settings={settings}
              deck={deck}
              usingCustomDeck={customDeckActive}
              usedPackages={usedPackages}
              isRoundActive={isRoundActivePhase(phase)}
              onUpdateSettings={handleUpdateSettings}
              onLogout={handleLogout}
              onOpenRecharge={() => setRechargeOpen(true)}
              onUploadCartelaPackage={handleUploadCartelaPackage}
              onImportCustomDeck={(newDeck) => {
                if (!canEditDeckOrRules(activeUser.role, phase)) {
                  notify('Only the owner can change the deck outside active rounds.', 'error');
                  return;
                }
                setDeck(newDeck);
                saveCustomDeck(newDeck);
                setCustomDeckActive(true);
              }}
              onResetDeck={() => {
                if (!canEditDeckOrRules(activeUser.role, phase)) {
                  notify('Only the owner can reset the deck outside active rounds.', 'error');
                  return;
                }
                const def = getDefaultDeck(200);
                setDeck(def);
                saveCustomDeck(null);
                setCustomDeckActive(false);
                notify(`Restored official fixed ${def.length}-card PDF deck`, 'info');
              }}
              onOpenPrintableDeck={() => setPrintOpen(true)}
              onOpenCartelaEditor={() => {
                if (!canEditDeckOrRules(activeUser.role, phase)) {
                  notify('Deck editing is locked during active rounds (owner only).', 'warning');
                  return;
                }
                setEditorOpen(true);
              }}
              onOpenAudioSlicer={() => setSlicerOpen(true)}
              onOpenVoiceRecorder={() => setVoiceRecorderOpen(true)}
              onOpenAudioSettings={() => setAudioModalOpen(true)}
              onOpenAdminGenerator={openAdminPage}
              onCloudSyncNow={handleCloudSyncNow}
              lastCloudSyncSummary={lastCloudSyncSummary}
              audioClipsVersion={audioClipsVersion}
              roundsCount={rounds.length}
              usersCount={users.length}
              onBackupRestored={() => {
                void reloadStateFromStorage(false);
              }}
              ledgerIntegrity={ledgerIntegrity}
              ledgerAnchorMaxSeq={ledgerAnchor?.maxSeq ?? ledger.length}
              checkingLedger={checkingLedger}
              onVerifyLedger={() => {
                void runLedgerCheck();
              }}
              onNotify={notify}
            />
          </ErrorBoundary>
        )}
      </main>

      {/* Modals */}
      <CartelaPickerModal
        open={pickerOpen}
        unlockedIds={deck.map((c) => c.id)}
        initialSelected={selectedCartelaIds}
        totalDeckSize={deck.length}
        onClose={() => setPickerOpen(false)}
        onConfirm={(ids) => {
          const allowed = ids.filter((id) => !isCardBlocked(id));
          setSelectedCartelaIds(allowed);
          setPickerOpen(false);
          if (allowed.length < ids.length) {
            notify('Blocked misprinted cards (#4, #37, #60, #76) were excluded.', 'warning');
          } else if (allowed.length > 0) {
            notify(`${allowed.length} cartelas selected`, 'success');
          }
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
        derashRounding={settings.derashRounding ?? 'nearest_10'}
        defaultPatternMode={settings.defaultPatternMode}
        language={settings.language}
        ledgerErrorMessage={
          ledgerIntegrity && !ledgerIntegrity.ok
            ? `Balance ledger check failed: ${ledgerIntegrity.issues[0]?.message ?? 'device key mismatch detected.'}`
            : null
        }
        canRepairLedgerKey={hasOnlySignatureIssues(ledgerIntegrity)}
        repairingLedger={checkingLedger}
        onRepairLedgerKey={() => {
          void handleRepairLedgerKey();
        }}
        onOpenPicker={() => {
          setBetOpen(false);
          setPickerOpen(true);
        }}
        onClose={() => setBetOpen(false)}
        onConfirmStart={handleConfirmStartGame}
      />

      <WinnerCheckerModal
        open={winnerOpen}
        activeCards={activeCards}
        calledNumbers={calledNumbers}
        everCalledNumbers={everCalledNumbers}
        patternMode={patternMode}
        winnerPayout={
          calculateRoundEconomics(
            stakePerCard,
            selectedCartelaIds.length,
            roundDeductionPct,
            settings.derashRounding ?? 'nearest_10',
          ).winnerPayout
        }
        liveWinners={liveWinners}
        initialCardId={winnerPresetCardId}
        gameStatusLabel={phase === 'PAUSED' ? t.paused : phase === 'RUNNING' ? t.live : phase}
        language={settings.language}
        onClose={() => setWinnerOpen(false)}
        onCheckAnnounce={(res) => {
          if (!res.isWinner && res.invalidClaimReason !== 'missed_ball') {
            announceWinnerResult(false, res.cardId, extractAnnounceConfig(settings));
          }
        }}
        onAcceptedAnnounce={(primaryCardId) => {
          acceptedAnnouncedRef.current = true;
          announceWinnerResult(true, primaryCardId, extractAnnounceConfig(settings));
        }}
        onAcceptWinner={handleAcceptWinner}
      />

      <RechargeModal
        open={rechargeOpen}
        currentBalance={activeUser.balance}
        onClose={() => setRechargeOpen(false)}
        onRedeemCode={handleRedeemCode}
        onRedeemFile={handleRedeemCoinFile}
        onRedeemCartelaFile={handleUploadCartelaPackage}
      />

      <Suspense fallback={null}>
        {printOpen && (
          <PrintableCartelasModal
            open={printOpen}
            deck={deck}
            hallName={settings.hallName || 'Kelal Bingo'}
            logoDataUrl={settings.customLogoDataUrl}
            onClose={() => setPrintOpen(false)}
          />
        )}

        {editorOpen && (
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
        )}

        {slicerOpen && (
          <AudioSlicerModal
            open={slicerOpen}
            onClose={() => setSlicerOpen(false)}
            onClipSaved={() => {
              setAudioClipsVersion((v) => v + 1);
              handleUpdateSettings({ voicePack: 'custom_clips' });
            }}
            onNotify={notify}
          />
        )}
      </Suspense>

      <AudioSettingsModal
        open={audioModalOpen}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onOpenAudioSlicer={() => setSlicerOpen(true)}
        onOpenVoiceRecorder={() => setVoiceRecorderOpen(true)}
        onClose={() => setAudioModalOpen(false)}
      />

      <Suspense fallback={null}>
        {voiceRecorderOpen && (
          <VoiceRecorderModal
            open={voiceRecorderOpen}
            onClose={() => setVoiceRecorderOpen(false)}
            onPackUpdated={() => {
              setAudioClipsVersion((v) => v + 1);
              handleUpdateSettings({ voicePack: 'custom_clips' });
            }}
            onNotify={notify}
          />
        )}

        {spectatorQrOpen && (
          <SpectatorQRModal
            open={spectatorQrOpen}
            roomCode={liveRoom?.roomCode ?? null}
            roomBusy={liveRoomBusy}
            roomError={liveRoomError}
            hallName={settings.hallName || 'Kelal Bingo'}
            deck={deck}
            selectedCartelaIds={selectedCartelaIds}
            onClose={() => setSpectatorQrOpen(false)}
            onRegenerateRoom={createLiveRoom}
            onNotify={notify}
          />
        )}

        {sessionStatsOpen && (
          <SessionStatsModal
            open={sessionStatsOpen}
            stats={sessionStats}
            roundNumber={roundNumber}
            autoPlaySeconds={settings.autoPlaySeconds}
            onClose={() => setSessionStatsOpen(false)}
          />
        )}

        {tvDisplayOpen && (
          <TvHallDisplay
            open={tvDisplayOpen}
            hallName={settings.hallName || 'Kelal Bingo'}
            logoDataUrl={settings.customLogoDataUrl}
            phase={phase}
            theme={activeTheme}
            settings={settings}
            calledNumbers={calledNumbers}
            selectedCount={selectedCartelaIds.length}
            stakePerCard={stakePerCard}
            deductionPercent={roundDeductionPct}
            derashRounding={settings.derashRounding ?? 'nearest_10'}
            patternMode={patternMode}
            roundNumber={roundNumber}
            liveWinners={liveWinners}
            lastThreeRoundBallSet={lastThreeRoundBallSet}
            onCopyTvLink={handleCopyTvLink}
            onChangeColumnTheme={(id) => handleUpdateSettings({ bingoColumnTheme: id })}
            onExit={() => setTvDisplayOpen(false)}
          />
        )}
      </Suspense>

      <ManualCallConfirmModal
        ballNumber={pendingManualBall}
        onCancel={() => setPendingManualBall(null)}
        onConfirm={handleConfirmManualCall}
      />

      <ShuffleProofModal
        open={shuffleProofOpen}
        roundNumber={roundNumber}
        commitHash={shuffleCommitHash}
        nonce={shuffleNonce}
        revealedOrder={fullShuffledOrder}
        isRoundActive={isRoundActivePhase(phase)}
        onClose={() => setShuffleProofOpen(false)}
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
