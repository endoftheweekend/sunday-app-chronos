import test from "node:test";
import assert from "node:assert/strict";
import { buildSnapshot, dayFraction, describeNextEvent } from "./snapshot.js";
import { coordsForZone, describeZone, isValidTimeZone } from "./zones.js";

/**
 * Solar math itself is covered in solar.test.ts. Everything here is about how
 * snapshot.ts assembles that math into a renderable card.
 */

test("buildSnapshot renders wall clock, offset and sun state together", () => {
  const nowMs = Date.UTC(2026, 0, 15, 3, 30, 9);
  const snap = buildSnapshot({ zone: "Asia/Tokyo", nowMs }, "Asia/Tokyo");

  assert.equal(snap.time, "12:30");
  assert.equal(snap.seconds, "09");
  assert.equal(snap.hour24, 12);
  assert.equal(snap.meridiem, "PM");
  assert.equal(snap.isoDate, "2026-01-15");
  assert.equal(snap.weekdayLong, "Thursday");
  assert.equal(snap.weekdayShort, "Thu");
  assert.equal(snap.dateShort, "Jan 15");
  assert.equal(snap.offsetMinutes, 540);
  assert.equal(snap.offsetLabel, "UTC+09:00");
  assert.equal(snap.offsetDescription, "9h ahead");
  assert.equal(snap.isHomeZone, true);
  assert.equal(snap.coordinatesApproximate, false);
  assert.equal(snap.flag, "🇯🇵");
  // Midday in Tokyo: the sun is up.
  assert.ok(snap.altitudeDeg > 20, `expected daylight, got ${snap.altitudeDeg}`);
  assert.equal(snap.phase.key, "day");
  assert.match(describeNextEvent(snap), /^Sunset in /);
});

test("buildSnapshot never marks a zone as home unless it matches", () => {
  const nowMs = Date.UTC(2026, 0, 15, 12, 0, 0);
  const other = buildSnapshot({ zone: "Europe/Paris", nowMs }, "Asia/Tokyo");
  assert.equal(other.isHomeZone, false);

  // With no home zone configured nothing is pinned.
  const unset = buildSnapshot({ zone: "Europe/Paris", nowMs });
  assert.equal(unset.isHomeZone, false);
});

test("buildSnapshot falls back to an approximate location for unknown zones", () => {
  const nowMs = Date.UTC(2026, 0, 15, 12, 0, 0);
  const snap = buildSnapshot({ zone: "Antarctica/Troll", nowMs });
  assert.equal(snap.coordinatesApproximate, true);
  assert.equal(snap.zone, "Antarctica/Troll");
  assert.equal(snap.label, "Troll");
  assert.equal(snap.cc, null);
  assert.equal(snap.flag, "🌐");
  // Still produces a coherent clock even with estimated coordinates.
  assert.match(snap.time, /^\d{2}:\d{2}$/);
  assert.ok(Number.isFinite(snap.altitudeDeg));
  assert.ok(snap.daylight.fraction >= -0.35 && snap.daylight.fraction <= 1.35);
});

test("buildSnapshot honours an explicit label", () => {
  const snap = buildSnapshot({
    zone: "Europe/Lisbon",
    nowMs: Date.UTC(2026, 3, 1, 9, 0, 0),
    label: "  Home office  ",
  });
  assert.equal(snap.label, "Home office");
  assert.equal(snap.city, "Lisbon");
  assert.equal(snap.zone, "Europe/Lisbon");
});

test("custom labels are escaped-safe at the data layer", () => {
  const snap = buildSnapshot({
    zone: "UTC",
    nowMs: Date.UTC(2026, 0, 1, 0, 0, 0),
    label: "<script>alert(1)</script>",
  });
  // The layer stores raw text; escaping happens at render time in ui.ts.
  assert.equal(snap.label, "<script>alert(1)</script>");
});

test("describeNextEvent reports polar states instead of inventing a countdown", () => {
  const midsummer = Date.UTC(2026, 5, 21, 12, 0, 0);
  const snap = buildSnapshot({ zone: "Europe/Oslo", nowMs: midsummer });
  // Europe/Oslo is NOT a catalog zone, so buildSnapshot uses the approximate
  // coordinates and this is an ordinary day with a real countdown.
  assert.equal(snap.coordinatesApproximate, true);
  assert.equal(snap.sunTimes.polarDay, false);
  assert.match(describeNextEvent(snap), /^(Sunset|Sunrise) in /);

  // Polar states have no countdown to give, so the phrase names the state.
  const polar = {
    ...snap,
    sunTimes: { ...snap.sunTimes, sunriseMs: null, sunsetMs: null, polarDay: true },
    daylight: { ...snap.daylight, nextEvent: null, minutesToNextEvent: null },
  };
  assert.equal(describeNextEvent(polar), "Midnight sun");

  const dark = {
    ...polar,
    sunTimes: { ...polar.sunTimes, polarDay: false, polarNight: true },
  };
  assert.equal(describeNextEvent(dark), "Polar night");
});

test("dayFraction tracks the local hour", () => {
  const snap = buildSnapshot({ zone: "UTC", nowMs: Date.UTC(2026, 0, 1, 6, 0, 0) });
  assert.equal(snap.hour24, 6);
  assert.ok(Math.abs(dayFraction(snap) - 0.25) < 1e-9);
});

test("zone helpers validate ids and resolve catalog metadata", () => {
  assert.equal(isValidTimeZone("Asia/Tokyo"), true);
  assert.equal(isValidTimeZone("Mars/Olympus_Mons"), false);
  assert.equal(isValidTimeZone(""), false);
  assert.equal(isValidTimeZone("x".repeat(200)), false);

  const known = describeZone("America/New_York");
  assert.equal(known.city, "New York");
  assert.equal(known.cc, "US");

  const unknown = describeZone("America/Somewhere_New");
  assert.equal(unknown.city, "Somewhere New");
  assert.equal(unknown.cc, null);

  assert.equal(coordsForZone("Europe/Paris", 0, 60).approximate, false);
  const approx = coordsForZone("Unknown/Zone", 0, 120);
  assert.equal(approx.approximate, true);
  assert.equal(approx.lonDeg, 30);
});