#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const {create, inspect} = require('./src/request');
const {review} = require('./src/review');
const QRCode = require('./vendor/QRCode/index');

function saveQR(uri, file) {
  const code = new QRCode(0, 0);
  code.addData(uri);
  code.make();
  const size = code.moduleCount + 8;
  let path = '';
  code.modules.forEach((row,y)=>row.forEach((dark,x)=>{
    if (dark) path += 'M'+(x+4)+' '+(y+4)+'h1v1h-1Z';
  }));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+size*16+'" height="'+size*16+
    '" viewBox="0 0 '+size+' '+size+'"><rect width="100%" height="100%" fill="white"/>'+
    '<path fill="#12142b" d="'+path+'"/></svg>';
  fs.writeFileSync(file,svg,{flag:'wx'});
}

async function main() {
  const [command,...args] = process.argv.slice(2);
  const read = file=>fs.readFileSync(file==='-' ? 0 : file,'utf8').replace(/\r?\n$/,'');
  if (command==='trace' && args.length===3) {
    const {parseTable,trace,MAX_BYTES}=require('./src/trace');
    const tables=args.map(file=>{
      if (fs.statSync(file).size>MAX_BYTES) throw Error('TRACE_SIZE');
      return parseTable(fs.readFileSync(file,'utf8'));
    });
    const {report}=await trace(...tables);
    console.log(JSON.stringify(report,null,2));
    if (report.blocked) process.exitCode=1;
    return;
  }
  if (command==='create' && [1,2].includes(args.length)) {
    const {uri} = await create(JSON.parse(read(args[0])));
    if (args[1]) saveQR(uri,args[1]);
    console.log(uri);
    return;
  }
  if (command==='inspect' && args.length===1) {
    const observed = await inspect(read(args[0]));
    console.log(JSON.stringify({...observed, review:review(null,observed)},null,2));
    return;
  }
  if (command==='compare' && args.length===2) {
    const reference = await inspect(read(args[0]));
    const observed = await inspect(read(args[1]));
    const {differences, findings, verdict} = review(reference,observed);
    console.log(JSON.stringify({match:!differences.length, network:observed.network,
      expectedZEC:reference.total, observedZEC:observed.total, recipients:observed.payments.length,
      differences, warnings:findings, verdict}, null, 2));
    if (differences.length) process.exitCode=1;
    return;
  }
  console.error('node cli.js create invoice.json [new.svg] | inspect request.txt | compare expected.txt observed.txt | trace invoices.tsv links.tsv scans.tsv');
  process.exitCode=2;
}
main().catch(error=>{
  console.error('Rejected:',error.code || (error instanceof SyntaxError ? 'JSON' : error.message));
  process.exitCode=2;
});
