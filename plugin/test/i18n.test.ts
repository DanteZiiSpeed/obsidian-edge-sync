import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "@edge-sync/protocol";
import {
  I18N_DICTIONARIES,
  LANGUAGE_LABELS,
  resolveActiveLocale,
  translate,
  type I18nKey,
} from "../src/i18n";

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return Array.from(new Set(matches)).sort();
}

describe("Plugin 5-language i18n completeness", () => {
  it("contains all 5 supported locales with zero missing keys and zero empty strings", () => {
    const baseKeys = Object.keys(I18N_DICTIONARIES["zh-CN"]).sort() as I18nKey[];
    expect(baseKeys.length).toBeGreaterThan(50);

    for (const locale of SUPPORTED_LOCALES) {
      const dict = I18N_DICTIONARIES[locale];
      expect(dict).toBeDefined();
      expect(LANGUAGE_LABELS[locale]).toBeTruthy();

      const keys = Object.keys(dict).sort();
      expect(keys).toEqual(baseKeys);

      for (const key of baseKeys) {
        const val = dict[key];
        expect(typeof val).toBe("string");
        expect(val.trim().length).toBeGreaterThan(0);

        // Verify template placeholders match zh-CN identically
        expect(extractPlaceholders(val)).toEqual(extractPlaceholders(I18N_DICTIONARIES["zh-CN"][key]));
      }
    }
  });

  it("interpolates parameters accurately across all 5 locales", () => {
    expect(translate("zh-CN", "login.rateLimited", { seconds: 30 })).toContain("30");
    expect(translate("zh-TW", "login.rateLimited", { seconds: 30 })).toContain("30");
    expect(translate("en", "login.rateLimited", { seconds: 30 })).toContain("30");
    expect(translate("ja", "login.rateLimited", { seconds: 30 })).toContain("30");
    expect(translate("ko", "login.rateLimited", { seconds: 30 })).toContain("30");

    expect(
      translate("en", "status.tip.syncingChunks", { completed: 2, total: 5 })
    ).toBe("Syncing · Chunks 2 / 5");
  });

  it("resolves explicit locales and auto fallback cleanly", () => {
    expect(resolveActiveLocale("zh-CN")).toBe("zh-CN");
    expect(resolveActiveLocale("zh-TW")).toBe("zh-TW");
    expect(resolveActiveLocale("en")).toBe("en");
    expect(resolveActiveLocale("ja")).toBe("ja");
    expect(resolveActiveLocale("ko")).toBe("ko");
    expect(SUPPORTED_LOCALES).toContain(resolveActiveLocale("auto"));
  });
});
