import { NextResponse } from "next/server";
import { payrollPeriodStatus } from "../../../../lib/financeReadiness";
import { closeRange } from "../../../../lib/monthClose";
import { requireRole } from "../../../../lib/api/gates";
import { buildClientBilling, scopedProjectIds, type ContractTerm, type BillingEntry, type BillingProject, type InvoiceRecord } from "../../../../lib/clientBilling";

const noCache={headers:{"Cache-Control":"private, no-store"}};
const reply=(body:object,status=200)=>NextResponse.json(body,{...noCache,status});
const PAGE=500;

export async function GET(req:Request){
  try {
    const gate=await requireRole<{org_id:string;is_active:boolean}>(req,["owner","admin"],"id,org_id,role,is_active");
    if(!gate.ok) return reply({ok:false,error:gate.status===401?"Sign in to view client billing.":"Owner or admin access is required."},gate.status);
    if(gate.profile.is_active!==true) return reply({ok:false,error:"An active owner or admin account is required."},403);
    const {supa,profile}=gate;
    const org=profile.org_id;
    const params=new URL(req.url).searchParams;
    const projectId=params.get("project");
    const month=params.get("month");
    const range=month?closeRange(month):null;
    if(month&&!range)return reply({ok:false,error:"Invalid billing month."},400);
    if(projectId&&!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(projectId))return reply({ok:false,error:"Invalid project."},400);
    const invoices:InvoiceRecord[]=[];
    for(let from=0;;from+=PAGE){
      let q=supa.from("project_exports").select("id,project_id,period_start,period_end,total_hours,total_amount,currency,is_paid,paid_at,metadata").eq("org_id",org).eq("export_type","invoice");
      if(projectId) q=q.eq("project_id",projectId);
      const {data,error}=await q.order("id").range(from,from+PAGE-1);
      if(error) throw error;
      invoices.push(...(data||[]) as InvoiceRecord[]);
      if(!data||data.length<PAGE) break;
    }
    const projects:BillingProject[]=[];
    for(let from=0;;from+=PAGE){
      const {data,error}=await supa.from("projects").select("id,name,parent_id").eq("org_id",org).order("id").range(from,from+PAGE-1);
      if(error) throw error;
      projects.push(...(data||[]) as BillingProject[]);
      if(!data||data.length<PAGE) break;
    }
    const invoicedProjectIds=new Set(invoices.map(r=>r.project_id));
    if(!projectId) return reply({ok:true,projects:projects.filter(p=>invoicedProjectIds.has(p.id)).map(({id,name})=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name))});
    const root=projects.find(p=>p.id===projectId&&invoicedProjectIds.has(p.id));
    if(!root) return reply({ok:false,error:"No client invoices found for this project."},404);
    if(new Set(invoices.map(r=>r.currency?.toUpperCase())).size!==1) return reply({ok:false,error:"This project has mixed invoice currencies; no combined total is shown."},422);
    const ids=scopedProjectIds(root.id,projects), entries:BillingEntry[]=[];
    for(let i=0;i<ids.length;i+=100){
      for(let from=0;;from+=PAGE){
        const {data,error}=await supa.from("v_time_entries").select("id,project_id,project_name,entry_date,status,hours_worked,hourly_rate_snapshot")
          .eq("org_id",org).in("project_id",ids.slice(i,i+100)).in("status",["approved","submitted","draft"]).order("id").range(from,from+PAGE-1);
        if(error) throw error;
        entries.push(...(data||[]) as BillingEntry[]);
        if(!data||data.length<PAGE) break;
      }
    }
    const {data:terms,error:termError}=await supa.from("project_budgets")
      .select("effective_from,effective_to,billing_rate,budget_amount,currency")
      .eq("org_id",org).eq("project_id",root.id).order("effective_from",{ascending:false});
    if(termError) throw termError;
    const report=buildClientBilling(root,projects,invoices,entries,(terms||[]) as ContractTerm[]);
    const documentIds=new Set<string>();
    for(let from=0;;from+=PAGE){
      const {data,error}=await supa.from("client_invoice_documents").select("export_id")
        .eq("org_id",org).eq("project_id",root.id).order("export_id").range(from,from+PAGE-1);
      if(error)throw error;
      for(const row of data)documentIds.add(row.export_id);
      if(data.length<PAGE)break;
    }
    // Payroll is an organization-wide period snapshot, not an invoice's payment state.
    // Match exact reporting boundaries; never imply a month was closed from a partial week.
    const payrollByPeriod=new Map<string,{id:string;status:"Paid"|"Closed"}>();
    if(report.invoiceRows.length){
      const first=report.invoiceRows[0].start;
      const last=report.invoiceRows.reduce((n,row)=>row.end>n?row.end:n,first);
      for(let from=0;;from+=PAGE){
        const {data,error}=await supa.from("payroll_runs").select("id,period_start,period_end,status")
          .eq("org_id",org).gte("period_start",first).lte("period_end",last)
          .in("status",["closed","locked","paid"]).order("id").range(from,from+PAGE-1);
        if(error) throw error;
        for(const run of data){
          const status=payrollPeriodStatus(run.status);
          if(status) payrollByPeriod.set(run.period_start+"|"+run.period_end,{id:run.id,status});
        }
        if(data.length<PAGE)break;
      }
    }
    const evidence=range?entries.filter(row=>row.entry_date>=range.start&&row.entry_date<=range.end).sort((a,b)=>a.entry_date.localeCompare(b.entry_date)).map(({id,entry_date,project_name,status,hours_worked})=>({id,entry_date,project_name,status,hours_worked})):undefined;
    return reply({ok:true,report:{...report,evidence,invoiceRows:report.invoiceRows.map(row=>({...row,pdfAvailable:documentIds.has(row.id),payroll:payrollByPeriod.get(row.start+"|"+row.end)||null}))}});
  } catch {
    return reply({ok:false,error:"Could not load client billing. Refresh to try again."},500);
  }
}
