import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeAnalytics, analyticsBarWidth, analyticsPriorRange, analyticsDelta } from '../src/lib/analyticsSummary.ts';
import { presetToRange, validDateRange } from '../src/lib/dateRanges.ts';

const row = (n, change = {}) => ({ id: String(n), user_id: 'f1', entry_date: '2026-12-08', status: 'approved', project_id: 'p1', project_name: 'Example project', full_name: 'Example worker', hours_worked: 2, hourly_rate_snapshot: 100, ...change });

test('elapsed time separates approved, submitted, drafts, missing rates, and future drafts; submitted value is counted once', () => {
  const result = summarizeAnalytics([
    row(1), row(2, { status: 'submitted', hours_worked: '3' }),
    row(3, { status: 'draft', hours_worked: 5 }), row(4, { status: 'draft', entry_date: '2026-12-12', hours_worked: 7 }),
    row(5, { status: 'rejected', hours_worked: 11 }), row(6, { status: 'approved', hourly_rate_snapshot: null, hours_worked: 1 }),
  ], [], [], '2026-12-10');
  assert.equal(result.trackedHours, 11);
  assert.equal(result.approvedHours, 3);
  assert.equal(result.approvedValue, 200);
  assert.equal(result.submittedHours, 3);
  assert.equal(result.pendingValue, 300);
  assert.equal(result.approvedAndSubmittedValue, 500);
  assert.equal(result.draftHours, 5);
  assert.equal(result.enteredValue, 1000);
  assert.equal(result.futureDraftHours, 7);
  assert.equal(result.unratedHours, 1);
  assert.equal(analyticsDelta(11, 0), 'No prior baseline');
  assert.equal(analyticsDelta(0, 11), '-100.0% vs prior period');
});

test('budget alerts include lower-hour projects and don’t compare incompatible currencies', () => {
  const rows = Array.from({ length: 7 }, (_, i) => row(i, { project_id: 'p' + i, hours_worked: 10 - i }));
  const budget = (id, budget_hours, budget_amount, budget_currency = 'USD') => ({ id, name: id, budget_hours, budget_amount, budget_currency });
  const result = summarizeAnalytics(rows, [], [budget('p5', 4, null), budget('p6', null, 500), budget('p4', null, 1, 'EUR')], '2026-12-10');
  assert.equal(result.byProject.length, 5);
  assert.equal(result.budgetRisks[0].id, 'p5');
  assert.equal(result.overBudget, 1);
  assert.equal(result.nearBudget, 1);
  assert.equal(result.budgetsCompared, 2);
  assert.equal(analyticsBarWidth(0, 5), 0);
  assert.equal(analyticsBarWidth(5, 5), 100);
  assert.equal(analyticsBarWidth(2.5, 5), 50);
});

test('date filters reject invalid ranges and compare matching elapsed days', () => {
  assert.equal(validDateRange('', '2026-12-31'), false);
  assert.equal(validDateRange('2026-02-30', '2026-03-01'), false);
  assert.equal(validDateRange('2026-12-25', '2026-12-11'), false);
  const dec = presetToRange('current_month', 'sunday', new Date('2026-12-10T12:00:00'));
  assert.deepEqual(analyticsPriorRange(dec, '2026-12-10', true), { start: '2026-11-01', end: '2026-11-10' });
  assert.deepEqual(analyticsPriorRange(dec, '2027-01-02', true), { start: '2026-11-01', end: '2026-11-30' });
  assert.deepEqual(analyticsPriorRange({ start: '2026-12-06', end: '2026-12-12' }, '2026-12-10', false), { start: '2026-11-29', end: '2026-12-03' });
  assert.equal(analyticsPriorRange(dec, '2026-11-30', true), null);
});
