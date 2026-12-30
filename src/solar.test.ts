import test from "node:test";
import assert from "node:assert/strict";
import {
  computeSunTimes,
  daylightProgress,
  equationOfTimeMin,
  sunAltitudeDeg,
  sunPhase,
  zoneOffsetMs,
  GOLDEN_HOUR_ALTITUDE_DEG,
  SUNRISE_ALTITUDE_DEG,
} from "./solar.js";

/** 2026-03-20 12:00 UTC — the March equinox. */
const EQUINOX = Date.UTC(2026, 2, 20, 12, 0, 0);
/** 2026-06-21 12:00 UTC — northern summer solstice. */
const SOLSTICE = Date.UTC(2026, 5, 21, 12, 0, 0);
/** 2026-12-21 12:00 UTC — northern winter solstice. */
const WINTER = Date.UTC(2026, 11, 21, 12, 0, 0);

test("zoneOffsetMs matches DST-aware offsets", () => {
  // Tokyo never shifts.
  assert.equal(zoneOffsetMs(Date.UTC(2026, 0, 15, 3, 0, 0), "Asia/Tokyo"), 9 * 3600_000);
  // New York is EST (UTC-5) in January, EDT (UTC-4) in July.
  assert.equal(zoneOffsetMs(Date.UTC(2026, 0, 15, 3, 0, 0), "America/New_York"), -5 * 3600_000);
  assert.equal(zoneOffsetMs(Date.UTC(2026, 6, 15, 3, 0, 0), "America/New_York"), -4 * 3600_000);
  // Fractional offsets survive.
  assert.equal(zoneOffsetMs(EQUINOX, "Asia/Kolkata"), 330 * 60_000);
  assert.equal(zoneOffsetMs(EQUINOX, "Asia/Kathmandu"), 345 * 60_000);
  assert.equal(zoneOffsetMs(EQUINOX, "UTC"), 0);
});

test("equationOfTime is small but non-zero and off the extremes", () => {
  // EoT reaches roughly -14 min in February and +16 min in early November.
  const feb = equationOfTimeMin(Date.UTC(2026, 1, 11, 12, 0, 0));
  const nov = equationOfTimeMin(Date.UTC(2026, 10, 3, 12, 0, 0));
  assert.ok(feb < -12 && feb > -17, `february EoT out of range: ${feb}`);
  assert.ok(nov > 13 && nov < 18, `november EoT out of range: ${nov}`);
});

test("sun altitude at the subsolar point is near its zenith", () => {
  // At the equinox the sun is roughly overhead at the equator, local noon.
  const noon = Date.UTC(2026, 2, 20, 12, 0, 0);
  const alt = sunAltitudeDeg(noon, 0, 0);
  assert.ok(alt > 85 && alt <= 90, `equatorial equinox noon altitude: ${alt}`);
});

test("solstice declinations have the right sign", () => {
  const summerNoon = sunAltitudeDeg(SOLSTICE, 90, 0);
  const winterNoon = sunAltitudeDeg(WINTER, 90, 0);
  // North pole: 23.4 degrees up at June solstice, below the horizon in December.
  assert.ok(summerNoon > 21 && summerNoon < 25, `arctic summer altitude: ${summerNoon}`);
  assert.ok(winterNoon < -20, `arctic winter altitude: ${winterNoon}`);
});

test("computeSunTimes gives plausible sunrise/sunset for London in June", () => {
  const sun = computeSunTimes(SOLSTICE, "Europe/London", 51.51, -0.13);
  assert.equal(sun.polarDay, false);
  assert.equal(sun.polarNight, false);
  assert.ok(sun.sunriseMs !== null && sun.sunsetMs !== null);
  // London's longest day is a little over 16.6 hours.
  assert.ok(
    sun.dayLengthMin > 990 && sun.dayLengthMin < 1005,
    `london solstice day length: ${sun.dayLengthMin}`,
  );
  assert.ok(sun.sunriseMs! < sun.solarNoonMs && sun.solarNoonMs < sun.sunsetMs!);
});

test("computeSunTimes detects polar day and polar night", () => {
  const arcticSummer = computeSunTimes(SOLSTICE, "Europe/Oslo", 78.22, 15.63);
  assert.equal(arcticSummer.polarDay, true);
  assert.equal(arcticSummer.polarNight, false);
  assert.equal(arcticSummer.sunriseMs, null);

  const arcticWinter = computeSunTimes(WINTER, "Europe/Oslo", 78.22, 15.63);
  assert.equal(arcticWinter.polarNight, true);
  assert.equal(arcticWinter.polarDay, false);
  assert.equal(arcticWinter.dayLengthMin, 0);
});

test("daylightProgress is monotonic across a normal day", () => {
  const sun = computeSunTimes(EQUINOX, "Europe/London", 51.51, -0.13);
  assert.ok(sun.sunriseMs !== null && sun.sunsetMs !== null);
  const morning = daylightProgress(sun.sunriseMs!, sun);
  const midday = daylightProgress(sun.solarNoonMs, sun);
  const evening = daylightProgress(sun.sunsetMs!, sun);

  assert.ok(morning.fraction < midday.fraction);
  assert.ok(midday.fraction < evening.fraction);
  assert.equal(morning.isDaylight, true);
  assert.equal(evening.isDaylight, true);
  assert.equal(midday.nextEvent, "sunset");
  assert.equal(evening.nextEvent, "sunset");

  // Before sunrise the next event flips to sunrise.
  const preDawn = daylightProgress(sun.sunriseMs! - 3600_000, sun);
  assert.equal(preDawn.isDaylight, false);
  assert.equal(preDawn.nextEvent, "sunrise");
});

test("sunPhase maps altitude bands to labels", () => {
  assert.equal(sunPhase(30).key, "day");
  assert.equal(sunPhase(GOLDEN_HOUR_ALTITUDE_DEG).key, "day");
  assert.equal(sunPhase(2).key, "golden");
  assert.equal(sunPhase(SUNRISE_ALTITUDE_DEG - 0.5).key, "civil");
  assert.equal(sunPhase(-8).key, "nautical");
  assert.equal(sunPhase(-15).key, "astronomical");
  assert.equal(sunPhase(-30).key, "night");
});
