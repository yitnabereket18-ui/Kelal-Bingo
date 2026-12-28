import {
  AppSettings,
  BingoColumnLetterStyle,
  BingoColumnThemeId,
  BingoColumnThemePreset,
  BingoLetter,
  ThemePreset,
  WinPatternMode,
} from '../types/bingo';

export const BINGO_LETTERS: BingoLetter[] = ['B', 'I', 'N', 'G', 'O'];

export const LETTER_RANGES: Record<BingoLetter, [number, number]> = {
  B: [1, 15],
  I: [16, 30],
  N: [31, 45],
  G: [46, 60],
  O: [61, 75],
};

export function getLetterForNumber(num: number): BingoLetter {
  if (num <= 15) return 'B';
  if (num <= 30) return 'I';
  if (num <= 45) return 'N';
  if (num <= 60) return 'G';
  return 'O';
}

export function formatBallLabel(num: number): string {
  return `${getLetterForNumber(num)}-${num}`;
}

export const QUICK_BET_AMOUNTS = [10, 20, 30, 50, 100, 200, 500, 1000];

/** Temporary starter trial credit for testing (lower to 200 or 0 before final launch). */
export const TRIAL_STARTING_BALANCE_ETB = 10000;

export const PATTERN_OPTIONS: Array<{
  id: WinPatternMode;
  label: string;
  amharic: string;
  description: string;
}> = [
  {
    id: 'any_line',
    label: 'Any Line',
    amharic: 'አንድ መስመር',
    description: 'Any horizontal, vertical, or diagonal line of 5',
  },
  {
    id: 'two_lines',
    label: 'Two Lines',
    amharic: 'ሁለት መስመር',
    description: 'Any two complete lines (row, column, or diagonal)',
  },
  {
    id: 'four_corners',
    label: '4 Corners Only',
    amharic: 'አራት ማዕዘን ብቻ',
    description: 'All four outer corner numbers only',
  },
  {
    id: 'x_pattern',
    label: 'X Pattern',
    amharic: 'ኤክስ (X)',
    description: 'Both diagonals forming an X through FREE',
  },
  {
    id: 't_pattern',
    label: 'T Pattern',
    amharic: 'ቲ (T)',
    description: 'Top row across plus middle column N',
  },
  {
    id: 'plus_pattern',
    label: 'Cross (+) Pattern',
    amharic: 'መስቀል (+)',
    description: 'Middle row across plus middle column N',
  },
  {
    id: 'line_or_corners',
    label: 'Line or 4 Corners',
    amharic: 'መስመር ወይም 4 ማዕዘን',
    description: 'Any line of 5 OR all four corners',
  },
  {
    id: 'full_house',
    label: 'Full House',
    amharic: 'ሙሉ ካርቴላ',
    description: 'All 24 numbers plus center FREE star',
  },
];

/** Linguistically accurate standard Amharic number orthography (1–75) for display & natural TTS */
export const AMHARIC_NUMBERS: Record<number, string> = {
  1: 'አንድ', 2: 'ሁለት', 3: 'ሦስት', 4: 'አራት', 5: 'አምስት',
  6: 'ስድስት', 7: 'ሰባት', 8: 'ስምንት', 9: 'ዘጠኝ', 10: 'አሥር',
  11: 'አሥራ አንድ', 12: 'አሥራ ሁለት', 13: 'አሥራ ሦስት', 14: 'አሥራ አራት', 15: 'አሥራ አምስት',
  16: 'አሥራ ስድስት', 17: 'አሥራ ሰባት', 18: 'አሥራ ስምንት', 19: 'አሥራ ዘጠኝ', 20: 'ሃያ',
  21: 'ሃያ አንድ', 22: 'ሃያ ሁለት', 23: 'ሃያ ሦስት', 24: 'ሃያ አራት', 25: 'ሃያ አምስት',
  26: 'ሃያ ስድስት', 27: 'ሃያ ሰባት', 28: 'ሃያ ስምንት', 29: 'ሃያ ዘጠኝ', 30: 'ሠላሳ',
  31: 'ሠላሳ አንድ', 32: 'ሠላሳ ሁለት', 33: 'ሠላሳ ሦስት', 34: 'ሠላሳ አራት', 35: 'ሠላሳ አምስት',
  36: 'ሠላሳ ስድስት', 37: 'ሠላሳ ሰባት', 38: 'ሠላሳ ስምንት', 39: 'ሠላሳ ዘጠኝ', 40: 'አርባ',
  41: 'አርባ አንድ', 42: 'አርባ ሁለት', 43: 'አርባ ሦስት', 44: 'አርባ አራት', 45: 'አርባ አምስት',
  46: 'አርባ ስድስት', 47: 'አርባ ሰባት', 48: 'አርባ ስምንት', 49: 'አርባ ዘጠኝ', 50: 'ኀምሳ',
  51: 'ኀምሳ አንድ', 52: 'ኀምሳ ሁለት', 53: 'ኀምሳ ሦስት', 54: 'ኀምሳ አራት', 55: 'ኀምሳ አምስት',
  56: 'ኀምሳ ስድስት', 57: 'ኀምሳ ሰባት', 58: 'ኀምሳ ስምንት', 59: 'ኀምሳ ዘጠኝ', 60: 'ስልሳ',
  61: 'ስልሳ አንድ', 62: 'ስልሳ ሁለት', 63: 'ስልሳ ሦስት', 64: 'ስልሳ አራት', 65: 'ስልሳ አምስት',
  66: 'ስልሳ ስድስት', 67: 'ስልሳ ሰባት', 68: 'ስልሳ ስምንት', 69: 'ስልሳ ዘጠኝ', 70: 'ሰባ',
  71: 'ሰባ አንድ', 72: 'ሰባ ሁለት', 73: 'ሰባ ሦስት', 74: 'ሰባ አራት', 75: 'ሰባ አምስት',
};

