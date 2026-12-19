'use strict';
const {configuration,approve}=require('./api');

async function receipt(env,txid,request=fetch) {
  const config=await configuration(env);
  const port=Number(env.ZECD_PORT);
  if (!config || !Number.isInteger(port) || port<1 || port>65535 || !env.ZECD_AUTH) throw Error('CONFIG');
  if (!/^[0-9a-f]{64}$/.test(txid)) throw Error('TXID');
  const reply=await request('http://127.0.0.1:'+port+'/',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from(env.ZECD_AUTH).toString('base64')},
    body:JSON.stringify({jsonrpc:'1.0',id:'zeclens',method:'gettransaction',params:[txid]})
  });
  if (!reply.ok) throw Error('RPC_ERROR');
  const {result:tx,error}=await reply.json();
  if (error || tx?.txid!==txid || !Number.isInteger(tx.confirmations) || tx.confirmations<1 ||
      !Number.isInteger(tx.blocktime) || Math.abs(Date.now()/1000-tx.blocktime)>3600) throw Error('NOT_RECENT_CONFIRMED');
  const matches=tx.details.filter(p=>p.category==='receive' && p.address===config.address &&
    p.amount===Number(config.amount) && /^ZL2-[a-f0-9]{32}$/.test(p.memoStr));
  if (matches.length!==1) throw Error('NO_UNIQUE_PAYMENT');
  return approve(env,matches[0].memoStr);
}
if (require.main===module) {
  receipt(process.env,process.argv[2]).then(console.log).catch(e=>{
    console.error(e.message);
    process.exitCode=1;
  });
}
module.exports={receipt};
