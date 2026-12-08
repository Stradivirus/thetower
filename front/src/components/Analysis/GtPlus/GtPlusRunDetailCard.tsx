/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/GtPlusRunDetailCard.tsx
 * 용도: 선택된 단일 전투 기록의 골타플 복리 역산(N_eff) 및 발동당 수익 정밀 요약 패널
 */
import { ExternalLink } from 'lucide-react';
import { formatDate, formatNumber } from '../../../utils/format';
import type { GtPlusRunAnalysis } from '../../../utils/gtPlusAnalysis';

interface GtPlusRunDetailCardProps {
  run: GtPlusRunAnalysis;
  effectiveBonusPct: number;
  effectiveDurationSec: number;
  onOpenReport: (battleDate: string) => void;
}

export default function GtPlusRunDetailCard({
  run,
  effectiveBonusPct,
  effectiveDurationSec,
  onOpenReport,
}: GtPlusRunDetailCardProps) {
  const { raw } = run;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
      {/* 선택 판 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-lg bg-yellow-500/15 text-yellow-300 border border-yellow-500/40 text-xs font-black">
            {run.normalizedTier}
          </span>
          {raw.is_tournament && (
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px] font-bold">
              토너
            </span>
          )}
          <h3 className="text-lg font-bold text-white">{formatDate(raw.battle_date)}</h3>
          <span className="text-sm font-mono font-bold text-blue-400">
            W{raw.wave.toLocaleString()}
          </span>
          {raw.game_time && (
            <span className="text-xs font-mono text-slate-400">
              게임 {raw.game_time}
              {raw.real_time ? ` · 실시간 ${raw.real_time}` : ''}
            </span>
          )}
          {raw.notes && (
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
              {raw.notes}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenReport(raw.battle_date)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
        >
          <span>원본 리포트 보기</span>
          <ExternalLink size={13} />
        </button>
      </div>

      {/* 단일 판 4개 핵심 지표 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">실효 평균 콤보 (N_eff)</div>
          <div className="text-xl font-black font-mono text-amber-300">
            {run.nEff !== null ? `${run.nEff.toFixed(1)} 킬` : '-'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            최대콤보 {raw.max_golden_combo}
            {run.simpleAvgCombo !== null && ` · 단순 ${Math.round(run.simpleAvgCombo)}`}
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">예상 발동 / 1회 평균 수익</div>
          <div className="text-xl font-black font-mono text-cyan-300">
            {run.avgCoinsPerActivation !== null
              ? `${formatNumber(run.avgCoinsPerActivation)}/회`
              : '-'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {run.estActivations !== null
              ? `약 ${Math.round(run.estActivations).toLocaleString()}회 발동 (${effectiveDurationSec.toFixed(0)}s)`
              : '지속시간 미설정'}
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">1회 최대 수익</div>
          <div className="text-xl font-black font-mono text-yellow-300">
            {raw.best_golden_combo_coins > 0 ? formatNumber(raw.best_golden_combo_coins) : '-'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {run.bestToAvgRatio !== null
              ? `회당 평균 대비 ${run.bestToAvgRatio.toFixed(2)}x`
              : '회당 평균 산출 필요'}
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">골타플 총 수익 / 배수</div>
          <div className="text-xl font-black font-mono text-white">
            {raw.golden_combo_coins > 0 ? formatNumber(raw.golden_combo_coins) : '-'}
            {run.gcSharePct > 0 && (
              <span className="text-xs font-semibold text-yellow-400 ml-1.5">
                ({run.gcSharePct.toFixed(1)}%)
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            gc/gt {run.gcToGtRatio > 0 ? `${run.gcToGtRatio.toFixed(3)}x` : '-'}
            {run.gtUptimePct !== null && ` · 가동 ${run.gtUptimePct.toFixed(2)}%`}
          </div>
        </div>
      </div>

      {/* 공식 설명 푸터 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
        <span className="font-mono">
          총 코인 {formatNumber(raw.coin_earned)} · CPH {formatNumber(raw.coins_per_hour)}/h
          {run.enemiesPerGameHour !== null &&
            ` · 처치 밀도 ${formatNumber(run.enemiesPerGameHour)}/gh`}
        </span>
        {effectiveBonusPct > 0 && run.gcToGtRatio > 0 && (
          <span className="font-mono text-slate-500">
            복리 역산: ln(1 + {run.gcToGtRatio.toFixed(3)}) ÷ ln(1 +{' '}
            {(effectiveBonusPct / 100).toFixed(4)})
          </span>
        )}
      </div>
    </div>
  );
}
