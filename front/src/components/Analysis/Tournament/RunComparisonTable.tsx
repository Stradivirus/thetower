/**
 * 파일명: thetower/front/src/components/Analysis/Tournament/RunComparisonTable.tsx
 * 용도: 신화 토너(T23+) 판별 비교 테이블 (행 클릭 시 상단 정밀 분석 전환)
 */
import { formatDate, formatNumber } from '../../../utils/format';
import type { MythicRunAnalysis } from '../../../utils/mythicFleetAnalysis';

interface RunComparisonTableProps {
  runs: MythicRunAnalysis[];
  selectedDate: string | null;
  onSelectRun: (battleDate: string) => void;
}

export default function RunComparisonTable({
  runs,
  selectedDate,
  onSelectRun,
}: RunComparisonTableProps) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-sm font-bold text-white">
          신화 토너 판별 비교 ({runs.length}판 · 함대 추정 딜 기준)
        </h3>
        <span className="text-xs text-slate-500">행을 클릭하면 위 정밀 분석이 전환됩니다</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">날짜</th>
              <th className="px-3 py-3 font-semibold text-right">웨이브 (유효)</th>
              <th className="px-3 py-3 font-semibold">처치자</th>
              <th className="px-3 py-3 font-semibold text-center">함대 (과/지/파)</th>
              <th className="px-3 py-3 font-semibold text-right">함대 전자</th>
              <th className="px-3 py-3 font-semibold text-right">함대 투사체</th>
              <th className="px-3 py-3 font-semibold text-right">함대 깡딜</th>
              <th className="px-3 py-3 font-semibold">메모</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {runs.map((run) => {
              const isSelected = selectedDate === run.raw.battle_date;
              return (
                <tr
                  key={run.raw.battle_date}
                  onClick={() => onSelectRun(run.raw.battle_date)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-500/15 hover:bg-blue-500/20'
                      : 'hover:bg-slate-800/50'
                  }`}
                >
                  <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-200">
                    {formatDate(run.raw.battle_date)}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-right font-mono">
                    <span className="font-bold text-white">W{run.raw.wave}</span>
                    <span className="text-slate-500 ml-1">({run.effWave})</span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        run.raw.killer === '과전하'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {run.raw.killer || '-'}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-center font-mono text-purple-300">
                    {run.killedFleets}척{' '}
                    <span className="text-slate-500">
                      ({run.overcharge}/{run.commander}/{run.saboteur})
                    </span>
                  </td>
                  <td
                    className="px-3 py-3 whitespace-nowrap text-right font-mono text-purple-300 font-semibold"
                    title={`전체 적 원본: ${formatNumber(run.reportElecDmg)}`}
                  >
                    {run.estFleetElecDmg > 0 ? (
                      formatNumber(run.estFleetElecDmg)
                    ) : (
                      <span className="text-slate-600">0</span>
                    )}
                  </td>
                  <td
                    className="px-3 py-3 whitespace-nowrap text-right font-mono text-slate-300"
                    title={`전체 적 원본: ${formatNumber(run.reportProjDmg)}`}
                  >
                    {run.estFleetProjDmg > 0 ? (
                      formatNumber(run.estFleetProjDmg)
                    ) : (
                      <span className="text-slate-600">0</span>
                    )}
                  </td>
                  <td
                    className="px-3 py-3 whitespace-nowrap text-right font-mono text-sky-300"
                    title={`전체 적 CL 원본: ${formatNumber(run.reportClDmg)}`}
                  >
                    {run.estFleetRawTotal > 0 ? (
                      formatNumber(run.estFleetRawTotal)
                    ) : (
                      <span className="text-slate-600">0</span>
                    )}
                  </td>
                  <td
                    className="px-3 py-3 max-w-[180px] truncate text-slate-400"
                    title={run.raw.notes || ''}
                  >
                    {run.raw.notes || '-'}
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
