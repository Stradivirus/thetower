/**
 * 파일명: thetower/front/src/utils/modulePull/simulator.ts
 * 용도: The Tower 모듈 뽑기 Xorshift128 PRNG, 서브옵션 풀/생성, 확률 밴드 및 시뮬레이터
 */
import {
  ARMOR_PATTERNS,
  COMMONS,
  CORE_MODES,
  EPICS_DESC,
  GRADES,
  MODULE_NAME_BY_INDEX,
  RARES,
  START_GRADE,
  SUBSTAT_CLUSTER_NAMES,
  SUBSTAT_COUNT,
  type OwnedModulesInfo,
  type PullRow,
  type RngState,
  type ScheduleSegment,
} from './constants';
import { moduleType, readBanIds } from './helpers';

export interface BandEntry {
  idx: number;
  upto: number;
}

export function nextState(st: RngState): number {
  let t = st.s0 >>> 0;
  t = (t ^ (t << 11)) >>> 0;
  t = (t ^ (t >>> 8)) >>> 0;
  st.s0 = st.s1;
  st.s1 = st.s2;
  st.s2 = st.s3;
  const s3 = st.s3 >>> 0;
  st.s3 = (s3 ^ (s3 >>> 19) ^ t) >>> 0;
  return st.s3;
}

function roll100(st: RngState): number {
  return ((nextState(st) & 0x7fffff) / 8388608) * 100;
}

function rollSubRarity(mr: number, v: number): number {
  if (mr < 4) return mr >= 2 && v <= 0.388 ? 2 : 1;
  if (mr < 6) return v > 0.138 ? (v <= 0.388 ? 2 : 1) : 4;
  return 1;
}

export function buildPools(
  data: Record<string, any>,
  armorBanIds: number[],
  coreBanIds: number[]
): Map<string, Map<number, string[]>> {
  const toNames = (ids: number[]) => new Set(ids.map((id) => SUBSTAT_CLUSTER_NAMES[id]).filter(Boolean));
  const coreExcluded = new Set<string>();
  const uw = data.ultimateWeaponLevel || [];
  if (Number(uw[25] || 0) >= 60) coreExcluded.add(SUBSTAT_CLUSTER_NAMES[73]);

  const bansByType: Record<string, Set<string>> = {
    대포: toNames(readBanIds(data.cannonSubstatBans)),
    방어구: toNames(armorBanIds),
    발전기: toNames(readBanIds(data.generatorSubstatBans)),
    코어: toNames(coreBanIds),
  };

  const ctx = new Map<string, Map<number, string[]>>();
  for (const [type, map] of Object.entries(START_GRADE)) {
    const banned = bansByType[type];
    const pools = new Map<number, string[]>();
    for (const [name, start] of Object.entries(map)) {
      if (banned.has(name) || (type === '코어' && coreExcluded.has(name))) continue;
      for (let g = start; g < GRADES.length; g++) {
        const rar = GRADES[g];
        if (!pools.has(rar)) pools.set(rar, []);
        pools.get(rar)!.push(name);
      }
    }
    ctx.set(type, pools);
  }
  return ctx;
}

function createEffects(st: RngState, rarity: number, pools: Map<number, string[]>): number {
  let steps = 0;
  const used = new Set<string>();
  const totalSlots = SUBSTAT_COUNT[rarity] || 0;
  for (let slot = 0; slot < totalSlots; slot++) {
    const value = Math.fround((nextState(st) & 0x7fffff) * Math.fround(1 / 0x7fffff));
    steps++;
    const grade = rollSubRarity(rarity, value);
    const start = GRADES.indexOf(grade);
    let available: string[] = [];
    const collect = (g: number) => (pools.get(g) || []).filter((n) => !used.has(n));
    for (let i = start; i < GRADES.length && GRADES[i] <= rarity && !available.length; i++) {
      available = collect(GRADES[i]);
    }
    for (let i = start - 1; i >= 0 && !available.length; i--) {
      available = collect(GRADES[i]);
    }
    if (!available.length) continue;
    const chosen = available[nextState(st) % available.length];
    steps++;
    used.add(chosen);
  }
  return steps;
}

