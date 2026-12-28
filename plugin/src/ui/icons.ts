import type { SyncPhase } from "../types";

/**
 * Minimalist single universal SVG status icons (zero external icon fonts, crisp at 16px/18px).
 */
export function getStatusIconSvg(phase: SyncPhase): string {
  switch (phase) {
    case "syncing":
      return (
        `<svg class="edge-sync-icon edge-sync-icon-syncing" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
        `<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>` +
        `<path d="M3 3v5h5"/>` +
        `<path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>` +
        `<path d="M16 16h5v5"/>` +
        `</svg>`
      );
    case "offline":
      return (
        `<svg class="edge-sync-icon edge-sync-icon-warning" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
        `<path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3"/>` +
        `<line x1="1" y1="1" x2="23" y2="23"/>` +
        `</svg>`
      );
    case "conflict":
    case "quota_exceeded":
    case "auth_revoked":
    case "password_error":
    case "error":
      return (
        `<svg class="edge-sync-icon edge-sync-icon-alert" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
        `<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>` +
        `<line x1="12" y1="9" x2="12" y2="13"/>` +
        `<line x1="12" y1="17" x2="12.01" y2="17"/>` +
        `</svg>`
      );
    case "unpaired":
      return (
        `<svg class="edge-sync-icon edge-sync-icon-muted" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
        `<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>` +
        `</svg>`
      );
    case "idle":
    default:
      return (
        `<svg class="edge-sync-icon edge-sync-icon-idle" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
        `<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>` +
        `<path d="m9.5 13.5 1.8 1.8 3.7-3.8"/>` +
        `</svg>`
      );
  }
}

export function getLargePanelIconSvg(phase: SyncPhase): string {
  return getStatusIconSvg(phase).replace('width="16" height="16"', 'width="32" height="32"');
}
