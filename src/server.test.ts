import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAppServer, seedIfEmpty } from "./server.js";
import { addZone, countZones, listZones, openStorage, promoteZone, removeZone, MAX_CLOCKS } from "./store.js";
import { normalizeBasePath, url } from "./webutil.js";
import { ZONE_CATALOG } from "./zones.js";

test("normalizeBasePath and url() helper", () => {
  assert.equal(normalizeBasePath(undefined), "");
  assert.equal(normalizeBasePath("/"), "");
  assert.equal(normalizeBasePath("/apps/chronos/"), "/apps/chronos");
  assert.equal(normalizeBasePath("apps/chronos"), "/apps/chronos");

  assert.equal(url("/api/clocks", ""), "/api/clocks");
  assert.equal(url("app.css", ""), "/app.css");
  assert.equal(url("/api/clocks", "/apps/chronos"), "/apps/chronos/api/clocks");
  assert.equal(url("app.css", "/apps/chronos"), "/apps/chronos/app.css");
});

test("store keeps zones ordered, deduped and capped", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-store-"));
  const storage = openStorage(dir);
  try {
    assert.deepEqual(listZones(storage), []);

    const first = addZone(storage, "Europe/London");
    assert.deepEqual(first, { ok: true, added: true });
    const dupe = addZone(storage, "Europe/London");
    assert.deepEqual(dupe, { ok: true, added: false });

    addZone(storage, "Asia/Tokyo");
    assert.deepEqual(listZones(storage), ["Europe/London", "Asia/Tokyo"]);

    assert.equal(promoteZone(storage, "Asia/Tokyo"), true);
    assert.deepEqual(listZones(storage), ["Asia/Tokyo", "Europe/London"]);
    assert.equal(promoteZone(storage, "Nowhere/Nope"), false);

    assert.equal(removeZone(storage, "Asia/Tokyo"), true);
    assert.equal(removeZone(storage, "Asia/Tokyo"), false);
    assert.deepEqual(listZones(storage), ["Europe/London"]);

    for (const entry of ZONE_CATALOG) {
      if (countZones(storage) >= MAX_CLOCKS) break;
      addZone(storage, entry.id);
    }
    assert.equal(countZones(storage), MAX_CLOCKS);
    const overflow = addZone(storage, "Pacific/Auckland");
    assert.deepEqual(overflow, { ok: false, error: "limit_reached" });
  } finally {
    storage.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("healthz, SSR page, JSON API and BASE_PATH prefixing", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-http-"));
  const storage = openStorage(dir);
  addZone(storage, "Asia/Tokyo");
  const server = createAppServer(
    { port: 0, basePath: "/apps/chronos", storageDir: dir, appName: "chronos" },
    storage,
    "Asia/Tokyo",
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const hz = await fetch(`${baseUrl}/healthz`);
    assert.equal(hz.status, 200);
    const hzJson = (await hz.json()) as { ok: boolean; app: string };
    assert.equal(hzJson.ok, true);
    assert.equal(hzJson.app, "chronos");

    const css = await fetch(`${baseUrl}/app.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get("content-type") ?? "", /text\/css/);
    const cssBody = await css.text();
    assert.match(cssBody, /--accent: #d97757/, "Horizon Sun tokens are served");

    // Theme toggle icons are swapped by CSS only (style guide §4.4). Without
    // these rules both SVGs paint side by side inside the 36px button. The
    // `.theme-icon-*` class names are the kernel's canonical hooks
    // (kernel/ui/static/app.css) — do not rename them per-app.
    assert.match(cssBody, /^\.theme-toggle \.theme-icon-sun \{ display: block; \}$/m);
    assert.match(cssBody, /^\.theme-toggle \.theme-icon-moon \{ display: none; \}$/m);
    assert.match(cssBody, /^\[data-theme="light"\] \.theme-toggle \.theme-icon-sun \{ display: none; \}$/m);
    assert.match(cssBody, /^\[data-theme="light"\] \.theme-toggle \.theme-icon-moon \{ display: block; \}$/m);

    const page = await fetch(`${baseUrl}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /href="\/apps\/chronos\/app\.css"/);
    assert.match(html, /hx-post="\/apps\/chronos\/api\/clocks"/);
    assert.match(html, /const BASE_PATH|var BASE_PATH = "\/apps\/chronos"/);
    assert.match(html, /data-theme/);

    // The toggle ships both icons and relies on the .theme-toggle hook for the
    // CSS swap; dropping either the class or an icon breaks the button.
    assert.match(html, /class="theme-toggle\b/, "toggle button carries the CSS hook");
    assert.match(html, /class="theme-icon theme-icon-sun\b/, "canonical sun icon hook");
    assert.match(html, /class="theme-icon theme-icon-moon\b/, "canonical moon icon hook");
    // Dark is the SSR default, so the static a11y state must match applyTheme().
    // Polarity is the kernel's: aria-pressed reflects "dark is active".
    assert.match(html, /data-theme-toggle aria-pressed="true" aria-label="Switch to light theme"/);

    // Brand mark is the kernel's Horizon Sun lockup, not an app-local drawing:
    // the sunrise gradient triple and the 32x32 half-sun + horizon-bar geometry.
    assert.match(html, /id="tb-spark"/, "canonical mark gradient present");
    assert.match(html, /stop-color="#e6b873"/);
    assert.match(html, /stop-color="#d97757"/);
    assert.match(html, /stop-color="#9c82c9"/);
    assert.match(html, /d="M6\.5 19\.5a9\.5 9\.5 0 0 1 19 0Z"/, "canonical half-sun path");
    // Wordmark is plain text colour, never a gradient-filled title.
    assert.match(html, /<span class="text-\[15px\] font-semibold tracking-tight">Chronos<\/span>/);
    assert.doesNotMatch(html, /gradient-text[^>]*>Chronos</, "wordmark must not use gradient-text");
    assert.match(html, /data-zone="Asia\/Tokyo"/);
    // The Here badge fires because the server's home zone matches.
    assert.match(html, />Here</);

    const apiRes = await fetch(`${baseUrl}/api/clocks`);
    assert.equal(apiRes.status, 200);
    const api = (await apiRes.json()) as {
      ok: boolean;
      home_zone: string;
      count: number;
      clocks: Array<Record<string, unknown>>;
    };
    assert.equal(api.ok, true);
    assert.equal(api.home_zone, "Asia/Tokyo");
    assert.equal(api.count, 1);
    const tokyo = api.clocks[0]!;
    assert.equal(tokyo.zone, "Asia/Tokyo");
    assert.equal(tokyo.offset_minutes, 540);
    assert.equal(tokyo.is_home, true);
    assert.equal(typeof tokyo.altitude_deg, "number");
    assert.equal(typeof tokyo.phase_key, "string");

    const notFound = await fetch(`${baseUrl}/missing`);
    assert.equal(notFound.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    storage.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("HTMX round-trip: add, reject invalid, promote, remove", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-htmx-"));
  const storage = openStorage(dir);
  const server = createAppServer(
    { port: 0, basePath: "", storageDir: dir, appName: "chronos" },
    storage,
    "UTC",
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const postForm = (pathname: string, zone: string): Promise<Response> =>
    fetch(`${baseUrl}${pathname}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ zone }).toString(),
    });

  try {
    // Empty board renders the empty state.
    const empty = await fetch(`${baseUrl}/`);
    assert.match(await empty.text(), /No clocks yet/);

    const added = await postForm("/api/clocks", "Europe/Berlin");
    assert.equal(added.status, 200);
    const addedHtml = await added.text();
    assert.match(addedHtml, /data-zone="Europe\/Berlin"/);
    assert.match(addedHtml, /Reference clock/);

    const addedAgain = await postForm("/api/clocks", "Asia/Kolkata");
    assert.equal(addedAgain.status, 200);
    const twoHtml = await addedAgain.text();
    assert.match(twoHtml, /data-zone="Asia\/Kolkata"/);
    assert.match(twoHtml, /Make reference/);
    assert.deepEqual(listZones(storage), ["Europe/Berlin", "Asia/Kolkata"]);

    // Invalid zone ids are rejected with 422 and do not touch storage.
    const bad = await postForm("/api/clocks", "Mars/Olympus_Mons");
    assert.equal(bad.status, 422);
    assert.deepEqual(listZones(storage), ["Europe/Berlin", "Asia/Kolkata"]);

    // JSON body works too, since the API is shared.
    const promoted = await fetch(`${baseUrl}/api/clocks/promote`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ zone: "Asia/Kolkata" }),
    });
    assert.equal(promoted.status, 200);
    assert.deepEqual(listZones(storage), ["Asia/Kolkata", "Europe/Berlin"]);
    assert.match(await promoted.text(), /Reference clock/);

    const removed = await postForm("/api/clocks/remove", "Asia/Kolkata");
    assert.equal(removed.status, 200);
    assert.deepEqual(listZones(storage), ["Europe/Berlin"]);

    const cleared = await postForm("/api/clocks/remove", "Europe/Berlin");
    assert.match(await cleared.text(), /No clocks yet/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    storage.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("seedIfEmpty only seeds a fresh database", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chronos-seed-"));
  const storage = openStorage(dir);
  try {
    seedIfEmpty(storage);
    const seeded = listZones(storage);
    assert.ok(seeded.length > 0);
    assert.ok(seeded.includes("Asia/Tokyo"));

    removeZone(storage, seeded[0]!);
    const afterRemoval = listZones(storage);
    seedIfEmpty(storage);
    assert.deepEqual(listZones(storage), afterRemoval, "existing data is left alone");
  } finally {
    storage.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
