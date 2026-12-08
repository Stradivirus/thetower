/**
 * 파일명: thetower/front/src/utils/gtPlus/analyze.ts
 * 용도: 골타플(Golden Tower+) 판별 복리 역산(N_eff) 및 구간 KPI 집계 로직
 */
import type { GtPlusAnalysisItem } from '../../types/report';
import { normalizeTierLabel, parseGameTimeToSeconds } from './spec';
import type { GtPlusRunAnalysis, GtPlusSummaryStats } from './types';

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
