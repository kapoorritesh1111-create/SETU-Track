"use client";
import { Suspense,useEffect,useRef,useState } from 'react';
import {useSearchParams} from 'next/navigation';
import RequireOnboarding from '../../../components/auth/RequireOnboarding';
import SetuPage from '../../../components/layout/SetuPage';
import Button from '../../../components/ui/Button';
import {supabase} from '../../../lib/supabaseBrowser';
import Image from "next/image";
import {hasSetuInvoiceBrand,money,type InvoiceDraft} from '../../../lib/clientInvoice';
import styles from './invoice.module.css';
type VisibleInvoice=Omit<InvoiceDraft,'profile'>&{issuer:string;client:string;recipient:string};
type Data={invoice:VisibleInvoice;issued:boolean;confirmation?:string};
function Invoice(){
 const search=useSearchParams(),project=search.get('project')||'',initialMonth=search.get('month')||'';
 const [month,setMonth]=useState(/^20\d\d-(0[1-9]|1[0-2])$/.test(initialMonth)?initialMonth:new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit'}).format(new Date()));
 const [data,setData]=useState<Data|null>(null),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [confirm,setConfirm]=useState(false);
 const [preview,setPreview]=useState('');
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 const sequence=useRef(0), endpoint='/api/reports/client-invoice';
 const request=async(url:string,init:RequestInit={})=>{
  const token=(await supabase.auth.getSession()).data.session?.access_token;
  if(!token)throw Error('Sign in to open client invoicing.');
  const result=await fetch(url,{...init,cache:'no-store',headers:{...init.headers,Authorization:'Bearer '+token}});
  if(!result.ok)throw Error((await result.json().catch(()=>({}))).error||'Could not load invoice.');
  return result;
 };
 const refresh=async()=>{
  const key=++sequence.current;setBusy(true);setData(null);setConfirm(false);setPreview('');setError('');setMessage('');
  try {const r=await request(endpoint+'?'+new URLSearchParams({project,month}));if(key===sequence.current)setData(await r.json());}
  catch(e){if(key===sequence.current)setError((e as Error).message);}
  finally{if(key===sequence.current)setBusy(false);}
 };
 useEffect(()=>{if(project&&month)void refresh();return ()=>{sequence.current++;};},[project,month]); // eslint-disable-line react-hooks/exhaustive-deps
 const issue=async()=>{
  if(!data?.confirmation||!confirm||busy)return;
  setBusy(true);setError('');setMessage('');
  try {
   const r=await request(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project,month,confirmation:data.confirmation})});
   setData(await r.json());setConfirm(false);setPreview('');setMessage('Invoice saved as outstanding. No email was sent.');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 const download=async(view=false)=>{
  if(busy)return;setBusy(true);setError('');
  try{
   const response=await request(endpoint+'?'+new URLSearchParams({project,month,format:'pdf'}));
   const url=URL.createObjectURL(await response.blob());
   if(view){setPreview(url);return;}
   const link=document.createElement('a');
   link.href=url;link.download=(data?.issued?'':'DRAFT-')+(data?.invoice.number||'invoice')+'.pdf';
   document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 const d=data?.invoice;
 const mail=d&&data.issued?'mailto:'+encodeURIComponent(d.recipient)+'?'+new URLSearchParams({subject:`SETU Groups LLC invoice ${d.number}`,body:`Hello,\n\nPlease find attached invoice ${d.number} for technology consulting services from ${d.start} through ${d.end}. The total is ${money(d.amount)} USD, due ${d.due}.\n\nThank you,\nSETU Groups LLC`}).toString().replace(/\+/g,'%20'):null;
 return <RequireOnboarding><SetuPage title="Client invoice" subtitle="Review a monthly invoice against approved time before issuing. Issuing saves the invoice; it does not send email.">
  <section className={styles.controls}><a href="/reports/client-billing">Back to Client Billing</a><label>Billing month <input type="month" value={month} disabled={busy} onChange={e=>setMonth(e.target.value)}/></label><Button disabled={busy||!project||!month} onClick={()=>void refresh()}>Refresh</Button></section>
  {!project&&<p>Select a project in Client Billing first.</p>}{busy&&<p role="status">Working on the invoice…</p>}
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {d&&<section className={styles.paper} aria-label="Invoice summary">
   <header><div>{hasSetuInvoiceBrand(d.issuer)?<Image src="/brand/setu-groups-invoice.jpg" alt="SETU Groups" width={180} height={45} unoptimized />:<p>{d.issuer}</p>}<h2>Invoice</h2></div><div><strong>{d.number}</strong><p>{data.issued?'Issued':'Draft · not for payment'}</p></div></header>
   <div className={styles.details}><div><small>Billed to</small><strong>{d.client}</strong></div><div><small>Service period</small><strong>{d.start} to {d.end}</strong></div><div><small>Issue date</small><strong>{d.issue}</strong></div><div><small>Payment due</small><strong>{d.due}</strong></div></div>
   <dl className={styles.totals}><div><dt>Approved hours</dt><dd>{d.hours.toFixed(2)}</dd></div><div><dt>Contract rate</dt><dd>{money(d.rate)} / hour</dd></div><div><dt>Invoice total</dt><dd>{money(d.amount)} USD</dd></div></dl>
   {!data.issued&&<><p>{d.pendingHours.toFixed(2)} draft or submitted hours are not included in the invoice total.</p>{d.blockers.length>0&&<ul>{d.blockers.map(b=><li key={b}>{b}</li>)}</ul>}</>}
   <div className={styles.actions}><Button disabled={busy} onClick={()=>preview?setPreview(''):void download(true)}>{preview?"Close PDF preview":"View PDF"}</Button><Button disabled={busy} onClick={()=>void download()}>{data.issued?'Download invoice PDF':'Download draft PDF'}</Button>
    {!data.issued&&!d.blockers.length&&(!confirm?<Button disabled={busy} onClick={()=>setConfirm(true)}>Review to issue</Button>:<>
     <p role="alert">Issue {d.number} for {money(d.amount)} USD? This saves a fixed invoice without emailing the customer.</p>
     <Button disabled={busy} onClick={()=>void issue()}>Confirm issue</Button><Button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</Button></>)}
    {mail&&<a className={styles.mail} href={mail}>Draft email to client</a>}</div>
   {preview&&<div className={styles.preview}><iframe title="SETU Track generated invoice PDF" src={preview}/><p>Can’t see the PDF on this device? Use the download button above.</p></div>}
   {mail&&<p>Attach the downloaded PDF, check the recipient and send from your SETU Groups mailbox.</p>}
  </section>}
 </SetuPage></RequireOnboarding>;
}
export default function Page(){return <Suspense fallback={<p>Loading invoice…</p>}><Invoice/></Suspense>;}
