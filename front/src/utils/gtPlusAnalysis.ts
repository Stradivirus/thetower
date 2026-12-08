/**
 * 파일명: thetower/front/src/utils/gtPlusAnalysis.ts
 * 용도: 골타플(Golden Tower+ / 골든 콤보) 스펙 추출, 판별 복리 역산(N_eff) 및 KPI 집계 유틸리티
 */
import baseStats from '../data/uw_base_stats.json';
import plusStats from '../data/uw_plus_stats.json';
import labConfig from '../data/uw_lab_config.json';
import moduleCosts from '../data/module_costs.json';
import { MODULE_TYPES as REROLL_DATA } from '../data/module_reroll_data';
import type { EquippedModule } from '../components/Modules/ModuleConstants';
import type { UserModules, UserProgress } from '../types/gameData';
import type { GtPlusAnalysisItem } from '../types/report';
import { sumCostsUpToLevel } from './stoneCalculations';

export const GT_PLUS_VALUES: number[] = plusStats.golden_tower.golden_combo.values;
export const GT_PLUS_COSTS: number[] = plusStats.golden_tower.golden_combo.costs;

export interface GtPlusSpec {
  /** 1-based 저장 레벨 (0: 미해금, 1: Lv.0 해금, 6: Lv.5) */
  gtPlusRawLevel: number;
  /** 화면 표시 레벨 (0 ~ 14, 미해금 시 null) */
  gtPlusDisplayLevel: number | null;
  /** 콤보당 보너스 % (예: 0.18 -> +0.18%) */
  bonusPct: number;
  /** 골타플 누적 강화 스톤 */
  spentPlusStones: number;
  /** 다음 골타플 레벨업 비용 (만렙 시 null) */
  nextLevelCost: number | null;
  /** 다음 골타플 레벨 보너스 % (만렙 시 null) */
  nextBonusPct: number | null;

  /** 황금 타워 기본 지속시간 레벨 (1-based) */
  baseDurationRawLevel: number;
  /** 기본 지속시간 (초) */
  baseDurationSec: number;
  /** 연구 지속시간 보너스 (초) */
  labDurationSec: number;
  /** 메인 코어 부옵션 지속시간 (초) */
  mainCoreDurationSec: number;
  /** 어시스트(서브) 코어 부옵션 지속시간 (초) */
  subCoreDurationSec: number;
  /** 어시스트 코어 서브 스톤 효율 (%) */
  subCoreStoneEfficiencyPct: number;
  /** 어시스트 코어 서브 연구 보너스 (%) */
  subCoreLabEfficiencyPct: number;
  /** 어시스트 코어 서브 합산 효율 (%) */
  subCoreEfficiencyPct: number;
  /** 합산 총 황금 타워 지속시간 (초) */
  totalDurationSec: number;

  /** 기본 쿨다운 (초, 미설정 시 null) */
  baseCooldownSec: number | null;
  /** progress/modules에 골타플 스펙이 설정되어 있는지 여부 */
  hasConfiguredPlus: boolean;
  hasConfiguredDuration: boolean;
}

export interface GtPlusRunAnalysis {
  raw: GtPlusAnalysisItem;
  normalizedTier: string;
  gameTimeSec: number;
  gameTimeHours: number;
  realTimeSec: number;
  /** 골타플 코인 / 총 코인 (%) */
  gcSharePct: number;
  /** 골타플 코인 / 황금 타워 코인 배수 */
  gcToGtRatio: number;
  /** 복리 공식 ln(1 + gc/gt) / ln(1 + r) 기반 실효 평균 콤보 */
  nEff: number | null;
  /** 황금 타워 가동률 (gt_kills / total_enemies, %) */
  gtUptimePct: number | null;
  /** 예상 발동 횟수 (유효 가동 게임시간 / 지속시간) */
  estActivations: number | null;
  /** 1회 발동당 평균 골타플 수익 */
  avgCoinsPerActivation: number | null;
  /** 1회 최대 수익 / 1회 평균 수익 배수 */
  bestToAvgRatio: number | null;
  /** 단순 평균 콤보 (황금타워 처치수 / 예상 발동수) */
  simpleAvgCombo: number | null;
  /** 게임시간당 적 처치 밀도 (e/gh) */
  enemiesPerGameHour: number | null;
}