/** Spoken digit-pair Amharic phrasing matching traditional Addis Ababa bingo halls */
export const AMHARIC_DIGIT_PHRASING: Record<number, string> = {
  1: 'አንድ', 2: 'ሁለት', 3: 'ሦስት', 4: 'አራት', 5: 'አምስት',
  6: 'ስድስት', 7: 'ሰባት', 8: 'ስምንት', 9: 'ዘጠኝ', 10: 'አሥር',
  11: 'አንድ አንድ', 12: 'አንድ ሁለት', 13: 'አንድ ሦስት', 14: 'አንድ አራት', 15: 'አንድ አምስት',
  16: 'አንድ ስድስት', 17: 'አንድ ሰባት', 18: 'አንድ ስምንት', 19: 'አንድ ዘጠኝ', 20: 'ሁለት ዜሮ',
  21: 'ሁለት አንድ', 22: 'ሁለት ሁለት', 23: 'ሁለት ሦስት', 24: 'ሁለት አራት', 25: 'ሁለት አምስት',
  26: 'ሁለት ስድስት', 27: 'ሁለት ሰባት', 28: 'ሁለት ስምንት', 29: 'ሁለት ዘጠኝ', 30: 'ሦስት ዜሮ',
  31: 'ሦስት አንድ', 32: 'ሦስት ሁለት', 33: 'ሦስት ሦስት', 34: 'ሦስት አራት', 35: 'ሦስት አምስት',
  36: 'ሦስት ስድስት', 37: 'ሦስት ሰባት', 38: 'ሦስት ስምንት', 39: 'ሦስት ዘጠኝ', 40: 'አራት ዜሮ',
  41: 'አራት አንድ', 42: 'አራት ሁለት', 43: 'አራት ሦስት', 44: 'አራት አራት', 45: 'አራት አምስት',
  46: 'አራት ስድስት', 47: 'አራት ሰባት', 48: 'አራት ስምንት', 49: 'አራት ዘጠኝ', 50: 'አምስት ዜሮ',
  51: 'አምስት አንድ', 52: 'አምስት ሁለት', 53: 'አምስት ሦስት', 54: 'አምስት አራት', 55: 'አምስት አምስት',
  56: 'አምስት ስድስት', 57: 'አምስት ሰባት', 58: 'አምስት ስምንት', 59: 'አምስት ዘጠኝ', 60: 'ስድስት ዜሮ',
  61: 'ስድስት አንድ', 62: 'ስድስት ሁለት', 63: 'ስድስት ሦስት', 64: 'ስድስት አራት', 65: 'ስድስት አምስት',
  66: 'ስድስት ስድስት', 67: 'ስድስት ሰባት', 68: 'ስድስት ስምንት', 69: 'ስድስት ዘጠኝ', 70: 'ሰባት ዜሮ',
  71: 'ሰባት አንድ', 72: 'ሰባት ሁለት', 73: 'ሰባት ሦስት', 74: 'ሰባት አራት', 75: 'ሰባት አምስት',
};

/** Traditional Amharic "Arada Voice" nicknames captured from the uploaded reference track */
export const ARADA_NICKNAMES: Partial<Record<number, { am: string; translit: string }>> = {
  1: { am: 'ወንድላጤው', translit: 'Wondelatew' },
  2: { am: 'ዱለተጎዱ', translit: 'Duletegodu' },
  3: { am: 'ጥርሳሙ', translit: 'Tirsamu' },
  4: { am: 'ሀረሩ', translit: 'Hareru' },
  5: { am: 'አምስት ቁጥር', translit: 'Five Number' },
  6: { am: 'ዱርዬው', translit: 'Duriyew' },
  7: { am: 'ሳካ', translit: 'Saka' },
  8: { am: 'ስምንት ቁጥር', translit: 'Eight Number' },
  9: { am: 'ዘለዋጠኝ', translit: 'Zelewategn' },
  10: { am: 'ዝፍዝፉ', translit: 'Zifzifu' },
  11: { am: 'ዋን ዋን', translit: 'One One' },
  19: { am: 'አዳነ', translit: 'Adane' },
  22: { am: 'ቱቱ', translit: 'Two Two' },
  30: { am: 'የደሞዝ ቀን', translit: 'Payday' },
  33: { am: 'ሹኳ ሹኳ', translit: 'Shuka Shuka' },
  39: { am: 'ማክቶሚናይ', translit: 'McTominay' },
  44: { am: 'ኦባማ', translit: 'Obama' },
  60: { am: 'ቦርጫሙ', translit: 'Borchamu' },
  66: { am: 'ሰይጣኑ', translit: 'Seytanu' },
  69: { am: 'ባልና ሚስት', translit: 'Husband & Wife' },
  75: { am: 'ሽማግሌው', translit: 'Shimagilew' },
};

