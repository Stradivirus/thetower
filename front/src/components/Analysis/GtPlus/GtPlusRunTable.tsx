/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/GtPlusRunTable.tsx
 * 용도: 골타플 판별 비교 테이블 (행 클릭 시 상단 단일 판 정밀 요약 전환)
 */
import { useEffect, useState } from 'react';
import { formatDate, formatNumber } from '../../../utils/format';
import type { GtPlusRunAnalysis } from '../../../utils/gtPlusAnalysis';
import type { ResolvedSliderInfo } from '../../../utils/damageSliderAnalysis';

interface GtPlusRunTableProps {
  runs: GtPlusRunAnalysis[];
  sliderMap?: Map<string, ResolvedSliderInfo>;
  selectedDate: string | null;
  onSelectRun: (battleDate: string) => void;
}

const PAGE_SIZE = 30;

export default function GtPlusRunTable({
  runs,
  sliderMap,
  selectedDate,
  onSelectRun,
}: GtPlusRunTableProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [runs.length]);

  const visibleRuns = runs.slice(0, visibleCount);
  const hasMore = visibleCount < runs.length;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-sm font-bold text-white">
          판별 골타플 성과 ({runs.length.toLocaleString()}판)
        </h3>
        <span className="text-xs text-slate-500">
          행을 클릭하면 위 단일 판 상세 분석이 전환됩니다
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">날짜</th>
              <th className="px-3 py-3 font-semibold text-right">티어 / 웨이브</th>
              <th className="px-3 py-3 font-semibold text-center">뎀슬</th>
              <th className="px-3 py-3 font-semibold text-right">시간당 코인</th>
              <th className="px-3 py-3 font-semibold text-right">골타플 (비중)</th>
              <th className="px-3 py-3 font-semibold text-right">gc/gt</th>
              <th className="px-3 py-3 font-semibold text-right">실효 콤보 (N_eff)</th>
              <th className="px-3 py-3 font-semibold text-right">최대 콤보</th>
              <th className="px-3 py-3 font-semibold text-right">발동 / 회당 평균</th>
              <th className="px-3 py-3 font-semibold text-right">1회 최대</th>
              <th className="px-3 py-3 font-semibold">메모</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {visibleRuns.map((run) => {
              const { raw } = run;
              const isSelected = selectedDate === raw.battle_date;
              const sliderInfo = sliderMap?.get(raw.battle_date);
              return (
                <tr
                  key={raw.battle_date}
                  onClick={() => onSelectRun(raw.battle_date)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-yellow-500/10 hover:bg-yellow-500/15'
                      : 'hover:bg-slate-800/50'
                  }`}
                >
                  <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-200">
                    {formatDate(raw.battle_date)}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono">
                    <span className="text-slate-400 mr-1.5">{run.normalizedTier}</span>
                    <span className="font-bold text-white">W{raw.wave.toLocaleString()}</span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-center font-mono">
                    {sliderInfo && sliderInfo.slider !== null ? (
                      <span
                        title={
                          sliderInfo.source === 'explicit'
                            ? '메모에 직접 기록됨'
                            : '직전 입력된 뎀슬 자동 유지'
                        }
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-bold border ${
                          sliderInfo.source === 'explicit'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-800/80 text-slate-400 border-slate-700/80'
                        }`}
                      >
                        <span>{sliderInfo.slider}</span>
                        {sliderInfo.source === 'inherited' && (
                          <span className="text-[9px] font-sans font-normal text-slate-500">
                            유지
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-600">-</span>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono font-semibold text-blue-300">
                    {formatNumber(raw.coins_per_hour)}/h
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono">
                    <span className="font-semibold text-yellow-300">
                      {raw.golden_combo_coins > 0 ? formatNumber(raw.golden_combo_coins) : '-'}
                    </span>
                    {run.gcSharePct > 0 && (
                      <span className="text-slate-500 ml-1">
                        ({run.gcSharePct.toFixed(1)}%)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono text-slate-200">
                    {run.gcToGtRatio > 0 ? `${run.gcToGtRatio.toFixed(3)}x` : '-'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono font-bold text-amber-300">
                    {run.nEff !== null ? run.nEff.toFixed(1) : '-'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono text-slate-300">
                    {raw.max_golden_combo > 0 ? raw.max_golden_combo : '-'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono">
                    {run.avgCoinsPerActivation !== null ? (
                      <>
                        <span className="text-cyan-300 font-semibold">
                          {formatNumber(run.avgCoinsPerActivation)}
                        </span>
                        {run.estActivations !== null && (
                          <span className="text-slate-500 ml-1">
                            ({Math.round(run.estActivations).toLocaleString()}회)
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-600">-</span>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono text-yellow-200/90">
                    {raw.best_golden_combo_coins > 0
                      ? formatNumber(raw.best_golden_combo_coins)
                      : '-'}
                  </td>
                  <td
                    className="px-3 py-3 max-w-[170px] truncate text-slate-400"
                    title={raw.notes || ''}
                  >
                    {raw.notes || '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {hasMore && (
        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-center gap-3 bg-slate-950/40">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
          >
            더 보기 (+{Math.min(PAGE_SIZE, runs.length - visibleCount)}판)
          </button>
          <button
            type="button"
            onClick={() => setVisibleCount(runs.length)}
            className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white text-xs font-semibold transition-colors"
          >
            전체 {runs.length.toLocaleString()}판 보기
          </button>
        </div>
      )}
    </div>
  );
}
