import type { SyncPhase } from "../types";

const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgRoot(size: number, extraClass: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", `edge-sync-icon ${extraClass}`.trim());
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

function addSvgEl(
  parent: SVGSVGElement,
  tag: "path" | "line" | "circle",
  attrs: Record<string, string>
): void {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  parent.appendChild(el);
}

/**
 * Safe DOM-API universal SVG status icon builder (zero innerHTML / string injection).
 */
export function createStatusIconEl(phase: SyncPhase, size = 16): SVGSVGElement {
  switch (phase) {
    case "syncing": {
      const svg = createSvgRoot(size, "edge-sync-icon-syncing");
      addSvgEl(svg, "path", { d: "M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" });
      addSvgEl(svg, "path", { d: "M3 3v5h5" });
      addSvgEl(svg, "path", { d: "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" });
      addSvgEl(svg, "path", { d: "M16 16h5v5" });
      return svg;
    }
    case "offline": {
      const svg = createSvgRoot(size, "edge-sync-icon-warning");
      addSvgEl(svg, "path", {
        d: "M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3",
      });
      addSvgEl(svg, "line", { x1: "1", y1: "1", x2: "23", y2: "23" });
      return svg;
    }
    case "conflict":
    case "quota_exceeded":
    case "auth_revoked":
    case "password_error":
    case "error": {
      const svg = createSvgRoot(size, "edge-sync-icon-alert");
      addSvgEl(svg, "path", {
        d: "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z",
      });
      addSvgEl(svg, "line", { x1: "12", y1: "9", x2: "12", y2: "13" });
      addSvgEl(svg, "line", { x1: "12", y1: "17", x2: "12.01", y2: "17" });
      return svg;
    }
    case "unpaired": {
      const svg = createSvgRoot(size, "edge-sync-icon-muted");
      addSvgEl(svg, "path", {
        d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z",
      });
      return svg;
    }
    case "idle":
    default: {
      const svg = createSvgRoot(size, "edge-sync-icon-idle");
      addSvgEl(svg, "path", {
        d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z",
      });
      addSvgEl(svg, "path", { d: "m9.5 13.5 1.8 1.8 3.7-3.8" });
      return svg;
    }
  }
}

/**
 * Safe DOM-API eye / eye-off SVG icon for password visibility toggle.
 */
export function createEyeIconEl(visible: boolean, size = 16): SVGSVGElement {
  const svg = createSvgRoot(size, "edge-sync-eye-icon");
  if (visible) {
    addSvgEl(svg, "path", {
      d: "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94",
    });
    addSvgEl(svg, "path", {
      d: "M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19",
    });
    addSvgEl(svg, "path", { d: "M14.12 14.12a3 3 0 1 1-4.24-4.24" });
    addSvgEl(svg, "line", { x1: "1", y1: "1", x2: "23", y2: "23" });
  } else {
    addSvgEl(svg, "path", { d: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" });
    addSvgEl(svg, "circle", { cx: "12", cy: "12", r: "3" });
  }
  return svg;
}
