export type AppLang = 'en' | 'am';

export interface Translations {
  // Nav
  navPlay: string;
  navReports: string;
  navSettings: string;
  recharge: string;
  langToggle: string;

  // Caller status & controls
  payoutLabel: string;
  round: string;
  cards: string;
  stake: string;
  called: string;
  readyToStart: string;
  shuffling: string;
  live: string;
  auto: string;
  manual: string;
  paused: string;
  winnerVerified: string;
  startGame: string;
  selectCartelas: string;
  changeCards: string;
  pickCards: string;
  viewCards: string;
  shuffle: string;
  autoSpeed: string;
  faster: string;
  slower: string;
  checkWinner: string;
  pause: string;
  resume: string;
  nextBall: string;
  undo: string;
  cancelRound: string;
  tvDisplay: string;
  openTvScreen: string;
  stats: string;
  qr: string;
  audio: string;
  soundOn: string;
  soundOff: string;
  last5: string;
  rollingNext: string;
  oneAway: string;
  bingoAlert: string;
  verifyCard: string;
  left: string;

  // 3-step start modal
  step1Title: string;
  step2Title: string;
  step3Title: string;
  step1Short: string;
  step2Short: string;
  step3Short: string;
  selectedCartelas: string;
  pickOrChangeCartelas: string;
  needAtLeastOneCard: string;
  betPerCartela: string;
  winPattern: string;
  totalPot: string;
  houseFee: string;
  totalBetDeducted: string;
  winnerPrize: string;
  currentBalance: string;
  balanceAfter: string;
  insufficientBalance: string;
  continueLabel: string;
  backLabel: string;
  confirmStart: string;

  // Winner checker
  winnerCheckerTitle: string;
  prizePool: string;
  activeCardsLabel: string;
  typeCardNumber: string;
  checkButton: string;
  winnerHeading: string;
  invalidLateHeading: string;
  notWinnerHeading: string;
  continueGame: string;
  acceptSingleWinner: string;
  acceptSplitWinners: string;
  approveLateClaim: string;
  rejectLateClaim: string;
  splitRuleNote: string;
  blockedCardPrefix: string;

  // TV audience display
  tvNowCalling: string;
  tvPaused: string;
  tvWaiting: string;
  tvPreviousBalls: string;
  tvFullscreen: string;
  tvExitWindow: string;
  tvExit: string;

  // Reports / Daily Close
  reportsTitle: string;
  reportsSubtitle: string;
  dailyCloseTitle: string;
  today: string;
  allTime: string;
  customDate: string;
  exportCsv: string;
  printDailyClose: string;
  totalRounds: string;
  cancelledRounds: string;
  refundedFees: string;
  totalPayouts: string;
  netHouseIncome: string;
  noRoundsYet: string;
  colRound: string;
  colDateTime: string;
  colPrice: string;
  colPlayers: string;
  colWinner: string;
  colPrize: string;
  colIncome: string;
  ownerSignature: string;
  operatorSignature: string;
}

/**
 * Bilingual English / Amharic copy.
 * Note: Please review the Amharic wording with a native Ethiopian bingo hall speaker before final launch.
 */
