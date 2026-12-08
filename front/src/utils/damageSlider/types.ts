/**
 * 파일명: thetower/front/src/utils/damageSlider/types.ts
 * 용도: 뎀슬(Damage Slider) + 골타플(GT+) 통합 분석 전용 타입 정의
 */
import type { GtPlusRunAnalysis } from '../gtPlusAnalysis';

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
}
