"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { supabase } from "../../../lib/supabaseBrowser";
import styles from "./workspaceHome.module.css";

type SetupState = { orgId: string; hasProject: boolean; hasContractor: boolean };

export default function FirstWeek({ orgId, company }: { orgId: string; company: boolean }) {
  const heading = useId();
  const [setup, setSetup] = useState<SetupState | null>(null);

  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    // Use the signed-in session and explicit workspace scope. No identity or invite data is needed.
    void Promise.all([
      supabase.from("projects").select("id").eq("org_id", orgId).eq("is_active", true).limit(1).abortSignal(controller.signal),
      supabase.from("profiles").select("id").eq("org_id", orgId).eq("is_active", true).eq("role", "contractor").limit(1).abortSignal(controller.signal),
    ]).then(([projects, people]) => {
      if (current && !projects.error && !people.error) setSetup({
        orgId, hasProject: Boolean(projects.data?.length), hasContractor: Boolean(people.data?.length),
      });
    }).catch(() => { /* Keep the Company guide available; unknown is not empty. */ });
    return () => { current = false; controller.abort(); };
  }, [orgId]);

  const observed = setup?.orgId === orgId ? setup : null;
  const empty = observed?.hasProject === false;
  const needsSetup = empty || (company && observed?.hasContractor === false);
  if (!company && !needsSetup) return null;

  const steps = <>
    <ol className={styles.firstWeekSteps}>
      <li><Link href={empty ? "/projects?new=1" : "/projects"}>{empty ? "Create a project" : "Set up a project"}</Link><span>To log your own time, add yourself under the project’s Members tab.</span></li>
      <li><Link href="/admin?invite=1">Invite a contractor</Link><span>Choose their approver, hourly rate and project in the invitation.</span></li>
      <li><Link href="/approvals?scope=week">Review submitted time</Link><span>After they save and submit time from My week, their approver can review it here.</span></li>
    </ol>
    {needsSetup && <div className={styles.actions}>
      <Link className={styles.primary} href={empty ? "/projects?new=1" : "/admin?invite=1"}>
        {empty ? "Create your first project" : "Open invitation form"}<ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>}
  </>;
  return needsSetup ? <section className={styles.firstWeek} aria-labelledby={heading}>
    <h3 id={heading}>Set up your first week</h3>
    <p>{empty ? "Start with a project. Invite your team when you’re ready." : "You have a project. Bring in the people who will log time on it."}</p>
    {steps}
  </section> : <details className={styles.firstWeek}><summary>First-week setup guide</summary>{steps}</details>;
}
