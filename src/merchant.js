'use strict';
const {create}=require('./request');

const SAMPLE='ztestsapling10yy2ex5dcqkclhc7z7yrnjq2z6feyjad56ptwlfgmy77dmaqqrl9gyhprdx59qgmsnyfska2kez';
const PRICE='0.001';

// Check the same constraints on both sides before displaying a payment QR.
async function merchantRequest(address,amount,memo) {
  if (typeof address!=='string' || address.toLowerCase()===SAMPLE || amount!==PRICE) throw Error('CONFIG');
  const order=await create({address,amount,memo});
  if (order.report.network!=='Testnet' || order.report.warnings.includes('FALLBACK')) throw Error('CONFIG');
  return order;
}
module.exports={merchantRequest,SAMPLE,PRICE};