export interface GtPlusSummaryStats {
  runCount: number;
  avgWave: number;
  maxWave: number;
  avgCoins: number;
  avgCph: number;
  maxCph: number;
  avgGcCoins: number;
  maxGcCoins: number;
  avgGcSharePct: number;
  avgGcToGtRatio: number;
  avgNEff: number | null;
  maxNEff: number | null;
  avgSimpleCombo: number | null;
  avgMaxCombo: number;
  peakMaxCombo: number;
  avgEstActivations: number | null;
  avgCoinsPerActivation: number | null;
  avgBestComboCoins: number;
  peakBestComboCoins: number;
  avgBestToAvgRatio: number | null;
  avgGtUptimePct: number | null;
  avgEnemiesPerGameHour: number | null;
}

/**
 * 티어 문자열을 표준 표기(예: "18" -> "T18", "T18+" -> "T18+")로 정규화합니다.
 */
export function normalizeTierLabel(tier: string): string {
  const trimmed = String(tier || '').trim();
  if (!trimmed) return 'T?';
  const stripped = trimmed.replace(/^t/i, '');
  return `T${stripped}`;
}

/**
 * 티어 정렬용 숫자 값을 반환합니다.
 */
export function parseTierOrder(tierLabel: string): number {
  const m = tierLabel.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

/**
 * 게임 시간 / 실시간 문자열(예: "1d 6h 30m 15s", "1일 6시간 30분 15초")을 초 단위로 변환합니다.
 */
export function parseGameTimeToSeconds(timeStr: string): number {
  if (!timeStr) return 0;

  let days = 0;
  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  const dMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:d|일)/i);
  const hMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:h|시간)/i);
  const mMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:m(?!s)|분)/i);
  const sMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:s|초)/i);

  if (dMatch) days = parseFloat(dMatch[1]);
  if (hMatch) hours = parseFloat(hMatch[1]);
  if (mMatch) minutes = parseFloat(mMatch[1]);
  if (sMatch) seconds = parseFloat(sMatch[1]);

  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

/**
 * 어시스트 모듈 서브 효율(%)을 module_costs.json에서 조회합니다.
 */
function getSubEfficiencyPercent(level: number): number {
  const costs = moduleCosts as {
    sub_efficiency?: { levels?: Array<{ level: number; value: number }> };
    common_efficiency?: { levels?: Array<{ level: number; value: number }> };
  };
  const table = costs.sub_efficiency || costs.common_efficiency;
  const found = table?.levels?.find((l) => l.level === (level || 1));
  return found ? found.value : 1;
}

/**
 * 장착된 코어 모듈에서 Golden Tower - Duration 부옵션 보너스(초)를 추출합니다.
 */
function getCoreGtDurationBonus(
  mod: EquippedModule | undefined,
  efficiencyPct: number
): number {
  if (!mod || !Array.isArray(mod.effects) || !mod.effects.includes('gt_duration')) {
    return 0;
  }
  const coreEffects = REROLL_DATA.core || [];
  const gtDurEffect = coreEffects.find((e) => e.id === 'gt_duration');
  if (!gtDurEffect) return 0;

  const baseVal = gtDurEffect.values[mod.rarity];
  if (typeof baseVal !== 'number') return 0;

  return parseFloat((baseVal * (efficiencyPct / 100)).toFixed(2));
}

/**
 * 사용자의 progress / modules 데이터를 기반으로 현재 황금 타워 / 골타플 스펙을 계산합니다.
 */
