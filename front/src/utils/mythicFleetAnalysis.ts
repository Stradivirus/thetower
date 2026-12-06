/**
 * 파일명: thetower/front/src/utils/mythicFleetAnalysis.ts
 * 용도: 신화 리그(T23+) 토너먼트 전투 기록 기반 함대 전용 딜 추정 분석 엔진 (방식 A)
 * 근거:
 *  - v28.3/v29 libil2cpp.so 추출 T23+(tourn=true) 적 체력·공격력 및 함대 스폰 공식 (W5부터 10w마다 3척)
 *  - 전체 적 합산 딜에서 잡몹·보스 딜을 제외하고 함대 귀속 딜을 수학적으로 분리·추정
 */
import type { GameValue, TournamentAnalysisItem } from '../types/report';
import { formatNumber, parseGameNumber } from './format';

const T23_TIER_MULT = 7.1532e40;
const T23_DMG_DIVISOR = 6738281496576.0;

/**
 * T23+ (신화 리그 6, tourn=true) 기본 적 체력 공식
 */
export function calcT23EnemyHealth(wave: number, isTournament: boolean = true): number {
  const w = Math.max(1, Math.floor(wave));
  const baseMod = isTournament ? 9.3 : 1;
  const scalingMod = isTournament ? 7.3 : 1;
  const expMod = isTournament ? 1.004 : 1;
  const hpExp = (isTournament ? 2.408 : 2.13) + 0.51;
  const steps = Math.max(0, Math.floor((w - 1) / 100));

  const poly = 0.05 * baseMod * Math.pow(w, hpExp) + 0.8 * scalingMod * w + 1.5;
  const additive =
    1 +
    (0.04 * Math.floor(w / 5) +
      0.05 * Math.floor(w / 10) +
      0.06 * Math.floor(w / 25) +
      0.08 * Math.floor(w / 50) +
      0.1 * Math.floor(w / 60) +
      0.18 * Math.floor(w / 72) +
      0.2 * Math.floor(w / 83) +
      0.21 * Math.floor(w / 94) +
      0.12 * Math.floor(w / 100) +
      0.1 * Math.floor(w / 107) +
      0.15 * Math.floor(w / 200) +
      0.35 * Math.floor(w / 900));

  const powers =
    Math.pow(1.035, Math.floor(w / 30)) *
    Math.pow(1.02, Math.floor(w / 60)) *
    Math.pow(1.025, Math.floor(w / 72)) *
    Math.pow(1.03, Math.floor(w / 83)) *
    Math.pow(1.03, Math.floor(w / 94)) *
    Math.pow(1.02, Math.floor(w / 100)) *
    Math.pow(1.02, Math.floor(w / 107)) *
    Math.pow(1.11, Math.floor(w / 139)) *
    Math.pow(1.11, Math.floor(w / 182)) *
    Math.pow(1.03, Math.floor(w / 200)) *
    Math.pow(1.13, Math.floor(w / 241)) *
    Math.pow(1.13, Math.floor(w / 332)) *
    Math.pow(1.06, Math.floor(w / 400)) *
    Math.pow(1.15, Math.floor(w / 900)) *
    Math.pow(1.15, Math.floor(w / 1024));

  return poly * additive * powers * T23_TIER_MULT * Math.pow(expMod, w) * (isTournament ? Math.pow(1.65, steps) : 1);
}

/**
 * T23+ (신화 리그 6, tourn=true) 기본 적 대미지 공식
 */
