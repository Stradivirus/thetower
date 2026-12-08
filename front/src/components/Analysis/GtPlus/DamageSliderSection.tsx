/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/DamageSliderSection.tsx
 * 용도: 뎀슬(Damage Slider) + 골타플(GT+) 통합 자동 추천, 뎀슬별 비교표, 골타플 레벨 연동 예측 UI
 */
import {
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  FlaskConical,
} from 'lucide-react';
import { formatNumber } from '../../../utils/format';
import type {
  ConfidenceLevel,
  DamageSliderAnalysisResult,
} from '../../../utils/damageSliderAnalysis';

interface DamageSliderSectionProps {
  analysis: DamageSliderAnalysisResult;
  onlyCurrentEpoch: boolean;
  onToggleEpoch: (onlyCurrent: boolean) => void;
  effectivePlusLevel: number | null;
  effectiveBonusPct: number;
  isGtSimulated: boolean;
}

const CONFIDENCE_BADGE: Record<
  ConfidenceLevel,
  { label: string; className: string }
> = {
  high: {
    label: '신뢰도 높음',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  },
  medium: {
    label: '신뢰도 보통',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  low: {
    label: '표본 보강 필요',
    className: 'bg-slate-800 text-slate-400 border-slate-700',
  },
};

export default function DamageSliderSection({
  analysis,
  onlyCurrentEpoch,
  onToggleEpoch,
  effectivePlusLevel,
  effectiveBonusPct,
  isGtSimulated,
}: DamageSliderSectionProps) {
  const { recommendation, groups, gtLevelForecasts, runs, epochRuns, refWave } = analysis;
  const conf = CONFIDENCE_BADGE[recommendation.confidence];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
      {/* 상단 헤더 + 동일 스펙 구간 토글 */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <SlidersHorizontal size={18} className="text-emerald-400" />
          <h3 className="text-base font-black text-white tracking-tight">
            뎀슬 × 골타플 최적화
          </h3>
          <span className="text-[11px] font-medium text-slate-400 bg-slate-950 border border-slate-800 px-2 py-0.5 rounded-full">
            미기록 판은 직전 뎀슬 자동 유지
          </span>
        </div>

        {/* 스펙 구간 분리 토글 */}
        <div className="inline-flex bg-slate-950 border border-slate-800 rounded-lg p-0.5 gap-0.5 text-xs">
          <button
            type="button"
            onClick={() => onToggleEpoch(true)}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
              onlyCurrentEpoch
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            현재 스펙 구간 ({epochRuns.length}판)
          </button>
          <button
            type="button"
            onClick={() => onToggleEpoch(false)}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
              !onlyCurrentEpoch
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            필터 전체 ({runs.length}판)
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* 1. 자동 추천 카드 */}
        <div
          className={`rounded-xl border p-4 ${
            recommendation.mode === 'compare'
              ? 'bg-emerald-950/20 border-emerald-500/35'
              : 'bg-slate-950/70 border-slate-800'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                {recommendation.mode === 'compare' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    <CheckCircle2 size={12} />
                    실측 최적 추천
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                    <FlaskConical size={12} />
                    테스트 방향 진단
                  </span>
                )}

                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${conf.className}`}
                >
                  {conf.label}
                </span>

                {recommendation.currentSlider !== null && (
                  <span className="text-[11px] font-mono text-slate-400">
                    현재 적용: <b className="text-slate-200">뎀슬 {recommendation.currentSlider}</b>
                  </span>
                )}
              </div>

              <div className="text-lg font-black text-white flex items-center gap-2">
                <Sparkles
                  size={18}
                  className={
                    recommendation.mode === 'compare' ? 'text-emerald-400' : 'text-cyan-400'
                  }
                />
                <span>{recommendation.headline}</span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {recommendation.subline}
              </p>

              {recommendation.reasons.length > 0 && (
                <ul className="pt-1 space-y-1">
                  {recommendation.reasons.map((reason, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-slate-400 flex items-start gap-1.5"
                    >
                      <span className="text-emerald-400 mt-0.5">•</span>
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 우측: 손익분기 N_eff 한계선 박스 */}
            {recommendation.breakEvenDeltaNEff2Pct !== null && (
              <div className="lg:w-64 shrink-0 bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-2">
                <div className="text-[11px] font-bold text-yellow-300/90 flex items-center gap-1.5">
                  <TrendingUp size={13} />
                  <span>
                    골타플{' '}
                    {effectivePlusLevel !== null ? `Lv.${effectivePlusLevel}` : ''}{' '}
                    ({effectiveBonusPct.toFixed(2)}%) 손익분기
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  뎀슬을 높여 배율 수익이 오를 때, 골든 콤보(N_eff)가 아래 범위 안으로만
                  유지되면 순이익입니다.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                  <div className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-500">배율 +2% 시</div>
                    <div className="text-xs font-bold text-amber-300">
                      ΔN ≥ -{recommendation.breakEvenDeltaNEff2Pct.toFixed(1)}
                    </div>
                  </div>
                  {recommendation.breakEvenDeltaNEff3Pct !== null && (
                    <div className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5">
                      <div className="text-[10px] text-slate-500">배율 +3% 시</div>
                      <div className="text-xs font-bold text-emerald-300">
                        ΔN ≥ -{recommendation.breakEvenDeltaNEff3Pct.toFixed(1)}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 스펙 급변 안내 */}
          {recommendation.hasSpecShiftInFilter && onlyCurrentEpoch && groups.length < 2 && (
            <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5">
                <AlertCircle size={13} className="text-amber-400 shrink-0" />
                <span>
                  스펙 업그레이드 전후가 섞이지 않도록 최근 동일 스펙 구간({epochRuns.length}판)만
                  분리했습니다. 과거 뎀슬 비교 기록을 보려면 우측 상단에서{' '}
                  <b className="text-slate-200">필터 전체</b>를 선택하세요.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 2. 뎀슬별 성과 비교표 */}
        {groups.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                뎀슬별 실측 비교 (기준 웨이브 W{Math.round(refWave).toLocaleString()} 보정)
              </h4>
              <span className="text-[11px] text-slate-500">
                NoSkp = 웨이브 건너뛰기 운(RNG) 제외 순수 시간당 코인
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-800 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950/90 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">뎀슬</th>
                    <th className="px-3 py-2.5 font-semibold text-right">판수</th>
                    <th className="px-3 py-2.5 font-semibold text-right">평균 W</th>
                    <th className="px-3 py-2.5 font-semibold text-right">
                      보정 NoSkp CPH
                    </th>
                    {isGtSimulated && (
                      <th className="px-3 py-2.5 font-semibold text-right text-yellow-300">
                        시뮬 NoSkp
                      </th>
                    )}
                    <th className="px-3 py-2.5 font-semibold text-right">총 CPH</th>
                    <th className="px-3 py-2.5 font-semibold text-right">셀/h</th>
                    <th className="px-3 py-2.5 font-semibold text-right">N_eff (gc/gt)</th>
                    <th className="px-3 py-2.5 font-semibold text-right">오브 / CL 킬</th>
                    <th className="px-3 py-2.5 font-semibold text-right">오브 / 골봇 활성</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {groups.map((g) => {
                    const isBest =
                      recommendation.mode === 'compare' &&
                      recommendation.recommendedSlider === g.slider;
                    const isSimBest =
                      isGtSimulated &&
                      recommendation.simBestSlider === g.slider;
                    return (
                      <tr
                        key={g.slider}
                        className={
                          isBest
                            ? 'bg-emerald-500/10'
                            : 'hover:bg-slate-800/40 transition-colors'
                        }
                      >
                        <td className="px-3.5 py-2.5 whitespace-nowrap font-mono font-bold text-white">
                          <span className="inline-flex items-center gap-1.5">
                            <span>뎀슬 {g.slider}</span>
                            {isBest && (
                              <span className="text-[10px] font-sans font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                추천
                              </span>
                            )}
                            {isSimBest && !isBest && (
                              <span className="text-[10px] font-sans font-bold px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/40">
                                시뮬 1위
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-slate-300">
                          {g.runCount}판
                          <span className="text-[10px] text-slate-500 ml-1">
                            ({g.explicitCount}/{g.inheritedCount})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-slate-300">
                          W{Math.round(g.avgWave).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono">
                          <span className="font-bold text-emerald-300">
                            {formatNumber(g.waveAdjNoSkipCph)}/h
                          </span>
                          {groups.length >= 2 && (
                            <span
                              className={`ml-1.5 text-[11px] font-semibold ${
                                g.deltaVsBaselinePct > 0.05
                                  ? 'text-emerald-400'
                                  : g.deltaVsBaselinePct < -0.05
                                  ? 'text-rose-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {g.deltaVsBaselinePct >= 0 ? '+' : ''}
                              {g.deltaVsBaselinePct.toFixed(1)}%
                            </span>
                          )}
                        </td>
                        {isGtSimulated && (
                          <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono">
                            <span className="font-bold text-yellow-300">
                              {formatNumber(g.simNoSkipCph)}/h
                            </span>
                          </td>
                        )}
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-blue-300">
                          {formatNumber(g.avgCph)}/h
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-cyan-300">
                          {g.avgCellsPerHour > 0 ? `${formatNumber(g.avgCellsPerHour)}/h` : '-'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono">
                          <span className="font-bold text-amber-300">
                            {g.avgNEff !== null ? g.avgNEff.toFixed(1) : '-'}
                          </span>
                          <span className="text-slate-500 ml-1">
                            ({g.avgGcToGtRatio > 0 ? `${g.avgGcToGtRatio.toFixed(2)}x` : '-'})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-slate-300">
                          {g.avgOrbKillPct !== null ? `${g.avgOrbKillPct.toFixed(1)}%` : '-'}
                          <span className="text-slate-600 mx-1">/</span>
                          <span className="text-slate-400">
                            {g.avgClKillPct !== null ? `${g.avgClKillPct.toFixed(1)}%` : '-'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-slate-300">
                          {g.avgOrbActivePct !== null ? `${g.avgOrbActivePct.toFixed(1)}%` : '-'}
                          <span className="text-slate-600 mx-1">/</span>
                          <span className="text-yellow-200/80">
                            {g.avgGbActivePct !== null ? `${g.avgGbActivePct.toFixed(1)}%` : '-'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. 골타플 레벨업 연동 최적 뎀슬 예측 (비교 대상 2개 이상일 때) */}
        {gtLevelForecasts.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-bold text-yellow-300/90 uppercase tracking-wider">
                골타플 레벨업 시 최적 뎀슬 예측 (실측 GT/h × (1+r)^N_eff 기반)
              </h4>
              {recommendation.simChanged && recommendation.simBestSlider !== null && (
                <span className="text-[11px] font-semibold text-amber-300">
                  시뮬레이션 레벨에서는 뎀슬 {recommendation.simBestSlider}이(가) 역전
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {gtLevelForecasts.map((f, idx) => {
                const flipped =
                  recommendation.recommendedSlider !== null &&
                  f.bestSlider !== recommendation.recommendedSlider;
                return (
                  <div
                    key={f.plusLevel}
                    className={`rounded-xl border px-3 py-2.5 ${
                      flipped
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : idx === 0
                        ? 'bg-slate-950 border-emerald-500/35'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono font-bold text-slate-300">
                        Lv.{f.plusLevel} {idx === 0 ? '(현재)' : ''}
                      </span>
                      <span className="font-mono text-yellow-400">
                        +{f.bonusPct.toFixed(2)}%
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span
                        className={`text-sm font-black font-mono ${
                          flipped ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        뎀슬 {f.bestSlider}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        +{f.marginPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] font-mono text-slate-500">
                      예상 {formatNumber(f.bestSimNoSkipCph)}/h
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
