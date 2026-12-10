export type InvoiceProfile = {
  issuer: string; issuerAddress: string[]; taxId: string; client: string; clientAddress: string[];
  recipient: string; prefix: string; dueDays: number; currency: 'USD';
  payment: { beneficiary: string; accountType: string; routing: string; account: string; swift: string; bank: string[] };
};
export function dateOnly(d: Date){return d.toISOString().slice(0,10);}
export function monthDates(month:string){
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Select a valid billing month.');
  const [year,n]=month.split('-').map(Number);
  return {start:month+'-01',end:dateOnly(new Date(Date.UTC(year,n,0))),expected:dateOnly(new Date(Date.UTC(year,n+1,0)))};
}
export function plusDays(day:string, days:number){
  const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return dateOnly(d);
}
export type InvoiceDraft = {
  profile: InvoiceProfile; number: string; start: string; end: string; expected: string; issue: string; due: string;
  hours: number; amount: number; rate: number; pendingHours: number; blockers: string[];
};
export function calculateInvoice(profile:InvoiceProfile, number:string, month:string, today:string, rate:number|null,
  rows:ReadonlyArray<{id:string;status:string;hours_worked:number|string}>): InvoiceDraft {
  const {start,end,expected}=monthDates(month);
  const issue=today<end?end:today;
  const hundredths=(status:string[])=> rows.filter(r=>status.includes(r.status)).reduce((sum,r)=>sum+Math.round(Number(r.hours_worked)*100),0);
  const hours=hundredths(['approved'])/100;
  const pendingHours=hundredths(['draft','submitted'])/100;
  const blockers:string[]=[];
  if(today<end) blockers.push('This billing month is still open. Issue the invoice on or after the last day of the month.');
  if(!Number.isFinite(hours)||hours<=0) blockers.push('No valid approved billable hours for this month.');
  if(rows.some(r=>['draft','submitted'].includes(r.status))) blockers.push('Resolve draft or submitted hours before issuing.');
  if(!rate||!Number.isFinite(rate)||rate<=0) blockers.push('One USD contract rate must cover the entire billing month.');
  return {profile,number,start,end,expected,issue,due:plusDays(issue,profile.dueDays),hours,rate:rate||0,
    amount:Math.round(hours*(rate||0)*100)/100,pendingHours,blockers};
}
export const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
export const hasSetuInvoiceBrand=(issuer:string)=>issuer.trim().toLowerCase()==='setu groups llc';
