import { getLocale, isArabic } from '../i18n/index.jsx';

const fmt = (options) => new Intl.DateTimeFormat(getLocale(), options);

export const dateText = (iso) => (iso ? fmt({ day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso)) : '—');
export const monthYear = (iso) => (iso ? fmt({ month: 'long', year: 'numeric' }).format(new Date(iso)) : '—');
export const timeText = (iso) => (iso ? fmt({ hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)) : '');
export const dateTimeText = (iso) => (iso ? `${dateText(iso)}${isArabic() ? '،' : ','} ${timeText(iso)}` : '—');
export const percent = (n) => (typeof n === 'number' ? `${Math.round(n * 100)}%` : '—');
export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase() || '?';

/** Joins class names, skipping the falsy ones. */
export const cx = (...classes) => classes.filter(Boolean).join(' ');
