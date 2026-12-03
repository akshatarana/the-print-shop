import { format, formatDistanceToNow, isBefore, startOfDay } from 'date-fns';

let currency = 'AED';
export const setCurrency = (c: string) => (currency = c || 'AED');

/** Money is stored in minor units (e.g. fils / paise). */
export function money(minor?: number | null, opts: { sign?: boolean } = {}) {
  if (minor == null) return '—';
  const v = minor / 100;
  const s = new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(v);
  return opts.sign && v > 0 ? `+${s}` : s;
}
export const toMinor = (major: string | number) => Math.round(Number(major) * 100);
export const toMajorInput = (minor?: number | null) => (minor == null ? '' : (minor / 100).toFixed(2));

export const fdate = (d?: string | Date | null) => (d ? format(new Date(d), 'dd MMM yyyy') : '—');
export const fdatetime = (d?: string | Date | null) => (d ? format(new Date(d), 'dd MMM yyyy, HH:mm') : '—');
export const ago = (d?: string | Date | null) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : '');
export const toDateInput = (d?: string | Date | null) => (d ? format(new Date(d), 'yyyy-MM-dd') : '');
export const isOverdue = (d?: string | Date | null) => !!d && isBefore(new Date(d), startOfDay(new Date()));
export const isToday = (d?: string | Date | null) => !!d && format(new Date(d), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');
export const humanize = (s?: string | null) => (s ? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '');
export const initials = (name?: string) => (name ?? '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
export const bytes = (n?: number) => (n == null ? '' : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
