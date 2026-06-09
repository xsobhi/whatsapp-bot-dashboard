// Locale-aware date/time formatting. Cached per (locale, opts) for cheap
// reuse.
const cache = new Map<string, Intl.DateTimeFormat>();

function fmt(locale: string, opts: Intl.DateTimeFormatOptions) {
  const key = locale + JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(localeTag(locale), opts);
    cache.set(key, f);
  }
  return f;
}

function localeTag(locale: string) {
  if (locale === "ar") return "ar-EG"; // Egyptian Arabic — widely understood, uses Eastern Arabic numerals by default
  return locale;
}

export function formatDateTime(input: string | number | Date, locale: string) {
  const d = typeof input === "string" || typeof input === "number" ? new Date(input) : input;
  return fmt(locale, { dateStyle: "medium", timeStyle: "short" }).format(d);
}

export function formatDate(input: string | number | Date, locale: string) {
  const d = typeof input === "string" || typeof input === "number" ? new Date(input) : input;
  return fmt(locale, { dateStyle: "medium" }).format(d);
}
