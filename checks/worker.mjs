// Run after worker-build.js. All provider and wallet calls terminate in this process.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import worker from '../dist/server/index.js';
const require=createRequire(import.meta.url);
const {receipt}=require('../service/confirm');
const {reference}=require('../src/brief');
const {single:address}=require('../test/unified.json');
const env={
  OVERPAY_TOKEN:'test-worker-token',APPROVAL_SECRET:'worker test secret '.repeat(3),
  ZEC_TESTNET_ADDRESS:address,ZECD_PORT:'18232',ZECD_AUTH:'test'
};
const call=(path,settings=env,options)=>worker.fetch(new Request('https://test.invalid'+path,options),settings);
const data={language:'ru',flags:['EMAIL','PUBLIC_MEMO'],changes:['memo']};
const nonce='a'.repeat(32);
const memoStr=await reference(data,nonce);
const txid='b'.repeat(64);
const code=await receipt(env,txid,async()=>Response.json({result:{
  txid,confirmations:2,blocktime:Math.floor(Date.now()/1000),
  details:[{category:'receive',address,amount:0.001,memoStr}]
}}));
const post={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce,data,code})};
const seen=[];
globalThis.fetch=async(url,opts)=>{
  seen.push([url,opts.method||'GET']);
  assert.equal(opts.headers.Authorization,'Bearer '+env.OVERPAY_TOKEN);
  const order={id:'order-1',payment_status:'paid'};
  if (opts.method==='POST') {
    assert.equal(opts.headers['Idempotency-Key'],'zeclens-'+memoStr);
    const note=JSON.parse(JSON.parse(opts.body).buyer_note);
    assert.equal(note.model,'openai/gpt-5-mini');
    assert.ok(note.prompt.endsWith(JSON.stringify(data)));
    for (const secret of [address,nonce,code,txid,env.APPROVAL_SECRET,'demo@example.org']) {
      assert.ok(!opts.body.includes(secret));
    }
    return Response.json({data:{...order,fulfillment_status:'processing'},payment:{status:'fully_paid'}});
  }
  return Response.json({data:{...order,fulfillment_status:'delivered',
    delivered_content:JSON.stringify({description:'Тестовый ответ',error:false})}});
};
assert.equal(await (await call('/')).text(),readFileSync(new URL('../index.html',import.meta.url),'utf8'));
assert.deepEqual(await (await call('/api/config',{})).json(),{checkout:null});
assert.deepEqual(await (await call('/api/config')).json(),{checkout:{address,amount:'0.001'}});
assert.equal((await call('/api/brief',{},post)).status,503);
assert.equal((await call('/api/brief',{...env,APPROVAL_SECRET:'x'.repeat(32)},post)).status,403);
assert.deepEqual(seen,[]);
assert.deepEqual(await (await call('/api/brief',env,post)).json(),{text:'Тестовый ответ'});
assert.deepEqual(seen,[
  ['https://overpay.com/api/v1/orders','POST'],
  ['https://overpay.com/api/v1/orders/order-1','GET']
]);
console.log('OK Worker HTML, disabled checkout, simulated Testnet receipt and Overpay delivery');
