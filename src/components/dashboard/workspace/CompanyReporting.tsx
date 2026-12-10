"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { WeeklyHours } from "../../../lib/projectPerformance";
import WeeklyHoursChart from "../../reports/WeeklyHoursChart";
import { businessDate, closeRange, type MonthClose } from "../../../lib/monthClose";
import { supabase } from "../../../lib/supabaseBrowser";
import styles from "../../../app/reports/close/close.module.css";

export default function CompanyReporting() {
  const month=businessDate().slice(0,7);
  const [result,setResult]=useState<{data?:(MonthClose & {weeks:WeeklyHours[]}); failed?:boolean}>();
  useEffect(()=>{
    const controller=new AbortController();
    void (async()=>{
      const {data}=await supabase.auth.getSession();
      if(!data.session) throw Error("No session");
      const response=await fetch("/api/reports/month-close?"+new URLSearchParams({month}),{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store",signal:controller.signal});
      if(!response.ok) throw Error("No summary");
      const {summary}=await response.json();
      if(!controller.signal.aborted)setResult({data:summary});
    })().catch(()=>{if(!controller.signal.aborted)setResult({failed:true});});
    return ()=>controller.abort();
  },[month]);
  const data=result?.data, range=closeRange(month);
  const currencies=new Set([...(data?.invoiced||[]),...(data?.paid||[])].map(row=>row.currency));
  const priced=data?.candidates.filter(c=>c.monthAmount!==null)||[];
  if(priced.length)currencies.add("USD");
  return <section className="card cardPad" style={{marginBottom:12}} aria-labelledby="company-month-review">
    <h2 id="company-month-review">Month-end review</h2>
    <p>See what’s waiting on time, payroll or client billing.</p>
    <Link className="btn btnPrimary" href="/reports/close">Close the Month</Link>
    {!result?<p role="status">Loading this month’s figures…</p>:result.failed?<p>Couldn’t load the overview. Open Close the Month to retry.</p>:null}
    {data&&range&&<div className={styles.grid} style={{marginTop:12,marginBottom:0}}>
      <WeeklyHoursChart weeks={data.weeks} range={range} summarize/>
      <section className="analyticsPanel" aria-label="Client billing this month">
        <h3>Client billing this month</h3>
        <p className="muted">Paid is included in invoiced. Estimates are only shown where a contract rate covers the month.</p>
        {!currencies.size&&<p>No invoice amounts or approved estimates for this month.</p>}
        {[...currencies].sort().map(currency=>{
          const estimates=currency==="USD"&&priced.length?[["Approved estimate",priced.reduce((n,c)=>n+(c.monthAmount||0),0),"approved-uninvoiced"] as const]:[];
          const values=[...estimates,["Invoiced",data.invoiced.find(x=>x.currency===currency)?.amount||0,"invoiced-"+currency] as const,["Paid",data.paid.find(x=>x.currency===currency)?.amount||0,"paid-"+currency] as const];
          const max=Math.max(1,...values.map(([,n])=>n));
          return <div key={currency}><h4>{currency}</h4>{values.map(([label,amount,id])=><Link key={id} className={styles.bar} href={`/reports/close?month=${month}#${id}`}><span>{label}</span><strong>{new Intl.NumberFormat("en-US",{style:"currency",currency}).format(amount)}</strong><span className={styles.track} aria-hidden="true"><span style={{width:`${Math.max(0,amount)/max*100}%`}}/></span></Link>)}</div>;
        })}
      </section>
    </div>}
  </section>;
}
