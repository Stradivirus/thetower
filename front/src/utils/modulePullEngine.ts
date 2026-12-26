/**
 * 파일명: thetower/front/src/utils/modulePullEngine.ts
 * 용도: The Tower 모듈 뽑기 PRNG 시뮬레이션 및 BFS 최단 에픽 경로 탐색 엔진 (APK v30 기준)
 * 특징: 100% 브라우저 로컬 연산, 방어구(5패턴) × 코어(3패턴) 밴 전환 시뮬레이션 지원
 */

export const MODULE_NAME_BY_INDEX: Record<number, string> = {
  1: '에너지 대포', 2: '물질 대포', 3: '바운스 블리처', 4: '속사포 블리처', 5: '래피드리치 블리처', 6: '옴니부스트 블리처',
  7: '혼란 도래자', 8: '사형 선고', 9: '절멸자', 10: '아스트랄 구조',
  11: '에너지 장벽', 12: '물질 장벽', 13: '나노 차단', 14: '광자 카운터', 15: '태양광 반사기', 16: '다이아몬드 나노월',
  17: '웜홀 재지향기', 18: '음성 질량 프로젝터', 19: '공간 변위기', 20: '큐브 방지 포털',
  21: '물질 변환기', 22: '에너지 변환기', 23: '스텔라 리프트', 24: '궤도 항해', 25: '태양 다이슨 구체', 26: '반물질 리액터',
  27: '블랙홀 소화기', 28: '펄서 수확기', 29: '은하 압축기', 30: '특이성 하네스',
  31: '에너지 칩', 32: '물질 칩', 33: '크로노 싱크', 34: '심령', 35: '은하 사서', 36: '매트릭스 심',
  37: '멀티버스 넥서스', 38: '차원 코어', 39: '하모니 도체', 40: 'Om 칩',
  41: '축소 광선', 42: '날카로운 용기', 43: '프로젝트 자금', 44: '자석 후크',
  45: '증폭 일격', 46: '궤도 증강', 47: '회복 보너스', 48: '태고의 붕괴',
  50: '감시 프로토콜', 51: '황금 저격수', 52: '전술 탄막', 53: '무한 임계값',
};

export const SUBSTAT_CLUSTER_NAMES: Record<number, string> = {
  1: '공격 속도', 2: '치명타 확률', 3: '치명타 계수', 4: '공격 범위', 5: '대미지/미터',
  6: '멀티샷 확률', 7: '멀티샷 표적', 8: '고속 발사 확률', 9: '고속 발사 지속 시간',
  10: '바운스 샷 확률', 11: '바운스 샷 표적', 12: '바운스 샷 범위',
  13: '슈퍼 치명타 확률', 14: '슈퍼 치명타 승수',
  15: '방어구 가르기 확률', 16: '방어구 가르기 승수', 17: '방어구 가르기 최대',
  18: '체력 재생', 19: '방어 %', 20: '절대 방어', 21: '가시 대미지', 22: '생명력 흡수',
  23: '넉백 확률', 24: '넉백 강도', 25: '오브 속도', 26: '오브',
  27: '충격파 크기', 28: '충격파 빈도', 29: '지뢰 확률', 30: '지뢰 대미지', 31: '지뢰 반경',
  32: '죽음 저항', 33: '장벽 체력', 34: '장벽 재건',
  35: '캐시 보너스', 36: '캐시/웨이브', 37: '코인/처치 보너스', 38: '코인/웨이브',
  39: '무료 공격 업그레이드', 40: '무료 방어 업그레이드', 41: '무료 유틸리티 업그레이드',
  42: '이익/웨이브', 43: '회복량', 44: '최대 회복', 45: '패키지 확률',
  46: '적 공격력 레벨 건너뛰기', 47: '적 체력 레벨 건너뛰기',
  48: '연쇄 번개 대미지', 49: '연쇄 번개 수량', 50: '연쇄 번개 확률',
  51: '스마트 미사일 대미지', 52: '스마트 미사일 수량', 53: '스마트 미사일 쿨다운',
  54: '죽음의 파동 대미지', 55: '죽음의 파동 수량', 56: '죽음의 파동 쿨다운',
  57: '크로노 필드 지속 시간', 58: '크로노 필드 속도 감소', 59: '크로노 필드 쿨다운',
  60: '내부 지뢰 대미지', 61: '내부 지뢰 수량', 62: '내부 지뢰 쿨다운',
  63: '황금 타워 보너스', 64: '황금 타워 지속 시간', 65: '황금 타워 쿨다운',
  66: '유독성 늪 대미지', 67: '유독성 늪 지속시간', 68: '유독성 늪 쿨다운',
  69: '블랙홀 크기', 70: '블랙홀 지속 시간', 71: '블랙홀 쿨다운',
  72: '스포트라이트 보너스', 73: '스포트라이트 각도', 74: '스포트라이트 수량',
  75: '돔 차단율', 76: '돔 증폭', 77: '돔 쿨다운',
};

