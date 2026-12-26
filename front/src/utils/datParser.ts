/**
 * 파일명: thetower/front/src/utils/datParser.ts
 * 용도: playerInfo.dat 복호화·압축해제·NRBF 역직렬화 파이프라인 진입점
 */
import { aes256CbcDecrypt, base64ToBytes, gunzipBytes, tds1KeyPrimary, tds1Unmask } from './dat/tdsCrypto';
import { BinaryReader, NrbfParser } from './dat/nrbfParser';

export { base64ToBytes };

export async function parseDatBytes(rawBytes: Uint8Array): Promise<Record<string, any>> {
  let u8: Uint8Array = new Uint8Array(rawBytes);
  if (
    u8.length >= 53 &&
    u8[0] === 0x54 &&
    u8[1] === 0x44 &&
    u8[2] === 0x53 &&
    u8[3] === 0x31 &&
    u8[4] === 1
  ) {
    const iv = u8.subarray(5, 21);
    const ct = u8.subarray(53);
    const plain = new Uint8Array(aes256CbcDecrypt(ct, tds1KeyPrimary(), iv));
    u8 = tds1Unmask(plain);
  }
  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
    u8 = await gunzipBytes(u8);
  }
  const parsed = new NrbfParser(new BinaryReader(u8)).parse();
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('올바른 The Tower playerInfo.dat 세이브 파일이 아닙니다.');
  }
  return parsed;
}
