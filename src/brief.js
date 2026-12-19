'use strict';
// This allowlist is the complete input vocabulary of the paid service.
const permitted = ['EMAIL','PHONE','LINK','SECRET','UNVERIFIED_TEXT','OPEN_AMOUNT',
  'ZERO','PUBLIC_MEMO','TRANSPARENT','FALLBACK','MULTIPLE','NETWORK'];
const fields = ['address','added','removed','amount','memo','label','message'];
function pack(review, language) {
  return {
    language: language === 'ru' ? 'ru':'en',
    flags: permitted.filter(flag=>review.findings.includes(flag)),
    changes: fields.filter(field=>review.differences?.some(d=>d.field===field))
  };
}
function canonical(data) {
  if (!data || !['en','ru'].includes(data.language) || !Array.isArray(data.flags) ||
      !Array.isArray(data.changes)) throw Error('INVALID_SUMMARY');
  const clean = {
    language:data.language, flags:permitted.filter(flag=>data.flags.includes(flag)),
    changes:fields.filter(field=>data.changes.includes(field))
  };
  if (JSON.stringify(data)!==JSON.stringify(clean)) throw Error('INVALID_SUMMARY');
  return clean;
}
function hex(buffer) {
  return Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,'0')).join('');
}
async function reference(summary, nonce) {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw Error('INVALID_ORDER');
  const bytes = new TextEncoder().encode(nonce+JSON.stringify(canonical(summary)));
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return 'ZL2-'+hex(digest).slice(0,32);
}
module.exports = {pack,canonical,hex,reference};