export function deriveGtPlusSpec(
  progress: UserProgress,
  modules: UserModules
): GtPlusSpec {
  const gtPlusRawLevel = Number(progress['plus_golden_tower_golden_combo'] || 0);
  const hasConfiguredPlus = gtPlusRawLevel > 0;
  const clampedPlusIdx = hasConfiguredPlus
    ? Math.min(gtPlusRawLevel - 1, GT_PLUS_VALUES.length - 1)
    : -1;

  const gtPlusDisplayLevel = hasConfiguredPlus ? clampedPlusIdx : null;
  const bonusPct = hasConfiguredPlus ? GT_PLUS_VALUES[clampedPlusIdx] : 0;
  const spentPlusStones = hasConfiguredPlus
    ? sumCostsUpToLevel(GT_PLUS_COSTS, gtPlusRawLevel)
    : 0;
  const nextLevelCost =
    hasConfiguredPlus && gtPlusRawLevel < GT_PLUS_COSTS.length
      ? GT_PLUS_COSTS[gtPlusRawLevel]
      : null;
  const nextBonusPct =
    hasConfiguredPlus && gtPlusRawLevel < GT_PLUS_VALUES.length
      ? GT_PLUS_VALUES[gtPlusRawLevel]
      : null;

  const durValues = baseStats.golden_tower.duration.values;
  const baseDurationRawLevel = Number(progress['base_golden_tower_duration'] || 0);
  const hasConfiguredDuration = baseDurationRawLevel > 0;
  const baseDurationSec = hasConfiguredDuration
    ? durValues[Math.min(baseDurationRawLevel - 1, durValues.length - 1)]
    : 0;

  const labDurationSec =
    progress['golden_tower_lab_duration_on'] === 1
      ? labConfig.golden_tower.lab_duration.value
      : 0;

  const mainCore = modules['equipped_core_main'] as EquippedModule | undefined;
  const subCore = modules['equipped_core_sub'] as EquippedModule | undefined;
  const subEffLevel = Math.min(70, Math.max(0, Number(progress['module_core_sub'] || 0)));
  const subCoreStoneEfficiencyPct = getSubEfficiencyPercent(subEffLevel);
  const subCoreLabEfficiencyPct = Math.min(
    30,
    Math.max(0, Number(progress['module_lab_core_assist_sub'] || 0))
  );
  const subCoreEfficiencyPct = Math.min(
    100,
    subCoreStoneEfficiencyPct + subCoreLabEfficiencyPct
  );

  const mainCoreDurationSec = getCoreGtDurationBonus(mainCore, 100);
  const subCoreDurationSec = getCoreGtDurationBonus(subCore, subCoreEfficiencyPct);

  const totalDurationSec = parseFloat(
    (baseDurationSec + labDurationSec + mainCoreDurationSec + subCoreDurationSec).toFixed(2)
  );

  const cdValues = baseStats.golden_tower.cooldown.values;
  const cdRawLevel = Number(progress['base_golden_tower_cooldown'] || 0);
  const baseCooldownSec =
    cdRawLevel > 0 ? cdValues[Math.min(cdRawLevel - 1, cdValues.length - 1)] : null;

  return {
    gtPlusRawLevel,
    gtPlusDisplayLevel,
    bonusPct,
    spentPlusStones,
    nextLevelCost,
    nextBonusPct,
    baseDurationRawLevel,
    baseDurationSec,
    labDurationSec,
    mainCoreDurationSec,
    subCoreDurationSec,
    subCoreStoneEfficiencyPct,
    subCoreLabEfficiencyPct,
    subCoreEfficiencyPct,
    totalDurationSec,
    baseCooldownSec,
    hasConfiguredPlus,
    hasConfiguredDuration,
  };
}

/**
 * 단일 전투 기록에 대해 골타플 실효 콤보(N_eff), 예상 발동수, 회당 평균/최대 수익을 계산합니다.
 */
export function analyzeGtPlusRun(
  item: GtPlusAnalysisItem,
  effectiveBonusPct: number,
  effectiveDurationSec: number
): GtPlusRunAnalysis {
  const normalizedTier = normalizeTierLabel(item.tier);
  const gameTimeSec = parseGameTimeToSeconds(item.game_time);
  const gameTimeHours = gameTimeSec / 3600;
  const realTimeSec = parseGameTimeToSeconds(item.real_time);

  const gcSharePct =
    item.coin_earned > 0 && item.golden_combo_coins > 0
      ? (item.golden_combo_coins / item.coin_earned) * 100
      : 0;

  const gcToGtRatio =
    item.golden_tower_coins > 0 && item.golden_combo_coins > 0
      ? item.golden_combo_coins / item.golden_tower_coins
      : 0;

  const r = effectiveBonusPct / 100;
  const nEff =
    r > 0 && gcToGtRatio > 0 ? Math.log(1 + gcToGtRatio) / Math.log(1 + r) : null;

  const gtUptimePct =
    item.total_enemies > 0 && item.gt_kills > 0
      ? Math.min(100, (item.gt_kills / item.total_enemies) * 100)
      : null;

  let estActivations: number | null = null;
  if (effectiveDurationSec > 0 && gameTimeSec > 0) {
    const uptimeFactor = gtUptimePct !== null ? gtUptimePct / 100 : 1;
    estActivations = (gameTimeSec * uptimeFactor) / effectiveDurationSec;
  }

  const avgCoinsPerActivation =
    estActivations && estActivations > 0 && item.golden_combo_coins > 0
      ? item.golden_combo_coins / estActivations
      : null;

  const bestToAvgRatio =
    avgCoinsPerActivation && avgCoinsPerActivation > 0 && item.best_golden_combo_coins > 0
      ? item.best_golden_combo_coins / avgCoinsPerActivation
      : null;

  const simpleAvgCombo =
    estActivations && estActivations > 0 && item.gt_kills > 0
      ? item.gt_kills / estActivations
      : null;

  const enemiesPerGameHour =
    gameTimeHours > 0 && item.total_enemies > 0
      ? item.total_enemies / gameTimeHours
      : null;

  return {
    raw: item,
    normalizedTier,
    gameTimeSec,
    gameTimeHours,
    realTimeSec,
    gcSharePct,
    gcToGtRatio,
    nEff,
    gtUptimePct,
    estActivations,
    avgCoinsPerActivation,
    bestToAvgRatio,
    simpleAvgCombo,
    enemiesPerGameHour,
  };
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function meanOrNull(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!valid.length) return null;
  return mean(valid);
}

