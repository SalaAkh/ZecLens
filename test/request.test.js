'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {spawnSync} = require('node:child_process');
const {join} = require('node:path');
const {inspect,create,compare} = require('../src/request');
const {draw,readPixels} = require('../src/qr');
const ua = require('./unified.json');
const order = require('../examples/order.json');
const s = order.address;
const t = 'tmEZhbWHTpdKMw5it8YDspUXSMGQyFwovpU';
const uri = 'zcash:'+s;
const example = name=>readFileSync(join(__dirname,'../examples/'+name+'.txt'),'utf8').trim();

test('ZIP 321 § examples, single Sapling',async()=>{
  const r = await inspect(uri+'?amount=1&memo=VGhpcyBpcyBhIHNpbXBsZSBtZW1vLg&message=Thank%20you%20for%20your%20purchase');
  assert.equal(r.payments[0].memo,'This is a simple memo.');
  assert.equal(r.payments[0].message,'Thank you for your purchase');
});
test('ZIP 321 § examples, mixed recipients with Unicode',async()=>{
  const r=await inspect('zcash:?address='+t+'&amount=123.456&address.1='+s+'&amount.1=0.789&memo.1=VGhpcyBpcyBhIHVuaWNvZGUgbWVtbyDinKjwn6aE8J-PhvCfjok');
  assert.equal(r.total,'124.245');
  assert.match(r.payments[1].memo,/🦄/u);
  assert.ok(r.warnings.includes('TRANSPARENT'));
});
test('reference fixture round trip',async()=>{
  const r=await create(order);
  assert.equal(r.uri,example('expected'));
  assert.equal(r.report.payments[0].memo,order.memo);
});
test('exact zatoshi arithmetic',async()=>{
  const r=await inspect(uri+'?amount=20999999.99999999&amount.2=0.00000001&address.2='+s);
  assert.equal(r.total,'21000000');
});
test('unspecified amounts prevent a misleading total',async()=>{
  assert.equal((await inspect(uri+'?address.7='+s+'&amount.7=8')).total,null);
});
test('numeric normalization and parameter order',async()=>{
  const a=await inspect(uri+'?amount=1&label=A+B');
  const b=await inspect('zcash:?label=A%2BB&address='+s+'&amount=001.000');
  assert.deepEqual(compare(a,b),[]);
});
test('extra output detected while first payment stays identical',async()=>{
  const a=await inspect(example('expected')), b=await inspect(example('extra'));
  assert.equal(b.total,'0.125');
  assert.deepEqual(compare(a,b),[{index:1,field:'added'}]);
  assert.deepEqual(compare(b,a),[{index:1,field:'removed'}]);
});
test('amount and memo changes',async()=>{
  const a=await create(order),b=await create({...order,amount:'0.02500001',memo:'test'});
  assert.deepEqual(compare(a.report,b.report).map(d=>d.field),['amount','memo']);
});
test('512 UTF-8 bytes accepted',async()=>{
  const memo='Қ'.repeat(256);
  assert.equal((await create({...order,memo})).report.payments[0].memo,memo);
});
test('transparent checksum and network',async()=>{
  assert.equal((await inspect('zcash:'+t)).network,'Testnet');
  await assert.rejects(inspect('zcash:'+t.slice(0,-1)+'T'),/CHECKSUM/);
});
test('Unified v0, including multi-block G expansion',async()=>{
  assert.deepEqual((await inspect('zcash:'+ua.single)).payments[0].receivers,['Orchard']);
  const r=await inspect('zcash:'+ua.mixed.toUpperCase());
  assert.deepEqual(r.payments[0].receivers,['Orchard','Sapling','P2PKH']);
  assert.ok(r.warnings.includes('FALLBACK'));
});
for (const [name,address] of Object.entries(ua).slice(2)) {
  test('Unified rejection '+name,()=>assert.rejects(inspect('zcash:'+address),/UA_/));
}
for (const [error,input] of [
  ['DUPLICATE',example('duplicate')],['DUPLICATE',uri+'?address='+s],
  ['DUPLICATE',uri+'?address.1='+s+'&amount.1=2&amount.1=3'],
  ['ADDRESS','zcash://'+t],['CHECKSUM',uri.slice(0,-1)+'q'],
  ['PARAM',uri+'?amount.0=1'],['PARAM',uri+'?amount.01=1'],
  ['PARAM',uri+'?%61mount=1'],['AMOUNT',uri+'?amount=1%30'],
  ['MISSING_ADDRESS',uri+'?amount.2=4'],['MISSING_ADDRESS','zcash:?amount=2&address.1='+s],
  ['TRANSPARENT_MEMO','zcash:'+t+'?memo=QQ'],['MIXED',uri+'?address.1='+ua.mixed],
  ['UNSUPPORTED',uri+'?req-asset=QQ'],['UNSUPPORTED',uri+'?other=1'],
  ['MEMO',uri+'?memo=QQ=='],['MEMO',uri+'?memo=_w'],['MEMO',uri+'?memo=QR'],
  ['MEMO_SIZE',uri+'?memo='+'A'.repeat(684)],['CONTROL',uri+'?message=%E2%80%AE'],
  ['TEXT',uri+'?label=%FF'],['LIMIT',uri+'?amount=21000000.00000001'],
  ['LIMIT',uri+'?amount=21000000&address.1='+s+'&amount.1=1'],
  ...['.1','1.','1e2','-1','1,2','0.123456789'].map(x=>['AMOUNT',uri+'?amount='+x])
]) test('reject '+error+' '+input.slice(-22),()=>assert.rejects(inspect(input),new RegExp(error)));

function pixels(text) {
  const canvas = {getContext() {
    const width=this.width;
    const data=new Uint8ClampedArray(width*width*4).fill(255);
    this.image={data,width,height:width};
    return {fillRect(x,y,w,h) {
      if (this.fillStyle==='#fff') return;
      for (let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) {
        const at=(width*j+i)*4;
        data.fill(0,at,at+3);
      }
    }};
  }};
  draw(canvas,text);
  return canvas.image;
}
for (const name of ['expected','extra']) {
  test('QR pixel readback '+name,()=>{
    const text=example(name);
    assert.equal(readPixels(pixels(text)),text);
  });
}
test('large QR with a full memo',async()=>{
  const {uri}=await create({...order,memo:'Қ'.repeat(256)});
  assert.equal(readPixels(pixels(uri)),uri);
});
test('blank image rejected',()=>{
  assert.throws(()=>readPixels({width:10,height:10,data:new Uint8Array(400)}),/QR/);
});
test('CI exit codes',()=>{
  for (const [file,code] of [['expected',0],['extra',1],['duplicate',2]]) {
    const run=spawnSync(process.execPath,['cli.js','compare','examples/expected.txt','examples/'+file+'.txt'],{cwd:join(__dirname,'..')});
    assert.equal(run.status,code);
  }
});
test('QR readback rejects a damaged interior module even when the outline is unchanged',()=>{
  const image=pixels(example('expected'));
  const center=Math.floor(image.width/2);
  for (let y=center-3;y<=center+3;y++) for (let x=center-3;x<=center+3;x++) {
    const offset=(y*image.width+x)*4;
    for (let c=0;c<3;c++) image.data[offset+c]=255-image.data[offset+c];
  }
  assert.throws(()=>readPixels(image),/QR/);
});
