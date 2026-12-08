/**
 * 파일명: thetower/front/src/utils/damageSlider/analyze.ts
 * 용도: 뎀슬(Damage Slider) 판별 지표 계산, 그룹 집계 및 골타플 시뮬레이션 메인 엔진
 */
import type { GtPlusRunAnalysis } from '../gtPlusAnalysis';
import {
  estimateWaveSlope,
  extractCurrentSpecEpoch,
  mean,
  meanOrNull,
  parseDamageSliderFromNotes,
} from './resolver';
import { buildDamageSliderRecommendation } from './recommend';
import type {
  DamageSliderAnalysisResult,
  DamageSliderGroupStats,
  DamageSliderRunMetrics,
  ResolvedSliderInfo,
} from './types';

function computeSimulatedNoSkipCph(
  waveAdjNoSkipCph: number,
  avgGtCph: number,
  avgGcCph: number,
  avgNEff: number | null,
  simBonusPct: number
): number {
  if (avgNEff === null || avgGtCph <= 0 || simBonusPct <= 0) {
    return waveAdjNoSkipCph;
  }
  const rSim = simBonusPct / 100;
  const simGcCph = avgGtCph * (Math.pow(1 + rSim, avgNEff) - 1);
  const nonGcNoSkip = Math.max(0, waveAdjNoSkipCph - avgGcCph);
  return nonGcNoSkip + simGcCph;
}

function buildRunMetrics(
  gtRun: GtPlusRunAnalysis,
  sliderMap: Map<string, ResolvedSliderInfo>
): DamageSliderRunMetrics {
  const { raw } = gtRun;
  const parsedFallback = parseDamageSliderFromNotes(raw.notes);
  const resolved = sliderMap.get(raw.battle_date) || {
    slider: parsedFallback,
    source: parsedFallback !== null ? 'explicit' : 'unassigned',
  };

  const rtHours = gtRun.realTimeSec / 3600;
  const skipCoins = raw.wave_skip_coins || 0;
  const noSkipCoins = Math.max(0, raw.coin_earned - skipCoins);
  const noSkipCph = rtHours > 0 ? noSkipCoins / rtHours : 0;
  const gtCph =
    rtHours > 0 && raw.golden_tower_coins > 0 ? raw.golden_tower_coins / rtHours : 0;
  const gcCph =
    rtHours > 0 && raw.golden_combo_coins > 0 ? raw.golden_combo_coins / rtHours : 0;
  const orbCph =
    rtHours > 0 && (raw.orb_coins || 0) > 0 ? (raw.orb_coins || 0) / rtHours : 0;

  const totEn = raw.total_enemies || 0;
  const pct = (v?: number) =>
    totEn > 0 && v && v > 0 ? Math.min(100, (v / totEn) * 100) : null;

  const orbActivePct = pct(raw.orb_active);
  const bhActivePct = pct(raw.bh_active);

  return {
    gtRun,
    slider: resolved.slider,
    sliderSource: resolved.source,
    realTimeHours: rtHours,
    noSkipCph,
    gtCph,
    gcCph,
    orbCph,
    cellsPerHour: raw.cells_per_hour || 0,
    orbKillPct: pct(raw.orb_kills),
    clKillPct: pct(raw.cl_kills),
    orbActivePct,
    bhActivePct,
    dwActivePct: pct(raw.dw_active),
    gbActivePct: pct(raw.gb_active),
    orbMissPct: orbActivePct !== null ? Math.max(0, 100 - orbActivePct) : null,
    bhMissPct: bhActivePct !== null ? Math.max(0, 100 - bhActivePct) : null,
    cpwPerWave:
      raw.wave > 0 && (raw.coin_per_wave || 0) > 0
        ? (raw.coin_per_wave || 0) / raw.wave
        : null,
  };
}

/**
 * 골타플 분석 판 목록 + 뎀슬 상속 맵을 결합하여 뎀슬 종합 분석 & 자동 추천 결과를 생성합니다.
 */
