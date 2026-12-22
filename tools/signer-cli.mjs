#!/usr/bin/env node
/**
 * Private Developer Package Signer CLI (Kelal / Happy Bingo)
 * Run ONLY on the developer's private computer — never commit private keys or bundle this file in the browser app.
 *
 * Usage:
 *   node tools/signer-cli.mjs keygen --out ./private-keys/developer-private.pem
 *   node tools/signer-cli.mjs pubkey --key ./private-keys/developer-private.pem
 *   node tools/signer-cli.mjs sign-kmtf --key <pem> --user "*" --hall "HB-XXXX-XXXX" --cards "1-50" [--label "..."] [--days 365]
 *   node tools/signer-cli.mjs sign-bmn  --key <pem> --user "*" --hall "HB-XXXX-XXXX" --coins 5000 [--label "..."] [--days 365]
 *   node tools/signer-cli.mjs sign-hba  --key <pem> --user "hall1" --hall "HB-XXXX-XXXX" --coins 1000 --cards "1-100" [--name "..."]
 *   node tools/signer-cli.mjs sign-code --key <pem> --hall "HB-XXXX-XXXX" --coins 500
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const k = token.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[k] = v;
    } else {
      args._.push(token);
    }
  }
  return args;
}

function randomCode(prefix, len = 8) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return prefix ? `${prefix}-${out}` : out;
}

function parseCardRanges(spec) {
  const ids = new Set();
  for (const part of String(spec || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.includes('-')) {
      const [aStr, bStr] = trimmed.split('-');
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isInteger(a) && Number.isInteger(b)) {
        for (let n = Math.min(a, b); n <= Math.max(a, b); n++) {
          if (n >= 1 && n <= 200) ids.add(n);
        }
      }
    } else {
      const n = Number(trimmed);
      if (Number.isInteger(n) && n >= 1 && n <= 200) ids.add(n);
    }
  }
  return Array.from(ids).sort((a, b) => a - b);
}

function loadPrivateKey(keyPath) {
  if (!keyPath) throw new Error('Missing --key <path-to-private.pem>');
  const pem = fs.readFileSync(path.resolve(keyPath), 'utf8');
  const priv = crypto.createPrivateKey({ key: pem, format: 'pem' });
  if (priv.asymmetricKeyType !== 'ec') {
    throw new Error(`Expected EC prime256v1 private key, got ${priv.asymmetricKeyType}`);
  }
  return priv;
}

function signCanonical(privKey, canonical) {
  return crypto
    .sign('sha256', Buffer.from(canonical, 'utf8'), {
      key: privKey,
      dsaEncoding: 'ieee-p1363',
    })
    .toString('base64url');
}

function exportPublicMeta(privKey) {
  const pub = crypto.createPublicKey(privKey);
  const jwk = pub.export({ format: 'jwk' });
  const canonicalPub = `${jwk.kty}|${jwk.crv}|${jwk.x}|${jwk.y}`;
  const fingerprint = crypto.createHash('sha256').update(canonicalPub).digest('hex').slice(0, 16).toUpperCase();
  return { jwk, fingerprint };
}

function hallShortId(hallId) {
  const upper = (hallId || '*').trim().toUpperCase();
  if (upper === '*') return 'ALL';
  return upper.replace(/^HB-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ALL';
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];

  if (cmd === 'keygen') {
    const outPath = path.resolve(args.out || './developer-private.pem');
    if (fs.existsSync(outPath) && args.force !== 'true') {
      throw new Error(`Refusing to overwrite existing key at ${outPath}. Pass --force true to overwrite.`);
    }
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pem = privateKey.export({ format: 'pem', type: 'pkcs8' });
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, pem, { mode: 0o600 });
    const { jwk, fingerprint } = exportPublicMeta(privateKey);
    console.log(JSON.stringify({
      ok: true,
      privateKeyPath: outPath,
      fingerprint,
      VITE_DEVELOPER_PUBLIC_KEY_JWK: JSON.stringify(jwk),
      warning: 'Keep the private PEM strictly offline and never commit it to Git.',
    }, null, 2));
    return;
  }

  if (cmd === 'pubkey') {
    const priv = loadPrivateKey(args.key);
    const { jwk, fingerprint } = exportPublicMeta(priv);
    console.log(JSON.stringify({
      fingerprint,
      VITE_DEVELOPER_PUBLIC_KEY_JWK: JSON.stringify(jwk),
    }, null, 2));
    return;
  }

  if (cmd === 'sign-kmtf') {
    const priv = loadPrivateKey(args.key);
    const targetUsername = (args.user || '*').trim().toLowerCase() || '*';
    const hallId = (args.hall || '*').trim().toUpperCase() || '*';
    const cartelaIds = parseCardRanges(args.cards);
    if (cartelaIds.length === 0) throw new Error('Specify valid --cards ranges (1-200).');
    const pkgId = randomCode('KMTF');
    const issuedAt = new Date().toISOString();
    const days = Number(args.days);
    const expiresAt = Number.isFinite(days) && days > 0 ? new Date(Date.now() + days * 86400_000).toISOString() : undefined;
    const canonical = `KMTF2|${pkgId}|${issuedAt}|${targetUsername}|${hallId}|${cartelaIds.join(',')}|${expiresAt ?? ''}`;
    const pkg = {
      format: 'HAPPY_BINGO_KMTF_V1',
      alg: 'ECDSA-P256',
      pkgId,
      issuedAt,
      targetUsername,
      hallId,
      cartelaIds,
      label: args.label || `${cartelaIds.length} Cartelas`,
      ...(expiresAt ? { expiresAt } : {}),
      signature: signCanonical(priv, canonical),
    };
    if (args.out) fs.writeFileSync(path.resolve(args.out), JSON.stringify(pkg, null, 2));
    else console.log(JSON.stringify(pkg, null, 2));
    return;
  }

  if (cmd === 'sign-bmn') {
    const priv = loadPrivateKey(args.key);
    const targetUsername = (args.user || '*').trim().toLowerCase() || '*';
    const hallId = (args.hall || '*').trim().toUpperCase() || '*';
    const coins = Math.round(Number(args.coins));
    if (!Number.isFinite(coins) || coins <= 0) throw new Error('Specify positive --coins amount.');
    const pkgId = randomCode('BMN');
    const issuedAt = new Date().toISOString();
    const days = Number(args.days);
    const expiresAt = Number.isFinite(days) && days > 0 ? new Date(Date.now() + days * 86400_000).toISOString() : undefined;
    const canonical = `BMN2|${pkgId}|${issuedAt}|${targetUsername}|${hallId}|${coins}|${expiresAt ?? ''}`;
    const pkg = {
      format: 'HAPPY_BINGO_BMN_V1',
      alg: 'ECDSA-P256',
      pkgId,
      issuedAt,
      targetUsername,
      hallId,
      coins,
      label: args.label || `${coins.toLocaleString()} ETB Recharge`,
      ...(expiresAt ? { expiresAt } : {}),
      signature: signCanonical(priv, canonical),
    };
    if (args.out) fs.writeFileSync(path.resolve(args.out), JSON.stringify(pkg, null, 2));
    else console.log(JSON.stringify(pkg, null, 2));
    return;
  }

  if (cmd === 'sign-hba') {
    const priv = loadPrivateKey(args.key);
    const username = (args.user || '').trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) throw new Error('Specify valid --user (3-32 chars).');
    const hallId = (args.hall || '*').trim().toUpperCase() || '*';
    const initialCoins = Math.max(0, Math.round(Number(args.coins || 0)));
    const initialCartelas = parseCardRanges(args.cards);
    const pkgId = randomCode('HBA');
    const issuedAt = new Date().toISOString();
    const canonical = `HBA2|${pkgId}|${issuedAt}|${username}|${hallId}|${initialCoins}|${initialCartelas.join(',')}`;
    const pkg = {
      format: 'HAPPY_BINGO_HBA_V1',
      alg: 'ECDSA-P256',
      pkgId,
      issuedAt,
      username,
      displayName: args.name || username,
      hallId,
      initialCoins,
      initialCartelas,
      signature: signCanonical(priv, canonical),
    };
    if (args.out) fs.writeFileSync(path.resolve(args.out), JSON.stringify(pkg, null, 2));
    else console.log(JSON.stringify(pkg, null, 2));
    return;
  }

  if (cmd === 'sign-code') {
    const priv = loadPrivateKey(args.key);
    const coins = Math.round(Number(args.coins));
    if (!Number.isFinite(coins) || coins < 10) throw new Error('Specify --coins >= 10.');
    const hallId = (args.hall || '*').trim().toUpperCase() || '*';
    const hallShort = hallShortId(hallId);
    const nonce = randomCode('', 6);
    const derPriv = priv.export({ format: 'der', type: 'pkcs8' });
    const codeSecret = crypto.createHmac('sha256', derPriv).update('HB_CODE_HMAC_V2').digest();
    const sig12 = crypto.createHmac('sha256', codeSecret).update(`HB2|${coins}|${hallShort}|${nonce}`).digest('hex').slice(0, 12).toUpperCase();
    console.log(JSON.stringify({
      code: `HB2-${coins}-${hallShort}-${nonce}-${sig12}`,
      pkgId: `CODE2-${coins}-${hallShort}-${nonce}`,
      coins,
      hallId,
      issuedAt: new Date().toISOString(),
    }, null, 2));
    return;
  }

  throw new Error('Unknown command. Use keygen, pubkey, sign-kmtf, sign-bmn, sign-hba, or sign-code.');
}

main();