export function buildBands(fiveStar: Set<number>): Record<number, BandEntry[]> {
  const mk = (indexes: number[], rar: number): BandEntry[] => {
    const base = 100 / indexes.length;
    const normal = indexes.filter((i) => !fiveStar.has(i));
    const reduced = normal.length ? indexes.filter((i) => fiveStar.has(i)) : [];
    const ch = new Map<number, number>();
    reduced.forEach((i) => ch.set(i, base * 0.25));
    if (!normal.length) indexes.forEach((i) => ch.set(i, base));
    const freed = base * 0.75 * reduced.length;
    normal.forEach((i) => ch.set(i, base + (normal.length ? freed / normal.length : 0)));
    if (rar === 4 && normal.length === 1 && reduced.length) {
      const only = normal[0];
      const excess = (ch.get(only) || 0) - 50;
      if (excess > 0) {
        ch.set(only, 50);
        reduced.forEach((i) => ch.set(i, (ch.get(i) || 0) + excess / reduced.length));
      }
    }
    let acc = 0;
    const bands = indexes.map((i) => {
      acc += ch.get(i) || 0;
      return { idx: i, upto: acc };
    });
    bands[bands.length - 1].upto = 100;
    return bands;
  };
  return { 1: mk(COMMONS, 1), 2: mk(RARES, 2), 4: mk(EPICS_DESC, 4) };
}

export function pickMod(bands: Record<number, BandEntry[]>, rar: number, r: number): number {
  const list = bands[rar];
  for (const b of list) if (r < b.upto) return b.idx;
  return list[list.length - 1].idx;
}

export function simulatePulls(
  data: Record<string, any>,
  ownedInfo: OwnedModulesInfo,
  count: number,
  armorBanIds: number[],
  coreBanIds: number[],
  crafts: Map<number, number> = new Map()
): { rows: PullRow[]; finalState: RngState } {
  const st: RngState = {
    s0: Number(data.moduleRandom.s0) >>> 0,
    s1: Number(data.moduleRandom.s1) >>> 0,
    s2: Number(data.moduleRandom.s2) >>> 0,
    s3: Number(data.moduleRandom.s3) >>> 0,
  };
  const pools = buildPools(data, armorBanIds, coreBanIds);

  const fiveStar = new Set(ownedInfo.fiveStar);
  const copies = new Map<number, number>();
  for (const [idx, round] of crafts) {
    if (fiveStar.has(idx)) continue;
    const oc = ownedInfo.counts.get(idx) || 0;
    if (round === 0 && oc >= 18) {
      fiveStar.add(idx);
    } else if (round > 0) {
      copies.set(idx, oc);
    }
  }
  let bands = buildBands(fiveStar);
  let epicCnt = Math.max(0, Math.floor(Number(data.modulePity || 0)));
  let rareCnt = Math.max(0, Math.floor(Number(data.moduleRarePity || 0)));

  const rows: PullRow[] = [];
  for (let i = 1; i <= count; i++) {
    epicCnt++;
    rareCnt++;
    const forcedEpic = epicCnt >= 150;
    const forcedRare = !forcedEpic && rareCnt >= 10;
    let rar: number;
    if (forcedEpic) {
      rar = 4;
      roll100(st);
    } else if (forcedRare) {
      rar = 2;
      roll100(st);
    } else {
      const rr = roll100(st);
      rar = rr < 2.5 ? 4 : rr < 31.5 ? 2 : 1;
    }
    const mr = roll100(st);
    const idx = pickMod(bands, rar, mr);
    const type = moduleType(idx);
    const subSteps = createEffects(st, rar, pools.get(type)!);
    if (rar === 4) {
      epicCnt = 0;
      if (copies.has(idx)) {
        const total = (copies.get(idx) || 0) + 1;
        copies.set(idx, total);
        if (crafts.get(idx) === i && total >= 18) {
          copies.delete(idx);
          fiveStar.add(idx);
          bands = buildBands(fiveStar);
        }
      }
    }
    if (rar === 2) rareCnt = 0;
    rows.push({
      n: i,
      rarity: rar,
      idx,
      type,
      name: MODULE_NAME_BY_INDEX[idx] || `#${idx}`,
      forcedEpic,
      forcedRare,
      totalSteps: 2 + subSteps,
    });
  }
  return {
    rows,
    finalState: { s0: st.s0 | 0, s1: st.s1 | 0, s2: st.s2 | 0, s3: st.s3 | 0 },
  };
}

