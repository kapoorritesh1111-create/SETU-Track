import assert from "node:assert/strict";
import test from "node:test";
import {buildClientBilling,lastDayFollowingMonth,scopedProjectIds} from "../src/lib/clientBilling.ts";

const root={id:"parent",name:"Example client",parent_id:null};
const projects=[root,{id:"p1",name:"Project A",parent_id:root.id},{id:"p2",name:"Nested B",parent_id:"p1"},{id:"p3",name:"Project C",parent_id:root.id},{id:"other",name:"Not part of the client",parent_id:null}];
const records=[
  {id:"a",project_id:root.id,period_start:"2026-08-01",period_end:"2026-08-31",total_hours:30,total_amount:3300,currency:"USD",is_paid:true,paid_at:"2026-09-30T00:00:00Z",metadata:{invoice_number:"INV-001",service_start:"2026-08-27",service_end:"2026-08-31",due_date:"2026-09-29"}},
  {id:"b",project_id:root.id,period_start:"2026-09-01",period_end:"2026-09-30",total_hours:172,total_amount:18920,currency:"USD",is_paid:true,paid_at:"2026-10-31T00:00:00Z",metadata:{}},
  {id:"c",project_id:root.id,period_start:"2026-10-01",period_end:"2026-10-31",total_hours:173,total_amount:19030,currency:"USD",is_paid:true,paid_at:"2026-11-30T00:00:00Z",metadata:{due_date:"2026-11-28"}},
  {id:"d",project_id:root.id,period_start:"2026-11-01",period_end:"2026-11-30",total_hours:163.5,total_amount:17985,currency:"USD",is_paid:false,paid_at:null,metadata:{due_date:"2026-12-30"}},
  {id:"e",project_id:"other",period_start:"2026-11-01",period_end:"2026-11-30",total_hours:14,total_amount:100,currency:"CAD",is_paid:false,paid_at:null,metadata:{}},
];
function entry(id,project_id,entry_date,hours_worked,status="approved",hourly_rate_snapshot=110){
 return {id,project_id,entry_date,hours_worked,status,hourly_rate_snapshot};
}
const entries=[
  entry("1","p1","2026-08-26",6),entry("2","p2","2026-08-29",24),entry("3","p3","2026-09-30",172),entry("4","p1","2026-10-15",173),
  entry("5","p1","2026-11-20",100),entry("6","p2","2026-11-20",63.5),entry("7","p3","2026-12-08",47,"draft"),
  entry("8","other","2026-12-09",97,"draft"),entry("9","p2","2026-12-08",28,"rejected"),
];
test("issued, recorded paid, outstanding and unbilled are reconciled separately",()=>{
 const r=buildClientBilling(root,projects,records,entries);
 assert.deepEqual(r.totals,{invoicedAmount:59235,paidAmount:41250,outstandingAmount:17985,unbilledAmount:5170,unbilledHours:47,recordedAmount:64405,invoicedHours:538.5,trackedHours:585.5,paidHours:375});
 assert.deepEqual(r.invoiceRows.map(x=>x.differenceHours),[0,0,0,0]);
 assert.equal(r.invoiceRows[0].serviceStart,"2026-08-27");
 assert.equal(r.invoiceRows[0].trackedHours,30);
 assert.equal(r.invoiceRows[2].due,"2026-11-28");
 assert.equal(r.invoiceRows[2].paidDate,"2026-11-30");
 assert.equal(r.invoiceRows[3].paid,false);
 assert.equal(r.invoiceRows[3].paidDate,null);
 assert.equal(r.invoiceRows[3].expected,"2026-12-31");
 assert.equal(r.unbilled[0].draftHours,47);
 assert.equal(r.projects.reduce((n,x)=>n+x.hours,0),585.5);
});
test("rollup avoids cycles and excludes an unrelated project",()=>{
 assert.deepEqual(scopedProjectIds(root.id,projects),["parent","p1","p3","p2"]);
 assert.equal(scopedProjectIds(root.id,[...projects,{...root,parent_id:"p2"}]).length,4);
});
test("new December hours don't alter any closed invoice",()=>{
 const r=buildClientBilling(root,projects,records,[...entries,entry("10","p1","2026-12-09",2,"draft")]);
 assert.equal(r.totals.unbilledHours,49);
 assert.equal(r.totals.invoicedAmount,59235);
 assert.equal(r.totals.recordedAmount,64625);
});
test("hours without a rate remain distinct, mixed currency is never added",()=>{
 const r=buildClientBilling(root,projects,records,[...entries,entry("11","p1","2026-12-09",2,"draft",null)]);
 assert.equal(r.unbilled[0].unpricedHours,2);
 assert.equal(r.totals.unbilledAmount,5170);
 assert.throws(()=>buildClientBilling(root,projects,[...records,{...records[0],id:"z",currency:"CAD"}],entries));
});
test("last day for November, leap years, and year rollover",()=>{
 assert.equal(lastDayFollowingMonth("2026-10-31"),"2026-11-30");
 assert.equal(lastDayFollowingMonth("2028-01-31"),"2028-02-29");
 assert.equal(lastDayFollowingMonth("2026-12-31"),"2027-01-31");
 assert.equal(lastDayFollowingMonth("unknown"),null);
});
test("zero budget is not represented as an overrun or fixed budget",()=>{
 const r=buildClientBilling(root,projects,records,entries,[{effective_from:"2026-08-26",effective_to:"2027-08-26",billing_rate:"110",budget_amount:0,currency:"USD"}]);
 assert.deepEqual(r.terms,[{start:"2026-08-26",end:"2027-08-26",rate:110,budget:null,currency:"USD"}]);
});