export function calcT23EnemyDamage(wave: number, isTournament: boolean = true): number {
  const w = Math.max(1, Math.floor(wave));
  const baseMod = isTournament ? 9.3 : 1;
  const scalingMod = isTournament ? 7.3 : 1;
  const dmgExp = (isTournament ? 2.375 : 2.007) + 0.102;
  const steps = Math.max(0, Math.floor((w - 1) / 100));

  const poly = 0.021 * baseMod * Math.pow(w, dmgExp) + 0.16 * scalingMod * w + 1.07;
  const additive =
    1 +
    (0.02 * Math.floor(w / 5) +
      0.025 * Math.floor(w / 10) +
      0.012 * Math.floor(w / 25) +
      0.017 * Math.floor(w / 50) +
      0.02 * Math.floor(w / 100) +
      0.025 * Math.floor(w / 200) +
      0.02 * Math.floor(w / 900));

  const powers =
    Math.pow(1.005, Math.floor(w / 30)) *
    Math.pow(1.01, Math.floor(w / 72)) *
    Math.pow(1.01, Math.floor(w / 83)) *
    Math.pow(1.01, Math.floor(w / 94)) *
    Math.pow(1.01, Math.floor(w / 107)) *
    Math.pow(1.02, Math.floor(w / 200)) *
    Math.pow(1.02, Math.floor(w / 400)) *
    Math.pow(1.035, Math.floor(w / 900)) *
    Math.pow(1.05, Math.floor(w / 1024)) *
    Math.pow(1.025, Math.floor(w / 139)) *
    Math.pow(1.025, Math.floor(w / 182)) *
    Math.pow(1.03, Math.floor(w / 241)) *
    Math.pow(1.03, Math.floor(w / 332));

  return (
    poly *
    additive *
    powers *
    T23_TIER_MULT *
    0.86 *
    (1 / T23_DMG_DIVISOR) *
    (isTournament ? Math.pow(1.06, steps) : 1)
  );
}

/** T23+ Lv1 바닥 함대 체력 (20x 기본 적 체력 ≈ 11.21ac) */
export const T23_PLUS_LV1_FLEET_HP = calcT23EnemyHealth(1, true) * 20;

/**
 * 큰 배수를 읽기 쉬운 한글 단위(예: 1만 9천배, 1억 5천만배)로 반올림 포맷
 */
export function formatKoreanMultiplier(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '-';
  if (n < 10) return `${n.toFixed(1)}배`;
  if (n < 9_999.5) return `${Math.round(n).toLocaleString()}배`;
  if (n < 99_995_000) {
    if (n < 999_500) {
      const roundedCheon = Math.round(n / 1_000);
      const man = Math.floor(roundedCheon / 10);
      const cheon = roundedCheon % 10;
      return cheon > 0 ? `${man}만 ${cheon}천배` : `${man}만배`;
    }
    return `${Math.round(n / 10_000).toLocaleString()}만배`;
  }
  if (n < 999_950_000_000) {
    if (n < 9_995_000_000) {
      const roundedCheonman = Math.round(n / 1e7);
      const eok = Math.floor(roundedCheonman / 10);
      const cheonman = roundedCheonman % 10;
      return cheonman > 0 ? `${eok}억 ${cheonman}천만배` : `${eok}억배`;
    }
    return `${Math.round(n / 1e8).toLocaleString()}억배`;
  }
  if (n < 1e16) {
    const jo = n / 1e12;
    return `${jo >= 10 ? Math.round(jo).toLocaleString() : jo.toFixed(1)}조배`;
  }
  return `${formatNumber(n)}배`;
}

/**
 * 게임 시간 문자열("1d 2h 30m 10s" 등)을 초 단위로 변환
 */
export function parseDurationToSeconds(timeStr: string): number {
  if (!timeStr) return 0;
  const d = Number(timeStr.match(/(\d+)\s*d/i)?.[1] || 0);
  const h = Number(timeStr.match(/(\d+)\s*h/i)?.[1] || 0);
  const m = Number(timeStr.match(/(\d+)\s*m/i)?.[1] || 0);
  const s = Number(timeStr.match(/(\d+)\s*s/i)?.[1] || 0);
  return d * 86400 + h * 3600 + m * 60 + s;
}

/**
 * 다국어/대소문자 무관 키 조회 헬퍼
 */
function pickNum(dict: Record<string, GameValue> | undefined, keys: string[]): number {
  if (!dict) return 0;
  const normalized = new Map<string, GameValue>();
  for (const [k, v] of Object.entries(dict)) {
    normalized.set(k.trim().toLowerCase().replace(/:$/, ''), v);
  }
  for (const key of keys) {
    const found = normalized.get(key.trim().toLowerCase().replace(/:$/, ''));
    if (found !== undefined && found !== null && found !== '') {
      return parseGameNumber(found);
    }
  }
  return 0;
}

