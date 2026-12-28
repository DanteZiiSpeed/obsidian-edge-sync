import { describe, expect, it } from 'vitest';
import {
  buildConflictPath,
  isHardExcludedPath,
  isObsidianConfigPath,
  isSafeVaultPath,
  normalizeVaultPath,
  shouldSyncPath,
} from '../src/index.js';

describe('Path normalization, traversal protection & .obsidian hard exclusions', () => {
  it('normalizes POSIX separators and macOS/iOS Unicode NFD to NFC', () => {
    expect(normalizeVaultPath('notes\\2026\\plan.md')).toBe('notes/2026/plan.md');
    expect(normalizeVaultPath('/leading//slash/./file.md')).toBe('leading/slash/file.md');

    const nfd = 'notes/cafe\u0301.md';
    const nfc = 'notes/caf\u00e9.md';
    expect(normalizeVaultPath(nfd)).toBe(nfc);
  });

  it('rejects path traversal, null bytes, empty paths, and drive prefixes', () => {
    expect(() => normalizeVaultPath('../secret.md')).toThrow();
    expect(() => normalizeVaultPath('notes/../../etc/passwd')).toThrow();
    expect(() => normalizeVaultPath('C:\\Users\\alice\\note.md')).toThrow();
    expect(() => normalizeVaultPath('notes/bad\0name.md')).toThrow();
    expect(() => normalizeVaultPath('   ')).toThrow();
    expect(() => normalizeVaultPath('/')).toThrow();

    expect(isSafeVaultPath('../escape.md')).toBe(false);
    expect(isSafeVaultPath('notes/safe.md')).toBe(true);
  });

  it('enforces hard exclusions for volatile .obsidian files, lock files, and OS junk', () => {
    // Must always be excluded
    expect(isHardExcludedPath('.obsidian/workspace.json')).toBe(true);
    expect(isHardExcludedPath('.obsidian/workspace-mobile.json')).toBe(true);
    expect(isHardExcludedPath('.obsidian/cache')).toBe(true);
    expect(isHardExcludedPath('.obsidian/cache/plugins.json')).toBe(true);
    expect(isHardExcludedPath('.obsidian/plugins/edge-sync/data.json')).toBe(true);
    expect(isHardExcludedPath('.obsidian/plugins/obsidian-edge-sync/data.json')).toBe(true);
    expect(isHardExcludedPath('notes/file.lock')).toBe(true);
    expect(isHardExcludedPath('.obsidian/sync.lock')).toBe(true);
    expect(isHardExcludedPath('.DS_Store')).toBe(true);
    expect(isHardExcludedPath('attachments/.DS_Store')).toBe(true);
    expect(isHardExcludedPath('attachments/Thumbs.db')).toBe(true);
    expect(isHardExcludedPath('attachments/thumbs.db')).toBe(true);
    expect(isHardExcludedPath('.git/HEAD')).toBe(true);
    expect(isHardExcludedPath('notes/._hidden.md')).toBe(true);
    expect(isHardExcludedPath('notes/~$draft.docx')).toBe(true);
    expect(isHardExcludedPath('../traversal.md')).toBe(true);

    // Valid syncable files
    expect(isHardExcludedPath('notes/daily.md')).toBe(false);
    expect(isHardExcludedPath('.obsidian/app.json')).toBe(false);
    expect(isHardExcludedPath('.obsidian/appearance.json')).toBe(false);
    expect(isHardExcludedPath('.obsidian/snippets/custom.css')).toBe(false);
    expect(isHardExcludedPath('.obsidian/plugins/dataview/main.js')).toBe(false);
  });

  it('respects syncObsidianConfig toggle and custom ignore patterns', () => {
    expect(isObsidianConfigPath('.obsidian/app.json')).toBe(true);
    expect(isObsidianConfigPath('notes/app.json')).toBe(false);

    // Default: .obsidian sync OFF
    expect(shouldSyncPath('.obsidian/app.json', { syncObsidianConfig: false })).toBe(false);
    expect(shouldSyncPath('notes/daily.md', { syncObsidianConfig: false })).toBe(true);

    // .obsidian sync ON: allows config files, still blocks hard-excluded files
    expect(shouldSyncPath('.obsidian/app.json', { syncObsidianConfig: true })).toBe(true);
    expect(shouldSyncPath('.obsidian/workspace.json', { syncObsidianConfig: true })).toBe(false);
    expect(shouldSyncPath('.obsidian/workspace-mobile.json', { syncObsidianConfig: true })).toBe(
      false,
    );

    // Custom ignore patterns
    const opts = {
      syncObsidianConfig: true,
      customIgnorePatterns: ['Archive/', '*.pdf', 'private/**'],
    };
    expect(shouldSyncPath('Archive/2020/old.md', opts)).toBe(false);
    expect(shouldSyncPath('docs/manual.pdf', opts)).toBe(false);
    expect(shouldSyncPath('private/secret/key.md', opts)).toBe(false);
    expect(shouldSyncPath('docs/manual.md', opts)).toBe(true);
  });

  it('builds readable, safe conflict filenames preserving directory and extension', () => {
    expect(buildConflictPath('notes/daily.md', 'iPhone 15')).toBe(
      'notes/daily.conflict-iPhone-15.md',
    );
    expect(buildConflictPath('README', 'MacBook')).toBe('README.conflict-MacBook');
    expect(buildConflictPath('日记/今天.md', '手机')).toBe('日记/今天.conflict-手机.md');
  });
});
