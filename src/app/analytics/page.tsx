"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import RequireOnboarding from "../../components/auth/RequireOnboarding";
import SetuPage from "../../components/layout/SetuPage";
import Button from "../../components/ui/Button";
import DateRangeToolbar from "../../components/ui/DateRangeToolbar";
import { EmptyState } from "../../components/ui/EmptyState";
import LoadingState from "../../components/ui/LoadingState";
import ErrorState from "../../components/ui/ErrorState";
import { supabase } from "../../lib/supabaseBrowser";
import { presetToRange, validDateRange, type DatePreset } from "../../lib/dateRanges";
import { coercePreset } from "../../lib/rangeQuery";
import { formatDateRange, formatMoney } from "../../lib/format";
import { payrollPeriodStatus } from "../../lib/financeReadiness";
import { analyticsBarWidth, analyticsDelta, analyticsPriorRange, summarizeAnalytics, type AnalyticsBudget, type AnalyticsEntry } from "../../lib/analyticsSummary";
import { useProfile } from "../../lib/useProfile";

type Range = { start: string; end: string };
type PayrollRun = {
  id: string; period_start: string; period_end: string; total_amount: number | null;
  total_hours: number | null; currency: string | null; status: string | null;
};
type Results = { rows: AnalyticsEntry[]; prior: AnalyticsEntry[]; runs: PayrollRun[]; budgets: AnalyticsBudget[]; };
const subtitle = "See where time went, what is approved, and which projects need attention.";
function businessToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}

async function analyticsEntries(orgId: string, range: Range, signal: AbortSignal): Promise<AnalyticsEntry[]> {
  const size = 500;
  const results: AnalyticsEntry[] = [];
  let lastId: string | undefined;
  while (!signal.aborted) {
    let request = supabase.from("v_time_entries")
      .select("id, user_id, entry_date, status, project_id, project_name, full_name, hours_worked, hourly_rate_snapshot")
      .eq("org_id", orgId).gte("entry_date", range.start).lte("entry_date", range.end)
      .order("id").limit(size).abortSignal(signal);
    if (lastId) request = request.gt("id", lastId);
    const { data, error } = await request;
    if (error) throw error;
    const batch = (data || []) as AnalyticsEntry[];
    results.push(...batch);
    if (batch.length < size) break;
    lastId = batch[batch.length - 1].id;
  }
  return results;
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="setuMetricCard"><div className="setuMetricLabel">{label}</div><div className="setuMetricValue">{value}</div><div className="setuMetricHint">{detail}</div></div>;
}