const START_GRADE: Record<string, Record<string, number>> = {
  대포: {
    '공격 속도': 0, '치명타 확률': 0, '치명타 계수': 0, '공격 범위': 0, '대미지/미터': 0,
    '멀티샷 확률': 1, '멀티샷 표적': 2, '고속 발사 확률': 1, '고속 발사 지속 시간': 1,
    '바운스 샷 확률': 1, '바운스 샷 표적': 2, '바운스 샷 범위': 1,
    '슈퍼 치명타 확률': 2, '슈퍼 치명타 승수': 2,
    '방어구 가르기 확률': 3, '방어구 가르기 승수': 3, '방어구 가르기 최대': 3,
  },
  방어구: {
    '체력 재생': 0, '방어 %': 0, '절대 방어': 0, '가시 대미지': 2, '생명력 흡수': 2,
    '넉백 확률': 2, '넉백 강도': 2, '오브 속도': 2, '오브': 4,
    '충격파 크기': 2, '충격파 빈도': 2, '지뢰 대미지': 1, '지뢰 확률': 1, '지뢰 반경': 1,
    '죽음 저항': 3, '장벽 체력': 2, '장벽 재건': 2,
  },
  발전기: {
    '캐시 보너스': 0, '캐시/웨이브': 0, '코인/처치 보너스': 0, '코인/웨이브': 0,
    '무료 공격 업그레이드': 0, '무료 방어 업그레이드': 0, '무료 유틸리티 업그레이드': 0,
    '이익/웨이브': 2, '회복량': 2, '최대 회복': 2, '패키지 확률': 2,
    '적 공격력 레벨 건너뛰기': 2, '적 체력 레벨 건너뛰기': 2,
  },
  코어: {
    '연쇄 번개 대미지': 0, '연쇄 번개 수량': 2, '연쇄 번개 확률': 0,
    '스마트 미사일 대미지': 0, '스마트 미사일 수량': 2, '스마트 미사일 쿨다운': 3,
    '죽음의 파동 대미지': 0, '죽음의 파동 수량': 3, '죽음의 파동 쿨다운': 3,
    '크로노 필드 지속 시간': 3, '크로노 필드 속도 감소': 2, '크로노 필드 쿨다운': 3,
    '내부 지뢰 대미지': 0, '내부 지뢰 수량': 3, '내부 지뢰 쿨다운': 2,
    '황금 타워 보너스': 2, '황금 타워 지속 시간': 3, '황금 타워 쿨다운': 3,
    '유독성 늪 대미지': 0, '유독성 늪 지속시간': 3, '유독성 늪 쿨다운': 1,
    '블랙홀 크기': 0, '블랙홀 지속 시간': 3, '블랙홀 쿨다운': 3,
    '스포트라이트 보너스': 0, '스포트라이트 각도': 2,
    '돔 차단율': 5, '돔 증폭': 4, '돔 쿨다운': 4,
  },
};

const GRADES = [1, 2, 4, 6, 8, 10];
const SUBSTAT_COUNT: Record<number, number> = { 1: 1, 2: 4, 4: 6 };

