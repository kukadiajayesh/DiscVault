/**
 * Display preferences the formatters follow (§8 screen 9). Set by `PreferencesProvider`; plain module
 * state so these stay simple functions callable anywhere, not hooks.
 */
let sizeUnits: "decimal" | "binary" = "decimal";
let dateFormat: "iso" | "us" | "long" = "iso";

export function setFormatPreferences(prefs: { sizeUnits: "decimal" | "binary"; dateFormat: "iso" | "us" | "long" }): void {
  sizeUnits = prefs.sizeUnits;
  dateFormat = prefs.dateFormat;
}

/** Source sizes are stored in KB (§7, i.e. KiB). Shown in decimal (MB) or binary (MiB-sized, "MB") units per preference. */
export function formatSizeKb(kb: number | null | undefined): string {
  if (kb == null || !Number.isFinite(kb)) return "—";
  const base = sizeUnits === "binary" ? 1024 : 1000;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = Math.max(0, kb) * 1024;
  let unit = 0;
  while (value >= base && unit < units.length - 1) {
    value /= base;
    unit++;
  }
  let digits = unit === 0 ? 0 : value < 10 ? 1 : 0;
  // Rounding can reach the next unit (e.g. 1023.7 KB -> "1024 KB"): promote instead.
  if (Number(value.toFixed(digits)) >= base && unit < units.length - 1) {
    value /= base;
    unit++;
    digits = 1;
  }
  return `${value.toFixed(digits)} ${units[unit]}`;
}

/** A bare "YYYY-MM-DD" is a calendar date, not UTC midnight — never shift it into the previous day. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Unknown date";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown date";
  const timeZone = DATE_ONLY.test(iso) ? "UTC" : undefined;
  if (dateFormat === "iso") {
    const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(d);
    return parts; // en-CA formats as YYYY-MM-DD
  }
  if (dateFormat === "us") return d.toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone });
}

export function formatCount(n: number): string {
  return n.toLocaleString();
}

export function initials(name: string | null | undefined, email: string): string {
  const source = name?.trim() || email;
  const [first, second] = source.split(/\s+/).filter(Boolean);
  if (first && second) return `${first[0]}${second[0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
