/**
 * 파일명: thetower/front/src/components/Modules/PullPredictor/PullMatrixAndBans.tsx
 * 용도: 고정 밴 5×3 비교 매트릭스 + 방어구/코어 밴 직접 테스트 토글 패널
 */
import {
  ARMOR_COMMON_IDS,
  ARMOR_PATTERNS,
  ARMOR_RARE_IDS,
  CORE_COMMON_IDS,
  CORE_MODES,
  CORE_RARE_IDS,
  SUBSTAT_CLUSTER_NAMES,
} from '../../../utils/modulePullEngine';
import type { LoadedSave, MatrixData } from './types';

interface Props {
  save: LoadedSave;
  matrixData: MatrixData;
  currentArmorPat: number;
  coreMode: number;
  armorBans: number[];
  coreBans: number[];
  savedCoreCR: number[];
  onSelectMatrixCell: (armorSample: number[], coreModeId: number) => void;
  onToggleArmorBan: (id: number) => void;
  onToggleCoreBan: (id: number) => void;
  onSelectCoreMode: (cmId: number) => void;
}

export default function PullMatrixAndBans({
  save,
  matrixData,
  currentArmorPat,
  coreMode,
  armorBans,
  coreBans,
  savedCoreCR,
  onSelectMatrixCell,
  onToggleArmorBan,
  onToggleCoreBan,
  onSelectCoreMode,
}: Props) {
  return (
    <>
      {/* 4. 고정 밴 5x3 비교 매트릭스 */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-white">고정 밴 15개 테이블 비교 (가장 빨리 나오는 순 강조)</h3>
          <span className="text-xs text-slate-400">
            중간 변경이 귀찮을 때! 시작 전 밴 1번만 고정하고 끝까지 쭉 뽑는 방식 · 셀 클릭 시 아래 상세표 전환
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-950 text-slate-300">
                <th className="border border-slate-800 p-2.5 text-left min-w-[170px]">방어구 밴 패턴</th>
                {CORE_MODES.map((cm) => (
                  <th key={cm.id} className="border border-slate-800 p-2.5 text-left min-w-[200px]">
                    {cm.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrixData.rows.map((row) => {
                const ap = row[0].ap;
                return (
                  <tr key={ap.id}>
                    <th className="border border-slate-800 bg-slate-950/70 p-2.5 text-left align-top">
                      <div className="text-slate-100 font-bold">{ap.label}</div>
                      <div className="text-[11px] text-slate-400 font-normal mt-0.5">{ap.desc}</div>
                    </th>
                    {row.map((cell) => {
                      const isSelected = cell.ap.id === currentArmorPat && cell.cm.id === coreMode;
                      const isSaved = cell.ap.id === save.savedArmorPattern && cell.cm.id === save.savedCoreMode;
                      const isFastest = cell.firstN === matrixData.minFirst && Number.isFinite(matrixData.minFirst);
                      const fm = cell.firstMatch;
                      return (
                        <td
                          key={cell.cm.id}
                          onClick={() => onSelectMatrixCell([...cell.ap.sample], cell.cm.id)}
                          className={`border border-slate-800 p-2.5 align-top cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-950/70 ring-2 ring-inset ring-sky-400'
                              : isFastest
                                ? 'bg-emerald-950/35 hover:bg-emerald-950/55'
                                : 'bg-slate-950/40 hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-bold text-purple-300 text-sm">
                              {fm ? `${fm.n}번째 ${fm.name}${fm.forcedEpic ? ' (천장)' : ''}` : `${matrixData.simCount}뽑 내 없음`}
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              {isSaved && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-950 text-sky-300 border border-sky-500/40">
                                  세이브
                                </span>
                              )}
                              {isFastest && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                                  최단
                                </span>
                              )}
                            </span>
                          </div>
                          {fm && (
                            <div className="text-amber-300 font-bold mt-1">
                              💎 {(fm.n * 20).toLocaleString('en-US')}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-400 mt-1">
                            {matrixData.simCount}뽑 총 {cell.epicsCount}개
                            {cell.firstAny && (!fm || cell.firstAny.n < fm.n)
                              ? ` · 전체 첫 에픽 ${cell.firstAny.n}번째(${cell.firstAny.name})`
                              : ''}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. 고정 밴 조합 직접 테스트 */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-white">고정 밴 조합 직접 테스트</h3>
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-purple-500/40 text-xs text-slate-200">
            현재 선택: <b className="text-purple-300">{ARMOR_PATTERNS[currentArmorPat].label}</b> +{' '}
            <b className="text-purple-300">{(CORE_MODES.find((m) => m.id === coreMode) || CORE_MODES[0]).label}</b>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 방어구 밴 */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-sm font-bold text-sky-300">
              <span>방어구 밴 (최대 4칸 · 일반/지뢰만 영향)</span>
              <span className="font-mono text-xs text-slate-400">{armorBans.length}/4</span>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">일반 시작 (3종 — 3개 다 밴하면 방어 일반 4→3스텝):</div>
              <div className="flex flex-wrap gap-1.5">
                {ARMOR_COMMON_IDS.map((id) => {
                  const on = armorBans.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onToggleArmorBan(id)}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                        on
                          ? 'bg-rose-950/70 border-rose-500/70 text-rose-200 font-bold'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {on ? '✕ ' : '+ '}
                      {SUBSTAT_CLUSTER_NAMES[id]}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">
                지뢰/레어 시작 (3종 — 일반+지뢰 합계 3밴→레어9스텝, 4밴→레어8스텝):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ARMOR_RARE_IDS.map((id) => {
                  const on = armorBans.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onToggleArmorBan(id)}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                        on
                          ? 'bg-rose-950/70 border-rose-500/70 text-rose-200 font-bold'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {on ? '✕ ' : '+ '}
                      {SUBSTAT_CLUSTER_NAMES[id]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 코어 밴 */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-sm font-bold text-purple-300">
              <span>코어 밴 (최대 7칸 · 일반 8종 + 레어 1종만 영향)</span>
              <span className="font-mono text-xs text-slate-400">{coreBans.length}/7</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CORE_MODES.map((cm) => (
                <button
                  key={cm.id}
                  type="button"
                  onClick={() => onSelectCoreMode(cm.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    coreMode === cm.id
                      ? 'bg-blue-600/30 border-sky-400 text-white'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {cm.label}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">일반 시작 (8종) + 레어 시작 (1종):</div>
              <div className="flex flex-wrap gap-1.5">
                {[...CORE_COMMON_IDS, ...CORE_RARE_IDS].map((id) => {
                  const on = coreBans.includes(id);
                  const isRare = CORE_RARE_IDS.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onToggleCoreBan(id)}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                        on
                          ? 'bg-rose-950/70 border-rose-500/70 text-rose-200 font-bold'
                          : isRare
                            ? 'bg-slate-900 border-sky-500/40 text-sky-300 hover:border-sky-400'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {on ? '✕ ' : '+ '}
                      {SUBSTAT_CLUSTER_NAMES[id]}
                      {isRare ? ' (레어)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="text-[11px] text-slate-500">
              현재 세이브 코어 일반·레어 밴({savedCoreCR.length}개):{' '}
              {savedCoreCR.map((id) => SUBSTAT_CLUSTER_NAMES[id]).join(', ') || '없음'}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
