import { describe, expect, it } from 'vitest';
import {
  SUPPORTED_LOCALES,
  resolveLocale,
  type SupportedLocale,
} from '../src/index.js';

describe('Multi-language locale resolution (i18n)', () => {
  it('exposes the five supported locales', () => {
    expect(SUPPORTED_LOCALES).toEqual(['zh-CN', 'zh-TW', 'en', 'ja', 'ko']);
  });

  it('resolves Obsidian moment.locale() and single BCP-47 tags accurately', () => {
    const cases: Array<[string | null | undefined, SupportedLocale]> = [
      ['zh-CN', 'zh-CN'],
      ['zh-cn', 'zh-CN'],
      ['zh-Hans', 'zh-CN'],
      ['zh-tw', 'zh-TW'],
      ['zh-TW', 'zh-TW'],
      ['zh-HK', 'zh-TW'],
      ['zh-MO', 'zh-TW'],
      ['zh-Hant', 'zh-TW'],
      ['zh-Hant-TW', 'zh-TW'],
      ['zh_CN', 'zh-CN'],
      ['zh', 'zh-CN'],
      ['en', 'en'],
      ['en-US', 'en'],
      ['en-gb', 'en'],
      ['ja', 'ja'],
      ['ja-JP', 'ja'],
      ['ko', 'ko'],
      ['ko-KR', 'ko'],
      ['ko_kr', 'ko'],
      ['fr-FR', 'en'],
      ['de', 'en'],
      ['', 'en'],
      ['   ', 'en'],
      [null, 'en'],
      [undefined, 'en'],
    ];

    for (const [input, expected] of cases) {
      expect(resolveLocale(input)).toBe(expected);
    }
  });

  it('parses HTTP Accept-Language headers respecting quality weights and fallback', () => {
    expect(resolveLocale('fr-FR,fr;q=0.9,ja-JP;q=0.8,en;q=0.7')).toBe('ja');
    expect(resolveLocale('en-US;q=0.5,ko-KR;q=0.9,zh-CN;q=0.8')).toBe('ko');
    expect(resolveLocale('zh-TW;q=0.9,zh-CN;q=0.8,en;q=0.7')).toBe('zh-TW');
    expect(resolveLocale('zh-HK;q=0.9,en;q=0.7')).toBe('zh-TW');
    expect(resolveLocale('ja;q=0,ko;q=0.6')).toBe('ko');
    expect(resolveLocale('es-ES,fr;q=0.9,de;q=0.8')).toBe('en');
    expect(resolveLocale('*;q=0.5,zh;q=0.5')).toBe('zh-CN');
  });
});
