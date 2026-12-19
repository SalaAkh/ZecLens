'use strict';
const {create,inspect} = require('./request');
const {draw,readPixels,readImage} = require('./qr');
const {review}=require('./review');
const {scanner,detector,nativeRead}=require('./camera');
const {openBrief}=require('./checkout');
let baseline, sample, verifiedURI='';
const copy = require('./copy');
const {SAMPLE:example}=require('./merchant');
const extra = 'tmEZhbWHTpdKMw5it8YDspUXSMGQyFwovpU';
const $ = id => document.getElementById(id);
let language = /^ru/i.test(navigator.language) ? 1 : 0;
let draft, result, error, timer;
let buildId = 0, auditId = 0;
function t(key) {
  if (key.startsWith('UA_')) key='UA';
  if (key === 'PUBLIC_MEMO') key='memoHint';
  return copy[key]?.[language] || key;
}
function add(parent, tag, text, style='') {
  const el = document.createElement(tag);
  el.className = style;
  el.textContent = text;
  parent.append(el);
  return el;
}
function toast(message) {
  clearTimeout(timer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  timer = setTimeout(()=>{ $('toast').hidden=true; },2000);
}
function short(address) { return address.slice(0,12)+'…'+address.slice(-9); }
function showTrace() {
  $('compose').hidden=$('audit').hidden=true;
  $('tracing').hidden=false;
  for (const id of ['traceTab','buildTab','auditTab']) $(id).setAttribute('aria-pressed',String(id==='traceTab'));
}
function tab(inspectMode) {
  $('tracing').hidden=true;
  $('traceTab').setAttribute('aria-pressed','false');
  $('compose').hidden = inspectMode;
  $('audit').hidden = !inspectMode;
  $('buildTab').setAttribute('aria-pressed',String(!inspectMode));
  $('auditTab').setAttribute('aria-pressed',String(inspectMode));
  $('reference').textContent = draft ? draft.report.total+' ZEC · '+short(draft.report.payments[0].address) : t('none');
  $('useRef').disabled = !draft;
  $('refArea').hidden=!$('useRef').checked;
  if (inspectMode) renderReport();
}
function currentReview() {
  return review(sample ? baseline : ($('useRef').checked ? draft?.report : null), result);
}
function renderReport() {
  const box = $('report');
  box.replaceChildren();
  $('export').disabled = !result;
  $('fullExport').checked=false;
  $('fullLabel').hidden=!result;
  $('brief').hidden=true;
  $('walletBox').hidden=true;
  $('wallet').removeAttribute('href');
  if (error) return add(box,'div',t(error),'summary mismatch');
  if (!result) return add(box,'p',t('pending'),'summary unverified');
  const check=currentReview();
  const banner=add(box,'div','','summary '+check.verdict);
  const head=add(banner,'div','','headline');
  const icon=check.verdict==='match'?'.offline svg':'#auditTab svg';
  head.append(document.querySelector(icon).cloneNode(true));
  add(head,'span',t(check.verdict));
  if (check.differences?.length) {
    for (const {index,field} of check.differences) {
      const key = ['memo','amount','message','label'].includes(field) ? field+'Change' : field;
      add(banner,'p','#'+index+' · '+t(key));
    }
  } else {
    add(banner,'p',t(check.verdict==='review'?'caution':check.differences?'matches':'inspectOnly'));
  }
  const totals=add(box,'div','','totals');
  for (const [name,value] of [['order',check.expectedTotal],['observed',result.total]]) {
    const part=add(totals,'div','');
    add(part,'small',t(name));
    const highlight=name==='observed' && check.differences && value!==check.expectedTotal;
    add(part,'strong',value===null?(name==='order'?'—':t('unknown')):value+' ZEC',highlight?'danger':'');
  }
  add(box,'h3',t('count')+' · '+result.payments.length+' · '+result.network);
  for (const payment of result.payments) {
    const changes=check.differences?.filter(d=>d.index===payment.index);
    const row = add(box,'div','',changes?.length?'output flagged':'output');
    const line=add(row,'div','','row');
    const name=payment.type==='Unified'?payment.receivers.join(' + '):payment.type;
    add(line,'strong','#'+payment.index+' · '+name);
    add(line,'b',payment.amount === undefined?t('unknown'):payment.amount+' ZEC');
    const detail=add(row,'details','');
    add(detail,'summary',short(payment.address));
    add(detail,'div',payment.address,'mono');
    for (const key of ['memo','label','message']) {
      if (key in payment) add(row,'p',t(key==='memo'?'memoName':key)+' · '+JSON.stringify(payment[key]));
    }
  }
  add(box,'h3',t('redFlags'));
  for (const key of check.findings.length?check.findings:['clean']) {
    const issue=add(box,'div','','issue');
    issue.append(document.querySelector('.offline svg').cloneNode(true));
    add(issue,'span',t(key));
  }
  if (check.walletEligible) {
    $('wallet').href=verifiedURI;
    $('walletBox').hidden=false;
  }
  $('brief').hidden=false;
}

async function rebuild() {
  const id = ++buildId;
  draft = null;
  $('walletBox').hidden=true;
  $('wallet').removeAttribute('href');
  const memo = $('memo').value;
  $('bytes').textContent = new TextEncoder().encode(memo).length+' / 512 '+t('bytes');
  $('status').textContent = '';
  $('qr').hidden = true;
  $('empty').hidden = false;
  $('network').textContent = '—';
  $('sum').textContent = '— ZEC';
  $('short').textContent = '—';
  $('buildError').hidden = true;
  for (const key of ['copy','download','verify']) $(key).disabled=true;
  try {
    const next = await create({address:$('address').value.trim(),amount:$('amount').value.replace(',','.'),memo});
    if (id !== buildId) return;
    const p = next.report.payments[0];
    draw($('qr'),next.uri);
    draft = next;
    $('qr').hidden=false;
    $('empty').hidden=true;
    $('network').textContent = p.address===example ? t('sample') : p.network;
    $('sum').textContent = p.amount+' ZEC';
    $('short').textContent = short(p.address);
    $('status').textContent = '✓ '+t('checked')+' · '+p.receivers.join(' + ');
    if (next.report.warnings.includes('TRANSPARENT')) $('status').textContent += ' · '+t('TRANSPARENT');
    if (next.report.warnings.includes('FALLBACK')) $('status').textContent += ' · '+t('FALLBACK');
    for (const key of ['copy','download','verify']) $(key).disabled=false;
  } catch (e) {
    if (id !== buildId) return;
    $('buildError').textContent = t(e.message);
    $('buildError').hidden = false;
  }
  if ($('tracing').hidden) tab(!$('audit').hidden);
}
function loadExample() {
  $('address').value=example;
  $('amount').value='0.025';
  $('memo').value='Almaty · Order 42';
  rebuild();
}
function selectSample(key) {
  sample=key;
  for (const name of ['match','alter','leak']) $(name).setAttribute('aria-pressed',String(name===key));
}
function resetReport() {
  auditId++;
  selectSample(null);
  result=null;
  error=null;
  verifiedURI='';
  renderReport();
}
function pixels(canvas) {
  return readPixels(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height));
}
async function audit(source,key=null,scroll=true) {
  resetReport();
  const id=auditId;
  selectSample(key);
  try {
    const uri=await source();
    if (id!==auditId) return;
    if (!key) $('uri').value=uri;
    const report=await inspect(uri);
    if (id!==auditId) return;
    result=report;
    verifiedURI=uri;
  } catch (e) {
    if (id!==auditId) return;
    error=copy[e.message] || e.message.startsWith('UA_') ? e.message : 'QR';
  }
  renderReport();
  if (scroll && matchMedia('(max-width:880px)').matches) document.querySelector('.results').scrollIntoView({block:'start'});
}
async function scenario(key,scroll=true) {
  await audit(async()=>{
    const original=await create({address:example,amount:'0.025',memo:'Almaty · Order 42'});
    baseline=original.report;
    let uri=original.uri;
    if (key==='alter') uri+='&address.1='+extra+'&amount.1=0.1';
    if (key==='leak') uri=(await create({address:example,amount:'0.025',memo:'Order 42 · demo@example.org'})).uri;
    draw($('sampleQR'),uri);
    return pixels($('sampleQR'));
  },key,scroll);
}
function download(name,url) {
  const a=document.createElement('a');
  a.href=url;
  a.download=name;
  a.click();
}
function translate() {
  document.documentElement.lang=language?'ru':'en';
  for (const id of ['closeAI','stopCamera','closeBring']) $(id).setAttribute('aria-label',t('close'));
  $('lang').querySelector('span').textContent=language?'EN':'RU';
  for (const el of document.querySelectorAll('[data-i]')) el.textContent=t(el.dataset.i);
}
$('traceTab').onclick=showTrace;
$('lang').onclick=()=>{language=1-language;translate();refreshTrace();rebuild();};
$('buildTab').onclick=$('edit').onclick=()=>tab(false);
$('auditTab').onclick=()=>tab(true);
$('example').onclick=loadExample;
for (const key of ['address','amount','memo']) $(key).oninput=rebuild;
$('verify').onclick=()=>{
  $('useRef').checked=true;
  tab(true);
  audit(()=>pixels($('qr')));
};
$('saveSample').onclick=()=>download('ZecLens-example.png',$('sampleQR').toDataURL());
$('download').onclick=()=>download('ZecLens-'+draft.report.network+'.png',$('qr').toDataURL());
$('copy').onclick=async()=>{
  const uri=draft.uri;
  try {await navigator.clipboard.writeText(uri);toast(t('copied'));}
  catch {window.prompt(t('copy'),uri);}
};
$('useRef').onchange=()=>{
  $('refArea').hidden=!$('useRef').checked;
  if (sample) resetReport();
  else renderReport();
};
$('clear').onclick=()=>{$('uri').value='';resetReport();};
$('uri').oninput=resetReport;
$('parse').onclick=()=>audit(()=>$('uri').value);
$('upload').onclick=()=>$('file').click();
$('file').onchange=()=>{
  const file=$('file').files[0];
  if (!file) return;
  $('file').value='';
  $('uri').value='';
  audit(async()=>readImage(file,await detector(),nativeRead));
};
for (const key of ['match','alter','leak']) $(key).onclick=()=>scenario(key);
$('export').onclick=()=>{
  const {verdict,findings,differences,walletEligible}=currentReview();
  const report=$('fullExport').checked?{...result,review:currentReview()}:
    {format:'zeclens-inspect-v1',review:{verdict,findings,differences,walletEligible}};
  $('fullExport').checked=false;
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  download('ZecLens-report.json',url);
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const camera=scanner($('video'),text=>{
  $('cameraDialog').close();
  audit(()=>text);
},key=>{
  $('cameraDialog').close();
  audit(()=>{throw Error(key);});
});
$('scan').onclick=()=>{
  $('cameraDialog').showModal();
  camera.start();
};
$('stopCamera').onclick=()=>$('cameraDialog').close();
$('cameraDialog').onclose=camera.stop;
function closeCamera() {
  camera.stop();
  if ($('cameraDialog').open) $('cameraDialog').close();
}
document.addEventListener('visibilitychange',()=>{if (document.hidden) closeCamera();});
window.addEventListener('pagehide',closeCamera);
$('closeAI').onclick=()=>$('aiDialog').close();
$('brief').onclick=()=>openBrief(currentReview(),language?'ru':'en',t,add);
translate();
const refreshTrace=require('./trace-ui').init({t,add,download});
loadExample();
scenario('alter',false);
