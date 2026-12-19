'use strict';
const {SAMPLE}=require('./merchant');
const {compare} = require('./request');

function indicators(payment) {
  const findings = [];
  const text = [payment.label, payment.message, payment.memo].filter(Boolean).join('\n');
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/u.test(text)) findings.push('EMAIL');
  if (/(?:\+?\d[\d ().-]{8,}\d)/.test(text)) findings.push('PHONE');
  if (/(?:https?:\/\/|www\.|t\.me\/|(?:^|\s)@\w{4,})/i.test(text)) findings.push('LINK');
  if (/\b(?:seed phrase|recovery phrase|private key)\b/iu.test(text)
      || /(?:парол[ья]|сид[ -]?фраз[ау]|приватный ключ)/iu.test(text)) findings.push('SECRET');
  if (payment.label || payment.message) findings.push('UNVERIFIED_TEXT');
  return findings;
}

function review(expected, actual) {
  const differences = expected ? compare(expected, actual) : null;
  const findings = new Set(actual.warnings);
  for (const p of actual.payments) {
    for (const flag of indicators(p)) findings.add(flag);
  }
  if (expected && actual.network !== expected.network) findings.add('NETWORK');
  const risk = ['ZERO','OPEN_AMOUNT','MULTIPLE','EMAIL','PHONE','LINK','SECRET',
    'TRANSPARENT','FALLBACK','UNVERIFIED_TEXT'].some(flag=>findings.has(flag));
  let verdict = expected ? 'match' : 'unverified';
  if (risk) verdict='review';
  if (differences?.length) verdict='mismatch';
  return {
    verdict, differences, findings:[...findings],
    expectedTotal:expected?.total ?? null,
    observedTotal:actual.total,
    walletEligible:verdict==='match' && actual.network==='Testnet' &&
      actual.payments.length===1 && actual.payments[0].type!=='Transparent' &&
      actual.payments[0].address.toLowerCase()!==SAMPLE && actual.total!==null && actual.total!=='0'
  };
}
module.exports = {review};
