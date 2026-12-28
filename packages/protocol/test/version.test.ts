import { describe, expect, it } from 'vitest';
import {
  APP_VERSION,
  GITHUB_REPO,
  PLUGIN_ID,
  compareSemver,
  type VersionInfoResponse,
} from '../src/index.js';

describe('Release constants & SemVer comparison', () => {
  it('exports canonical v0.3.0 plugin metadata constants', () => {
    expect(PLUGIN_ID).toBe('edge-sync');
    expect(APP_VERSION).toBe('0.3.0');
    expect(GITHUB_REPO).toBe('DanteZiiSpeed/obsidian-edge-sync');
  });

  it('compares core major.minor.patch versions accurately including v-prefixes and multi-digit numbers', () => {
    expect(compareSemver('0.3.0', '0.3.0')).toBe(0);
    expect(compareSemver('v0.3.0', '0.3.0')).toBe(0);
    expect(compareSemver('V1.2.3', '1.2.3')).toBe(0);
    expect(compareSemver('0.3.0', '0.3.1')).toBe(-1);
    expect(compareSemver('0.4.0', '0.3.9')).toBe(1);
    expect(compareSemver('0.10.0', '0.2.9')).toBe(1);
    expect(compareSemver('1.0.0', '0.99.99')).toBe(1);
    expect(compareSemver('1.2', '1.2.0')).toBe(0);
  });

  it('follows SemVer 2.0.0 precedence for prereleases and ignores build metadata', () => {
    expect(compareSemver('0.3.0-alpha.1', '0.3.0')).toBe(-1);
    expect(compareSemver('0.3.0', '0.3.0-rc.1')).toBe(1);
    expect(compareSemver('0.3.0-alpha.2', '0.3.0-alpha.10')).toBe(-1);
    expect(compareSemver('0.3.0-alpha', '0.3.0-beta')).toBe(-1);
    expect(compareSemver('0.3.0-1', '0.3.0-alpha')).toBe(-1);
    expect(compareSemver('0.3.0-alpha', '0.3.0-alpha.1')).toBe(-1);
    expect(compareSemver('0.3.0+build.1', '0.3.0+build.2')).toBe(0);
  });

  it('validates VersionInfoResponse contract shape', () => {
    const info: VersionInfoResponse = {
      currentVersion: APP_VERSION,
      latestVersion: '0.4.0',
      releaseUrl: `https://github.com/${GITHUB_REPO}/releases/latest`,
      checkedAt: Date.now(),
      updateAvailable: compareSemver('0.4.0', APP_VERSION) > 0,
    };
    expect(info.updateAvailable).toBe(true);
  });
});
