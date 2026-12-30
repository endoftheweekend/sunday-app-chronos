/**
 * Turns a (zone, instant) pair into everything the UI needs to draw one clock:
 * wall time, offset, sun altitude, day arc, and next solar event.
 *
 * Pure and synchronous so it can be unit-tested and reused by both the SSR
 * page and the JSON API.
 */

import {
  computeSunTimes,
  daylightProgress,
  sunAltitudeDeg,
  sunPhase,
  zoneOffsetMs,
  type DaylightProgress,
  type SunPhase,
  type SunTimes,
} from "./solar.js";
import { coordsForZone, describeZone } from "./zones.js";
import { describeOffset, flagEmoji, formatOffsetLabel } from "./webutil.js";

export interface SnapshotInput {
  zone: string;
  nowMs: number;
  label?: string | null;
}

export interface Snapshot {
  zone: string;
  label: string;
  city: string;
  country: string;
  cc: string | null;
  flag: string;
  /** Wall clock as seen in the zone. */
  time: string; // "14:07"
  seconds: string; // "09"
  hour24: number;
  meridiem: string; // "AM" | "PM"
  weekdayShort: string; // "Tue"
  weekdayLong: string; // "Tuesday"
  dateShort: string; // "Feb 4"
  dateLong: string; // "4 February 2026"
  isoDate: string; // "2026-02-04"
  offsetMinutes: number;
  offsetLabel: string; // "UTC+09:00"
  offsetDescription: string; // "9h ahead"
  abbr: string; // "JST"
  isHomeZone: boolean;
  /** Solar state. */
  altitudeDeg: number;
  phase: SunPhase;
  sunTimes: SunTimes;
  daylight: DaylightProgress;
  coordinatesApproximate: boolean;
  latDeg: number;
  lonDeg: number;
}

const WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

interface ZoneParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zoneParts(ms: number, timeZone: string): ZoneParts {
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
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour,
    minute: pick("minute"),
    second: pick("second"),
  };
}

/** Short zone abbreviation (e.g. "JST"), falling back to the offset label. */
export function zoneAbbreviation(ms: number, timeZone: string, offsetMinutes: number): string {
  try {
    const dtf = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" });
    const part = dtf.formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName");
    const value = part?.value;
    if (!value) return formatOffsetLabel(offsetMinutes);
    // ICU sometimes returns "GMT+9" style names; prefer our own offset label there.
    if (/^(GMT|UTC)[+-]/.test(value)) return formatOffsetLabel(offsetMinutes);
    return value;
  } catch {
    return formatOffsetLabel(offsetMinutes);
  }
}

export function buildSnapshot(input: SnapshotInput, homeZone?: string): Snapshot {
  const { zone, nowMs } = input;

  const p = zoneParts(nowMs, zone);
  const offsetMs = zoneOffsetMs(nowMs, zone);
  const offsetMinutes = Math.round(offsetMs / 60_000);
  const desc = describeZone(zone);
  const coords = coordsForZone(zone, nowMs, offsetMinutes);

  const sunTimes = computeSunTimes(nowMs, zone, coords.latDeg, coords.lonDeg);
  const altitudeDeg = sunAltitudeDeg(nowMs, coords.latDeg, coords.lonDeg);
  const daylight = daylightProgress(nowMs, sunTimes);

  const weekdayIndex = new Date(
    Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0),
  ).getUTCDay();

  const meridiem = p.hour < 12 ? "AM" : "PM";
  const pad = (n: number): string => String(n).padStart(2, "0");

  return {
    zone,
    label: input.label?.trim() || desc.city,
    city: desc.city,
    country: desc.country,
    cc: desc.cc,
    flag: flagEmoji(desc.cc ?? ""),
    time: `${pad(p.hour)}:${pad(p.minute)}`,
    seconds: pad(p.second),
    hour24: p.hour,
    meridiem,
    weekdayShort: WEEKDAYS_LONG[weekdayIndex]!.slice(0, 3),
    weekdayLong: WEEKDAYS_LONG[weekdayIndex]!,
    dateShort: `${MONTHS_LONG[p.month - 1]!.slice(0, 3)} ${p.day}`,
    dateLong: `${p.day} ${MONTHS_LONG[p.month - 1]!} ${p.year}`,
    isoDate: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    offsetMinutes,
    offsetLabel: formatOffsetLabel(offsetMinutes),
    offsetDescription: describeOffset(offsetMinutes),
    abbr: zoneAbbreviation(nowMs, zone, offsetMinutes),
    isHomeZone: homeZone !== undefined && zone === homeZone,
    altitudeDeg,
    phase: sunPhase(altitudeDeg),
    sunTimes,
    daylight,
    coordinatesApproximate: coords.approximate,
    latDeg: coords.latDeg,
    lonDeg: coords.lonDeg,
  };
}

/** Human phrase for "sunset in 3h 12m" style captions. */
export function describeNextEvent(snap: Snapshot): string {
  const { daylight } = snap;
  if (daylight.nextEvent === null || daylight.minutesToNextEvent === null) {
    return snap.sunTimes.polarDay ? "Midnight sun" : "Polar night";
  }
  const total = Math.max(0, Math.round(daylight.minutesToNextEvent));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const span = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  return `${daylight.nextEvent === "sunset" ? "Sunset" : "Sunrise"} in ${span}`;
}

/** Fraction of the way through the day (0 at midnight, 1 at next midnight). */
export function dayFraction(snap: Snapshot): number {
  return snap.hour24 / 24;
}
