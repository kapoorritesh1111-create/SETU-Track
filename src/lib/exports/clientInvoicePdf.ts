import { money, type InvoiceDraft } from '../clientInvoice';
const W=595.28,H=841.89;
const navy='0.10 0.17 0.28', muted='0.29 0.34 0.40', accent='0.10 0.31 0.29';
const esc=(s:string)=>s.replace(/[^\x20-\x7e]/g,' ').replace(/[\\()]/g,'\\$&');
export function invoicePdf(d:InvoiceDraft,isDraft:boolean){
  const {profile:p}=d;
  const ops:string[]=[];
  const rect=(x:number,y:number,w:number,h:number,c:string)=>ops.push(`${c} rg ${x} ${y} ${w} ${h} re f`);
  const text=(s:string,x:number,y:number,n=10,f=1,c=navy)=>ops.push(`${c} rg BT /F${f} ${n} Tf 1 0 0 1 ${x} ${y} Tm (${esc(s)}) Tj ET`);
  const stack=(lines:string[],x:number,y:number)=>lines.forEach((s,i)=>text(s,x,y-i*14));
  const label=(s:string,x:number,y:number)=>text(s,x,y,8,2,accent);
  rect(38,687,519,116,navy);
  text(p.issuer,57,774,12,2,'1 1 1');
  text('Invoice',57,725,35,3,'1 1 1');
  text(d.number,375,761,15,2,'1 1 1');
  text(isDraft?'DRAFT  /  NOT FOR PAYMENT':'PROFESSIONAL SERVICES',375,738,8,2,'1 1 1');
  text('Issued: '+d.issue,375,714,10,1,'1 1 1');
  label('BILLED TO',55,655);label('ISSUED BY',318,655);
  text(p.client,55,630,14,2);text(p.issuer,318,630,14,2);
  stack(p.clientAddress,55,610);stack([...p.issuerAddress,'US EIN: '+p.taxId],318,610);
  rect(38,487,519,53,'0.91 0.95 0.93');
  label('PAYMENT DUE  /  '+d.due,54,518);
  text(money(d.amount)+' USD',54,497,17,2);
  label('SERVICE PERIOD',327,518);text(d.start+' to '+d.end,327,498,11,1);
  rect(38,446,519,24,'0.95 0.96 0.97');
  label('PRODUCT OR SERVICE',54,455);label('HOURS',329,455);label('RATE',397,455);label('TOTAL',482,455);
  text('Technology consulting services',54,423,10,2);
  text(d.hours.toFixed(2),329,423);text(money(d.rate),397,423);text(money(d.amount),482,423);
  rect(38,404,519,0.7,'0.80 0.83 0.85');
  text('Subtotal',355,383);text(money(d.amount),482,383);
  text('Tax',355,365);text(money(0),482,365);
  rect(349,331,208,23,'0.91 0.95 0.93');text('Amount due',355,339,10,2);text(money(d.amount),482,339,10,2);
  rect(38,304,519,0.7,'0.80 0.83 0.85');
  label('US BANK TRANSFER',54,282);label('INTERNATIONAL WIRE',318,282);
  if(isDraft){stack(['Bank details appear on the issued invoice.','Do not submit payment against this draft.'],54,258);}
  else {
    stack(['Beneficiary: '+p.payment.beneficiary,'Account type: '+p.payment.accountType,'Routing (ACH/wire): '+p.payment.routing,'Account: '+p.payment.account,'Reference: '+d.number],54,258);
    stack(['SWIFT/BIC: '+p.payment.swift,...p.payment.bank,'Reference: '+d.number],318,258);
  }
  rect(38,83,519,0.7,'0.80 0.83 0.85');text(p.issuer+'  /  '+d.number,54,63,8,1,muted);
  text('Page 1 of 1',495,63,8,1,muted);
  const stream=ops.join('\n')+'\n';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>`,
    ...['Helvetica','Helvetica-Bold','Times-Roman'].map(f=>`<< /Type /Font /Subtype /Type1 /BaseFont /${f} >>`),
    `<< /Length ${Buffer.byteLength(stream,'ascii')} >>\nstream\n${stream}endstream`];
  let file='%PDF-1.4\n';
  const xref=['0000000000 65535 f \n'];
  objects.forEach((obj,i)=>{xref.push(String(file.length).padStart(10,'0')+' 00000 n \n');file+=`${i+1} 0 obj\n${obj}\nendobj\n`;});
  const offset=file.length;file+=`xref\n0 ${xref.length}\n${xref.join('')}trailer\n<< /Size ${xref.length} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  return Buffer.from(file,'ascii');
}
