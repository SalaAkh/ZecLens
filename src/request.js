'use strict';
const {inspectAddress} = require('./address');
const unit = 100000000n;
const limit = 21000000n * unit;
const encoder = new TextEncoder();
const fields = ['address','amount','memo','label','message'];

function zats(amount) {
  if (typeof amount !== 'string' || !/^[0-9]+(?:\.[0-9]{1,8})?$/.test(amount)) throw Error('AMOUNT');
  const [whole, fraction=''] = amount.split('.');
  const n = BigInt(whole)*unit + BigInt(fraction.padEnd(8,'0'));
  if (n > limit) throw Error('LIMIT');
  return n;
}
function decimal(n) {
  const tail = (n % unit).toString().padStart(8,'0').replace(/0+$/,'');
  return String(n / unit) + (tail ? '.'+tail : '');
}
function encodeMemo(text) {
  const bytes = encoder.encode(text);
  if (bytes.length > 512) throw Error('MEMO_SIZE');
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function checkText(text) {
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) throw Error('CONTROL');
  return text;
}
function readMemo(encoded) {
  if (!/^[A-Za-z0-9_-]*$/.test(encoded) || encoded.length%4 === 1) throw Error('MEMO');
  if (encoded.length > 683) throw Error('MEMO_SIZE');
  const bytes = Uint8Array.from(atob(encoded.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0));
  let text;
  try { text = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes); }
  catch { throw Error('MEMO'); }
  if (encodeMemo(text) !== encoded) throw Error('MEMO');
  return checkText(text);
}
function readText(value) {
  if (!/^(?:[A-Za-z0-9._~!$'()*+,;:@-]|%[0-9a-fA-F]{2})*$/.test(value)) throw Error('TEXT');
  let text;
  try { text = decodeURIComponent(value); } catch { throw Error('TEXT'); }
  return checkText(text);
}

// A deliberately conservative ZEC-only profile. Never silently drop a payment or extension.
async function inspect(uri) {
  if (typeof uri !== 'string' || uri.length > 16384 || !/^zcash:[!-~]+$/.test(uri)) throw Error('URI');
  const [path, query='', extra] = uri.slice(6).split('?');
  if (extra !== undefined) throw Error('URI');
  const groups = new Map();
  function put(index, key, value) {
    if (!groups.has(index)) groups.set(index, {});
    if (groups.size > 32) throw Error('COUNT');
    const group = groups.get(index);
    if (Object.hasOwn(group,key)) throw Error('DUPLICATE');
    group[key] = value;
  }
  if (path) put(0,'address',path);
  for (const param of query.split('&')) {
    if (!param) continue;
    const match = /^([A-Za-z][A-Za-z0-9+-]*)(?:\.([1-9][0-9]{0,3}))?=(.*)$/.exec(param);
    if (!match) throw Error('PARAM');
    const [,key,index='0',value] = match;
    if (!fields.includes(key)) throw Error('UNSUPPORTED');
    put(Number(index),key,value);
  }
  if (!groups.size) throw Error('ADDRESS');
  const payments = [];
  const warnings = new Set();
  let total = 0n;
  for (const [index,group] of [...groups].sort(([a],[b])=>a-b)) {
    if (!group.address) throw Error('MISSING_ADDRESS');
    const info = await inspectAddress(group.address);
    if (payments.length && info.network !== payments[0].network) throw Error('MIXED');
    const payment = {index,address:group.address,...info};
    if (group.amount !== undefined) {
      const n = zats(group.amount);
      total += n;
      if (total > limit) throw Error('LIMIT');
      payment.amount = decimal(n);
      if (n === 0n) warnings.add('ZERO');
    } else warnings.add('OPEN_AMOUNT');
    if (info.type === 'Transparent') warnings.add('TRANSPARENT');
    if (info.type === 'Unified' && info.receivers.some(r=>r.startsWith('P2'))) warnings.add('FALLBACK');
    if (group.memo !== undefined) {
      if (info.type === 'Transparent') throw Error('TRANSPARENT_MEMO');
      payment.memo = readMemo(group.memo);
      warnings.add('PUBLIC_MEMO');
    }
    for (const key of ['label','message']) {
      if (group[key] !== undefined) payment[key] = readText(group[key]);
    }
    payments.push(payment);
  }
  if (payments.length > 1) warnings.add('MULTIPLE');
  return {network:payments[0].network, total:warnings.has('OPEN_AMOUNT') ? null : decimal(total),
          payments, warnings:[...warnings]};
}

async function create({address,amount,memo=''}) {
  if (typeof address !== 'string' || typeof memo !== 'string' || !/^[A-Za-z0-9]+$/.test(address)) throw Error('ADDRESS');
  const n = zats(amount);
  if (!n) throw Error('AMOUNT');
  let uri = 'zcash:' + address + '?amount=' + decimal(n);
  if (memo) uri += '&memo=' + encodeMemo(memo);
  return {uri, report:await inspect(uri)};
}

// Compare decoded fields, independent of parameter order and decimal formatting.
function compare(expected, actual) {
  const differences = [];
  const refs = new Map(expected.payments.map(p=>[p.index,p]));
  for (const p of actual.payments) {
    const ref = refs.get(p.index);
    if (!ref) differences.push({index:p.index, field:'added'});
    else {
      for (const key of fields) {
        if (ref[key] !== p[key]) differences.push({index:p.index, field:key});
      }
    }
    refs.delete(p.index);
  }
  for (const index of refs.keys()) differences.push({index,field:'removed'});
  return differences;
}
module.exports = {create, inspect, compare};
