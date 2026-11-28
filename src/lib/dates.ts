export const PACIFIC = "America/Los_Angeles";

export type Ymd = { year: number; month: number; day: number };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function partsOf(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(read("year")),
    month: Number(read("month")),
    day: Number(read("day")),
    hour: Number(read("hour")),
    minute: Number(read("minute")),
    weekday: read("weekday"),
  };
}

export function ymdKey(value: Ymd): string {
  const month = String(value.month).padStart(2, "0");
  const day = String(value.day).padStart(2, "0");
  return `${value.year}-${month}-${day}`;
}

export function parseYmd(value: string): Ymd {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
}

export function pacificYmd(date: Date): string {
  const parts = partsOf(date);
  return ymdKey(parts);
}

/** A Pacific wall-clock time as a UTC Date. */
export function pacificTime(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour + 8, minute));
  const actual = partsOf(guess);
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  const seen = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute);
  return new Date(guess.getTime() + (wanted - seen));
}

export function addCalendarDays(ymd: string, days: number): string {
  const { year, month, day } = parseYmd(ymd);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return ymdKey({
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  });
}

export function weekdayOf(ymd: string): string {
  const { year, month, day } = parseYmd(ymd);
  return partsOf(pacificTime(year, month, day, 12, 0)).weekday;
}

export function isHoliday(ymd: string): boolean {
  const { month, day } = parseYmd(ymd);
  return month === 12 && day === 25;
}

export function isBusinessDay(ymd: string): boolean {
  const weekday = weekdayOf(ymd);
  if (weekday === "Sat" || weekday === "Sun") return false;
  return !isHoliday(ymd);
}

export function addBusinessDays(ymd: string, days: number): string {
  let cursor = ymd;
  let remaining = days;
  while (remaining > 0) {
    cursor = addCalendarDays(cursor, 1);
    if (isBusinessDay(cursor)) remaining -= 1;
  }
  return cursor;
}

export function nextBusinessDay(ymd: string): string {
  return addBusinessDays(ymd, 1);
}

export function calendarDaysBetween(earlier: string, later: string): number {
  const start = parseYmd(earlier);
  const end = parseYmd(later);
  const a = Date.UTC(start.year, start.month - 1, start.day);
  const b = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((b - a) / 86_400_000);
}

export function formatMonthDay(ymd: string): string {
  const { year, month, day } = parseYmd(ymd);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC,
    month: "short",
    day: "numeric",
  }).format(pacificTime(year, month, day, 12));
}

export function formatWeekdayMonthDay(ymd: string): string {
  const { year, month, day } = parseYmd(ymd);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(pacificTime(year, month, day, 12));
}

export function formatCancelDeadline(date: Date): string {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
  return formatted.replace(" AM", " AM").replace(",", ",");
}

/** 9:00 AM PT on the next Pacific business day after `from`. */
export function productionStart(from: Date): Date {
  const startDay = nextBusinessDay(pacificYmd(from));
  const { year, month, day } = parseYmd(startDay);
  return pacificTime(year, month, day, 9, 0);
}

export function morningOf(ymd: string, hour = 8): Date {
  const { year, month, day } = parseYmd(ymd);
  return pacificTime(year, month, day, hour, 0);
}

export const STANDARD_CUTOFF = pacificTime(2026, 12, 10, 12, 0);
export const EXPRESS_CUTOFF = pacificTime(2026, 12, 14, 23, 59);
export const SONG_CUTOFF = pacificTime(2026, 12, 24, 18, 0);

export function formatClock(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC,
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export { WEEKDAYS };