export const STANDARD_EPICS = [
  10, 9, 8, 7, 41, 45,
  20, 18, 19, 17, 42, 46,
  27, 29, 30, 28, 43, 47,
  37, 38, 39, 40, 44, 48,
  50, 51, 52, 53,
];
const COMMONS = [32, 31, 22, 21, 12, 11, 2, 1];
const RARES = [36, 35, 34, 33, 26, 25, 24, 23, 16, 15, 14, 13, 6, 5, 4, 3];
const EPICS_DESC = [...STANDARD_EPICS].sort((a, b) => b - a);

export const RARITY_NAME: Record<number, string> = {
  0: '없음', 1: '일반', 2: '희귀', 3: '희귀+', 4: '에픽', 5: '에픽+',
  6: '전설', 7: '전설+', 8: '신화', 9: '신화+',
  10: '선조', 11: '선조*', 12: '선조**', 13: '선조***', 14: '선조****', 15: '선조*****',
};
const RARITY_WEIGHT: Record<number, number> = {
  1: 1, 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 4, 8: 4, 9: 4, 10: 8, 11: 10, 12: 12, 13: 14, 14: 16, 15: 18,
};
export const RARITY_COLOR: Record<number, string> = {
  1: '#d0dae6', 2: '#4fc3ff', 3: '#4fc3ff', 4: '#d17bff', 5: '#d17bff',
  6: '#ffd54f', 7: '#ffd54f', 8: '#ff7043', 9: '#ff7043',
  10: '#7ee787', 11: '#7ee787', 12: '#7ee787', 13: '#7ee787', 14: '#7ee787', 15: '#7ee787',
};

export const ARMOR_COMMON_IDS = [18, 19, 20];
export const ARMOR_RARE_IDS = [29, 30, 31];
export const CORE_COMMON_IDS = [48, 50, 51, 54, 60, 66, 69, 72];
export const CORE_RARE_IDS = [68];
export const CORE_COMMON_RARE_IDS = [...CORE_COMMON_IDS, ...CORE_RARE_IDS];

export interface ArmorPattern {
  id: number;
  label: string;
  short: string;
  desc: string;
  recipe: string;
  sample: number[];
}

export interface CoreMode {
  id: number;
  label: string;
  short: string;
  sample: number[];
}

export const ARMOR_PATTERNS: ArmorPattern[] = [
  { id: 0, label: '① 기본 (4/10)', short: '방어①[기본]', desc: '일반+지뢰 0~2개 밴', recipe: '일반+지뢰 2개 이하 밴', sample: [] },
  { id: 1, label: '② 합3 (4/9)', short: '방어②[합3]', desc: '일반2+지뢰1 (또는 지뢰3)', recipe: '일반2+지뢰1 (또는 일반1+지뢰2 / 지뢰3)', sample: [19, 20, 30] },
  { id: 2, label: '③ 합4 (4/8)', short: '방어③[합4]', desc: '일반2+지뢰2 (또는 일반1+지뢰3)', recipe: '일반2+지뢰2 (또는 일반1+지뢰3)', sample: [19, 20, 30, 31] },
  { id: 3, label: '④ 일반3 (3/9)', short: '방어④[일반3]', desc: '체젠+방어+절방 3종만', recipe: '체젠+방어+절방 3종만 밴', sample: [18, 19, 20] },
  { id: 4, label: '⑤ 일반3+지뢰1 (3/8)', short: '방어⑤[일반3+지뢰1]', desc: '체젠+방어+절방 + 지뢰 1종', recipe: '체젠+방어+절방 + 지뢰 아무거나 1종', sample: [18, 19, 20, 30] },
];

export const CORE_MODES: CoreMode[] = [
  { id: 0, label: '코어 0~5밴 (레어 10스텝)', short: '코어0~5밴', sample: [] },
  { id: 6, label: '코어 6밴 (레어 9스텝)', short: '코어6밴', sample: [48, 50, 51, 54, 60, 66] },
  { id: 7, label: '코어 7밴 (레어 8스텝)', short: '코어7밴', sample: [48, 50, 51, 54, 60, 66, 69] },
];