export interface DamageSourceEntry {
  key: string;
  label: string;
  value: number;          // 함대 전용 추정 딜 (또는 면역 딜 원본)
  display: string;
  perShip: number;        // 함대 1척당 추정 딜
  perShipDisplay: string;
  reportTotal: number;    // 리포트 원본 전체 적 합산 딜
  reportDisplay: string;
}

export interface FleetInsight {
  level: 'warning' | 'good' | 'info';
  title: string;
  detail: string;
}

export interface MythicRunAnalysis {
  raw: TournamentAnalysisItem;
  effWave: number;
  healthSkips: number;
  attackSkips: number;
  skipRatePct: number;
  gameSeconds: number;

  // T23+ 함대 체력 & 스폰
  endBasicHp: number;
  endFleetHp: number;
  lv1FleetHp: number;
  killedFleetHpSum: number;    // 처치 함대 누적 이론 체력 합 (W5, W15, W25...)
  avgKilledFleetHp: number;    // 처치 함대 1척 평균 이론 체력
  endEnemyDmg: number;
  expectedFleets: number;
  overcharge: number;
  commander: number;
  saboteur: number;
  bosses: number;
  killedFleets: number;

  // 잡몹/보스 제외 가중치
  fleetHpWeightSharePct: number; // 전체 적 체력 가중 중 함대 비중 (%)
  bossFleetSharePct: number;     // 보스+함대 중 함대 비중 (%)
  saboteurSharePct: number;      // 보스+파괴 공작원 중 파괴 공작원 비중 (%)
  wasFleetCapApplied: boolean;   // 전자 잡몹 딜 거품 상한 보정 여부
  pulsarNukeSavedHp: number;     // 펄서 레벨감소·핵무기 등 감축 추정 체력

  // 함대 전용 추정 딜 (잡몹·보스 제외)
  totalDamage: number;
  immuneTotal: number;
  estFleetPctTotal: number;
  estFleetRawTotal: number;
  estFleetTotal: number;
  estFleetPerShip: number;
  estFleetRawPerShip: number;
  estFleetElecDmg: number;
  estFleetProjDmg: number;
  estFleetThornsDmg: number;
  estFleetClDmg: number;
  estFleetClPerShip: number;
  estFleetExclDpTotal: number;   // 사형 선고 제외 함대 추정 딜 합계 (그래프용)
  estFleetExclDpPerShip: number; // 사형 선고 제외 함대 1척당 추정 딜 (그래프용)

  immuneSources: DamageSourceEntry[];
  estFleetPctSources: DamageSourceEntry[];
  estFleetRawSources: DamageSourceEntry[];

  // 리포트 원본 참고치 & 파생 지표
  reportElecDmg: number;
  reportProjDmg: number;
  reportClDmg: number;
  electronHits: number;
  clHits: number;
  clPerHit: number;
  rawPerShipVsLv1Pct: number;  // 함대 1척당 추정 깡딜 ÷ Lv1 바닥 체력 (%)
  lv1GapPerShip: number;       // Lv1 바닥 체력 ÷ 함대 1척당 추정 깡딜 (배수)
  dpKills: number;
  dpRatePct: number;

  // 생존 자원
  survival: {
    deathDefy: number;
    esAbsorbed: number;
    nuke: number;
    secondWind: number;
    demonMode: number;
  };

  insights: FleetInsight[];
}

export interface MythicSummaryStats {
  totalRuns: number;
  maxWave: number;
  avgWave: number;
  avgKilledFleets: number;
  topKiller: string;
  topKillerCount: number;
  topKillerPct: number;
  electronRunsCount: number;
  electronAvgWave: number;
  nonElectronAvgWave: number;
}

/**
 * 단일 신화 토너(T23+) 리포트에서 잡몹·보스 딜을 제외하고 함대 전용 딜을 추정 분석
 */