const EN: Translations = {
  navPlay: 'Play',
  navReports: 'Reports',
  navSettings: 'Settings',
  recharge: 'ETB',
  langToggle: 'አማ',

  payoutLabel: 'Prize (ደራሽ)',
  round: 'Round',
  cards: 'Cards',
  stake: 'Stake',
  called: 'Called',
  readyToStart: 'Ready to start',
  shuffling: 'Shuffling balls...',
  live: 'Live',
  auto: 'Auto',
  manual: 'Manual',
  paused: 'Paused',
  winnerVerified: 'Winner Verified',
  startGame: 'Start Game',
  selectCartelas: 'Pick Cards',
  changeCards: 'Change',
  pickCards: 'Pick',
  viewCards: 'View',
  shuffle: 'Shuffle',
  autoSpeed: 'Speed',
  faster: 'Faster',
  slower: 'Slower',
  checkWinner: 'Check Winner',
  pause: 'Pause',
  resume: 'Resume',
  nextBall: 'Next Ball',
  undo: 'Undo',
  cancelRound: 'Cancel',
  tvDisplay: 'TV Screen',
  openTvScreen: 'Copy TV Link',
  stats: 'Stats',
  qr: 'QR',
  audio: 'Audio',
  soundOn: 'Sound',
  soundOff: 'Muted',
  last5: 'Last 5',
  rollingNext: 'Rolling next ball...',
  oneAway: '1 away',
  bingoAlert: 'BINGO ALERT',
  verifyCard: 'Verify',
  left: 'left',

  step1Title: 'Step 1: Pick Cards',
  step2Title: 'Step 2: Set Stake & Pattern',
  step3Title: 'Step 3: Confirm & Start',
  step1Short: '1. Cards',
  step2Short: '2. Stake',
  step3Short: '3. Start',
  selectedCartelas: 'Selected cartelas',
  pickOrChangeCartelas: 'Pick / Change Cartelas',
  needAtLeastOneCard: 'Select at least 1 valid cartela to continue.',
  betPerCartela: 'Stake per cartela (ETB)',
  winPattern: 'Winning pattern',
  totalPot: 'Total pot',
  houseFee: 'Host profit',
  totalBetDeducted: 'Total bet deducted',
  winnerPrize: 'Winner prize (ደራሽ)',
  currentBalance: 'Current balance',
  balanceAfter: 'Balance after start',
  insufficientBalance: 'Insufficient package balance for this round total bet. Recharge in Settings first.',
  continueLabel: 'Continue',
  backLabel: 'Back',
  confirmStart: 'Confirm & Start Round',

  winnerCheckerTitle: 'Winner Checker',
  prizePool: 'Prize Pool',
  activeCardsLabel: 'Active',
  typeCardNumber: 'Enter cartela number (e.g. 12)',
  checkButton: 'Check',
  winnerHeading: 'WINNER',
  invalidLateHeading: 'Late Claim — Host Decision',
  notWinnerHeading: 'Not a Winner',
  continueGame: 'Continue Game',
  acceptSingleWinner: 'Confirm Winner & End Round',
  acceptSplitWinners: 'Split Pot & End Round',
  approveLateClaim: 'Approve Anyway (Pay Winner)',
  rejectLateClaim: 'Reject — Continue Game',
  splitRuleNote: 'Only cards completing on the exact same last ball called split the pot evenly. Remainder goes to house.',
  blockedCardPrefix: 'Card Unavailable',

  tvNowCalling: 'NOW CALLING',
  tvPaused: 'PAUSED',
  tvWaiting: 'Waiting for the next round',
  tvPreviousBalls: 'Last 5 Balls',
  tvFullscreen: 'Fullscreen',
  tvExitWindow: 'Window',
  tvExit: 'Exit TV',

  reportsTitle: 'Daily Close & Reports',
  reportsSubtitle: 'Daily round totals, payouts, cancellations, and net house income stored locally.',
  dailyCloseTitle: 'Daily Close Summary',
  today: 'Today',
  allTime: 'All Time',
  customDate: 'Date',
  exportCsv: 'Export CSV',
  printDailyClose: 'Print Daily Close',
  totalRounds: 'Completed Rounds',
  cancelledRounds: 'Cancelled',
  refundedFees: 'Refunded Fees',
  totalPayouts: 'Winner Payouts',
  netHouseIncome: 'Net House Income',
  noRoundsYet: 'No rounds recorded for this period yet.',
  colRound: 'Round',
  colDateTime: 'Date & Time',
  colPrice: 'Stake',
  colPlayers: 'Cards',
  colWinner: 'Winner / Status',
  colPrize: 'Prize',
  colIncome: 'Income',
  ownerSignature: 'Owner Signature',
  operatorSignature: 'Operator Signature',
};

