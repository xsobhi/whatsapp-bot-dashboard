// Tiny helpers for converting between cron and a friendly daily time.
// The schedule editor uses these to show a time picker by default, with a
// fallback to raw cron editing when the user has a non-daily pattern.

export type ScheduleTime = { hour: number; minute: number };

const DAILY_CRON = /^(\d+) (\d+) \* \* \*$/;

export function cronToTime(cron: string): ScheduleTime | null {
  const m = DAILY_CRON.exec(cron.trim());
  if (!m) return null;
  const minute = Number(m[1]);
  const hour = Number(m[2]);
  if (
    Number.isNaN(minute) ||
    Number.isNaN(hour) ||
    hour < 0 || hour > 23 ||
    minute < 0 || minute > 59
  ) return null;
  return { hour, minute };
}

export function timeToCron({ hour, minute }: ScheduleTime): string {
  return `${minute} ${hour} * * *`;
}

export function formatTime({ hour, minute }: ScheduleTime, locale = "en"): string {
  // 24h padded; locale doesn't change this for now (operators read cron-ish).
  void locale;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function parseTimeInput(input: string): ScheduleTime | null {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(input.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

// All crons in this list look like a simple daily HH:MM time.
export function allSimple(crons: string[]): boolean {
  if (crons.length === 0) return true;
  return crons.every((c) => cronToTime(c) !== null);
}
