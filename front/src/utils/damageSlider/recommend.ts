/**
 * 파일명: thetower/front/src/utils/damageSlider/recommend.ts
 * 용도: 뎀슬 실측 A/B 자동 추천 및 단일 구간 테스트 방향 진단 로직
 */
import { mean, meanOrNull } from './resolver';
import type {
  ConfidenceLevel,
  DamageSliderGroupStats,
  DamageSliderRecommendation,
  DamageSliderRunMetrics,
} from './types';

interface RecommendationInput {
  activeRuns: DamageSliderRunMetrics[];
  groups: DamageSliderGroupStats[];
  currentSlider: number | null;
  currentBonusPct: number;
  hasSpecShiftInFilter: boolean;
  currentEpochRunCount: number;
}

/**
 * 현재 골타플 보너스 %(r) 기준 배율 이득(+2%, +3%)에 대응하는 손익분기 ΔN_eff 계산
 */
function calcBreakEvenDeltas(
  activeRuns: DamageSliderRunMetrics[],
  currentBonusPct: number
): { delta2Pct: number | null; delta3Pct: number | null } {
  const rCur = currentBonusPct / 100;
  if (rCur <= 0) return { delta2Pct: null, delta3Pct: null };

  const avgNoSkipAll = mean(activeRuns.map((r) => r.noSkipCph));
  const avgGtPlusGcAll = mean(activeRuns.map((r) => r.gtCph + r.gcCph));
  const gcWeight =
    avgNoSkipAll > 0 ? Math.min(1, Math.max(0.2, avgGtPlusGcAll / avgNoSkipAll)) : 1;

  const denom = Math.log(1 + rCur) * gcWeight;
  return {
    delta2Pct: Math.log(1.02) / denom,
    delta3Pct: Math.log(1.03) / denom,
  };
}

/**
 * 뎀슬별 그룹 집계 결과를 바탕으로 자동 추천 또는 테스트 방향 진단 결과를 생성합니다.
 */
export function buildDamageSliderRecommendation({
  activeRuns,
  groups,
  currentSlider,
  currentBonusPct,
  hasSpecShiftInFilter,
  currentEpochRunCount,
}: RecommendationInput): DamageSliderRecommendation {
  const { delta2Pct, delta3Pct } = calcBreakEvenDeltas(activeRuns, currentBonusPct);

  if (activeRuns.length === 0) {
    return {
      mode: 'empty',
      recommendedSlider: null,
      currentSlider: null,
      confidence: 'low',
      headline: '분석할 파밍 기록이 부족합니다',
      subline: '필터 조건을 넓히거나 V2 파밍 리포트를 등록해 주세요.',
      reasons: [],
      breakEvenDeltaNEff2Pct: delta2Pct,
      breakEvenDeltaNEff3Pct: delta3Pct,
      simBestSlider: null,
      simChanged: false,
      hasSpecShiftInFilter,
      currentEpochRunCount,
    };
  }

  // 모드 A: 실측 A/B 비교 기반 최적 뎀슬 자동 확정
  if (groups.length >= 2) {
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

    const reasons: string[] = [
      `스킵 RNG·웨이브 보정 순수 CPH 기준 2위(뎀슬 ${second.slider}) 대비 +${diffPct.toFixed(1)}% 우세`,
    ];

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

    return {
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
      breakEvenDeltaNEff2Pct: delta2Pct,
      breakEvenDeltaNEff3Pct: delta3Pct,
      simBestSlider: simBest.slider,
      simChanged: simBest.slider !== best.slider,
      hasSpecShiftInFilter,
      currentEpochRunCount,
    };
  }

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

  if (delta2Pct !== null) {
    reasons.push(
      `현재 골타플(${currentBonusPct.toFixed(2)}%) 기준, 배율 수익 +2% 상승 시 N_eff 하락이 ${delta2Pct.toFixed(1)} 이내면 이득`
    );
  }

  return {
    mode: 'diagnose',
    recommendedSlider: nextTestSlider,
    currentSlider: cur,
    confidence: 'low',
    headline,
    subline,
    reasons,
    breakEvenDeltaNEff2Pct: delta2Pct,
    breakEvenDeltaNEff3Pct: delta3Pct,
    simBestSlider: null,
    simChanged: false,
    hasSpecShiftInFilter,
    currentEpochRunCount,
  };
}
