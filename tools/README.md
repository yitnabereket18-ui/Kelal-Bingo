# Private Package Signer (Offline Developer Tool)

Keep the ECDSA P-256 **private** signing key strictly on your own computer or hosted backend secret manager. Never copy it into `src/`, `public/`, or Git.

## 1. Generate a Permanent Keypair (Once)

```bash
node tools/signer-cli.mjs keygen --out ~/kelal-private/developer-private.pem
```

Copy the printed `VITE_DEVELOPER_PUBLIC_KEY_JWK` value into your build environment (only the **public** key goes into the app). The app verifies packages strictly against this built-in public key and never trusts keys from storage or the network.

Set the contents of `developer-private.pem` as `DEVELOPER_PRIVATE_KEY_PEM` only on your protected Node backend (`server.ts`) if you also use the hosted Developer Portal or `HB2-...` recharge codes.

## 2. Sign Offline Packages for a Hall

```bash
# Unlock cartelas 1-100 for a specific Hall Device ID
node tools/signer-cli.mjs sign-kmtf \
  --key ~/kelal-private/developer-private.pem \
  --user "*" \
  --hall "HB-XXXX-XXXX" \
  --cards "1-100" \
  --out hall1-cards.kmtf

# Offline coin recharge file (.bmn)
node tools/signer-cli.mjs sign-bmn \
  --key ~/kelal-private/developer-private.pem \
  --user "*" \
  --hall "HB-XXXX-XXXX" \
  --coins 5000 \
  --out hall1-5000.bmn

# Account activation file (.hba)
node tools/signer-cli.mjs sign-hba \
  --key ~/kelal-private/developer-private.pem \
  --user "addishall" \
  --hall "HB-XXXX-XXXX" \
  --coins 1000 \
  --cards "1-50" \
  --out addishall.hba
```

## 3. Recommended Production Setup

- **Static hosting (GitHub Pages)**: Use `signer-cli.mjs` offline and set `VITE_DEVELOPER_PUBLIC_KEY_JWK` during `npm run build`.
- **Hosted server (`server.ts`)**: Set `DEVELOPER_PRIVATE_KEY_PEM`, `DEVELOPER_ADMIN_PASSKEY`, `DEVELOPER_SETUP_TOKEN` (if bootstrapping), `SESSION_SECRET`, and `DATA_DIR` on a persistent volume.