export function analyzeDamageSliders(
  filteredGtRuns: GtPlusRunAnalysis[],
  sliderMap: Map<string, ResolvedSliderInfo>,
  currentBonusPct: number,
  simBonusPct: number,
  onlyCurrentEpoch: boolean
): DamageSliderAnalysisResult {
  const allMetrics = filteredGtRuns.map((gtRun) => buildRunMetrics(gtRun, sliderMap));
  const epochRuns = extractCurrentSpecEpoch(allMetrics);
  const hasSpecShiftInFilter = epochRuns.length < allMetrics.length;
  const activeRuns = onlyCurrentEpoch ? epochRuns : allMetrics;

  const refWave = activeRuns.length
    ? mean(activeRuns.map((r) => r.gtRun.raw.wave))
    : 0;
  const waveSlope = estimateWaveSlope(activeRuns);

  const bucketMap = new Map<number, DamageSliderRunMetrics[]>();
  let unassignedCount = 0;

  for (const r of activeRuns) {
    if (r.slider === null) {
      unassignedCount += 1;
      continue;
    }
    const list = bucketMap.get(r.slider) || [];
    list.push(r);
    bucketMap.set(r.slider, list);
  }

  const rBase = currentBonusPct / 100;
  const rawGroups: DamageSliderGroupStats[] = Array.from(bucketMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([slider, list]) => {
      const avgWave = mean(list.map((r) => r.gtRun.raw.wave));
      const avgCph = mean(list.map((r) => r.gtRun.raw.coins_per_hour));
      const avgNoSkipCph = mean(list.map((r) => r.noSkipCph));
      const waveAdjNoSkipCph = avgNoSkipCph + (refWave - avgWave) * waveSlope;

      const avgGtCph = mean(list.map((r) => r.gtCph));
      const avgGcCph = mean(list.map((r) => r.gcCph));
      const avgCellsPerHour = mean(list.map((r) => r.cellsPerHour));
      const avgGcToGtRatio = mean(list.map((r) => r.gtRun.gcToGtRatio));

      const realNEffs = list.map((r) =>
        rBase > 0 && r.gtRun.gcToGtRatio > 0
          ? Math.log(1 + r.gtRun.gcToGtRatio) / Math.log(1 + rBase)
          : r.gtRun.nEff
      );
      const avgNEff = meanOrNull(realNEffs);

      const simNoSkipCph = computeSimulatedNoSkipCph(
        waveAdjNoSkipCph,
        avgGtCph,
        avgGcCph,
        avgNEff,
        simBonusPct > 0 ? simBonusPct : currentBonusPct
      );

      return {
        slider,
        runCount: list.length,
        explicitCount: list.filter((r) => r.sliderSource === 'explicit').length,
        inheritedCount: list.filter((r) => r.sliderSource === 'inherited').length,
        avgWave,
        avgCph,
        avgNoSkipCph,
        waveAdjNoSkipCph,
        avgGtCph,
        avgGcCph,
        avgCellsPerHour,
        avgOrbKillPct: meanOrNull(list.map((r) => r.orbKillPct)),
        avgClKillPct: meanOrNull(list.map((r) => r.clKillPct)),
        avgOrbActivePct: meanOrNull(list.map((r) => r.orbActivePct)),
        avgBhActivePct: meanOrNull(list.map((r) => r.bhActivePct)),
        avgDwActivePct: meanOrNull(list.map((r) => r.dwActivePct)),
        avgGbActivePct: meanOrNull(list.map((r) => r.gbActivePct)),
        avgOrbMissPct: meanOrNull(list.map((r) => r.orbMissPct)),
        avgGcToGtRatio,
        avgNEff,
        avgEnemiesPerGameHour: meanOrNull(list.map((r) => r.gtRun.enemiesPerGameHour)),
        deltaVsBaselinePct: 0,
        simNoSkipCph,
        simDeltaVsBestPct: 0,
      };
    });

  const currentSlider = activeRuns.length ? activeRuns[0].slider : null;
  const baselineGroup =
    rawGroups.find((g) => g.slider === 0) ||
    rawGroups.find((g) => g.slider === currentSlider) ||
    rawGroups[0];
  const bestSimVal = rawGroups.reduce((m, g) => Math.max(m, g.simNoSkipCph), 0);

  const groups = rawGroups.map((g) => ({
    ...g,
    deltaVsBaselinePct:
      baselineGroup && baselineGroup.waveAdjNoSkipCph > 0
        ? ((g.waveAdjNoSkipCph - baselineGroup.waveAdjNoSkipCph) /
            baselineGroup.waveAdjNoSkipCph) *
          100
        : 0,
    simDeltaVsBestPct:
      bestSimVal > 0 ? ((g.simNoSkipCph - bestSimVal) / bestSimVal) * 100 : 0,
  }));

  const recommendation = buildDamageSliderRecommendation({
    activeRuns,
    groups,
    currentSlider,
    currentBonusPct,
    hasSpecShiftInFilter,
    currentEpochRunCount: epochRuns.length,
  });

  return {
    runs: allMetrics,
    epochRuns,
    groups,
    unassignedCount,
    refWave,
    waveSlopePer100W: waveSlope * 100,
    recommendation,
  };
}
