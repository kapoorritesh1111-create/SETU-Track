"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import RequireOnboarding from "../../components/auth/RequireOnboarding";
import SetuPage from "../../components/layout/SetuPage";
import DateRangeToolbar from "../../components/ui/DateRangeToolbar";
import { EmptyState } from "../../components/ui/EmptyState";
import LoadingState from "../../components/ui/LoadingState";
import ErrorState from "../../components/ui/ErrorState";
import { StatusChip } from "../../components/ui/StatusChip";
import WeeklyHoursChart from "../../components/reports/WeeklyHoursChart";
import { supabase } from "../../lib/supabaseBrowser";
import { presetToRange, validDateRange, type DatePreset } from "../../lib/dateRanges";
import { buildRangeQuery, coercePreset } from "../../lib/rangeQuery";
import { formatDate, formatDateRange } from "../../lib/format";
import { analyticsDelta, analyticsPriorRange, type AnalyticsBudget, type AnalyticsEntry } from "../../lib/analyticsSummary";
import { analyticsReportHref, csvSafeText, elapsedEntries, entryHours, projectPerformanceRows, reportStatus, reportStatusLabels, reportStatuses, scopePerformanceRows, weeklyHours, type ReportRange, type ReportStatus } from "../../lib/projectPerformance";
import { useProfile } from "../../lib/useProfile";
import { toCsv } from "../../lib/csv";
import styles from "./performance.module.css";

type AnalyticsProject = Pick<AnalyticsBudget, "id" | "name" | "budget_hours"> & { is_active: boolean };
type Results = { rows: AnalyticsEntry[]; prior: AnalyticsEntry[]; projects: AnalyticsProject[] };
const subtitle = "See what was logged, what needs approval, and the hours behind each total.";
const title = "Project Performance";
const pageSize = 20;

function businessToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}

async function analyticsEntries(orgId: string, range: ReportRange, signal: AbortSignal): Promise<AnalyticsEntry[]> {
  const size = 500;
  const results: AnalyticsEntry[] = [];
  let lastId: string | undefined;
  while (!signal.aborted) {
    let request = supabase.from("v_time_entries")
      .select("id, user_id, entry_date, status, project_id, project_name, full_name, hours_worked")
      .eq("org_id", orgId).gte("entry_date", range.start).lte("entry_date", range.end)
      .in("status", ["approved", "submitted", "draft"]).order("id").limit(size).abortSignal(signal);
    if (lastId) request = request.gt("id", lastId);
    const { data, error } = await request;
    if (error) throw error;
    const batch = (data || []).map(row => ({ ...row, hourly_rate_snapshot: null })) as AnalyticsEntry[];
    results.push(...batch);
    if (batch.length < size) break;
    lastId = batch[batch.length - 1].id;
  }
  return results;
}

async function analyticsProjects(orgId: string, signal: AbortSignal): Promise<AnalyticsProject[]> {
  const size = 500;
  const results: AnalyticsProject[] = [];
  let lastId: string | undefined;
  while (!signal.aborted) {
    let request = supabase.from("projects").select("id, name, budget_hours, is_active")
      .eq("org_id", orgId).order("id").limit(size).abortSignal(signal);
    if (lastId) request = request.gt("id", lastId);
    const { data, error } = await request;
    if (error) throw error;
    const batch = (data || []) as AnalyticsProject[];
    results.push(...batch);
    if (batch.length < size) break;
    lastId = batch[batch.length - 1].id;
  }
  return results;
}

function Metric({ label, value, detail, href }: { label: string; value: number; detail: string; href: string }) {
  return (
    <Link href={href} className={`setuMetricCard ${styles.metricLink}`} aria-label={`${label}: ${value.toFixed(2)} hours. View entries.`}>
      <div className="setuMetricLabel">{label}</div><div className="setuMetricValue">{value.toFixed(2)}h</div><div className="setuMetricHint">{detail}</div>
    </Link>
  );
}

function entryProject(row: AnalyticsEntry) {
  return row.project_id ? row.project_name || "Unnamed project" : "Unassigned";
}

