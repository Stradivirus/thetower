/**
 * 파일명: thetower/front/src/components/Analysis/Tournament/FleetDamageBreakdown.tsx
 * 용도: 선택된 신화 토너 판의 함대 전용 추정 딜 게이지 바 및 %/즉사·순수 깡딜 분해 카드
 */
import { formatNumber } from '../../../utils/format';
import {
  formatKoreanMultiplier,
  type MythicRunAnalysis,
} from '../../../utils/mythicFleetAnalysis';

interface FleetDamageBreakdownProps {
  run: MythicRunAnalysis;
}

export default function FleetDamageBreakdown({ run }: FleetDamageBreakdownProps) {
  const pctShare = run.estFleetTotal > 0 ? (run.estFleetPctTotal / run.estFleetTotal) * 100 : 0;
  const rawShare = run.estFleetTotal > 0 ? (run.estFleetRawTotal / run.estFleetTotal) * 100 : 0;

  // 함대 1대당 평균 체력(100%) 대비 내가 가한 추정 딜 비율 (그래프에서는 사형 선고 제외)
  const perShipAvgHp = run.avgKilledFleetHp;
  const perShipPctExclDp =
    run.killedFleets > 0 ? (run.estFleetElecDmg + run.estFleetThornsDmg) / run.killedFleets : 0;
  const perShipRawDmg = run.estFleetRawPerShip;
  const perShipExclDpTotal = run.estFleetExclDpPerShip;

  const fleetDmgRatioPct =
    perShipAvgHp > 0 ? Math.min(100, (perShipExclDpTotal / perShipAvgHp) * 100) : 0;
  const fleetPctBarWidth =
    perShipAvgHp > 0 ? Math.min(100, (perShipPctExclDp / perShipAvgHp) * 100) : 0;
  const fleetRawBarWidth =
    perShipAvgHp > 0
      ? Math.min(Math.max(0, 100 - fleetPctBarWidth), (perShipRawDmg / perShipAvgHp) * 100)
      : 0;
  const remainingHpRatioPct = Math.max(0, 100 - fleetDmgRatioPct);

  return (
    <div className="space-y-4">
      {/* 함대 1척 평균 체력 대비 내 추정 딜 그래프 카드 */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
        {/* 헤더: 왼쪽 제목+배지 / 오른쪽 함대 체력 & 내 추정 딜 (+ 깡딜) */}
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            <h4 className="text-sm font-bold text-slate-100">함대 전용 추정 딜</h4>
            <span
              className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-800/90 text-slate-400 border border-slate-700/80 cursor-help"
              title={`역산 가중치: 전체 체력 중 함대 ${run.fleetHpWeightSharePct.toFixed(1)}% · 보스+함대 중 함대 ${run.bossFleetSharePct.toFixed(1)}%${run.wasFleetCapApplied ? ' · 누적 체력 상한 보정됨' : ''}`}
            >
              잡몹·보스 제외
            </span>
            {run.rawPerShipVsLv1Pct >= 100 ? (
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold">
                깡딜 처치 가능
              </span>
            ) : run.rawPerShipVsLv1Pct >= 10 ? (
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 text-[11px] font-bold">
                깡딜 보조 가능
                {Number.isFinite(run.lv1GapPerShip)
                  ? ` (약 ${formatKoreanMultiplier(run.lv1GapPerShip)} 더 필요)`
                  : ''}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/40 text-[11px] font-bold">
                아직 딜 부족
                {Number.isFinite(run.lv1GapPerShip)
                  ? ` (약 ${formatKoreanMultiplier(run.lv1GapPerShip)} 더 필요)`
                  : ''}
              </span>
            )}
          </div>

          <div className="space-y-1 text-xs font-mono text-right ml-auto">
            <div className="text-slate-300">
              <span className="text-slate-400 mr-2">함대 체력</span>
              <span className="text-slate-500">총</span>{' '}
              <strong className="text-white">{formatNumber(run.killedFleetHpSum)}</strong>
              <span className="text-slate-600 mx-1.5">/</span>
              <span className="text-slate-500">1대당</span>{' '}
              <strong className="text-white">{formatNumber(run.avgKilledFleetHp)}</strong>
              <span className="text-slate-500 ml-1.5">(바닥 {formatNumber(run.lv1FleetHp)})</span>
            </div>
            <div className="text-slate-300">
              <span className="text-slate-400 mr-2">내 추정 딜</span>
              <span className="text-slate-500">총</span>{' '}
              <strong className="text-amber-300">{formatNumber(run.estFleetExclDpTotal)}</strong>
              <span className="text-slate-600 mx-1.5">/</span>
              <span className="text-slate-500">1대당</span>{' '}
              <strong className="text-amber-300">{formatNumber(perShipExclDpTotal)}</strong>
              <span className="text-slate-500 text-[11px] ml-1">(사형 선고 제외)</span>
              <span className="text-slate-600 mx-2">·</span>
              <span className="text-slate-400">깡딜</span>{' '}
              <strong className="text-sky-300">{formatNumber(run.estFleetRawPerShip)}</strong>
            </div>
          </div>
        </div>

        {/* 게이지 바: 전체 = 함대 1대당 평균 체력, 왼쪽부터 내 추정 딜 (사형 선고 제외) */}
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex-1 h-4 bg-slate-800/90 border border-slate-700/80 rounded-full overflow-hidden flex">
              <div
                className="bg-gradient-to-r from-amber-500 to-purple-500 h-full transition-all duration-500"
                style={{ width: `${fleetPctBarWidth}%` }}
                title={`%/즉사 추정 딜(사형 선고 제외): ${formatNumber(perShipPctExclDp)} (${fleetPctBarWidth.toFixed(2)}%)`}
              />
              <div
                className="bg-sky-400 h-full transition-all duration-500"
                style={{ width: `${fleetRawBarWidth}%` }}
                title={`순수 깡딜 추정: ${formatNumber(perShipRawDmg)} (${fleetRawBarWidth.toFixed(4)}%)`}
              />
            </div>
            <span className="shrink-0 text-sm font-mono font-extrabold text-amber-300 w-14 text-right">
              {fleetDmgRatioPct.toFixed(1)}%
            </span>
          </div>

          <div className="flex items-center gap-3 flex-wrap text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-r from-amber-500 to-purple-500" />
              <span>내 딜 {fleetDmgRatioPct.toFixed(1)}%</span>
            </span>
            {remainingHpRatioPct >= 0.1 && (
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-700 border border-slate-600" />
                <span>펄서·핵·즉사 감축 {remainingHpRatioPct.toFixed(1)}%</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* % / 즉사 핵심 딜 (함대 전용 추정) */}
        <div className="bg-slate-950/60 border border-purple-500/25 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-purple-300">%/즉사 함대 추정 딜</span>
            <span className="text-sm font-mono font-bold text-white">
              {formatNumber(run.estFleetPctTotal)}{' '}
              <span className="text-xs text-purple-300">({pctShare.toFixed(2)}%)</span>
            </span>
          </div>
          {run.estFleetPctSources.length > 0 ? (
            <div className="space-y-2.5">
              {run.estFleetPctSources.map((s) => {
                const share = run.estFleetTotal > 0 ? (s.value / run.estFleetTotal) * 100 : 0;
                return (
                  <div key={s.key} className="space-y-0.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-200">{s.label}</span>
                      <span className="font-mono text-white font-semibold">
                        {s.display}{' '}
                        <span className="text-purple-300/90 font-normal">({share.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                      <span>척당 {s.perShipDisplay}</span>
                      <span>전체 적 원본 {s.reportDisplay}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-500">추정된 %/즉사 함대 딜이 없습니다.</div>
          )}
        </div>

        {/* 순수 깡딜 (함대 전용 추정) */}
        <div className="bg-slate-950/60 border border-sky-500/25 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-sky-300">순수 깡딜 함대 추정 (CL · UW · 방가)</span>
            <span className="text-sm font-mono font-bold text-white">
              {formatNumber(run.estFleetRawTotal)}{' '}
              <span className="text-xs text-sky-300">
                ({rawShare < 0.01 && rawShare > 0 ? '<0.01%' : `${rawShare.toFixed(2)}%`})
              </span>
            </span>
          </div>
          {run.estFleetRawSources.length > 0 ? (
            <div className="space-y-2.5">
              {run.estFleetRawSources.slice(0, 5).map((s) => (
                <div key={s.key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200">{s.label}</span>
                    <span className="font-mono text-sky-200 font-semibold">{s.display}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                    <span>척당 {s.perShipDisplay}</span>
                    <span>전체 적 원본 {s.reportDisplay}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500">추정된 깡딜이 없습니다.</div>
          )}
        </div>
      </div>
    </div>
  );
}
