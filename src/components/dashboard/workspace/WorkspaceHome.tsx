"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChartColumnBig, ChevronRight, ClipboardCheck, Clock3, FileText, Wallet, type LucideIcon } from "lucide-react";
import { apiJson } from "../../../lib/api/client";
import { addDays, startOfWeekSunday, toISODate, weekRangeLabel } from "../../../lib/date";
import styles from "./workspaceHome.module.css";
import FirstWeek from "./FirstWeek";

type View = "personal" | "team" | "company";
type Summary = {
  logged: number;
  drafts: number;
  returned: number;
  submitted: number;
  missing: number;
  activePeople: number;
  hasProjects?: boolean;
  payrollState?: string | null;
  payrollMonth?: string;
  outstanding?: number | null;
};
type Action = { label: string; href: string };
type Callout = { title: string; description: string; action: Action | null };
type Attention = { title: string; detail: string; icon: LucideIcon; href: string; attention: boolean };

const number = (n: number) => new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(n);
const quantified = (n: number, singular: string, plural = singular + "s") => `${number(n)} ${n === 1 ? singular : plural}`;

function personalNext(data: Summary): Callout {
  if (data.returned) {
    return { title: `${quantified(data.returned, "entry", "entries")} returned`, description: "Review the feedback and make changes before resubmitting.", action: { href: "/timesheet?action=review", label: "Review my week" } };
  }
  if (data.drafts) {
    return { title: `${quantified(data.drafts, "entry", "entries")} still in draft`, description: "Check your time before submitting it for approval.", action: { href: "/timesheet?action=review", label: "Review my week" } };
  }
  if (data.hasProjects === false) {
    return { title: "No projects assigned yet", description: "Ask your workspace admin for a project before logging time.", action: null };
  }
  if (data.submitted) {
    return { title: "Time submitted", description: "Your submitted entries are waiting for approval. You can still log other time.", action: { href: "/timesheet?action=log", label: "Log time" } };
  }
  return { title: "Ready to log time", description: "Choose a project, date and hours. Save a draft, then review and submit it for approval.", action: { href: "/timesheet?action=log", label: "Log time" } };
}

function financeMonth(date?: string) {
  return date ? new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z")) : "This period";
}

function ActionLink({ action, secondary = false }: { action: Action; secondary?: boolean }) {
  return <Link className={secondary ? styles.secondary : styles.primary} href={action.href}>{action.label}<ArrowRight aria-hidden="true" size={15} /></Link>;
}

function AttentionRow({ row }: { row: Attention }) {
  const Icon = row.icon;
  return <li><Link className={styles.attentionRow} href={row.href}>
    <span className={row.attention ? styles.urgentIcon : styles.rowIcon}><Icon size={18} aria-hidden="true" /></span>
    <span><strong>{row.title}</strong><small>{row.detail}</small></span>
    <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />
  </Link></li>;
}

