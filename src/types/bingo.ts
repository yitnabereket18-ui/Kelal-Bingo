export type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';

export type WinPatternMode = 'any_line' | 'line_or_corners' | 'full_house';

export type GamePhase = 'PRE_GAME' | 'SHUFFLING' | 'RUNNING' | 'PAUSED' | 'WINNER_SHOWN';

export type VoicePackId =
  | 'arada_male'
  | 'custom_clips'
  | 'english_studio'
  | 'african_male'
  | 'russian_male'
  | 'chinese_male';

export type AppView = 'play' | 'reports' | 'packages' | 'settings';

export type ThemeId =
  | 'lake_tana'
  | 'hawassa_dusk'
  | 'emerald_hall'
  | 'crimson_shadow'
  | 'coastal_horizon'
  | 'midnight_gold'
  | 'solid_slate'
  | 'solid_cream'
  | 'custom';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  subtitle: string;
  image?: string;
  solidColor?: string;
  defaultDark: boolean;
  scrim: string;
}

export interface Cartela {
  id: number;
  /** Row-major 5x5 matrix; center [2][2] is 0 representing FREE */
  grid: number[][];
}

export interface DeckValidationIssue {
  cardId: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface DeckValidationReport {
  totalCards: number;
  validCards: number;
  missingIds: number[];
  issues: DeckValidationIssue[];
}

export interface UserAccount {
  username: string;
  passwordHash: string;
  displayName: string;
  role: 'operator' | 'player';
  balance: number;
  unlockedCartelas: number[];
  createdAt: string;
  active: boolean;
}

export interface RoundRecord {
  id: string;
  roundNumber: number;
  timestamp: string; // ISO
  dateKey: string; // YYYY-MM-DD
  stakePerCard: number;
  playerCount: number;
  totalPot: number;
  deductionPercent: number;
  houseIncome: number;
  winnerPayout: number;
  winningCardId: number;
  winningPattern: string;
  patternMode: WinPatternMode;
  ballsCalled: number;
  calledNumbers?: number[];
  operatorUsername: string;
}

export interface SessionStats {
  roundsPlayed: number;
  totalBallsCalled: number;
  avgCallTimeSec: number | null;
  fastestCallSec: number | null;
  slowestCallSec: number | null;
  sessionPot: number;
  sessionHouseIncome: number;
  currentRoundDurationSec: number;
  lastThreeRoundBalls: number[];
  hotBallCounts: Array<{ num: number; count: number }>;
}

export interface LedgerEntry {
  id: string;
  timestamp: string;
  type: 'recharge_code' | 'recharge_file' | 'cartela_unlock' | 'round_deduction' | 'activation' | 'refund';
  amount: number; // positive credit, negative debit, 0 for unlock
  balanceAfter: number;
  reference: string;
  note: string;
}

export interface UsedPackageRecord {
  pkgId: string;
  kind: 'kmtf' | 'bmn' | 'code' | 'hba';
  redeemedAt: string;
  redeemedBy: string;
  summary: string;
}

export interface IssuedPackageRecord {
  pkgId: string;
  kind: 'kmtf' | 'bmn' | 'code' | 'hba';
  issuedAt: string;
  targetUsername: string;
  hallId?: string;
  commissionNote?: string;
  summary: string;
  codeOrFileName: string;
  rawPayload: string;
}

export interface CartelaUnlockPackage {
  format: 'HAPPY_BINGO_KMTF_V1';
  alg?: 'ECDSA-P256';
  pkgId: string;
  issuedAt: string;
  targetUsername: string; // '*' for any account
  hallId?: string; // '*' or specific HB-XXXX-XXXX device ID
  cartelaIds: number[];
  label: string;
  commissionNote?: string;
  expiresAt?: string;
  signature: string;
}

export interface CoinRechargePackage {
  format: 'HAPPY_BINGO_BMN_V1';
  alg?: 'ECDSA-P256';
  pkgId: string;
  issuedAt: string;
  targetUsername: string; // '*' for any account
  hallId?: string; // '*' or specific HB-XXXX-XXXX device ID
  coins: number;
  label: string;
  commissionNote?: string;
  expiresAt?: string;
  signature: string;
}

export interface ActivationPackage {
  format: 'HAPPY_BINGO_HBA_V1';
  alg?: 'ECDSA-P256';
  pkgId: string;
  issuedAt: string;
  username: string;
  displayName: string;
  hallId?: string;
  initialCoins: number;
  initialCartelas: number[];
  commissionNote?: string;
  signature: string;
}

export type AmbienceStyle = 'off' | 'hall_hum' | 'warm_crowd' | 'lounge_pulse';

export interface AppSettings {
  colorMode: 'dark' | 'light';
  themeId: ThemeId;
  customBgDataUrl: string | null;
  customLogoDataUrl: string | null;
  soundEnabled: boolean;
  volume: number; // legacy master volume (0 to 1)
  voiceVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  sfxEnabled: boolean;
  ambienceVolume: number; // 0 to 1
  ambienceEnabled: boolean;
  ambienceStyle: AmbienceStyle;
  voicePack: VoicePackId;
  aiVoiceEnabled: boolean;
  amharicVoiceGender: 'male' | 'female';
  preferredEnVoiceName: string;
  preferredAmVoiceName: string;
  showAmharicNicknames: boolean;
  autoPlaySeconds: number; // 1 to 10
  deductionPercent: number; // 10 to 50
  defaultPatternMode: WinPatternMode;
  contactPhone: string;
  hallName: string;
  autoAlertOnWin: boolean;
  autoPauseOnWin: boolean;
}

export interface WinnerCheckResult {
  cardId: number;
  isWinner: boolean;
  patternName: string | null;
  winningCells: Array<[number, number]>; // [row, col]
  matchedCount: number;
  missingForClosestLine: number;
}

export interface ActiveGameSnapshot {
  phase: GamePhase;
  selectedCartelaIds: number[];
  calledNumbers: number[];
  remainingNumbers: number[];
  stakePerCard: number;
  deductionPercent: number;
  patternMode: WinPatternMode;
  roundNumber: number;
  autoPlayEnabled: boolean;
  startedAt: string | null;
  lastCheck: WinnerCheckResult | null;
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  text: string;
}
