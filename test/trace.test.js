'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');
const {trace,parseTable}=require('../src/trace');
const {inspect,create}=require('../src/request');
const vectors=require('./zip316-public.json');
const invoice=require('../examples/order.json');
const key='shop-SECRET';
const table=uri=>new Map([[key,uri]]);
const example=name=>readFileSync(join(__dirname,'../examples',name),'utf8').trim();
const original=example('expected.txt');

test('ZIP 316 public vectors: receiver sets for all 45 supported v0 addresses',async()=>{
  const supported=vectors.filter(v=>!v.unknown);
  assert.equal(supported.length,45);
  for (const {address,receivers} of supported) {
    const report=await inspect('zcash:'+address);
    assert.equal(report.network,'Mainnet');
    assert.deepEqual(report.payments[0].receivers,receivers);
    assert.equal(report.warnings.includes('FALLBACK'),receivers.some(r=>r.startsWith('P2')));
  }
});
test('15 valid vectors with unknown receiver types remain outside the profile',async()=>{
  const unknown=vectors.filter(v=>v.unknown);
  assert.equal(unknown.length,15);
  for (const v of unknown) await assert.rejects(inspect('zcash:'+v.address),/UA_UNSUPPORTED/);
});
test('normalize decimal places and reordered links, join using IDs, support CRLF',async()=>{
  const links=parseTable(example('trace/clean/links.tsv'));
  const invoices=parseTable('\uFEFF'+example('trace/clean/invoices.tsv').replaceAll('\n','\r\n')+'\r\n');
  const {report}=await trace(invoices,links,links);
  assert.equal(report.blocked,0);
  assert.deepEqual(report.rows.map(r=>r.status),['pass','pass','pass']);
});
test('two printable codes were exchanged without changing the destination or amount',async()=>{
  const links=parseTable(example('trace/swap/links.tsv'));
  const invoices=parseTable(example('trace/swap/invoices.tsv'));
  const scans=new Map(links);
  scans.set('KZ-41',links.get('KZ-42'));
  scans.set('KZ-42',links.get('KZ-41'));
  const {report}=await trace(invoices,links,scans);
  assert.equal(report.blocked,2);
  assert.deepEqual(report.rows.map(r=>r.sameAsRow),[2,1,null]);
  assert.deepEqual(report.rows[0].qrChanges,[{index:0,field:'memo'}]);
  assert.equal(report.rows[0].firstDifference,'qr');
});
test('detect a bad link even if the QR matches the original invoice',async()=>{
  const {report}=await trace(table(original),table(example('extra.txt')),table(original));
  const [row]=report.rows;
  assert.equal(row.firstDifference,'link');
  assert.deepEqual(row.linkChanges,[{index:1,field:'added'}]);
  assert.deepEqual(row.qrChanges,[{index:1,field:'removed'}]);
  assert.deepEqual(row.finalChanges,[]);
  assert.equal(report.blocked,1);
});
test('a matching batch with an email is held and the shared result omits payment fields',async()=>{
  const sensitive='guest@example.org';
  const {uri}=await create({...invoice,memo:sensitive});
  const input=table(uri);
  const {report}=await trace(input,input,input);
  assert.equal(report.blocked,1);
  assert.equal(report.rows[0].status,'review');
  assert.ok(report.rows[0].flags.includes('EMAIL'));
  for (const text of [invoice.address,invoice.amount,key,uri,sensitive,btoa(sensitive).slice(0,10)]) {
    assert.ok(!JSON.stringify(report).includes(text));
  }
});
test('duplicate invoice contents require review and never imply a unique swap',async()=>{
  const a=new Map([['a',original],['b',original],['c',example('extra.txt')]]);
  const b=new Map(a).set('c',original);
  const {report}=await trace(a,a,b);
  assert.equal(report.blocked,3);
  assert.ok(report.rows.every(row=>row.ambiguous && !row.sameAsRow));
});
test('invalid input aborts the batch and identifies the affected row and stage',async()=>{
  const good=table(original),bad=table(example('duplicate.txt'));
  await assert.rejects(trace(good,good,bad),/TRACE_QR #1/);
  await assert.rejects(trace(good,bad,good),/TRACE_LINK #1/);
  await assert.rejects(trace(bad,good,good),/TRACE_INVOICE #1/);
  await assert.rejects(trace(good,good,new Map([['wrong',original]])),/TRACE_KEYS/);
  await assert.rejects(trace(good,new Map(),good),/TRACE_KEYS/);
});
test('exactly 32 orders allowed, 33 rejected',async()=>{
  const lines=Array.from({length:33},(_,i)=>'row'+i+'\t'+original.replace('0.025',String(i+1)));
  const max=parseTable(lines.slice(0,32).join('\n'));
  assert.equal((await trace(max,max,max)).report.blocked,0);
  assert.throws(()=>parseTable(lines.join('\n')),/TRACE_SIZE/);
});
for (const [label,invalid] of [
  ['empty',''],['duplicate ID','a\tb\na\tc'],['extra column','a\tb\tc'],
  ['path','../a\tb'],['missing URI','a\t'],['blank line','a\tb\n\nc\td']
]) test('reject table with '+label,()=>assert.throws(()=>parseTable(invalid),/TRACE_FORMAT/));
test('trace CLI exits clean, held, invalid without logging private values',()=>{
  const dir=join(__dirname,'../examples/trace');
  for (const [name,file,code] of [['clean','links.tsv',0],['leak','links.tsv',1],['swap','KZ-41.png',2]]) {
    const args=['invoices.tsv','links.tsv',file].map(f=>join(dir,name,f));
    const result=spawnSync(process.execPath,[join(__dirname,'../cli.js'),'trace',...args],{encoding:'utf8'});
    assert.equal(result.status,code);
    assert.doesNotMatch(result.stdout+result.stderr,/example.org|KZ-41|zcash:|ztestsapling/);
    if (code!==2) assert.equal(JSON.parse(result.stdout).blocked,code);
  }
});