/** Natural English caller letter pronunciation for clearer speech synthesis */
export const ENGLISH_LETTER_PHONETIC: Record<BingoLetter, string> = {
  B: 'B',
  I: 'Eye',
  N: 'N',
  G: 'G',
  O: 'Oh',
};

/** Resolve a public/unbundled asset path relative to Vite's configured base (/Kelal-Bingo/) */
export function appAssetUrl(relPath: string): string {
  const envBase =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.BASE_URL
      : undefined;
  const base = envBase && envBase.trim() ? envBase : '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}${relPath.replace(/^\/+/, '')}`;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'sync_ball_theme',
    name: 'Sync with Balls',
    subtitle: 'Auto-matches your ball colors',
    syncsWithBalls: true,
    gradientBg: 'radial-gradient(circle at 18% 22%, rgba(245,158,11,0.28) 0%, rgba(15,23,42,0.92) 55%, #070b14 100%)',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'midnight_gold',
    name: 'Midnight Gold',
    subtitle: 'Deep navy architectural matte',
    image: appAssetUrl('src/assets/images/theme_midnight_gold_1797870964159.jpg'),
    defaultDark: true,
    scrim: 'linear-gradient(180deg, rgba(9,14,26,0.58) 0%, rgba(9,14,26,0.72) 100%)',
  },
  {
    id: 'teal_obsidian',
    name: 'Teal Obsidian',
    subtitle: 'Matches Crimson & Teal balls',
    gradientBg: 'radial-gradient(circle at 15% 18%, rgba(20,184,166,0.28) 0%, rgba(9,34,42,0.95) 52%, #051116 100%)',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'royal_emerald',
    name: 'Royal Emerald',
    subtitle: 'Matches Emerald & Gold balls',
    gradientBg: 'radial-gradient(circle at 20% 20%, rgba(16,185,129,0.26) 0%, rgba(6,40,30,0.95) 54%, #04130e 100%)',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'ruby_velvet',
    name: 'Ruby Velvet',
    subtitle: 'Matches Classic Gold & Red',
    gradientBg: 'radial-gradient(circle at 22% 18%, rgba(220,38,38,0.26) 0%, rgba(42,10,16,0.95) 52%, #130508 100%)',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'sunset_lounge',
    name: 'Sunset Lounge',
    subtitle: 'Matches Sunset Coral balls',
    gradientBg: 'radial-gradient(circle at 18% 18%, rgba(249,115,22,0.28) 0%, rgba(52,18,28,0.95) 52%, #16080d 100%)',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'ocean_abyss',
    name: 'Ocean Abyss',
    subtitle: 'Matches Ocean & Cyan balls',
    gradientBg: 'radial-gradient(circle at 20% 15%, rgba(14,165,233,0.28) 0%, rgba(10,28,58,0.96) 52%, #040c1a 100%)',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'electric_aurora',
    name: 'Electric Aurora',
    subtitle: 'Matches Electric TV & Rainbow',
    gradientBg: 'radial-gradient(circle at 14% 20%, rgba(168,85,247,0.28) 0%, transparent 45%), radial-gradient(circle at 86% 78%, rgba(6,182,212,0.26) 0%, transparent 45%), linear-gradient(145deg, #100926 0%, #090616 55%, #07131e 100%)',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'lake_tana',
    name: 'Lake Tana',
    subtitle: 'Golden hour highland horizon',
    image: appAssetUrl('src/assets/images/theme_lake_tana_1797870960747.jpg'),
    defaultDark: true,
    scrim: 'linear-gradient(180deg, rgba(8,20,30,0.52) 0%, rgba(8,18,28,0.72) 100%)',
  },
  {
    id: 'hawassa_dusk',
    name: 'Hawassa Dusk',
    subtitle: 'Twilight mirror reflection',
    image: appAssetUrl('src/assets/images/theme_hawassa_dusk_1797870963577.jpg'),
    defaultDark: true,
    scrim: 'linear-gradient(180deg, rgba(16,14,32,0.48) 0%, rgba(12,12,26,0.72) 100%)',
  },
  {
    id: 'emerald_hall',
    name: 'Emerald Hall',
    subtitle: 'Classic private-club felt',
    image: appAssetUrl('src/assets/images/theme_emerald_hall_1797870962183.jpg'),
    defaultDark: true,
    scrim: 'linear-gradient(180deg, rgba(5,22,16,0.40) 0%, rgba(4,16,12,0.60) 100%)',
  },
  {
    id: 'crimson_shadow',
    name: 'Crimson Shadow',
    subtitle: 'Deep slate & warm amber',
    image: appAssetUrl('src/assets/images/theme_crimson_shadow_1797870963140.jpg'),
    defaultDark: true,
    scrim: 'linear-gradient(180deg, rgba(18,8,10,0.50) 0%, rgba(12,6,8,0.72) 100%)',
  },
  {
    id: 'coastal_horizon',
    name: 'Coastal Horizon',
    subtitle: 'Bright sunlit daylight',
    image: appAssetUrl('src/assets/images/theme_coastal_horizon_1797870964920.jpg'),
    defaultDark: false,
    scrim: 'linear-gradient(180deg, rgba(248,250,252,0.56) 0%, rgba(241,245,249,0.76) 100%)',
  },
  {
    id: 'solid_slate',
    name: 'Obsidian Slate',
    subtitle: 'Minimal distraction-free dark',
    solidColor: '#0f1218',
    defaultDark: true,
    scrim: 'none',
  },
  {
    id: 'solid_cream',
    name: 'Daylight Paper',
    subtitle: 'Crisp high-contrast light',
    solidColor: '#f4f6f9',
    defaultDark: false,
    scrim: 'none',
  },
];

