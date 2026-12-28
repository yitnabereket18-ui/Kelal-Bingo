import { AppSettings, GamePhase, WinPatternMode, WinnerCheckResult } from '../types/bingo';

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
