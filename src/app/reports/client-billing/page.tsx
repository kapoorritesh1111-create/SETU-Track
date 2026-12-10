"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import RequireOnboarding from "../../../components/auth/RequireOnboarding";
import SetuPage from "../../../components/layout/SetuPage";
import Button from "../../../components/ui/Button";
import { StatusChip } from "../../../components/ui/StatusChip";
import { supabase } from "../../../lib/supabaseBrowser";
import { useProfile } from "../../../lib/useProfile";
import { businessDate, closeRange, invoicePayment } from "../../../lib/monthClose";
import type { BillingEntry, BillingReport } from "../../../lib/clientBilling";
import styles from "./report.module.css";

type Project={id:string;name:string};
type BillingWithPDF=Omit<BillingReport,"invoiceRows"> & {evidence?:BillingEntry[];invoiceRows:Array<BillingReport["invoiceRows"][number] & {pdfAvailable:boolean;payroll?:{id:string;status:"Paid"|"Closed"}|null}>};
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
function download(report:BillingWithPDF){
  const safe=(s:unknown)=>{const v=String(s??"");return '"'+(/^[=+\-@\r\n\t]/.test(v)&&typeof s==="string"?"'"+v:v).replaceAll('"','""')+'"';};
  const rows:unknown[][]=[
    ["Type","Invoice","Project","Service start","Service end","Hours","Currency","Amount","Client invoice","Payroll period","Issued","Invoice due","Expected payout","Recorded paid date"],
    ...report.invoiceRows.map(r=>["Invoice",r.number,report.project.name,r.serviceStart,r.serviceEnd,r.hours,report.currency,r.amount,invoicePayment({is_paid:r.paid,metadata:{due_date:r.due}},businessDate()),r.issued,r.due,r.expected,r.paidDate]),
    ...report.unbilled.map(r=>["Unbilled","",report.project.name,r.month,"",r.hours,report.currency,r.amount,"Unbilled","","","",""]),
  ];
  const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(safe).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;a.download="setu-client-billing.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Report(){
  const {profile}=useProfile();
  const params=useSearchParams();
  const defaultProject = params.get("project") || "";
  const [month,setMonth]=useState(params.get("month")&&closeRange(params.get("month")!) ? params.get("month")! : "");
  const range=closeRange(month);
  const scopeMonth=range?month:"";
  const today=businessDate();
  const allowed=profile?.role==="owner"||profile?.role==="admin";
  const [projects,setProjects]=useState<Project[]>([]);
  const [selected,setSelected]=useState(defaultProject);
  const [report,setReport]=useState<BillingWithPDF|null>(null);
  const [loadedMonth,setLoadedMonth]=useState<string|null>(null);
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
    loader("?"+new URLSearchParams({project:selected,...(scopeMonth?{month:scopeMonth}:{})}),controller.signal).then(p=>{if(!controller.signal.aborted){setReport(p.report);setLoadedMonth(scopeMonth);setBusy(false);}}).catch(e=>{if(!controller.signal.aborted){setFailure(e.message);setBusy(false);}});
    return ()=>controller.abort();
  },[selected,retry,allowed,profile?.org_id,scopeMonth]);
  const money=(n:number)=>report?new Intl.NumberFormat("en-US",{style:"currency",currency:report.currency}).format(n):"";
  const visible=report?.project.id===selected && loadedMonth===scopeMonth && report ? (() => {
    if (!range) return report;
    const invoiceRows=report.invoiceRows.filter(r=>r.start<=range.end && r.end>=range.start);
    const unbilled=report.unbilled.filter(r=>r.month===month);
    const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
    const paid=invoiceRows.filter(r=>r.paid);
    const invoicedAmount=sum(invoiceRows.map(r=>r.amount)), paidAmount=sum(paid.map(r=>r.amount));
    const unbilledAmount=sum(unbilled.map(r=>r.amount));
    return {...report,invoiceRows,unbilled,totals:{...report.totals,
      invoicedAmount,paidAmount,outstandingAmount:invoicedAmount-paidAmount,unbilledAmount,
      invoicedHours:sum(invoiceRows.map(r=>r.hours)),paidHours:sum(paid.map(r=>r.hours)),
      unbilledHours:sum(unbilled.map(r=>r.hours)),recordedAmount:invoicedAmount+unbilledAmount}};
  })() : null;
  return <SetuPage title="Client billing" subtitle="Track what clients owe. Payroll is tracked separately and never changes a client invoice’s payment status.">
    {!allowed?<div className="card cardPad" role="alert">Owner or admin access is required.</div>:<>
      <section className={styles.toolbar} aria-label="Report controls">
        {projects.length>0&&<label>Client project<select value={selected} onChange={e=>setSelected(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <label>Billing month<input type="month" min="2000-01" max="2099-12" value={month} onChange={e=>setMonth(e.target.value)}/></label>
        {month&&<button className="btn btnSecondary btnSm" onClick={()=>setMonth("")}>All months</button>}
        <Button onClick={()=>setRetry(n=>n+1)} disabled={busy}>Refresh</Button>
        {visible&&!busy&&<Button onClick={()=>download(visible)}>Export CSV</Button>}
        {visible&&<a className={styles.invoiceLink} href={"/reports/client-invoice?"+new URLSearchParams({project:visible.project.id,...(month?{month}:{})})}>Open invoice workspace</a>}
      </section>
      {failure&&<p role="alert" className="card cardPad">{failure}</p>}
      {busy&&!failure&&<p role="status">Loading client billing…</p>}
      {!busy&&!failure&&!projects.length&&<div className="card cardPad">No imported client invoices to report.</div>}
      {visible&&!busy&&!failure&&<>
        <h2>{visible.project.name}</h2>
        {range&&<p>Showing whole invoices for service periods overlapping {month}. Use the current worklogs below to reconcile with the original billed hours.</p>}
        <div className={styles.metrics}>
          {([["Invoiced",visible.totals.invoicedAmount,hours(visible.totals.invoicedHours)+" billed hours"],["Client payments received",visible.totals.paidAmount,hours(visible.totals.paidHours)+" billed hours"],["Outstanding",visible.totals.outstandingAmount,"Issued, not marked paid"],["Unbilled estimate",visible.totals.unbilledAmount,hours(visible.totals.unbilledHours)+" hours, includes drafts"],["Overdue",visible.invoiceRows.filter(i=>invoicePayment({is_paid:i.paid,metadata:{due_date:i.due}},today)==="Overdue").reduce((sum,i)=>sum+i.amount,0),"Unpaid past recorded due date"]] as [string,number,string][]).map(([label,value,note])=><article className="card cardPad" key={label}><h3>{label}</h3><strong>{money(value)}</strong><p>{note}</p></article>)}
        </div>
        <section className="card cardPad" aria-labelledby="client-invoices">
          <h2 id="client-invoices">Issued invoices</h2>
          <p>Invoice status tracks client payment. The payroll column shows the organization’s separate run for the same period. Imported invoices do not have a SETU Track PDF.</p>
          <div className={styles.scroller} tabIndex={0} role="region" aria-label="Issued invoice table"><table className={`${styles.table} ${styles.invoiceTable}`} role="table">
            <thead role="rowgroup"><tr role="row">{["Invoice","PDF","Service period","Billed hours","Amount","Client invoice","Payroll period","Issued","Invoice due","Expected payout","Recorded paid date","Hours difference"].map(x=><th key={x} role="columnheader" scope="col">{x}</th>)}</tr></thead>
            <tbody role="rowgroup">{visible.invoiceRows.map(i=><tr role="row" key={i.id}><th scope="row" role="rowheader">{i.number||"Unnumbered invoice"}</th><td role="cell" data-label="PDF">{i.pdfAvailable?<a className={styles.pdfLink} aria-label={`Open PDF for ${i.number||"invoice"}`} href={`/reports/client-invoice?${new URLSearchParams({project:selected,month:i.start.slice(0,7)})}`}>Open PDF</a>:<span className={styles.note}>Original not stored</span>}</td><td role="cell" data-label="Service period">{i.serviceStart} to {i.serviceEnd}</td><td role="cell" data-label="Billed hours">{hours(i.hours)}</td><td role="cell" data-label="Amount">{money(i.amount)}</td><td role="cell" data-label="Client invoice"><StatusChip status={i.paid?"paid":"pending"} label={invoicePayment({is_paid:i.paid,metadata:{due_date:i.due}},today)}/></td><td role="cell" data-label="Payroll period">{i.payroll?<a href={`/reports/payroll-runs/${encodeURIComponent(i.payroll.id)}`} className={styles.pdfLink} aria-label={`Open ${i.payroll.status.toLowerCase()} payroll run for ${i.start.slice(0,7)}`}>{i.payroll.status}</a>:<span className={styles.note}>No matching run</span>}</td><td role="cell" data-label="Issued">{day(i.issued)}</td><td role="cell" data-label="Invoice due">{day(i.due)}</td><td role="cell" data-label="Expected payout">{day(i.expected)}</td><td role="cell" data-label="Recorded paid date">{day(i.paidDate)}</td><td role="cell" data-label="Hours difference">{hours(i.differenceHours)}{!month&&<><br/><button className="btn btnSecondary btnSm" onClick={()=>{setMonth(i.start.slice(0,7));}}>Review month</button></>}</td></tr>)}</tbody>
          </table></div>
          <p className={styles.note}>Hours difference compares tracked hours for the billing period with billed hours. Service dates come from the issued invoice. Issued invoice amounts never change when worklogs change.</p>
        </section>
        {visible.terms.length>0&&<section className="card cardPad" aria-labelledby="billing-terms"><h2 id="billing-terms">Contract terms</h2><ul className={styles.terms}>{visible.terms.map((t,i)=><li key={i}>{day(t.start)} to {day(t.end)} · {t.rate==null?"No rate on record":new Intl.NumberFormat("en-US",{style:"currency",currency:t.currency}).format(t.rate)+" / hour"} · {t.budget==null?"No fixed budget":"Fixed budget "+new Intl.NumberFormat("en-US",{style:"currency",currency:t.currency}).format(t.budget)}</li>)}</ul></section>}
        {range&&<section className="card cardPad"><details><summary>Worklogs for {month} ({visible.evidence?.length||0})</summary><p>Current saved entries in this client project and its subprojects. These may differ from issued invoice snapshots.</p>
          <div className={styles.scroller} tabIndex={0} role="region" aria-label="Client worklogs"><table className={styles.table}><thead><tr>{["Date","Project","Status","Hours"].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{visible.evidence?.map(row=><tr key={row.id}><td>{row.entry_date}</td><td>{row.project_name||"Project"}</td><td>{row.status}</td><td>{hours(Number(row.hours_worked)||0)}</td></tr>)}</tbody></table></div>
        </details></section>}
        <div className={styles.details}>
          <section className="card cardPad" aria-labelledby="unbilled-time"><h2 id="unbilled-time">Unbilled time</h2><p>Work outside issued invoice periods, valued at saved rates.</p>
            {visible.unbilled.length?<ul>{visible.unbilled.map(x=><li key={x.month}><strong>{x.month}</strong> · {hours(x.hours)} h · {money(x.amount)}{x.draftHours>0&&<small>{hours(x.draftHours)} h in draft</small>}{x.unpricedHours>0&&<small>{hours(x.unpricedHours)} h unpriced</small>}</li>)}</ul>:<p>No unbilled time.</p>}
          </section>
          {!range&&<section className="card cardPad" aria-labelledby="project-breakdown"><h2 id="project-breakdown">Project breakdown</h2><p>The report combines the client project and its subprojects. Each worklog is counted once.</p>
            <ul>{visible.projects.map(x=><li key={x.name}>{x.name} <strong>{hours(x.hours)} h</strong></li>)}</ul>
          </section>}
        </div>
      </>}
    </>}
  </SetuPage>;
}

export default function ClientBillingPage(){return <RequireOnboarding><Suspense fallback={<p>Loading client billing…</p>}><Report/></Suspense></RequireOnboarding>;}