export default function WorkspaceHome({ view, contractor, profileKey, detail, setupOrgId }: { view: View; contractor: boolean; profileKey: string; detail?: ReactNode; setupOrgId?: string }) {
  const week = useMemo(() => startOfWeekSunday(new Date()), []);
  const weekStart = toISODate(week);
  const weekEnd = toISODate(addDays(week, 6));
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    setData(null);
    setError(false);
    const query = new URLSearchParams({ view, week: weekStart });
    apiJson<Summary>(`/api/dashboard/workspace?${query}`, { signal: abort.signal, cache: "no-store" })
      .then((result) => { if (!abort.signal.aborted) setData(result); })
      .catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [view, profileKey, weekStart, retry, contractor]);

  const personal = view === "personal";
  const company = view === "company";
  const opsRange = new URLSearchParams({ scope: "week" });
  const approvals = "/approvals?" + opsRange;
  const payrollRange = "/reports/payroll?" + new URLSearchParams({ preset: "current_month" });
  const next = data && personal ? personalNext(data) : null;
  const attention: Attention[] = !personal && data ? [
    { title: "Timesheets", detail: data.activePeople === 0 ? "No active people in this view" : data.missing ? `${quantified(data.missing, "person", "people")} ${data.missing === 1 ? "hasn’t" : "haven’t"} submitted this week` : "All active people have submitted time this week", icon: Clock3, href: company ? "/admin/notifications" : "/profiles", attention: data.missing > 0 },
    { title: "Approvals", detail: data.submitted ? `${quantified(data.submitted, "entry", "entries")} to review this week` : "No submitted entries this week", icon: ClipboardCheck, href: approvals, attention: data.submitted > 0 },
    ...(company ? [
      { title: "Payroll", detail: data.payrollState ? `${financeMonth(data.payrollMonth)} · ${data.payrollState.charAt(0).toUpperCase() + data.payrollState.slice(1)}` : "Status unavailable here · open payroll", icon: Wallet, href: payrollRange, attention: false },
      { title: "Client billing", detail: data.outstanding == null ? "Open client billing to check outstanding invoices" : data.outstanding ? `${quantified(data.outstanding, "invoice")} outstanding` : "No outstanding invoices", icon: FileText, href: "/reports/client-billing", attention: (data.outstanding || 0) > 0 },
    ] : []),
  ] : [];
  const wideAction = !personal && data && data.submitted
    ? { href: approvals, label: "Review approvals" }
    : company && (data?.outstanding || 0) > 0
      ? { href: "/reports/client-billing", label: "Review client billing" }
      : { href: approvals, label: "Open approval queue" };

  return <section className={styles.workspace} aria-labelledby="workspace-week-heading">
    <div className={styles.stamp}><CalendarDays size={15} aria-hidden="true" /> <time dateTime={weekStart}>{weekRangeLabel(week)}</time></div>
    <h2 id="workspace-week-heading" className={styles.title}>{personal ? "This week" : company ? "Needs attention" : "Team activity"}</h2>
    <p className={styles.description}>{personal ? "Your time, drafts and what to do next." : company ? "The items that need an owner’s attention. Payroll and client billing are separate." : "Submitted time and missing timesheets for your direct reports only."}</p>

    {setupOrgId && <FirstWeek key={profileKey} orgId={setupOrgId} company={company} />}
    {error ? <div className={styles.callout} role="alert"><strong>Couldn’t load your workspace</strong><p>Your entries haven’t changed.</p><button className={styles.secondary} type="button" onClick={() => setRetry((n) => n + 1)}>Try again</button></div> : !data ? <p className={styles.loading} role="status">Loading this week…</p> : null}

    {personal && data && <>
      <dl className={styles.metrics}>
        <div><dt>Hours logged</dt><dd>{number(data.logged)} h</dd></div>
        <div><dt>Draft entries</dt><dd>{number(data.drafts)}</dd></div>
        <div><dt>Returned</dt><dd>{number(data.returned)}</dd></div>
      </dl>
      {next && <div className={styles.callout}><strong>{next.title}</strong><p>{next.description}</p></div>}
      <div className={styles.actions}>
        {next?.action && <ActionLink action={next.action} />}
        {next?.action && next.action.label !== "Log time" && data.hasProjects !== false && <ActionLink action={{ href: "/timesheet?action=log", label: "Log time" }} secondary />}
        <Link href="/timesheet" className={styles.textLink}>Open weekly timesheet</Link>
        {contractor && <Link href="/pay/my-pay" className={styles.textLink}>My pay</Link>}
      </div>
    </>}

    {!personal && data && <>
      <ul className={styles.attention}>{attention.map((row) => <AttentionRow key={row.title} row={row} />)}</ul>
      <div className={styles.actions}>
        <ActionLink action={wideAction} />
        <ActionLink action={{ href: "/analytics", label: "Open analytics" }} secondary />
        {!company && <Link href="/timesheet" className={styles.textLink}>My week</Link>}
      </div>
    </>}

    {!personal && detail && <details className={styles.more} open={detailsOpen} onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
      <summary><ChartColumnBig size={16} aria-hidden="true" />{company ? "More company tools and period controls" : "More team details"}</summary>
      {detailsOpen && <div className={styles.deepDetails}>{detail}</div>}
    </details>}
    <span className={styles.visuallyHidden}>Week ends {weekEnd}.</span>
  </section>;
}
