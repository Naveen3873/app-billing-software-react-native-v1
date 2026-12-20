/**
 * Formatting / parsing helpers shared by the whole app.
 * All dates are handled in the phone's local time zone.
 */

export const pad2 = (n: number): string => (n < 10 ? `0${n}` : `${n}`);

/** Local calendar date key in the form YYYY-MM-DD. */
export function toDateKey(value: Date | number): string {
  const d = typeof value === 'number' ? new Date(value) : value;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Local midnight for a YYYY-MM-DD key. */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** DD-MM-YYYY */
export function formatDate(value: Date | number): string {
  const d = typeof value === 'number' ? new Date(value) : value;
  return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;
}

export function formatDateKey(key: string): string {
  return formatDate(fromDateKey(key));
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** e.g. "Friday, 20 Nov 2026" */
export function formatLongDate(value: Date | number): string {
  const d = typeof value === 'number' ? new Date(value) : value;
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${
    MONTHS[d.getMonth()]
  } ${d.getFullYear()}`;
}

/** hh:mm AM/PM */
export function formatTime(value: Date | number): string {
  const d = typeof value === 'number' ? new Date(value) : value;
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${pad2(h12)}:${pad2(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}

export function formatDateTime(value: Date | number): string {
  return `${formatDate(value)}  ${formatTime(value)}`;
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Indian digit grouping: 1234567.5 -> "12,34,567.50" */
export function formatIndianNumber(n: number, decimals = 2): string {
  const negative = n < 0;
  const fixed = Math.abs(n).toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  let grouped = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${last3}`;
  }
  return `${negative ? '-' : ''}${grouped}${
    decPart !== undefined ? `.${decPart}` : ''
  }`;
}

export function formatINR(n: number): string {
  return `₹${formatIndianNumber(roundMoney(n))}`;
}

/** Formats a quantity without needless trailing zeros (2, 2.5, 0.125). */
export function formatQty(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}

/**
 * Parses user input such as "12", "12.5", " 3 ". Returns null for anything
 * that is not a finite, non-negative number.
 */
export function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(t)) {
    return null;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 0) {
    return 'unknown';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Excel serial date number (days since 1899-12-30) for the local date/time. */
export function excelSerial(value: Date | number, includeTime = false): number {
  const d = typeof value === 'number' ? new Date(value) : value;
  const days =
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
      Date.UTC(1899, 11, 30)) /
    86400000;
  if (!includeTime) {
    return days;
  }
  return days + excelTimeFraction(d);
}

/** Fraction of a day (0..1) for the local time, as Excel stores times. */
export function excelTimeFraction(value: Date | number): number {
  const d = typeof value === 'number' ? new Date(value) : value;
  return (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
}

/** "1 bill", "2 bills" */
export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}
