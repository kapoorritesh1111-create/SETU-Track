// Presentation-only analytics. Does not set payroll, invoices or historical records.
export type AnalyticsEntry = {
  id: string;
  user_id: string;
  entry_date: string;
  status: string | null;
  project_id: string | null;
  project_name: string | null;
  full_name: string | null;
  hours_worked: number | string | null;
  hourly_rate_snapshot: number | string | null;
};

export type AnalyticsBudget = {
  id: string;
  name: string | null;
  budget_hours: number | null;
  budget_amount: number | null;
  budget_currency: string | null;
};

function positive(value: number | string | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function comparable(rows: readonly AnalyticsEntry[], today: string) {
  return rows.filter((row) => row.entry_date <= today && ["draft", "submitted", "approved"].includes(row.status || "") && positive(row.hours_worked) > 0);
}

export function analyticsDelta(current: number, previous: number) {
  if (previous === 0) return current === 0 ? "No change" : "No prior baseline";
  const change = ((current - previous) / previous) * 100;
  return `${change > 0 ? "+" : ""}${change.toFixed(1)}% vs prior period`;
}

export function analyticsBarWidth(value: number, max: number) {
  return max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
}

export function summarizeAnalytics(rows: readonly AnalyticsEntry[], previous: readonly AnalyticsEntry[], budgets: readonly AnalyticsBudget[], today: string) {
  const entered = comparable(rows, today);
  const prior = comparable(previous, today);
  const laborValue = (row: AnalyticsEntry) => positive(row.hours_worked) * positive(row.hourly_rate_snapshot);
  const projects = new Map<string, {
    id: string; name: string; hours: number; cost: number; pending: number;
    budgetAmount: number; budgetHours: number; budgetCurrency: string; ratio: number | null;
  }>();
  const people = new Map<string, { id: string; name: string; hours: number }>();
  const byBudget = new Map(budgets.map((item) => [item.id, item]));
  let trackedHours = 0;
  let approvedHours = 0;
  let submittedHours = 0;
  let approvedValue = 0;
  let pendingValue = 0;
  let unratedHours = 0;
  let enteredValue = 0;

  for (const row of entered) {
    const hours = positive(row.hours_worked);
    const value = laborValue(row);
    trackedHours += hours;
    enteredValue += value;
    if (!positive(row.hourly_rate_snapshot)) unratedHours += hours;
    if (row.status === "approved") { approvedHours += hours; approvedValue += value; }
    if (row.status === "submitted") { submittedHours += hours; pendingValue += value; }
    const budget = row.project_id ? byBudget.get(row.project_id) : null;
    const projectId = row.project_id || "unassigned";
    const project = projects.get(projectId) || {
      id: projectId, name: row.project_name || budget?.name || "Unassigned",
      hours: 0, cost: 0, pending: 0, budgetAmount: positive(budget?.budget_amount),
      budgetHours: positive(budget?.budget_hours), budgetCurrency: budget?.budget_currency || "USD", ratio: null,
    };
    project.hours += hours;
    project.cost += value;
    if (row.status === "submitted") project.pending++;
    const ratios: number[] = [];
    if (project.budgetHours) ratios.push(project.hours / project.budgetHours);
    // Historical entry rate snapshots have no currency. The workspace presents rates in USD.
    // Don't compare those rates with a non-USD budget as if they were like-for-like.
    if (project.budgetAmount && project.budgetCurrency === "USD") ratios.push(project.cost / project.budgetAmount);
    project.ratio = ratios.length ? Math.max(...ratios) : null;
    projects.set(projectId, project);
    const person = people.get(row.user_id) || { id: row.user_id, name: row.full_name || "Unnamed worker", hours: 0 };
    person.hours += hours;
    people.set(row.user_id, person);
  }

  const byProject = Array.from(projects.values()).sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
  const byPerson = Array.from(people.values()).sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
  const budgeted = byProject.filter((item) => item.ratio !== null);
  const budgetRisks = budgeted.filter((item) => item.ratio! >= 0.8).sort((a, b) => b.ratio! - a.ratio!);
  return {
    trackedHours, approvedHours, submittedHours, approvedValue, pendingValue, enteredValue,
    unratedHours, approvedAndSubmittedValue: approvedValue + pendingValue,
    draftHours: trackedHours - approvedHours - submittedHours,
    futureDraftHours: rows.filter((row) => row.status === "draft" && row.entry_date > today).reduce((sum, row) => sum + positive(row.hours_worked), 0),
    previousHours: prior.reduce((sum, row) => sum + positive(row.hours_worked), 0),
    previousValue: prior.reduce((sum, row) => sum + laborValue(row), 0),
    projectCount: byProject.filter((item) => item.id !== "unassigned").length,
    byProject: byProject.slice(0, 5), byPerson: byPerson.slice(0, 5), peopleCount: byPerson.length,
    budgetsCompared: budgeted.length, overBudget: budgetRisks.filter((item) => item.ratio! > 1).length,
    nearBudget: budgetRisks.filter((item) => item.ratio! <= 1).length,
    budgetRisks,
  };
}

type AnalyticsRange = { start: string; end: string };
const dayMs = 86_400_000;
const dateMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const dateStr = (date: number) => new Date(date).toISOString().slice(0, 10);

// Month comparisons start at the beginning of the previous month. For an in-progress
// period, compare only the same number of elapsed days (or the available days in that prior month).
export function analyticsPriorRange(range: AnalyticsRange, today: string, monthPreset: boolean): AnalyticsRange | null {
  const first = dateMs(range.start);
  const last = dateMs(range.end);
  const elapsed = (Math.min(last, dateMs(today)) - first) / dayMs + 1;
  if (elapsed < 1) return null;
  const maxPrevEnd = first - dayMs;
  const start = new Date(first);
  const prevFirst = monthPreset
    ? Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1)
    : maxPrevEnd - (last - first);
  return { start: dateStr(prevFirst), end: dateStr(monthPreset && elapsed === (last - first) / dayMs + 1 ? maxPrevEnd : Math.min(maxPrevEnd, prevFirst + (elapsed - 1) * dayMs)) };
}
