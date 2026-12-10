import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireRole } from '../../../../lib/api/gates';
import { calculateInvoice, monthDates, type InvoiceDraft, type InvoiceProfile } from '../../../../lib/clientInvoice';
import { buildInvoiceReadiness } from '../../../../lib/financeReadiness';
import { scopedProjectIds } from '../../../../lib/clientBilling';
import { invoicePdf } from '../../../../lib/exports/clientInvoicePdf';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const json=(v:object,status=200)=>NextResponse.json(v,{status,headers});
const error=(message:string,status=400)=>json({error:message},status);
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const publicDraft=({profile,...d}:InvoiceDraft)=>({...d,issuer:profile.issuer,client:profile.client,recipient:profile.recipient});
async function handle(req:Request, issue:boolean){
 try{
  const g=await requireRole<{id:string;org_id:string;is_active:boolean}>(req,['owner','admin'],'id,org_id,role,is_active');
  if(!g.ok)return error(g.status===401?'Sign in to open client invoicing.':'Owner or admin access is required.',g.status);
  if(!g.profile.is_active)return error('An active account is required.',403);
  const {supa,profile:gProfile}=g, org=gProfile.org_id, query=new URL(req.url).searchParams;
  const body=issue?await req.json().catch(()=>({})):{};
  const project=issue?body.project:query.get('project'), month=issue?body.month:query.get('month');
  if(typeof project!=='string'||!uuid.test(project)||typeof month!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return error('Select a client project and billing month.');
  const range=monthDates(month), pdf=query.get('format')==='pdf';
  const render=(d:InvoiceDraft,draft:boolean)=>{
   const pdfBody=new Uint8Array(invoicePdf(d,draft));
   const name=d.number.replace(/[^a-z0-9-]/gi,'');
   return new Response(pdfBody,{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${draft?'DRAFT-':''}${name}.pdf"`,'X-Content-Type-Options':'nosniff'}});
  };
  const [setting,issued]=await Promise.all([
   supa.from('client_invoice_profiles').select('details').eq('org_id',org).eq('project_id',project).maybeSingle(),
   supa.from('client_invoice_documents').select('snapshot,export_id').eq('org_id',org).eq('project_id',project).eq('billing_month',range.start).maybeSingle()
  ]);
  if(setting.error||issued.error)throw new Error('configuration unavailable');
  if(issued.data){
   if(issue)return error('An invoice already exists for this month. Download the saved invoice.',409);
   const d=issued.data.snapshot as InvoiceDraft;
   return pdf?render(d,false):json({invoice:publicDraft(d),issued:true});
  }
  if(!setting.data)return error('This project is not configured for client invoicing.',404);
  const config=setting.data.details as InvoiceProfile;
  if(config.currency!=='USD'||!/^[-A-Z0-9]{2,22}-$/.test(config.prefix)||!config.issuer||!config.client||
    !/^\S+@[^@\s]+\.[^@\s]+$/.test(config.recipient)||!/^\d{9}$/.test(config.payment.routing)||!/^\d{5,20}$/.test(config.payment.account))
    return error('The billing profile is incomplete. Ask your account administrator to review it.',422);
  const orgProjects:{id:string;parent_id:string|null;is_active:boolean}[]=[];
  for(let from=0;;from+=500){
   const x=await supa.from('projects').select('id,parent_id,is_active').eq('org_id',org).order('id').range(from,from+499);
   if(x.error)throw x.error;orgProjects.push(...x.data);if(x.data.length<500)break;
  }
  if(!orgProjects.some(p=>p.id===project&&p.is_active))return error('Active client project not found.',404);
  const numbers:string[]=[];let overlaps=false;
  for(let from=0;;from+=500){
   const x=await supa.from('project_exports').select('project_id,period_start,period_end,metadata').eq('org_id',org).eq('export_type','invoice').order('id').range(from,from+499);
   if(x.error)throw x.error;
   for(const item of x.data){
    if(item.project_id===project&&item.period_start<=range.end&&item.period_end>=range.start) overlaps=true;
    if(typeof item.metadata?.invoice_number==='string')numbers.push(item.metadata.invoice_number);
   }
   if(x.data.length<500)break;
  }
  if(overlaps)return error('This period is already invoiced. Use Client Billing to see the existing record.',409);
  const seq=numbers.reduce((n,s)=>s.startsWith(config.prefix)&&/^\d{1,8}$/.test(s.slice(config.prefix.length))?Math.max(n,Number(s.slice(config.prefix.length))):n,0)+1;
  const number=config.prefix+String(seq).padStart(3,'0');
  const rateResult=await supa.from('project_budgets').select('billing_rate,currency,effective_from,effective_to').eq('org_id',org).eq('project_id',project);
  if(rateResult.error)throw rateResult.error;
  const terms=rateResult.data.filter(t=>t.effective_from<=range.end&&(!t.effective_to||t.effective_to>=range.start));
  const rate=terms.length===1&&terms[0].currency==='USD'&&terms[0].effective_from<=range.start&&(!terms[0].effective_to||terms[0].effective_to>=range.end)?Number(terms[0].billing_rate):null;
  const rows:{id:string;status:string;hours_worked:number|string;entry_date:string}[]=[];
  const ids=scopedProjectIds(project,orgProjects);
  for(let i=0;i<ids.length;i+=100)for(let from=0;;from+=500){
   const x=await supa.from('v_time_entries').select('id,status,hours_worked,entry_date').eq('org_id',org)
    .in('project_id',ids.slice(i,i+100)).gte('entry_date',range.start).lte('entry_date',range.end)
    .in('status',['approved','submitted','draft']).order('id').range(from,from+499);
   if(x.error)throw x.error; rows.push(...x.data); if(x.data.length<500)break;
  }
  const date = today();
  const d=calculateInvoice(config,number,month,date,rate,rows);
  // Readiness metadata is presentation-only: preserve the issuance payload and its existing inputs.
  const digest=createHash('sha256').update(JSON.stringify({d,rows:rows.map(({id,status,hours_worked})=>({id,status,hours_worked}))})).digest('hex');
  if(issue){
   if(d.blockers.length)return error(d.blockers[0],422);
   if(typeof body.confirmation!=='string'||body.confirmation!==digest)return error('The draft changed. Refresh and review it before issuing.',409);
   const out=await supa.rpc('issue_client_invoice',{p_org:org,p_project:project,p_actor:gProfile.id,p_hash:digest,p_snapshot:d});
   if(out.error?.code==='40001')return error('Approved hours or contract terms changed. Refresh and review before issuing.',409);
   if(out.error?.code==='23505')return error('An invoice already exists or its number was reserved. Refresh the report.',409);
   if(out.error)throw out.error;
   return json({invoice:publicDraft(d),issued:true},201);
  }
  return pdf?render(d,true):json({invoice:publicDraft(d),issued:false,confirmation:digest,readiness:buildInvoiceReadiness(rows,date,range.end)});
 }catch{
  return error('Could not open this invoice. Try again or contact support.',500);
 }
}
export const GET=(req:Request)=>handle(req,false);
export const POST=(req:Request)=>handle(req,true);
