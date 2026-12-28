import esbuild from "esbuild";
import { copyFileSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const prod = process.argv[2] === "production";

const FORBIDDEN_NODE_BUILTINS = [
  "fs",
  "node:fs",
  "path",
  "node:path",
  "crypto",
  "node:crypto",
  "http",
  "node:http",
  "https",
  "node:https",
  "os",
  "node:os",
  "buffer",
  "node:buffer",
  "stream",
  "node:stream",
  "net",
  "node:net",
  "tls",
  "node:tls",
  "child_process",
  "node:child_process",
  "util",
  "node:util",
  "zlib",
  "node:zlib",
];

function copyStyles() {
  copyFileSync(resolve(__dirname, "src/styles.css"), resolve(rootDir, "styles.css"));
}

function verifyZeroNodeDeps(bundlePath) {
  const code = readFileSync(bundlePath, "utf8");
  for (const mod of FORBIDDEN_NODE_BUILTINS) {
    const escaped = mod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const reqRegex = new RegExp(`require\\(\\s*["']${escaped}["']\\s*\\)`, "g");
    if (reqRegex.test(code)) {
      throw new Error(
        `[edge-sync build] Forbidden Node.js builtin require("${mod}") detected in ${bundlePath}! Plugin must stay 100% browser/mobile compatible.`
      );
    }
  }
  if (/\.innerHTML\b|\.outerHTML\b|\binsertAdjacentHTML\b/.test(code)) {
    throw new Error(
      `[edge-sync build] Forbidden HTML string injection (.innerHTML/.outerHTML/insertAdjacentHTML) detected in ${bundlePath}!`
    );
  }
}

const outFile = resolve(rootDir, "main.js");

/** @type {import("esbuild").BuildOptions} */
const buildOptions = {
  entryPoints: [resolve(__dirname, "src/main.ts")],
  bundle: true,
  platform: "browser",
  format: "cjs",
  target: "es2020",
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
  ],
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  minify: prod,
  outfile: outFile,
  define: {
    "process.env.NODE_ENV": prod ? '"production"' : '"development"',
  },
  plugins: [
    {
      name: "edge-sync-post-build",
      setup(build) {
        build.onEnd((result) => {
          if (result.errors.length === 0) {
            copyStyles();
            verifyZeroNodeDeps(outFile);
          }
        });
      },
    },
  ],
};

if (prod) {
  await esbuild.build(buildOptions);
  console.log("[edge-sync] Production build complete -> ../main.js, ../styles.css");
} else {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log("[edge-sync] Watching for changes...");
}
