import { jsPDF } from 'jspdf';
import { RoundRecord } from '../types/bingo';
import { getOrCreateLedgerHmacKey, signLedgerHash } from './ledger';
import { sha256Hex } from './packageCrypto';

export interface SignedReceiptInput {
  rounds: RoundRecord[];
  hallName: string;
  hallCity?: string;
  hallAddress?: string;
  contactPhone?: string;
  hallId?: string;
  periodLabel: string;
  deductionPercent: number;
  remainingBalance?: number;
  exportedBy?: string;
}

export interface SignedReceiptResult {
  fileName: string;
  receiptHash: string;
  deviceSignature?: string;
}

/**
 * Strip/normalize non-ASCII characters so jsPDF built-in Helvetica stays crisp
 * without garbled glyphs when Ethiopic text or symbols appear in round data.
 */
function toPdfSafe(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/ብር/g, 'ETB')
    .replace(/ደራሽ/g, 'Derash')
    .replace(/ቢንጎ/g, 'BINGO')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMoney(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} ETB`;
}

function formatActionLabel(action: string): string {
  switch (action) {
    case 'round_started':
      return 'Round Started';
    case 'manual_call':
      return 'Manual Ball Call';
    case 'undo_ball':
      return 'Undo Last Ball';
    case 'reshuffle':
      return 'Reshuffle Drum';
    case 'late_claim_override':
      return 'Late Claim Decision';
    case 'round_cancelled':
      return 'Round Cancelled';
    case 'round_completed':
      return 'Round Completed';
    default:
      return action.replace(/_/g, ' ');
  }
}

export async function exportSignedAuditReceiptPdf(
  input: SignedReceiptInput,
): Promise<SignedReceiptResult> {
  const generatedAt = new Date().toISOString();
  const safeHallName = toPdfSafe(input.hallName) || 'Kelal Bingo';
  const safeHallId = toPdfSafe(input.hallId) || 'OFFLINE-LOCAL';
  const safePeriod = toPdfSafe(input.periodLabel) || 'All Time';
  const safeExporter = toPdfSafe(input.exportedBy) || 'Owner / Operator';

  const totals = input.rounds.reduce(
    (acc, r) => {
      if (r.status === 'cancelled') {
        acc.cancelled += 1;
        acc.refunded += r.refundedFee ?? 0;
      } else {
        acc.completed += 1;
        acc.cards += r.playerCount;
        acc.pot += r.totalPot;
        acc.payout += r.winnerPayout;
        acc.income += r.houseIncome;
      }
      return acc;
    },
    { completed: 0, cancelled: 0, refunded: 0, cards: 0, pot: 0, payout: 0, income: 0 },
  );

  // Build deterministic canonical payload for cryptographic integrity hash
  const canonicalPayload = JSON.stringify({
    app: 'Kelal Bingo',
    schema: 'signed-audit-receipt-v1',
    hallId: safeHallId,
    hallName: safeHallName,
    period: safePeriod,
    generatedAt,
    totals,
    remainingBalance: typeof input.remainingBalance === 'number' ? input.remainingBalance : null,
    rounds: input.rounds.map((r) => ({
      roundNumber: r.roundNumber,
      dateKey: r.dateKey,
      timestamp: r.timestamp,
      status: r.status ?? 'completed',
      stakePerCard: r.stakePerCard,
      playerCount: r.playerCount,
      totalPot: r.totalPot,
      deductionPercent: r.deductionPercent,
      winnerPayout: r.status === 'cancelled' ? 0 : r.winnerPayout,
      houseIncome: r.status === 'cancelled' ? 0 : r.houseIncome,
      winningCardIds: r.winningCardIds ?? (r.winningCardId ? [r.winningCardId] : []),
      payoutMode: r.payoutMode ?? 'single',
      payoutPerWinner: r.payoutPerWinner ?? r.winnerPayout,
      roundingRemainder: r.roundingRemainder ?? 0,
      shuffleCommitHash: r.shuffleCommitHash ?? null,
      auditLog: (r.auditLog ?? []).map((ev) => ({
        timestamp: ev.timestamp,
        actor: ev.actor,
        action: ev.action,
        detail: ev.detail,
        ball: ev.ball ?? null,
      })),
    })),
  });

  const receiptHash = await sha256Hex(canonicalPayload);
  const hmacKey = await getOrCreateLedgerHmacKey();
  const deviceSignature = await signLedgerHash(receiptHash, hmacKey);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentW = pageW - margin * 2;
  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - 16) {
      doc.addPage();
      y = margin;
    }
  };

  // Top Header Banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentW, 24, 2.5, 2.5, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(margin, y + 22.5, contentW, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('KELAL BINGO', margin + 5, y + 9.5);

  doc.setFontSize(8.5);
  doc.setTextColor(253, 230, 138);
  doc.text('SIGNED ACCOUNTING & ROUND AUDIT RECEIPT', margin + 5, y + 15.5);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Period: ${safePeriod}`, pageW - margin - 5, y + 9.5, { align: 'right' });
  doc.text(`Hall ID: ${safeHallId}`, pageW - margin - 5, y + 14.5, { align: 'right' });
  doc.text(`Generated: ${new Date(generatedAt).toLocaleString()}`, pageW - margin - 5, y + 19.5, {
    align: 'right',
  });

  y += 29;

  // Hall & Operator Details Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentW, 16, 1.5, 1.5, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);

  const locParts = [toPdfSafe(input.hallCity), toPdfSafe(input.hallAddress)].filter(Boolean).join(', ');
  doc.setFont('helvetica', 'bold');
  doc.text('Hall:', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(`${safeHallName}${locParts ? `  (${locParts})` : ''}`, margin + 15, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.text('Phone:', margin + 4, y + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(toPdfSafe(input.contactPhone) || 'N/A', margin + 17, y + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Exported By:', margin + 102, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(safeExporter, margin + 123, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.text('Default Fee:', margin + 102, y + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${input.deductionPercent}% (${(input.deductionPercent / 100).toFixed(2)})`, margin + 123, y + 11.5);

  y += 20;

  // Summary KPI Boxes (2 rows x 4 cols)
  const kpis: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Completed Rounds', value: String(totals.completed) },
    { label: 'Cancelled Rounds', value: String(totals.cancelled) },
    { label: 'Total Cartelas Sold', value: totals.cards.toLocaleString('en-US') },
    { label: 'Total Pot Collected', value: formatMoney(totals.pot) },
    { label: 'Winner Payouts (Derash)', value: formatMoney(totals.payout) },
    { label: 'Refunded Fees', value: formatMoney(totals.refunded) },
    { label: 'Net Host Commission', value: formatMoney(totals.income), accent: true },
    {
      label: 'Current Wallet Balance',
      value: typeof input.remainingBalance === 'number' ? formatMoney(input.remainingBalance) : 'N/A',
    },
  ];
  const gap = 3;
  const boxW = (contentW - gap * 3) / 4;
  const boxH = 14;
  kpis.forEach((k, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const bx = margin + col * (boxW + gap);
    const by = y + row * (boxH + gap);
    doc.setFillColor(k.accent ? 236 : 255, k.accent ? 253 : 255, k.accent ? 245 : 255);
    doc.setDrawColor(k.accent ? 16 : 203, k.accent ? 185 : 213, k.accent ? 129 : 225);
    doc.roundedRect(bx, by, boxW, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(k.accent ? 4 : 100, k.accent ? 120 : 116, k.accent ? 87 : 139);
    doc.text(k.label.toUpperCase(), bx + 2.5, by + 4.8);

    doc.setFontSize(9.5);
    doc.setTextColor(k.accent ? 6 : 15, k.accent ? 95 : 23, k.accent ? 70 : 42);
    doc.text(k.value, bx + 2.5, by + 10.8);
  });

  y += boxH * 2 + gap + 6;

  // Section 1: Winner Payout Distributions & Rounds Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Round Summary & Winner Payout Distributions', margin, y);
  y += 4;

  const drawRoundHeader = () => {
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('Rnd', margin + 2, y + 4.8);
    doc.text('Date / Time', margin + 12, y + 4.8);
    doc.text('Cards', margin + 44, y + 4.8);
    doc.text('Stake', margin + 56, y + 4.8);
    doc.text('Winner(s) / Distribution', margin + 72, y + 4.8);
    doc.text('Derash', margin + 132, y + 4.8, { align: 'right' });
    doc.text('Host Fee', margin + 157, y + 4.8, { align: 'right' });
    doc.text('Commit', pageW - margin - 2, y + 4.8, { align: 'right' });
    y += 7;
  };

  drawRoundHeader();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);

  if (input.rounds.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('No rounds recorded for the selected period.', margin + 3, y + 6);
    y += 10;
  } else {
    input.rounds.forEach((r, idx) => {
      const isCancelled = r.status === 'cancelled';
      const winners = r.winningCardIds && r.winningCardIds.length > 0
        ? r.winningCardIds
        : r.winningCardId
          ? [r.winningCardId]
          : [];
      const splitNote =
        !isCancelled && r.payoutMode === 'split' && winners.length > 1
          ? `Split ${formatMoney(r.payoutPerWinner ?? 0)} ea${r.roundingRemainder ? ` (+${r.roundingRemainder} house)` : ''}`
          : '';
      const winnerLabel = isCancelled
        ? `CANCELLED: ${toPdfSafe(r.cancelReason) || 'No reason'}`
        : `${winners.map((id) => `#${id}`).join(', ')} (${toPdfSafe(r.winningPattern)})${splitNote ? ` - ${splitNote}` : ''}`;

      const wrappedWinner = doc.splitTextToSize(winnerLabel, 50);
      const rowH = Math.max(6.5, wrappedWinner.length * 3.2 + 2.6);

      if (y + rowH > pageH - 16) {
        doc.addPage();
        y = margin;
        drawRoundHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, pageW - margin, y + rowH);

      doc.setTextColor(15, 23, 42);
      const timeStr = new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      doc.text(`#${r.roundNumber}`, margin + 2, y + 4.3);
      doc.text(`${r.dateKey} ${timeStr}`, margin + 12, y + 4.3);
      doc.text(String(r.playerCount), margin + 44, y + 4.3);
      doc.text(String(r.stakePerCard), margin + 56, y + 4.3);
      if (isCancelled) doc.setTextColor(185, 28, 28);
      doc.text(wrappedWinner, margin + 72, y + 4.2);
      doc.setTextColor(15, 23, 42);
      doc.text(isCancelled ? '0' : Math.round(r.winnerPayout).toLocaleString('en-US'), margin + 132, y + 4.3, {
        align: 'right',
      });
      doc.setTextColor(5, 120, 87);
      doc.text(isCancelled ? '0' : Math.round(r.houseIncome).toLocaleString('en-US'), margin + 157, y + 4.3, {
        align: 'right',
      });
      doc.setTextColor(71, 85, 105);
      doc.text(r.shuffleCommitHash ? r.shuffleCommitHash.slice(0, 8) : '-', pageW - margin - 2, y + 4.3, {
        align: 'right',
      });
      y += rowH;
    });
  }

  y += 7;

  // Section 2: Complete Round Audit Log
  const allAuditRows: Array<{
    roundNumber: number;
    timestamp: string;
    actor: string;
    action: string;
    detail: string;
  }> = [];
  input.rounds.forEach((r) => {
    const events = r.auditLog ?? [];
    events.forEach((ev) => {
      allAuditRows.push({
        roundNumber: r.roundNumber,
        timestamp: ev.timestamp,
        actor: toPdfSafe(ev.actor) || '-',
        action: formatActionLabel(ev.action),
        detail: `${toPdfSafe(ev.detail)}${ev.ball ? ` [Ball ${ev.ball}]` : ''}`,
      });
    });
  });

  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`2. Round Audit Log (${allAuditRows.length} events)`, margin, y);
  y += 4;

  const drawAuditHeader = () => {
    doc.setFillColor(51, 65, 85);
    doc.rect(margin, y, contentW, 6.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text('Rnd', margin + 2, y + 4.5);
    doc.text('Timestamp', margin + 12, y + 4.5);
    doc.text('Actor', margin + 45, y + 4.5);
    doc.text('Event', margin + 67, y + 4.5);
    doc.text('Details', margin + 100, y + 4.5);
    y += 6.5;
  };

  if (allAuditRows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No detailed audit log entries recorded for these rounds.', margin + 2, y + 5);
    y += 10;
  } else {
    drawAuditHeader();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    allAuditRows.forEach((ev, idx) => {
      const wrappedDetail = doc.splitTextToSize(ev.detail || '-', contentW - 102);
      const rowH = Math.max(5.8, wrappedDetail.length * 3 + 2.2);
      if (y + rowH > pageH - 16) {
        doc.addPage();
        y = margin;
        drawAuditHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, pageW - margin, y + rowH);
      doc.setTextColor(15, 23, 42);
      doc.text(`#${ev.roundNumber}`, margin + 2, y + 4);
      const ts = new Date(ev.timestamp);
      const tsLabel = `${ts.toLocaleDateString()} ${ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
      doc.text(tsLabel, margin + 12, y + 4);
      doc.text(ev.actor.slice(0, 14), margin + 45, y + 4);
      doc.text(ev.action, margin + 67, y + 4);
      doc.text(wrappedDetail, margin + 100, y + 3.9);
      y += rowH;
    });
    y += 6;
  }

  // Section 3: Cryptographic Signature & Sign-Off Block
  ensureSpace(46);
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(margin, y, contentW, 25, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('3. Cryptographic Integrity Signature', margin + 4, y + 5.5);

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(30, 41, 59);
  doc.text(`SHA-256 Digest:   ${receiptHash}`, margin + 4, y + 11.5);
  doc.text(
    `Device HMAC-256:  ${deviceSignature ?? 'UNSIGNED (WebCrypto key unavailable in this browser)'}`,
    margin + 4,
    y + 16.5,
  );

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Any edit to round totals, payout splits, or audit events invalidates this SHA-256 digest and device HMAC signature.',
    margin + 4,
    y + 21.8,
  );

  y += 34;
  doc.setDrawColor(100, 116, 139);
  doc.line(margin, y, margin + 78, y);
  doc.line(pageW - margin - 78, y, pageW - margin, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Operator Signature & Date', margin, y + 4.5);
  doc.text('Hall Owner / Accountant Signature & Date', pageW - margin - 78, y + 4.5);

  // Page numbering footer across every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${safeHallName}  |  Kelal Bingo Signed Audit Receipt  |  Hash: ${receiptHash.slice(0, 12)}...`,
      margin,
      pageH - 7,
    );
    doc.text(`Page ${p} of ${pageCount}`, pageW - margin, pageH - 7, { align: 'right' });
  }

  const stamp = toPdfSafe(input.periodLabel).replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'report';
  const fileName = `kelal-bingo-signed-receipt-${stamp}.pdf`;
  doc.save(fileName);

  return { fileName, receiptHash, deviceSignature };
}
