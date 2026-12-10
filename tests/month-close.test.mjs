import test from "node:test";
import assert from "node:assert/strict";
import { closeRange, invoicePayment, summarizeMonth } from "../src/lib/monthClose.ts";
import { formatDateRange } from "../src/lib/format.ts";
const month="2026-11", today="2026-12-10";
const root={id:"client",name:"Client",parent_id:null,is_active:true};
const child={id:"child",name:"Delivery",parent_id:"client",is_active:true};
const entry=(id,project,status,hours,date="2026-11-10")=>({id,user_id:"worker",project_id:project,entry_date:date,status,hours_worked:hours});
const invoice=(id,start,end,amount,currency="USD",paid=false,due="2026-12-08")=>({id,project_id:"client",period_start:start,period_end:end,total_amount:amount,currency,is_paid:paid,metadata:{due_date:due}});
const term={project_id:"client",effective_from:"2026-01-01",effective_to:null,billing_rate:100,currency:"USD"};
const base={month,today,entries:[],projects:[root,child],invoices:[],runs:[],configured:["client"],terms:[term],assignedPeople:[{id:"worker",name:"Worked"},{id:"not-present",name:"No time"}]};
test("month view separates approved, submitted, returned and future draft hours; no phantom work",()=>{
  const result = summarizeMonth({...base,month:"2026-12",entries:[
    entry("1","child","draft",2,"2026-12-10"), entry("2","child","submitted",1,"2026-12-08"),
    entry("3","child","approved",3,"2026-12-08"),entry("4","child","rejected",0.5,"2026-12-08"),
    entry("5","child","draft",4,"2026-12-11"),entry("6","child","draft",50,"2026-11-11"),
  ]});
  assert.deepEqual(result.hours,{draft:2,submitted:1,rejected:0.5,future:4,approved:3});
  assert.deepEqual(result.noTime.map(p=>p.id),["not-present"]);
  assert.equal(result.candidates[0].monthAmount,300);
});
test("covered periods are not billed twice; partial overlap blocks a new whole-month draft",()=>{
  const result=summarizeMonth({...base,entries:[entry("1","child","approved",3,"2026-11-03"),entry("2","child","approved",5,"2026-11-22")],
    invoices:[invoice("1","2026-11-01","2026-11-15",300)]});
  assert.equal(result.candidates[0].hours,5);
  assert.equal(result.candidates[0].billingBlocked,true);
  assert.equal(result.candidates[0].monthAmount,null);
  assert.equal(result.overdueCount,1);
});
test("mixed currencies stay separate; paid payroll does not pay an invoice",()=>{
  const result=summarizeMonth({...base,invoices:[invoice("1","2026-11-01","2026-11-30",300),invoice("2","2026-11-01","2026-11-30",200,"EUR",true)],runs:[{id:"run",period_start:"2026-11-01",period_end:"2026-11-30",status:"paid",total_amount:200,currency:"USD"}]});
  assert.deepEqual(result.invoiced,[{currency:"EUR",amount:200},{currency:"USD",amount:300}]);
  assert.deepEqual(result.paid,[{currency:"EUR",amount:200}]);
  assert.equal(result.outstandingCount,1);
  assert.equal(result.payroll[0].status,"paid");
});
test("missing or ambiguous mappings and rates don't invent invoice amounts",()=>{
  const entries=[entry("1","child","approved",2),entry("2",null,"approved",1)];
  const nested=summarizeMonth({...base,entries,configured:["child","client"]});
  assert.equal(nested.unassignedBillingHours,1);
  assert.equal(nested.ambiguousBillingHours,2);
  assert.deepEqual(nested.candidates,[]);
  assert.equal(summarizeMonth({...base,entries,terms:[]}).candidates[0].monthAmount,null);
});
test("strict dates, leap year and due today",()=>{
  assert.deepEqual(closeRange("2028-02"),{start:"2028-02-01",end:"2028-02-29"});
  assert.equal(closeRange("2026-13"),null);
  for(const due of [today,"2026-11-31","",null])assert.equal(invoicePayment({is_paid:false,metadata:{due_date:due}},today),"Outstanding");
  assert.equal(formatDateRange("bad","2026-12-31"),"—");
  assert.doesNotMatch(formatDateRange("2026-12-01","2026-12-31"),/day:/);
  assert.match(formatDateRange("2026-12-22","2027-01-02"),/2026.*2027/);
});