export function simulateWithSchedule(
  data: Record<string, any>,
  ownedInfo: OwnedModulesInfo,
  totalPulls: number,
  schedule: ScheduleSegment[],
  savedCoreMode: number,
  savedCoreBanIds: number[],
  startState: RngState | null = null,
  startEpicPity: number | null = null,
  startRarePity: number | null = null
) {
  const baseSt = startState || data.moduleRandom;
  const st: RngState = {
    s0: Number(baseSt.s0) >>> 0,
    s1: Number(baseSt.s1) >>> 0,
    s2: Number(baseSt.s2) >>> 0,
    s3: Number(baseSt.s3) >>> 0,
  };
  const poolCache = new Map<string, Map<string, Map<number, string[]>>>();
  const getPool = (ap: number, cm: number) => {
    const k = `${ap},${cm}`;
    if (!poolCache.has(k)) {
      const cIds = cm === savedCoreMode ? savedCoreBanIds : (CORE_MODES.find((m) => m.id === cm) || CORE_MODES[0]).sample;
      poolCache.set(k, buildPools(data, ARMOR_PATTERNS[ap].sample, cIds));
    }
    return poolCache.get(k)!;
  };
  const bands = buildBands(ownedInfo.fiveStar);
  let epicCnt = Math.max(0, Math.floor(Number(startEpicPity ?? data.modulePity ?? 0)));
  let rareCnt = Math.max(0, Math.floor(Number(startRarePity ?? data.moduleRarePity ?? 0)));
  const rows: PullRow[] = [];
  let schedIdx = 0;

  for (let i = 1; i <= totalPulls; i++) {
    while (schedIdx + 1 < schedule.length && schedule[schedIdx + 1].fromPull <= i) schedIdx++;
    const seg = schedule[schedIdx];
    epicCnt++;
    rareCnt++;
    const forcedEpic = epicCnt >= 150;
    const forcedRare = !forcedEpic && rareCnt >= 10;
    let rar: number;
    if (forcedEpic) {
      rar = 4;
      roll100(st);
    } else if (forcedRare) {
      rar = 2;
      roll100(st);
    } else {
      const rr = roll100(st);
      rar = rr < 2.5 ? 4 : rr < 31.5 ? 2 : 1;
    }
    const mr = roll100(st);
    const idx = pickMod(bands, rar, mr);
    const type = moduleType(idx);
    const subSteps = createEffects(st, rar, getPool(seg.armorPat, seg.coreMode).get(type)!);
    if (rar === 4) epicCnt = 0;
    if (rar === 2) rareCnt = 0;
    rows.push({
      n: i,
      rarity: rar,
      idx,
      type,
      name: MODULE_NAME_BY_INDEX[idx] || `#${idx}`,
      forcedEpic,
      forcedRare,
      totalSteps: 2 + subSteps,
      armorPat: seg.armorPat,
      coreMode: seg.coreMode,
    });
  }
  return {
    rows,
    finalState: { s0: st.s0 | 0, s1: st.s1 | 0, s2: st.s2 | 0, s3: st.s3 | 0 },
    finalEpicPity: epicCnt,
    finalRarePity: rareCnt,
  };
}
