// Provide a minimal browser-like window binding in Vitest's Node test environment
// so plugin modules can strictly use window.setTimeout / window.clearTimeout / window.setInterval.
if (typeof globalThis.window === "undefined") {
  (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
}
