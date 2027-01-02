import type { WeekStart } from '../types';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_INITIAL = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function toLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD local calendar date string into a Date positioned at local noon
 * to avoid DST midnight transitions shifting the calendar date.
 */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addLocalDays(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return toLocalDateString(dt);
}

/**
 * Returns signed calendar-day difference: toDateStr - fromDateStr.
 * Uses UTC timestamps of the calendar components so 23h/25h DST days always count as 1.
 */
export function diffLocalDays(fromDateStr: string, toDateStr: string): number {
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function getWeekStartDate(dateStr: string, weekStart: WeekStart): string {
  const dt = parseLocalDate(dateStr);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon, ...
  const offset = weekStart === 'monday' ? (day === 0 ? -6 : 1 - day) : -day;
  return addLocalDays(dateStr, offset);
}

export function getWeekDates(dateStr: string, weekStart: WeekStart): string[] {
  const start = getWeekStartDate(dateStr, weekStart);
  return Array.from({ length: 7 }, (_, i) => addLocalDays(start, i));
}

export function getRolling7Days(todayStr: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addLocalDays(todayStr, i - 6));
}

export function formatShortDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}`;
}

export function formatEyebrowDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${DAYS_LONG[dt.getDay()].toUpperCase()} · ${MONTHS_SHORT[dt.getMonth()].toUpperCase()} ${dt.getDate()}`;
}

export function getWeekdayInitial(dateStr: string): string {
  return DAYS_INITIAL[parseLocalDate(dateStr).getDay()];
}

export function formatWeekRange(weekStartDate: string): string {
  const weekEnd = addLocalDays(weekStartDate, 6);
  return `${formatShortDate(weekStartDate)} – ${formatShortDate(weekEnd)}`;
}

export function combineLocalDateAndTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function isValidLocalDate(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

export function toMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function addLocalMonths(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1 + delta, 1, 12, 0, 0, 0);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTHS_LONG[(m || 1) - 1]} ${y}`;
}

export function formatFullDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${DAYS_LONG[dt.getDay()]}, ${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}`;
}

export function getWeekdayHeaders(weekStart: WeekStart): string[] {
  return weekStart === 'monday'
    ? [DAYS_SHORT[1], DAYS_SHORT[2], DAYS_SHORT[3], DAYS_SHORT[4], DAYS_SHORT[5], DAYS_SHORT[6], DAYS_SHORT[0]]
    : DAYS_SHORT;
}

export interface CalendarCell {
  date: string;
  dayOfMonth: number;
  inMonth: boolean;
}

/**
 * Returns a complete 5- or 6-row grid (35 or 42 cells) for `monthKey` aligned to `weekStart`.
 */
export function buildMonthGrid(monthKey: string, weekStart: WeekStart): CalendarCell[] {
  const [y, m] = monthKey.split('-').map(Number);
  const firstOfMonth = `${y}-${String(m).padStart(2, '0')}-01`;
  const daysInMonth = new Date(y, m, 0, 12, 0, 0).getDate();
  const gridStart = getWeekStartDate(firstOfMonth, weekStart);
  const lastOfMonth = `${y}-${String(m).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  const totalSpan = diffLocalDays(gridStart, lastOfMonth) + 1;
  const cellCount = Math.ceil(totalSpan / 7) * 7;

  return Array.from({ length: cellCount }, (_, idx) => {
    const date = addLocalDays(gridStart, idx);
    const dt = parseLocalDate(date);
    return {
      date,
      dayOfMonth: dt.getDate(),
      inMonth: date.slice(0, 7) === monthKey,
    };
  });
}