function exportEntries(rows: AnalyticsEntry[]) {
  const columns = ["Work date", "Project", "Team member", "Status", "Hours"];
  const values = rows.map(row => ({
    "Work date": row.entry_date,
    Project: csvSafeText(entryProject(row)),
    "Team member": csvSafeText(row.full_name || "Team member"),
    Status: reportStatusLabels[reportStatus(row.status)!],
    Hours: entryHours(row).toFixed(6),
  }));
  const url = URL.createObjectURL(new Blob(["\uFEFF", toCsv(values, columns)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "setu-project-performance-entries.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function EntryDetails({ range, rows, project, week, status, preset }: { range: ReportRange; preset: DatePreset; rows: readonly AnalyticsEntry[]; project: string; week?: ReportRange; status: ReportStatus | null }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === "#report-entries") {
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView({ block: "start" });
    }
  }, [range.start, range.end, project, week?.start, status]);
  const filtered = useMemo(() => rows.filter(row => (!week || (row.entry_date >= week.start && row.entry_date <= week.end)) && (!status || row.status === status))
    .sort((a, b) => b.entry_date.localeCompare(a.entry_date) || a.id.localeCompare(b.id)), [rows, status, week]);
  const total = filtered.reduce((n, row) => n + entryHours(row), 0);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const shown = Math.min(page, pages);
  return <section id="report-entries" className={`analyticsPanel ${styles.entryPanel}`} tabIndex={-1} ref={ref} aria-labelledby="report-entry-title">
    <div className="setuCardHeaderRow">
      <div>
        <h2 className="setuSectionTitle" id="report-entry-title">Time entries</h2>
        <p className="setuSectionHint">{formatDateRange((week || range).start, (week || range).end)} · {filtered.length} {filtered.length === 1 ? "entry" : "entries"} · {total.toFixed(2)}h</p>
      </div>
      {filtered.length > 0 && <button type="button" className="btn btnSecondary btnSm" onClick={() => exportEntries(filtered)}>Export entries CSV</button>}
    </div>
    <div className={styles.detailControls}>
      <label className="setuField">
        <span>Entry status</span>
        <select className="input" value={status || ""} onChange={e => router.replace(analyticsReportHref(range, { project, preset, week: week?.start, status: reportStatus(e.target.value) || undefined }, true), { scroll: false })}>
          <option value="">All elapsed entries</option>
          {reportStatuses.map(value => <option key={value} value={value}>{reportStatusLabels[value]}</option>)}
        </select>
      </label>
      {week && <Link className="btn btnSecondary btnSm" href={analyticsReportHref(range, { project, preset, status: status || undefined }, true)}>Show full period</Link>}
    </div>
    <p className="setuSectionHint">Totals use saved durations, before rounding individual rows for display.</p>
    {!filtered.length ? <p className="muted">No entries match these filters.</p> : <>
      <div className={`tableWrap ${styles.entryTable}`} tabIndex={0} role="region" aria-label="Time entry details">
        <table className="table">
          <thead><tr><th scope="col">Date</th><th scope="col">Project</th><th scope="col">Team member</th><th scope="col">Status</th><th scope="col">Hours</th></tr></thead>
          <tbody>{filtered.slice((shown - 1) * pageSize, shown * pageSize).map(row => <tr key={row.id}>
            <td>{formatDate(row.entry_date)}<span className={styles.mobileDetails}>{entryProject(row)} · {row.full_name || "Team member"}</span></td>
            <td>{entryProject(row)}</td><td>{row.full_name || "Team member"}</td>
            <td><StatusChip status={row.status || undefined} label={reportStatusLabels[reportStatus(row.status)!]} /></td><td>{entryHours(row).toFixed(2)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {pages > 1 && <nav className={styles.pagination} aria-label="Time entry pages">
        <button className="btn btnSecondary btnSm" type="button" onClick={() => setPage(shown - 1)} disabled={shown === 1}>Previous</button>
        <span>Page {shown} of {pages}</span>
        <button className="btn btnSecondary btnSm" type="button" onClick={() => setPage(shown + 1)} disabled={shown === pages}>Next</button>
      </nav>}
    </>}
  </section>;
}

function AnalyticsPageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { profile, userId, loading, error: profileError } = useProfile();
  const [refreshKey, refresh] = useState(0);
  const [response, setResponse] = useState<{ key: string; data?: Results; error?: string } | null>(null);
  const today = businessToday();
  const preset = coercePreset(params.get("preset"));
  const { start, end } = preset === "custom" ?
    { start: params.get("start") || "", end: params.get("end") || "" } : presetToRange(preset, "sunday", new Date(today + "T12:00:00"));
  const range = useMemo(() => ({ start, end }), [start, end]);
  const selectedProject = params.get("project") || "";
  const detailStatus = reportStatus(params.get("status"));
  const detailWeek = params.get("week");
  const validRange = validDateRange(start, end);
  const prior = validRange ? analyticsPriorRange(range, today, preset.endsWith("_month")) : null;
  const priorStart = prior?.start;
  const priorEnd = prior?.end;
  const orgId = profile?.org_id;
  const role = profile?.role;
  const allowed = profile?.is_active === true && (role === "owner" || role === "admin" || role === "manager");
  const fiscal = role === "owner" || role === "admin";
  const key = `${userId}/${orgId}/${role}/${start}/${end}/${priorStart}/${priorEnd}/${refreshKey}`;

  useEffect(() => {
    if (loading || !allowed || !orgId || !userId || !validRange) return;
    const controller = new AbortController();
    const signal = controller.signal;
    void Promise.all([
      analyticsEntries(orgId, { start, end }, signal),
      priorStart && priorEnd ? analyticsEntries(orgId, { start: priorStart, end: priorEnd }, signal) : [],
      fiscal ? analyticsProjects(orgId, signal) : [],
    ]).then(([rows, previous, projects]) => {
      if (signal.aborted) return;
      // Role- and org-scoped data from the security-invoker view; managers
      // don't see anyone else's unsubmitted time in this report.
      const scope = (items: AnalyticsEntry[]) => fiscal ? items : items.filter(row => row.user_id === userId || row.status === "approved" || row.status === "submitted");
      setResponse({ key, data: { rows: scope(rows), prior: scope(previous), projects } });
    }).catch(() => {
      if (!signal.aborted) setResponse({ key, error: "Couldn’t load project performance for this period. Try again." });
    });
    return () => controller.abort();
  }, [allowed, end, fiscal, key, loading, orgId, priorEnd, priorStart, start, userId, validRange]);

  const result = response?.key === key ? response : null;
  const data = result?.data;
  const model = useMemo(() => {
    if (!data) return null;
    const allElapsed = elapsedEntries(data.rows, range, today);
    const rows = scopePerformanceRows(allElapsed, selectedProject);
    const oldRows = scopePerformanceRows(data.prior, selectedProject).filter(row => Number(row.hours_worked) > 0);
    const projects = projectPerformanceRows(allElapsed, data.projects);
    // Don't offer archived projects that had no hours; still allow a selected
    // or currently active project with no data, so no plan is misread as 0h.
    const hidden = new Set(data.projects.filter(project => !project.is_active).map(project => project.id));
    const visibleProjects = projects.filter(project => project.hours > 0 || !hidden.has(project.id) || project.id === selectedProject);
    const totals = rows.reduce((acc, row) => {
      acc[reportStatus(row.status)!] += entryHours(row);
      acc.total += entryHours(row);
      return acc;
    }, { approved: 0, submitted: 0, draft: 0, total: 0 });
    return { rows, visibleProjects, totals, priorHours: oldRows.reduce((n, row) => n + entryHours(row), 0), weeks: weeklyHours(rows, range, today),
      futureDraftHours: scopePerformanceRows(data.rows, selectedProject).filter(row => row.status === "draft" && row.entry_date > today).reduce((n, row) => n + entryHours(row), 0) };
  }, [data, range, selectedProject, today]);
  const busy = loading || (validRange && allowed && !!orgId && !!userId && !result);
  const rerun = () => refresh(current => current + 1);

  function setFilters(next: DatePreset, dates = range, project = selectedProject) {
    const query = new URLSearchParams(buildRangeQuery({ preset: next, ...dates }));
    if (project) query.set("project", project);
    router.replace(`/analytics?${query}`, { scroll: false });
  }

  const selectedKnown = !selectedProject || model?.visibleProjects.some(project => project.id === selectedProject);
  const selectedWeek = model?.weeks.find(week => week.start === detailWeek);
  const detailKey = `${key}/${selectedProject}/${detailStatus}/${selectedWeek?.start}`;

  return <RequireOnboarding><SetuPage title={title} subtitle={subtitle}>
    <div className="analyticsPage">
      <section className="analyticsHero" aria-label="Report filters">
        <p className="analyticsHeroText">{validRange && formatDateRange(start, end)}{prior && ` · Compared with ${formatDateRange(prior.start, prior.end)}`}</p>
        <div className={styles.filters}>
          <DateRangeToolbar preset={preset} start={start} end={end} onPresetChange={next => setFilters(next)}
            onStartChange={value => setFilters("custom", { start: value, end })} onEndChange={value => setFilters("custom", { start, end: value })}
            onRefresh={validRange && allowed ? rerun : undefined} busy={busy} compact />
          {model && <label className="setuField"><span>Project</span>
            <select className="input" value={selectedProject} onChange={event => setFilters(preset, range, event.target.value)}>
              <option value="">All projects</option>
              {!selectedKnown && <option value={selectedProject}>Unavailable project</option>}
              {[...model.visibleProjects].sort((a, b) => a.name.localeCompare(b.name)).map(project => <option value={project.id} key={project.id}>{project.name}</option>)}
            </select>
          </label>}
        </div>
        {!validRange && <p role="alert" className="muted">Enter a start and end date. The end date can’t be before the start date.</p>}
      </section>

      {profileError ? <ErrorState message="Couldn’t load your workspace profile." /> :
        !loading && !allowed ? <div className="card cardPad"><EmptyState title="Project Performance isn’t available for this role" description="You can still view your own time in My week." action={<Link className="btn btnSecondary btnSm" href="/timesheet">My week</Link>} /></div> :
        result?.error ? <ErrorState message={result.error} onRetry={rerun} /> :
        busy ? <LoadingState title="Loading project performance" description="Reading hours for the selected dates." /> :
        !validRange || !model ? null : !selectedKnown ?
          <div className="card cardPad"><EmptyState title="No visible data for that project" description="It may be outside your access or have no visible hours in this period." action={<button type="button" className="btn btnSecondary btnSm" onClick={() => setFilters(preset, range, "")}>Show all projects</button>} /></div> :
          <>
            <div className="analyticsKpis">
              <Metric label="Elapsed hours" value={model.totals.total} detail={analyticsDelta(model.totals.total, model.priorHours)} href={analyticsReportHref(range, { project: selectedProject, preset }, true)} />
              <Metric label="Approved" value={model.totals.approved} detail="Reviewed and approved" href={analyticsReportHref(range, { project: selectedProject, preset, status: "approved" }, true)} />
              <Metric label="Awaiting approval" value={model.totals.submitted} detail="Submitted, not yet approved" href={analyticsReportHref(range, { project: selectedProject, preset, status: "submitted" }, true)} />
              <Metric label="Draft" value={model.totals.draft} detail={model.futureDraftHours > 0 ? `${model.futureDraftHours.toFixed(2)}h future drafts excluded` : "Logged, not yet submitted"} href={analyticsReportHref(range, { project: selectedProject, preset, status: "draft" }, true)} />
            </div>
            <WeeklyHoursChart weeks={model.weeks} range={range} project={selectedProject} preset={preset} />
            <section className="analyticsPanel" aria-labelledby="project-breakdown-heading">
              <div className="setuCardHeaderRow"><div><h2 className="setuSectionTitle" id="project-breakdown-heading">Project breakdown</h2>
                <p className="setuSectionHint">Elapsed time, including drafts. Rejected and future entries are excluded. Time entries don’t identify billable and non-billable hours.</p>
                {fiscal && <p className="setuSectionHint">The configured hour target has no dated weekly schedule. It’s shown for reference only, never spread into a weekly plan or used to label this period over budget.</p>}
              </div></div>
              <div className={`tableWrap ${styles.projectTable}`} tabIndex={0} role="region" aria-label="Project totals">
                <table className="table">
                  <thead><tr><th scope="col">Project</th><th scope="col">Hours</th>{fiscal && <th scope="col">Configured target</th>}</tr></thead>
                  <tbody>{(selectedProject ? model.visibleProjects.filter(project => project.id === selectedProject) : model.visibleProjects).map(project => <tr key={project.id}>
                    <th scope="row">{project.name}</th>
                    <td><Link className={styles.entryLink} href={analyticsReportHref(range, { project: project.id, preset }, true)} aria-label={`View ${project.name} entries, ${project.hours.toFixed(2)} hours`}>{project.hours.toFixed(2)}h</Link></td>
                    {fiscal && <td>{project.target === null ? "No hour target" : `${project.target.toFixed(2)}h`}</td>}
                  </tr>)}</tbody>
                </table>
              </div>
              {!model.visibleProjects.length && <p className="muted">No visible projects for this period.</p>}
            </section>
            <EntryDetails key={detailKey} range={range} rows={model.rows} project={selectedProject} week={selectedWeek} status={detailStatus} preset={preset} />
          </>}
    </div>
  </SetuPage></RequireOnboarding>;
}

export default function AnalyticsPage() {
  return <Suspense fallback={<RequireOnboarding><SetuPage title={title} subtitle={subtitle}><LoadingState title="Loading project performance" /></SetuPage></RequireOnboarding>}>
    <AnalyticsPageContent />
  </Suspense>;
}
