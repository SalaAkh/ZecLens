'use strict';
const {readPixels}=require('./qr');
async function detector() {
  try {
    if (typeof BarcodeDetector!=='undefined' && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
      return new BarcodeDetector({formats:['qr_code']});
    }
  } catch {}
  return null;
}
async function nativeRead(reader,image) {
  const codes=await reader.detect(image);
  if (codes.length>1) throw Error('MANY_QR');
  return codes[0]?.rawValue || '';
}

function scanner(video,onRead,onError) {
  let generation=0, timer;
  function stop() {
    generation++;
    clearTimeout(timer);
    video.srcObject?.getTracks().forEach(track=>track.stop());
    video.srcObject=null;
  }
  async function start() {
    stop();
    const session=generation;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error();
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if (session!==generation) return stream.getTracks().forEach(track=>track.stop());
      video.srcObject=stream;
      await video.play();
      const reader=await detector();
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=600;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      async function loop() {
        if (generation!==session) return;
        let text='';
        try {
          if (reader) text=await nativeRead(reader,video);
          else {
            const w=video.videoWidth,h=video.videoHeight,size=Math.min(w,h);
            ctx.drawImage(video,(w-size)/2,(h-size)/2,size,size,0,0,600,600);
            text=readPixels(ctx.getImageData(0,0,600,600));
          }
        } catch (e) {
          if (e.message==='MANY_QR' && session===generation) {stop();onError('MANY_QR');return;}
        }
        if (session!==generation) return;
        if (text) {stop();onRead(text);}
        else timer=setTimeout(loop,250);
      }
      loop();
    } catch {
      if (generation===session) {stop();onError('CAMERA');}
    }
  }
  return {start,stop};
}
module.exports={scanner,detector,nativeRead};
