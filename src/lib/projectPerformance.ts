import type { AnalyticsBudget, AnalyticsEntry } from "./analyticsSummary";
import type { DatePreset } from "./dateRanges";

export type ReportRange = { start: string; end: string };
export const reportStatuses = ["approved", "submitted", "draft"] as const;
export type ReportStatus = (typeof reportStatuses)[number];
export type WeeklyHours = ReportRange & Record<ReportStatus, number> & { total: number };

const day = 86_400_000;
const ms = (date: string) => Date.parse(date + "T00:00:00Z");
const iso = (date: number) => new Date(date).toISOString().slice(0, 10);

export const reportStatusLabels: Record<ReportStatus, string> = {
  approved: "Approved",
  submitted: "Awaiting approval",
  draft: "Draft",
};

export function reportStatus(status: string | null | undefined): ReportStatus | null {
  return reportStatuses.includes(status as ReportStatus) ? (status as ReportStatus) : null;
}

export function entryHours(row: AnalyticsEntry) {
  const hours = Number(row.hours_worked);
  return Number.isFinite(hours) && hours > 0 ? hours : 0;
}

export function elapsedEntries(rows: readonly AnalyticsEntry[], range: ReportRange, today: string) {
  return rows.filter(row => row.entry_date >= range.start && row.entry_date <= range.end &&
    row.entry_date <= today && !!reportStatus(row.status) && entryHours(row) > 0);
}

export function projectKey(row: AnalyticsEntry) {
  return row.project_id || "unassigned";
}

export function scopePerformanceRows(rows: readonly AnalyticsEntry[], project: string) {
  return project ? rows.filter(row => projectKey(row) === project) : rows;
}

// Compare actual dates only. Project budget_hours is an undated planning target,
// not a weekly schedule, and a worker's rate does not indicate billability.
export function weeklyHours(rows: readonly AnalyticsEntry[], range: ReportRange, today: string): WeeklyHours[] {
  const first = ms(range.start);
  const last = Math.min(ms(range.end), ms(today));
  if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) return [];
  const lastWeek = last - new Date(last).getUTCDay() * day;
  const firstWeek = first - new Date(first).getUTCDay() * day;
  // Keep the visual useful for long date selections. The report table still covers the full range.
  const chartStart = Math.max(firstWeek, lastWeek - 77 * day);
  const weeks = new Map<number, WeeklyHours>();
  for (let week = chartStart; week <= lastWeek; week += 7 * day) {
    weeks.set(week, { start: iso(Math.max(week, first)), end: iso(Math.min(week + 6 * day, last)), approved: 0, submitted: 0, draft: 0, total: 0 });
  }
  for (const row of elapsedEntries(rows, range, today)) {
    const stamp = ms(row.entry_date);
    const bucket = weeks.get(stamp - new Date(stamp).getUTCDay() * day);
    const status = reportStatus(row.status);
    if (!bucket || !status) continue;
    const hours = entryHours(row);
    bucket[status] += hours;
    bucket.total += hours;
  }
  return [...weeks.values()];
}

export function projectPerformanceRows(rows: readonly AnalyticsEntry[], budgets: readonly Pick<AnalyticsBudget, "id" | "name" | "budget_hours">[]) {
  const projects = new Map<string, { id: string; name: string; hours: number; target: number | null }>();
  for (const project of budgets) {
    const target = Number(project.budget_hours);
    projects.set(project.id, { id: project.id, name: project.name || "Unnamed project", hours: 0, target: Number.isFinite(target) && target > 0 ? target : null });
  }
  for (const row of rows) {
    const id = projectKey(row);
    const current = projects.get(id) || { id, name: row.project_name || "Unassigned", hours: 0, target: null };
    current.hours += entryHours(row);
    projects.set(id, current);
  }
  return [...projects.values()].sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function analyticsReportHref(range: ReportRange, filters: { project?: string; week?: string; status?: ReportStatus; preset?: DatePreset } = {}, details = false) {
  const preset = filters.preset || "custom";
  const query = new URLSearchParams({ preset });
  if (preset === "custom") { query.set("start", range.start); query.set("end", range.end); }
  if (filters.project) query.set("project", filters.project);
  if (filters.week) query.set("week", filters.week);
  if (filters.status) query.set("status", filters.status);
  return `/analytics?${query.toString()}${details ? "#report-entries" : ""}`;
}

export function csvSafeText(value: string | null | undefined) {
  const text = value ?? "";
  return /^[\u0000-\u0020]*[=+@-]|^[\t\r\n]/u.test(text) ? "'" + text : text;
}
