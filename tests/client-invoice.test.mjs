import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateInvoice, monthDates, plusDays } from '../src/lib/clientInvoice.ts';

const cfg={dueDays:30};
const time=(id,status,hours_worked)=>({id,status,hours_worked});
test('calculates approved monthly hours at contract rate, never draft or rejected time',()=>{
  const d=calculateInvoice(cfg,'EXAMPLE-006','2026-12','2026-12-31',110,[
    time('1','approved','163.50'),time('2','draft','47'),time('3','rejected',18)
  ]);
  assert.deepEqual([d.hours,d.amount,d.pendingHours],[163.5,17985,47]);
  assert.equal(d.blockers.length,1);
  assert.equal(d.due,'2027-01-30');
  assert.equal(d.expected,'2027-01-31');
});
test('open period, missing rate, and unresolved zero-hour rows are blocked',()=>{
  assert.equal(calculateInvoice(cfg,'D-006','2026-12','2026-12-10',null,[time('1','submitted',0)]).blockers.length,4);
});
test('last day can be issued with approved records and the later issue date is not backdated',()=>{
  const rows=[time('1','approved',3.75)];
  assert.equal(calculateInvoice(cfg,'D-006','2026-12','2026-12-31',110,rows).blockers.length,0);
  assert.equal(calculateInvoice(cfg,'D-006','2026-12','2027-01-02',110,rows).issue,'2027-01-02');
});
test('month arithmetic handles leap years and rollover without locale timezone shifts',()=>{
  assert.deepEqual(monthDates('2028-02'),{start:'2028-02-01',end:'2028-02-29',expected:'2028-03-31'});
  assert.equal(plusDays('2026-11-30',30),'2026-12-30');
  assert.throws(()=>monthDates('2026-13'),/valid billing month/);
});
