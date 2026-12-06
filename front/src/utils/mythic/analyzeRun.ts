/**
 * 파일명: thetower/front/src/utils/mythic/analyzeRun.ts
 * 용도: 단일 신화 토너(T23+) V2 리포트에서 잡몹·보스·면역 딜을 제외하고 함대 전용 딜을 추정하는 엔진
 */
import type { GameValue, TournamentAnalysisItem } from '../../types/report';
import { formatNumber, parseGameNumber } from '../format';
import { calcT23EnemyHealth, T23_PLUS_LV1_FLEET_HP } from './t23Formulas';
import type { DamageSourceEntry, MythicRunAnalysis } from './types';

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

/**
 * 단일 신화 토너(T23+) 리포트에서 잡몹·보스·함대 면역 딜을 제외하고 함대 전용 딜을 추정 분석
 * - 함대 면역 제외: 오브, 죽음의 광선, 블랙홀, 공격 칩
 */
export function analyzeMythicRun(item: TournamentAnalysisItem): MythicRunAnalysis {
  const dmgDict = item.damage_json?.damage || {};
  const enemyDict = item.enemy_json || {};
  const utilDict = item.utility_json || {};
  const hitsDict = item.stats_json?.enemy_hits || {};

  const wave = Math.max(0, Number(item.wave || 0));
  const healthSkips = pickNum(utilDict, ['적 체력 레벨 건너뜀', 'Enemy Health Level Skip']);
  const effWave = Math.max(1, Math.round(wave - healthSkips));
  const skipRate = wave > 0 ? Math.min(0.95, Math.max(0, healthSkips / wave)) : 0;
  const skipRatePct = skipRate * 100;

  const endFleetHp = calcT23EnemyHealth(effWave, true) * 20;
  const lv1FleetHp = T23_PLUS_LV1_FLEET_HP;

  // 처치 적 집계 (신화 리그 함대 스폰: W5부터 10웨이브마다 3척)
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

  // 잡몹·보스 제외 역산 비중 산출
  const otherEnemies = Math.max(0, totalEnemies - tanks - bosses - killedFleets);
  const totalHpWeight = otherEnemies * 1 + tanks * 5 + bosses * 20 + killedFleets * 20;
  const fleetHpWeightShare = totalHpWeight > 0 ? (killedFleets * 20) / totalHpWeight : 0;
  const bossFleetShare = bosses + killedFleets > 0 ? killedFleets / (bosses + killedFleets) : 0;
  const saboteurShare = bosses + saboteur > 0 ? saboteur / (bosses + saboteur) : 0;

  // 리포트 원본 유효 딜 추출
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

  // === 함대 전용 추정 딜 분리 ===
  const shipDiv = Math.max(1, killedFleets);

  // 1) 순수 깡딜: 전체 적 체력 가중 비중(fleetHpWeightShare) 적용
  const estRawEntries = rawReportEntries.map(([key, label, repVal]) => {
    const est = killedFleets > 0 ? repVal * fleetHpWeightShare : 0;
    return [key, label, est, repVal] as [string, string, number, number];
  });
  const estFleetRawTotal = estRawEntries.reduce((acc, x) => acc + x[2], 0);
  const estFleetClDmg = estRawEntries[0][2];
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

  const electronHits = pickNum(hitsDict, ['궤도 증강', 'Orbital Augment', 'Electrons']);
  const rawPerShipVsLv1Pct = lv1FleetHp > 0 ? (estFleetRawPerShip / lv1FleetHp) * 100 : 0;
  const lv1GapPerShip = estFleetRawPerShip > 0 ? lv1FleetHp / estFleetRawPerShip : Infinity;

  return {
    raw: item,
    effWave,
    healthSkips,
    skipRatePct,
    endFleetHp,
    lv1FleetHp,
    killedFleetHpSum,
    avgKilledFleetHp,
    overcharge,
    commander,
    saboteur,
    killedFleets,
    fleetHpWeightSharePct: fleetHpWeightShare * 100,
    bossFleetSharePct: bossFleetShare * 100,
    wasFleetCapApplied,
    pulsarNukeSavedHp,
    estFleetPctTotal,
    estFleetRawTotal,
    estFleetTotal,
    estFleetRawPerShip,
    estFleetElecDmg,
    estFleetProjDmg,
    estFleetThornsDmg,
    estFleetClDmg,
    estFleetExclDpTotal,
    estFleetExclDpPerShip,
    estFleetPctSources,
    estFleetRawSources,
    reportElecDmg,
    reportProjDmg,
    reportClDmg,
    electronHits,
    rawPerShipVsLv1Pct,
    lv1GapPerShip,
  };
}