export function analyzeMythicRun(item: TournamentAnalysisItem): MythicRunAnalysis {
  const dmgDict = item.damage_json?.damage || {};
  const enemyDict = item.enemy_json || {};
  const utilDict = item.utility_json || {};
  const statsDict = item.stats_json?.stats || {};
  const hitsDict = item.stats_json?.enemy_hits || {};
  const killFxDict = item.stats_json?.kill_effects || {};

  const wave = Math.max(0, Number(item.wave || 0));
  const healthSkips = pickNum(utilDict, ['적 체력 레벨 건너뜀', 'Enemy Health Level Skip']);
  const attackSkips = pickNum(utilDict, ['적 공격 레벨 건너뜀', 'Enemy Attack Level Skip']);
  const effWave = Math.max(1, Math.round(wave - healthSkips));
  const skipRate = wave > 0 ? Math.min(0.95, Math.max(0, healthSkips / wave)) : 0;
  const skipRatePct = skipRate * 100;
  const gameSeconds = parseDurationToSeconds(item.game_time);

  const endBasicHp = calcT23EnemyHealth(effWave, true);
  const endFleetHp = endBasicHp * 20;
  const lv1FleetHp = T23_PLUS_LV1_FLEET_HP;
  const endEnemyDmg = calcT23EnemyDamage(effWave, true);

  // 신화 리그 6 함대 스폰: W5부터 10웨이브마다 3척
  const expectedFleets = wave < 5 ? 0 : (Math.floor((wave - 5) / 10) + 1) * 3;
  const overcharge = pickNum(enemyDict, ['과전하', 'Overcharge', 'Overcharges']);
  const commander = pickNum(enemyDict, ['지휘관', 'Commander', 'Commanders']);
  const saboteur = pickNum(enemyDict, ['파괴 공작원', 'Saboteur', 'Saboteurs']);
  const bosses = pickNum(enemyDict, ['보스', 'Boss', 'Bosses']);
  const tanks = pickNum(enemyDict, ['탱킹', 'Tank', 'Tanks']);
  const totalEnemies = item.total_enemies || pickNum(enemyDict, ['적 합계', 'Total Enemies']);
  const killedFleets = overcharge + commander + saboteur;

  // 처치한 함대들의 이론 누적 체력 합 (W5, W15, W25... 스폰 시점 유효 웨이브 반영)
  let killedFleetHpSum = 0;
  let remFleets = killedFleets;
  let spawnWave = 5;
  while (remFleets > 0 && spawnWave <= Math.max(wave, 5)) {
    const cnt = Math.min(3, remFleets);
    const spawnEffW = Math.max(1, Math.round(spawnWave * (1 - skipRate)));
    killedFleetHpSum += cnt * calcT23EnemyHealth(spawnEffW, true) * 20;
    remFleets -= cnt;
    spawnWave += 10;
  }
  const avgKilledFleetHp = killedFleets > 0 ? killedFleetHpSum / killedFleets : endFleetHp;

  // 잡몹·보스 제외 비중 산출
  const otherEnemies = Math.max(0, totalEnemies - tanks - bosses - killedFleets);
  const totalHpWeight = otherEnemies * 1 + tanks * 5 + bosses * 20 + killedFleets * 20;
  const fleetHpWeightShare = totalHpWeight > 0 ? (killedFleets * 20) / totalHpWeight : 0;
  const bossFleetShare = bosses + killedFleets > 0 ? killedFleets / (bosses + killedFleets) : 0;
  const saboteurShare = bosses + saboteur > 0 ? saboteur / (bosses + saboteur) : 0;

  const totalDamage =
    pickNum(dmgDict, ['입힌 대미지', 'Damage Dealt', 'Damage dealt']) ||
    parseGameNumber(item.damage_dealt);

  // 리포트 원본 딜 추출 (함대 면역: 오브·죽음의 광선·블랙홀·공격 칩)
  const orbDmg = pickNum(dmgDict, ['오브', 'Orb', 'Orbs', 'Orb Damage']);
  const drDmg = pickNum(dmgDict, ['죽음의 광선', 'Death Ray', 'Death Ray Damage']);
  const bhDmg = pickNum(dmgDict, ['블랙홀', 'Black Hole', 'Black Hole Damage']);
  const chipDmg = pickNum(dmgDict, ['공격 칩', 'Attack Chip', 'Guardian']);

  const reportElecDmg = pickNum(dmgDict, ['전자', 'Electrons', 'Electron', 'Orbital Augment']);
  const reportProjDmg = pickNum(dmgDict, ['투사체', 'Projectiles', 'Projectile Damage']);
  const reportThornsDmg = pickNum(dmgDict, ['가시', 'Thorns', 'Thorn Damage']);

  const rawReportEntries: [string, string, number][] = [
    ['cl', '연쇄 번개 (CL)', pickNum(dmgDict, ['연쇄 번개', 'Chain Lightning', 'Chain Lightning Damage'])],
    ['ps', '유독성 늪', pickNum(dmgDict, ['유독성 늪', 'Poison Swamp', 'Swamp Damage'])],
    ['rend', '방어구 가르기', pickNum(dmgDict, ['방어구 가르기', 'Rend Armor', 'Rend Armor Damage'])],
    ['sm', '스마트 미사일', pickNum(dmgDict, ['스마트 미사일', 'Smart Missiles', 'Smart Missile Damage'])],
    ['dw', '죽음의 파동', pickNum(dmgDict, ['죽음의 파동', 'Death Wave', 'Death Wave Damage'])],
    ['mine', '지뢰', pickNum(dmgDict, ['지뢰', 'Land Mine', 'Land Mines'])],
    ['ilm', '내부 지뢰', pickNum(dmgDict, ['내부 지뢰', 'Inner Land Mines', 'Inner Mine'])],
    ['fb', '화염 봇', pickNum(dmgDict, ['화염 봇', 'Flame Bot', 'Flame Bot Damage'])],
  ];
  const reportClDmg = rawReportEntries[0][2];

  // === 방식 A: 함대 전용 추정 딜 분리 ===
  const shipDiv = Math.max(1, killedFleets);

  // 1) 순수 깡딜: 전체 적 체력 가중 비중(fleetHpWeightShare) 적용
  const estRawEntries = rawReportEntries.map(([key, label, repVal]) => {
    const est = killedFleets > 0 ? repVal * fleetHpWeightShare : 0;
    return [key, label, est, repVal] as [string, string, number, number];
  });
  const estFleetRawTotal = estRawEntries.reduce((acc, x) => acc + x[2], 0);
  const estFleetClDmg = estRawEntries[0][2];
  const estFleetClPerShip = killedFleets > 0 ? estFleetClDmg / killedFleets : 0;
  const estFleetRawPerShip = killedFleets > 0 ? estFleetRawTotal / killedFleets : 0;

  // 2) 투사체(사형 선고) & 가시(파괴 공작원 한정)
  const estFleetProjDmg = killedFleets > 0 ? Math.min(reportProjDmg * fleetHpWeightShare, killedFleetHpSum) : 0;
  const sabHpCap = killedFleets > 0 ? killedFleetHpSum * (saboteur / killedFleets) : 0;
  const estFleetThornsDmg = saboteur > 0 ? Math.min(reportThornsDmg * saboteurShare, sabHpCap) : 0;

  // 3) 전자: 보스+함대 비중(bossFleetShare) 적용 후 처치 함대 누적 체력 상한 보정
  const rawEstElec = killedFleets > 0 ? reportElecDmg * bossFleetShare : 0;
  const remainingHpCap = Math.max(0, killedFleetHpSum - estFleetRawTotal - estFleetProjDmg - estFleetThornsDmg);

  let estFleetElecDmg = rawEstElec;
  let wasFleetCapApplied = false;
  if (rawEstElec > remainingHpCap && rawEstElec > 0) {
    estFleetElecDmg = remainingHpCap;
    wasFleetCapApplied = true;
  }

  const estFleetPctTotal = estFleetElecDmg + estFleetProjDmg + estFleetThornsDmg;
  const estFleetTotal = estFleetPctTotal + estFleetRawTotal;
  const estFleetPerShip = killedFleets > 0 ? estFleetTotal / killedFleets : 0;
  const estFleetExclDpTotal = estFleetElecDmg + estFleetThornsDmg + estFleetRawTotal;
  const estFleetExclDpPerShip = killedFleets > 0 ? estFleetExclDpTotal / killedFleets : 0;

  const rawSaved = killedFleetHpSum - estFleetTotal;
  const pulsarNukeSavedHp = !wasFleetCapApplied && rawSaved > killedFleetHpSum * 1e-4 ? rawSaved : 0;

  const makeEntry = (key: string, label: string, estVal: number, repVal: number): DamageSourceEntry => {
    const perShip = killedFleets > 0 ? estVal / shipDiv : 0;
    return {
      key,
      label,
      value: estVal,
      display: formatNumber(estVal),
      perShip,
      perShipDisplay: formatNumber(perShip),
      reportTotal: repVal,
      reportDisplay: formatNumber(repVal),
    };
  };

  const immuneSources: DamageSourceEntry[] = (
    [
      ['orb', '오브', orbDmg],
      ['dr', '죽음의 광선', drDmg],
      ['bh', '블랙홀', bhDmg],
      ['chip', '공격 칩', chipDmg],
    ] as [string, string, number][]
  )
    .filter(([, , v]) => v > 0)
    .sort((a, b) => b[2] - a[2])
    .map(([k, l, v]) => makeEntry(k, l, v, v));

  const estFleetPctSources: DamageSourceEntry[] = (
    [
      ['electron', '전자 (궤도 증강)', estFleetElecDmg, reportElecDmg],
      ['proj', '투사체 (사형 선고)', estFleetProjDmg, reportProjDmg],
      ['thorns', '가시 (파괴 공작원)', estFleetThornsDmg, reportThornsDmg],
    ] as [string, string, number, number][]
  )
    .filter(([, , v]) => v > 0)
    .sort((a, b) => b[2] - a[2])
    .map(([k, l, v, r]) => makeEntry(k, l, v, r));

  const estFleetRawSources: DamageSourceEntry[] = estRawEntries
    .filter(([, , v]) => v > 0)
    .sort((a, b) => b[2] - a[2])
    .map(([k, l, v, r]) => makeEntry(k, l, v, r));

  const immuneTotal = orbDmg + drDmg + bhDmg + chipDmg;

  // 타격 수 및 파생 지표
  const electronHits = pickNum(hitsDict, ['궤도 증강', 'Orbital Augment', 'Electrons']);
  const clHits = pickNum(hitsDict, ['연쇄 번개', 'Chain Lightning']);
  const clPerHit = clHits > 0 ? reportClDmg / clHits : 0;

  const rawPerShipVsLv1Pct = lv1FleetHp > 0 ? (estFleetRawPerShip / lv1FleetHp) * 100 : 0;
  const lv1GapPerShip = estFleetRawPerShip > 0 ? lv1FleetHp / estFleetRawPerShip : Infinity;

  const dpKills = pickNum(killFxDict, ['사형 선고', 'Death Penalty']);
  const dpRatePct = totalEnemies > 0 ? (dpKills / totalEnemies) * 100 : 0;

  const survival = {
    deathDefy: pickNum(statsDict, ['죽음 저항', 'Death Defy']),
    esAbsorbed: pickNum(statsDict, ['에너지 보호막으로 흡수한 타격 수', 'Hits Absorbed By Energy Shield']),
    nuke: pickNum(statsDict, ['핵무기', 'Nuke']),
    secondWind: pickNum(statsDict, ['세컨드 윈드', 'Second Wind']),
    demonMode: pickNum(statsDict, ['데몬 모드', 'Demon Mode']),
  };

  // 규칙 기반 자동 진단 인사이트
  const insights: FleetInsight[] = [];

  if (reportElecDmg === 0 && electronHits === 0) {
    insights.push({
      level: 'warning',
      title: '궤도 증강(전자) 미장착 감지',
      detail: '신화 토너(T23+)에서는 깡딜만으로 함대 처치가 어렵습니다. 궤도 증강(전자) 및 펄서·핵무기 구성을 점검해보세요.',
    });
  } else if (estFleetElecDmg > 0) {
    insights.push({
      level: 'good',
      title: '궤도 증강(전자) 함대 주력 딜 가동',
      detail: `함대 전용 추정 전자 딜 ${formatNumber(estFleetElecDmg)} (척당 평균 ${formatNumber(estFleetElecDmg / shipDiv)}).`,
    });
  }

  if (pulsarNukeSavedHp > 0 && killedFleetHpSum > 0) {
    const savedPct = (pulsarNukeSavedHp / killedFleetHpSum) * 100;
    insights.push({
      level: 'info',
      title: `펄서 수확기 · 핵무기 등 체력 감축 약 ${savedPct.toFixed(0)}% (${formatNumber(pulsarNukeSavedHp)})`,
      detail: `처치 함대 이론 누적 체력(${formatNumber(killedFleetHpSum)}) 대비 실제 필요 추정 딜(${formatNumber(estFleetTotal)})이 크게 낮아, 펄서 레벨 감소·핵무기·즉사 효과가 작동했습니다.`,
    });
  }

  if (item.killer === '과전하' || item.killer.toLowerCase().includes('overcharge')) {
    insights.push({
      level: 'warning',
      title: `과전하 사망 (함대 ${killedFleets}/${expectedFleets}척 처치)`,
      detail: `생존 자원 소모: 죽음 저항 ${survival.deathDefy}회 · 보호막 ${survival.esAbsorbed}타 · 핵무기 ${survival.nuke} · SW ${survival.secondWind} · DM ${survival.demonMode}. 과전하 지수 감소 연구 및 생존 시간이 핵심 병목입니다.`,
    });
  }

  return {
    raw: item,
    effWave,
    healthSkips,
    attackSkips,
    skipRatePct,
    gameSeconds,
    endBasicHp,
    endFleetHp,
    lv1FleetHp,
    killedFleetHpSum,
    avgKilledFleetHp,
    endEnemyDmg,
    expectedFleets,
    overcharge,
    commander,
    saboteur,
    bosses,
    killedFleets,
    fleetHpWeightSharePct: fleetHpWeightShare * 100,
    bossFleetSharePct: bossFleetShare * 100,
    saboteurSharePct: saboteurShare * 100,
    wasFleetCapApplied,
    pulsarNukeSavedHp,
    totalDamage,
    immuneTotal,
    estFleetPctTotal,
    estFleetRawTotal,
    estFleetTotal,
    estFleetPerShip,
    estFleetRawPerShip,
    estFleetElecDmg,
    estFleetProjDmg,
    estFleetThornsDmg,
    estFleetClDmg,
    estFleetClPerShip,
    estFleetExclDpTotal,
    estFleetExclDpPerShip,
    immuneSources,
    estFleetPctSources,
    estFleetRawSources,
    reportElecDmg,
    reportProjDmg,
    reportClDmg,
    electronHits,
    clHits,
    clPerHit,
    rawPerShipVsLv1Pct,
    lv1GapPerShip,
    dpKills,
    dpRatePct,
    survival,
    insights,
  };
}