export interface RngState {
  s0: number;
  s1: number;
  s2: number;
  s3: number;
}

export interface OwnedModulesInfo {
  fiveStar: Set<number>;
  counts: Map<number, number>;
  bestRarity: Map<number, number>;
}

export interface PullRow {
  n: number;
  rarity: number;
  idx: number;
  type: string;
  name: string;
  forcedEpic: boolean;
  forcedRare: boolean;
  totalSteps: number;
  armorPat?: number;
  coreMode?: number;
}

export interface ScheduleSegment {
  fromPull: number;
  armorPat: number;
  coreMode: number;
}

export interface EpicPathResult {
  pull: number;
  idx: number;
  name: string;
  forcedEpic: boolean;
  switches: number;
  preSw: number;
  schedule: ScheduleSegment[];
  rows: PullRow[];
  finalState: RngState;
  finalEpicPity: number;
  finalRarePity: number;
  step?: number;
  cumPulls?: number;
  cumGems?: number;
}

export function armorPatternFromBans(banIds: number[]): number {
  const s = new Set(banIds);
  const c = ARMOR_COMMON_IDS.filter((id) => s.has(id)).length;
  const r = ARMOR_RARE_IDS.filter((id) => s.has(id)).length;
  if (c === 3 && r >= 1) return 4;
  if (c === 3 && r === 0) return 3;
  if (c + r >= 4) return 2;
  if (c + r === 3) return 1;
  return 0;
}

export function coreModeFromBans(banIds: number[]): number {
  const s = new Set(banIds);
  const cnt = CORE_COMMON_RARE_IDS.filter((id) => s.has(id)).length;
  if (cnt >= 7) return 7;
  if (cnt === 6) return 6;
  return 0;
}

export function moduleType(idx: number): string {
  if ((idx >= 1 && idx <= 10) || idx === 41 || idx === 45 || idx === 51) return '대포';
  if ((idx >= 11 && idx <= 20) || idx === 42 || idx === 46 || idx === 50) return '방어구';
  if ((idx >= 21 && idx <= 30) || idx === 43 || idx === 47 || idx === 53) return '발전기';
  return '코어';
}

