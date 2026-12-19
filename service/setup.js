'use strict';
// Interactive local setup. The token stays in this process and is never written to disk.
const readline=require('node:readline/promises');
const {Writable}=require('node:stream');
async function ask(prompt,hidden=false) {
  process.stdout.write(prompt);
  const output=hidden ? new Writable({write(chunk,encoding,done){done();}}) : process.stdout;
  const rl=readline.createInterface({input:process.stdin,output,terminal:true});
  try {return (await rl.question('')).trim();}
  finally {rl.close();if (hidden) process.stdout.write('\n');}
}
async function setup() {
  if (!process.stdin.isTTY) throw Error('Please start setup from a terminal.');
  const address=await ask('Merchant Testnet address (utest1 or ztestsapling1) > ');
  const config={ZEC_TESTNET_ADDRESS:address,OVERPAY_TOKEN:'pending',APPROVAL_SECRET:'x'.repeat(32)};
  if (address===require('../examples/order.json').address || !await require('./api').configuration(config)) {
    throw Error('Use your own shielded-only Testnet address, not the public example.');
  }
  const key=await ask('Overpay developer key (hidden) > ',true);
  if (!key || /\s/.test(key)) throw Error('Expected a single key.');
  process.env.ZEC_TESTNET_ADDRESS=address;
  process.env.OVERPAY_TOKEN=key;
  require('./start');
}
setup().catch(e=>{console.error(e.message);process.exitCode=1;});
