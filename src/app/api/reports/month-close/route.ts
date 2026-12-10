import { weeklyHours } from "../../../../lib/projectPerformance";
import { NextResponse } from "next/server";
import { requireRole } from "../../../../lib/api/gates";
import { businessDate, closeRange, summarizeMonth, type CloseEntry, type CloseInvoice, type CloseProject, type CloseRun, type CloseTerm } from "../../../../lib/monthClose";

const headers = { "Cache-Control": "private, no-store" };
const reply = (body:object,status=200) => NextResponse.json(body,{status,headers});
async function readAll<T>(query:(from:number,to:number)=>PromiseLike<{data:unknown[]|null; error:unknown}>):Promise<T[]> {
  const result:T[] = [];
  for (let from=0;;from+=500) {
    const {data,error}=await query(from,from+499);
    if(error) throw error;
    const rows=(data||[]) as T[];
    result.push(...rows);
    if(rows.length<500) return result;
  }
}

export async function GET(req:Request) {
  try {
    const gate=await requireRole<{org_id:string;is_active:boolean}>(req,["owner","admin"],"id,org_id,role,is_active");
    if(!gate.ok) return reply({error:gate.status===401?"Sign in to review month close.":"Owner or admin access is required."},gate.status);
    if(!gate.profile.is_active) return reply({error:"An active account is required."},403);
    const month=new URL(req.url).searchParams.get("month")||"";
    const range=closeRange(month);
    if(!range) return reply({error:"Select a valid month."},400);
    const {supa,profile}=gate;
    const org=profile.org_id;
    const [entries,projects,invoices,runs,configured,terms,people,members]=await Promise.all([
      readAll<CloseEntry>((f,t)=>supa.from("v_time_entries").select("id,user_id,project_id,entry_date,status,hours_worked").eq("org_id",org).gte("entry_date",range.start).lte("entry_date",range.end).in("status",["draft","submitted","rejected","approved"]).order("id").range(f,t)),
      readAll<CloseProject>((f,t)=>supa.from("projects").select("id,name,parent_id,is_active").eq("org_id",org).order("id").range(f,t)),
      readAll<CloseInvoice>((f,t)=>supa.from("project_exports").select("id,project_id,period_start,period_end,total_amount,currency,is_paid,metadata").eq("org_id",org).eq("export_type","invoice").lte("period_start",range.end).gte("period_end",range.start).order("id").range(f,t)),
      readAll<CloseRun>((f,t)=>supa.from("payroll_runs").select("id,period_start,period_end,status,total_amount,currency").eq("org_id",org).lte("period_start",range.end).gte("period_end",range.start).order("id").range(f,t)),
      readAll<{project_id:string}>((f,t)=>supa.from("client_invoice_profiles").select("project_id").eq("org_id",org).order("project_id").range(f,t)),
      readAll<CloseTerm>((f,t)=>supa.from("project_budgets").select("project_id,effective_from,effective_to,billing_rate,currency").eq("org_id",org).order("id").range(f,t)),
      readAll<{id:string;full_name:string}>((f,t)=>supa.from("profiles").select("id,full_name").eq("org_id",org).eq("is_active",true).order("id").range(f,t)),
      readAll<{profile_id:string;project_id:string}>((f,t)=>supa.from("project_members").select("profile_id,project_id").eq("org_id",org).eq("is_active",true).order("id").range(f,t)),
    ]);
    const active=new Set(projects.filter(p=>p.is_active).map(p=>p.id));
    const assigned=new Set(members.filter(m=>active.has(m.project_id)).map(m=>m.profile_id));
    const today=businessDate();
    return reply({summary:{weeks:weeklyHours(entries.map(e=>({...e,project_name:null,full_name:null,hourly_rate_snapshot:null})),range,today),...summarizeMonth({month,today,entries,projects,invoices,runs,configured:configured.map(c=>c.project_id),terms,assignedPeople:people.filter(p=>assigned.has(p.id)).map(p=>({id:p.id,name:p.full_name||"Unnamed team member"}))})}});
  } catch {
    return reply({error:"Could not load month close. Try again."},500);
  }
}
