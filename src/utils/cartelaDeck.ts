import { BINGO_LETTERS, LETTER_RANGES } from '../data/constants';
import officialDeckData from '../data/officialDeck.json';
import { Cartela, DeckValidationIssue, DeckValidationReport, WinPatternMode, WinnerCheckResult } from '../types/bingo';

export const OFFICIAL_DECK_FORMAT = officialDeckData.format;
export const OFFICIAL_DECK_VERSION = officialDeckData.version;
export const OFFICIAL_DECK_SOURCE = officialDeckData.source;
export const OFFICIAL_DECK_MISSING_IDS: readonly number[] = officialDeckData.missingCardIds;

const FROZEN_OFFICIAL_DECK: readonly Cartela[] = (officialDeckData.cards as Cartela[]).map((card) => ({
  id: card.id,
  grid: card.grid.map((row) => [...row]),
}));

export const OFFICIAL_DECK_COUNT = FROZEN_OFFICIAL_DECK.length;

/**
 * No cards are currently blocked because physical cartelas have not been printed yet.
 * Keep the helper exports so components and deck audits remain intact if printing ever flags a card.
 */
export const BLOCKED_CARTELA_REASONS: Readonly<Record<number, string>> = {};

export const BLOCKED_CARTELA_IDS: readonly number[] = [];

export function isCardBlocked(cardId: number): boolean {
  return Object.prototype.hasOwnProperty.call(BLOCKED_CARTELA_REASONS, cardId);
}

export function getBlockedCardReason(cardId: number): string | null {
  return BLOCKED_CARTELA_REASONS[cardId] ?? null;
}

function cloneCard(card: Cartela): Cartela {
  return {
    id: card.id,
    grid: card.grid.map((row) => [...row]),
  };
}

/** Return cloned cards from the single fixed official Bingo deck extracted from the printed PDF (cards 1–149) */
export function getDefaultDeck(total = 200): Cartela[] {
  const safeTotal = Math.max(1, Math.min(FROZEN_OFFICIAL_DECK.length, total));
  return FROZEN_OFFICIAL_DECK.slice(0, safeTotal).map(cloneCard);
}

/** Validate any cartela deck against standard 75-ball Bingo rules */
export function validateDeck(deck: Cartela[], expectedCount = 200): DeckValidationReport {
  const issues: DeckValidationIssue[] = [];
  const presentIds = new Set<number>();
  const invalidCardIds = new Set<number>();
  const cardSignatures = new Map<string, number>();

  for (const card of deck) {
    if (presentIds.has(card.id)) {
      issues.push({
        cardId: card.id,
        severity: 'error',
        message: `Duplicate Card ID #${card.id}.`,
      });
      invalidCardIds.add(card.id);
    }
    presentIds.add(card.id);

    if (!Array.isArray(card.grid) || card.grid.length !== 5 || card.grid.some((r) => !Array.isArray(r) || r.length !== 5)) {
      issues.push({
        cardId: card.id,
        severity: 'error',
        message: `Card #${card.id} does not have a valid 5×5 grid.`,
      });
      invalidCardIds.add(card.id);
      continue;
    }

    const seenInCard = new Set<number>();
    for (let col = 0; col < 5; col++) {
      const letter = BINGO_LETTERS[col];
      const [min, max] = LETTER_RANGES[letter];
      for (let row = 0; row < 5; row++) {
        const val = card.grid[row][col];
        if (row === 2 && col === 2) {
          if (val !== 0) {
            issues.push({
              cardId: card.id,
              severity: 'warning',
              message: `Center cell on Card #${card.id} should be FREE (0), found ${val}.`,
            });
          }
          continue;
        }
        if (!Number.isInteger(val) || val < min || val > max) {
          issues.push({
            cardId: card.id,
            severity: 'error',
            message: `Column ${letter} row ${row + 1} has out-of-range value ${val} (expected ${min}–${max}).`,
          });
          invalidCardIds.add(card.id);
        }
        if (seenInCard.has(val)) {
          issues.push({
            cardId: card.id,
            severity: 'error',
            message: `Duplicate number ${val} inside column ${letter}.`,
          });
          invalidCardIds.add(card.id);
        }
        seenInCard.add(val);
      }
    }

    const sig = card.grid.flat().join(',');
    const dupOf = cardSignatures.get(sig);
    if (dupOf !== undefined) {
      issues.push({
        cardId: card.id,
        severity: 'warning',
        message: `Card #${card.id} has the exact same layout as Card #${dupOf}.`,
      });
    } else {
      cardSignatures.set(sig, card.id);
    }
  }

  const missingIds: number[] = [];
  for (let i = 1; i <= expectedCount; i++) {
    if (!presentIds.has(i)) missingIds.push(i);
  }

  return {
    totalCards: deck.length,
    validCards: deck.length - invalidCardIds.size,
    missingIds,
    issues,
  };
}

