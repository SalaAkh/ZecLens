'use strict';
const QRCode = require('../vendor/QRCode/index');
const blocks = require('../vendor/QRCode/QRRSBlock');
const utils = require('../vendor/QRCode/QRUtil');

function draw(canvas, uri) {
  const code = new QRCode(0, 0); // level M
  code.addData(uri);
  code.make();
  const step = Math.ceil(960 / (code.moduleCount + 8));
  canvas.width = canvas.height = step*(code.moduleCount+8);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#12142b';
  code.modules.forEach((row,y) => row.forEach((dark,x) => {
    if (dark) ctx.fillRect((x+4)*step,(y+4)*step,step,step);
  }));
}

// Recover clean, upright, single-byte-segment QR images without a native detector.
// Reject anything that doesn't reproduce the sampled matrix, including its parity.
function decodeGrid(grid, version) {
  const size = grid.length;
  let format = 0;
  for (let i=0; i<15; i++) {
    const y = i < 6 ? i : i < 8 ? i+1 : size-15+i;
    if (grid[y][8]) format |= 1 << i;
  }
  const tag = (format ^ 0x5412) >>> 10;
  if (utils.getBCHTypeInfo(tag) !== format) return;
  const level = tag >> 3, mask = tag & 7;
  const layout = new QRCode(version,level);
  layout.mapData = () => {};
  layout.dataCache = [];
  layout.makeImpl(false,mask);
  let bits = '';
  let up = true;
  for (let col=size-1; col>0; col-=2) {
    if (col === 6) col--;
    for (let k=0; k<size; k++) {
      const y = up ? size-1-k : k;
      for (const x of [col,col-1]) {
        if (layout.modules[y][x] === null) bits += grid[y][x] ^ utils.getMask(mask,y,x);
      }
    }
    up = !up;
  }
  const parts = blocks.getRSBlocks(version,level).map(b=>new Array(b.dataCount));
  let offset = 0;
  for (let i=0; i<Math.max(...parts.map(b=>b.length)); i++) {
    for (const part of parts) {
      if (i < part.length) {
        part[i] = bits.slice(offset,offset+8);
        offset += 8;
      }
    }
  }
  const data = parts.flat().join('');
  if (!data.startsWith('0100')) return;
  const start = version < 10 ? 12 : 20;
  const length = parseInt(data.slice(4,start),2);
  if (length*8 + start > data.length) return;
  let text = '';
  for (let i=start; i<start+length*8; i+=8) text += String.fromCharCode(parseInt(data.slice(i,i+8),2));
  // A byte segment ends on a half-byte boundary. Require its terminator and
  // alternating EC/11 padding. Segno 1.6.6 adds one extra zero byte here.
  const tail = data.slice(start+length*8);
  if (!/^0000(00000000)?(1110110000010001)*(11101100)?$/.test(tail)) return;
  const check = new QRCode(version,level);
  const buffer = data.match(/.{8}/g).map(byte=>parseInt(byte,2));
  check.dataCache = QRCode.createBytes({buffer},blocks.getRSBlocks(version,level));
  check.makeImpl(false,mask);
  if (grid.every((row,y)=>row.every((dark,x)=>dark === check.modules[y][x]))) return text;
}

function readPixels({data,width,height}) {
  function dark(x,y) {
    const i = 4*(y*width+x);
    return data[i+3] > 128 && data[i]+data[i+1]+data[i+2] < 384;
  }
  let left=width, right=-1, top=height, bottom=-1;
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    if (dark(x,y)) {
      left=Math.min(x,left);
      right=Math.max(x,right);
      top=Math.min(y,top);
      bottom=Math.max(y,bottom);
    }
  }
  if (right < left || Math.abs(right-left-bottom+top)>4) throw Error('QR');
  for (let version=1; version<=40; version++) {
    const n=17+4*version;
    const sample = (x,y) => dark(left+Math.floor((x+.5)*(right-left+1)/n),
                                 top+Math.floor((y+.5)*(bottom-top+1)/n));
    if (!sample(3,3) || sample(1,1) || sample(7,3) || !sample(6,6)) continue;
    const grid=Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>sample(x,y)));
    const text = decodeGrid(grid, version);
    if (text) return text;
  }
  throw Error('QR');
}
async function readImage(file,reader,detect) {
  if (!['image/png','image/jpeg'].includes(file.type) || file.size>5*1024*1024) throw Error('QR');
  const image = await createImageBitmap(file);
  try {
    if (image.width>4096 || image.height>4096) throw Error('QR');
    if (reader) {
      const text=await detect(reader,image);
      if (text) return text;
    }
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    return readPixels(ctx.getImageData(0,0,image.width,image.height));
  } finally { image.close(); }
}
module.exports = {draw,readImage,readPixels};
