import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsReportHref, csvSafeText, elapsedEntries, projectPerformanceRows, scopePerformanceRows, weeklyHours } from '../src/lib/projectPerformance.ts';

const row = (id, date, status, hours, project = "project-one") => ({
  id: String(id), user_id: "worker", entry_date: date, status, hours_worked: hours,
  project_id: project, project_name: project ? "Dock project" : null, full_name: "Test Worker", hourly_rate_snapshot: null,
});
const range = {start: "2026-12-01", end: "2026-12-31"};

test('weekly chart clips partial weeks, separates work states and excludes rejected and future time', () => {
  const rows = [
    row(1, "2026-12-01", "draft", 1.25), row(2, "2026-12-05", "approved", "2.75"),
    row(3, "2026-12-06", "submitted", "3.25"), row(4, "2026-12-09", "rejected", 40),
    row(5, "2026-12-11", "draft", 40), row(6, "2026-11-30", "approved", 40),
    row(7, "2026-12-06", "approved", "not a number"), row(8, "2026-12-08", "approved", 0),
  ];
  assert.deepEqual(elapsedEntries(rows, range, "2026-12-10").map(x => x.id), ["1", "2", "3"]);
  assert.deepEqual(weeklyHours(rows, range, "2026-12-10"), [
    {start: "2026-12-01", end: "2026-12-05", approved: 2.75, submitted: 0, draft: 1.25, total: 4},
    {start: "2026-12-06", end: "2026-12-10", approved: 0, submitted: 3.25, draft: 0, total: 3.25},
  ]);
  assert.equal(weeklyHours(rows, range, "2026-11-30").length, 0);
  assert.equal(weeklyHours(rows, { start: "2026-01-01", end: "2026-12-31" }, "2026-12-31").length, 12);
  assert.equal(weeklyHours(rows, range, "2026-12-20").at(-1).total, 0);
});

test('project totals stay exact-scope and expose no target instead of presumed progress', () => {
  const rows = [row(1, "2026-12-01", "approved", 2), row(2, "2026-12-06", "submitted", 3, "project-two"),
    row(3, "2026-12-01", "draft", 1.5, null)];
  const targets = [{ id: "project-one", name: "Target exists", budget_hours: 20 }, { id: "project-empty", name: "No work yet", budget_hours: 0 }];
  assert.equal(scopePerformanceRows(rows, "project-one").length, 1);
  assert.equal(scopePerformanceRows(rows, "unassigned").length, 1);
  assert.deepEqual(projectPerformanceRows(rows, targets), [
    { id: "project-two", name: "Dock project", hours: 3, target: null },
    { id: "project-one", name: "Target exists", hours: 2, target: 20 },
    { id: "unassigned", name: "Unassigned", hours: 1.5, target: null },
    { id: "project-empty", name: "No work yet", hours: 0, target: null },
  ]);
});

test('report drilldowns preserve date/project/status and spreadsheet text stays literal', () => {
  const url = new URL(analyticsReportHref(range, { project: "project-one", week: "2026-12-01", status: "approved" }, true), 'http://example.test');
  assert.deepEqual(Object.fromEntries(url.searchParams), {preset: "custom", ...range, project: "project-one", week: "2026-12-01", status: "approved"});
  assert.equal(url.hash, "#report-entries");
  assert.equal(analyticsReportHref(range, { preset: "current_month" }), "/analytics?preset=current_month");
  for (const dangerous of ["=A1", " +something", "@name", "\rNorth", "\tNorth", "-formula"]) assert.equal(csvSafeText(dangerous), "'" + dangerous);
  assert.equal(csvSafeText("North Annex"), "North Annex");
});
