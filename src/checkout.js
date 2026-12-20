'use strict';
const {pack,hex,reference}=require('./brief');
const {merchantRequest}=require('./merchant');
const {draw}=require('./qr');
const $=id=>document.getElementById(id);
let active=0;
const orders=new Map();

async function openBrief(check,language,t,add) {
  const generation=++active;
  const data=pack(check,language);
  const key=JSON.stringify(data);
  const box=$('payment');
  const status=$('aiText');
  box.replaceChildren();
  $('redacted').textContent=key;
  status.textContent=t('wait');
  $('aiDialog').showModal();
  let config=null;
  try {
    // The merchant server serves only /. A static project page shares its
    // origin with other sites and must never discover their checkout API.
    if (location.pathname==='/' && !location.hostname.endsWith('.github.io') &&
        /^https?:$/.test(location.protocol)) {
      const res=await fetch('/api/config',{cache:'no-store',signal:AbortSignal.timeout(4000)});
      if (res.ok) config=(await res.json()).checkout;
    }
  } catch {}
  if (generation!==active) return;
  status.textContent='';
  if (!config) {
    add(box,'div',t('previewOnly'),'notice');
    add(box,'h3',t('exampleBrief'));
    for (const flag of data.flags) add(box,'p',t(flag),'hint');
    add(box,'p',t('tryFix'),'hint');
    return;
  }
  if (!orders.has(key)) orders.set(key,{nonce:hex(crypto.getRandomValues(new Uint8Array(16)))});
  const order=orders.get(key);
  if (order.text) {status.textContent=order.text;return;}
  try {
    const memo=await reference(data,order.nonce);
    const {uri}=await merchantRequest(config.address,config.amount,memo);
    if (generation!==active) return;
    add(box,'h3','0.001 ZEC · Testnet');
    add(box,'p',t('orderHint'),'hint');
    add(box,'code',config.address+'\n'+memo);
    draw(add(box,'canvas',''),uri);
    const link=add(box,'a',t('wallet'));
    link.href=uri;
    const label=add(box,'label',t('receipt'));
    label.htmlFor='code';
    const input=add(box,'input','');
    input.id='code';
    input.type='text';
    input.autocomplete='off';
    input.value=order.code||'';
    input.oninput=()=>{order.code=input.value.trim();};
    const button=add(box,'button',t('redeem'),'primary');
    button.onclick=async()=>{
      button.disabled=true;
      status.textContent=t('wait');
      try {
        const response=await fetch('/api/brief',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({data,nonce:order.nonce,code:input.value.trim()}),signal:AbortSignal.timeout(45000)});
        if (response.status===403) throw Error('approval');
        const result=await response.json();
        if (!response.ok || !result.text) throw Error('retry');
        order.text=t('aiResult')+'\n\n'+result.text;
        if (generation===active) {
          box.replaceChildren();
          status.textContent=order.text;
        }
      } catch (err) {
        if (generation===active) status.textContent=t(err.message==='approval'?'approval':'retry');
      } finally {button.disabled=false;}
    };
  } catch {status.textContent=t('previewOnly');}
}
module.exports={openBrief};
