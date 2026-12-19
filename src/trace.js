'use strict';
const {inspect,compare}=require('./request');
const {review}=require('./review');

const MAX_ROWS=32;
const MAX_BYTES=MAX_ROWS*16500;
const validID=id=>typeof id==='string' && /^[A-Za-z0-9_-]{1,48}$/.test(id);

// File names are join keys. Never infer identities from selection or row order.
function parseTable(text) {
  if (typeof text!=='string' || text.length>MAX_BYTES) throw Error('TRACE_SIZE');
  const lines=text.replace(/^\uFEFF/,'').replace(/\r?\n$/,'').split(/\r?\n/);
  if (lines.length>MAX_ROWS) throw Error('TRACE_SIZE');
  const rows=new Map();
  for (const line of lines) {
    const [id,uri,extra]=line.split('\t');
    if (!validID(id) || !uri || extra!==undefined || rows.has(id)) throw Error('TRACE_FORMAT');
    rows.set(id,uri);
  }
  return rows;
}

function checkKeys(invoices,other) {
  if (invoices.size!==other.size || [...invoices.keys()].some(id=>!other.has(id))) {
    throw Error('TRACE_KEYS');
  }
}

async function readStage(uri,stage,row) {
  try { return await inspect(uri); }
  catch { throw Error('TRACE_'+stage+' #'+row); }
}

// No raw invoice fields, file names or user-chosen identifiers in the shared view.
function redacted(rows) {
  return {format:'zeclens-trace-v1',blocked:rows.filter(row=>row.status!=='pass').length,
    rows:rows.map(({row,status,firstDifference,linkChanges,qrChanges,finalChanges,
      sameAsRow,ambiguous,flags})=>({row,status,firstDifference,linkChanges,qrChanges,
        finalChanges,sameAsRow,ambiguous,flags}))};
}

async function trace(invoices,links,scans) {
  checkKeys(invoices,links);
  checkKeys(invoices,scans);
  if (!invoices.size || invoices.size>MAX_ROWS) throw Error('TRACE_SIZE');
  const rows=[];
  for (const [id,uri] of invoices) {
    if (!validID(id)) throw Error('TRACE_FORMAT');
    const row=rows.length+1;
    const invoice=await readStage(uri,'INVOICE',row);
    const link=await readStage(links.get(id),'LINK',row);
    const qr=await readStage(scans.get(id),'QR',row);
    const linkChanges=compare(invoice,link);
    const qrChanges=compare(link,qr);
    const finalChanges=compare(invoice,qr);
    const firstDifference=linkChanges.length?'link':qrChanges.length?'qr':null;
    const flags=[...new Set([invoice,link,qr].flatMap(stage=>review(invoice,stage).findings))];
    rows.push({id,row,invoice,link,qr,linkChanges,qrChanges,finalChanges,firstDifference,flags});
  }
  for (const r of rows) {
    const matches=rows.filter(other=>!compare(other.invoice,r.qr).length);
    r.ambiguous=matches.length>1 ||
      rows.some(other=>other!==r && !compare(other.invoice,r.invoice).length);
    r.sameAsRow=matches.length===1 && matches[0]!==r ? matches[0].row : null;
    // Multiple outputs and visible memos are allowed if intentionally present.
    const risk=r.flags.some(f=>!['MULTIPLE','PUBLIC_MEMO'].includes(f));
    r.status=r.firstDifference?'changed':risk || r.ambiguous?'review':'pass';
  }
  return {rows,report:redacted(rows)};
}

module.exports={trace,parseTable,checkKeys,validID,MAX_BYTES,MAX_ROWS};