/** Check if a single cartela has won based on called numbers and pattern mode */
export function checkCartelaWinner(
  card: Cartela,
  calledSet: Set<number>,
  patternMode: WinPatternMode,
): WinnerCheckResult {
  const isMarked = (r: number, c: number) => (r === 2 && c === 2) || calledSet.has(card.grid[r][c]);

  let matchedCount = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (r === 2 && c === 2) continue;
      if (calledSet.has(card.grid[r][c])) matchedCount++;
    }
  }

  // Build candidate lines
  const lines: Array<{ name: string; cells: Array<[number, number]> }> = [];
  for (let r = 0; r < 5; r++) {
    lines.push({
      name: `Horizontal Line ${r + 1}`,
      cells: Array.from({ length: 5 }, (_, c) => [r, c] as [number, number]),
    });
  }
  for (let c = 0; c < 5; c++) {
    lines.push({
      name: `Vertical Column ${BINGO_LETTERS[c]}`,
      cells: Array.from({ length: 5 }, (_, r) => [r, c] as [number, number]),
    });
  }
  lines.push({
    name: 'Diagonal (Top-Left to Bottom-Right)',
    cells: [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ],
  });
  lines.push({
    name: 'Diagonal (Top-Right to Bottom-Left)',
    cells: [
      [0, 4],
      [1, 3],
      [2, 2],
      [3, 1],
      [4, 0],
    ],
  });

  const corners: Array<[number, number]> = [
    [0, 0],
    [0, 4],
    [4, 0],
    [4, 4],
  ];

  const checkFixedPattern = (name: string, cells: Array<[number, number]>): WinnerCheckResult => {
    const missing = cells.filter(([r, c]) => !isMarked(r, c)).length;
    return {
      cardId: card.id,
      isWinner: missing === 0,
      patternName: missing === 0 ? name : null,
      winningCells: missing === 0 ? cells : [],
      matchedCount,
      missingForClosestLine: missing,
    };
  };

  if (patternMode === 'full_house') {
    const allCells: Array<[number, number]> = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        allCells.push([r, c]);
      }
    }
    const missing = 24 - matchedCount;
    return {
      cardId: card.id,
      isWinner: missing === 0,
      patternName: missing === 0 ? 'Full House (Blackout)' : null,
      winningCells: missing === 0 ? allCells : [],
      matchedCount,
      missingForClosestLine: missing,
    };
  }

  if (patternMode === 'four_corners') {
    return checkFixedPattern('Four Corners', corners);
  }

  if (patternMode === 'x_pattern') {
    const xCells: Array<[number, number]> = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
      [0, 4],
      [1, 3],
      [3, 1],
      [4, 0],
    ];
    return checkFixedPattern('X Pattern', xCells);
  }

  if (patternMode === 't_pattern') {
    const tCells: Array<[number, number]> = [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
    ];
    return checkFixedPattern('T Pattern', tCells);
  }

  if (patternMode === 'plus_pattern') {
    const plusCells: Array<[number, number]> = [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
      [2, 4],
      [0, 2],
      [1, 2],
      [3, 2],
      [4, 2],
    ];
    return checkFixedPattern('Cross (+) Pattern', plusCells);
  }

  if (patternMode === 'two_lines') {
    const missingByLine = lines.map((line) => ({
      line,
      missing: line.cells.filter(([r, c]) => !isMarked(r, c)).length,
    }));
    const completed = missingByLine.filter((x) => x.missing === 0);
    if (completed.length >= 2) {
      const uniqueCells = new Map<string, [number, number]>();
      for (const cell of completed[0].line.cells) uniqueCells.set(`${cell[0]}-${cell[1]}`, cell);
      for (const cell of completed[1].line.cells) uniqueCells.set(`${cell[0]}-${cell[1]}`, cell);
      return {
        cardId: card.id,
        isWinner: true,
        patternName: `Two Lines (${completed[0].line.name} + ${completed[1].line.name})`,
        winningCells: Array.from(uniqueCells.values()),
        matchedCount,
        missingForClosestLine: 0,
      };
    }
    const sortedMissing = [...missingByLine].sort((a, b) => a.missing - b.missing);
    const closestTwo = (sortedMissing[0]?.missing ?? 5) + (sortedMissing[1]?.missing ?? 5);
    return {
      cardId: card.id,
      isWinner: false,
      patternName: null,
      winningCells: [],
      matchedCount,
      missingForClosestLine: closestTwo,
    };
  }

  let closest = 5;
  for (const line of lines) {
    const missing = line.cells.filter(([r, c]) => !isMarked(r, c)).length;
    if (missing < closest) closest = missing;
    if (missing === 0) {
      return {
        cardId: card.id,
        isWinner: true,
        patternName: line.name,
        winningCells: line.cells,
        matchedCount,
        missingForClosestLine: 0,
      };
    }
  }

  if (patternMode === 'line_or_corners') {
    const missingCorners = corners.filter(([r, c]) => !isMarked(r, c)).length;
    if (missingCorners < closest) closest = missingCorners;
    if (missingCorners === 0) {
      return {
        cardId: card.id,
        isWinner: true,
        patternName: 'Four Corners',
        winningCells: corners,
        matchedCount,
        missingForClosestLine: 0,
      };
    }
  }

  return {
    cardId: card.id,
    isWinner: false,
    patternName: null,
    winningCells: [],
    matchedCount,
    missingForClosestLine: closest,
  };
}

/** Parse a custom JSON deck uploaded by the operator */
export function parseCustomDeckJson(rawText: string): { deck: Cartela[]; error?: string } {
  try {
    const parsed = JSON.parse(rawText);
    const list = Array.isArray(parsed) ? parsed : parsed?.cards ?? parsed?.cartelas;
    if (!Array.isArray(list) || list.length === 0) {
      return { deck: [], error: 'File must contain a JSON array of cartelas.' };
    }
    const deck: Cartela[] = list.map((item, idx) => ({
      id: Number(item.id ?? item.cardNo ?? idx + 1),
      grid: item.grid,
    }));
    return { deck };
  } catch {
    return { deck: [], error: 'Invalid JSON file format.' };
  }
}

/** Export a deck as JSON string */
export function serializeDeckJson(deck: Cartela[]): string {
  return JSON.stringify(
    {
      format: 'KELAL_BINGO_DECK_V1',
      exportedAt: new Date().toISOString(),
      totalCards: deck.length,
      cards: deck,
    },
    null,
    2,
  );
}
