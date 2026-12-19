'use strict';
const {create}=require('../src/request');
const {review}=require('../src/review');
const {pack}=require('../src/brief');
const invoice=require('./order.json');

async function run() {
  const expected=await create(invoice);
  const observed=await create({...invoice,memo:'Order 42 · demo@example.org'});
  const report=review(expected.report,observed.report);
  console.log('LOCAL MEMO       ',observed.report.payments[0].memo);
  console.log('WALLET HANDOFF   ',report.walletEligible?'available':'blocked');
  console.log('FINDINGS         ',report.findings.join(', '));
  console.log('\nREDACTED INPUT FOR OPTIONAL AI BRIEF');
  console.log(JSON.stringify(pack(report,'en'),null,2));
}
run();
