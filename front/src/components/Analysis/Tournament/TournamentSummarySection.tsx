/**
 * 파일명: thetower/front/src/components/Analysis/Tournament/TournamentSummarySection.tsx
 * 용도: 신화 토너(T23+) 전체 누적 요약 KPI 4카드 및 웨이브·함대 추이 차트 섹션
 */
import { useMemo } from 'react';
import { Trophy, Skull, Zap, Target, Sparkles } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { formatDate, formatNumber } from '../../../utils/format';
import type {
  MythicRunAnalysis,
  MythicSummaryStats,
} from '../../../utils/mythicFleetAnalysis';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 10);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

interface TournamentSummarySectionProps {
  runs: MythicRunAnalysis[];
  summary: MythicSummaryStats;
}

export default function TournamentSummarySection({
  runs,
  summary,
}: TournamentSummarySectionProps) {
  const chartData = useMemo(() => {
    return [...runs].reverse().map((r) => ({
      battle_date: r.raw.battle_date,
      label: formatShortDate(r.raw.battle_date),
      wave: r.raw.wave,
      fleets: r.killedFleets,
      killer: r.raw.killer || '-',
      estElec: formatNumber(r.estFleetElecDmg),
      estCl: formatNumber(r.estFleetClDmg),
      notes: r.raw.notes || '',
    }));
  }, [runs]);

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-5 rounded-full bg-cyan-400" />
          <h2 className="text-base font-extrabold text-white tracking-tight">토너 전체 누적 분석</h2>
          <span className="text-xs text-slate-500">신화 리그(T23+) 전체 기록 기준 요약 및 추이</span>
        </div>
      </div>

      {/* 요약 KPI 4카드 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>신화 토너 기록 (T23+)</span>
            <Trophy size={15} className="text-amber-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">
            {summary.totalRuns}
            <span className="text-sm font-medium text-slate-400 ml-1">판</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            궤도 증강 장착 {summary.electronRunsCount}판 (평균 W{summary.electronAvgWave.toFixed(1)})
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>최고 / 평균 웨이브</span>
            <Target size={15} className="text-blue-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">
            W{summary.maxWave}
            <span className="text-sm font-semibold text-blue-400 ml-2">
              avg {summary.avgWave.toFixed(1)}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            신화 스폰: W5부터 10w마다 함대 3척
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>최다 사망 원인</span>
            <Skull size={15} className="text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-400 truncate">{summary.topKiller}</div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            {summary.topKillerCount} / {summary.totalRuns}판 ({summary.topKillerPct.toFixed(0)}%)
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>평균 처치 함대</span>
            <Zap size={15} className="text-purple-400" />
          </div>
          <div className="text-2xl font-black text-purple-300 font-mono">
            {summary.avgKilledFleets.toFixed(1)}
            <span className="text-sm font-medium text-slate-400 ml-1">척</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            과전하 · 지휘관 · 파괴 공작원 합산
          </div>
        </div>
      </div>

      {/* 신화 토너 추이 차트 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles size={16} className="text-amber-400" />
              신화 토너 웨이브 & 처치 함대 추이
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              막대(파랑): 도달 웨이브 · 선(보라): 처치 함대 수
            </p>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" stroke="#64748b" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="left" stroke="#60a5fa" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="right" orientation="right" stroke="#c084fc" tick={{ fontSize: 11 }} />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div className="bg-slate-950/95 border border-slate-700 rounded-xl p-3 text-xs shadow-xl space-y-1">
                      <div className="font-bold text-white">{formatDate(d.battle_date)}</div>
                      <div className="text-blue-400 font-mono">
                        웨이브: W{d.wave} (처치자: {d.killer})
                      </div>
                      <div className="text-purple-300 font-mono">처치 함대: {d.fleets}척</div>
                      <div className="border-t border-slate-800 pt-1 text-slate-300 font-mono space-y-0.5">
                        <div>함대 전자(추정): {d.estElec}</div>
                        <div>함대 CL(추정): {d.estCl}</div>
                      </div>
                      {d.notes && <div className="text-amber-300/90 pt-0.5">메모: {d.notes}</div>}
                    </div>
                  );
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="wave"
                name="웨이브"
                fill="#3b82f6"
                fillOpacity={0.75}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="fleets"
                name="처치 함대"
                stroke="#c084fc"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#c084fc' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
