import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInvoiceReadiness, payrollPaymentRecorded, payrollPeriodStatus } from '../src/lib/financeReadiness.ts';

test('readiness separates draft, submitted, future, and eligible review dates', () => {
  const readiness = buildInvoiceReadiness([
    {status:'draft',hours_worked:'4.25',entry_date:'2026-12-09'},
    {status:'draft',hours_worked:'6.5',entry_date:'2026-12-11'},
    {status:'submitted',hours_worked:'0.5',entry_date:'2026-12-11'},
    {status:'submitted',hours_worked:'0.25',entry_date:'2026-12-10'},
    {status:'approved',hours_worked:'20',entry_date:'2026-12-11'},
    {status:'rejected',hours_worked:'12',entry_date:'2026-12-09'},
    {status:'draft',hours_worked:null,entry_date:'2026-12-02'},
  ],'2026-12-10','2026-12-31');
  assert.deepEqual(readiness,{
    periodOpen:true,draftHours:10.75,submittedHours:0.75,drafts:3,submissions:2,
    futureHours:7,futureDates:['2026-12-11'],firstDraftDate:'2026-12-02',
  });
});

test('payroll can be paid with no date; a closed or voided run is not paid', () => {
  assert.equal(payrollPaymentRecorded('paid'),true);
  assert.equal(payrollPaymentRecorded('closed'),false);
  assert.equal(payrollPaymentRecorded('unpaid'),false);
  assert.equal(payrollPeriodStatus('locked'),'Closed');
  assert.equal(payrollPeriodStatus('paid'),'Paid');
  assert.equal(payrollPeriodStatus('voided'),null);
});
