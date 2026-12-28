# Obsidian Edge Sync

Zero-knowledge, end-to-end encrypted cross-device vault sync for Obsidian (Desktop, iOS, and Android) powered by Cloudflare Workers + SQLite Durable Objects.

## Key Properties

- **Zero Credit Card / Zero Storage Fees**: Runs strictly on Cloudflare Workers Free Plan + SQLite Durable Objects (`AuthDO` + per-user `VaultDO`). No R2, no paid KV.
- **Bitwarden-Style Single Master Password E2EE**:
  - `username` + `masterPassword` + per-user 16-byte random salt -> PBKDF2-SHA256 (200,000 iterations) -> `masterKey`.
  - HKDF-SHA256 splits `masterKey` into `authSecret` (authentication only; server stores salted SHA-256 hash) and `vaultKey` (never leaves the device; AES-256-GCM 256-bit).
  - Full-vault encryption: both 512KB file chunks and file paths/metadata are encrypted. The server tracks files only by `HMAC-SHA256(path)` (`pathId`) and content-addressed encrypted chunk hashes (`chunkHash`).
  - Recovery Key (32-byte grouped Base32) wraps `vaultKey` so you can recover access if you forget your master password.
  - `keyCheck` ciphertext rejects wrong master passwords immediately on new devices before decrypting any vault data.
- **Cross-Platform Safe (Desktop + iOS + Android)**:
  - Zero Node.js runtime dependencies across `packages/protocol` and `plugin` (pure Web Standard APIs: `crypto.subtle`, `WebSocket`, Obsidian `app.vault.adapter`, `requestUrl`).
  - Mobile large-attachment skip protection (default 5MB on mobile, 20MB on desktop) never triggers remote deletion of skipped files.
  - `.obsidian` config sync is off by default; when enabled, volatile/lock files (`workspace.json`, `workspace-mobile.json`, `cache`, `*.lock`, `.DS_Store`, `Thumbs.db`) are always hard-excluded.
- **Conflict Safety & History**:
  - Optimistic locking (`baseRev`) + 3-way text merge silently merges non-overlapping edits and writes `<name>.conflict-<device>.<ext>` on same-line or binary conflicts without dropping content.
  - Keeps up to 10 historical versions per file and automatically garbage-collects old history, 14-day tombstones, and unreferenced chunks via Durable Object Alarms.

## Monorepo Layout

- `packages/protocol` (`@edge-sync/protocol`): Zero-dependency shared E2EE crypto, 512KB chunking, path normalization & hard exclusions, 3-way merge engine, pairing payload codec, and REST/WebSocket protocol types.
- `server` (`@edge-sync/server`): Cloudflare Worker (`AuthDO`, `VaultDO`) with embedded minimal SSR web UI for first-run bootstrap, invite registration, pairing, and admin quota/slot management.
- `plugin` (`@edge-sync/plugin`): Obsidian plugin built to root `main.js` and `styles.css` (compatible with BRAT and Obsidian Community Plugins).

## Quick Start

### 1. Install & Test

```bash
npm install
npm run build:protocol
npm run typecheck
npm test
```

### 2. Deploy Server (Cloudflare Workers Free Plan)

```bash
cd server
npx wrangler deploy
```

Open your deployed Worker URL in a browser to complete one-time Admin Bootstrap, generate an invite link or pair your Obsidian devices via `obsidian://edge-sync-pair` / 3-minute QR code.

### 3. Build & Install Obsidian Plugin

```bash
npm run build:plugin
```

Root `manifest.json`, `versions.json`, `main.js`, and `styles.css` can be installed directly via BRAT or copied into `<vault>/.obsidian/plugins/obsidian-edge-sync/`.
