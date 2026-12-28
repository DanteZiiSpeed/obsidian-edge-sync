export const Platform = {
  isMobile: false,
  isDesktop: true,
};

export async function requestUrl(_params: unknown): Promise<never> {
  throw new Error("requestUrl mock should not be called directly in unit tests; inject HttpTransport");
}

export interface MockElement {
  tag: string;
  cls: string;
  textContent: string;
  disabled: boolean;
  children: MockElement[];
  listeners: Record<string, Array<(...args: unknown[]) => unknown>>;
  empty(): void;
  createDiv(opts?: { cls?: string; text?: string }): MockElement;
  createEl(tag: string, opts?: { cls?: string; text?: string; type?: string }): MockElement;
  addEventListener(event: string, fn: (...args: unknown[]) => unknown): void;
  click(): Promise<void>;
}

export function createMockElement(tag = "div", cls = "", text = ""): MockElement {
  const el: MockElement = {
    tag,
    cls,
    textContent: text,
    disabled: false,
    children: [],
    listeners: {},
    empty() {
      this.children = [];
      this.textContent = "";
    },
    createDiv(opts) {
      const child = createMockElement("div", opts?.cls ?? "", opts?.text ?? "");
      this.children.push(child);
      return child;
    },
    createEl(childTag, opts) {
      const child = createMockElement(childTag, opts?.cls ?? "", opts?.text ?? "");
      this.children.push(child);
      return child;
    },
    addEventListener(event, fn) {
      (this.listeners[event] ??= []).push(fn);
    },
    async click() {
      for (const fn of this.listeners["click"] ?? []) {
        await fn();
      }
    },
  };
  return el;
}

export class Plugin {}

export class Modal {
  readonly app: unknown;
  readonly contentEl: MockElement;
  closed = false;

  constructor(app: unknown) {
    this.app = app;
    this.contentEl = createMockElement("div", "modal-content");
  }

  open(): void {
    this.closed = false;
    this.onOpen();
  }

  close(): void {
    this.closed = true;
    this.onClose();
  }

  onOpen(): void {}
  onClose(): void {}
}

export class PluginSettingTab {}
export class Setting {}
export class TFile {}
