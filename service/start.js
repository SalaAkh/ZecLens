'use strict';
const {createServer} = require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {randomBytes}=require('node:crypto');
const readline=require('node:readline/promises');
const {configuration,approve,api}=require('./api');
const html=readFileSync(join(__dirname,'../index.html'));
const env={...process.env};
env.APPROVAL_SECRET ||= randomBytes(32).toString('hex');

async function start() {
  const config=await configuration(env);
  if (!config && (env.OVERPAY_TOKEN || env.ZEC_TESTNET_ADDRESS)) throw Error('Check the Overpay token, approval secret and shielded Testnet address.');
  const server=createServer(async (req,res)=>{
    try {
      const url=new URL(req.url,'http://127.0.0.1:8787');
      if (url.pathname==='/' && req.method==='GET') {
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer'});
        res.end(html);
        return;
      }
      const chunks=[];
      let size=0;
      for await (const chunk of req) {
        size+=chunk.length;
        if (size>2048) {res.writeHead(413).end();return;}
        chunks.push(chunk);
      }
      const options={method:req.method,headers:req.headers};
      if (size) options.body=Buffer.concat(chunks);
      const result=await api(new Request(url,options),env);
      res.writeHead(result.status,Object.fromEntries(result.headers));
      res.end(await result.text());
    } catch {res.writeHead(400).end();}
  });
  server.listen(8787,'127.0.0.1',()=>console.log('ZecLens · http://127.0.0.1:8787'));
  if (!config) {console.log('Preview only. Checkout is disabled.');return;}
  if (!process.stdin.isTTY) return;
  const input=readline.createInterface({input:process.stdin,output:process.stdout});
  console.log('Verify the incoming 0.001 Testnet payment in the merchant wallet. Only use a memo from a confirmed payment.');
  for (;;) {
    const ref=(await input.question('Confirmed payment memo > ')).trim();
    if (!/^ZL2-[0-9a-f]{32}$/.test(ref)) continue;
    const confirm=await input.question('One new confirmed payment for this memo? Type YES to issue the receipt > ');
    if (confirm==='YES') console.log('Receipt valid for one hour:',await approve(env,ref));
  }
}
start().catch(e=>{console.error(e.message);process.exitCode=1;});
