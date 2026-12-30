/**
 * Server-rendered Chronos UI.
 *
 * Zero-build stack per the kernel style guide: Tailwind v4 browser CDN plus a
 * slim semantic stylesheet, HTMX for add/remove/promote round-trips, and a tiny
 * ticking script that repaints wall time and sun position once a second.
 *
 * Everything user-supplied (zone ids, labels) goes through escapeHtml.
 */

import type { AppConfig } from "./config.js";
import { describeNextEvent, type Snapshot } from "./snapshot.js";
import type { SunPhaseKey } from "./solar.js";
import { ZONE_CATALOG } from "./zones.js";
import { escapeAttr, escapeHtml, url } from "./webutil.js";

const FAVICON = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='0'%3E%3Cstop offset='0' stop-color='%23e6b873'/%3E%3Cstop offset='.5' stop-color='%23d97757'/%3E%3Cstop offset='1' stop-color='%239c82c9'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='9' fill='%230e0f12'/%3E%3Cpath d='M14 38a18 18 0 0 1 36 0z' fill='url(%23g)'/%3E%3Crect x='14' y='41' width='36' height='4' rx='2' fill='%23eef0f6' fill-opacity='.9'/%3E%3Crect x='14' y='48' width='36' height='4' rx='2' fill='%23eef0f6' fill-opacity='.45'/%3E%3C/svg%3E`;

const BRAND_SPARK = `<svg viewBox="0 0 24 24" class="h-6 w-6 shrink-0" aria-hidden="true">
  <defs><linearGradient id="brandSun" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#e6b873"/><stop offset="0.5" stop-color="#d97757"/><stop offset="1" stop-color="#9c82c9"/>
  </linearGradient></defs>
  <path d="M4 14a8 8 0 0 1 16 0z" fill="url(#brandSun)"/>
  <rect x="4" y="15.4" width="16" height="2" rx="1" fill="currentColor" fill-opacity="0.9"/>
  <rect x="4" y="18.8" width="16" height="2" rx="1" fill="currentColor" fill-opacity="0.45"/>
