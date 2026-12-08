/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/GtPlusSpecCard.tsx
 * 용도: 사용자 진행도·모듈 기반 골타 / 골타플 스펙 요약 및 임시 보정 컨트롤
 */
import { useState } from 'react';
import { SlidersHorizontal, RotateCcw, Sparkles, Clock, Activity } from 'lucide-react';
import {
  GT_PLUS_VALUES,
  type GtPlusSpec,
} from '../../../utils/gtPlusAnalysis';

interface GtPlusSpecCardProps {
  spec: GtPlusSpec;
  effectivePlusLevel: number | null;
  effectiveBonusPct: number;
  effectiveDurationSec: number;
  isOverridden: boolean;
  avgGtUptimePct: number | null;
  totalRecordCount: number;
  onChangePlusLevel: (level: number | null) => void;
  onChangeDurationSec: (sec: number | null) => void;
  onResetOverride: () => void;
}

export default function GtPlusSpecCard({
  spec,
  effectivePlusLevel,
  effectiveBonusPct,
  effectiveDurationSec,
  isOverridden,
  avgGtUptimePct,
  totalRecordCount,
  onChangePlusLevel,
  onChangeDurationSec,
  onResetOverride,
}: GtPlusSpecCardProps) {
  const [showEditor, setShowEditor] = useState(false);

  const durationParts: string[] = [];
  if (spec.baseDurationSec > 0) {
    durationParts.push(`기본 Lv.${spec.baseDurationRawLevel} (${spec.baseDurationSec}s)`);
  }
  if (spec.labDurationSec > 0) {
    durationParts.push(`연구 (+${spec.labDurationSec}s)`);
  }
  if (spec.mainCoreDurationSec > 0) {
    durationParts.push(`메인코어 (+${spec.mainCoreDurationSec}s)`);
  }
  if (spec.subCoreDurationSec > 0) {
    const effDetail =
      spec.subCoreLabEfficiencyPct > 0
        ? `${spec.subCoreEfficiencyPct}% = 스톤${spec.subCoreStoneEfficiencyPct}+연구${spec.subCoreLabEfficiencyPct}`
        : `${spec.subCoreEfficiencyPct}%`;
    durationParts.push(`어시스트 (+${spec.subCoreDurationSec}s · ${effDetail})`);
  }

  const isPermaGt = avgGtUptimePct !== null && avgGtUptimePct >= 99.0;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="w-1.5 h-5 rounded-full bg-yellow-400" />
          <h2 className="text-base font-extrabold text-white tracking-tight">
            내 골타 / 골타플 스펙 요약
          </h2>
          <span className="text-xs text-slate-500">
            골타플 V2 기록 {totalRecordCount.toLocaleString()}판
          </span>
          {isOverridden && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
              임시 보정 적용 중
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isOverridden && (
            <button
              type="button"
              onClick={onResetOverride}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
            >
              <RotateCcw size={12} />
              <span>내 스펙 복원</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowEditor((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              showEditor
                ? 'bg-yellow-500/15 text-yellow-300 border-yellow-500/40'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>계산 기준 조정</span>
          </button>
        </div>
      </div>

      {/* 스펙 3열 요약 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* 1. 골타플 단계 */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>골타플 (골든 콤보)</span>
            <Sparkles size={14} className="text-yellow-400" />
          </div>
          {effectivePlusLevel !== null ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-black font-mono text-yellow-300">
                  Lv.{effectivePlusLevel}
                </span>
                <span className="text-sm font-mono font-bold text-white">
                  +{effectiveBonusPct.toFixed(2)}%
                  <span className="text-[11px] font-normal text-slate-400 ml-0.5">/콤보</span>
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                {!isOverridden && spec.hasConfiguredPlus ? (
                  <>
                    누적 {spec.spentPlusStones.toLocaleString()} 스톤
                    {spec.nextLevelCost !== null && spec.nextBonusPct !== null && (
                      <span>
                        {' '}· 다음 Lv.{effectivePlusLevel + 1} (+{spec.nextBonusPct.toFixed(2)}% /{' '}
                        {spec.nextLevelCost.toLocaleString()})
                      </span>
                    )}
                  </>
                ) : (
                  <span>과거 구간 검증용 수동 레벨 적용</span>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-amber-300/90 mt-1">
              스톤 탭에 골타플 미입력 · 우측 버튼으로 레벨 지정 가능
            </div>
          )}
        </div>

        {/* 2. 황금 타워 지속시간 */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>황금 타워 지속시간 (1사이클)</span>
            <Clock size={14} className="text-cyan-400" />
          </div>
          {effectiveDurationSec > 0 ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-black font-mono text-cyan-300">
                  {effectiveDurationSec.toFixed(effectiveDurationSec % 1 === 0 ? 0 : 1)}초
                </span>
                {spec.baseCooldownSec !== null && (
                  <span className="text-[11px] font-mono text-slate-500">
                    기본 쿨 {spec.baseCooldownSec}s
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate" title={durationParts.join(' + ')}>
                {!isOverridden && durationParts.length > 0
                  ? durationParts.join(' + ')
                  : '수동 지속시간 기준 적용'}
              </div>
            </>
          ) : (
            <div className="text-xs text-amber-300/90 mt-1">
              스톤/모듈 탭 미입력 · 우측 버튼으로 지속시간 지정 가능
            </div>
          )}
        </div>

        {/* 3. 실측 골타 가동률 */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>선택 구간 골타 가동률</span>
            <Activity size={14} className="text-emerald-400" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-black font-mono text-emerald-300">
              {avgGtUptimePct !== null ? `${avgGtUptimePct.toFixed(2)}%` : '-'}
            </span>
            {isPermaGt && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                무한 골타
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            황금 타워 활성 처치 ÷ 전체 적 처치 기준
          </div>
        </div>
      </div>

      {/* 계산 기준 수동 보정 패널 */}
      {showEditor && (
        <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
              골타플 레벨 (N_eff 역산 기준)
            </label>
            <select
              value={effectivePlusLevel === null ? '' : String(effectivePlusLevel)}
              onChange={(e) => {
                const v = e.target.value;
                onChangePlusLevel(v === '' ? null : parseInt(v, 10));
              }}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-yellow-500"
            >
              <option value="">미선택</option>
              {GT_PLUS_VALUES.map((val, idx) => (
                <option key={idx} value={idx}>
                  Lv.{idx} (+{val.toFixed(2)}%/콤보)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
              황금 타워 지속시간 (초 · 발동수 기준)
            </label>
            <input
              type="number"
              min={15}
              max={150}
              step={0.5}
              value={effectiveDurationSec > 0 ? effectiveDurationSec : ''}
              placeholder="예: 68"
              onChange={(e) => {
                const num = parseFloat(e.target.value);
                onChangeDurationSec(Number.isFinite(num) && num > 0 ? num : null);
              }}
              className="w-28 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <p className="text-[11px] text-slate-500 flex-1 min-w-[200px] leading-relaxed">
            저장된 스톤/모듈 데이터는 변경되지 않습니다. 과거 레벨 구간 기록의{' '}
            <span className="text-slate-300 font-mono">N_eff</span>를 확인하거나 스펙 미입력 상태에서 임시 계산할 때 사용하세요.
          </p>
        </div>
      )}
    </div>
  );
}
