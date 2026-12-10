"use client";

import { useState } from "react";
import styles from "./track-workflow-demo.module.css";

const stages = [
  { name: "Log time", status: "Submitted", role: "Contractor", detail: "The contractor logs the hours against the project and submits the entry for review." },
  { name: "Approve", status: "Approved", role: "Manager", detail: "The manager reviews the submission and approves the same 7.5 hours." },
  { name: "Export", status: "Ready to export", role: "Finance", detail: "Finance can include the approved hours in the payroll report and export a CSV." },
] as const;

export default function TrackWorkflowDemo() {
  const [active, setActive] = useState(0);
  const stage = stages[active];
  return (
    <section className={styles.panel} aria-label="Example project time workflow">
      <div className={styles.paneltop}><span>Follow one timesheet</span><small>Demo data</small></div>
      <div className={styles.stages} role="group" aria-label="Workflow stage">
        {stages.map(({ name }, index) => (
          <button key={name} type="button" aria-pressed={active === index} onClick={() => setActive(index)}>{name}</button>
        ))}
      </div>
      <div className={styles.record}>
        <div className={styles.recordtop}>
          <div><div className={styles.label}>Project time record</div><h2>Harbor Modernization</h2></div>
          <div className={styles.hours}>7.5<small> hrs</small></div>
        </div>
        <div className={styles.date}>Mon, 7 Dec · Sample contractor entry</div>
        <div role="status" aria-atomic="true">
          <div className={styles.statusrow}><span className={styles.pill}>{stage.status}</span><span className={styles.role}>{stage.role}</span></div>
          <p className={styles.detail}>{stage.detail}</p>
        </div>
      </div>
      <p className={styles.footnote}><span>Same entry at every step</span><span aria-hidden="true">0{active + 1} / 03</span></p>
    </section>
  );
}
