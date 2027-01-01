/**
 * 파일명: thetower/front/src/utils/dat/nrbfParser.ts
 * 용도: .NET BinaryFormatter (NRBF) 바이너리 리더 및 역직렬화 파서
 */

const UTF8_DEC = new TextDecoder('utf-8');
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);

export class BinaryReader {
  u8a: Uint8Array;
  dv: DataView;
  off: number;

  constructor(u8: Uint8Array) {
    this.u8a = u8;
    this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    this.off = 0;
  }
  eof(): boolean { return this.off >= this.u8a.length; }
  u8(): number { return this.u8a[this.off++]; }
  i16(): number { const v = this.dv.getInt16(this.off, true); this.off += 2; return v; }
  u16(): number { const v = this.dv.getUint16(this.off, true); this.off += 2; return v; }
  i32(): number { const v = this.dv.getInt32(this.off, true); this.off += 4; return v; }
  u32(): number { const v = this.dv.getUint32(this.off, true); this.off += 4; return v; }
  i64(): number | bigint {
    const v = this.dv.getBigInt64(this.off, true);
    this.off += 8;
    return v > MAX_SAFE_BIGINT || v < MIN_SAFE_BIGINT ? v : Number(v);
  }
  u64(): number | bigint {
    const v = this.dv.getBigUint64(this.off, true);
    this.off += 8;
    return v > MAX_SAFE_BIGINT ? v : Number(v);
  }
  f32(): number { const v = this.dv.getFloat32(this.off, true); this.off += 4; return v; }
  f64(): number { const v = this.dv.getFloat64(this.off, true); this.off += 8; return v; }
  read7(): number {
    let c = 0, s = 0, b = 0;
    do {
      b = this.u8();
      c |= (b & 0x7f) << s;
      s += 7;
    } while (b & 0x80);
    return c;
  }
  str(): string {
    const len = this.read7();
    const s = UTF8_DEC.decode(this.u8a.subarray(this.off, this.off + len));
    this.off += len;
    return s;
  }
}

interface ClassMeta {
  name: string;
  names: string[];
  bts: number[];
  ais: any[];
}

export class NrbfParser {
  r: BinaryReader;
  rootId: number | null = null;
  objects = new Map<number, any>();
  meta = new Map<number, ClassMeta>();

  constructor(reader: BinaryReader) {
    this.r = reader;
  }

  parse(): any {
    while (!this.r.eof()) {
      const v = this.rec();
      if (v && v.__end) break;
    }
    return this.resolveRefs(this.rootId !== null ? this.objects.get(this.rootId) || null : null);
  }

  rec(): any {
    const t = this.r.u8();
    switch (t) {
      case 0: this.rootId = this.r.i32(); this.r.i32(); this.r.i32(); this.r.i32(); return null;
      case 12: this.r.i32(); this.r.str(); return null;
      case 6: { const id = this.r.i32(); const s = this.r.str(); this.objects.set(id, s); return s; }
      case 5: return this.classMembersTypes(false);
      case 4: return this.classMembersTypes(true);
      case 1: return this.classWithId();
      case 15: return this.arrayPrimitive();
      case 16:
      case 17: return this.arrayObject();
      case 7: return this.binaryArray();
      case 8: return this.prim(this.r.u8());
      case 9: return { __ref: this.r.i32() };
      case 10: return null;
      case 13: return { __nulls: this.r.u8() };
      case 14: return { __nulls: this.r.i32() };
      case 11: return { __end: true };
      case 2:
      case 3: return this.classMembers(t === 2);
      default: throw new Error(`알 수 없는 NRBF 레코드 타입: ${t} (offset ${this.r.off})`);
    }
  }

  classMembers(isSystem: boolean): any {
    const id = this.r.i32();
    const name = this.r.str();
    const count = this.r.i32();
    const names: string[] = [];
    for (let i = 0; i < count; i++) names.push(this.r.str());
    if (!isSystem) this.r.i32();
    const obj: Record<string, any> = { __class: name };
    this.objects.set(id, obj);
    this.meta.set(id, { name, names, bts: names.map(() => 2), ais: names.map(() => null) });
    for (let i = 0; i < count; i++) obj[names[i]] = this.rec();
    return obj;
  }

  classMembersTypes(isSystem: boolean): any {
    const id = this.r.i32();
    const name = this.r.str();
    const count = this.r.i32();
    const names: string[] = [];
    const bts: number[] = [];
    const ais: any[] = [];
    for (let i = 0; i < count; i++) names.push(this.r.str());
    for (let i = 0; i < count; i++) bts.push(this.r.u8());
    for (let i = 0; i < count; i++) ais.push(this.additionalInfo(bts[i]));
    if (!isSystem) this.r.i32();
    const obj: Record<string, any> = { __class: name };
    this.objects.set(id, obj);
    this.meta.set(id, { name, names, bts, ais });
    for (let i = 0; i < count; i++) obj[names[i]] = this.member(bts[i], ais[i]);
    return obj;
  }