export const AMBIENCE_PRESETS = [
  { id: 'off' as const, label: 'Off', desc: 'Quiet room' },
  { id: 'hall_hum' as const, label: 'Hall Acoustics', desc: 'Warm ambient room bed' },
  { id: 'warm_crowd' as const, label: 'Gentle Crowd', desc: 'Soft bingo lounge murmur' },
  { id: 'lounge_pulse' as const, label: 'Lounge Pulse', desc: 'Subtle upbeat background groove' },
];

function makeUniformLetterStyle(
  headerBg: string,
  headerText: string,
  calledBg: string,
  calledText: string,
  calledShadow: string,
  accentHex: string,
  chipBg: string,
): Record<BingoLetter, BingoColumnLetterStyle> {
  const style: BingoColumnLetterStyle = {
    headerBg,
    headerText,
    calledBg,
    calledText,
    calledShadow,
    accentHex,
    chipBg,
  };
  return { B: style, I: style, N: style, G: style, O: style };
}

export const BINGO_COLUMN_THEMES: BingoColumnThemePreset[] = [
  {
    id: 'classic_gold',
    name: 'Classic Gold',
    subtitle: 'Amber letters · Crimson balls',
    swatches: ['#f59e0b', '#dc2626', '#78350f', '#fbbf24', '#b45309'],
    stageBg: 'radial-gradient(circle at 20% 18%, rgba(245,158,11,0.28) 0%, rgba(36,16,18,0.92) 48%, #10080a 100%)',
    panelBg: 'rgba(24, 12, 14, 0.78)',
    panelBorder: 'rgba(251, 191, 36, 0.22)',
    headerBg: 'rgba(18, 9, 11, 0.88)',
    haloGradient: 'conic-gradient(from 0deg, #f59e0b, #fef08a, #b45309, #fbbf24, #d97706, #f59e0b)',
    accentText: '#fde68a',
    accentGlow: 'rgba(245, 158, 11, 0.28)',
    idleDarkBg: 'radial-gradient(circle at 32% 28%, #473230 0%, #261818 58%, #140c0d 100%)',
    idleLightBg: 'radial-gradient(circle at 32% 28%, #fffdf5 0%, #f3ead3 62%, #d8c8a3 100%)',
    idleBorder: 'rgba(251, 191, 36, 0.22)',
    letters: makeUniformLetterStyle(
      'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)',
      '#0f172a',
      'radial-gradient(circle at 32% 28%, #fb7185 0%, #dc2626 48%, #7f1d1d 100%)',
      '#ffffff',
      'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(220,38,38,0.5)',
      '#f59e0b',
      'rgba(220,38,38,0.22)',
    ),
  },
  {
    id: 'crimson_teal',
    name: 'Crimson & Teal',
    subtitle: 'High-contrast red headers · Teal balls',
    swatches: ['#dc2626', '#0d9488', '#0f766e', '#fbbf24', '#115e59'],
    stageBg: 'radial-gradient(circle at 18% 20%, rgba(20,184,166,0.28) 0%, rgba(10,36,42,0.94) 50%, #051317 100%)',
    panelBg: 'rgba(8, 28, 34, 0.80)',
    panelBorder: 'rgba(45, 212, 191, 0.24)',
    headerBg: 'rgba(6, 22, 27, 0.88)',
    haloGradient: 'conic-gradient(from 0deg, #14b8a6, #99f6e4, #ef4444, #2dd4bf, #0f766e, #14b8a6)',
    accentText: '#5eead4',
    accentGlow: 'rgba(20, 184, 166, 0.30)',
    idleDarkBg: 'radial-gradient(circle at 32% 28%, #1d4d57 0%, #0f2c33 58%, #07181d 100%)',
    idleLightBg: 'radial-gradient(circle at 32% 28%, #f4fffe 0%, #d5ecea 62%, #a8cfcc 100%)',
    idleBorder: 'rgba(45, 212, 191, 0.26)',
    letters: makeUniformLetterStyle(
      'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
      '#ffffff',
      'radial-gradient(circle at 32% 28%, #2dd4bf 0%, #0d9488 48%, #115e59 100%)',
      '#ffffff',
      'inset 0 1px 2px rgba(255,255,255,0.4), 0 3px 12px rgba(13,148,136,0.5)',
      '#14b8a6',
      'rgba(13,148,136,0.22)',
    ),
  },
  {
    id: 'rainbow_hall',
    name: 'Rainbow B-I-N-G-O',
    subtitle: 'Unique color per letter column',
    swatches: ['#2563eb', '#dc2626', '#d97706', '#16a34a', '#7c3aed'],
    stageBg: 'radial-gradient(circle at 12% 16%, rgba(59,130,246,0.22) 0%, transparent 42%), radial-gradient(circle at 88% 18%, rgba(168,85,247,0.20) 0%, transparent 42%), radial-gradient(circle at 50% 92%, rgba(16,185,129,0.16) 0%, transparent 48%), linear-gradient(160deg, #161426 0%, #101018 55%, #16111c 100%)',
    panelBg: 'rgba(18, 17, 28, 0.80)',
    panelBorder: 'rgba(255, 255, 255, 0.16)',
    headerBg: 'rgba(14, 13, 22, 0.88)',
    haloGradient: 'conic-gradient(from 0deg, #3b82f6, #ef4444, #eab308, #10b981, #8b5cf6, #3b82f6)',
    accentText: '#fde047',
    accentGlow: 'rgba(139, 92, 246, 0.25)',
    idleDarkBg: 'radial-gradient(circle at 32% 28%, #34324a 0%, #1f1e2e 60%, #12111d 100%)',
    idleLightBg: 'radial-gradient(circle at 32% 28%, #ffffff 0%, #eef0f6 62%, #cfd4e2 100%)',
    idleBorder: 'rgba(255, 255, 255, 0.16)',
    letters: {
      B: {
        headerBg: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #60a5fa 0%, #2563eb 50%, #1e3a8a 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(37,99,235,0.52)',
        accentHex: '#3b82f6',
        chipBg: 'rgba(37,99,235,0.22)',
      },
      I: {
        headerBg: 'linear-gradient(135deg, #f87171 0%, #dc2626 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #fb7185 0%, #dc2626 50%, #7f1d1d 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(220,38,38,0.52)',
        accentHex: '#ef4444',
        chipBg: 'rgba(220,38,38,0.22)',
      },
      N: {
        headerBg: 'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)',
        headerText: '#0f172a',
        calledBg: 'radial-gradient(circle at 32% 28%, #fde047 0%, #eab308 50%, #a16207 100%)',
        calledText: '#0f172a',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.55), 0 3px 12px rgba(234,179,8,0.48)',
        accentHex: '#eab308',
        chipBg: 'rgba(234,179,8,0.24)',
      },
      G: {
        headerBg: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
        headerText: '#052e16',
        calledBg: 'radial-gradient(circle at 32% 28%, #4ade80 0%, #16a34a 50%, #14532d 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(22,163,74,0.52)',
        accentHex: '#10b981',
        chipBg: 'rgba(22,163,74,0.22)',
      },
      O: {
        headerBg: 'linear-gradient(135deg, #a78bfa 0%, #6d28d9 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #c084fc 0%, #7c3aed 50%, #4c1d95 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(124,58,237,0.52)',
        accentHex: '#8b5cf6',
        chipBg: 'rgba(124,58,237,0.22)',
      },
    },
  },
  {
    id: 'emerald_royal',
    name: 'Emerald & Gold',
    subtitle: 'Rich emerald green · Royal amber',
    swatches: ['#059669', '#10b981', '#d97706', '#047857', '#fbbf24'],
    stageBg: 'radial-gradient(circle at 20% 18%, rgba(16,185,129,0.28) 0%, rgba(6,44,32,0.95) 52%, #03140e 100%)',
    panelBg: 'rgba(6, 30, 22, 0.80)',
    panelBorder: 'rgba(52, 211, 153, 0.24)',
    headerBg: 'rgba(4, 24, 17, 0.88)',
    haloGradient: 'conic-gradient(from 0deg, #10b981, #fde047, #059669, #fbbf24, #047857, #10b981)',
    accentText: '#6ee7b7',
    accentGlow: 'rgba(16, 185, 129, 0.30)',
    idleDarkBg: 'radial-gradient(circle at 32% 28%, #1e4b3c 0%, #0f2a21 58%, #071611 100%)',
    idleLightBg: 'radial-gradient(circle at 32% 28%, #f3fff9 0%, #d2efe1 62%, #9fcbb5 100%)',
    idleBorder: 'rgba(52, 211, 153, 0.25)',
    letters: {
      B: {
        headerBg: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
        headerText: '#ecfdf5',
        calledBg: 'radial-gradient(circle at 32% 28%, #6ee7b7 0%, #059669 50%, #064e3b 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.4), 0 3px 12px rgba(5,150,105,0.5)',
        accentHex: '#10b981',
        chipBg: 'rgba(5,150,105,0.22)',
      },
      I: {
        headerBg: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
        headerText: '#052e16',
        calledBg: 'radial-gradient(circle at 32% 28%, #fde047 0%, #d97706 52%, #78350f 100%)',
        calledText: '#0f172a',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.5), 0 3px 12px rgba(217,119,6,0.48)',
        accentHex: '#f59e0b',
        chipBg: 'rgba(217,119,6,0.22)',
      },
      N: {
        headerBg: 'linear-gradient(135deg, #fbbf24 0%, #b45309 100%)',
        headerText: '#0f172a',
        calledBg: 'radial-gradient(circle at 32% 28%, #6ee7b7 0%, #059669 50%, #064e3b 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.4), 0 3px 12px rgba(5,150,105,0.5)',
        accentHex: '#fbbf24',
        chipBg: 'rgba(5,150,105,0.22)',
      },
      G: {
        headerBg: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
        headerText: '#052e16',
        calledBg: 'radial-gradient(circle at 32% 28%, #fde047 0%, #d97706 52%, #78350f 100%)',
        calledText: '#0f172a',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.5), 0 3px 12px rgba(217,119,6,0.48)',
        accentHex: '#f59e0b',
        chipBg: 'rgba(217,119,6,0.22)',
      },
      O: {
        headerBg: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
        headerText: '#ecfdf5',
        calledBg: 'radial-gradient(circle at 32% 28%, #6ee7b7 0%, #059669 50%, #064e3b 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.4), 0 3px 12px rgba(5,150,105,0.5)',
        accentHex: '#10b981',
        chipBg: 'rgba(5,150,105,0.22)',
      },
    },
  },
  {
    id: 'sunset_coral',
    name: 'Sunset Coral',
    subtitle: 'Warm orange, coral & rose spectrum',
    swatches: ['#f97316', '#fb7185', '#e11d48', '#f59e0b', '#c2410c'],
    stageBg: 'radial-gradient(circle at 16% 18%, rgba(249,115,22,0.28) 0%, rgba(56,18,30,0.95) 52%, #18080e 100%)',
    panelBg: 'rgba(36, 14, 22, 0.80)',
    panelBorder: 'rgba(251, 146, 60, 0.25)',
    headerBg: 'rgba(26, 10, 16, 0.88)',
    haloGradient: 'conic-gradient(from 0deg, #fbbf24, #f97316, #f43f5e, #ec4899, #fbbf24)',
    accentText: '#fdba74',
    accentGlow: 'rgba(249, 115, 22, 0.30)',
    idleDarkBg: 'radial-gradient(circle at 32% 28%, #542d37 0%, #30171f 58%, #1a0c11 100%)',
    idleLightBg: 'radial-gradient(circle at 32% 28%, #fff8f5 0%, #f6dfd9 62%, #dfb5ac 100%)',
    idleBorder: 'rgba(251, 146, 60, 0.24)',
    letters: {
      B: {
        headerBg: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)',
        headerText: '#0f172a',
        calledBg: 'radial-gradient(circle at 32% 28%, #fde047 0%, #f59e0b 50%, #92400e 100%)',
        calledText: '#0f172a',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.5), 0 3px 12px rgba(245,158,11,0.48)',
        accentHex: '#f59e0b',
        chipBg: 'rgba(245,158,11,0.22)',
      },
      I: {
        headerBg: 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #fdba74 0%, #ea580c 50%, #7c2d12 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(234,88,12,0.48)',
        accentHex: '#f97316',
        chipBg: 'rgba(234,88,12,0.22)',
      },
      N: {
        headerBg: 'linear-gradient(135deg, #f87171 0%, #e11d48 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #fda4af 0%, #e11d48 50%, #881337 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(225,29,72,0.48)',
        accentHex: '#f43f5e',
        chipBg: 'rgba(225,29,72,0.22)',
      },
      G: {
        headerBg: 'linear-gradient(135deg, #f472b6 0%, #db2777 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #f9a8d4 0%, #db2777 50%, #831843 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(219,39,119,0.48)',
        accentHex: '#ec4899',
        chipBg: 'rgba(219,39,119,0.22)',
      },
      O: {
        headerBg: 'linear-gradient(135deg, #fb7185 0%, #be123c 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #fca5a5 0%, #dc2626 50%, #7f1d1d 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(190,18,60,0.48)',
        accentHex: '#e11d48',
        chipBg: 'rgba(190,18,60,0.22)',
      },
    },
  },
  {
    id: 'ocean_ice',
    name: 'Ocean & Cyan',
    subtitle: 'Crisp blue, aqua & indigo gradient',
    swatches: ['#0ea5e9', '#06b6d4', '#2563eb', '#4f46e5', '#0284c7'],
    stageBg: 'radial-gradient(circle at 18% 16%, rgba(14,165,233,0.30) 0%, rgba(10,32,64,0.96) 52%, #040d1d 100%)',
    panelBg: 'rgba(7, 22, 46, 0.80)',
    panelBorder: 'rgba(56, 189, 248, 0.24)',
    headerBg: 'rgba(5, 16, 35, 0.88)',
    haloGradient: 'conic-gradient(from 0deg, #06b6d4, #7dd3fc, #3b82f6, #6366f1, #2dd4bf, #06b6d4)',
    accentText: '#7dd3fc',
    accentGlow: 'rgba(14, 165, 233, 0.30)',
    idleDarkBg: 'radial-gradient(circle at 32% 28%, #1e4268 0%, #0f2540 58%, #071426 100%)',
    idleLightBg: 'radial-gradient(circle at 32% 28%, #f4fbff 0%, #d4ebf8 62%, #a2cae6 100%)',
    idleBorder: 'rgba(56, 189, 248, 0.24)',
    letters: {
      B: {
        headerBg: 'linear-gradient(135deg, #22d3ee 0%, #0891b2 100%)',
        headerText: '#083344',
        calledBg: 'radial-gradient(circle at 32% 28%, #67e8f9 0%, #06b6d4 50%, #155e75 100%)',
        calledText: '#082f49',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.5), 0 3px 12px rgba(6,182,212,0.5)',
        accentHex: '#06b6d4',
        chipBg: 'rgba(6,182,212,0.22)',
      },
      I: {
        headerBg: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #7dd3fc 0%, #0284c7 50%, #0c4a6e 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(2,132,199,0.5)',
        accentHex: '#0ea5e9',
        chipBg: 'rgba(2,132,199,0.22)',
      },
      N: {
        headerBg: 'linear-gradient(135deg, #60a5fa 0%, #2563eb 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #93c5fd 0%, #2563eb 50%, #1e3a8a 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(37,99,235,0.5)',
        accentHex: '#3b82f6',
        chipBg: 'rgba(37,99,235,0.22)',
      },
      G: {
        headerBg: 'linear-gradient(135deg, #818cf8 0%, #4f46e5 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #a5b4fc 0%, #4f46e5 50%, #312e81 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(79,70,229,0.5)',
        accentHex: '#6366f1',
        chipBg: 'rgba(79,70,229,0.22)',
      },
      O: {
        headerBg: 'linear-gradient(135deg, #2dd4bf 0%, #0d9488 100%)',
        headerText: '#042f2e',
        calledBg: 'radial-gradient(circle at 32% 28%, #5eead4 0%, #0d9488 50%, #134e4a 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 3px 12px rgba(13,148,136,0.5)',
        accentHex: '#14b8a6',
        chipBg: 'rgba(13,148,136,0.22)',
      },
    },
  },
  {
    id: 'midnight_neon',
    name: 'Electric TV',
    subtitle: 'Vivid neon columns built for big TVs',
    swatches: ['#06b6d4', '#a855f7', '#ec4899', '#84cc16', '#f59e0b'],
    stageBg: 'radial-gradient(circle at 14% 20%, rgba(168,85,247,0.30) 0%, transparent 45%), radial-gradient(circle at 86% 78%, rgba(6,182,212,0.26) 0%, transparent 45%), linear-gradient(145deg, #140b2d 0%, #090616 55%, #071622 100%)',
    panelBg: 'rgba(14, 10, 28, 0.80)',
    panelBorder: 'rgba(192, 132, 252, 0.26)',
    headerBg: 'rgba(10, 7, 22, 0.90)',
    haloGradient: 'conic-gradient(from 0deg, #22d3ee, #c084fc, #f472b6, #a3e635, #fb923c, #22d3ee)',
    accentText: '#e879f9',
    accentGlow: 'rgba(168, 85, 247, 0.34)',
    idleDarkBg: 'radial-gradient(circle at 32% 28%, #312554 0%, #1a1333 58%, #0d091c 100%)',
    idleLightBg: 'radial-gradient(circle at 32% 28%, #faf5ff 0%, #e4d4f7 62%, #c2a7e6 100%)',
    idleBorder: 'rgba(192, 132, 252, 0.26)',
    latestBg: 'radial-gradient(circle at 32% 28%, #ffffff 0%, #fde047 38%, #f97316 100%)',
    latestText: '#090814',
    latestShadow: 'inset 0 2px 3px rgba(255,255,255,0.7), 0 0 0 3px rgba(253,224,71,0.7), 0 0 22px rgba(249,115,22,0.75)',
    letters: {
      B: {
        headerBg: 'linear-gradient(135deg, #22d3ee 0%, #0284c7 100%)',
        headerText: '#041c2c',
        calledBg: 'radial-gradient(circle at 32% 28%, #67e8f9 0%, #06b6d4 45%, #164e63 100%)',
        calledText: '#041c2c',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.55), 0 0 14px rgba(34,211,238,0.55)',
        accentHex: '#22d3ee',
        chipBg: 'rgba(6,182,212,0.24)',
      },
      I: {
        headerBg: 'linear-gradient(135deg, #e879f9 0%, #9333ea 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #f0abfc 0%, #a855f7 45%, #581c87 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 0 14px rgba(192,132,252,0.55)',
        accentHex: '#c084fc',
        chipBg: 'rgba(168,85,247,0.24)',
      },
      N: {
        headerBg: 'linear-gradient(135deg, #fb7185 0%, #db2777 100%)',
        headerText: '#ffffff',
        calledBg: 'radial-gradient(circle at 32% 28%, #f9a8d4 0%, #ec4899 45%, #831843 100%)',
        calledText: '#ffffff',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), 0 0 14px rgba(236,72,153,0.55)',
        accentHex: '#f472b6',
        chipBg: 'rgba(236,72,153,0.24)',
      },
      G: {
        headerBg: 'linear-gradient(135deg, #a3e635 0%, #4d7c0f 100%)',
        headerText: '#142603',
        calledBg: 'radial-gradient(circle at 32% 28%, #bef264 0%, #65a30d 48%, #365314 100%)',
        calledText: '#142603',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.5), 0 0 14px rgba(132,204,22,0.55)',
        accentHex: '#a3e635',
        chipBg: 'rgba(132,204,22,0.24)',
      },
      O: {
        headerBg: 'linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)',
        headerText: '#1c0e03',
        calledBg: 'radial-gradient(circle at 32% 28%, #fde047 0%, #f97316 48%, #7c2d12 100%)',
        calledText: '#1c0e03',
        calledShadow: 'inset 0 1px 2px rgba(255,255,255,0.5), 0 0 14px rgba(249,115,22,0.55)',
        accentHex: '#fb923c',
        chipBg: 'rgba(249,115,22,0.24)',
      },
    },
  },
];

