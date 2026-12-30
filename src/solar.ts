/**
 * Low-precision NOAA solar ephemeris.
 *
 * Everything here is pure math on epoch milliseconds — no network calls, no
 * external API. Accuracy is ~0.01 degrees for altitude and ~1 minute for
 * sunrise/sunset, which is far more than a wall clock needs.
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const MS_PER_DAY = 86_400_000;
const MS_PER_HOUR = 3_600_000;

/** Standard refraction + solar semidiameter: the "horizon" for rise/set. */
export const SUNRISE_ALTITUDE_DEG = -0.833;
/** Sun altitude at which golden hour begins/ends. */
export const GOLDEN_HOUR_ALTITUDE_DEG = 6;

function mod360(v: number): number {
  const r = v % 360;
  return r < 0 ? r + 360 : r;
}

function norm180(v: number): number {
  return mod360(v + 180) - 180;
}

export function julianDay(ms: number): number {
  return ms / MS_PER_DAY + 2440587.5;
}

export interface SunEphemeris {
  declinationDeg: number;
  rightAscensionDeg: number;
  meanLongitudeDeg: number;
}

/** Apparent solar declination and right ascension at an instant. */
export function sunEphemeris(ms: number): SunEphemeris {
  const n = julianDay(ms) - 2451545.0;
  const meanLongitude = mod360(280.46 + 0.9856474 * n);
  const meanAnomaly = mod360(357.528 + 0.9856003 * n);
  const eclipticLongitude =
    meanLongitude +
    1.915 * Math.sin(meanAnomaly * DEG) +
    0.02 * Math.sin(2 * meanAnomaly * DEG);
  const obliquity = 23.439 - 0.0000004 * n;

  const declinationDeg =
    Math.asin(Math.sin(obliquity * DEG) * Math.sin(eclipticLongitude * DEG)) * RAD;
  const rightAscensionDeg = mod360(
    Math.atan2(
      Math.cos(obliquity * DEG) * Math.sin(eclipticLongitude * DEG),
      Math.cos(eclipticLongitude * DEG),
    ) * RAD,
  );

  return { declinationDeg, rightAscensionDeg, meanLongitudeDeg: meanLongitude };
}

/** Equation of time in minutes (apparent solar time minus mean solar time). */
export function equationOfTimeMin(ms: number): number {
  const e = sunEphemeris(ms);
  return 4 * norm180(e.meanLongitudeDeg - 0.0057183 - e.rightAscensionDeg);
}

/** Solar altitude above the horizon, in degrees, for a point on Earth. */
export function sunAltitudeDeg(ms: number, latDeg: number, lonDeg: number): number {
  const e = sunEphemeris(ms);
  const gmstDeg = mod360(
    280.46061837 + 360.98564736629 * (julianDay(ms) - 2451545.0),
  );
  const hourAngleDeg = norm180(gmstDeg + lonDeg - e.rightAscensionDeg);
  const latR = latDeg * DEG;
  const declR = e.declinationDeg * DEG;
  return (
    Math.asin(
      Math.sin(latR) * Math.sin(declR) +
        Math.cos(latR) * Math.cos(declR) * Math.cos(hourAngleDeg * DEG),
    ) * RAD
  );
}

/** Offset of a timezone from UTC at a given instant, in milliseconds. */
export function zoneOffsetMs(ms: number, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = dtf.formatToParts(new Date(ms));
  const pick = (type: string): number => {
    const found = parts.find((p) => p.type === type);
    return Number(found?.value ?? "0");
  };
  const hour = pick("hour") === 24 ? 0 : pick("hour");
  const asUtc = Date.UTC(
    pick("year"),
    pick("month") - 1,
    pick("day"),
    hour,
    pick("minute"),
    pick("second"),
  );
  return asUtc - (ms - (ms % 1000));
}

export interface LocalDateParts {
  year: number;
  month: number;
  day: number;
}

/** Calendar date as seen in a timezone. */
export function localDateParts(ms: number, timeZone: string): LocalDateParts {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = dtf.formatToParts(new Date(ms));
  const pick = (type: string): number => {
    const found = parts.find((p) => p.type === type);
    return Number(found?.value ?? "0");
  };
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

/** The UTC instant closest to local 12:00 on a given local calendar date. */
export function localNoonUtc(parts: LocalDateParts, timeZone: string): number {
  const base = Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0);
  let guess = base;
  for (let i = 0; i < 2; i += 1) {
    guess = base - zoneOffsetMs(guess, timeZone);
  }
  return guess;
}

/** Solar noon (apparent) nearest to an anchor instant, for a longitude. */
export function solarNoonNear(anchorMs: number, lonDeg: number): number {
  let t = anchorMs;
  for (let i = 0; i < 4; i += 1) {
    const eot = equationOfTimeMin(t);
    // Apparent solar time = UTC + lon/15 + EoT/60 (hours). Solve for 12:00.
    const targetHours = 12 - lonDeg / 15 - eot / 60;
    const anchorHours = t / MS_PER_HOUR;
    const dayIndex = Math.round((anchorHours - targetHours) / 24);
    t = (24 * dayIndex + targetHours) * MS_PER_HOUR;
  }
  return t;
}

