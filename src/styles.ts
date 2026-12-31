/**
 * Slim semantic stylesheet (Horizon Sun — Terracotta tokens verbatim from the
 * kernel style guide). Tailwind v4 CDN supplies utilities; this file only
 * carries tokens, ambient glow, and the few keyframes the UI needs.
 *
 * Kept as a TS string so `tsc` ships it inside dist/ with no asset copying.
 */

export const APP_CSS = `
:root {
  color-scheme: dark;
  --bg: #0e0f12;
  --bg-translucent: rgba(14, 15, 18, 0.82);
  --surface: #161820;
  --surface-2: #1e212c;
  --surface-hover: #252936;
  --border: rgba(255, 255, 255, 0.09);
  --border-strong: rgba(255, 255, 255, 0.16);
  --text: #eef0f6;
  --muted: #98a2b3;
  --accent: #d97757;
  --accent-hover: #e49176;
  --accent-soft: rgba(217, 119, 87, 0.16);
  --amber: #e6b873;
  --violet: #9c82c9;
  --cyan: #c97a8b;
  --ok: #3fb950;
  --ok-soft: rgba(63, 185, 80, 0.14);
  --warn: #f59e0b;
  --warn-soft: rgba(245, 158, 11, 0.14);
  --danger: #f87171;
  --danger-soft: rgba(248, 113, 113, 0.14);
  --user-bubble: #231f24;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

[data-theme="light"] {
  color-scheme: light;
  --bg: #f7f8fc;
  --bg-translucent: rgba(247, 248, 252, 0.84);
  --surface: #ffffff;
  --surface-2: #f1f3f9;
  --surface-hover: #e8ecf5;
  --border: rgba(15, 23, 42, 0.09);
  --border-strong: rgba(15, 23, 42, 0.16);
  --text: #111827;
  --muted: #5b6478;
  --accent: #c25d3d;
  --accent-hover: #a84d31;
  --accent-soft: rgba(194, 93, 61, 0.12);
  --amber: #b88435;
  --violet: #765ca6;
  --cyan: #a85a6b;
  --ok: #15803d;
  --ok-soft: rgba(21, 128, 61, 0.1);
  --warn: #b45309;
  --warn-soft: rgba(180, 83, 9, 0.1);
  --danger: #dc2626;
  --danger-soft: rgba(220, 38, 38, 0.1);
  --user-bubble: #f6ebe6;
}

[x-cloak] { display: none !important; }

html, body { -webkit-text-size-adjust: 100%; }

body {
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
}

.mono { font-family: var(--font-mono); }
.tabular { font-variant-numeric: tabular-nums; }

/* Three-point sunrise glow. */
.ambient-bg { position: relative; isolation: isolate; }
.ambient-bg::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(46% 38% at 18% 8%, color-mix(in srgb, var(--amber) 18%, transparent), transparent 70%),
    radial-gradient(42% 36% at 84% 12%, color-mix(in srgb, var(--violet) 16%, transparent), transparent 70%),
    radial-gradient(58% 44% at 52% 92%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 72%);
}

.gradient-text {
  background: linear-gradient(120deg, var(--amber), var(--accent) 52%, var(--violet));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

/* ── Theme toggle ──────────────────────────────────────────────────────── */
/* CSS-driven sun/moon swap so JS never touches SVG nodes (style guide §4.4).
   Mirrored verbatim from kernel/ui/static/app.css. */
.theme-toggle .theme-icon-sun { display: block; }
.theme-toggle .theme-icon-moon { display: none; }
[data-theme="light"] .theme-toggle .theme-icon-sun { display: none; }
[data-theme="light"] .theme-toggle .theme-icon-moon { display: block; }

/* Thin subtle scrollbars. */
* { scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
*::-webkit-scrollbar { width: 8px; height: 8px; }
*::-webkit-scrollbar-track { background: transparent; }
*::-webkit-scrollbar-thumb {
  background: var(--border-strong);
  border-radius: 999px;
}

/* ── Day arc ───────────────────────────────────────────────────────────── */
.sun-arc-track {
  stroke: var(--border-strong);
  stroke-width: 2;
  stroke-dasharray: 3 5;
  fill: none;
}
.sun-arc-fill { fill: url(#arcFill); stroke: none; }
.sun-arc-progress {
  fill: none;
  stroke: url(#arcStroke);
  stroke-width: 2.5;
  stroke-linecap: round;
}
.sun-horizon { stroke: var(--border-strong); stroke-width: 1; }
.sun-dot { transform-box: fill-box; transform-origin: center; }
.sun-dot.is-daylight { animation: sun-breathe 4.2s ease-in-out infinite; }
.sun-halo { opacity: 0.45; }
.sun-dot.is-daylight .sun-halo { animation: halo-breathe 4.2s ease-in-out infinite; }

@keyframes sun-breathe {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.12); }
}
@keyframes halo-breathe {
  0%, 100% { opacity: 0.34; transform: scale(1); }
  50% { opacity: 0.62; transform: scale(1.18); }
}

/* ── Cards ─────────────────────────────────────────────────────────────── */
.clock-card {
  transition: transform 160ms ease, border-color 160ms ease, background-color 160ms ease;
}
.clock-card:hover {
  border-color: var(--border-strong);
  background: var(--surface-hover);
  transform: translateY(-1px);
}

.phase-chip {
  border: 1px solid transparent;
  transition: background-color 200ms ease, color 200ms ease;
}
.phase-day { background: var(--amber-soft, rgba(230, 184, 115, 0.16)); color: var(--amber); }
.phase-golden { background: var(--accent-soft); color: var(--accent); }
.phase-twilight { background: color-mix(in srgb, var(--violet) 16%, transparent); color: var(--violet); }
.phase-night { background: var(--surface-2); color: var(--muted); }

.htmx-request .clock-grid { opacity: 0.55; }
.clock-grid { transition: opacity 140ms ease; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}
`;
