import Link from "next/link";
import { formatDateRange } from "../../lib/format";
import type { DatePreset } from "../../lib/dateRanges";
import { analyticsReportHref, reportStatusLabels, reportStatuses, type ReportRange, type WeeklyHours } from "../../lib/projectPerformance";
import styles from "./weeklyHoursChart.module.css";

export default function WeeklyHoursChart({ weeks, range, project, preset, summarize = false }: { weeks: WeeklyHours[]; range: ReportRange; project?: string; preset?: DatePreset; summarize?: boolean }) {
  const max = Math.max(0, ...weeks.map(week => week.total));
  return (
    <section className={`analyticsPanel ${styles.chart}`} aria-label="Weekly logged time">
      <div className="setuCardHeaderRow">
        <div>
          {summarize ? <h3 className="setuSectionTitle">Weekly logged time</h3> : <h2 className="setuSectionTitle">Weekly logged time</h2>}
          <p className="setuSectionHint">Actual hours through today{weeks.length === 12 ? ", latest 12 weeks of the selection" : ""}. Select a week to see its entries.</p>
        </div>
        {summarize && <Link className="btn btnSecondary btnSm" href={analyticsReportHref(range, { project, preset })}>Project Performance</Link>}
      </div>
      {max ? <>
        <ul className={styles.legend} aria-label="Chart legend">
          {reportStatuses.map(status => <li key={status}><span className={styles[status]} aria-hidden="true" />{reportStatusLabels[status]}</li>)}
        </ul>
        <ol className={styles.weeks}>
          {weeks.map(week => {
            const label = formatDateRange(week.start, week.end);
            return <li key={week.start}>
              <Link href={analyticsReportHref(range, { project, preset, week: week.start }, true)} className={styles.week}
                aria-label={`${label}: ${week.total.toFixed(2)} hours total; ${week.approved.toFixed(2)} approved, ${week.submitted.toFixed(2)} awaiting approval, ${week.draft.toFixed(2)} draft. View entries.`}>
                <span className={styles.date}>{label}</span>
                <span className={styles.track} aria-hidden="true">
                  {reportStatuses.map(status => week[status] > 0 && <span className={styles[status]} key={status} style={{ width: `${(week[status] / max) * 100}%` }} />)}
                </span>
                <strong>{week.total.toFixed(2)}h</strong>
              </Link>
            </li>;
          })}
        </ol>
      </> : <p className="muted">No elapsed hours to chart in this selection.</p>}
    </section>
  );
}
