'use strict';
const {trace,parseTable,checkKeys,MAX_BYTES,MAX_ROWS}=require('./trace');
const {readImage,draw,readPixels}=require('./qr');
const {detector,nativeRead}=require('./camera');
const {compare}=require('./request');
const batches=require('./batches');
const $=id=>document.getElementById(id);
const buttons={swap:'swap',leak:'leakBatch',clean:'cleanBatch'};
const stages=['invoice','link','qr'];
const labels=['invoice','linkStage','qrStage'];

function imported(files) {
  if (files.length>MAX_ROWS+2 || files.reduce((s,f)=>s+f.size,0)>24*1024*1024) throw Error('TRACE_SIZE');
  const byName=new Map(files.map(file=>[file.name,file]));
  const tables=['invoices.tsv','links.tsv'].map(name=>byName.get(name));
  if (files.length!==byName.size || tables.some(f=>!f)) throw Error('TRACE_KEYS');
  if (tables.some(f=>f.size>MAX_BYTES)) throw Error('TRACE_SIZE');
  const pngs=new Map();
  for (const file of files) {
    if (tables.includes(file)) continue;
    if (!file.name.endsWith('.png')) throw Error('TRACE_KEYS');
    if (file.size>5*1024*1024) throw Error('TRACE_SIZE');
    pngs.set(file.name.slice(0,-4),file);
  }
  return Promise.all(tables.map(f=>f.text())).then(([invoices,links])=>({invoices,links,pngs}));
}

async function staticPNG(blob) {
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const view=new DataView(bytes.buffer);
  if (view.getUint32(0)!==0x89504e47 || view.getUint32(4)!==0x0d0a1a0a ||
      view.getUint32(16)>4096 || view.getUint32(20)>4096) throw Error();
  for (let p=8;p+12<=bytes.length;p+=view.getUint32(p)+12) {
    const type=view.getUint32(p+4);
    if (type===0x6163544c) throw Error(); // acTL (animated PNG)
    if (type===0x49454e44) return new Blob([bytes],{type:'image/png'});
  }
  throw Error();
}

