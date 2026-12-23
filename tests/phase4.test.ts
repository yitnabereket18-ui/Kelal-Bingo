import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { getTranslations } from '../src/utils/i18n';
import { TRIAL_STARTING_BALANCE_ETB } from '../src/data/constants';

describe('Phase 4 — User-friendly UI, bilingual copy & daily close', () => {
  it('provides complete, non-empty English and Amharic translations for every key', () => {
    const en = getTranslations('en');
    const am = getTranslations('am');
    const enKeys = Object.keys(en).sort();
    const amKeys = Object.keys(am).sort();

    assert.deepEqual(amKeys, enKeys, 'EN and AM dictionaries must have identical keys');
    for (const key of enKeys) {
      const enVal = en[key as keyof typeof en];
      const amVal = am[key as keyof typeof am];
      assert.equal(typeof enVal, 'string', `EN.${key} must be a string`);
      assert.equal(typeof amVal, 'string', `AM.${key} must be a string`);
      assert.ok(enVal.trim().length > 0, `EN.${key} must be non-empty`);
      assert.ok(amVal.trim().length > 0, `AM.${key} must be non-empty`);
    }
    assert.notEqual(en.startGame, am.startGame);
    assert.notEqual(en.reportsTitle, am.reportsTitle);
  });

  it('includes a one-page Amharic operator guide covering blocked cards and core rules', () => {
    const guidePath = path.resolve(process.cwd(), 'docs/operator-guide-am.md');
    assert.ok(fs.existsSync(guidePath), 'docs/operator-guide-am.md must exist');
    const content = fs.readFileSync(guidePath, 'utf8');
    assert.ok(content.length > 500, 'Operator guide should be substantive');
    for (const token of ['#4', '#37', '#60', '#76', '5']) {
      assert.ok(content.includes(token), `Operator guide must mention ${token}`);
    }
    assert.ok(
      /[\u1200-\u137F]/.test(content),
      'Operator guide must be written in Amharic (Ethiopic script)',
    );
  });

  it('removes forced sideways scroll width from both CallerBoard and TvHallDisplay', () => {
    for (const rel of ['src/components/CallerBoard.tsx', 'src/components/TvHallDisplay.tsx']) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      assert.ok(!src.includes('min-w-[780px]'), `${rel} must not force min-w-[780px] horizontal scroll`);
    }
  });

  it('implements a 3-step start flow inside BetModal with pot, fee, and prize preview', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BetModal.tsx'), 'utf8');
    assert.ok(src.includes("'cards'"), 'BetModal must include cards step');
    assert.ok(src.includes("'bet'"), 'BetModal must include bet/stake step');
    assert.ok(src.includes("'confirm'"), 'BetModal must include confirm/start step');
    assert.ok(src.includes('onOpenPicker'), 'BetModal must allow opening the cartela picker in step 1');
    assert.ok(src.includes('totalPot'), 'BetModal must display total pot');
    assert.ok(src.includes('deductionCoins'), 'BetModal must display house fee');
    assert.ok(src.includes('winnerPayout'), 'BetModal must display winner prize');
  });

  it('provides Daily Close summary defaulting to Today with print and CSV totals export', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ReportsView.tsx'), 'utf8');
    assert.ok(src.includes("useState<'today' | 'all' | 'custom'>('today')"), 'ReportsView should default to today');
    assert.ok(src.includes('window.print()'), 'ReportsView must provide a print action');
    assert.ok(src.includes('TOTAL'), 'CSV export must append a TOTAL summary row');
    assert.ok(src.includes('ownerSignature'), 'ReportsView must include owner signature line for print close');
    assert.ok(src.includes('operatorSignature'), 'ReportsView must include operator signature line for print close');
  });

  it('supports a dedicated read-only #tv audience display synced offline via BroadcastChannel', () => {
    const tvSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/StandaloneTvAudienceView.tsx'),
      'utf8',
    );
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.ok(tvSrc.includes('BroadcastChannel'), 'StandaloneTvAudienceView must sync via BroadcastChannel');
    assert.ok(tvSrc.includes('TV_BROADCAST_CHANNEL'), 'TV_BROADCAST_CHANNEL must be exported');
    assert.ok(appSrc.includes('isTvAudienceRoute'), 'App.tsx must route #tv to StandaloneTvAudienceView');
    assert.ok(appSrc.includes('handleCopyTvLink'), 'App.tsx must provide a copyable #tv audience link');
    assert.ok(!appSrc.includes('window.open('), 'App.tsx must never call window.open');
  });

  it('grants 10,000 ETB starter trial credit once on first-run owner setup only', () => {
    assert.equal(TRIAL_STARTING_BALANCE_ETB, 10000);
    const loginSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LoginScreen.tsx'),
      'utf8',
    );
    const occurrences = loginSrc.match(/TRIAL_STARTING_BALANCE_ETB/g) ?? [];
    assert.ok(occurrences.length >= 3, 'LoginScreen should import, assign, and display the trial credit');
    const localPlayerBlock = loginSrc.slice(
      loginSrc.indexOf('handleLocalActivate'),
      loginSrc.indexOf('handleActivationFile'),
    );
    assert.ok(
      localPlayerBlock.includes('balance: 0') && !localPlayerBlock.includes('TRIAL_STARTING_BALANCE_ETB'),
      'Regular player signups must stay at 0 ETB to prevent farming free credits',
    );
  });
});
