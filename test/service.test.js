'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create,inspect}=require('../src/request');
const {review}=require('../src/review');
const {pack,reference}=require('../src/brief');
const {api,approve,configuration}=require('../service/api');
const {receipt}=require('../service/confirm');
const order=require('../examples/order.json');
const env={ZEC_TESTNET_ADDRESS:order.address,OVERPAY_TOKEN:'fake',APPROVAL_SECRET:'a'.repeat(32),ZECD_PORT:'18232',ZECD_AUTH:'test'};
const data={language:'en',flags:['EMAIL'],changes:['memo']};
const nonce='0'.repeat(32);
const txid='1'.repeat(64);
const request=values=>new Request('https://local.test/api/brief',{method:'POST',
  body:JSON.stringify({data,nonce,...values}),headers:{'Content-Type':'application/json'}});
const mockOrder={id:'example',fulfillment_status:'delivered',delivered_content:JSON.stringify({description:'Test brief',error:false})};
const mockPaid={data:mockOrder,payment:{status:'fully_paid'}};
async function run(args,provider,config=env) {
  const code=await approve(env,await reference(data,nonce));
  return api(request({code,...args}),config,provider);
}
test('Testnet handoff requires a matching reference',async()=>{
  const {report}=await create(order);
  assert.equal(review(null,report).walletEligible,false);
  assert.equal(review(report,report).walletEligible,true);
  const changed=await create({...order,amount:'2'});
  assert.equal(review(report,changed.report).walletEligible,false);
});
test('Mainnet cannot open the Testnet handoff',async()=>{
  const actual=await inspect('zcash:'+require('./unified.json').mixed+'?amount=1');
  assert.equal(review(actual,actual).walletEligible,false);
  assert.equal(await configuration({...env,ZEC_TESTNET_ADDRESS:actual.payments[0].address}),null);
});
for (const [flag,memo] of [['EMAIL','guest@example.org'],['PHONE','+7 700 000 00 00'],['LINK','https://example.org'],['SECRET','seed phrase']]) {
  test('Detect and redact '+flag,async()=>{
    const {report}=await create({...order,memo});
    const r=review(report,report);
    assert.ok(r.findings.includes(flag));
    assert.equal(r.walletEligible,false);
    const input=pack(r,'ru');
    assert.deepEqual(input,{language:'ru',flags:[flag,'PUBLIC_MEMO'],changes:[]});
    assert(!JSON.stringify(input).includes(memo));
  });
}
test('checkout closed without configuration',async()=>{
  const result=await run({},null,{});
  assert.equal(result.status,503);
});
test('receipt binds the flags, nonce, address, price, expiry and language',async()=>{
  let calls=0;
  const expired=await approve(env,await reference(data,nonce),Date.now()-3700000);
  for (const input of [{nonce:'b'.repeat(32)},{code:expired},{code:'wrong'},{data:{...data,language:'ru'}},{data:{...data,flags:[]}}]) {
    assert.equal((await run(input,()=>calls++)).status,403);
  }
  assert.equal(calls,0);
});
test('reject arbitrary prompt or extra fields',async()=>{
  for (const object of [{...data,input:'memo'},{...data,flags:['free text']}]) {
    assert.equal((await run({data:object},null)).status,400);
  }
});
test('Overpay request contract, idempotent retries, no invoice data',async()=>{
  const keys=[];
  async function provider(url,opts) {
    assert.equal(url,'https://overpay.com/api/v1/orders');
    keys.push(opts.headers['Idempotency-Key']);
    const payload=JSON.parse(opts.body);
    assert.equal(payload.authorization_cents,25);
    assert.equal(payload.pay,'merchant_credits');
    assert.ok(JSON.parse(payload.buyer_note).prompt.includes('EMAIL'));
    for (const value of [order.address,order.amount,order.memo,nonce]) assert(!opts.body.includes(value));
    return Response.json(mockPaid);
  }
  for (let i=0;i<2;i++) assert.equal((await (await run({},provider)).json()).text,'Test brief');
  assert.ok(keys[0] && keys[0]===keys[1]);
});
test('polls a pending order and reads delivered_content',async()=>{
  const response=await run({},async(url,opts)=>opts.method==='POST'
    ? Response.json({...mockPaid,data:{id:'123',fulfillment_status:'processing'}})
    : Response.json({data:mockOrder}));
  assert.equal((await response.json()).text,'Test brief');
});
test('provider rejection cannot fabricate a result',async()=>{
  for (const result of [{payment:{status:'failed'}},{...mockPaid,data:{...mockOrder,fulfillment_status:'failed'}}]) {
    const response=await run({},async()=>Response.json(result));
    assert.equal(response.status,502);
  }
});
test('read-only zecd transaction verification gates receipt',async()=>{
  const memoStr=await reference(data,nonce);
  const item={category:'receive',amount:0.001,address:order.address,memoStr};
  const response={txid,confirmations:1,blocktime:Math.floor(Date.now()/1000),details:[item]};
  const rpc=override=>async(url,options)=>{
    assert.equal(JSON.parse(options.body).method,'gettransaction');
    return Response.json({result:{...response,...override}});
  };
  const code=await receipt(env,txid,rpc({}));
  assert.equal((await run({code},async()=>Response.json(mockPaid))).status,200);
  for (const changes of [{txid:''},{confirmations:0},{blocktime:0},{details:[item,item]},
    ...[{category:'send'},{amount:0.0001},{address:'other'},{memoStr:''}].map(x=>({details:[{...item,...x}]}))]) {
    await assert.rejects(receipt(env,txid,rpc(changes)));
  }
});