/**
 * 전체 신화 토너 기록 요약 통계 산출
 */
export function summarizeMythicRuns(runs: MythicRunAnalysis[]): MythicSummaryStats {
  const totalRuns = runs.length;
  if (totalRuns === 0) {
    return {
      totalRuns: 0,
      maxWave: 0,
      avgWave: 0,
      avgKilledFleets: 0,
      topKiller: '-',
      topKillerCount: 0,
      topKillerPct: 0,
      electronRunsCount: 0,
      electronAvgWave: 0,
      nonElectronAvgWave: 0,
    };
  }

  let maxWave = 0;
  let sumWave = 0;
  let sumFleets = 0;
  const killerCounts = new Map<string, number>();

  let elecCnt = 0;
  let elecWaveSum = 0;
  let nonElecCnt = 0;
  let nonElecWaveSum = 0;

  for (const r of runs) {
    const w = r.raw.wave || 0;
    if (w > maxWave) maxWave = w;
    sumWave += w;
    sumFleets += r.killedFleets;

    const k = r.raw.killer || '미상';
    killerCounts.set(k, (killerCounts.get(k) || 0) + 1);

    if (r.reportElecDmg > 0 || r.electronHits > 0) {
      elecCnt += 1;
      elecWaveSum += w;
    } else {
      nonElecCnt += 1;
      nonElecWaveSum += w;
    }
  }

  let topKiller = '-';
  let topKillerCount = 0;
  for (const [k, c] of killerCounts.entries()) {
    if (c > topKillerCount) {
      topKiller = k;
      topKillerCount = c;
    }
  }

  return {
    totalRuns,
    maxWave,
    avgWave: sumWave / totalRuns,
    avgKilledFleets: sumFleets / totalRuns,
    topKiller,
    topKillerCount,
    topKillerPct: (topKillerCount / totalRuns) * 100,
    electronRunsCount: elecCnt,
    electronAvgWave: elecCnt > 0 ? elecWaveSum / elecCnt : 0,
    nonElectronAvgWave: nonElecCnt > 0 ? nonElecWaveSum / nonElecCnt : 0,
  };
}
