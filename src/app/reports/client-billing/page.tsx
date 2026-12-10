"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import RequireOnboarding from "../../../components/auth/RequireOnboarding";
import SetuPage from "../../../components/layout/SetuPage";
import Button from "../../../components/ui/Button";
import { StatusChip } from "../../../components/ui/StatusChip";
import { supabase } from "../../../lib/supabaseBrowser";
import { useProfile } from "../../../lib/useProfile";
import type { BillingReport } from "../../../lib/clientBilling";
import styles from "./report.module.css";

type Project={id:string;name:string};
type BillingWithPDF=Omit<BillingReport,"invoiceRows"> & {invoiceRows:Array<BillingReport["invoiceRows"][number] & {pdfAvailable:boolean;payroll?:{id:string;status:"Paid"|"Closed"}|null}>};
const hours=(n:number)=>n.toFixed(2);
const day=(v:string|null)=>v||"—";
const loader=async (query="",signal?:AbortSignal)=>{
  const {data}=await supabase.auth.getSession();
  const token=data.session?.access_token;
  if(!token) throw Error("Sign in to view client billing.");
  const res=await fetch("/api/reports/client-billing"+query,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal});
  const payload=await res.json();
  if(!res.ok||!payload.ok) throw Error(payload.error||"Could not load client billing.");
  return payload;
};
function download(report:BillingReport){
  const safe=(s:unknown)=>{const v=String(s??"");return '"'+(/^[=+\-@\r\n\t]/.test(v)&&typeof s==="string"?"'"+v:v).replaceAll('"','""')+'"';};
  const rows:unknown[][]=[
    ["Type","Invoice","Project","Service start","Service end","Hours","Currency","Amount","Client invoice","Payroll period","Issued","Invoice due","Expected payout","Recorded paid date"],
    ...report.invoiceRows.map(r=>["Invoice",r.number,report.project.name,r.serviceStart,r.serviceEnd,r.hours,report.currency,r.amount,r.paid?"Paid":"Outstanding",r.issued,r.due,r.expected,r.paidDate]),
    ...report.unbilled.map(r=>["Unbilled","",report.project.name,r.month,"",r.hours,report.currency,r.amount,"Unbilled","","","",""]),
  ];
  const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(safe).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;a.download="setu-client-billing.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Report(){
  const {profile}=useProfile();
  const defaultProject = useSearchParams().get("project") || "";
  const allowed=profile?.role==="owner"||profile?.role==="admin";
  const [projects,setProjects]=useState<Project[]>([]);
  const [selected,setSelected]=useState(defaultProject);
  const [report,setReport]=useState<BillingWithPDF|null>(null);
  const [failure,setFailure]=useState("");
  const [busy,setBusy]=useState(true);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!allowed||!profile?.org_id)return;
    const controller=new AbortController();
    setBusy(true);setFailure("");setReport(null);
    loader("",controller.signal).then(p=>{if(controller.signal.aborted)return;setProjects(p.projects);setSelected(v=>p.projects.some((x:Project)=>x.id===v)?v:(p.projects[0]?.id||""));if(!p.projects.length)setBusy(false);}).catch(e=>{if(!controller.signal.aborted){setFailure(e.message);setBusy(false);}});
    return ()=>controller.abort();
  },[allowed,profile?.org_id,retry]);
  useEffect(()=>{
    if(!allowed||!selected)return;
    const controller=new AbortController();
    setBusy(true);setFailure("");setReport(null);
    loader("?project="+encodeURIComponent(selected),controller.signal).then(p=>{if(!controller.signal.aborted){setReport(p.report);setBusy(false);}}).catch(e=>{if(!controller.signal.aborted){setFailure(e.message);setBusy(false);}});
    return ()=>controller.abort();
  },[selected,retry,allowed,profile?.org_id]);
  const money=(n:number)=>report?new Intl.NumberFormat("en-US",{style:"currency",currency:report.currency}).format(n):"";
  const visible=report?.project.id===selected?report:null;
  return <SetuPage title="Client billing" subtitle="Track what clients owe. Payroll is tracked separately and never changes a client invoice’s payment status.">
    {!allowed?<div className="card cardPad" role="alert">Owner or admin access is required.</div>:<>
      <section className={styles.toolbar} aria-label="Report controls">
        {projects.length>0&&<label>Client project<select value={selected} onChange={e=>setSelected(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <Button onClick={()=>setRetry(n=>n+1)} disabled={busy}>Refresh</Button>
        {visible&&<Button onClick={()=>download(visible)}>Export CSV</Button>}
        {visible&&<a className={styles.invoiceLink} href={`/reports/client-invoice?project=${encodeURIComponent(visible.project.id)}`}>Open current invoice draft</a>}
      </section>
      {failure&&<p role="alert" className="card cardPad">{failure}</p>}
      {busy&&!failure&&<p role="status">Loading client billing…</p>}
      {!busy&&!failure&&!projects.length&&<div className="card cardPad">No imported client invoices to report.</div>}
      {visible&&!busy&&!failure&&<>
        <h2>{visible.project.name}</h2>
        <div className={styles.metrics}>
          {([["Invoiced",visible.totals.invoicedAmount,hours(visible.totals.invoicedHours)+" billed hours"],["Client payments received",visible.totals.paidAmount,hours(visible.totals.paidHours)+" billed hours"],["Outstanding",visible.totals.outstandingAmount,"Issued, not marked paid"],["Unbilled estimate",visible.totals.unbilledAmount,hours(visible.totals.unbilledHours)+" hours, includes drafts"],["Billed plus unbilled estimate",visible.totals.recordedAmount,hours(visible.totals.trackedHours)+" total tracked hours"]] as [string,number,string][]).map(([label,value,note])=><article className="card cardPad" key={label}><h3>{label}</h3><strong>{money(value)}</strong><p>{note}</p></article>)}
        </div>
        <section className="card cardPad" aria-labelledby="client-invoices">
          <h2 id="client-invoices">Issued invoices</h2>
          <p>Invoice status tracks client payment. The payroll column shows the organization’s separate run for the same period. Imported invoices do not have a SETU Track PDF.</p>
          <div className={styles.scroller} tabIndex={0} role="region" aria-label="Issued invoice table"><table className={styles.table}>
            <thead><tr>{["Invoice","PDF","Service period","Billed hours","Amount","Client invoice","Payroll period","Issued","Invoice due","Expected payout","Recorded paid date","Hours difference"].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead>
            <tbody>{visible.invoiceRows.map(i=><tr key={i.id}><th scope="row">{i.number||"Unnumbered invoice"}</th><td>{i.pdfAvailable?<a className={styles.pdfLink} aria-label={`Open PDF for ${i.number||"invoice"}`} href={`/reports/client-invoice?${new URLSearchParams({project:selected,month:i.start.slice(0,7)})}`}>Open PDF</a>:<span className={styles.note}>Original not stored</span>}</td><td>{i.serviceStart} to {i.serviceEnd}</td><td>{hours(i.hours)}</td><td>{money(i.amount)}</td><td><StatusChip status={i.paid?"paid":"pending"} label={i.paid?"Paid":"Outstanding"}/></td><td>{i.payroll?<a href={`/reports/payroll-runs/${encodeURIComponent(i.payroll.id)}`} className={styles.pdfLink} aria-label={`Open ${i.payroll.status.toLowerCase()} payroll run for ${i.start.slice(0,7)}`}>{i.payroll.status}</a>:<span className={styles.note}>No matching run</span>}</td><td>{day(i.issued)}</td><td>{day(i.due)}</td><td>{day(i.expected)}</td><td>{day(i.paidDate)}</td><td>{hours(i.differenceHours)}</td></tr>)}</tbody>
          </table></div>
          <p className={styles.note}>Hours difference compares tracked hours for the billing period with billed hours. Service dates come from the issued invoice. Issued invoice amounts never change when worklogs change.</p>
        </section>
        {visible.terms.length>0&&<section className="card cardPad" aria-labelledby="billing-terms"><h2 id="billing-terms">Contract terms</h2><ul className={styles.terms}>{visible.terms.map((t,i)=><li key={i}>{day(t.start)} to {day(t.end)} · {t.rate==null?"No rate on record":new Intl.NumberFormat("en-US",{style:"currency",currency:t.currency}).format(t.rate)+" / hour"} · {t.budget==null?"No fixed budget":"Fixed budget "+new Intl.NumberFormat("en-US",{style:"currency",currency:t.currency}).format(t.budget)}</li>)}</ul></section>}
        <div className={styles.details}>
          <section className="card cardPad" aria-labelledby="unbilled-time"><h2 id="unbilled-time">Unbilled time</h2><p>Work outside issued invoice periods, valued at saved rates.</p>
            {visible.unbilled.length?<ul>{visible.unbilled.map(x=><li key={x.month}><strong>{x.month}</strong> · {hours(x.hours)} h · {money(x.amount)}{x.draftHours>0&&<small>{hours(x.draftHours)} h in draft</small>}{x.unpricedHours>0&&<small>{hours(x.unpricedHours)} h unpriced</small>}</li>)}</ul>:<p>No unbilled time.</p>}
          </section>
          <section className="card cardPad" aria-labelledby="project-breakdown"><h2 id="project-breakdown">Project breakdown</h2><p>The report combines the client project and its subprojects. Each worklog is counted once.</p>
            <ul>{visible.projects.map(x=><li key={x.name}>{x.name} <strong>{hours(x.hours)} h</strong></li>)}</ul>
          </section>
        </div>
      </>}
    </>}
  </SetuPage>;
}

export default function ClientBillingPage(){return <RequireOnboarding><Suspense fallback={<p>Loading client billing…</p>}><Report/></Suspense></RequireOnboarding>;}
