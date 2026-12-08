/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/DamageSliderSection.tsx
 * 용도: 뎀슬(Damage Slider) + 골타플(GT+) 최적화 섹션 컨테이너
 */
import { SlidersHorizontal } from 'lucide-react';
import type { DamageSliderAnalysisResult } from '../../../utils/damageSliderAnalysis';
import RecommendCard from './DamageSlider/RecommendCard';
import CompareTable from './DamageSlider/CompareTable';

interface DamageSliderSectionProps {
  analysis: DamageSliderAnalysisResult;
  onlyCurrentEpoch: boolean;
  onToggleEpoch: (onlyCurrent: boolean) => void;
  effectivePlusLevel: number | null;
  effectiveBonusPct: number;
  isGtSimulated: boolean;
}

export default function DamageSliderSection({
  analysis,
  onlyCurrentEpoch,
  onToggleEpoch,
  effectivePlusLevel,
  effectiveBonusPct,
  isGtSimulated,
}: DamageSliderSectionProps) {
  const { recommendation, groups, runs, epochRuns, refWave } = analysis;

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
        <RecommendCard
          recommendation={recommendation}
          groupCount={groups.length}
          epochRunCount={epochRuns.length}
          onlyCurrentEpoch={onlyCurrentEpoch}
          effectivePlusLevel={effectivePlusLevel}
          effectiveBonusPct={effectiveBonusPct}
        />

        <CompareTable
          groups={groups}
          recommendation={recommendation}
          refWave={refWave}
          isGtSimulated={isGtSimulated}
        />
      </div>
    </div>
  );
}
