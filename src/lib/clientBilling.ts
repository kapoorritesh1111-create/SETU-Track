export type BillingProject = { id:string; name:string; parent_id:string|null };
export type InvoiceRecord = {
  id:string; project_id:string; period_start:string; period_end:string; total_hours:number|string;
  total_amount:number|string; currency:string; is_paid:boolean; paid_at:string|null; metadata:unknown;
};
export type BillingEntry = { id:string; project_id:string; entry_date:string; project_name?:string|null; status:string|null; hours_worked:number|string; hourly_rate_snapshot:number|string|null };
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export function scopedProjectIds(root:string, projects:ReadonlyArray<Pick<BillingProject,"id"|"parent_id">>){
  const ids=new Set([root]);
  const byParent=new Map<string,string[]>();
  for(const p of projects) if(p.parent_id) byParent.set(p.parent_id,[...(byParent.get(p.parent_id)||[]),p.id]);
  const queue=[root];
  for(let i=0;i<queue.length;i++) for(const id of byParent.get(queue[i])||[]) if(!ids.has(id)){ids.add(id);queue.push(id);}
  return [...ids];
}
export function lastDayFollowingMonth(periodEnd:string):string|null{
  const parts=/^(\d{4})-(\d{2})-\d{2}$/.exec(periodEnd);
  if(!parts||Number(parts[2])<1||Number(parts[2])>12) return null;
  return new Date(Date.UTC(Number(parts[1]),Number(parts[2])+1,0)).toISOString().slice(0,10);
}
function metadataString(metadata:unknown, key:string){
  if(!metadata||typeof metadata!=="object") return null;
  const value=(metadata as Record<string,unknown>)[key];
  return typeof value==="string"&&value.trim()?value.trim():null;
}
export type ContractTerm={effective_from:string|null;effective_to:string|null;billing_rate:number|string|null;budget_amount:number|string|null;currency:string|null};
export function buildClientBilling(root:BillingProject,projects:BillingProject[],records:InvoiceRecord[],entries:BillingEntry[],terms:ContractTerm[]=[]){
  const ids=new Set(scopedProjectIds(root.id,projects));
  const bills=records.filter(r=>r.project_id===root.id);
  const currencies=new Set(bills.map(r=>r.currency?.toUpperCase()));
  if(currencies.size!==1 || ![...currencies][0]?.match(/^[A-Z]{3}$/)) throw Error("Invoice currencies cannot be combined in one client report.");
  const currency=[...currencies][0];
  const time=entries.filter(e=>ids.has(e.project_id)&&["approved","submitted","draft"].includes(e.status||""));
  const invoiceRows=bills.map(r=>{
    const hours=Number(r.total_hours), amount=Number(r.total_amount);
    const matched=round(time.filter(e=>e.entry_date>=r.period_start&&e.entry_date<=r.period_end).reduce((s,e)=>s+Number(e.hours_worked),0));
    return {id:r.id, number:metadataString(r.metadata,"invoice_number"), issued:metadataString(r.metadata,"invoice_date"),
      due:metadataString(r.metadata,"due_date"), expected:metadataString(r.metadata,"expected_payment_date")||lastDayFollowingMonth(r.period_end),
      paidDate:r.paid_at?.slice(0,10)||null,paid:r.is_paid===true, start:r.period_start,end:r.period_end,hours,amount,
      serviceStart:metadataString(r.metadata,"service_start")||r.period_start,serviceEnd:metadataString(r.metadata,"service_end")||r.period_end,
      trackedHours:matched,differenceHours:round(matched-hours)};
  }).sort((a,b)=>a.start.localeCompare(b.start));
  const grouped=new Map<string,{month:string;hours:number;amount:number;draftHours:number;unpricedHours:number}>();
  const totalsByProject=new Map<string,number>();
  for(const e of time){
    const hours=Number(e.hours_worked||0);
    totalsByProject.set(e.project_id,(totalsByProject.get(e.project_id)||0)+hours);
    if(invoiceRows.some(r=>e.entry_date>=r.start&&e.entry_date<=r.end)) continue;
    const month=e.entry_date.slice(0,7), rate=Number(e.hourly_rate_snapshot??0);
    const p=grouped.get(month)||{month,hours:0,amount:0,draftHours:0,unpricedHours:0};
    p.hours+=hours;
    if (Number.isFinite(rate)&&rate>0) p.amount+=rate*hours; else p.unpricedHours+=hours;
    if(e.status==="draft") p.draftHours+=hours;
    grouped.set(month,p);
  }
  const unbilled=[...grouped.values()].sort((a,b)=>a.month.localeCompare(b.month)).map(r=>({...r,hours:round(r.hours),amount:round(r.amount),draftHours:round(r.draftHours),unpricedHours:round(r.unpricedHours)}));
  const invoicedAmount=round(invoiceRows.reduce((n,r)=>n+r.amount,0)), paidAmount=round(invoiceRows.filter(r=>r.paid).reduce((n,r)=>n+r.amount,0));
  const unbilledAmount=round(unbilled.reduce((n,r)=>n+r.amount,0)), unbilledHours=round(unbilled.reduce((n,r)=>n+r.hours,0));
  return {
    project:{id:root.id,name:root.name}, currency, invoiceRows, unbilled,
    terms:terms.map(t=>({start:t.effective_from,end:t.effective_to,rate:t.billing_rate==null?null:Number(t.billing_rate),budget:Number(t.budget_amount||0)>0?Number(t.budget_amount):null,currency:t.currency||currency})),
    projects:projects.filter(p=>ids.has(p.id)&&(p.id!==root.id||totalsByProject.has(p.id))).map(p=>({name:p.name,hours:round(totalsByProject.get(p.id)||0)})).sort((a,b)=>b.hours-a.hours||a.name.localeCompare(b.name)),
    totals:{invoicedAmount,paidAmount,outstandingAmount:round(invoicedAmount-paidAmount),unbilledAmount,unbilledHours,recordedAmount:round(invoicedAmount+unbilledAmount),
      invoicedHours:round(invoiceRows.reduce((n,r)=>n+r.hours,0)),trackedHours:round(time.reduce((n,r)=>n+Number(r.hours_worked||0),0)),
      paidHours:round(invoiceRows.filter(r=>r.paid).reduce((n,r)=>n+r.hours,0))},
  };
}
export type BillingReport=ReturnType<typeof buildClientBilling>;
