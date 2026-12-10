"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import RequireOnboarding from "../../../components/auth/RequireOnboarding";
import SetuPage from "../../../components/layout/SetuPage";
import { useProfile } from "../../../lib/useProfile";
import { supabase } from "../../../lib/supabaseBrowser";
import { businessDate, closeRange, type MonthClose } from "../../../lib/monthClose";
import { formatDateRange, formatHours } from "../../../lib/format";
import { payrollPeriodStatus } from "../../../lib/financeReadiness";
import styles from "./close.module.css";

const money=(value:number,currency:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency}).format(value);
const rangeLink=(path:string,start:string,end:string,extra:Record<string,string>={})=>path+"?"+new URLSearchParams({preset:"custom",start,end,...extra});
const billingLink=(month:string,project?:string)=>"/reports/client-billing?"+new URLSearchParams({month,...(project?{project}:{})});
function Close() {
  const router=useRouter();
  const requested=useSearchParams().get("month");
  const today=businessDate();
  const current=today.slice(0,7);
  const month=requested&&closeRange(requested)?requested:current;
  const {loading,profile,error}=useProfile();
  const role=profile?.role;
  const allowed=profile?.is_active===true&&(role==="owner"||role==="admin");
  const [nonce,recheck]=useState(0);
  const key=JSON.stringify([profile?.id,profile?.org_id,month,nonce]);
  const [response,setResponse]=useState<{key:string; data?:MonthClose; error?:string}>();
  useEffect(()=>{
    if(!allowed) return;
    const controller=new AbortController();
    void (async()=>{
      const {data}=await supabase.auth.getSession();
      if(!data.session) throw Error("Sign in to review month close.");
      const res=await fetch("/api/reports/month-close?"+new URLSearchParams({month}),{headers:{Authorization:"Bearer "+data.session.access_token},signal:controller.signal,cache:"no-store"});
      if(!res.ok) throw Error(res.status===401?"Sign in again to review month close.":"Could not load month close.");
      const payload=await res.json();
      if(!controller.signal.aborted) setResponse({key,data:payload.summary});
    })().catch(err=>{if(!controller.signal.aborted)setResponse({key,error:err.message});});
    return ()=>controller.abort();
  },[allowed,key,month]);
  const result=response?.key===key?response:undefined;
  const s=result?.data;
  const chartCurrencies=new Set([...(s?.invoiced||[]),...(s?.paid||[]),...(s?.overdue||[])].map(x=>x.currency));
  const estimated=(s?.candidates||[]).filter(x=>x.monthAmount!==null);
  if(estimated.length) chartCurrencies.add("USD");
  const compare=(['draft','submitted','rejected'] as const).some(status=>!!s?.counts[status]);
  return <SetuPage title="Close the Month" subtitle="Review time, payroll and client billing in one place. Nothing is closed, paid or sent from this page.">
    {error?<p role="alert">Couldn’t load your workspace profile.</p>:loading?<p role="status">Loading workspace…</p>:!allowed?<p role="alert">Owner or admin access is required.</p>:<>
      <section className="setuCommandHero">
        <div><div className="setuSectionEyebrow">Month-end review</div><h2 className="setuCommandTitle">{formatDateRange(closeRange(month)?.start,closeRange(month)?.end)}</h2>
        <p className="setuCommandText">{s?.futureMonth?"Future period":s?.inProgress?"Current period · future drafts are excluded from elapsed time":"Past period · payroll and billing statuses are shown separately"}</p></div>
        <div className={styles.controls}><label>Month <input className="input" type="month" min="2000-01" max="2099-12" value={month} onChange={e=>{if(closeRange(e.target.value))router.replace("/reports/close?"+new URLSearchParams({month:e.target.value}));}} /></label><button className="btn btnSecondary btnSm" onClick={()=>recheck(n=>n+1)}>Refresh</button></div>
      </section>
      {!result?<p role="status">Checking the selected month…</p>:result.error?<div className="card cardPad" role="alert">{result.error} <button className="btn btnSecondary btnSm" onClick={()=>recheck(n=>n+1)}>Try again</button></div>:s&&<>
        <div className={styles.grid}>
          <section className="card cardPad"><div className="setuSectionEyebrow">01 · Check time</div><h2>Time &amp; Approvals</h2>
            <p>{compare?"Some entries still need attention.":"No draft, returned or submitted entries for elapsed days."}</p>
            <dl className={styles.stats}>
              <div><dt>Draft</dt><dd>{formatHours(s.hours.draft)} h <small>({s.counts.draft})</small></dd></div>
              <div><dt>Awaiting approval</dt><dd>{formatHours(s.hours.submitted)} h <small>({s.counts.submitted})</small></dd></div>
              <div><dt>Returned</dt><dd>{formatHours(s.hours.rejected)} h <small>({s.counts.rejected})</small></dd></div>
              <div><dt>Approved</dt><dd>{formatHours(s.hours.approved)} h</dd></div>
            </dl>
            {s.hours.future>0&&<p className="muted">{formatHours(s.hours.future)} h in future drafts. Not counted above.</p>}
            {!s.futureMonth&&s.noTime.length>0&&<details><summary>{s.noTime.length} currently assigned {s.noTime.length===1?"person":"people"} with no elapsed time logged</summary><p className="muted">Current assignments only. This is a check, not a determination that time was owed.</p><ul>{s.noTime.map(p=><li key={p.id}>{p.name}</li>)}</ul></details>}
            <div className={styles.links}>{!s.futureMonth&&<Link href={rangeLink("/approvals",s.start,s.end,{scope:"all",through:today})}>Review submitted time</Link>}<Link href={rangeLink("/analytics",s.start,s.end)}>Project Performance</Link></div>
          </section>
          <section className="card cardPad"><div className="setuSectionEyebrow">02 · Check payroll</div><h2>Payroll</h2>
            <p>{s.payroll.length?"Saved payroll runs overlapping this month. A closed run does not mean payment was recorded.":"No saved payroll runs overlap this month. Approved time is not a payroll run."}</p>
            {s.payroll.length>0&&<ul className={styles.runs}>{s.payroll.map(run=><li key={run.id}><Link href={"/reports/payroll-runs/"+encodeURIComponent(run.id)}>{formatDateRange(run.period_start,run.period_end)}</Link><span>{payrollPeriodStatus(run.status)||"Open"} · {money(Number(run.total_amount)||0,run.currency||"USD")}</span></li>)}</ul>}
            <div className={styles.links}><Link href={rangeLink("/reports/payroll",s.start,s.end,{period_scope:"open_and_closed"})}>Review payroll for this month</Link></div>
          </section>
        </div>
        <section className="card cardPad"><div className="setuSectionEyebrow">03 · Check billing</div><h2>Client Billing</h2>
          <p>{s.issuedCount} issued · {s.outstandingCount} outstanding, of which {s.overdueCount} overdue. Overdue uses the recorded invoice due date, not payroll or an estimated payment date.</p>
          {s.candidates.length>0&&<ul id="approved-uninvoiced" className={styles.runs}>{s.candidates.map(c=><li key={c.id}><Link href={c.billingBlocked?billingLink(month,c.id):"/reports/client-invoice?"+new URLSearchParams({month,project:c.id})}>{c.name}</Link><span>{formatHours(c.hours)} h approved, not covered by an issued invoice · {c.billingBlocked?"Review overlapping invoice":c.monthAmount===null?"Rate needs review":money(c.monthAmount,"USD")+" estimate"}</span></li>)}</ul>}
          {s.unassignedBillingHours>0&&<p className="muted">{formatHours(s.unassignedBillingHours)} h approved on projects without a configured billing profile; not counted as billable.</p>}
          {s.ambiguousBillingHours>0&&<p className="muted">{formatHours(s.ambiguousBillingHours)} h excluded because more than one billing profile covers the same project.</p>}
          <div className={styles.links}><Link href={billingLink(month)}>Review client billing and PDFs</Link></div>
        </section>
        {chartCurrencies.size>0&&<section className="card cardPad"><h2>From approved work to payment</h2><p>Approved, uninvoiced estimates and saved invoices for periods overlapping this month. Invoiced includes paid; these bars aren’t additive. Currencies are shown separately.</p>
          {[...chartCurrencies].sort().map(currency=>{
            const values=[
              ...(currency==="USD"&&estimated.length?[["Approved, uninvoiced estimate",estimated.reduce((n,c)=>n+(c.monthAmount||0),0)] as const]:[]),
              ["Invoiced",s.invoiced.find(x=>x.currency===currency)?.amount||0] as const,
              ["Paid",s.paid.find(x=>x.currency===currency)?.amount||0] as const,
              ["Overdue",s.overdue.find(x=>x.currency===currency)?.amount||0] as const,
            ];
            const max=Math.max(1,...values.map(([,n])=>n));
            const groups = [
              ["Invoiced",s.invoices.filter(row=>row.currency?.toUpperCase()===currency)],
              ["Paid",s.invoices.filter(row=>row.currency?.toUpperCase()===currency&&row.status==="Paid")],
              ["Overdue",s.invoices.filter(row=>row.currency?.toUpperCase()===currency&&row.status==="Overdue")],
            ] as const;
            return <div key={currency} className={styles.chart}><h3>{currency}</h3>{values.map(([label,amount])=><Link key={label} href={label==="Approved, uninvoiced estimate"?"#approved-uninvoiced":"#"+label.toLowerCase()+"-"+currency} className={styles.bar}><span>{label}</span><strong>{money(amount,currency)}</strong><span className={styles.track} aria-hidden="true"><span style={{width:`${100*Math.max(0,amount)/max}%`}} /></span></Link>)}
              {groups.map(([label,rows])=><details id={label.toLowerCase()+"-"+currency} key={label}><summary>{label} · {rows.length} {rows.length===1?"invoice":"invoices"}</summary>
                {rows.length>0&&<ul className={styles.runs}>{rows.map(row=><li key={row.id}><Link href={billingLink(month,row.projectId)}>{row.projectName}</Link><span>{money(row.amount,currency)} · {row.status}</span></li>)}</ul>}
              </details>)}
            </div>;
          })}
        </section>}
      </>}
    </>}
  </SetuPage>;
}

export default function MonthClosePage() {
  return <RequireOnboarding><Suspense fallback={<SetuPage title="Close the Month"><p role="status">Loading…</p></SetuPage>}><Close /></Suspense></RequireOnboarding>;
}