export interface SunTimes {
  /** Epoch ms of sunrise, or null during polar day/night. */
  sunriseMs: number | null;
  sunsetMs: number | null;
  solarNoonMs: number;
  dayLengthMin: number;
  polarDay: boolean;
  polarNight: boolean;
}

/** Sunrise/sunset for the local calendar day containing `nowMs`. */
export function computeSunTimes(
  nowMs: number,
  timeZone: string,
  latDeg: number,
  lonDeg: number,
): SunTimes {
  const dateParts = localDateParts(nowMs, timeZone);
  const noonMs = solarNoonNear(localNoonUtc(dateParts, timeZone), lonDeg);
  const e = sunEphemeris(noonMs);

  const latR = latDeg * DEG;
  const declR = e.declinationDeg * DEG;
  const denominator = Math.cos(latR) * Math.cos(declR);
  const numerator = Math.sin(SUNRISE_ALTITUDE_DEG * DEG) - Math.sin(latR) * Math.sin(declR);

  if (Math.abs(denominator) < 1e-9) {
    // Exactly at a pole: the sun's altitude barely changes all day.
    const altitude = sunAltitudeDeg(noonMs, latDeg, lonDeg);
    return {
      sunriseMs: null,
      sunsetMs: null,
      solarNoonMs: noonMs,
      dayLengthMin: altitude > SUNRISE_ALTITUDE_DEG ? 1440 : 0,
      polarDay: altitude > SUNRISE_ALTITUDE_DEG,
      polarNight: altitude <= SUNRISE_ALTITUDE_DEG,
    };
  }

  const cosHourAngle = numerator / denominator;

  if (cosHourAngle >= 1) {
    return {
      sunriseMs: null,
      sunsetMs: null,
      solarNoonMs: noonMs,
      dayLengthMin: 0,
      polarDay: false,
      polarNight: true,
    };
  }

  if (cosHourAngle <= -1) {
    return {
      sunriseMs: null,
      sunsetMs: null,
      solarNoonMs: noonMs,
      dayLengthMin: 1440,
      polarDay: true,
      polarNight: false,
    };
  }

  const hourAngleDeg = Math.acos(cosHourAngle) * RAD;
  const halfDayMs = 4 * hourAngleDeg * 60_000;
  return {
    sunriseMs: noonMs - halfDayMs,
    sunsetMs: noonMs + halfDayMs,
    solarNoonMs: noonMs,
    dayLengthMin: 8 * hourAngleDeg,
    polarDay: false,
    polarNight: false,
  };
}

export type SunPhaseKey =
  | "day"
  | "golden"
  | "civil"
  | "nautical"
  | "astronomical"
  | "night";

export interface SunPhase {
  key: SunPhaseKey;
  label: string;
}

/** Human label for the current lighting condition. */
export function sunPhase(altitudeDeg: number): SunPhase {
  if (altitudeDeg >= GOLDEN_HOUR_ALTITUDE_DEG) return { key: "day", label: "Daylight" };
  if (altitudeDeg > SUNRISE_ALTITUDE_DEG) return { key: "golden", label: "Golden hour" };
  if (altitudeDeg > -6) return { key: "civil", label: "Civil twilight" };
  if (altitudeDeg > -12) return { key: "nautical", label: "Nautical twilight" };
  if (altitudeDeg > -18) return { key: "astronomical", label: "Astronomical twilight" };
  return { key: "night", label: "Night" };
}

export interface DaylightProgress {
  /** 0 at sunrise, 1 at sunset; clamped to [-0.35, 1.35] so nights keep motion. */
  fraction: number;
  /** True while the sun is above the horizon. */
  isDaylight: boolean;
  /** Minutes until the next sunrise or sunset, or null during polar states. */
  minutesToNextEvent: number | null;
  nextEvent: "sunrise" | "sunset" | null;
}

export function daylightProgress(nowMs: number, sun: SunTimes): DaylightProgress {
  if (sun.sunriseMs === null || sun.sunsetMs === null) {
    return {
      fraction: sun.polarDay ? 0.5 : -0.2,
      isDaylight: sun.polarDay,
      minutesToNextEvent: null,
      nextEvent: null,
    };
  }

  const span = sun.sunsetMs - sun.sunriseMs;
  const raw = span > 0 ? (nowMs - sun.sunriseMs) / span : 0.5;
  const clamped = Math.min(1.35, Math.max(-0.35, raw));
  const isDaylight = nowMs >= sun.sunriseMs && nowMs <= sun.sunsetMs;

  const nextEvent: "sunrise" | "sunset" = isDaylight ? "sunset" : "sunrise";
  const nextMs = isDaylight ? sun.sunsetMs : sun.sunriseMs;
  const minutesToNextEvent = (nextMs - nowMs) / 60_000;

  return { fraction: clamped, isDaylight, minutesToNextEvent, nextEvent };
}
