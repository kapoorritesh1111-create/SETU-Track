export function formatMoney(value: number | null | undefined, currency = 'USD') {
  return `${currency} ${Number(value || 0).toFixed(2)}`;
}

export function formatCompactNumber(value: number | null | undefined, digits = 1) {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: digits }).format(Number(value || 0));
}

export function formatHours(value: number | null | undefined, digits = 2) {
  return Number(value || 0).toFixed(digits);
}

export function formatDate(value?: string | null, opts?: Intl.DateTimeFormatOptions) {
  if (!value) return '—';
  const date = value.includes('T') ? new Date(value) : new Date(`${value}T00:00:00`);
  return date.toLocaleDateString(undefined, opts || { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(value?: string | null, opts?: Intl.DateTimeFormatOptions) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, opts);
}

export function formatDateRange(start?: string | null, end?: string | null) {
  if (!start || !end) return '—';
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (!Number.isFinite(+s) || !Number.isFinite(+e) || +s > +e) return '—';
  const formatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  if (typeof formatter.formatRange === 'function') return formatter.formatRange(s, e);
  return +s === +e ? formatter.format(s) : `${formatter.format(s)} → ${formatter.format(e)}`;
}

export function formatDeltaPercent(current: number, previous: number) {
  if (!previous && !current) return '0.0%';
  if (!previous) return '+100.0%';
  const pct = ((current - previous) / previous) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}