const AM: Translations = {
  navPlay: 'ጨዋታ',
  navReports: 'ሪፖርት',
  navSettings: 'ቅንብሮች',
  recharge: 'ብር',
  langToggle: 'EN',

  payoutLabel: 'ደራሽ (ሽልማት)',
  round: 'ዙር',
  cards: 'ካርቴላ',
  stake: 'መደብ',
  called: 'የተጠሩ',
  readyToStart: 'ለመጀመር ዝግጁ',
  shuffling: 'ኳሶች እየተቀላቀሉ ነው...',
  live: 'በመጠራት ላይ',
  auto: 'ራስ-ሰር',
  manual: 'በእጅ',
  paused: 'ቆሟል',
  winnerVerified: 'አሸናፊ ተረጋግጧል',
  startGame: 'ጨዋታ ጀምር',
  selectCartelas: 'ካርቴላ ምረጥ',
  changeCards: 'ቀይር',
  pickCards: 'ምረጥ',
  viewCards: 'ተመልከት',
  shuffle: 'ቀላቅል',
  autoSpeed: 'ፍጥነት',
  faster: 'ፈጣን',
  slower: 'ዘገምተኛ',
  checkWinner: 'አሸናፊ አረጋግጥ',
  pause: 'አቁም',
  resume: 'ቀጥል',
  nextBall: 'ቀጣይ ኳስ',
  undo: 'መልስ',
  cancelRound: 'ሰርዝ',
  tvDisplay: 'ቲቪ ማሳያ',
  openTvScreen: 'ቲቪ ሊንክ ቅዳ',
  stats: 'ስታትስቲክስ',
  qr: 'QR',
  audio: 'ድምጽ',
  soundOn: 'ድምጽ ክፍት',
  soundOff: 'ድምጽ ዝግ',
  last5: 'ያለፉት 5',
  rollingNext: 'ቀጣዩ ኳስ እየወጣ ነው...',
  oneAway: '1 ቀርቶታል',
  bingoAlert: 'ቢንጎ ማስጠንቀቂያ',
  verifyCard: 'አረጋግጥ',
  left: 'የቀሩ',

  step1Title: 'ደረጃ 1፡ ካርቴላ ምረጥ',
  step2Title: 'ደረጃ 2፡ መደብና ህግ ምረጥ',
  step3Title: 'ደረጃ 3፡ አረጋግጥና ጀምር',
  step1Short: '1. ካርቴላ',
  step2Short: '2. መደብ',
  step3Short: '3. ጀምር',
  selectedCartelas: 'የተመረጡ ካርቴላዎች',
  pickOrChangeCartelas: 'ካርቴላ ምረጥ / ቀይር',
  needAtLeastOneCard: 'ለመቀጠል ቢያንስ 1 ትክክለኛ ካርቴላ ይምረጡ።',
  betPerCartela: 'የአንድ ካርቴላ መደብ (ብር)',
  winPattern: 'የማሸነፊያ መስመር',
  totalPot: 'ጠቅላላ መደብ',
  houseFee: 'የቤት ትርፍ',
  totalBetDeducted: 'የተቀነሰ ጠቅላላ መደብ',
  winnerPrize: 'የአሸናፊ ደራሽ',
  currentBalance: 'ያለው ቀሪ ሂሳብ',
  balanceAfter: 'ከጨዋታ በኋላ ቀሪ',
  insufficientBalance: 'ለዚህ ዙር ጠቅላላ መደብ በቂ ቀሪ ሂሳብ የለም። በቅንብሮች ይሙሉ።',
  continueLabel: 'ቀጥል',
  backLabel: 'ተመለስ',
  confirmStart: 'አረጋግጥና ጨዋታ ጀምር',

  winnerCheckerTitle: 'የአሸናፊ ማረጋገጫ',
  prizePool: 'ደራሽ',
  activeCardsLabel: 'በጨዋታ ላይ',
  typeCardNumber: 'የካርቴላ ቁጥር ያስገቡ (ምሳሌ 12)',
  checkButton: 'አረጋግጥ',
  winnerHeading: 'አሸናፊ',
  invalidLateHeading: 'የዘገየ ጥያቄ — እርስዎ ይወስኑ',
  notWinnerHeading: 'አላሸነፈም',
  continueGame: 'ጨዋታ ቀጥል',
  acceptSingleWinner: 'አሸናፊ አጽድቅና ዙር ጨርስ',
  acceptSplitWinners: 'ደራሽ አካፍልና ዙር ጨርስ',
  approveLateClaim: 'ተቀበልና አሸናፊ አድርግ',
  rejectLateClaim: 'አትቀበል — ጨዋታ ቀጥል',
  splitRuleNote: 'በተመሳሳይ የመጨረሻ ኳስ ላይ ያሸነፉ ካርቴላዎች ብቻ ደራሹን እኩል ይካፈላሉ።',
  blockedCardPrefix: 'ካርቴላው አይገኝም',

  tvNowCalling: 'አሁን እየተጠራ ያለው',
  tvPaused: 'ጨዋታው ቆሟል',
  tvWaiting: 'ቀጣዩ ዙር እስኪጀመር ይጠብቁ',
  tvPreviousBalls: 'ያለፉት 5 ኳሶች',
  tvFullscreen: 'ሙሉ ስክሪን',
  tvExitWindow: 'መስኮት',
  tvExit: 'ቲቪ ዝጋ',

  reportsTitle: 'የዕለት መዝጊያ እና ሪፖርት',
  reportsSubtitle: 'የዕለቱ ዙሮች፣ ክፍያዎች፣ ስረዛዎች እና የተጣራ የቤት ገቢ።',
  dailyCloseTitle: 'የዕለት መዝጊያ ማጠቃለያ',
  today: 'ዛሬ',
  allTime: 'ሁሉም',
  customDate: 'ቀን',
  exportCsv: 'CSV አውርድ',
  printDailyClose: 'ሪፖርት አትም',
  totalRounds: 'የተጠናቀቁ ዙሮች',
  cancelledRounds: 'የተሰረዙ',
  refundedFees: 'የተመለሰ ኮሚሽን',
  totalPayouts: 'የአሸናፊ ክፍያ',
  netHouseIncome: 'የተጣራ የቤት ገቢ',
  noRoundsYet: 'ለዚህ ቀን የተመዘገበ ዙር የለም።',
  colRound: 'ዙር',
  colDateTime: 'ቀንና ሰዓት',
  colPrice: 'መደብ',
  colPlayers: 'ካርቴላ',
  colWinner: 'አሸናፊ / ሁኔታ',
  colPrize: 'ደራሽ',
  colIncome: 'ገቢ',
  ownerSignature: 'የባለቤት ፊርማ',
  operatorSignature: 'የኦፕሬተር ፊርማ',
};

export function getTranslations(lang: AppLang | undefined): Translations {
  return lang === 'am' ? AM : EN;
}
