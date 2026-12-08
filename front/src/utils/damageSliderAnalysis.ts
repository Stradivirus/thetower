/**
 * 파일명: thetower/front/src/utils/damageSliderAnalysis.ts
 * 용도: 뎀슬(Damage Slider 0~35) + 골타플(GT+) 통합 분석, 자동 추천 및 레벨 시뮬레이션 엔진
 */
import type { GtPlusAnalysisItem } from '../types/report';
import {
  GT_PLUS_VALUES,
  normalizeTierLabel,
  type GtPlusRunAnalysis,
} from './gtPlusAnalysis';

export type SliderSource = 'explicit' | 'inherited' | 'unassigned';

export interface ResolvedSliderInfo {
  slider: number | null;
  source: SliderSource;
}

export interface DamageSliderRunMetrics {
  gtRun: GtPlusRunAnalysis;
  slider: number | null;
  sliderSource: SliderSource;
  realTimeHours: number;
  noSkipCph: number;
  gtCph: number;
  gcCph: number;
  orbCph: number;
  cellsPerHour: number;
  orbKillPct: number | null;
  clKillPct: number | null;
  orbActivePct: number | null;
  bhActivePct: number | null;
  dwActivePct: number | null;
  gbActivePct: number | null;
  orbMissPct: number | null;
  bhMissPct: number | null;
  cpwPerWave: number | null;
}

export interface DamageSliderGroupStats {
  slider: number;
  runCount: number;
  explicitCount: number;
  inheritedCount: number;
  avgWave: number;
  avgCph: number;
  avgNoSkipCph: number;
  waveAdjNoSkipCph: number;
  avgGtCph: number;
  avgGcCph: number;
  avgCellsPerHour: number;
  avgOrbKillPct: number | null;
  avgClKillPct: number | null;
  avgOrbActivePct: number | null;
  avgBhActivePct: number | null;
  avgDwActivePct: number | null;
  avgGbActivePct: number | null;
  avgOrbMissPct: number | null;
  avgGcToGtRatio: number;
  avgNEff: number | null;
  avgEnemiesPerGameHour: number | null;
  /** 기준 그룹 대비 보정 NoSkp CPH 증감률 (%) */
  deltaVsBaselinePct: number;
  /** 시뮬레이션 골타플 레벨 기준 예상 NoSkp CPH */
  simNoSkipCph: number;
  /** 시뮬레이션 기준 최고 그룹 대비 증감률 (%) */
  simDeltaVsBestPct: number;
}

export type RecommendationMode = 'compare' | 'diagnose' | 'empty';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface DamageSliderRecommendation {
  mode: RecommendationMode;
  recommendedSlider: number | null;
  currentSlider: number | null;
  confidence: ConfidenceLevel;
  headline: string;
  subline: string;
  reasons: string[];
  /** 현재 골타플 레벨에서 배율 +2% / +3% 상승 시 허용되는 최대 N_eff 하락치 */
  breakEvenDeltaNEff2Pct: number | null;
  breakEvenDeltaNEff3Pct: number | null;
  /** 시뮬레이션 레벨에서 최적 뎀슬이 현재와 달라지는지 여부 */
  simBestSlider: number | null;
  simChanged: boolean;
  /** 분석 대상에 스펙 급변(코인 배율/골타플 변경)이 감지되었는지 */
  hasSpecShiftInFilter: boolean;
  /** 현재 스펙 구간 판수 */
  currentEpochRunCount: number;
}

export interface DamageSliderAnalysisResult {
  runs: DamageSliderRunMetrics[];
  epochRuns: DamageSliderRunMetrics[];
  groups: DamageSliderGroupStats[];
  unassignedCount: number;
  refWave: number;
  waveSlopePer100W: number;
  recommendation: DamageSliderRecommendation;
  /** 골타플 다음 레벨들(현재~최대 +4렙)별 최적 뎀슬 예측 */
  gtLevelForecasts: Array<{
    plusLevel: number;
    bonusPct: number;
    bestSlider: number;
    bestSimNoSkipCph: number;
    runnerUpSlider: number | null;
    marginPct: number;
  }>;
}