function AnalyticsPageContent() {
  const params = useSearchParams();
  const { profile, userId, loading, error: profileError } = useProfile();
  const [preset, setPreset] = useState<DatePreset>(() => coercePreset(params.get("preset")));
  const [custom, setCustom] = useState<Range>(() => ({ start: params.get("start") || "", end: params.get("end") || "" }));
  const [refreshKey, refresh] = useState(0);
  const [response, setResponse] = useState<{ key: string; data?: Results; error?: string } | null>(null);
  const today = businessToday();
  const { start, end } = preset === "custom" ? custom : presetToRange(preset, "sunday", new Date(`${today}T12:00:00`));
  const validRange = validDateRange(start, end);
  const prior = validRange ? analyticsPriorRange({ start, end }, today, preset.endsWith("_month")) : null;
  const priorStart = prior?.start;
  const priorEnd = prior?.end;
  const orgId = profile?.org_id;
  const role = profile?.role;
  const allowed = profile?.is_active !== false && (role === "owner" || role === "admin" || role === "manager");
  const fiscal = role === "owner" || role === "admin";
  const key = `${userId}/${orgId}/${role}/${start}/${end}/${refreshKey}`;

  useEffect(() => {
    if (loading || !allowed || !orgId || !userId || !validRange) return;
    const controller = new AbortController();
    const signal = controller.signal;
    void Promise.all([
      analyticsEntries(orgId, { start, end }, signal),
      priorStart && priorEnd ? analyticsEntries(orgId, { start: priorStart, end: priorEnd }, signal) : [],
      fiscal ? supabase.from("payroll_runs").select("id, period_start, period_end, status, total_amount, total_hours, currency")
        .eq("org_id", orgId).order("period_end", { ascending: false }).limit(6).abortSignal(signal) : { data: [], error: null },
      fiscal ? supabase.from("projects").select("id, name, budget_hours, budget_amount, budget_currency")
        .eq("org_id", orgId).abortSignal(signal) : { data: [], error: null },
    ]).then(([rows, prior, runs, budgets]) => {
      if (signal.aborted) return;
      if (runs.error || budgets.error) throw runs.error || budgets.error;
      // Keep the existing manager rule: another worker’s unsubmitted draft is not team analytics.
      const scoped = (items: AnalyticsEntry[]) => fiscal ? items : items.filter((row) => row.user_id === userId || row.status === "approved" || row.status === "submitted");
      setResponse({ key, data: { rows: scoped(rows), prior: scoped(prior), runs: (runs.data || []) as PayrollRun[], budgets: (budgets.data || []) as AnalyticsBudget[] } });
    }).catch(() => {
      if (!signal.aborted) setResponse({ key, error: "Couldn’t load analytics for this period. Try again." });
    });
    return () => controller.abort();
  }, [allowed, end, fiscal, key, loading, orgId, priorEnd, priorStart, start, userId, validRange]);

  const result = response?.key === key ? response : null;
  const data = result?.data;
  const summary = useMemo(() => data ? summarizeAnalytics(data.rows, data.prior, data.budgets, today) : null, [data, today]);
  const busy = loading || (validRange && allowed && !!orgId && !!userId && !result);
  const rerun = () => refresh((current) => current + 1);
  const rangeText = validRange ? formatDateRange(start, end) : "";
  const choosePreset = (value: DatePreset) => {
    if (value === "custom" && validRange) setCustom({ start, end });
    setPreset(value);
  };

  return <RequireOnboarding><SetuPage title="Analytics" subtitle={subtitle}>
    <div className="analyticsPage">
      <div className="analyticsHero">
        <h2 className="analyticsHeroTitle">{fiscal ? "Workspace performance" : "Team performance"}</h2>
        <p className="analyticsHeroText">{rangeText}{prior && ` · Compared with ${formatDateRange(prior.start, prior.end)}`}</p>
        <DateRangeToolbar preset={preset} start={start} end={end} onPresetChange={choosePreset}
          onStartChange={(value) => setCustom({ ...custom, start: value })} onEndChange={(value) => setCustom({ ...custom, end: value })}
          onRefresh={validRange ? rerun : undefined} busy={busy} compact />
        {!validRange && <p role="alert" className="muted">Enter a start and end date. The end date can’t be before the start date.</p>}
      </div>

      {profileError ? <ErrorState message="Couldn’t load your workspace profile." /> :
        !loading && !allowed ? <div className="card cardPad"><EmptyState title="Analytics isn’t available for this role" description="You can still view your own time in My week." action={<Link className="btn btnSecondary btnSm" href="/timesheet">My week</Link>} /></div> :
        result?.error ? <ErrorState message={result.error} onRetry={rerun} /> :
        busy ? <LoadingState title="Loading analytics" description="Reading time and project results for the selected dates." /> :
        !validRange || !summary ? null : <>
          {!summary.trackedHours && !summary.futureDraftHours ? <div className="card cardPad">
            <EmptyState title="No logged hours in this period" description="Try another period or check My week." action={<Button variant="ghost" onClick={() => { setPreset("current_month"); rerun(); }}>Use current month</Button>} />
          </div> : <div className="analyticsKpis">
            <Metric label="Logged hours" value={summary.trackedHours.toFixed(2)} detail={analyticsDelta(summary.trackedHours, summary.previousHours)} />
            <Metric label="Approved hours" value={summary.approvedHours.toFixed(2)} detail={`${summary.submittedHours.toFixed(2)}h awaiting approval`} />
            <Metric label="Draft hours" value={summary.draftHours.toFixed(2)} detail={`${summary.futureDraftHours.toFixed(2)}h future drafts excluded from logged hours`} />
            <Metric label="Coverage" value={`${summary.peopleCount} ${summary.peopleCount === 1 ? "person" : "people"}`} detail={`Across ${summary.projectCount} ${summary.projectCount === 1 ? "project" : "projects"}`} />
            {fiscal && <>
              <Metric label="Estimated labor value" value={formatMoney(summary.enteredValue)} detail={`${analyticsDelta(summary.enteredValue, summary.previousValue)} · includes elapsed drafts`} />
              <Metric label="Approved + submitted labor" value={formatMoney(summary.approvedAndSubmittedValue)} detail={`${formatMoney(summary.pendingValue)} awaiting approval · not a payroll run`} />
            </>}
          </div>}
          {fiscal && summary.unratedHours > 0 ? <p className="muted">{summary.unratedHours.toFixed(2)}h have no recorded rate and are not included in labor value.</p> : null}
          {!!summary.trackedHours && <div className="analyticsSplit">
            <section className="analyticsPanel" aria-label="Time by project">
              <div className="setuCardHeaderRow"><div><h2 className="setuSectionTitle">Time by project</h2><div className="setuSectionHint">Top five by logged hours</div></div><Link className="btn btnSecondary btnSm" href="/projects">Projects</Link></div>
              <div className="analyticsBars">{summary.byProject.map((item) => <div className="analyticsBarItem" key={item.id}>
                <div className="analyticsBarHead"><span>{item.name}</span><span>{item.hours.toFixed(2)}h</span></div>
                <div className="analyticsBarTrack" aria-hidden="true"><div className="analyticsBarFill" style={{ width: `${analyticsBarWidth(item.hours, summary.byProject[0].hours)}%` }} /></div>
              </div>)}</div>
            </section>
            <section className="analyticsPanel" aria-label="Time by person">
              <div className="setuCardHeaderRow"><div><h2 className="setuSectionTitle">Time by person</h2><div className="setuSectionHint">Top five by logged hours</div></div><Link className="btn btnSecondary btnSm" href="/profiles">People</Link></div>
              <div className="analyticsBars">{summary.byPerson.map((item) => <div className="analyticsBarItem" key={item.id}>
                <div className="analyticsBarHead"><span>{item.name}</span><span>{item.hours.toFixed(2)}h</span></div>
                <div className="analyticsBarTrack" aria-hidden="true"><div className="analyticsBarFill" style={{ width: `${analyticsBarWidth(item.hours, summary.byPerson[0].hours)}%` }} /></div>
              </div>)}</div>
            </section>
          </div>}
          {fiscal && <div className="analyticsSplit">
            <section className="analyticsPanel">
              <div className="setuCardHeaderRow"><div><h2 className="setuSectionTitle">Project budget checks</h2><div className="setuSectionHint">Elapsed time in this period compared with configured project targets</div></div></div>
              {summary.budgetsCompared ? <><p>{summary.overBudget} over budget · {summary.nearBudget} at 80–100%</p>
                <ul>{summary.budgetRisks.slice(0, 5).map((item) => <li key={item.id}>{item.name}: {Math.round((item.ratio || 0) * 100)}%</li>)}</ul></> : <p className="muted">No comparable project budgets for this period.</p>}
            </section>
            <section className="analyticsPanel">
              <div className="setuCardHeaderRow"><div><h2 className="setuSectionTitle">Latest payroll runs</h2><div className="setuSectionHint">Saved runs across all dates, not filtered by the period above</div></div><Link className="btn btnSecondary btnSm" href="/reports/payroll-runs">Payroll runs</Link></div>
              {!data?.runs.length ? <p className="muted">No payroll runs yet.</p> : <div className="tableWrap" tabIndex={0} role="region" aria-label="Latest payroll runs table"><table className="table">
                <thead><tr><th scope="col">Period</th><th scope="col">Status</th><th scope="col">Hours</th><th scope="col">Amount</th></tr></thead>
                <tbody>{data.runs.map((run) => <tr key={run.id}>
                  <td>{formatDateRange(run.period_start, run.period_end)}</td>
                  <td><span className={`pill${run.status === "paid" ? " ok" : ""}`}>{payrollPeriodStatus(run.status) || (run.status === "voided" ? "Voided" : "Open")}</span></td>
                  <td>{Number(run.total_hours || 0).toFixed(2)}</td><td>{formatMoney(run.total_amount, run.currency || "USD")}</td>
                </tr>)}</tbody>
              </table></div>}
            </section>
          </div>}
        </>}
    </div>
  </SetuPage></RequireOnboarding>;
}

export default function AnalyticsPage() {
  return <Suspense fallback={<RequireOnboarding><SetuPage title="Analytics" subtitle={subtitle}><LoadingState title="Loading analytics" /></SetuPage></RequireOnboarding>}>
    <AnalyticsPageContent />
  </Suspense>;
}