/**
 * 필터링된 골타플 기록 집합의 핵심 KPI 요약을 집계합니다.
 */
export function summarizeGtPlusRuns(runs: GtPlusRunAnalysis[]): GtPlusSummaryStats {
  if (!runs.length) {
    return {
      runCount: 0,
      avgWave: 0,
      maxWave: 0,
      avgCoins: 0,
      avgCph: 0,
      maxCph: 0,
      avgGcCoins: 0,
      maxGcCoins: 0,
      avgGcSharePct: 0,
      avgGcToGtRatio: 0,
      avgNEff: null,
      maxNEff: null,
      avgSimpleCombo: null,
      avgMaxCombo: 0,
      peakMaxCombo: 0,
      avgEstActivations: null,
      avgCoinsPerActivation: null,
      avgBestComboCoins: 0,
      peakBestComboCoins: 0,
      avgBestToAvgRatio: null,
      avgGtUptimePct: null,
      avgEnemiesPerGameHour: null,
    };
  }

  const waves = runs.map((r) => r.raw.wave);
  const coins = runs.map((r) => r.raw.coin_earned);
  const cphs = runs.map((r) => r.raw.coins_per_hour);
  const gcCoinsList = runs.map((r) => r.raw.golden_combo_coins).filter((v) => v > 0);
  const gcShareList = runs.map((r) => r.gcSharePct).filter((v) => v > 0);
  const gcGtList = runs.map((r) => r.gcToGtRatio).filter((v) => v > 0);
  const nEffList = runs.map((r) => r.nEff).filter((v): v is number => v !== null);
  const maxCombos = runs.map((r) => r.raw.max_golden_combo).filter((v) => v > 0);
  const bestCoins = runs.map((r) => r.raw.best_golden_combo_coins).filter((v) => v > 0);

  return {
    runCount: runs.length,
    avgWave: mean(waves),
    maxWave: Math.max(...waves, 0),
    avgCoins: mean(coins),
    avgCph: mean(cphs),
    maxCph: Math.max(...cphs, 0),
    avgGcCoins: mean(gcCoinsList),
    maxGcCoins: gcCoinsList.length ? Math.max(...gcCoinsList) : 0,
    avgGcSharePct: mean(gcShareList),
    avgGcToGtRatio: mean(gcGtList),
    avgNEff: nEffList.length ? mean(nEffList) : null,
    maxNEff: nEffList.length ? Math.max(...nEffList) : null,
    avgSimpleCombo: meanOrNull(runs.map((r) => r.simpleAvgCombo)),
    avgMaxCombo: mean(maxCombos),
    peakMaxCombo: maxCombos.length ? Math.max(...maxCombos) : 0,
    avgEstActivations: meanOrNull(runs.map((r) => r.estActivations)),
    avgCoinsPerActivation: meanOrNull(runs.map((r) => r.avgCoinsPerActivation)),
    avgBestComboCoins: mean(bestCoins),
    peakBestComboCoins: bestCoins.length ? Math.max(...bestCoins) : 0,
    avgBestToAvgRatio: meanOrNull(runs.map((r) => r.bestToAvgRatio)),
    avgGtUptimePct: meanOrNull(runs.map((r) => r.gtUptimePct)),
    avgEnemiesPerGameHour: meanOrNull(runs.map((r) => r.enemiesPerGameHour)),
  };
}
