/**
 * 파일명: thetower/front/src/components/Analysis/Tournament/RunDetailPanel.tsx
 * 용도: 선택된 신화 토너(T23+) 단일 판의 헤더, 함대 체력 요약, 추정 딜 분석 패널
 */
import { ExternalLink } from 'lucide-react';
import { formatDate, formatNumber } from '../../../utils/format';
import type { MythicRunAnalysis } from '../../../utils/mythicFleetAnalysis';
import FleetDamageBreakdown from './FleetDamageBreakdown';

interface RunDetailPanelProps {
  run: MythicRunAnalysis;
  onOpenReport: (battleDate: string) => void;
}

export default function RunDetailPanel({ run, onOpenReport }: RunDetailPanelProps) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
      {/* 선택 판 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/40 text-xs font-black">
            T{run.raw.tier}+ 신화
          </span>
          <h3 className="text-lg font-bold text-white">{formatDate(run.raw.battle_date)}</h3>
          <span className="text-sm font-mono font-bold text-blue-400">
            W{run.raw.wave}
            <span className="text-slate-400 font-normal ml-1.5">
              (유효 W{run.effWave} · 스킵 {run.healthSkips} / {run.skipRatePct.toFixed(1)}%)
            </span>
          </span>
          {run.raw.killer && (
            <span className="text-xs px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold">
              사망: {run.raw.killer}
            </span>
          )}
          {run.raw.notes && (
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {run.raw.notes}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenReport(run.raw.battle_date)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
        >
          <span>원본 리포트 보기</span>
          <ExternalLink size={13} />
        </button>
      </div>

      {/* T23+ 함대 체력 요약 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">처치 함대 이론 체력 (누적 / 척당 평균)</div>
          <div className="text-xl font-black font-mono text-amber-300">
            {formatNumber(run.killedFleetHpSum)}
            <span className="text-xs font-semibold text-slate-400 ml-2">
              척당 {formatNumber(run.avgKilledFleetHp)}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            종료 W{run.effWave} 함대 1척: {formatNumber(run.endFleetHp)}
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">펄서 Lv1 바닥 함대 체력 (최소 킬컷)</div>
          <div className="text-xl font-black font-mono text-cyan-300">
            {formatNumber(run.lv1FleetHp)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {run.pulsarNukeSavedHp > 0
              ? `펄서·핵 감축 추정: ${formatNumber(run.pulsarNukeSavedHp)}`
              : `종료 함대 대비 ${(run.endFleetHp / run.lv1FleetHp).toFixed(0)}배 하한`}
          </div>
        </div>
      </div>

      {/* 함대 전용 추정 딜 그래프 & 분해 */}
      <FleetDamageBreakdown run={run} />
    </div>
  );
}
