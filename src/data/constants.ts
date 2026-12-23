import { AppSettings, BingoLetter, ThemePreset, WinPatternMode } from '../types/bingo';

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
    id: 'midnight_gold',
    name: 'Midnight Gold',
    subtitle: 'Deep navy architectural matte',
    image: appAssetUrl('src/assets/images/theme_midnight_gold_1797870964159.jpg'),
    defaultDark: true,
    scrim: 'linear-gradient(180deg, rgba(9,14,26,0.58) 0%, rgba(9,14,26,0.72) 100%)',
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
    solidColor: '#0b1120',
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

export const DEFAULT_SETTINGS: AppSettings = {
  colorMode: 'dark',
  themeId: 'midnight_gold',
  customBgDataUrl: null,
  customLogoDataUrl: null,
  soundEnabled: true,
  volume: 0.9,
  voiceVolume: 0.95,
  sfxVolume: 0.75,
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
  contactPhone: '0975 900 091',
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
    name: 'Female Host',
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
