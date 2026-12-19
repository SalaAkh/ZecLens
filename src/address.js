'use strict';

// RFC 7693, unkeyed BLAKE2b with ZIP 316 personalization. Only public address data.
const iv = [
  0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n
];
const schedule = [
  '0123456789abcdef', 'ea489fd61c02b753', 'b8c052fdae367194', '7931dcbe265a40f8',
  '905724afe1bc683d', '2c6a0b834d75fe19', 'c51fed4a0763928b', 'db7ec13950f4862a',
  '6fe9b308c2d714a5', 'a2847615fb9e3cd0'
].map(row => Array.from(row, ch => parseInt(ch, 16)));
const word = n => BigInt.asUintN(64, n);
const rotate = (x, n) => word((x >> n) | (x << (64n - n)));
const encoder = new TextEncoder();

function blake(data, size, person) {
  const h = iv.slice();
  h[0] ^= BigInt(0x01010000 + size);
  const tag = new DataView(person.buffer);
  h[6] ^= tag.getBigUint64(0, true);
  h[7] ^= tag.getBigUint64(8, true);
  for (let start = 0; start < data.length; start += 128) {
    const block = new Uint8Array(128);
    block.set(data.subarray(start, start + 128));
    const view = new DataView(block.buffer);
    const m = Array.from({length:16}, (_, i) => view.getBigUint64(i * 8, true));
    const v = [...h, ...iv];
    v[12] ^= BigInt(Math.min(start + 128, data.length));
    if (start + 128 >= data.length) v[14] = word(~v[14]);
    function mix(a, b, c, d, x, y) {
      v[a] = word(v[a] + v[b] + m[x]);
      v[d] = rotate(v[d] ^ v[a], 32n);
      v[c] = word(v[c] + v[d]);
      v[b] = rotate(v[b] ^ v[c], 24n);
      v[a] = word(v[a] + v[b] + m[y]);
      v[d] = rotate(v[d] ^ v[a], 16n);
      v[c] = word(v[c] + v[d]);
      v[b] = rotate(v[b] ^ v[c], 63n);
    }
    for (let round = 0; round < 12; round++) {
      const s = schedule[round % 10];
      for (let j = 0; j < 4; j++) mix(j, j+4, j+8, j+12, s[2*j], s[2*j+1]);
      for (let j = 0; j < 4; j++) {
        mix(j, 4+(j+1)%4, 8+(j+2)%4, 12+(j+3)%4, s[8+2*j], s[9+2*j]);
      }
    }
    for (let i = 0; i < 8; i++) h[i] ^= v[i] ^ v[i+8];
  }
  const out = new DataView(new ArrayBuffer(64));
  h.forEach((n, i) => out.setBigUint64(i*8, n, true));
  return new Uint8Array(out.buffer, 0, size);
}

function unified(payload, hrp) {
  if (payload.length < 38) throw Error('UA_SIZE');
  const split = Math.min(64, Math.floor(payload.length / 2));
  const left = payload.subarray(0, split);
  const right = payload.subarray(split);
  for (const round of [1, 0]) {
    const tag = new Uint8Array(16);
    tag.set(encoder.encode('UA_F4Jumble_H'));
    tag[13] = round;
    const hash = blake(right, split, tag);
    for (let i = 0; i < split; i++) left[i] ^= hash[i];
    tag[12] = 71; // G
    for (let i = 0; i < right.length; i += 64) {
      new DataView(tag.buffer).setUint16(14, i/64, true);
      const mask = blake(left, 64, tag);
      for (let j = 0; j < 64 && i+j < right.length; j++) right[i+j] ^= mask[j];
    }
  }
  const padding = encoder.encode(hrp.padEnd(16, '\0'));
  if (!payload.slice(-16).every((n,i) => n === padding[i])) throw Error('UA_PADDING');
  const body = payload.slice(0,-16);
  const receivers = [];
  let previous = -1;
  for (let pos = 0; pos < body.length;) {
    // Restricted to the four standard receiver types, all one-byte CompactSize.
    const type = body[pos++];
    const size = body[pos++];
    if (type > 3) throw Error('UA_UNSUPPORTED');
    if (type <= previous || (type === 1 && previous === 0)) throw Error('UA_ORDER');
    if (size !== [20,20,43,43][type] || pos + size > body.length) throw Error('UA_SIZE');
    receivers.push(['P2PKH','P2SH','Sapling','Orchard'][type]);
    previous = type;
    pos += size;
  }
  if (previous < 2) throw Error('UA_SHIELDED');
  return receivers.reverse();
}

const alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function decodeBech(address, hrp, constant) {
  const values = Array.from(address.slice(hrp.length + 1), c => alphabet.indexOf(c));
  if (values.includes(-1) || values.length < 7) throw Error('ADDRESS');
  const codes = Array.from(hrp, c => c.charCodeAt(0));
  const generators = [0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];
  let sum = 1;
  for (const v of [...codes.map(n => n>>5),0,...codes.map(n => n&31),...values]) {
    const high = sum >>> 25;
    sum = (sum & 0x1ffffff) << 5 ^ v;
    for (let j=0; j<5; j++) if (high >> j & 1) sum ^= generators[j];
  }
  if (sum !== constant) throw Error('CHECKSUM');
  let bits = 0, acc = 0;
  const bytes = [];
  for (const v of values.slice(0,-6)) {
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 255);
    }
  }
  if (bits > 4 || acc & ((1 << bits)-1)) throw Error('ADDRESS');
  return Uint8Array.from(bytes);
}

async function transparent(address) {
  if (address.length !== 35) throw Error('ADDRESS');
  let number = 0n;
  for (const char of address) {
    const n = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(char);
    if (n < 0) throw Error('ADDRESS');
    number = number * 58n + BigInt(n);
  }
  const raw = new Uint8Array(26);
  for (let i = 25; i >= 0; i--) {
    raw[i] = Number(number & 255n);
    number >>= 8n;
  }
  const version = raw[0]*256 + raw[1];
  const format = new Map([[0x1cb8,'P2PKH'],[0x1cbd,'P2SH'],[0x1d25,'P2PKH'],[0x1cba,'P2SH']]);
  if (number || !format.has(version)) throw Error('ADDRESS');
  const digest = data => crypto.subtle.digest('SHA-256', data);
  const check = new Uint8Array(await digest(await digest(raw.slice(0,22))));
  if (!raw.slice(22).every((v,i) => v === check[i])) throw Error('CHECKSUM');
  const network = [0x1d25,0x1cba].includes(version) ? 'Testnet' : 'Mainnet';
  return {network, type:'Transparent', receivers:[format.get(version)]};
}

async function inspectAddress(address) {
  if (!/^[A-Za-z0-9]{10,512}$/.test(address)) throw Error('ADDRESS');
  if (/^t[13m2]/.test(address)) return transparent(address);
  const addr = address.toLowerCase();
  if (address !== addr && address !== addr.toUpperCase()) throw Error('ADDRESS');
  const hrp = addr.split('1')[0];
  const network = hrp.includes('test') ? 'Testnet' : 'Mainnet';
  if (hrp === 'zs' || hrp === 'ztestsapling') {
    if (decodeBech(addr, hrp, 1).length !== 43) throw Error('ADDRESS');
    return {network, type:'Sapling', receivers:['Sapling']};
  }
  if (hrp === 'u' || hrp === 'utest') {
    return {network, type:'Unified', receivers:unified(decodeBech(addr, hrp, 0x2bc830a3), hrp)};
  }
  throw Error('ADDRESS');
}
module.exports = {inspectAddress};
