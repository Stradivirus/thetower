/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/DamageSlider/CompareTable.tsx
 * 용도: 뎀슬(Damage Slider) 수치별 실측 성과 비교 테이블
 */
import { formatNumber } from '../../../../utils/format';
import type {
  DamageSliderGroupStats,
  DamageSliderRecommendation,
} from '../../../../utils/damageSliderAnalysis';

interface CompareTableProps {
  groups: DamageSliderGroupStats[];
  recommendation: DamageSliderRecommendation;
  refWave: number;
  isGtSimulated: boolean;
}

export default function CompareTable({
  groups,
  recommendation,
  refWave,
  isGtSimulated,
}: CompareTableProps) {
  if (groups.length === 0) return null;

  return (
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
              <th className="px-3 py-2.5 font-semibold text-right">보정 NoSkp CPH</th>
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
                isGtSimulated && recommendation.simBestSlider === g.slider;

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
  );
}
