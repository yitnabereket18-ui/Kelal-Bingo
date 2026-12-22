import React, { useEffect, useMemo, useState } from 'react';
import { THEME_PRESETS } from '../data/constants';
import {
  AppSettings,
  GamePhase,
  WinPatternMode,
  WinnerCheckResult,
} from '../types/bingo';
import {
  hydrateStorageFromIndexedDb,
  loadActiveGame,
  loadRounds,
  loadSettings,
} from '../utils/storage';
import { TvHallDisplay } from './TvHallDisplay';

export const TV_BROADCAST_CHANNEL = 'kelal-bingo-tv-channel';

export interface TvBroadcastPayload {
  type: 'STATE_SYNC';
  hallName: string;
  logoDataUrl?: string | null;
  phase: GamePhase;
  themeId: string;
  settings: AppSettings;
  calledNumbers: number[];
  selectedCount: number;
  stakePerCard: number;
  deductionPercent: number;
  patternMode: WinPatternMode;
  roundNumber: number;
  liveWinners: WinnerCheckResult[];
  lastThreeRoundBallNumbers: number[];
}

interface StandaloneTvAudienceViewProps {
  onExit: () => void;
}

/**
 * Dedicated read-only audience display mounted on the `#tv` hash route.
 * Syncs live across tabs/windows on the same machine via BroadcastChannel
 * with zero internet required and zero account/balance exposure.
 */
export const StandaloneTvAudienceView: React.FC<StandaloneTvAudienceViewProps> = ({ onExit }) => {
  const [payload, setPayload] = useState<TvBroadcastPayload | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;

    const loadInitialSnapshot = async () => {
      await hydrateStorageFromIndexedDb();
      if (!active) return;
      const settings = loadSettings();
      const snap = loadActiveGame();
      const savedRounds = loadRounds();
      const hotNums = new Set<number>();
      for (const r of savedRounds.slice(0, 3)) {
        for (const n of r.calledNumbers ?? []) hotNums.add(n);
      }

      setPayload((prev) => {
        if (prev) return prev;
        return {
          type: 'STATE_SYNC',
          hallName: settings.hallName || 'Happy Bingo',
          logoDataUrl: settings.customLogoDataUrl,
          phase: snap?.phase ?? 'PRE_GAME',
          themeId: settings.themeId,
          settings,
          calledNumbers: snap?.calledNumbers ?? [],
          selectedCount: snap?.selectedCartelaIds?.length ?? 0,
          stakePerCard: snap?.stakePerCard ?? 30,
          deductionPercent: snap?.deductionPercent ?? settings.deductionPercent,
          patternMode: snap?.patternMode ?? settings.defaultPatternMode,
          roundNumber: snap?.roundNumber ?? Math.max(0, ...savedRounds.map((r) => r.roundNumber)) + 1,
          liveWinners: [],
          lastThreeRoundBallNumbers: Array.from(hotNums),
        };
      });
      setLoaded(true);
    };

    void loadInitialSnapshot();

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(TV_BROADCAST_CHANNEL);
      channel.onmessage = (event: MessageEvent<TvBroadcastPayload | { type: 'REQUEST_SYNC' }>) => {
        if (event.data && event.data.type === 'STATE_SYNC') {
          setPayload(event.data);
          setLoaded(true);
        }
      };
      channel.postMessage({ type: 'REQUEST_SYNC' });
    }

    return () => {
      active = false;
      channel?.close();
    };
  }, []);

  const theme = useMemo(() => {
    if (!payload) return THEME_PRESETS[0];
    return THEME_PRESETS.find((t) => t.id === payload.themeId) ?? THEME_PRESETS[0];
  }, [payload]);

  const lastThreeSet = useMemo(
    () => new Set<number>(payload?.lastThreeRoundBallNumbers ?? []),
    [payload],
  );

  if (!loaded || !payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060913] text-base font-bold text-slate-300">
        Connecting audience display...
      </div>
    );
  }

  return (
    <TvHallDisplay
      open
      hallName={payload.hallName}
      logoDataUrl={payload.logoDataUrl}
      phase={payload.phase}
      theme={theme}
      settings={payload.settings}
      calledNumbers={payload.calledNumbers}
      selectedCount={payload.selectedCount}
      stakePerCard={payload.stakePerCard}
      deductionPercent={payload.deductionPercent}
      patternMode={payload.patternMode}
      roundNumber={payload.roundNumber}
      liveWinners={payload.liveWinners}
      lastThreeRoundBallSet={lastThreeSet}
      onExit={onExit}
    />
  );
};