  classWithId(): any {
    const id = this.r.i32();
    const metaId = this.r.i32();
    const m = this.meta.get(metaId);
    if (!m) throw new Error(`NRBF 메타 ID(${metaId})를 찾을 수 없습니다.`);
    const obj: Record<string, any> = { __class: m.name };
    this.objects.set(id, obj);
    for (let i = 0; i < m.names.length; i++) obj[m.names[i]] = this.member(m.bts[i], m.ais[i]);
    return obj;
  }

  arrayPrimitive(): any[] {
    const id = this.r.i32();
    const len = this.r.i32();
    const pt = this.r.u8();
    const arr = new Array(len);
    for (let i = 0; i < len; i++) arr[i] = this.prim(pt);
    this.objects.set(id, arr);
    return arr;
  }

  arrayObject(): any[] {
    const id = this.r.i32();
    const len = this.r.i32();
    const arr = this.readObjectArray(len);
    this.objects.set(id, arr);
    return arr;
  }

  binaryArray(): any[] {
    const id = this.r.i32();
    const arrType = this.r.u8();
    const rank = this.r.i32();
    const lengths: number[] = [];
    for (let i = 0; i < rank; i++) lengths.push(this.r.i32());
    if (arrType === 3 || arrType === 4 || arrType === 5) {
      for (let i = 0; i < rank; i++) this.r.i32();
    }
    const bt = this.r.u8();
    const ai = this.additionalInfo(bt);
    const total = lengths.reduce((a, b) => a * b, 1);
    const arr: any[] = [];
    for (let i = 0; i < total; i++) arr.push(this.member(bt, ai));
    this.objects.set(id, arr);
    return arr;
  }

  readObjectArray(len: number): any[] {
    const out: any[] = [];
    for (let i = 0; i < len; i++) {
      const v = this.rec();
      if (v && typeof v === 'object' && Number.isInteger(v.__nulls)) {
        for (let k = 0; k < v.__nulls; k++) out.push(null);
        i += v.__nulls - 1;
      } else {
        out.push(v);
      }
    }
    return out;
  }

  additionalInfo(bt: number): any {
    if (bt === 0 || bt === 7) return this.r.u8();
    if (bt === 3) return this.r.str();
    if (bt === 4) return { typeName: this.r.str(), libId: this.r.i32() };
    return null;
  }

  member(bt: number, ai: any): any {
    return bt === 0 ? this.prim(ai) : this.rec();
  }

  prim(pt: number): any {
    switch (pt) {
      case 0: return null;
      case 1: return this.r.u8() !== 0;
      case 2: return this.r.u8();
      case 3: return String.fromCharCode(this.r.u16());
      case 5: return { __dec: [this.r.u32(), this.r.u32(), this.r.u32(), this.r.u32()] };
      case 6: return this.r.f64();
      case 7: return this.r.i16();
      case 8: return this.r.i32();
      case 9: return this.r.i64();
      case 10: { const v = this.r.u8(); return v > 127 ? v - 256 : v; }
      case 11: return this.r.f32();
      case 12: return this.r.i64();
      case 13: return this.r.u64();
      case 14: return this.r.u16();
      case 15: return this.r.u32();
      case 16: return this.r.u64();
      case 17: return null;
      case 18: return this.rec();
      default: throw new Error(`알 수 없는 NRBF primitive 타입: ${pt}`);
    }
  }

  resolveRefs(root: any): any {
    const seen = new Set<any>();
    const stack = new Set<number>();
    const walk = (v: any): any => {
      if (!v || typeof v !== 'object') return v;
      if (Array.isArray(v)) {
        if (seen.has(v)) return v;
        seen.add(v);
        for (let i = 0; i < v.length; i++) v[i] = walk(v[i]);
        return v;
      }
      if (Object.keys(v).length === 1 && '__ref' in v) {
        const id = v.__ref;
        if (!Number.isInteger(id) || stack.has(id)) return v;
        const target = this.objects.get(id);
        if (target === undefined) return v;
        stack.add(id);
        const resolved = walk(target);
        stack.delete(id);
        return resolved;
      }
      if (seen.has(v)) return v;
      seen.add(v);
      for (const k of Object.keys(v)) v[k] = walk(v[k]);
      return v;
    };
    return walk(root);
  }
}
