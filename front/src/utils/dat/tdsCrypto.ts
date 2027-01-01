/**
 * 파일명: thetower/front/src/utils/dat/tdsCrypto.ts
 * 용도: The Tower 세이브 파일(v29+ TDS1) 순수 JS AES-256-CBC 복호화, 역마스킹, Gzip 해제 및 Base64 변환
 */

const AES_SBOX = new Uint8Array([
  0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
  0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
  0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
  0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
  0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
  0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
  0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
  0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
  0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
  0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
  0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
  0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
  0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
  0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
  0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
  0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
]);

const AES_INV_SBOX = new Uint8Array(256);
for (let i = 0; i < 256; i++) AES_INV_SBOX[AES_SBOX[i]] = i;

const AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function gfMul(a: number, b: number): number {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}

function aes256ExpandKey(key: Uint8Array): Uint8Array {
  const w = new Uint8Array(240);
  w.set(key);
  let i = 32;
  let rcon = 1;
  const t = new Uint8Array(4);
  while (i < 240) {
    t[0] = w[i - 4];
    t[1] = w[i - 3];
    t[2] = w[i - 2];
    t[3] = w[i - 1];
    if (i % 32 === 0) {
      const tmp = t[0];
      t[0] = AES_SBOX[t[1]] ^ AES_RCON[rcon++];
      t[1] = AES_SBOX[t[2]];
      t[2] = AES_SBOX[t[3]];
      t[3] = AES_SBOX[tmp];
    } else if (i % 32 === 16) {
      t[0] = AES_SBOX[t[0]];
      t[1] = AES_SBOX[t[1]];
      t[2] = AES_SBOX[t[2]];
      t[3] = AES_SBOX[t[3]];
    }
    for (let k = 0; k < 4; k++) {
      w[i] = w[i - 32] ^ t[k];
      i++;
    }
  }
  return w;
}

function aes256DecryptBlock(block: Uint8Array, rk: Uint8Array): Uint8Array {
  const s = new Uint8Array(block);
  const addRK = (round: number) => {
    const o = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[o + i];
  };
  const invShiftRows = () => {
    let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
  };
  const invSubBytes = () => {
    for (let i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
  };
  const invMixColumns = () => {
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
      s[i] = gfMul(a0, 14) ^ gfMul(a1, 11) ^ gfMul(a2, 13) ^ gfMul(a3, 9);
      s[i + 1] = gfMul(a0, 9) ^ gfMul(a1, 14) ^ gfMul(a2, 11) ^ gfMul(a3, 13);
      s[i + 2] = gfMul(a0, 13) ^ gfMul(a1, 9) ^ gfMul(a2, 14) ^ gfMul(a3, 11);
      s[i + 3] = gfMul(a0, 11) ^ gfMul(a1, 13) ^ gfMul(a2, 9) ^ gfMul(a3, 14);
    }
  };
  addRK(14);
  for (let r = 13; r >= 1; r--) {
    invShiftRows();
    invSubBytes();
    addRK(r);
    invMixColumns();
  }
  invShiftRows();
  invSubBytes();
  addRK(0);
  return s;
}

export function aes256CbcDecrypt(ct: Uint8Array, key: Uint8Array, iv: Uint8Array): Uint8Array {
  if (ct.length === 0 || ct.length % 16 !== 0) {
    throw new Error('잘못된 AES-CBC 암호문 길이입니다.');
  }
  const rk = aes256ExpandKey(key);
  const out = new Uint8Array(ct.length);
  let prev = iv;
  for (let off = 0; off < ct.length; off += 16) {
    const blk = ct.subarray(off, off + 16);
    const dec = aes256DecryptBlock(blk, rk);
    for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i];
    prev = blk;
  }
  const pad = out[out.length - 1];
  if (pad < 1 || pad > 16) throw new Error('PKCS7 패딩 오류입니다.');
  for (let i = out.length - pad; i < out.length; i++) {
    if (out[i] !== pad) throw new Error('PKCS7 패딩 검증에 실패했습니다.');
  }
  return out.subarray(0, out.length - pad);
}

/**
 * Web Crypto API(하드웨어 가속, 비동기)를 우선 사용해 AES-256-CBC 복호화를 수행합니다.
 * 비보안 컨텍스트(http:// 로컬 등)에서 crypto.subtle이 없는 경우에만 순수 JS 구현으로 폴백합니다.
 */
export async function aes256CbcDecryptAsync(
  ct: Uint8Array,
  key: Uint8Array,
  iv: Uint8Array
): Promise<Uint8Array> {
  if (ct.length === 0 || ct.length % 16 !== 0) {
    throw new Error('잘못된 AES-CBC 암호문 길이입니다.');
  }
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    try {
      const cryptoKey = await subtle.importKey(
        'raw',
        new Uint8Array(key),
        { name: 'AES-CBC' },
        false,
        ['decrypt']
      );
      const decrypted = await subtle.decrypt(
        { name: 'AES-CBC', iv: new Uint8Array(iv) },
        cryptoKey,
        new Uint8Array(ct)
      );
      return new Uint8Array(decrypted);
    } catch {
      // Web Crypto 실패 시 순수 JS 구현으로 폴백
    }
  }
  return aes256CbcDecrypt(ct, key, iv);
}

export function tds1KeyPrimary(): Uint8Array {
  const b = new Uint8Array(32);
  let t = 0x9e3779b1;
  let k = 7;
  for (let i = 0; i < 32; i++, k = (k + 0x83) >>> 0) {
    t = Math.imul((k ^ t) >>> 0, 0x9e3779b1) >>> 0;
    t = (t ^ (t >>> 15)) >>> 0;
    b[i] = (29 * i + t) & 0xff;
  }
  return b;
}

export function tds1Unmask(data: Uint8Array): Uint8Array {
  const key = new Uint8Array(32);
  let a = 0x165667b1;
  for (let i = 0; i < 32; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1) >>> 0;
    t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
    key[i] = (t ^ (t >>> 14)) & 0xff;
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < 32; i++) h = Math.imul(h ^ key[i], 0x1000193) >>> 0;
  for (let i = 0, j = 3; i < data.length; i++, j += 5) {
    h = (key[i & 31] + Math.imul(h, 0x19660d) + 0x3c6ef35f) >>> 0;
    const x = (key[j & 31] ^ (h >>> 24) ^ (h >>> 9)) & 0xff;
    const r = (h >>> 6) & 7;
    const c = (h >>> 13) & 0xff;
    const v = data[i];
    const rot = ((v << (8 - r)) & 0xfe) | (v >> r);
    data[i] = ((rot - c) & 0xff) ^ x;
  }
  return data;
}

export async function gunzipBytes(u8: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('이 브라우저는 DecompressionStream(gzip)을 지원하지 않습니다. 최신 브라우저를 사용해 주세요.');
  }
  const ds = new DecompressionStream('gzip');
  const copy = new Uint8Array(u8.length);
  copy.set(u8);
  const stream = new Blob([copy]).stream().pipeThrough(ds);
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
