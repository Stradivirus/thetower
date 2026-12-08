/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/GtPlusKpiCards.tsx
 * 용도: 선택된 필터 구간의 골타플 핵심 KPI 4카드 요약 (실효 콤보 N_eff, 수익/배수, 발동당 수익, CPH)
 */
import { Flame, Coins, Repeat, Zap } from 'lucide-react';
import { formatNumber } from '../../../utils/format';
import type { GtPlusSummaryStats } from '../../../utils/gtPlusAnalysis';

interface GtPlusKpiCardsProps {
  summary: GtPlusSummaryStats;
  effectiveBonusPct: number;
  effectiveDurationSec: number;
}

export default function GtPlusKpiCards({
  summary,
  effectiveBonusPct,
  effectiveDurationSec,
}: GtPlusKpiCardsProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. 실효 평균 콤보 (N_eff) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>실효 평균 콤보 (N_eff)</span>
          <Flame size={15} className="text-amber-400" />
        </div>
        <div className="text-2xl font-black text-amber-300 font-mono">
          {summary.avgNEff !== null ? (
            <>
              {summary.avgNEff.toFixed(1)}
              <span className="text-sm font-medium text-slate-400 ml-1">킬</span>
            </>
          ) : (
            <span className="text-slate-500">-</span>
          )}
        </div>
        <div className="text-[11px] text-slate-400 mt-1.5 font-mono space-y-0.5">
          <div>
            최고{' '}
            <span className="text-slate-200">
              {summary.maxNEff !== null ? summary.maxNEff.toFixed(1) : '-'}
            </span>
            {summary.avgSimpleCombo !== null && (
              <span className="text-slate-500">
                {' '}· 단순 {Math.round(summary.avgSimpleCombo)}
              </span>
            )}
          </div>
          <div className="text-slate-500">
            최대콤보 avg {Math.round(summary.avgMaxCombo)} (역대 {summary.peakMaxCombo})
          </div>
        </div>
      </div>

      {/* 2. 골타플 수익 & 배수 */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>평균 골타플 수익</span>
          <Coins size={15} className="text-yellow-400" />
        </div>
        <div className="text-2xl font-black text-yellow-300 font-mono">
          {summary.avgGcCoins > 0 ? formatNumber(summary.avgGcCoins) : '-'}
        </div>
        <div className="text-[11px] text-slate-400 mt-1.5 font-mono space-y-0.5">
          <div>
            총 코인 비중{' '}
            <span className="text-yellow-200 font-semibold">
              {summary.avgGcSharePct > 0 ? `${summary.avgGcSharePct.toFixed(1)}%` : '-'}
            </span>
          </div>
          <div className="text-slate-500">
            골타플/골타{' '}
            <span className="text-slate-300">
              {summary.avgGcToGtRatio > 0 ? `${summary.avgGcToGtRatio.toFixed(3)}x` : '-'}
            </span>
            {effectiveBonusPct > 0 && (
              <span className="ml-1">(+{effectiveBonusPct.toFixed(2)}%)</span>
            )}
          </div>
        </div>
      </div>

      {/* 3. 1회 발동당 평균 / 최대 수익 */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>1회 발동 평균 수익</span>
          <Repeat size={15} className="text-cyan-400" />
        </div>
        <div className="text-2xl font-black text-cyan-300 font-mono">
          {summary.avgCoinsPerActivation !== null ? (
            <>
              {formatNumber(summary.avgCoinsPerActivation)}
              <span className="text-xs font-medium text-slate-400 ml-1">/회</span>
            </>
          ) : (
            <span className="text-slate-500">-</span>
          )}
        </div>
        <div className="text-[11px] text-slate-400 mt-1.5 font-mono space-y-0.5">
          <div>
            예상 발동{' '}
            <span className="text-slate-200">
              {summary.avgEstActivations !== null
                ? `${Math.round(summary.avgEstActivations).toLocaleString()}회`
                : '-'}
            </span>
            {effectiveDurationSec > 0 && (
              <span className="text-slate-500"> ({effectiveDurationSec.toFixed(0)}s)</span>
            )}
          </div>
          <div className="text-slate-500">
            1회 최대 avg{' '}
            <span className="text-slate-300">
              {summary.avgBestComboCoins > 0 ? formatNumber(summary.avgBestComboCoins) : '-'}
            </span>{' '}
            (역대 {summary.peakBestComboCoins > 0 ? formatNumber(summary.peakBestComboCoins) : '-'})
          </div>
        </div>
      </div>

      {/* 4. 시간당 코인 & 처치 밀도 */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>평균 시간당 코인</span>
          <Zap size={15} className="text-blue-400" />
        </div>
        <div className="text-2xl font-black text-white font-mono">
          {summary.avgCph > 0 ? formatNumber(summary.avgCph) : '-'}
          <span className="text-xs font-medium text-slate-400 ml-0.5">/h</span>
        </div>
        <div className="text-[11px] text-slate-400 mt-1.5 font-mono space-y-0.5">
          <div>
            최고{' '}
            <span className="text-blue-300 font-semibold">
              {summary.maxCph > 0 ? `${formatNumber(summary.maxCph)}/h` : '-'}
            </span>
            <span className="text-slate-500"> · avg W{Math.round(summary.avgWave).toLocaleString()}</span>
          </div>
          <div className="text-slate-500">
            처치 밀도{' '}
            <span className="text-slate-300">
              {summary.avgEnemiesPerGameHour !== null
                ? `${formatNumber(summary.avgEnemiesPerGameHour)}/gh`
                : '-'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
