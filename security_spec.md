# Security Specification — Happy Bingo Cloud Licensing & Reports

## 1. Data Invariants
1. **Immutable Anti-Replay Registry (`/redeemedPackages/{pkgId}`)**: Once a package or recharge code ID is recorded as redeemed, it cannot be updated or deleted by any user (not even the redeeming user). Only a verified signed-in user may record their own redemption (`ownerUid == request.auth.uid`), and the path ID must equal `pkgId`.
2. **Developer-Only Sales Ledger (`/issuedPackages/{pkgId}`)**: Only a verified developer admin (`email == 'yitnabereket18@gmail.com' && email_verified == true` or existing `/admins/{uid}` entry) can read, list, create, update, or delete issued package sales records.
3. **Scoped & Immutable Round Reports (`/roundReports/{roundId}`)**: Completed round reports belong to the authenticated hall owner (`ownerUid == request.auth.uid`), cannot be altered after creation, and can only be read/listed by their owner or a verified developer admin.
4. **Admin Isolation (`/admins/{userId}`)**: Non-admin users can never add themselves or others to `/admins`. Only an existing verified admin can write `/admins/{userId}`.
5. **Default Deny**: Every other path (including `/test/connection` and any unknown subcollection) denies all reads and writes.

## 2. Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Redemption**: Non-owner sets `ownerUid: "someone-else"` when creating `/redeemedPackages/CODE2-100`. Must return `PERMISSION_DENIED`.
2. **Double-Redemption Overwrite**: Attacker tries `update` on existing `/redeemedPackages/CODE2-100` to clear or change owner. Must return `PERMISSION_DENIED`.
3. **Delete Redeemed Proof**: Attacker tries `delete` on `/redeemedPackages/CODE2-100` to reuse a recharge code. Must return `PERMISSION_DENIED`.
4. **Ghost/Shadow Field Injection**: Attacker includes `isAdmin: true` or `extra: "hack"` in `/roundReports/R-1`. Must return `PERMISSION_DENIED`.
5. **Unverified Admin Email Spoof**: User with matching admin email string but `email_verified: false` reads `/issuedPackages`. Must return `PERMISSION_DENIED`.
6. **Non-Admin Reads Sales Ledger**: Normal hall operator queries `list /issuedPackages`. Must return `PERMISSION_DENIED`.
7. **Privilege Escalation**: Normal user writes `/admins/{theirUid}` to grant themselves admin access. Must return `PERMISSION_DENIED`.
8. **Cross-Hall Report Scraping**: User A lists `/roundReports` without filtering `ownerUid == userA.uid`. Must return `PERMISSION_DENIED`.
9. **Report Amount Tampering**: User tries to `update` `houseIncome` or `winnerPayout` on an existing `/roundReports/R-1`. Must return `PERMISSION_DENIED`.
10. **Path Variable Poisoning**: Attacker writes `/redeemedPackages/bad$id%with<junk>` or a 500-char ID. Must return `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Client submits `createdAt: "1999-01-01T00:00:00Z"` instead of `serverTimestamp()`. Must return `PERMISSION_DENIED`.
12. **Array / String Exhaustion**: Client submits `winningCardIds` with 500 items or `summary` with 10,000 characters. Must return `PERMISSION_DENIED`.
