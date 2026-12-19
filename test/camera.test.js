'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {scanner,nativeRead}=require('../src/camera');
test('reject multiple QR symbols in a frame',async()=>{
  await assert.rejects(nativeRead({detect:async()=>[{rawValue:'one'},{rawValue:'two'}]},{}),/MANY_QR/);
});
test('camera session releases tracks after reading, and on late permission',async t=>{
  let stops=0;
  const stream={getTracks:()=>[{stop:()=>{stops++;}}]};
  const video={play:async()=>{}};
  global.document={createElement:()=>({getContext:()=>({})})};
  global.BarcodeDetector=class {
    static async getSupportedFormats(){return ['qr_code'];}
    async detect(){return [{rawValue:'fixture'}];}
  };
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>stream},configurable:true});
  t.after(()=>{delete global.document; delete global.BarcodeDetector; delete navigator.mediaDevices;});
  let result;
  const cam=scanner(video,text=>{result=text;},assert.fail);
  await cam.start();
  await new Promise(r=>setImmediate(r));
  assert.equal(result,'fixture');
  assert.equal(stops,1);
  assert.equal(video.srcObject,null);
  const pending=cam.start();
  cam.stop();
  await pending;
  assert.equal(stops,2);
  assert.equal(video.srcObject,null);
});
test('camera access denial reports a recoverable error',async()=>{
  const cam=scanner({},assert.fail,code=>assert.equal(code,'CAMERA'));
  await cam.start();
});
