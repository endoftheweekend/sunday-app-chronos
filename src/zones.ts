/**
 * Curated timezone catalog.
 *
 * Every entry carries a representative latitude/longitude so the sun math has
 * something to work with. Zones the user adds that are not in this catalog fall
 * back to a coarse estimate derived from their current UTC offset.
 */

export interface ZoneInfo {
  id: string;
  city: string;
  country: string;
  cc: string;
  latDeg: number;
  lonDeg: number;
}

export const ZONE_CATALOG: readonly ZoneInfo[] = [
  { id: "Pacific/Kiritimati", city: "Kiritimati", country: "Kiribati", cc: "KI", latDeg: 1.87, lonDeg: -157.4 },
  { id: "Pacific/Apia", city: "Apia", country: "Samoa", cc: "WS", latDeg: -13.83, lonDeg: -171.77 },
  { id: "Pacific/Honolulu", city: "Honolulu", country: "United States", cc: "US", latDeg: 21.31, lonDeg: -157.86 },
  { id: "America/Anchorage", city: "Anchorage", country: "United States", cc: "US", latDeg: 61.22, lonDeg: -149.9 },
  { id: "America/Vancouver", city: "Vancouver", country: "Canada", cc: "CA", latDeg: 49.28, lonDeg: -123.12 },
  { id: "America/Los_Angeles", city: "San Francisco", country: "United States", cc: "US", latDeg: 37.77, lonDeg: -122.42 },
  { id: "America/Phoenix", city: "Phoenix", country: "United States", cc: "US", latDeg: 33.45, lonDeg: -112.07 },
  { id: "America/Denver", city: "Denver", country: "United States", cc: "US", latDeg: 39.74, lonDeg: -104.99 },
  { id: "America/Chicago", city: "Chicago", country: "United States", cc: "US", latDeg: 41.88, lonDeg: -87.63 },
  { id: "America/Mexico_City", city: "Mexico City", country: "Mexico", cc: "MX", latDeg: 19.43, lonDeg: -99.13 },
  { id: "America/Toronto", city: "Toronto", country: "Canada", cc: "CA", latDeg: 43.65, lonDeg: -79.38 },
  { id: "America/New_York", city: "New York", country: "United States", cc: "US", latDeg: 40.71, lonDeg: -74.01 },
  { id: "America/Bogota", city: "Bogotá", country: "Colombia", cc: "CO", latDeg: 4.71, lonDeg: -74.07 },
  { id: "America/Halifax", city: "Halifax", country: "Canada", cc: "CA", latDeg: 44.65, lonDeg: -63.58 },
  { id: "America/Sao_Paulo", city: "São Paulo", country: "Brazil", cc: "BR", latDeg: -23.55, lonDeg: -46.63 },
  { id: "America/Argentina/Buenos_Aires", city: "Buenos Aires", country: "Argentina", cc: "AR", latDeg: -34.6, lonDeg: -58.38 },
  { id: "Atlantic/Reykjavik", city: "Reykjavík", country: "Iceland", cc: "IS", latDeg: 64.15, lonDeg: -21.94 },
  { id: "Europe/Lisbon", city: "Lisbon", country: "Portugal", cc: "PT", latDeg: 38.72, lonDeg: -9.14 },
  { id: "Europe/Dublin", city: "Dublin", country: "Ireland", cc: "IE", latDeg: 53.35, lonDeg: -6.26 },
  { id: "Europe/London", city: "London", country: "United Kingdom", cc: "GB", latDeg: 51.51, lonDeg: -0.13 },
  { id: "Europe/Madrid", city: "Madrid", country: "Spain", cc: "ES", latDeg: 40.42, lonDeg: -3.7 },
  { id: "Europe/Paris", city: "Paris", country: "France", cc: "FR", latDeg: 48.86, lonDeg: 2.35 },
  { id: "Europe/Amsterdam", city: "Amsterdam", country: "Netherlands", cc: "NL", latDeg: 52.37, lonDeg: 4.9 },
  { id: "Europe/Berlin", city: "Berlin", country: "Germany", cc: "DE", latDeg: 52.52, lonDeg: 13.4 },
  { id: "Europe/Zurich", city: "Zürich", country: "Switzerland", cc: "CH", latDeg: 47.38, lonDeg: 8.54 },
  { id: "Europe/Rome", city: "Rome", country: "Italy", cc: "IT", latDeg: 41.9, lonDeg: 12.5 },
  { id: "Europe/Stockholm", city: "Stockholm", country: "Sweden", cc: "SE", latDeg: 59.33, lonDeg: 18.07 },
  { id: "Europe/Warsaw", city: "Warsaw", country: "Poland", cc: "PL", latDeg: 52.23, lonDeg: 21.01 },
  { id: "Europe/Athens", city: "Athens", country: "Greece", cc: "GR", latDeg: 37.98, lonDeg: 23.73 },
  { id: "Europe/Helsinki", city: "Helsinki", country: "Finland", cc: "FI", latDeg: 60.17, lonDeg: 24.94 },
  { id: "Europe/Kyiv", city: "Kyiv", country: "Ukraine", cc: "UA", latDeg: 50.45, lonDeg: 30.52 },
  { id: "Europe/Istanbul", city: "Istanbul", country: "Türkiye", cc: "TR", latDeg: 41.01, lonDeg: 28.98 },
  { id: "Africa/Casablanca", city: "Casablanca", country: "Morocco", cc: "MA", latDeg: 33.57, lonDeg: -7.59 },
  { id: "Africa/Lagos", city: "Lagos", country: "Nigeria", cc: "NG", latDeg: 6.52, lonDeg: 3.38 },
  { id: "Africa/Cairo", city: "Cairo", country: "Egypt", cc: "EG", latDeg: 30.04, lonDeg: 31.24 },
  { id: "Africa/Johannesburg", city: "Johannesburg", country: "South Africa", cc: "ZA", latDeg: -26.2, lonDeg: 28.05 },
  { id: "Africa/Nairobi", city: "Nairobi", country: "Kenya", cc: "KE", latDeg: -1.29, lonDeg: 36.82 },
  { id: "Asia/Jerusalem", city: "Jerusalem", country: "Israel", cc: "IL", latDeg: 31.78, lonDeg: 35.22 },
  { id: "Europe/Moscow", city: "Moscow", country: "Russia", cc: "RU", latDeg: 55.76, lonDeg: 37.62 },
  { id: "Asia/Dubai", city: "Dubai", country: "United Arab Emirates", cc: "AE", latDeg: 25.2, lonDeg: 55.27 },
  { id: "Asia/Tehran", city: "Tehran", country: "Iran", cc: "IR", latDeg: 35.69, lonDeg: 51.39 },
  { id: "Asia/Karachi", city: "Karachi", country: "Pakistan", cc: "PK", latDeg: 24.86, lonDeg: 67.01 },
  { id: "Asia/Kolkata", city: "Mumbai", country: "India", cc: "IN", latDeg: 19.08, lonDeg: 72.88 },
  { id: "Asia/Kathmandu", city: "Kathmandu", country: "Nepal", cc: "NP", latDeg: 27.72, lonDeg: 85.32 },
  { id: "Asia/Dhaka", city: "Dhaka", country: "Bangladesh", cc: "BD", latDeg: 23.81, lonDeg: 90.41 },
  { id: "Asia/Bangkok", city: "Bangkok", country: "Thailand", cc: "TH", latDeg: 13.76, lonDeg: 100.5 },
  { id: "Asia/Jakarta", city: "Jakarta", country: "Indonesia", cc: "ID", latDeg: -6.21, lonDeg: 106.85 },
  { id: "Asia/Singapore", city: "Singapore", country: "Singapore", cc: "SG", latDeg: 1.35, lonDeg: 103.82 },
  { id: "Asia/Hong_Kong", city: "Hong Kong", country: "Hong Kong", cc: "HK", latDeg: 22.32, lonDeg: 114.17 },
  { id: "Asia/Shanghai", city: "Shanghai", country: "China", cc: "CN", latDeg: 31.23, lonDeg: 121.47 },
  { id: "Asia/Taipei", city: "Taipei", country: "Taiwan", cc: "TW", latDeg: 25.03, lonDeg: 121.57 },
  { id: "Asia/Manila", city: "Manila", country: "Philippines", cc: "PH", latDeg: 14.6, lonDeg: 120.98 },
  { id: "Asia/Seoul", city: "Seoul", country: "South Korea", cc: "KR", latDeg: 37.57, lonDeg: 126.98 },
  { id: "Asia/Tokyo", city: "Tokyo", country: "Japan", cc: "JP", latDeg: 35.68, lonDeg: 139.69 },
  { id: "Australia/Perth", city: "Perth", country: "Australia", cc: "AU", latDeg: -31.95, lonDeg: 115.86 },
  { id: "Australia/Adelaide", city: "Adelaide", country: "Australia", cc: "AU", latDeg: -34.93, lonDeg: 138.6 },
  { id: "Australia/Brisbane", city: "Brisbane", country: "Australia", cc: "AU", latDeg: -27.47, lonDeg: 153.03 },
  { id: "Australia/Sydney", city: "Sydney", country: "Australia", cc: "AU", latDeg: -33.87, lonDeg: 151.21 },
  { id: "Pacific/Auckland", city: "Auckland", country: "New Zealand", cc: "NZ", latDeg: -36.85, lonDeg: 174.76 },
  { id: "Pacific/Chatham", city: "Chatham Islands", country: "New Zealand", cc: "NZ", latDeg: -43.95, lonDeg: -176.55 },
  { id: "UTC", city: "UTC", country: "Coordinated Universal Time", cc: "UN", latDeg: 51.48, lonDeg: 0 },
];

