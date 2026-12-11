"use client";

import { useState } from "react";
import type { TrackCopy } from "./track-marketing-copy";
import styles from "./track-workflow-demo.module.css";

export default function TrackWorkflowDemo({ copy }: { copy: TrackCopy["demo"] }) {
  const { stages } = copy;
  const [active, setActive] = useState(0);
  const stage = stages[active];
  return (
    <section className={styles.panel} aria-label={copy.label}>
      <div className={styles.paneltop}><span>{copy.follow}</span><small>{copy.demo}</small></div>
      <div className={styles.stages} role="group" aria-label={copy.stageLabel}>
        {stages.map(({ name }, index) => (
          <button key={name} type="button" aria-pressed={active === index} onClick={() => setActive(index)}>{name}</button>
        ))}
      </div>
      <div className={styles.record}>
        <div className={styles.recordtop}>
          <div><div className={styles.label}>{copy.record}</div><h2>{copy.project}</h2></div>
          <div className={styles.hours}>7.5<small>{copy.hours}</small></div>
        </div>
        <div className={styles.date}>{copy.date}</div>
        <div role="status" aria-atomic="true">
          <div className={styles.statusrow}><span className={styles.pill}>{stage.status}</span><span className={styles.role}>{stage.role}</span></div>
          <p className={styles.detail}>{stage.detail}</p>
        </div>
      </div>
      <p className={styles.footnote}><span>{copy.foot}</span><span aria-hidden="true">0{active + 1} / 03</span></p>
    </section>
  );
}