function init({t,add,download}) {
  let generation=0,state=null,selected=0,problem;
  function fieldName(field) {
    return t(['memo','amount','message','label'].includes(field)?field+'Change':field);
  }
  function detail(row) {
    const box=$('traceDetail');
    box.replaceChildren();
    const head=add(box,'div','','row');
    add(head,'h2',row.id);
    add(head,'small',row.qr.network);
    const ticket=add(box,'div','','traceTicket');
    const image=add(ticket,'img','');
    image.src=state.images.get(row.id);
    image.alt=t('qrStage')+' '+row.id;
    const info=add(ticket,'div','');
    add(info,'small',t('observed'));
    add(info,'strong',row.qr.total===null?t('unknown'):row.qr.total+' ZEC');
    add(info,'p',row.qr.payments.length===1?row.qr.payments[0].receivers.join(' + '):
      t('count')+' · '+row.qr.payments.length);
    const samePay=stages.every(key=>compare(row.invoice,row[key]).every(d=>['memo','message','label'].includes(d.field)));
    if (samePay && row.firstDifference) add(box,'div','✓  '+t('samePay'),'samePay');
    const note=add(box,'div','','diagnosis '+row.status);
    if (row.firstDifference) {
      const link=row.firstDifference==='link';
      add(note,'strong',t('changedAt')+' · '+t(link?'linkStage':'qrStage'));
      for (const [name,changes] of [['linkStage',row.linkChanges],['qrStage',row.qrChanges]]) {
        if (changes.length) add(note,'p',t(name)+' · '+changes.map(d=>'#'+d.index+' '+fieldName(d.field)).join(', '));
      }
      if (row.sameAsRow) add(note,'p',t('sameAs')+' '+state.rows[row.sameAsRow-1].id+'.');
      add(note,'p',t(link?'linkAdvice':'holdAdvice'));
    } else add(note,'strong',t(row.status==='pass'?'noDiff':'risks'));
    if (row.ambiguous) add(note,'p',t('ambiguous'));
    for (const flag of row.flags) {
      if (!['MULTIPLE','PUBLIC_MEMO'].includes(flag)) add(note,'p',t(flag));
    }
    const fields=add(box,'details','','traceFields');
    add(fields,'summary',t('inspectRow'));
    for (const [i,key] of stages.entries()) {
      add(fields,'h3',t(labels[i])+' · '+row[key].network);
      for (const p of row[key].payments) {
        add(fields,'strong','#'+p.index+' · '+(p.amount===undefined?t('unknown'):p.amount+' ZEC'));
        add(fields,'div',p.address,'mono');
        for (const k of ['memo','message','label']) {
          if (k in p) add(fields,'p',t(k==='memo'?'memoName':k)+' · '+JSON.stringify(p[k]));
        }
      }
    }
  }
  function render() {
    const status=$('traceStatus');
    status.hidden=!!state;
    $('traceBody').hidden=!state;
    for (const [mode,id] of Object.entries(buttons)) $(id).setAttribute('aria-pressed',String(mode===state?.mode));
    $('sourceTag').textContent=state?t(state.rebuilt?'regenerated':state.mode?'testSource':'yourBatch'):'';
    if (!state) {
      status.textContent=problem?t(problem[1])+(problem[2]||''):t('wait');
      status.className=problem?'summary mismatch':'hint';
      return;
    }
    const {rows,report,mode,rebuilt}=state;
    $('release').textContent=t(report.blocked?'releaseBlock':'releaseGo');
    $('release').className=report.blocked?'hold':'go';
    $('batchTitle').textContent=report.blocked?t('blockedCount')+' · '+report.blocked+' / '+rows.length:
      t('passCount')+' · '+rows.length+' / '+rows.length;
    $('batchNote').textContent=t(rebuilt?'traceFixed':'traceHint');
    $('reprint').hidden=!mode || rebuilt || !report.blocked;
    const list=$('batchList');
    list.replaceChildren();
    for (const [i,row] of rows.entries()) {
      const button=add(list,'button','','pathRow '+row.status);
      button.setAttribute('aria-pressed',String(i===selected));
      const name=add(button,'span','','orderName');
      add(name,'b',row.id);
      add(name,'small',row.invoice.total===null?t('unknown'):row.invoice.total+' ZEC');
      for (const [j,key] of stages.entries()) {
        const payments=row[key].payments;
        const memo=payments.length===1 && payments[0].memo;
        const changed=key==='link'?row.linkChanges.length:key==='qr'?row.finalChanges.length:0;
        const cell=add(button,'span','','step'+(changed?' changed':''));
        add(cell,'i',changed?'×':row.status==='review'?'!':'✓');
        const value=add(cell,'span',memo || (payments.length===1?payments[0].type:t('count')+' '+payments.length));
        value.title=value.textContent;
        cell.setAttribute('aria-label',t(labels[j])+' '+value.textContent);
      }
      button.onclick=()=>{
        selected=i;
        for (const item of list.children) item.setAttribute('aria-pressed',String(item===button));
        detail(row);
        if (matchMedia('(max-width:880px)').matches) $('traceDetail').scrollIntoView({block:'nearest'});
      };
    }
    detail(rows[selected]);
  }
  async function run(mode,files,rebuilt=false) {
    const id=++generation;
    state=null;
    problem=null;
    $('batchList').replaceChildren();
    $('traceDetail').replaceChildren();
    render();
    try {
      const input=mode?batches[mode]:await imported(files);
      const invoices=parseTable(input.invoices),links=parseTable(input.links);
      const pngs=new Map(input.pngs),scans=new Map(),images=new Map();
      checkKeys(invoices,links);
      checkKeys(invoices,pngs);
      const reader=mode?null:await detector();
      for (const key of invoices.keys()) {
        if (id!==generation) return;
        try {
          let uri,image;
          if (rebuilt) {
            const canvas=document.createElement('canvas');
            draw(canvas,links.get(key));
            uri=readPixels(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height));
            image=canvas.toDataURL();
          } else {
            const bytes=mode?new Blob([Uint8Array.from(atob(pngs.get(key)),c=>c.charCodeAt(0))]):pngs.get(key);
            const png=await staticPNG(bytes);
            uri=await readImage(png,reader,nativeRead);
            image=await new Promise((resolve,reject)=>{
              const file=new FileReader();
              file.onload=()=>resolve(file.result);
              file.onerror=reject;
              file.readAsDataURL(png);
            });
          }
          scans.set(key,uri);
          images.set(key,image);
        } catch {throw Error('TRACE_QR #'+(scans.size+1));}
      }
      const result=await trace(invoices,links,scans);
      if (id!==generation) return;
      selected=Math.max(0,result.rows.findIndex(r=>r.status!=='pass'));
      state={...result,mode,images,rebuilt};
    } catch (err) {
      if (id!==generation) return;
      problem=/^(TRACE_[A-Z]+)( #\d+)?$/.exec(err.message)||['','TRACE_ERROR'];
    }
    render();
  }
  $('shareTrace').onclick=()=>{
    if (!state) return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(state.report,null,2)],{type:'application/json'}));
    download('ZecLens-trace.json',url);
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  $('bring').onclick=()=>$('bringDialog').showModal();
  $('closeBring').onclick=()=>$('bringDialog').close();
  $('pickBatch').onclick=()=>$('batchFiles').click();
  $('batchFiles').onchange=()=>{
    const files=Array.from($('batchFiles').files);
    $('batchFiles').value='';
    $('bringDialog').close();
    if (files.length) run(null,files);
  };
  for (const [mode,button] of Object.entries(buttons)) $(button).onclick=()=>run(mode);
  $('reprint').onclick=()=>{if (state?.mode) run(state.mode,null,true);};
  run('swap');
  return render;
}
module.exports={init};