const BY_ID = new Map(ZONE_CATALOG.map((z) => [z.id, z]));

/** True when `tz` is accepted by the runtime's ICU data. */
export function isValidTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function titleCase(segment: string): string {
  const words = segment.replaceAll("_", " ").split(" ");
  return words
    .map((w) => (w.length ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Best-effort city label for a zone id, used when it is not in the catalog. */
export function cityFromZoneId(id: string): string {
  const parts = id.split("/");
  const last = parts[parts.length - 1] ?? id;
  return titleCase(last);
}

/**
 * Coordinates for sun math. Catalog entries are exact; anything else gets a
 * coarse prime-meridian estimate from its current UTC offset, and the UI flags
 * that approximation honestly.
 */
export function coordsForZone(
  id: string,
  nowMs: number,
  offsetMinutes: number,
): { latDeg: number; lonDeg: number; approximate: boolean } {
  const known = BY_ID.get(id);
  if (known) return { latDeg: known.latDeg, lonDeg: known.lonDeg, approximate: false };
  void nowMs;
  return { latDeg: 20, lonDeg: (offsetMinutes / 60) * 15, approximate: true };
}

export function describeZone(id: string): { city: string; country: string; cc: string | null } {
  const known = BY_ID.get(id);
  if (known) return { city: known.city, country: known.country, cc: known.cc };
  const parts = id.split("/");
  const region = parts.length > 1 ? titleCase(parts[0]!) : "";
  return { city: cityFromZoneId(id), country: region || "Custom zone", cc: null };
}

/** Default clocks for a brand-new install. */
export const DEFAULT_ZONES: readonly string[] = [
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Asia/Tokyo",
];

/** The browser's own zone, resolved once at startup for the "here" pin. */
export function defaultHomeZone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return tz && isValidTimeZone(tz) ? tz : "UTC";
}
