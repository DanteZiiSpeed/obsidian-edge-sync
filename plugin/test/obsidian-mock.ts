export const Platform = {
  isMobile: false,
  isDesktop: true,
};

export function getLanguage(): string {
  return "en";
}

export async function requestUrl(_params: unknown): Promise<never> {
  throw new Error("requestUrl mock should not be called directly in unit tests; inject HttpTransport");
}

export interface MockElement {
  tag: string;
  cls: string;
  classes: Set<string>;
  cssProps: Record<string, string>;
  textContent: string;
  disabled: boolean;
  children: MockElement[];
  listeners: Record<string, Array<(...args: unknown[]) => unknown>>;
  empty(): void;
  addClass(...cls: string[]): void;
  removeClass(...cls: string[]): void;
  toggleClass(cls: string, force?: boolean): void;
  setCssProps(props: Record<string, string>): void;
  createDiv(opts?: { cls?: string; text?: string }): MockElement;
  createSpan(opts?: { cls?: string; text?: string }): MockElement;
  createEl(tag: string, opts?: { cls?: string; text?: string; type?: string }): MockElement;
  addEventListener(event: string, fn: (...args: unknown[]) => unknown): void;
  click(): Promise<void>;
}

export function createMockElement(tag = "div", cls = "", text = ""): MockElement {
  const classes = new Set(cls.split(/\s+/).filter(Boolean));
  const el: MockElement = {
    tag,
    cls,
    classes,
    cssProps: {},
    textContent: text,
    disabled: false,
    children: [],
    listeners: {},
    empty() {
      this.children = [];
      this.textContent = "";
    },
    addClass(...names: string[]) {
      for (const n of names) {
        if (n) this.classes.add(n);
      }
      this.cls = Array.from(this.classes).join(" ");
    },
    removeClass(...names: string[]) {
      for (const n of names) {
        this.classes.delete(n);
      }
      this.cls = Array.from(this.classes).join(" ");
    },
    toggleClass(name: string, force?: boolean) {
      if (force === undefined) {
        if (this.classes.has(name)) this.classes.delete(name);
        else this.classes.add(name);
      } else if (force) {
        this.classes.add(name);
      } else {
        this.classes.delete(name);
      }
      this.cls = Array.from(this.classes).join(" ");
    },
    setCssProps(props: Record<string, string>) {
      Object.assign(this.cssProps, props);
    },
    createDiv(opts) {
      const child = createMockElement("div", opts?.cls ?? "", opts?.text ?? "");
      this.children.push(child);
      return child;
    },
    createSpan(opts) {
      const child = createMockElement("span", opts?.cls ?? "", opts?.text ?? "");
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

export class PluginSettingTab {
  readonly app: unknown;
  readonly plugin: unknown;
  readonly containerEl: MockElement;

  constructor(app: unknown, plugin: unknown) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = createMockElement("div", "settings-container");
  }
}

export class Setting {
  readonly settingEl: MockElement;
  name = "";
  desc = "";
  heading = false;

  constructor(containerEl: MockElement) {
    this.settingEl = containerEl.createDiv({ cls: "setting-item" });
  }

  setName(name: string): this {
    this.name = name;
    return this;
  }

  setDesc(desc: string): this {
    this.desc = desc;
    return this;
  }

  setHeading(): this {
    this.heading = true;
    this.settingEl.addClass("setting-item-heading");
    return this;
  }
}

export class TFile {}
