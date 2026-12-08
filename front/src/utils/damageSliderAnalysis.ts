/**
 * 파일명: thetower/front/src/utils/damageSliderAnalysis.ts
 * 용도: 뎀슬(Damage Slider) + 골타플(GT+) 통합 분석 모듈 배럴 re-export
 */
export type {
  SliderSource,
  ResolvedSliderInfo,
  DamageSliderRunMetrics,
  DamageSliderGroupStats,
  RecommendationMode,
  ConfidenceLevel,
  DamageSliderRecommendation,
  DamageSliderAnalysisResult,
} from './damageSlider/types';
export {
  parseDamageSliderFromNotes,
  buildCarryForwardSliderMap,
} from './damageSlider/resolver';
export { analyzeDamageSliders } from './damageSlider/analyze';
