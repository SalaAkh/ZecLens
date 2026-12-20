'use strict';
// Build a separate 34-file browser import with exactly one QR pair swapped.
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve(process.argv[2] || path.join(__dirname, '..'));
const {create}=require(path.join(root,'src/request.js'));
const {address}=require(path.join(root,'examples/order.json'));
const dst=path.join(__dirname,'import-swap');
async function prepare() {
  fs.mkdirSync(dst,{recursive:true});
  const expected=[];
  for(let id=4101;id<=4132;id++) {
    const source=id===4101?4132:id===4132?4101:id;
    const {uri}=await create({address,amount:'0.00648',memo:'ZecPass #'+id});
    expected.push('p'+id+'\t'+uri+'\n');
    fs.copyFileSync(path.join(__dirname,'png','p'+source+'.png'),path.join(dst,'p'+id+'.png'));
  }
  fs.writeFileSync(path.join(dst,'invoices.tsv'),expected.join(''));
  fs.copyFileSync(path.join(__dirname,'links.tsv'),path.join(dst,'links.tsv'));
}
prepare().catch(err=>{console.error(err);process.exitCode=1;});
