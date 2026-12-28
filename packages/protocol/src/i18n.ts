/**
 * Multi-language locale definitions and canonical BCP-47 / Accept-Language / moment.locale() resolver.
 * Zero Node.js dependencies.
 */

export const SUPPORTED_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

interface WeightedTag {
  tag: string;
  q: number;
  order: number;
}

function matchSingleLocaleTag(rawTag: string): SupportedLocale | null {
  const normalized = rawTag.trim().toLowerCase().replace(/_/g, '-');
  if (!normalized || normalized === '*') {
    return null;
  }

  // Exact / prefix matches for supported locales
  if (
    normalized === 'zh-hant' ||
    normalized.startsWith('zh-hant-') ||
    normalized === 'zh-tw' ||
    normalized.startsWith('zh-tw-') ||
    normalized === 'zh-hk' ||
    normalized.startsWith('zh-hk-') ||
    normalized === 'zh-mo' ||
    normalized.startsWith('zh-mo-')
  ) {
    return 'zh-TW';
  }
  if (
    normalized === 'zh' ||
    normalized.startsWith('zh-')
  ) {
    return 'zh-CN';
  }
  if (normalized === 'ja' || normalized.startsWith('ja-')) {
    return 'ja';
  }
  if (normalized === 'ko' || normalized.startsWith('ko-')) {
    return 'ko';
  }
  if (normalized === 'en' || normalized.startsWith('en-')) {
    return 'en';
  }

  return null;
}

/**
 * Resolves an HTTP `Accept-Language` header, Obsidian `moment.locale()` string
 * (e.g. `zh-cn`, `zh-tw`, `en`, `ja`, `ko`), or browser `navigator.language`
 * into a canonical `SupportedLocale`. Falls back to `'en'`.
 */
export function resolveLocale(input?: string | null): SupportedLocale {
  if (typeof input !== 'string') {
    return 'en';
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return 'en';
  }

  // Fast path: single locale tag without Accept-Language list/quality syntax
  if (!trimmed.includes(',') && !trimmed.includes(';')) {
    return matchSingleLocaleTag(trimmed) ?? 'en';
  }

  // Parse Accept-Language list honoring quality weights (q=0..1) and original order on ties
  const entries: WeightedTag[] = [];
  const parts = trimmed.split(',');

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (!part) continue;

    const segments = part.split(';');
    const tag = segments[0].trim();
    if (!tag) continue;

    let q = 1;
    let validWeight = true;
    for (let j = 1; j < segments.length; j++) {
      const param = segments[j].trim().toLowerCase();
      if (param.startsWith('q=')) {
        const parsed = Number(param.slice(2).trim());
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          q = parsed;
        } else {
          validWeight = false;
        }
        break;
      }
    }

    if (validWeight && q > 0) {
      entries.push({ tag, q, order: i });
    }
  }

  entries.sort((a, b) => (b.q !== a.q ? b.q - a.q : a.order - b.order));

  for (const entry of entries) {
    const matched = matchSingleLocaleTag(entry.tag);
    if (matched) {
      return matched;
    }
  }

  return 'en';
}
