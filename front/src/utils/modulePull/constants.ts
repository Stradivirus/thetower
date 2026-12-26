/**
 * 파일명: thetower/front/src/utils/modulePull/constants.ts
 * 용도: 모듈 뽑기 시뮬레이션 및 BFS 경로 탐색용 상수 테이블 및 공용 타입 정의 (APK v30 기준)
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

export const START_GRADE: Record<string, Record<string, number>> = {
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

export const GRADES = [1, 2, 4, 6, 8, 10];
export const SUBSTAT_COUNT: Record<number, number> = { 1: 1, 2: 4, 4: 6 };

export const STANDARD_EPICS = [
  10, 9, 8, 7, 41, 45,
  20, 18, 19, 17, 42, 46,
  27, 29, 30, 28, 43, 47,
  37, 38, 39, 40, 44, 48,
  50, 51, 52, 53,
];
export const COMMONS = [32, 31, 22, 21, 12, 11, 2, 1];
export const RARES = [36, 35, 34, 33, 26, 25, 24, 23, 16, 15, 14, 13, 6, 5, 4, 3];
export const EPICS_DESC = [...STANDARD_EPICS].sort((a, b) => b - a);

export const RARITY_NAME: Record<number, string> = {
  0: '없음', 1: '일반', 2: '희귀', 3: '희귀+', 4: '에픽', 5: '에픽+',
  6: '전설', 7: '전설+', 8: '신화', 9: '신화+',
  10: '선조', 11: '선조*', 12: '선조**', 13: '선조***', 14: '선조****', 15: '선조*****',
};
export const RARITY_WEIGHT: Record<number, number> = {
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
