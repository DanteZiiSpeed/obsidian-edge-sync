# Edge Sync

Zero-knowledge, end-to-end encrypted cross-device vault sync for Obsidian (Desktop, iOS, and Android) powered by self-hosted Cloudflare Workers + SQLite Durable Objects.

## Key Properties

- **Zero Credit Card / Zero Storage Fees**: Runs strictly on Cloudflare Workers Free Plan + SQLite Durable Objects (`AuthDO` + per-user `VaultDO`). No R2, no paid KV.
- **Bitwarden-Style Single Master Password E2EE**:
  - `username` + `masterPassword` + per-user 16-byte random salt -> PBKDF2-SHA256 (200,000 iterations) -> `masterKey`.
  - HKDF-SHA256 splits `masterKey` into `authSecret` (authentication only; server stores salted SHA-256 hash) and `vaultKey` (never leaves the device; AES-256-GCM 256-bit).
  - Full-vault encryption: both 512KB file chunks and file paths/metadata are encrypted. The server tracks files only by `HMAC-SHA256(path)` (`pathId`) and content-addressed encrypted chunk hashes (`chunkHash`).
  - Recovery Key (32-byte grouped Base32) wraps `vaultKey` so you can recover access if you forget your master password.
  - `keyCheck` ciphertext rejects wrong master passwords immediately on new devices before decrypting any vault data.
- **Zero-Knowledge QR Pairing Landing Page (`/p/<code>#k=<vaultKey>`)**:
  - 5-minute one-time pairing codes work across QR scan, HTTPS landing links, `obsidian://edge-sync-pair` deep links, and compact `edgesync1:` codes.
  - The vault key is placed strictly inside the URL hash fragment (`#k=...`), which browsers never transmit to the server, while the landing page guides first-time devices to install the plugin and launch Obsidian.
- **Captcha-Free Brute-Force & Enumeration Protection**:
  - Dual-dimension (IP + username) exponential backoff on repeated failed logins (`429 RATE_LIMITED` with `Retry-After` and `retryAfterSeconds`), sliding-window rate limits on invite/pairing endpoints, and deterministic HMAC fake salts for non-existent usernames to prevent account enumeration.
- **Multi-Language UI (`zh-CN` / `en` / `ja` / `ko`)**:
  - Both the Obsidian plugin (auto-following Obsidian locale with manual override) and the self-hosted Web SSR UI support Simplified Chinese, English, Japanese, and Korean.
- **Obsidian Community Plugin Compliance (v0.3.0)**:
  - Canonical plugin ID `edge-sync`, zero Node.js runtime dependencies (`platform: "browser"` for full Desktop/iOS/Android support), strict native DOM construction (zero `innerHTML` / `outerHTML` / `insertAdjacentHTML`), read-only version notifications with no self-updating code, and clean resource teardown on unload.
- **Mobile & `.obsidian` Safeguards**:
  - Mobile large-attachment skip protection (default 5MB on mobile, 20MB on desktop) never triggers remote deletion of skipped files.
  - `.obsidian` config sync is off by default; when enabled, volatile/lock files (`workspace.json`, `workspace-mobile.json`, `cache`, `edge-sync/data.json`, `*.lock`, `.DS_Store`, `Thumbs.db`) are always hard-excluded.
- **Conflict Safety & History**:
  - Optimistic locking (`baseRev`) + 3-way text merge silently merges non-overlapping edits and writes `<name>.conflict-<device>.<ext>` on same-line or binary conflicts without dropping content.
  - Keeps up to 10 historical versions per file and automatically garbage-collects old history, 14-day tombstones, and unreferenced chunks via Durable Object Alarms.

## Monorepo Layout

- `packages/protocol` (`@edge-sync/protocol`): Zero-dependency shared E2EE crypto, 512KB chunking, path normalization & hard exclusions, 3-way merge engine, locale resolution, semver comparison, pairing payload/landing URL codec, and REST/WebSocket protocol types.
- `server` (`@edge-sync/server`): Cloudflare Worker (`AuthDO`, `VaultDO`) with embedded minimal 4-language SSR web UI, zero-knowledge `/p/:code` QR landing page, desktop install scripts, `/api/version` release check, PWA support, and brute-force protection.
- `plugin` (`@edge-sync/plugin`): Obsidian plugin built to root `main.js` and `styles.css` (compatible with Obsidian Community Plugins and BRAT).

## Quick Start

### 1. Deploy Your Self-Hosted Server (Cloudflare Workers Free Plan)

```bash
npm install
npm run build:protocol
cd server
npx wrangler deploy
```

Open your deployed Worker URL in a browser to complete one-time Admin Bootstrap, create invite links if sharing with friends/family, or generate a 5-minute QR pairing link.

### 2. Install & Connect the Obsidian Plugin

- **Community Plugins / BRAT**: Install `Edge Sync` (`edge-sync`) or add `DanteZiiSpeed/obsidian-edge-sync` in BRAT.
- **Manual / Local Build**: Run `npm run build:plugin`, then copy root `manifest.json`, `main.js`, and `styles.css` into `<vault>/.obsidian/plugins/edge-sync/`.
- Enable **Edge Sync** in Obsidian Settings, then scan the QR code, paste a pairing link/code, or sign in with your server URL, username, and master password.

### 3. Development Checks

```bash
npm run build:protocol
npm run typecheck
npm test
```

## License

MIT — see [LICENSE](./LICENSE).
