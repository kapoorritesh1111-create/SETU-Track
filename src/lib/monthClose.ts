export type CloseEntry = { id: string; user_id: string; project_id: string | null; entry_date: string; status: string; hours_worked: number | string | null };
export type CloseProject = { id: string; name: string; parent_id: string | null; is_active: boolean };
export type CloseInvoice = { id: string; project_id: string; period_start: string; period_end: string; total_amount: number | string; currency: string; is_paid: boolean; metadata: unknown };
export type CloseRun = { id: string; period_start: string; period_end: string; status: string; total_amount: number | string; currency: string };
export type CloseTerm = { project_id: string; effective_from: string; effective_to: string | null; billing_rate: number | string | null; currency: string };
export const businessDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function closeRange(month: string) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [year, monthNumber] = month.split("-").map(Number);
  return { start: month + "-01", end: new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10) };
}

const cents = (value: number | string | null) => Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) : 0;
const amountByCurrency = (rows: ReadonlyArray<{currency:string;total_amount:number|string}>) => {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const currency = row.currency?.toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency || "")) continue;
    totals.set(currency, (totals.get(currency) || 0) + cents(row.total_amount));
  }
  return [...totals].sort(([a],[b])=>a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount: amount / 100 }));
};

export function invoicePayment(invoice: Pick<CloseInvoice,"is_paid"|"metadata">, today: string) {
  const due = (invoice.metadata as {due_date?:unknown} | null)?.due_date;
  return invoice.is_paid === true ? "Paid" : typeof due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(due) && Number.isFinite(Date.parse(due)) && new Date(due).toISOString().slice(0,10) === due && due < today ? "Overdue" : "Outstanding";
}

export function summarizeMonth(input: { month: string; today: string; entries: CloseEntry[]; projects: CloseProject[]; invoices: CloseInvoice[]; runs: CloseRun[]; configured: string[]; terms: CloseTerm[]; assignedPeople: {id:string; name:string}[] }) {
  const {month,today,entries,projects,invoices,runs,configured,terms,assignedPeople} = input;
  const range = closeRange(month);
  if (!range) throw Error("Invalid month");
  const byProject = new Map(projects.map(p=>[p.id,p]));
  const overlaps = (start:string,end:string) => start <= range.end && end >= range.start;
  const issued = invoices.filter(i=>overlaps(i.period_start,i.period_end));
  const paid = issued.filter(i=>i.is_paid === true);
  const overdue = issued.filter(i=>invoicePayment(i,today)==="Overdue");
  const blockers = { draft: 0, submitted: 0, rejected: 0, future: 0, approved: 0 };
  const counts = { draft: 0, submitted: 0, rejected: 0 };
  const activePeople = new Set<string>();
  const configuredSet = new Set(configured);
  const paths = new Map<string, string[]>();
  const pathFor = (id: string) => {
    const known = paths.get(id);
    if (known) return known;
    const path = new Set<string>();
    let next: string | null = id;
    while (next && !path.has(next)) { path.add(next); next=byProject.get(next)?.parent_id ?? null; }
    const result = [...path];
    paths.set(id,result);
    return result;
  };
  const out = new Map<string, { name:string; hours:number; monthAmount:number|null; billingBlocked:boolean }>();
  let unmapped = 0, overlapping = 0;
  for (const entry of entries) {
    if (!overlaps(entry.entry_date,entry.entry_date)) continue;
    const hours = Math.max(0,cents(entry.hours_worked));
    if (entry.entry_date > today) { if(entry.status==="draft") blockers.future += hours; continue; }
    if (hours && entry.status !== "rejected") activePeople.add(entry.user_id);
    if (entry.status === "draft" || entry.status === "submitted" || entry.status === "rejected") {
      blockers[entry.status] += hours; counts[entry.status]++;
    }
    if (entry.status !== "approved") continue;
    blockers.approved += hours;
    const configuredPath = entry.project_id ? pathFor(entry.project_id).filter(id=>configuredSet.has(id)&&byProject.get(id)?.is_active) : [];
    const owner = configuredPath[0];
    if (!owner) { unmapped+=hours; continue; }
    if (configuredPath.length > 1) { overlapping+=hours; continue; } // Never double-count under nested billing profiles.
    const billingPeriods = issued.filter(i=>i.project_id===owner);
    if (billingPeriods.some(i=>entry.entry_date>=i.period_start&&entry.entry_date<=i.period_end)) continue;
    const row=out.get(owner)||{name:byProject.get(owner)?.name||"Client project",hours:0,monthAmount:null,billingBlocked:billingPeriods.length>0};
    row.hours+=hours;
    out.set(owner,row);
  }
  const candidates = [...out].map(([id, r])=>{
    const covering = terms.filter(t=>t.project_id===id && t.effective_from<=range.end && (!t.effective_to||t.effective_to>=range.start));
    const term = covering.length===1 ? covering[0] : null;
    const rate = term?.currency==="USD" && term.effective_from<=range.start && (!term.effective_to||term.effective_to>=range.end) ? Number(term.billing_rate) : 0;
    return { id, ...r, hours:r.hours/100, monthAmount: !r.billingBlocked && Number.isFinite(rate) && rate>0 ? Math.round(r.hours*rate)/100 : null };
  }).sort((a,b)=>a.name.localeCompare(b.name));
  return {
    ...range, inProgress: today >= range.start && today <= range.end, futureMonth: today < range.start,
    hours: Object.fromEntries(Object.entries(blockers).map(([key, value])=>[key,value/100])) as Record<keyof typeof blockers,number>,
    counts, noTime: assignedPeople.filter(p=>!activePeople.has(p.id)),
    payroll: runs.filter(r=>r.status!=="voided"&&overlaps(r.period_start,r.period_end)),
    invoiced: amountByCurrency(issued), paid: amountByCurrency(paid), overdue: amountByCurrency(overdue),
    issuedCount: issued.length, overdueCount: overdue.length, outstandingCount: issued.length-paid.length,
    invoices: issued.map(i=>({id:i.id,projectId:i.project_id,projectName:byProject.get(i.project_id)?.name||"Client project",
      currency:i.currency, amount:cents(i.total_amount)/100, status:invoicePayment(i,today)})).sort((a,b)=>a.projectName.localeCompare(b.projectName)),
    candidates, unassignedBillingHours: unmapped/100, ambiguousBillingHours: overlapping/100,
  };
}
export type MonthClose = ReturnType<typeof summarizeMonth>;