/**
 * 메모 문자열에서 뎀슬 값(0~35)을 추출합니다.
 * 예: "뎀슬 19", "뎀슬19", "뎀슬 -19", "DS 18", "SL 20", "Damage Slider 15"
 */
export function parseDamageSliderFromNotes(notes?: string | null): number | null {
  if (!notes) return null;
  const text = notes.trim();
  if (!text) return null;

  const krMatch = text.match(/뎀슬\s*[-:]?\s*(\d{1,2})/);
  if (krMatch) {
    const val = parseInt(krMatch[1], 10);
    if (val >= 0 && val <= 35) return val;
  }

  const enMatch = text.match(/\b(?:damage\s*slider|ds|sl)\s*[-:]?\s*(\d{1,2})\b/i);
  if (enMatch) {
    const val = parseInt(enMatch[1], 10);
    if (val >= 0 && val <= 35) return val;
  }

  return null;
}

/**
 * 전체 전투 기록(필터링 전)을 티어별 시간순(과거 -> 최신)으로 순회하여
 * 미기록 판에 직전 입력된 뎀슬 값을 자동 상속(Carry-Forward)합니다.
 */
export function buildCarryForwardSliderMap(
  allItems: GtPlusAnalysisItem[]
): Map<string, ResolvedSliderInfo> {
  const result = new Map<string, ResolvedSliderInfo>();

  // 티어별로 분리하여 다른 티어 테스트 메모가 주력 파밍 티어에 섞이지 않도록 처리
  const byTier = new Map<string, GtPlusAnalysisItem[]>();
  for (const item of allItems) {
    if (item.is_tournament) continue;
    const tierKey = normalizeTierLabel(item.tier);
    const list = byTier.get(tierKey) || [];
    list.push(item);
    byTier.set(tierKey, list);
  }

  for (const list of byTier.values()) {
    const asc = [...list].sort(
      (a, b) => new Date(a.battle_date).getTime() - new Date(b.battle_date).getTime()
    );
    let lastSlider: number | null = null;
    for (const item of asc) {
      const explicit = parseDamageSliderFromNotes(item.notes);
      if (explicit !== null) {
        lastSlider = explicit;
        result.set(item.battle_date, { slider: explicit, source: 'explicit' });
      } else if (lastSlider !== null) {
        result.set(item.battle_date, { slider: lastSlider, source: 'inherited' });
      } else {
        result.set(item.battle_date, { slider: null, source: 'unassigned' });
      }
    }
  }

  return result;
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
 * 최신 판 기준으로 코인 배율(cpwPerWave) 및 골타플 비율(gcToGtRatio)이
 * 유사한 최근 동일 스펙 구간만 자동 분리합니다.
 */
function extractCurrentSpecEpoch(
  runsNewestFirst: DamageSliderRunMetrics[]
): DamageSliderRunMetrics[] {
  if (runsNewestFirst.length <= 2) return runsNewestFirst;

  // 최신 3판(가능한 범위)의 중앙값을 기준선으로 설정
  const head = runsNewestFirst.slice(0, Math.min(3, runsNewestFirst.length));
  const headCpw = head
    .map((r) => r.cpwPerWave)
    .filter((v): v is number => v !== null && v > 0);
  const headGcGt = head
    .map((r) => r.gtRun.gcToGtRatio)
    .filter((v) => v > 0);

  const refCpw = headCpw.length ? mean(headCpw) : null;
  const refGcGt = headGcGt.length ? mean(headGcGt) : null;

  const epoch: DamageSliderRunMetrics[] = [];
  for (const run of runsNewestFirst) {
    let broken = false;

    if (refCpw !== null && run.cpwPerWave !== null && run.cpwPerWave > 0) {
      const ratio = run.cpwPerWave / refCpw;
      if (ratio < 0.85 || ratio > 1.15) broken = true;
    }

    if (refGcGt !== null && run.gtRun.gcToGtRatio > 0) {
      const ratio = run.gtRun.gcToGtRatio / refGcGt;
      if (ratio < 0.85 || ratio > 1.15) broken = true;
    }

    if (broken && epoch.length >= 2) {
      break;
    }
    epoch.push(run);
  }

  return epoch;
}

/**
 * 필터링된 판들로부터 웨이브당 NoSkp CPH 기울기(선형 회귀)를 추정합니다.
 * - 노이즈에 의한 비현실적 기울기를 막기 위해 [0, 기준 NoSkp의 4%/100W] 범위로 클램프
 */
function estimateWaveSlope(runs: DamageSliderRunMetrics[]): number {
  const valid = runs.filter((r) => r.noSkipCph > 0 && r.gtRun.raw.wave > 0);
  if (valid.length < 4) return 0;

  const avgW = mean(valid.map((r) => r.gtRun.raw.wave));
  const avgY = mean(valid.map((r) => r.noSkipCph));

  let cov = 0;
  let varW = 0;
  for (const r of valid) {
    const dw = r.gtRun.raw.wave - avgW;
    cov += dw * (r.noSkipCph - avgY);
    varW += dw * dw;
  }
  if (varW < 10000) return 0;

  const rawSlope = cov / varW; // per 1 wave
  const maxSlope = (avgY * 0.04) / 100; // max +4% per +100W
  return Math.max(0, Math.min(rawSlope, maxSlope));
}

/**
 * 주어진 골타플 보너스 %(r_sim)에서의 예상 NoSkp CPH를 계산합니다.
 * - 현재 실측된 (waveAdjNoSkipCph, avgGtCph, avgGcCph, avgNEff)를 유지한 채
 *   골든 콤보 복리 항만 r_sim으로 재계산합니다.
 */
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

/**
 * 골타플 분석 판 목록 + 뎀슬 상속 맵을 결합하여 뎀슬 종합 분석 & 자동 추천 결과를 생성합니다.
 */
export function analyzeDamageSliders(
  filteredGtRuns: GtPlusRunAnalysis[],
  sliderMap: Map<string, ResolvedSliderInfo>,
  currentBonusPct: number,
  simBonusPct: number,
  currentPlusLevel: number | null,
  onlyCurrentEpoch: boolean
): DamageSliderAnalysisResult {
  const allMetrics: DamageSliderRunMetrics[] = filteredGtRuns.map((gtRun) => {
    const { raw } = gtRun;
    const resolved = sliderMap.get(raw.battle_date) || {
      slider: parseDamageSliderFromNotes(raw.notes),
      source: parseDamageSliderFromNotes(raw.notes) !== null ? 'explicit' : 'unassigned',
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
    const pct = (v?: number) => (totEn > 0 && v && v > 0 ? Math.min(100, (v / totEn) * 100) : null);

    const orbKillPct = pct(raw.orb_kills);
    const clKillPct = pct(raw.cl_kills);
    const orbActivePct = pct(raw.orb_active);
    const bhActivePct = pct(raw.bh_active);
    const dwActivePct = pct(raw.dw_active);
    const gbActivePct = pct(raw.gb_active);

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
      orbKillPct,
      clKillPct,
      orbActivePct,
      bhActivePct,
      dwActivePct,
      gbActivePct,
      orbMissPct: orbActivePct !== null ? Math.max(0, 100 - orbActivePct) : null,
      bhMissPct: bhActivePct !== null ? Math.max(0, 100 - bhActivePct) : null,
      cpwPerWave:
        raw.wave > 0 && (raw.coin_per_wave || 0) > 0
          ? (raw.coin_per_wave || 0) / raw.wave
          : null,
    };
  });

  const epochRuns = extractCurrentSpecEpoch(allMetrics);
  const hasSpecShiftInFilter = epochRuns.length < allMetrics.length;
  const activeRuns = onlyCurrentEpoch ? epochRuns : allMetrics;

  const refWave = activeRuns.length
    ? mean(activeRuns.map((r) => r.gtRun.raw.wave))
    : 0;
  const waveSlope = estimateWaveSlope(activeRuns);

  // 뎀슬별 그룹화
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
      // 시뮬레이션 시 overridePlusLevel에 의해 왜곡되지 않도록 실제 스펙(currentBonusPct) 기준으로 N_eff 산출
      const rBase = currentBonusPct / 100;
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

  // 기준 그룹(0이 있으면 0, 없으면 최신 판 뎀슬) 대비 증감률 계산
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

  // 손익분기 ΔN_eff 계산 (현재 골타플 보너스 r 기준)
  const rCur = currentBonusPct / 100;
  const avgNoSkipAll = mean(activeRuns.map((r) => r.noSkipCph));
  const avgGtPlusGcAll = mean(activeRuns.map((r) => r.gtCph + r.gcCph));
  const gcWeight = avgNoSkipAll > 0 ? Math.min(1, Math.max(0.2, avgGtPlusGcAll / avgNoSkipAll)) : 1;
  const breakEven = (gain: number) =>
    rCur > 0 ? Math.log(1 + gain) / (Math.log(1 + rCur) * gcWeight) : null;
  const breakEvenDeltaNEff2Pct = breakEven(0.02);
  const breakEvenDeltaNEff3Pct = breakEven(0.03);

  // 골타플 다음 레벨 예측 (현재 레벨 ~ +4레벨)
  const gtLevelForecasts: DamageSliderAnalysisResult['gtLevelForecasts'] = [];
  if (groups.length >= 2 && currentPlusLevel !== null) {
    const startLv = Math.max(0, currentPlusLevel);
    const endLv = Math.min(GT_PLUS_VALUES.length - 1, startLv + 4);
    for (let lv = startLv; lv <= endLv; lv++) {
      const bPct = GT_PLUS_VALUES[lv];
      const ranked = groups
        .map((g) => ({
          slider: g.slider,
          val: computeSimulatedNoSkipCph(
            g.waveAdjNoSkipCph,
            g.avgGtCph,
            g.avgGcCph,
            g.avgNEff,
            bPct
          ),
        }))
        .sort((a, b) => b.val - a.val);

      const top = ranked[0];
      const second = ranked[1] || null;
      const marginPct =
        second && second.val > 0 ? ((top.val - second.val) / second.val) * 100 : 0;

      gtLevelForecasts.push({
        plusLevel: lv,
        bonusPct: bPct,
        bestSlider: top.slider,
        bestSimNoSkipCph: top.val,
        runnerUpSlider: second ? second.slider : null,
        marginPct,
      });
    }
  }

  // 자동 추천 생성
  let recommendation: DamageSliderRecommendation;

  if (activeRuns.length === 0) {
    recommendation = {
      mode: 'empty',
      recommendedSlider: null,
      currentSlider: null,
      confidence: 'low',
      headline: '분석할 파밍 기록이 부족합니다',
      subline: '필터 조건을 넓히거나 V2 파밍 리포트를 등록해 주세요.',
      reasons: [],
      breakEvenDeltaNEff2Pct,
      breakEvenDeltaNEff3Pct,
      simBestSlider: null,
      simChanged: false,
      hasSpecShiftInFilter,
      currentEpochRunCount: epochRuns.length,
    };
  } else if (groups.length >= 2) {
    // 모드 A: 실측 A/B 비교 기반 최적 뎀슬 자동 확정
    const rankedCurrent = [...groups].sort(
      (a, b) => b.waveAdjNoSkipCph - a.waveAdjNoSkipCph
    );
    const rankedSim = [...groups].sort((a, b) => b.simNoSkipCph - a.simNoSkipCph);
    const best = rankedCurrent[0];
    const second = rankedCurrent[1];
    const simBest = rankedSim[0];

    const diffPct =
      second.waveAdjNoSkipCph > 0
        ? ((best.waveAdjNoSkipCph - second.waveAdjNoSkipCph) / second.waveAdjNoSkipCph) *
          100
        : 0;
    const minSample = Math.min(best.runCount, second.runCount);
    const confidence: ConfidenceLevel =
      minSample >= 3 && diffPct >= 1.5
        ? 'high'
        : minSample >= 2 || diffPct >= 1.0
        ? 'medium'
        : 'low';

    const reasons: string[] = [];
    reasons.push(
      `스킵 RNG·웨이브 보정 순수 CPH 기준 2위(뎀슬 ${second.slider}) 대비 +${diffPct.toFixed(1)}% 우세`
    );
    if (best.avgOrbActivePct !== null && second.avgOrbActivePct !== null) {
      const orbDiff = best.avgOrbActivePct - second.avgOrbActivePct;
      if (Math.abs(orbDiff) >= 0.3) {
        reasons.push(
          `오브 활성 처치율 ${best.avgOrbActivePct.toFixed(1)}% (${orbDiff >= 0 ? '+' : ''}${orbDiff.toFixed(1)}%p)`
        );
      }
    }
    if (best.avgNEff !== null && second.avgNEff !== null) {
      const nDiff = best.avgNEff - second.avgNEff;
      reasons.push(
        `골타플 실효 콤보 N_eff ${best.avgNEff.toFixed(1)} (${nDiff >= 0 ? '+' : ''}${nDiff.toFixed(1)})`
      );
    }
    if (best.avgCellsPerHour > 0 && second.avgCellsPerHour > 0) {
      const cellDiffPct =
        ((best.avgCellsPerHour - second.avgCellsPerHour) / second.avgCellsPerHour) * 100;
      if (Math.abs(cellDiffPct) >= 0.5) {
        reasons.push(
          `시간당 셀 ${cellDiffPct >= 0 ? '+' : ''}${cellDiffPct.toFixed(1)}% 변화`
        );
      }
    }

    const simChanged = simBest.slider !== best.slider;

    recommendation = {
      mode: 'compare',
      recommendedSlider: best.slider,
      currentSlider,
      confidence,
      headline: `추천 뎀슬: ${best.slider}`,
      subline:
        currentSlider === best.slider
          ? `현재 사용 중인 뎀슬 ${currentSlider}이(가) 비교 구간 내 최고 효율입니다.`
          : `현재(뎀슬 ${currentSlider ?? '미지정'}) 대비 뎀슬 ${best.slider}이(가) 실질 수익이 더 높습니다.`,
      reasons,
      breakEvenDeltaNEff2Pct,
      breakEvenDeltaNEff3Pct,
      simBestSlider: simBest.slider,
      simChanged,
      hasSpecShiftInFilter,
      currentEpochRunCount: epochRuns.length,
    };
  } else {
    // 모드 B: 단일 뎀슬(또는 미기록) 진단 & 다음 테스트 수치 제안
    const single = groups[0] || null;
    const avgOrbMiss = single
      ? single.avgOrbMissPct
      : meanOrNull(activeRuns.map((r) => r.orbMissPct));
    const avgClKill = single
      ? single.avgClKillPct
      : meanOrNull(activeRuns.map((r) => r.clKillPct));
    const avgOrbKill = single
      ? single.avgOrbKillPct
      : meanOrNull(activeRuns.map((r) => r.orbKillPct));

    const cur = single ? single.slider : null;
    let nextTestSlider: number | null = null;
    let headline = '뎀슬 비교 테스트를 시작해 보세요';
    let subline =
      '리포트 입력 시 뎀슬을 바꾼 첫 판에만 메모 버튼으로 기록하면 이후 판은 자동 유지됩니다.';
    const reasons: string[] = [];

    if (avgOrbMiss !== null && avgClKill !== null) {
      reasons.push(
        `현재 선킬 누수: 오브 미적중 ${avgOrbMiss.toFixed(1)}% · CL 처치 비중 ${avgClKill.toFixed(1)}%`
      );
    }
    if (avgOrbKill !== null) {
      reasons.push(`현재 오브 처치 비중 ${avgOrbKill.toFixed(1)}%`);
    }

    if (cur === null) {
      nextTestSlider = avgClKill !== null && avgClKill >= 30 ? 19 : 0;
      headline = '기준선(뎀슬 0) 또는 뎀슬 19 테스트 권장';
      subline =
        '아직 뎀슬 메모가 없습니다. 현재 세팅을 1회 기록한 뒤 비교 테스트를 진행해 보세요.';
    } else if (cur === 0) {
      if (avgClKill !== null && avgClKill >= 30) {
        nextTestSlider = 19;
        headline = '뎀슬 19 테스트 추천 (2~3판)';
        subline =
          '깡딜(CL) 킬 비중이 높아 오브/블랙홀 밖 선킬 누수가 발생 중입니다. 뎀슬 19로 비교해 보세요.';
      } else {
        nextTestSlider = 18;
        headline = '뎀슬 18 테스트 추천 (2~3판)';
        subline =
          '현재 뎀슬 0 단일 구간만 집계되었습니다. 소폭 낮춘 뎀슬 18과 실질 CPH를 비교해 보세요.';
      }
    } else if (avgClKill !== null && avgClKill >= 30 && cur < 22) {
      nextTestSlider = Math.min(35, cur + 1);
      headline = `뎀슬 ${nextTestSlider} 상향 테스트 추천 (2~3판)`;
      subline = `현재 뎀슬 ${cur}에서도 CL 선킬 비중이 ${avgClKill.toFixed(1)}%로 높은 편입니다.`;
    } else if (cur >= 20 && avgClKill !== null && avgClKill < 26) {
      nextTestSlider = Math.max(0, cur - 1);
      headline = `뎀슬 ${nextTestSlider} 대조 테스트 추천 (2~3판)`;
      subline = `현재 뎀슬 ${cur}에서 오브 집중도가 매우 높습니다. 1단계 낮춘 ${nextTestSlider}과 골타플 N_eff를 비교해 보세요.`;
    } else {
      nextTestSlider = cur === 19 ? 20 : 19;
      headline = `뎀슬 ${nextTestSlider} 대조 테스트 추천 (2~3판)`;
      subline = `현재 뎀슬 ${cur} 기록만 존재합니다. 인접 수치(${nextTestSlider})와 비교하면 최적점을 확정할 수 있습니다.`;
    }

    if (breakEvenDeltaNEff2Pct !== null) {
      reasons.push(
        `현재 골타플(${currentBonusPct.toFixed(2)}%) 기준, 배율 수익 +2% 상승 시 N_eff 하락이 ${breakEvenDeltaNEff2Pct.toFixed(1)} 이내면 이득`
      );
    }

    recommendation = {
      mode: 'diagnose',
      recommendedSlider: nextTestSlider,
      currentSlider: cur,
      confidence: 'low',
      headline,
      subline,
      reasons,
      breakEvenDeltaNEff2Pct,
      breakEvenDeltaNEff3Pct,
      simBestSlider: null,
      simChanged: false,
      hasSpecShiftInFilter,
      currentEpochRunCount: epochRuns.length,
    };
  }

  return {
    runs: allMetrics,
    epochRuns,
    groups,
    unassignedCount,
    refWave,
    waveSlopePer100W: waveSlope * 100,
    recommendation,
    gtLevelForecasts,
  };
}
