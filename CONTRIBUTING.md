# Contributing to Edge Sync

Thank you for your interest in contributing to **Edge Sync**!

## Architecture Rules

1. **Zero-Knowledge End-to-End Encryption**: Vault contents, file paths, and metadata must always be encrypted client-side before leaving the device.
2. **Zero Node.js Runtime Dependencies in the Plugin**: `plugin/` targets `"browser"` (`isDesktopOnly: false`) so it runs identically on Desktop, iOS, and Android.
3. **Obsidian Community Plugin Compliance**:
   - No `innerHTML`, `outerHTML`, or `insertAdjacentHTML` in plugin code.
   - Use `app.vault.configDir` instead of hardcoding config folder names.
   - Use `window.setTimeout` / `window.clearTimeout` / `window.setInterval` / `window.clearInterval` and Obsidian's `getLanguage()`.
   - Keep `styles.css` free of `!important`.
4. **Zero-Cost Self-Hosting**: The server runs on Cloudflare Workers + SQLite Durable Objects without requiring R2 or paid bindings.

## Local Development

```bash
npm install
npm run build
npm run typecheck
npm test
```

## Submitting Changes

1. Open an issue first for larger architectural changes.
2. Create a feature branch from `main` with clear, focused commits.
3. Ensure `npm run build`, `npm run typecheck`, and `npm test` all pass cleanly before opening a pull request.
