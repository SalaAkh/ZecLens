'use strict';
// Run: node verify.cjs /path/to/ZecLens
const path = require('node:path');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const {trace,parseTable} = require(path.join(root,'src/trace.js'));
const {create} = require(path.join(root,'src/request.js'));
const {address} = require(path.join(root,'examples/order.json'));
const read = name => parseTable(fs.readFileSync(path.join(__dirname,name+'.tsv'),'utf8'));

async function run() {
  const links=read('links'), scans=read('scans'), invoices=new Map();
  for (let id=4101;id<4133;id++) {
    const {uri}=await create({address,amount:'0.00648',memo:'ZecPass #'+id});
    invoices.set('p'+id,uri);
  }
  const ids=[...invoices.keys()];
  const clean=await trace(invoices,links,scans);
  assert.equal(clean.report.blocked,0);
  assert.equal(clean.rows.length,32);
  for (const row of clean.rows) {
    assert.equal(row.status,'pass');
    assert.equal(row.sameAsRow,null);
    assert.equal(links.get(row.id),scans.get(row.id));
  }
  const counts={qr:0,link:0};
  for (let i=0;i<ids.length;i++) {
    for (let j=i+1;j<ids.length;j++) {
      const swapped=new Map(scans);
      swapped.set(ids[i],scans.get(ids[j]));
      swapped.set(ids[j],scans.get(ids[i]));
      for (const first of ['qr','link']) {
        const {report}=await trace(invoices,first==='link'?swapped:links,swapped);
        assert.equal(report.blocked,2);
        assert.equal(report.rows.length,32);
        assert.doesNotMatch(JSON.stringify(report),/zcash:|ztestsapling|ZecPass|p41[0-9]{2}|0\.00648|WmVjUGFz/);
        for (const [k,r] of report.rows.entries()) {
          const paired=k===i?j:k===j?i:null;
          if (paired===null) {
            assert.equal(r.status,'pass');
            assert.equal(r.sameAsRow,null);
            continue;
          }
          assert.equal(r.status,'changed');
          assert.equal(r.firstDifference,first);
          assert.equal(r.sameAsRow,paired+1);
          assert.equal(r.ambiguous,false);
          assert.deepEqual(r.finalChanges,[{index:0,field:'memo'}]);
          assert.deepEqual(r[first+'Changes'],r.finalChanges);
          assert.deepEqual(r[first==='link'?'qrChanges':'linkChanges'],[]);
        }
        counts[first]++;
      }
    }
  }
  assert.deepEqual(counts,{qr:496,link:496});
  const dup=new Map(invoices);
  dup.set(ids[1],dup.get(ids[0]));
  const {report}=await trace(dup,dup,dup);
  assert.equal(report.blocked,2);
  for (const r of report.rows.slice(0,2)) {
    assert.equal(r.status,'review');
    assert.equal(r.ambiguous,true);
    assert.equal(r.sameAsRow,null);
  }
  const result={cleanOrdersPassed:clean.rows.length,qrSwaps:counts.qr,linkAndQrSwaps:counts.link,
    correctStageAndBothRows:counts.qr+counts.link,ambiguousRowsHeld:report.blocked};
  assert.deepEqual(result,JSON.parse(fs.readFileSync(path.join(__dirname,'results.json'),'utf8')));
  console.log(JSON.stringify(result,null,2));
}
run().catch(err=>{console.error(err);process.exitCode=1;});