export function getBingoColumnTheme(id?: BingoColumnThemeId): BingoColumnThemePreset {
  return BINGO_COLUMN_THEMES.find((t) => t.id === id) ?? BINGO_COLUMN_THEMES[0];
}

export const DEFAULT_SETTINGS: AppSettings = {
  colorMode: 'dark',
  themeId: 'midnight_gold',
  bingoColumnTheme: 'classic_gold',
  customBgDataUrl: null,
  customLogoDataUrl: null,
  soundEnabled: true,
  volume: 0.9,
  voiceVolume: 0.95,
  sfxVolume: 0.75,
  drumVolume: 0.75,
  ballPopVolume: 0.75,
  sfxEnabled: true,
  ambienceVolume: 0.25,
  ambienceEnabled: false,
  ambienceStyle: 'hall_hum',
  voicePack: 'nigus',
  aiVoiceEnabled: true,
  amharicVoiceGender: 'female',
  preferredEnVoiceName: '',
  preferredAmVoiceName: '',
  showAmharicNicknames: true,
  autoPlaySeconds: 4,
  deductionPercent: 20,
  derashRounding: 'nearest_10',
  defaultPatternMode: 'any_line',
  contactPhone: '0946558060',
  hallName: 'Kelal Bingo',
  hallCity: '',
  hallAddress: '',
  autoAlertOnWin: true,
  autoPauseOnWin: false,
  manualCallingEnabled: false,
  language: 'en',
};

