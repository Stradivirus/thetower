/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/DamageSlider/RecommendCard.tsx
 * 용도: 뎀슬(Damage Slider) 자동 추천 배너, 근거 목록 및 골타플 손익분기 ΔN_eff 박스
 */
import {
  Sparkles,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  FlaskConical,
} from 'lucide-react';
import type {
  ConfidenceLevel,
  DamageSliderRecommendation,
} from '../../../../utils/damageSliderAnalysis';

interface RecommendCardProps {
  recommendation: DamageSliderRecommendation;
  groupCount: number;
  epochRunCount: number;
  onlyCurrentEpoch: boolean;
  effectivePlusLevel: number | null;
  effectiveBonusPct: number;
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

export default function RecommendCard({
  recommendation,
  groupCount,
  epochRunCount,
  onlyCurrentEpoch,
  effectivePlusLevel,
  effectiveBonusPct,
}: RecommendCardProps) {
  const conf = CONFIDENCE_BADGE[recommendation.confidence];

  return (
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
                현재 적용:{' '}
                <b className="text-slate-200">뎀슬 {recommendation.currentSlider}</b>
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
                {effectivePlusLevel !== null ? `Lv.${effectivePlusLevel}` : ''} (
                {effectiveBonusPct.toFixed(2)}%) 손익분기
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
      {recommendation.hasSpecShiftInFilter && onlyCurrentEpoch && groupCount < 2 && (
        <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <AlertCircle size={13} className="text-amber-400 shrink-0" />
            <span>
              스펙 업그레이드 전후가 섞이지 않도록 최근 동일 스펙 구간({epochRunCount}판)만
              분리했습니다. 과거 뎀슬 비교 기록을 보려면 우측 상단에서{' '}
              <b className="text-slate-200">필터 전체</b>를 선택하세요.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
