const DAY_MS = 86_400_000;

export function dayKey(ts: number | Date): string {
  const d = new Date(ts);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function startOfDay(ts: number | Date): Date {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(ts: number | Date): Date {
  const d = startOfDay(ts);
  d.setDate(d.getDate() + 1);
  return d;
}

export function addDays(ts: number | Date, days: number): Date {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d;
}

/** Monday 00:00 of the week containing `ts`. */
export function startOfWeek(ts: number | Date): Date {
  const d = startOfDay(ts);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function isSameDay(a: number | Date, b: number | Date): boolean {
  return dayKey(a) === dayKey(b);
}

export function daysBetween(a: number | Date, b: number | Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}

/** Moves `time`'s clock onto `day`'s date — used when logging onto a past day. */
export function withDate(day: number | Date, time: number | Date): number {
  const d = new Date(day);
  const t = new Date(time);
  d.setHours(t.getHours(), t.getMinutes(), 0, 0);
  return d.getTime();
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${`${d.getHours()}`.padStart(2, '0')}:${`${d.getMinutes()}`.padStart(2, '0')}`;
}

/** "Fri, 16 Oct" */
export function formatShortDate(ts: number | Date): string {
  const d = new Date(ts);
  return `${WEEKDAY_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}

/** "Today", "Yesterday", or "Tue, 14 Oct". */
export function formatDayLabel(ts: number | Date, now = Date.now()): string {
  const diff = daysBetween(ts, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return formatShortDate(ts);
}

/** "Today · 07:30", "Yesterday", "Wed" — for recent lists. */
export function formatRelative(ts: number, now = Date.now()): string {
  const diff = daysBetween(ts, now);
  if (diff === 0) return formatTime(ts);
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return WEEKDAY_SHORT[new Date(ts).getDay()];
  return `${new Date(ts).getDate()} ${MONTH_SHORT[new Date(ts).getMonth()]}`;
}

/** "13 – 19 Oct" or "29 Sep – 5 Oct" */
export function formatWeekRange(weekStart: Date): string {
  const end = addDays(weekStart, 6);
  if (weekStart.getMonth() === end.getMonth()) {
    return `${weekStart.getDate()} – ${end.getDate()} ${MONTH_SHORT[end.getMonth()]}`;
  }
  return `${weekStart.getDate()} ${MONTH_SHORT[weekStart.getMonth()]} – ${end.getDate()} ${MONTH_SHORT[end.getMonth()]}`;
}

export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