export const RECORDED_VOICE_PACK_IDS = ['nigus', 'bereket', 'arada_formal', 'aradaa'] as const;
export type RecordedVoicePackId = (typeof RECORDED_VOICE_PACK_IDS)[number];

export function isRecordedVoicePack(id: string): id is RecordedVoicePackId {
  return (RECORDED_VOICE_PACK_IDS as readonly string[]).includes(id);
}

export function getVoiceClipUrl(packId: RecordedVoicePackId, key: string): string {
  return appAssetUrl(`assets/audio/${packId}/${key.toUpperCase()}.mp3`);
}

export function getVoiceManifestUrl(packId: RecordedVoicePackId): string {
  return appAssetUrl(`assets/audio/${packId}/manifest.json`);
}

export const DRUM_SHUFFLE_SFX_URL = appAssetUrl('assets/audio/sfx/drum-shuffle.mp3');

export const VOICE_PACKS = [
  {
    id: 'nigus' as const,
    name: 'Nigus',
    badge: 'Amharic',
    description: 'Clear formal Amharic male voice (75/75 offline).',
  },
  {
    id: 'bereket' as const,
    name: 'Bereket',
    badge: 'Amharic + Win',
    description: 'Amharic male caller with Win & Not-Winner cues.',
  },
  {
    id: 'arada_formal' as const,
    name: 'Arada Formal',
    badge: 'Nicknames',
    description: 'Classic Addis caller with Arada nicknames.',
  },
  {
    id: 'aradaa' as const,
    name: 'Aradaa',
    badge: 'Classic',
    description: 'Traditional digit-pair caller (2 clips use Arada Formal).',
  },
  {
    id: 'custom_clips' as const,
    name: 'Brukti ❤️',
    badge: 'Custom',
    description: 'Your uploaded or recorded MP3 clips.',
  },
  {
    id: 'english_studio' as const,
    name: 'English',
    badge: 'Studio',
    description: 'Clear English letter-number caller.',
  },
  {
    id: 'hindi_accent' as const,
    name: 'Hindi Accent',
    badge: 'Fun',
    description: 'Energetic Indian English bingo caller.',
  },
  {
    id: 'african_male' as const,
    name: 'African MC',
    badge: 'Fun',
    description: 'Warm, funny African hall MC.',
  },
  {
    id: 'russian_male' as const,
    name: 'Russian',
    badge: 'Fun',
    description: 'Dramatic Russian game-show host.',
  },
  {
    id: 'chinese_male' as const,
    name: 'Chinese',
    badge: 'Fun',
    description: 'Upbeat energetic lucky host.',
  },
];
