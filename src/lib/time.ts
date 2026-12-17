const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let fmt = partsCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    partsCache.set(timeZone, fmt);
  }
  return fmt;
}

export type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const raw: Record<string, string> = {};
  for (const part of formatter(timeZone).formatToParts(date)) {
    if (part.type !== "literal") raw[part.type] = part.value;
  }
  return {
    year: Number(raw.year),
    month: Number(raw.month),
    day: Number(raw.day),
    // Intl emits "24" for midnight in the h23-vs-h24 edge case.
    hour: Number(raw.hour) % 24,
    minute: Number(raw.minute),
    second: Number(raw.second),
  };
}

/** Offset of `timeZone` from UTC, in milliseconds, at the given instant. */
function offsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - date.getTime();
}

/** Turn a local wall-clock time in `timeZone` into a real instant. */
export function zonedTimeToInstant(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = offsetMs(new Date(guess), timeZone);
  const candidate = guess - first;
  const second = offsetMs(new Date(candidate), timeZone);
  // DST transitions shift the offset between the guess and the real instant.
  return new Date(second === first ? candidate : guess - second);
}

export function localDateKey(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** 0 = Sunday … 6 = Saturday, in the given IANA timezone. */
export function weekdayIndex(date: Date, timeZone: string): number {
  const short = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(date);
  return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[short] ?? 0;
}

/**
 * One-off calendar days that should use the weekend playlist mix (no afternoon;
 * morning gets weekendsOnly slots). Cleared after these dates pass.
 */
const EXTRA_WEEKEND_DATES = new Set(["2026-12-17", "2026-12-18"]);

export function isWeekend(date: Date, timeZone: string): boolean {
  const day = weekdayIndex(date, timeZone);
  if (day === 0 || day === 6) return true;
  return EXTRA_WEEKEND_DATES.has(localDateKey(date, timeZone));
}

/** Whether a routine or slot runs on this calendar day in the given timezone. */
export function runsOnDay(
  schedule: {
    weekdaysOnly?: boolean;
    weekendsOnly?: boolean;
    activeFrom?: string;
    activeUntil?: string;
  },
  timeZone: string,
  now: Date = new Date(),
): boolean {
  const weekend = isWeekend(now, timeZone);
  if (schedule.weekdaysOnly && weekend) return false;
  if (schedule.weekendsOnly && !weekend) return false;
  const today = localDateKey(now, timeZone);
  if (schedule.activeFrom) {
    const from = schedule.activeFrom.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(from) && today < from) return false;
  }
  if (schedule.activeUntil) {
    const until = schedule.activeUntil.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(until) && today > until) return false;
  }
  return true;
}

/** True when at least one slot would be considered today (after weekday/date filters). */
export function hasActiveSlotsToday(
  routine: {
    items: {
      weekdaysOnly?: boolean;
      weekendsOnly?: boolean;
      activeFrom?: string;
      activeUntil?: string;
    }[];
    timezone: string;
  },
  now: Date = new Date(),
): boolean {
  return routine.items.some((item) => runsOnDay(item, routine.timezone, now));
}

export function itemScheduleLabel(item: {
  weekdaysOnly?: boolean;
  weekendsOnly?: boolean;
  activeFrom?: string;
  activeUntil?: string;
}): "Mon–Fri" | "Sat–Sun" | null {
  if (item.weekendsOnly) return "Sat–Sun";
  if (item.weekdaysOnly) return "Mon–Fri";
  return null;
}

export function routineScheduleSummary(routine: {
  runAt: string;
  timezone: string;
  weekdaysOnly?: boolean;
}): string {
  const place = routine.timezone.split("/").pop()?.replace(/_/g, " ") ?? routine.timezone;
  const when = routine.weekdaysOnly ? `Weekdays at ${routine.runAt}` : `Every day at ${routine.runAt}`;
  return `${when} · ${place}`;
}

export function parseHhMm(value: string): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return { hour: 7, minute: 0 };
  return {
    hour: Math.min(23, Math.max(0, Number(match[1]))),
    minute: Math.min(59, Math.max(0, Number(match[2]))),
  };
}

/** The next instant at which `runAt` occurs in `timeZone`, strictly after `from`. */
export function nextOccurrence(runAt: string, timeZone: string, from: Date = new Date()): Date {
  const { hour, minute } = parseHhMm(runAt);
  const today = zonedParts(from, timeZone);
  const todayRun = zonedTimeToInstant(timeZone, today.year, today.month, today.day, hour, minute);
  if (todayRun.getTime() > from.getTime()) return todayRun;
  const tomorrow = new Date(from.getTime() + 24 * 60 * 60 * 1000);
  const t = zonedParts(tomorrow, timeZone);
  return zonedTimeToInstant(timeZone, t.year, t.month, t.day, hour, minute);
}

/**
 * The most recent instant at which `runAt` occurred in `timeZone`, at or before
 * `from`. Used to decide whether today's run has already happened.
 */
export function lastOccurrence(runAt: string, timeZone: string, from: Date = new Date()): Date {
  const { hour, minute } = parseHhMm(runAt);
  const today = zonedParts(from, timeZone);
  const todayRun = zonedTimeToInstant(timeZone, today.year, today.month, today.day, hour, minute);
  if (todayRun.getTime() <= from.getTime()) return todayRun;
  const yesterday = new Date(from.getTime() - 24 * 60 * 60 * 1000);
  const y = zonedParts(yesterday, timeZone);
  return zonedTimeToInstant(timeZone, y.year, y.month, y.day, hour, minute);
}

const LONG_DATE_CACHE = new Map<string, Intl.DateTimeFormat>();

export function formatLongDate(date: Date, timeZone: string, locale = "pt-BR"): string {
  const key = `${timeZone}|${locale}`;
  let fmt = LONG_DATE_CACHE.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    LONG_DATE_CACHE.set(key, fmt);
  }
  return fmt.format(date);
}

export function formatRelative(iso: string | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "never";
  const diff = then - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400_000],
    ["hour", 3_600_000],
    ["minute", 60_000],
  ];
  for (const [unit, ms] of units) {
    if (abs >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return diff >= 0 ? "in a moment" : "just now";
}

export const COMMON_TIMEZONES = [
  "America/Sao_Paulo",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Mexico_City",
  "America/Bogota",
  "America/Buenos_Aires",
  "Europe/Lisbon",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Rome",
  "Europe/Warsaw",
  "Africa/Lagos",
  "Asia/Manila",
  "Asia/Kolkata",
  "Australia/Sydney",
  "UTC",
];
