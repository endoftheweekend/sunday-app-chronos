/**
 * Small shared helpers for URL prefixing, escaping and display formatting.
 * Kept separate from server.ts so ui.ts can import them without a cycle.
 */

export function normalizeBasePath(raw: string | undefined): string {
  if (!raw || raw === "/") return "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (trimmed === "") return "";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

/**
 * Prefix any app-local path with BASE_PATH so strip-prefix Nginx routing
 * (/apps/<name>/...) and local standalone dev (BASE_PATH="") both work.
 */
export function url(targetPath: string, basePath = normalizeBasePath(process.env.BASE_PATH)): string {
  const cleanPath = targetPath.startsWith("/") ? targetPath : `/${targetPath}`;
  return `${basePath}${cleanPath}`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function escapeAttr(value: string): string {
  return escapeHtml(value);
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? "clock" : slug.slice(0, 48);
}

/** "UTC+05:45", "UTC-03:00", "UTC" */
export function formatOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return "UTC";
  const sign = offsetMinutes < 0 ? "-" : "+";
  const total = Math.abs(offsetMinutes);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `UTC${sign}${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** "5h 45m ahead" / "2h behind" / "same as UTC" */
export function describeOffset(offsetMinutes: number): string {
  if (offsetMinutes === 0) return "same as UTC";
  const total = Math.abs(offsetMinutes);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  return `${parts.join(" ")} ${offsetMinutes > 0 ? "ahead" : "behind"}`;
}

/** Regional-indicator flag emoji for an ISO-3166 alpha-2 country code. */
export function flagEmoji(cc: string): string {
  const code = cc.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "🌐";
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