function nextState(st: RngState): number {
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

export function readBanIds(list: any): number[] {
  if (!list || !Array.isArray(list._items)) return [];
  return list._items
    .slice(0, list._size || 0)
    .map((x: any) => Number(x?.value__ ?? x))
    .filter((n: number) => n > 0);
}

function buildPools(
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

export function extractOwnedInfo(data: Record<string, any>): OwnedModulesInfo {
  const mods = [
    ...(data.inventory?._items?.slice(0, data.inventory._size || 0) || []),
    ...(data.moduleEquipped || []),
    ...((data.assistModuleSlots || []).map((s: any) => s?.equippedModule).filter(Boolean)),
  ];
  const seenGuid = new Set<string>();
  const fiveStar = new Set<number>();
  const counts = new Map<number, number>();
  const bestRarity = new Map<number, number>();

  for (const m of mods) {
    if (!m || !m.infoIndex) continue;
    if (m.guid) {
      if (seenGuid.has(m.guid)) continue;
      seenGuid.add(m.guid);
    }
    const idx = Number(m.infoIndex);
    const r = Number(m.currentRarity?.value__ ?? m.currentRarity ?? 0);
    if (r === 15) fiveStar.add(idx);
    const w = RARITY_WEIGHT[r] || 0;
    if (w > 0) counts.set(idx, (counts.get(idx) || 0) + w);
    if (!bestRarity.has(idx) || r > bestRarity.get(idx)!) bestRarity.set(idx, r);
  }
  return { fiveStar, counts, bestRarity };
}

interface BandEntry {
  idx: number;
  upto: number;
}

function buildBands(fiveStar: Set<number>): Record<number, BandEntry[]> {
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

function pickMod(bands: Record<number, BandEntry[]>, rar: number, r: number): number {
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

function stepDeltaFor(type: string, rar: number, armorPat: number, coreMode: number): number {
  if (rar === 4) return 14;
  if (rar === 1) return type === '방어구' && (armorPat === 3 || armorPat === 4) ? 3 : 4;
  if (type === '방어구') return armorPat === 0 ? 10 : armorPat === 1 || armorPat === 3 ? 9 : 8;
  if (type === '코어') return coreMode === 0 ? 10 : coreMode === 6 ? 9 : 8;
  return 10;
}

function simulateWithSchedule(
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

function pullSwitchEarlier(rows: PullRow[], schedule: ScheduleSegment[], unit: number): ScheduleSegment[] {
  if (schedule.length <= 1 || unit === 10) return schedule;
  const out = schedule.map((s) => ({ ...s }));
  for (let k = 1; k < out.length; k++) {
    const prev = out[k - 1];
    const cur = out[k];
    let p = cur.fromPull;
    while (p - 1 > prev.fromPull) {
      const r = rows[p - 2];
      const dOld = stepDeltaFor(r.type, r.rarity, prev.armorPat, prev.coreMode);
      const dNew = stepDeltaFor(r.type, r.rarity, cur.armorPat, cur.coreMode);
      if (dOld !== dNew) break;
      p--;
    }
    cur.fromPull = p;
  }
  return out;
}

export interface PathFinderOptions {
  target?: string;
  maxSwitches?: number;
  unit?: number;
  allowCore?: boolean;
  maxPulls?: number;
  savedArmorPat?: number;
  savedCoreMode?: number;
  savedCoreBanIds?: number[];
  startArmorPat?: number | null;
  startCoreMode?: number | null;
  startState?: RngState | null;
  startEpicPity?: number | null;
  startRarePity?: number | null;
  chainCount?: number;
}

export function findFastestEpicPaths(
  data: Record<string, any>,
  ownedInfo: OwnedModulesInfo,
  opts: PathFinderOptions = {}
): EpicPathResult[] {
  const {
    target = 'non5',
    maxSwitches = 2,
    unit = 1,
    allowCore = false,
    maxPulls = 150,
    savedArmorPat = 0,
    savedCoreMode = 0,
    savedCoreBanIds = [],
    startArmorPat = null,
    startCoreMode = null,
    startState = null,
    startEpicPity = null,
    startRarePity = null,
  } = opts;

  const prefArmorPat = startArmorPat ?? savedArmorPat;
  const prefCoreMode = startCoreMode ?? savedCoreMode;
  const baseSt = startState || data.moduleRandom;
  const MAX_STREAM = maxPulls * 14 + 32;
  const stream = new Uint32Array(MAX_STREAM);
  {
    const st: RngState = {
      s0: Number(baseSt.s0) >>> 0,
      s1: Number(baseSt.s1) >>> 0,
      s2: Number(baseSt.s2) >>> 0,
      s3: Number(baseSt.s3) >>> 0,
    };
    for (let i = 0; i < MAX_STREAM; i++) stream[i] = nextState(st);
  }
  const bands = buildBands(ownedInfo.fiveStar);
  const coreChoices = allowCore ? [0, 6, 7] : [prefCoreMode];
  const armorChoices = [0, 1, 2, 3, 4];
  const startEp = Math.max(0, Math.floor(Number(startEpicPity ?? data.modulePity ?? 0)));
  const startRp = Math.max(0, Math.floor(Number(startRarePity ?? data.moduleRarePity ?? 0)));

  const isTargetEpic = (rar: number, idx: number) => {
    if (rar !== 4) return false;
    if (target === 'any') return true;
    if (target === 'non5') return !ownedInfo.fiveStar.has(idx);
    return idx === Number(target);
  };

  const bestBySw = new Map<number, any>();
  let frontier = new Map<string, any>();

  for (const ap of armorChoices) {
    for (const cm of coreChoices) {
      const preSw = ap === prefArmorPat && cm === prefCoreMode ? 0 : 1;
      frontier.set(`0,${startEp},${startRp},${ap},${cm}`, {
        sw: 0,
        preSw,
        segs: [{ fromPull: 1, armorPat: ap, coreMode: cm }],
      });
    }
  }

  const unlimited = maxSwitches >= 99;

  for (let pull = 1; pull <= maxPulls; pull++) {
    const nextFrontier = new Map<string, any>();
    const canSwitchHere = pull > 1 && (unit === 1 || (pull - 1) % 10 === 0);

    for (const [key, stObj] of frontier) {
      const parts = key.split(',');
      const pos = Number(parts[0]);
      const ep = Number(parts[1]);
      const rp = Number(parts[2]);
      const curAp = Number(parts[3]);
      const curCm = Number(parts[4]);

      const forcedEpic = ep + 1 >= 150;
      const forcedRare = !forcedEpic && rp + 1 >= 10;
      let rar: number;
      const rr = ((stream[pos] & 0x7fffff) / 8388608) * 100;
      if (forcedEpic) rar = 4;
      else if (forcedRare) rar = 2;
      else rar = rr < 2.5 ? 4 : rr < 31.5 ? 2 : 1;
      const mr = ((stream[pos + 1] & 0x7fffff) / 8388608) * 100;
      const idx = pickMod(bands, rar, mr);
      const type = moduleType(idx);

      if (isTargetEpic(rar, idx)) {
        const swBucket = unlimited ? Math.min(stObj.sw, 99) : stObj.sw;
        const prevBest = bestBySw.get(swBucket);
        if (!prevBest || pull < prevBest.pull || (pull === prevBest.pull && stObj.preSw < prevBest.preSw)) {
          bestBySw.set(swBucket, { pull, idx, forcedEpic, sw: stObj.sw, preSw: stObj.preSw, segs: stObj.segs });
        }
        continue;
      }

      if (pull === maxPulls) continue;

      const nep = rar === 4 ? 0 : ep + 1;
      const nrp = rar === 2 ? 0 : rp + 1;

      const tryNext = (ap: number, cm: number, changed: boolean) => {
        const nsw = stObj.sw + (changed ? 1 : 0);
        if (!unlimited && nsw > maxSwitches) return;
        const d = stepDeltaFor(type, rar, ap, cm);
        const npos = pos + d;
        const nkey = unlimited ? `${npos},${nep},${nrp}` : `${npos},${nep},${nrp},${ap},${cm},${nsw}`;
        const prev = nextFrontier.get(nkey);
        if (!prev || nsw < prev.sw || (nsw === prev.sw && stObj.preSw < prev.preSw)) {
          const nsegs = changed ? [...stObj.segs, { fromPull: pull, armorPat: ap, coreMode: cm }] : stObj.segs;
          nextFrontier.set(nkey, { sw: nsw, preSw: stObj.preSw, segs: nsegs, ap, cm });
        }
      };

      tryNext(curAp, curCm, false);

      const banAffectsThisPull =
        (type === '방어구' && (rar === 1 || rar === 2)) || (allowCore && type === '코어' && rar === 2);
      if (canSwitchHere && (unlimited || stObj.sw < maxSwitches)) {
        if (unit === 10 || banAffectsThisPull) {
          const curDelta = stepDeltaFor(type, rar, curAp, curCm);
          const seenDeltas = new Set<number>([curDelta]);
          for (const ap of armorChoices) {
            for (const cm of coreChoices) {
              if (ap === curAp && cm === curCm) continue;
              const d = stepDeltaFor(type, rar, ap, cm);
              if (unit === 1 && seenDeltas.has(d)) continue;
              seenDeltas.add(d);
              tryNext(ap, cm, true);
            }
          }
        }
      }
    }

    if (unlimited) {
      const packed = new Map<string, any>();
      for (const [k, v] of nextFrontier) packed.set(`${k},${v.ap},${v.cm}`, v);
      frontier = packed;
    } else {
      frontier = nextFrontier;
    }

    if (bestBySw.has(0)) {
      const zero = bestBySw.get(0);
      if (zero && zero.pull === pull) break;
    }
    if (unlimited && bestBySw.size > 0) break;
  }

  const allFound = [...bestBySw.values()].sort(
    (a, b) => a.sw - b.sw || a.pull - b.pull || a.preSw - b.preSw
  );
  const pareto: EpicPathResult[] = [];
  let bestPullSoFar = Infinity;
  for (const item of allFound) {
    if (item.pull < bestPullSoFar) {
      bestPullSoFar = item.pull;
      const rawSim = simulateWithSchedule(
        data, ownedInfo, item.pull, item.segs, savedCoreMode, savedCoreBanIds, baseSt, startEp, startRp
      );
      const compactSched = pullSwitchEarlier(rawSim.rows, item.segs, unit);
      const verSim = simulateWithSchedule(
        data, ownedInfo, item.pull, compactSched, savedCoreMode, savedCoreBanIds, baseSt, startEp, startRp
      );
      const last = verSim.rows[verSim.rows.length - 1];
      if (last && last.rarity === 4 && last.idx === item.idx) {
        pareto.push({
          pull: item.pull,
          idx: item.idx,
          name: MODULE_NAME_BY_INDEX[item.idx] || `#${item.idx}`,
          forcedEpic: last.forcedEpic,
          switches: compactSched.length - 1,
          preSw: compactSched[0].armorPat === prefArmorPat && compactSched[0].coreMode === prefCoreMode ? 0 : 1,
          schedule: compactSched,
          rows: verSim.rows,
          finalState: verSim.finalState,
          finalEpicPity: verSim.finalEpicPity,
          finalRarePity: verSim.finalRarePity,
        });
      }
    }
  }
  return pareto.sort((a, b) => a.pull - b.pull || a.switches - b.switches);
}

export function findFastestEpicChain(
  data: Record<string, any>,
  ownedInfo: OwnedModulesInfo,
  opts: PathFinderOptions = {}
): EpicPathResult[] {
  const chainCount = Math.max(1, Math.min(10, Number(opts.chainCount || 1)));
  const chain: EpicPathResult[] = [];
  let curState: RngState = data.moduleRandom;
  let curEp = Math.max(0, Math.floor(Number(data.modulePity || 0)));
  let curRp = Math.max(0, Math.floor(Number(data.moduleRarePity || 0)));
  let curArmor = opts.savedArmorPat ?? 0;
  let curCore = opts.savedCoreMode ?? 0;
  let cumPulls = 0;

  for (let step = 1; step <= chainCount; step++) {
    const paths = findFastestEpicPaths(data, ownedInfo, {
      ...opts,
      startArmorPat: curArmor,
      startCoreMode: curCore,
      startState: curState,
      startEpicPity: curEp,
      startRarePity: curRp,
    });
    if (!paths.length) break;
    const best = paths[0];
    cumPulls += best.pull;
    chain.push({ step, cumPulls, cumGems: cumPulls * 20, ...best });
    curState = best.finalState;
    curEp = best.finalEpicPity;
    curRp = best.finalRarePity;
    const lastSeg = best.schedule[best.schedule.length - 1];
    curArmor = lastSeg.armorPat;
    curCore = lastSeg.coreMode;
  }
  return chain;
}

export function formatRangeGuide(fromPull: number, toPull: number, unit: number): string {
  const cnt = toPull - fromPull + 1;
  const gems = cnt * 20;
  if (unit === 10 || (cnt >= 10 && cnt % 10 === 0)) {
    return `${fromPull}~${toPull}뽑 (10연차 ${cnt / 10}회 · 💎${gems.toLocaleString('en-US')})`;
  }
  if (cnt > 10) {
    const tens = Math.floor(cnt / 10);
    const ones = cnt % 10;
    return `${fromPull}~${toPull}뽑 (10연차 ${tens}회+단뽑 ${ones}회 · 💎${gems.toLocaleString('en-US')})`;
  }
  return `${fromPull}~${toPull}뽑 (단뽑 ${cnt}회 · 💎${gems.toLocaleString('en-US')})`;
}