</svg>`;

const THEME_SCRIPT = `<script>
(function () {
  try {
    var stored = localStorage.getItem("theme");
    var prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    var theme = stored === "light" || stored === "dark" ? stored : (prefersLight ? "light" : "dark");
    document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "dark");
  }
})();
</script>`;

/** Chip colours per lighting phase — only existing design tokens. */
const PHASE_CHIP: Record<SunPhaseKey, string> = {
  day: "text-[var(--amber)] bg-[var(--warn-soft)]",
  golden: "text-[var(--accent)] bg-[var(--accent-soft)]",
  civil: "text-[var(--violet)] bg-[var(--surface-2)]",
  nautical: "text-[var(--muted)] bg-[var(--surface-2)]",
  astronomical: "text-[var(--muted)] bg-[var(--surface-2)]",
  night: "text-[var(--muted)] bg-[var(--surface-2)]",
};

const CHIP_BASE =
  "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap";

/** Sun position along the day arc, in the 200x100 SVG viewBox. */
export function sunPointSvg(fraction: number, isDaylight: boolean): { x: number; y: number } {
  const t = Math.min(1, Math.max(0, fraction));
  const x = 100 - 88 * Math.cos(Math.PI * t);
  const y = isDaylight ? 78 - 62 * Math.sin(Math.PI * t) : 78 + 18;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

function renderArc(snap: Snapshot): string {
  const { daylight, sunTimes } = snap;
  const pt = sunPointSvg(daylight.fraction, daylight.isDaylight);
  const polar = sunTimes.polarDay ? "1" : "0";
  const polarNight = sunTimes.polarNight ? "1" : "0";

  const sun = `<circle class="arc-sun" cx="${pt.x}" cy="${pt.y}" r="4.6"
      fill="var(--amber)" stroke="var(--surface)" stroke-width="1.6"/>`;

  return `<svg viewBox="0 0 200 100" class="mt-3 block h-auto w-full" role="img"
      aria-label="Sun path for the current day">
      <path d="M12 78 A88 62 0 0 1 188 78 L12 78 Z" fill="url(#sunArc)" fill-opacity="0.22"/>
      <path d="M12 78 A88 62 0 0 1 188 78" fill="none" stroke="var(--border-strong)"
        stroke-width="1.2" stroke-linecap="round" stroke-dasharray="3 3"/>
      <line x1="0" y1="78" x2="200" y2="78" stroke="var(--border)" stroke-width="1.2"/>
      ${sun}
    </svg>
    <input type="hidden" class="arc-polar-day" value="${polar}">
    <input type="hidden" class="arc-polar-night" value="${polarNight}">`;
}

function renderCard(snap: Snapshot, index: number, basePath: string): string {
  const chip = `${CHIP_BASE} ${PHASE_CHIP[snap.phase.key]}`;
  const reference = index === 0;
  const ring = reference
    ? "border-[var(--accent)]/35 ring-1 ring-[var(--accent)]/15"
    : "border-[var(--border)]";

  const sunriseAttr = snap.sunTimes.sunriseMs === null ? "" : String(snap.sunTimes.sunriseMs);
  const sunsetAttr = snap.sunTimes.sunsetMs === null ? "" : String(snap.sunTimes.sunsetMs);

  // The abbreviation already carries the offset when ICU has no friendly name
  // (e.g. "UTC+09:00"), so only append the offset label when they differ.
  const abbrSuffix =
    snap.abbr === snap.offsetLabel
      ? ""
      : `<span aria-hidden="true"> ·</span> ${escapeHtml(snap.offsetLabel)}`;

  const badges: string[] = [];
  if (reference) {
    badges.push(
      `<span class="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">Reference</span>`,
    );
  }
  if (snap.isHomeZone) {
    badges.push(
      `<span class="rounded-full bg-[var(--ok-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ok)]">Here</span>`,
    );
  }
  if (snap.coordinatesApproximate) {
    badges.push(
      `<span class="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]"
        title="No city coordinates on file — sun times are estimated from the UTC offset">~Sun</span>`,
    );
  }

  return `<article data-clock data-zone="${escapeAttr(snap.zone)}"
      data-sunrise="${sunriseAttr}" data-sunset="${sunsetAttr}"
      class="relative flex flex-col overflow-hidden rounded-2xl border ${ring} bg-[var(--surface)] p-4 transition hover:border-[var(--border-strong)] sm:p-5">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-base leading-none" aria-hidden="true">${escapeHtml(snap.flag)}</span>
            <h3 class="truncate text-sm font-semibold sm:text-base">${escapeHtml(snap.label)}</h3>
          </div>
          <p class="mt-0.5 truncate text-xs text-[var(--muted)]">${escapeHtml(snap.country)}</p>
        </div>
        <div class="flex shrink-0 flex-wrap items-center justify-end gap-1">
          ${badges.join("\n          ")}
          <button type="button"
            class="ml-1 flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            aria-label="Remove ${escapeAttr(snap.label)}"
            title="Remove"
            hx-post="${escapeAttr(url("/api/clocks/remove", basePath))}"
            hx-vals='{"zone":"${escapeAttr(snap.zone)}"}'
            hx-target="#clock-board" hx-swap="innerHTML">
            <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.6"
              stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>
          </button>
        </div>
      </div>

      <div class="mt-3 flex items-baseline gap-1.5">
        <span class="clock-time font-mono text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">${escapeHtml(snap.time)}</span>
        <span class="clock-seconds font-mono text-base tabular-nums text-[var(--muted)]">${escapeHtml(snap.seconds)}</span>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-2">
        <p class="text-xs text-[var(--muted)]">
          <span class="clock-weekday">${escapeHtml(snap.weekdayShort)}</span>
          <span aria-hidden="true">·</span>
          <span class="clock-date">${escapeHtml(snap.dateShort)}</span>
        </p>
        <span class="${chip} phase-chip" data-phase="${escapeAttr(snap.phase.key)}">${escapeHtml(snap.phase.label)}</span>
      </div>

      ${renderArc(snap)}

      <div class="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <span class="truncate">
          <span class="font-medium text-[var(--text)]">${escapeHtml(snap.abbr)}</span>${abbrSuffix}
        </span>
        <span class="next-event shrink-0 truncate">${escapeHtml(describeNextEvent(snap))}</span>
      </div>

      <button type="button"
        class="mt-3 w-full rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
        ${index === 0 ? "disabled" : ""}
        hx-post="${escapeAttr(url("/api/clocks/promote", basePath))}"
        hx-vals='{"zone":"${escapeAttr(snap.zone)}"}'
        hx-target="#clock-board" hx-swap="innerHTML">
        ${index === 0 ? "Reference clock" : "Make reference"}
      </button>
    </article>`;
}

function renderEmpty(base: string): string {
  const quick = ["America/Los_Angeles", "America/New_York", "Europe/London", "Europe/Berlin", "Asia/Tokyo", "Australia/Sydney"];
  const chips = quick
    .map(
      (z) => `<button type="button"
        class="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        hx-post="${escapeAttr(url("/api/clocks", base))}"
        hx-vals='{"zone":"${escapeAttr(z)}"}'
        hx-target="#clock-board" hx-swap="innerHTML">${escapeHtml(z.split("/").pop()!.replaceAll("_", " "))}</button>`,
    )
    .join("\n      ");

  return `<div class="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center">
      <p class="text-sm font-semibold">No clocks yet</p>
      <p class="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[var(--muted)]">
        Add a timezone above, or start from a few well-known ones. Each clock shows live
        wall time plus the sun's real altitude for that city right now.
      </p>
      <div class="mt-4 flex flex-wrap justify-center gap-2">
      ${chips}
      </div>
    </div>`;
}

/** Inner HTML of #clock-board: either the cards or the empty state. */
export function renderCards(snaps: Snapshot[], basePath: string): string {
  if (snaps.length === 0) return renderEmpty(basePath);
  return snaps.map((snap, i) => renderCard(snap, i, basePath)).join("\n");
}

function renderZoneDatalist(): string {
  return ZONE_CATALOG.map(
    (z) =>
      `<option value="${escapeAttr(z.id)}">${escapeHtml(z.city)}, ${escapeHtml(z.country)}</option>`,
  ).join("\n      ");
}

export function renderPage(
  cfg: AppConfig,
  snaps: Snapshot[],
  homeZone: string,
): string {
  const base = cfg.basePath;
  const utcNow = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date());

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Chronos — world clock</title>
  <meta name="description" content="Solar-aware world clock: live IANA timezone clocks with real sun-altitude day arcs.">
  <link rel="icon" href="${FAVICON}">
  ${THEME_SCRIPT}
  <link rel="stylesheet" href="${escapeAttr(url("/app.css", base))}">
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
  <script src="https://unpkg.com/htmx.org@2.0.4" defer></script>
</head>
<body class="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)] antialiased">
  <svg width="0" height="0" class="absolute" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="sunArc" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#e6b873"/>
        <stop offset="0.5" stop-color="#d97757"/>
        <stop offset="1" stop-color="#9c82c9"/>
      </linearGradient>
    </defs>
  </svg>

  <header class="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-translucent)] backdrop-blur-md">
    <div class="mx-auto flex h-14 max-w-6xl items-center gap-3 px-3 sm:px-5">
      <a href="${escapeAttr(url("/", base))}"
        class="flex items-center gap-2.5 rounded-xl px-1 py-1 text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
        ${BRAND_SPARK}
        <span class="gradient-text text-base font-semibold tracking-tight">Chronos</span>
      </a>
      <span class="hidden text-xs text-[var(--muted)] sm:inline">solar-aware world clock</span>
      <div class="ml-auto flex items-center gap-2">
        <span class="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs tabular-nums text-[var(--muted)] sm:flex">
          <span class="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" aria-hidden="true"></span>
          <span data-utc>${escapeHtml(utcNow)}</span><span class="text-[10px]">UTC</span>
        </span>
        <button type="button" data-theme-toggle aria-pressed="false" aria-label="Switch to light theme"
          class="theme-toggle flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
          <svg class="icon-sun h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <circle cx="10" cy="10" r="3.6"/><path d="M10 1.6v2.2M10 16.2v2.2M1.6 10h2.2M16.2 10h2.2M4.1 4.1l1.6 1.6M14.3 14.3l1.6 1.6M15.9 4.1l-1.6 1.6M5.7 14.3l-1.6 1.6"/>
          </svg>
          <svg class="icon-moon h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M16.2 12.4A7 7 0 0 1 7.6 3.8a7 7 0 1 0 8.6 8.6z"/>
          </svg>
        </button>
      </div>
    </div>
  </header>

  <main class="ambient-bg mx-auto max-w-6xl px-4 pb-16 pt-5 sm:px-6 sm:pt-7">
    <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <form class="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        hx-post="${escapeAttr(url("/api/clocks", base))}"
        hx-target="#clock-board" hx-swap="innerHTML">
        <label class="sr-only" for="zone-input">Timezone</label>
        <input id="zone-input" name="zone" list="zone-list" required autocomplete="off" spellcheck="false"
          placeholder="Search a city or IANA zone — e.g. Asia/Kolkata"
          class="h-11 w-full flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] transition focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
        <datalist id="zone-list">
      ${renderZoneDatalist()}
        </datalist>
        <button type="submit"
          class="h-11 shrink-0 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]">
          Add clock
        </button>
      </form>
      <p class="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
        Your browser's zone <span class="font-medium text-[var(--text)]">${escapeHtml(homeZone)}</span> is pinned with a
        <span class="text-[var(--ok)]">Here</span> badge when added. Sun arcs use real latitude and longitude,
        so they follow the actual seasons.
      </p>
    </section>

    <section id="clock-board" class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
${renderCards(snaps, base)}
    </section>

    <footer class="mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]">
      <span>Sun times computed locally (NOAA ephemeris) — no external API.</span>
      <span class="flex items-center gap-3">
        <a class="rounded-md underline-offset-2 transition hover:text-[var(--text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          href="${escapeAttr(url("/api/clocks", base))}">JSON</a>
        <a class="rounded-md underline-offset-2 transition hover:text-[var(--text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          href="${escapeAttr(url("/healthz", base))}">healthz</a>
      </span>
    </footer>
  </main>

  <script>
  (function () {
    var BASE_PATH = ${JSON.stringify(base)};
    var PHASE_CHIP = {
      day: "${PHASE_CHIP.day}",
      golden: "${PHASE_CHIP.golden}",
      civil: "${PHASE_CHIP.civil}",
      nautical: "${PHASE_CHIP.nautical}",
      astronomical: "${PHASE_CHIP.astronomical}",
      night: "${PHASE_CHIP.night}"
    };
    var CHIP_BASE = "${CHIP_BASE}";

    function appUrl(p) { return BASE_PATH + (p.charAt(0) === "/" ? p : "/" + p); }

    /* ---- theme toggle (mirrors the inline head script) ---- */
    function applyTheme(theme, persist) {
      document.documentElement.setAttribute("data-theme", theme);
      if (persist) { try { localStorage.setItem("theme", theme); } catch (e) {} }
      var buttons = document.querySelectorAll("[data-theme-toggle]");
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute("aria-pressed", theme === "light" ? "true" : "false");
        buttons[i].setAttribute("aria-label", theme === "light" ? "Switch to dark theme" : "Switch to light theme");
      }
      try {
        window.dispatchEvent(new CustomEvent("sunday:theme-changed", { detail: { theme: theme } }));
      } catch (e) {}
    }
    applyTheme(document.documentElement.getAttribute("data-theme") || "dark", false);

    document.addEventListener("click", function (ev) {
      var target = ev.target;
      while (target && target !== document.body) {
        if (target.hasAttribute && target.hasAttribute("data-theme-toggle")) {
          var current = document.documentElement.getAttribute("data-theme");
          applyTheme(current === "light" ? "dark" : "light", true);
          return;
        }
        target = target.parentElement;
      }
    });

    /* ---- live clock ticking ---- */
    var fmtCache = {};
    function formatterFor(zone) {
      if (!fmtCache[zone]) {
        fmtCache[zone] = new Intl.DateTimeFormat("en-US", {
          timeZone: zone, hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit"
        });
      }
      return fmtCache[zone];
    }
    var utcFormatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit"
    });

    function pad(n) { return n < 10 ? "0" + n : "" + n; }

    function sunPoint(fraction, isDaylight) {
      var t = Math.min(1, Math.max(0, fraction));
      var x = 100 - 88 * Math.cos(Math.PI * t);
      var y = isDaylight ? 78 - 62 * Math.sin(Math.PI * t) : 78 + 18;
      return { x: x, y: y };
    }

    function spanText(minutes) {
      var total = Math.max(0, Math.round(minutes));
      var hours = Math.floor(total / 60);
      var mins = total % 60;
      return hours > 0 ? hours + "h " + mins + "m" : mins + "m";
    }

    function refsFor(el) {
      if (el._refs) return el._refs;
      el._refs = {
        time: el.querySelector(".clock-time"),
        seconds: el.querySelector(".clock-seconds"),
        sun: el.querySelector(".arc-sun"),
        next: el.querySelector(".next-event")
      };
      return el._refs;
    }

    function tick() {
      var now = Date.now();

      var utcEl = document.querySelector("[data-utc]");
      if (utcEl) utcEl.textContent = utcFormatter.format(new Date(now));

      var cards = document.querySelectorAll("[data-clock]");
      for (var i = 0; i < cards.length; i++) {
        var el = cards[i];
        var zone = el.getAttribute("data-zone");
        if (!zone) continue;
        var refs = refsFor(el);
        try {
          var parts = formatterFor(zone).formatToParts(new Date(now));
          var hh = "00", mm = "00", ss = "00";
          for (var p = 0; p < parts.length; p++) {
            if (parts[p].type === "hour") hh = parts[p].value;
            else if (parts[p].type === "minute") mm = parts[p].value;
            else if (parts[p].type === "second") ss = parts[p].value;
          }
          if (hh === "24") hh = "00";
          if (refs.time) refs.time.textContent = hh + ":" + mm;
          if (refs.seconds) refs.seconds.textContent = ss;
        } catch (e) {}

        var sunrise = el.getAttribute("data-sunrise");
        var sunset = el.getAttribute("data-sunset");
        if (sunrise && sunset) {
          var rise = Number(sunrise), set = Number(sunset);
          var isDay = now >= rise && now <= set;
          var fraction = set > rise ? (now - rise) / (set - rise) : 0.5;
          if (refs.sun) {
            var pt = sunPoint(fraction, isDay);
            refs.sun.setAttribute("cx", pt.x.toFixed(2));
            refs.sun.setAttribute("cy", pt.y.toFixed(2));
          }
          if (refs.next) {
            var remaining = isDay ? (set - now) / 60000 : (rise - now) / 60000;
            refs.next.textContent = (isDay ? "Sunset in " : "Sunrise in ") + spanText(remaining);
          }
        }
      }
    }

    /* ---- periodic resync so arcs, phases and DST stay honest ---- */
    /* Zone ids contain "/" and may contain chars a selector would choke on, so match
       against the dataset instead of interpolating into a CSS selector. */
    function cardForZone(zone) {
      var cards = document.querySelectorAll("[data-clock]");
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].getAttribute("data-zone") === zone) return cards[i];
      }
      return null;
    }

    function resync() {
      fetch(appUrl("/api/clocks"), { headers: { accept: "application/json" } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data || !data.clocks) return;
          for (var i = 0; i < data.clocks.length; i++) {
            var snap = data.clocks[i];
            var el = cardForZone(snap.zone);
            if (!el) continue;
            el.setAttribute("data-sunrise", snap.sunrise_ms === null ? "" : String(snap.sunrise_ms));
            el.setAttribute("data-sunset", snap.sunset_ms === null ? "" : String(snap.sunset_ms));
            var chip = el.querySelector(".phase-chip");
            if (chip && snap.phase_key) {
              var colors = PHASE_CHIP[snap.phase_key];
              if (colors) {
                chip.className = CHIP_BASE + " phase-chip " + colors;
                chip.setAttribute("data-phase", snap.phase_key);
                chip.textContent = snap.phase_label;
              }
            }
          }
          tick();
        })
        .catch(function () {});
    }

    tick();
    setInterval(tick, 1000);
    setInterval(resync, 120000);
  })();
  </script>
</body>
</html>`;
}
