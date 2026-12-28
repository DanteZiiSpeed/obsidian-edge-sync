import { describe, expect, it, vi } from "vitest";
import { translate } from "../src/i18n";
import { renderQrSvgElement } from "../src/qr";
import { DisconnectConfirmModal } from "../src/ui/disconnect-modal";
import type { PluginUIController } from "../src/ui/controller";
import { createEyeIconEl, createStatusIconEl } from "../src/ui/icons";
import { evaluateVersionUpdate } from "../src/version-check";
import type { MockElement } from "./obsidian-mock";

const RAW_SRC_MODULES = (
  import.meta as unknown as {
    glob: (
      pattern: string,
      opts: { query: string; import: string; eager: boolean }
    ) => Record<string, string>;
  }
).glob("../src/**/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

interface FakeSvgNode {
  ns: string;
  tag: string;
  attrs: Record<string, string>;
  children: FakeSvgNode[];
  setAttribute(k: string, v: string): void;
  appendChild(child: FakeSvgNode): FakeSvgNode;
}

function createFakeSvgDocument(): Document {
  return {
    createElementNS(ns: string, tag: string): FakeSvgNode {
      const node: FakeSvgNode = {
        ns,
        tag,
        attrs: {},
        children: [],
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
        appendChild(child: FakeSvgNode) {
          this.children.push(child);
          return child;
        },
      };
      return node;
    },
  } as unknown as Document;
}

describe("Obsidian community plugin compliance & v0.3.0 UI checks", () => {
  it("passes Obsidian official store rules: ZERO innerHTML, .style assignments, manual settings headings, Notice toasts, or async DOM listeners", () => {
    const entries = Object.entries(RAW_SRC_MODULES);
    expect(entries.length).toBeGreaterThan(10);

    for (const [file, content] of entries) {
      expect(content, `${file} must not use innerHTML`).not.toMatch(/\.innerHTML\b/);
      expect(content, `${file} must not use outerHTML`).not.toMatch(/\.outerHTML\b/);
      expect(content, `${file} must not use insertAdjacentHTML`).not.toMatch(
        /\binsertAdjacentHTML\b/
      );
      expect(content, `${file} must not assign .style.* directly`).not.toMatch(/\.style\.\w+\s*=/);
      expect(content, `${file} must not pass async callback directly to addEventListener`).not.toMatch(
        /addEventListener\([^)]*,\s*async\b/
      );
      expect(content, `${file} must not pass async callback directly to onChange`).not.toMatch(
        /\.onChange\(\s*async\b/
      );
      expect(content, `${file} must not pop intrusive Notice toasts`).not.toMatch(
        /\bnew\s+Notice\s*\(/
      );
      if (file.endsWith("settings-tab.ts")) {
        expect(
          content,
          "settings-tab.ts must use Setting.setHeading() instead of manual HTML heading tags"
        ).not.toMatch(/createEl\(\s*["']h[1-6]["']/);
      }
    }
  });

  it("renders QR SVG and status/eye icons safely via createElementNS (no string HTML injection)", () => {
    const fakeDoc = createFakeSvgDocument();
    const prevDoc = globalThis.document;
    (globalThis as unknown as { document: Document }).document = fakeDoc;

    try {
      const qrEl = renderQrSvgElement(
        "https://sync.example.workers.dev/p/ABCD1234#k=testkey&u=alice",
        4,
        "Pairing QR",
        fakeDoc
      ) as unknown as FakeSvgNode;

      expect(qrEl.ns).toBe("http://www.w3.org/2000/svg");
      expect(qrEl.tag).toBe("svg");
      expect(qrEl.attrs["aria-label"]).toBe("Pairing QR");
      expect(qrEl.children.length).toBe(2);
      expect(qrEl.children[0].tag).toBe("rect");
      expect(qrEl.children[1].tag).toBe("path");
      expect(qrEl.children[1].attrs["d"].length).toBeGreaterThan(50);

      for (const phase of [
        "unpaired",
        "idle",
        "syncing",
        "offline",
        "conflict",
        "quota_exceeded",
        "auth_revoked",
        "password_error",
        "error",
      ] as const) {
        const icon = createStatusIconEl(phase, 16) as unknown as FakeSvgNode;
        expect(icon.tag).toBe("svg");
        expect(icon.attrs["width"]).toBe("16");
        expect(icon.children.length).toBeGreaterThan(0);
      }

      const eyeHidden = createEyeIconEl(false) as unknown as FakeSvgNode;
      const eyeShown = createEyeIconEl(true) as unknown as FakeSvgNode;
      expect(eyeHidden.children.length).toBe(2);
      expect(eyeShown.children.length).toBe(4);
    } finally {
      (globalThis as unknown as { document: Document | undefined }).document = prevDoc;
    }
  });

  it("DisconnectConfirmModal requires explicit confirmation and reassures local notes stay safe", async () => {
    const disconnect = vi.fn(async () => {});
    const onConfirmed = vi.fn();
    const controller = {
      app: {},
      t: (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
        translate("zh-CN", key, params),
      disconnect,
    } as unknown as PluginUIController;

    const modal = new DisconnectConfirmModal(controller, onConfirmed);
    modal.open();

    const root = modal.contentEl as unknown as MockElement;
    const wrap = root.children[0];
    const title = wrap.children[0];
    const desc = wrap.children[1];
    const actions = wrap.children[2];
    const cancelBtn = actions.children[0];
    const confirmBtn = actions.children[1];

    expect(title.textContent).toContain("断开");
    expect(desc.textContent).toContain("绝不会删除任何本地笔记");

    // Clicking Cancel does NOT disconnect
    await cancelBtn.click();
    expect(disconnect).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();

    // Re-open and confirm -> calls disconnect() and onConfirmed()
    modal.open();
    const confirmBtn2 = (modal.contentEl as unknown as MockElement).children[0].children[2]
      .children[1];
    await confirmBtn2.click();
    await Promise.resolve();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    void confirmBtn;
  });

  it("evaluateVersionUpdate detects newer semver and ignores equal/older/null responses", () => {
    const newer = evaluateVersionUpdate("0.3.0", {
      currentVersion: "0.3.0",
      latestVersion: "v0.4.0",
      releaseUrl: "https://github.com/DanteZiiSpeed/obsidian-edge-sync/releases/tag/0.4.0",
      checkedAt: Date.now(),
      updateAvailable: true,
    });
    expect(newer).toEqual({
      latestVersion: "0.4.0",
      releaseUrl: "https://github.com/DanteZiiSpeed/obsidian-edge-sync/releases/tag/0.4.0",
    });

    expect(
      evaluateVersionUpdate("0.3.0", {
        currentVersion: "0.3.0",
        latestVersion: "0.3.0",
        releaseUrl: "https://example.com",
        checkedAt: Date.now(),
        updateAvailable: false,
      })
    ).toBeNull();

    expect(
      evaluateVersionUpdate("0.3.0", {
        currentVersion: "0.3.0",
        latestVersion: "0.2.9",
        releaseUrl: "https://example.com",
        checkedAt: Date.now(),
        updateAvailable: false,
      })
    ).toBeNull();

    expect(
      evaluateVersionUpdate("0.3.0", {
        currentVersion: "0.3.0",
        latestVersion: null,
        releaseUrl: "https://example.com",
        checkedAt: Date.now(),
        updateAvailable: false,
      })
    ).toBeNull();
  });
});
