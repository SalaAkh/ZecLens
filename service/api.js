'use strict';
const {canonical,reference,hex} = require('../src/brief');
const {merchantRequest,PRICE} = require('../src/merchant');

const MODEL = 'openai/gpt-5-mini';
const AUTHORIZATION_CENTS = 25;
const LISTING = '7d695e95-6c9c-5a26-a685-57fec7f8bfad';
const base = 'https://overpay.com/api/v1/orders';
const utf8 = value=>new TextEncoder().encode(value);

async function configuration(env) {
  const address = env.ZEC_TESTNET_ADDRESS;
  if (typeof env.OVERPAY_TOKEN!=='string' || !/^\S+$/.test(env.OVERPAY_TOKEN) ||
      typeof env.APPROVAL_SECRET!=='string' || env.APPROVAL_SECRET.trim().length<32) return null;
  try {
    await merchantRequest(address,PRICE,'ZecLens');
    return {address,amount:PRICE};
  } catch { return null; }
}

async function keyFor(secret) {
  return crypto.subtle.importKey('raw',utf8(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
function payload(config,ref,expires) {
  if (!/^ZL2-[0-9a-f]{32}$/.test(ref)) throw Error('INVALID_ORDER');
  return utf8([ref,config.address,config.amount,expires].join('|'));
}
async function approve(env,ref,now=Date.now()) {
  const config=await configuration(env);
  if (!config) throw Error('CONFIG');
  const expires=Math.floor(now/1000)+3600;
  const key=await keyFor(env.APPROVAL_SECRET);
  const signature=await crypto.subtle.sign('HMAC',key,payload(config,ref,expires));
  return expires+'.'+hex(signature);
}
async function verify(env,config,ref,code) {
  if (typeof code!=='string' || !/^\d{10}\.[a-f0-9]{64}$/.test(code)) return false;
  const [expires,signature]=code.split('.');
  const seconds=Number(expires)-Math.floor(Date.now()/1000);
  if (seconds<=0 || seconds>3600) return false;
  const bytes=Uint8Array.from(signature.match(/../g),pair=>parseInt(pair,16));
  const key=await keyFor(env.APPROVAL_SECRET);
  return crypto.subtle.verify('HMAC',key,bytes,payload(config,ref,expires));
}

async function infer(token,ref,summary,request) {
  const language=summary.language==='ru'?'Russian':'English';
  const prompt=[
    'Write a short developer remediation brief in '+language+' for a Zcash ZIP 321 payment request.',
    'Use these local indicator names as tentative findings and changed field types only.',
    'Explain the most important risk, give a concrete checkout fix and a regression test.',
    'Memo content is visible in a URI even if later encrypted on chain. Never infer fraud, identity or settlement.',
    'Never ask for keys or tell the reader to pay. Plain text, no links, at most 120 words.',
    JSON.stringify(summary)
  ].join('\n');
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
  const deadline=AbortSignal.timeout(40000);
  const result=await request(base,{
    method:'POST', headers:{...headers,'Idempotency-Key':'zeclens-'+ref},
    body:JSON.stringify({listing_id:LISTING,pay:'merchant_credits',authorization_cents:AUTHORIZATION_CENTS,
      buyer_note:JSON.stringify({model:MODEL,prompt})}),
    redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(12000)])
  });
  if (!result.ok) throw Error('PROVIDER');
  const {data,payment}=await result.json();
  if (!['fully_paid','already_paid'].includes(payment?.status) || !/^[\w-]+$/.test(data?.id||'')) throw Error('UNPAID');
  let order=data;
  // The public listing quotes a p90 of 20s. Stay under the client's 45s deadline.
  for (let attempt=0; ; attempt++) {
    if (order.id!==data.id || order.payment_status!=='paid') throw Error('ORDER');
    if (order.fulfillment_status==='delivered' && order.delivered_content) {
      const content=JSON.parse(order.delivered_content);
      if (content.error || typeof content.description!=='string' || !content.description.trim()) throw Error('INFERENCE');
      return {text:content.description.slice(0,4000),model:content.model,cost:content.usage?.cost};
    }
    if (['failed','cancelled','rejected'].includes(order.fulfillment_status)) throw Error('INFERENCE');
    if (attempt>=16 || deadline.aborted) throw Error('PENDING');
    if (attempt) await new Promise(resolve=>setTimeout(resolve,2000));
    const response=await request(base+'/'+data.id,{headers,redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)])});
    if (!response.ok) throw Error('POLL');
    order=(await response.json()).data;
  }
}

function json(data,status=200) {
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
async function api(req,env,request=fetch) {
  const path=new URL(req.url).pathname;
  const config=await configuration(env);
  if (req.method==='GET' && path==='/api/config') return json({checkout:config});
  if (req.method!=='POST' || path!=='/api/brief') return json({error:'ROUTE'},404);
  if (!config) return json({error:'OFFLINE'},503);
  if (req.headers.get('Content-Type')!=='application/json' || Number(req.headers.get('content-length'))>2048)
    return json({error:'FORMAT'},400);
  let summary,ref;
  try {
    const raw=await req.text();
    if (raw.length>2048) throw Error();
    const {data,nonce,code}=JSON.parse(raw);
    summary=canonical(data);
    ref=await reference(summary,nonce);
    if (!await verify(env,config,ref,code)) return json({error:'APPROVAL'},403);
  } catch {return json({error:'FORMAT'},400);}
  try { return json(await infer(env.OVERPAY_TOKEN,ref,summary,request)); }
  catch { return json({error:'RETRY_SAME_ORDER'},502); }
}
module.exports={api,approve,configuration,LISTING,MODEL,AUTHORIZATION_CENTS};
