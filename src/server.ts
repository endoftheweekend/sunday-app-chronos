/**
 * Chronos HTTP entrypoint.
 *
 * Routes are deliberately tiny: the interesting logic lives in solar.ts,
 * snapshot.ts and store.ts. HTMX form posts return the inner HTML of
 * #clock-board so add/remove/promote never reload the page.
 */

import http from "node:http";
import path from "node:path";
import { loadConfig, type AppConfig } from "./config.js";
import { buildSnapshot, type Snapshot } from "./snapshot.js";
import { APP_CSS } from "./styles.js";
import {
  addZone,
  listZones,
  openStorage,
  promoteZone,
  removeZone,
  type StorageHandle,
} from "./store.js";
import { renderCards, renderPage } from "./ui.js";
import { defaultHomeZone, isValidTimeZone, DEFAULT_ZONES } from "./zones.js";

export { normalizeBasePath, url } from "./webutil.js";

/** Read a small request body as UTF-8, capped so nobody can stream us dry. */
function readBody(req: http.IncomingMessage, limit = 8192): Promise<string> {
  return new Promise((resolve) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        req.destroy();
        resolve("");
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", () => resolve(""));
  });
}

/** Pull `zone` out of either a form-encoded body or a JSON body. */
function extractZone(rawBody: string): string | null {
  const trimmed = rawBody.trim();
  if (trimmed === "") return null;

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { zone?: unknown };
      return typeof parsed.zone === "string" ? parsed.zone : null;
    } catch {
      return null;
    }
  }

  const params = new URLSearchParams(trimmed);
  const zone = params.get("zone");
  return zone === null ? null : zone;
}

/** Snapshots for every stored zone at a single instant. */
export function snapshotsFor(
  storage: StorageHandle,
  nowMs: number,
  homeZone: string,
): Snapshot[] {
  return listZones(storage).map((zone) => buildSnapshot({ zone, nowMs }, homeZone));
}

/** JSON shape consumed by the client resync loop. */
export function serializeClock(snap: Snapshot): Record<string, unknown> {
  return {
    zone: snap.zone,
    label: snap.label,
    city: snap.city,
    country: snap.country,
    flag: snap.flag,
    time: snap.time,
    seconds: snap.seconds,
    iso_date: snap.isoDate,
    weekday: snap.weekdayLong,
    offset_minutes: snap.offsetMinutes,
    offset_label: snap.offsetLabel,
    abbreviation: snap.abbr,
    is_home: snap.isHomeZone,
    altitude_deg: Number(snap.altitudeDeg.toFixed(3)),
    phase_key: snap.phase.key,
    phase_label: snap.phase.label,
    sunrise_ms: snap.sunTimes.sunriseMs,
    sunset_ms: snap.sunTimes.sunsetMs,
    solar_noon_ms: snap.sunTimes.solarNoonMs,
    day_length_min: Number(snap.sunTimes.dayLengthMin.toFixed(1)),
    polar_day: snap.sunTimes.polarDay,
    polar_night: snap.sunTimes.polarNight,
    daylight_fraction: Number(snap.daylight.fraction.toFixed(4)),
    is_daylight: snap.daylight.isDaylight,
    coordinates_approximate: snap.coordinatesApproximate,
    latitude: snap.latDeg,
    longitude: snap.lonDeg,
  };
}

function html(res: http.ServerResponse, body: string): void {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(body);
}

function json(res: http.ServerResponse, payload: unknown, status = 200): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

export function createAppServer(
  cfg: AppConfig,
  storage: StorageHandle,
  homeZone: string = defaultHomeZone(),
): http.Server {
  return http.createServer((req, res) => {
    void handle(req, res, cfg, storage, homeZone).catch(() => {
      if (!res.headersSent) json(res, { error: "internal_error" }, 500);
      else res.end();
    });
  });
}

async function handle(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  cfg: AppConfig,
  storage: StorageHandle,
  homeZone: string,
): Promise<void> {
  const method = req.method ?? "GET";
  const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
  const pathname = parsed.pathname;

  if (method === "GET" && pathname === "/healthz") {
    json(res, { ok: true, app: cfg.appName });
    return;
  }

  if (method === "GET" && pathname === "/app.css") {
    res.writeHead(200, {
      "content-type": "text/css; charset=utf-8",
      "cache-control": "public, max-age=300",
    });
    res.end(APP_CSS);
    return;
  }

  if (method === "GET" && (pathname === "/" || pathname === "")) {
    html(res, renderPage(cfg, snapshotsFor(storage, Date.now(), homeZone), homeZone));
    return;
  }

  if (method === "GET" && pathname === "/api/clocks") {
    const nowMs = Date.now();
    json(res, {
      ok: true,
      app: cfg.appName,
      home_zone: homeZone,
      now_ms: nowMs,
      count: listZones(storage).length,
      clocks: snapshotsFor(storage, nowMs, homeZone).map(serializeClock),
    });
    return;
  }

  if (method === "POST" && pathname === "/api/clocks") {
    const zone = extractZone(await readBody(req))?.trim() ?? "";
    if (!isValidTimeZone(zone)) {
      res.writeHead(422, { "content-type": "text/html; charset=utf-8" });
      res.end(
        renderCards(snapshotsFor(storage, Date.now(), homeZone), cfg.basePath),
      );
      return;
    }
    addZone(storage, zone);
    html(res, renderCards(snapshotsFor(storage, Date.now(), homeZone), cfg.basePath));
    return;
  }

  if (method === "POST" && pathname === "/api/clocks/remove") {
    const zone = extractZone(await readBody(req))?.trim() ?? "";
    if (zone !== "") removeZone(storage, zone);
    html(res, renderCards(snapshotsFor(storage, Date.now(), homeZone), cfg.basePath));
    return;
  }

  if (method === "POST" && pathname === "/api/clocks/promote") {
    const zone = extractZone(await readBody(req))?.trim() ?? "";
    if (zone !== "") promoteZone(storage, zone);
    html(res, renderCards(snapshotsFor(storage, Date.now(), homeZone), cfg.basePath));
    return;
  }

  json(res, { error: "not_found" }, 404);
}

/** Seed a brand-new install with a few useful clocks. */
export function seedIfEmpty(storage: StorageHandle): void {
  if (listZones(storage).length > 0) return;
  for (const zone of DEFAULT_ZONES) addZone(storage, zone);
}

function isMain(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === `file://${path.resolve(entry)}`;
}

if (isMain()) {
  const cfg = loadConfig();
  const storage = openStorage(cfg.storageDir);
  seedIfEmpty(storage);
  const homeZone = defaultHomeZone();
  const server = createAppServer(cfg, storage, homeZone);

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.stdout.write(
      JSON.stringify({ ts: new Date().toISOString(), event: "shutdown", signal }) + "\n",
    );
    const forceTimer = setTimeout(() => {
      try {
        storage.close();
      } catch {
        /* ignore */
      }
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close((err) => {
      clearTimeout(forceTimer);
      try {
        storage.close();
      } catch {
        /* ignore */
      }
      process.exit(err ? 1 : 0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  server.listen(cfg.port, "0.0.0.0", () => {
    process.stdout.write(
      JSON.stringify({
        ts: new Date().toISOString(),
        event: "started",
        app: cfg.appName,
        port: cfg.port,
        base_path: cfg.basePath,
      }) + "\n",
    );
  });
}
