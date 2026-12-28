export type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';

export type WinPatternMode =
  | 'any_line'
  | 'two_lines'
  | 'four_corners'
  | 'x_pattern'
  | 't_pattern'
  | 'plus_pattern'
  | 'line_or_corners'
  | 'full_house';

export type GamePhase = 'PRE_GAME' | 'SHUFFLING' | 'RUNNING' | 'PAUSED' | 'WINNER_SHOWN';

export type VoicePackId =
  | 'nigus'
  | 'bereket'
  | 'arada_formal'
  | 'aradaa'
  | 'custom_clips'
  | 'english_studio'
  | 'african_male'
  | 'russian_male'
  | 'chinese_male'
  | 'hindi_accent';

export type DerashRoundingMode = 'nearest_10' | 'exact';

export type AppView = 'play' | 'reports' | 'packages' | 'settings';

export type ThemeId =
  | 'sync_ball_theme'
  | 'lake_tana'
  | 'hawassa_dusk'
  | 'emerald_hall'
  | 'crimson_shadow'
  | 'coastal_horizon'
  | 'midnight_gold'
  | 'teal_obsidian'
  | 'royal_emerald'
  | 'ruby_velvet'
  | 'sunset_lounge'
  | 'ocean_abyss'
  | 'electric_aurora'
  | 'solid_slate'
  | 'solid_cream'
  | 'custom';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  subtitle: string;
  image?: string;
  solidColor?: string;
  gradientBg?: string;
  syncsWithBalls?: boolean;
  defaultDark: boolean;
  scrim: string;
}

export type BingoColumnThemeId =
  | 'classic_gold'
  | 'crimson_teal'
  | 'rainbow_hall'
  | 'emerald_royal'
  | 'sunset_coral'
  | 'ocean_ice'
  | 'midnight_neon';

export interface BingoColumnLetterStyle {
  headerBg: string;
  headerText: string;
  calledBg: string;
  calledText: string;
  calledShadow: string;
  accentHex: string;
  chipBg: string;
}

export interface BingoColumnThemePreset {
  id: BingoColumnThemeId;
  name: string;
  subtitle: string;
  swatches: string[];
  stageBg: string;
  panelBg: string;
  panelBorder: string;
  headerBg: string;
  haloGradient: string;
  accentText: string;
  accentGlow: string;
  idleDarkBg: string;
  idleLightBg: string;
  idleBorder: string;
  latestBg?: string;
  latestText?: string;
  latestShadow?: string;
  letters: Record<BingoLetter, BingoColumnLetterStyle>;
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

export type UserRole = 'owner' | 'operator' | 'player';

export interface UserAccount {
  username: string;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  balance: number;
  unlockedCartelas: number[];
  createdAt: string;
  active: boolean;
}

export interface BallCallEvent {
  num: number;
  seq: number;
  source: 'auto' | 'manual';
  calledAt: string;
  calledBy: string;
  undone?: boolean;
  undoneAt?: string;
  undoneBy?: string;
}

export interface RoundAuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  action:
    | 'round_started'
    | 'manual_call'
    | 'undo_ball'
    | 'reshuffle'
    | 'late_claim_override'
    | 'round_cancelled'
    | 'round_completed';
  detail: string;
  ball?: number;
}

export interface RoundRecord {
  id: string;
  roundNumber: number;
  status?: 'completed' | 'cancelled';
  timestamp: string; // ISO
  dateKey: string; // YYYY-MM-DD
  stakePerCard: number;
  playerCount: number;
  totalPot: number;
  deductionPercent: number;
  houseIncome: number;
  winnerPayout: number;
  winningCardId: number;
  winningCardIds?: number[];
  payoutMode?: 'single' | 'split';
  payoutPerWinner?: number;
  roundingRemainder?: number;
  roundingRule?: 'floor_remainder_to_house';
  lateClaimRule?: 'last_ball_only' | 'valid_any_called_ball';
  winningPattern: string;
  patternMode: WinPatternMode;
  ballsCalled: number;
  calledNumbers?: number[];
  operatorUsername: string;
  cancelReason?: string;
  refundedFee?: number;
  cancelledBy?: string;
  shuffleCommitHash?: string;
  shuffleNonce?: string;
  revealedOrder?: number[];
  callLog?: BallCallEvent[];
  auditLog?: RoundAuditEvent[];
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
  seq?: number;
  username?: string;
  prevHash?: string;
  hash?: string;
  deviceSig?: string;
}

export interface LedgerAnchor {
  maxSeq: number;
  headHash: string;
  balanceByUser: Record<string, number>;
  updatedAt: string;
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
  bingoColumnTheme?: BingoColumnThemeId;
  customBgDataUrl: string | null;
  customLogoDataUrl: string | null;
  soundEnabled: boolean;
  volume: number; // legacy master volume (0 to 1)
  voiceVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1 (master effects & win/coin jingles)
  drumVolume?: number; // 0 to 1 (independent drum roll SFX volume)
  ballPopVolume?: number; // 0 to 1 (independent ball pop draw SFX volume)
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
  deductionPercent: number; // 0 to 90 (displayed as % or decimal like 0.2)
  derashRounding?: DerashRoundingMode;
  defaultPatternMode: WinPatternMode;
  contactPhone: string;
  hallName: string;
  hallCity?: string;
  hallAddress?: string;
  autoAlertOnWin: boolean;
  autoPauseOnWin: boolean;
  manualCallingEnabled: boolean;
  language?: 'en' | 'am';
}

export interface WinnerCheckResult {
  cardId: number;
  isWinner: boolean;
  patternName: string | null;
  winningCells: Array<[number, number]>; // [row, col]
  matchedCount: number;
  missingForClosestLine: number;
  winningBallIndex?: number;
  winningBallNumber?: number;
  isLateClaim?: boolean;
  invalidClaimReason?: 'missed_ball' | null;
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
  deductedFee?: number;
  shuffleCommitHash?: string;
  shuffleNonce?: string;
  fullShuffledOrder?: number[];
  derashRounding?: DerashRoundingMode;
  callLog?: BallCallEvent[];
  auditLog?: RoundAuditEvent[];
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  text: string;
}
