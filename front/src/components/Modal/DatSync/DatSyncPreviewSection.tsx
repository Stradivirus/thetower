/**
 * 파일명: thetower/front/src/components/Modal/DatSync/DatSyncPreviewSection.tsx
 * 용도: playerInfo.dat 분석 결과 미리보기, 신규 전투 일괄 뎀슬·개별 메모 입력, 선택 항목 DB 반영 카드
 */
import {
  Box,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
  Swords,
  Triangle,
  Trophy,
} from 'lucide-react';
import type { ParsedPreview } from './types';

const QUICK_SLIDERS = [0, 17, 18, 19, 20, 21];
const ALL_SLIDERS = Array.from({ length: 36 }, (_, i) => i);

interface Props {
  preview: ParsedPreview;
  syncBattles: boolean;
  setSyncBattles: (v: boolean) => void;
  syncTiers: boolean;
  setSyncTiers: (v: boolean) => void;
  syncModules: boolean;
  setSyncModules: (v: boolean) => void;
  syncStones: boolean;
  setSyncStones: (v: boolean) => void;
  sliderNoteLevel: number | null;
  perRunNotes: Record<string, string>;
  setPerRunNotes: (fn: (prev: Record<string, string>) => Record<string, string>) => void;
  onApplyBulkSlider: (lv: number | null) => void;
  isApplying: boolean;
  onApplySync: () => void;
  onClose: () => void;
}

export default function DatSyncPreviewSection({
  preview,
  syncBattles,
  setSyncBattles,
  syncTiers,
  setSyncTiers,
  syncModules,
  setSyncModules,
  syncStones,
  setSyncStones,
  sliderNoteLevel,
  perRunNotes,
  setPerRunNotes,
  onApplyBulkSlider,
  isApplying,
  onApplySync,
  onClose,
}: Props) {
  const tzSkippedCount = preview.dryRunResult.skipped_items.filter(
    (s) => s.reason === 'timezone_shift_match'
  ).length;
  const newInsertedDateSet = new Set(preview.dryRunResult.inserted_dates || []);
  const newReportsList = preview.reports
    .filter((r) => newInsertedDateSet.has(r.battle_date))
    .sort((a, b) => b.battle_date.localeCompare(a.battle_date));
  const newDissonanceCount = newReportsList.filter((r) => r.notes?.startsWith('Dissonant -')).length;
  const newTourneyCount = newReportsList.filter((r) => r.is_tournament).length;

  return (
    <div className="bg-slate-950/70 border border-slate-700/80 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-800">
        <div className="text-base font-bold text-white">
          동기화 미리보기 · <span className="text-blue-400">{preview.sourceName}</span>
        </div>
        {preview.updatedAtText && (
          <span className="text-xs font-mono text-slate-400">
            수정 시각: {preview.updatedAtText}
          </span>
        )}
      </div>

      <div className="space-y-3">
        {/* 전투 기록 */}
        <div className="p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 space-y-2.5">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={syncBattles}
              onChange={(e) => setSyncBattles(e.target.checked)}
              className="mt-1 w-4 h-4 accent-blue-500"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <Swords size={16} className="text-blue-400" /> 전투 기록 (battleHistory)
                </span>
                <span className="text-sm font-mono">
                  <b className="text-emerald-400">신규 {preview.dryRunResult.inserted_count}건</b>
                  <span className="text-slate-400"> / 중복 스킵 {preview.dryRunResult.skipped_count}건</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1.5">
                최근 {preview.reports.length}판 분석 · 불협화음·토너 자동 메모 · ±2분 및 시간대 차이(±24시간) 중복 차단
                {tzSkippedCount > 0 && (
                  <span className="text-amber-400"> · 시간대 차이 중복 {tzSkippedCount}건 감지</span>
                )}
                {(newDissonanceCount > 0 || newTourneyCount > 0) && (
                  <span className="text-purple-300">
                    {' '}· 신규 중 {newDissonanceCount > 0 ? `불협화음 ${newDissonanceCount}건` : ''}
                    {newDissonanceCount > 0 && newTourneyCount > 0 ? ' / ' : ''}
                    {newTourneyCount > 0 ? `토너 ${newTourneyCount}건` : ''} 자동 태그
                  </span>
                )}
              </p>
            </div>
          </label>

          {/* 신규 일반 전투 일괄 뎀슬 선택 + 판별 개별 메모 리스트 */}
          {syncBattles && preview.dryRunResult.inserted_count > 0 && (
            <div className="pl-7 pt-2.5 border-t border-slate-800/80 space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold shrink-0">
                  <SlidersHorizontal size={13} /> 일반 전투 일괄 뎀슬:
                </span>
                <button
                  type="button"
                  onClick={() => onApplyBulkSlider(null)}
                  className={`px-2 py-1 rounded-md border font-semibold transition-colors ${
                    sliderNoteLevel === null
                      ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  비움 (상속)
                </button>
                {QUICK_SLIDERS.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => onApplyBulkSlider(lv)}
                    className={`px-2 py-1 rounded-md border font-mono font-semibold transition-colors ${
                      sliderNoteLevel === lv
                        ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-emerald-500/40'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
                <select
                  value={sliderNoteLevel === null ? '' : String(sliderNoteLevel)}
                  onChange={(e) => onApplyBulkSlider(e.target.value === '' ? null : Number(e.target.value))}
                  className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  title="0~35 전체 뎀슬 선택"
                >
                  <option value="">전체 (0~35)</option>
                  {ALL_SLIDERS.map((lv) => (
                    <option key={lv} value={lv}>
                      뎀슬 {lv}
                    </option>
                  ))}
                </select>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {newReportsList.map((r) => {
                  const shortDate = r.battle_date.slice(5, 16).replace('T', ' ');
                  const noteVal = perRunNotes[r.battle_date] ?? '';
                  return (
                    <div
                      key={r.battle_date}
                      className="flex items-center gap-2 bg-slate-950/70 border border-slate-800/90 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 w-[86px]">
                        {shortDate}
                      </span>
                      <span className="text-[11px] font-bold text-cyan-300 shrink-0 w-[76px]">
                        T{r.tier} W{r.wave}
                      </span>
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setPerRunNotes((prev) => ({
                            ...prev,
                            [r.battle_date]: e.target.value,
                          }))
                        }
                        placeholder="메모 비움 (기존 뎀슬 상속)"
                        className="flex-1 min-w-0 bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                      />
                      <div className="hidden sm:flex items-center gap-1 shrink-0">
                        {[0, 19, 20].map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            onClick={() =>
                              setPerRunNotes((prev) => ({
                                ...prev,
                                [r.battle_date]: `뎀슬 ${lv}`,
                              }))
                            }
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border transition-colors ${
                              noteVal === `뎀슬 ${lv}`
                                ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-emerald-300'
                            }`}
                            title={`이 판에 '뎀슬 ${lv}' 입력`}
                          >
                            {lv}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 티어 최고 기록 */}
        <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={syncTiers}
            onChange={(e) => setSyncTiers(e.target.checked)}
            className="mt-1 w-4 h-4 accent-yellow-500"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Trophy size={16} className="text-yellow-400" /> 티어 최고 기록
              </span>
              <span className="text-sm font-mono text-yellow-300 font-semibold">
                서버 갱신 {preview.dryRunResult.tier_updated_count}개 티어
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              세이브 내 {Object.keys(preview.highestWaves).length}개 티어 최고 웨이브 확인
            </p>
          </div>
        </label>

        {/* 모듈 관리 */}
        <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={syncModules}
            onChange={(e) => setSyncModules(e.target.checked)}
            className="mt-1 w-4 h-4 accent-amber-500"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Box size={16} className="text-amber-400" /> 모듈 인벤토리 · 장착 · 프리셋
              </span>
              <span className="text-sm font-mono">
                {preview.moduleDiffCount > 0 ? (
                  <span className="text-amber-300 font-bold">
                    변경 {preview.moduleDiffCount}건 · {preview.modules.ownedUniqueCount}종 ({preview.modules.totalInstancesCount}개)
                  </span>
                ) : (
                  <span className="text-slate-400">
                    최신 상태 (변경 없음) · {preview.modules.ownedUniqueCount}종
                  </span>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              장착 {preview.modules.equippedCount}슬롯 · 프리셋 {preview.modules.presetsCount}개 · 서브옵션 전체 자동 매핑
            </p>
          </div>
        </label>

        {/* 스톤 계산기 */}
        <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={syncStones}
            onChange={(e) => setSyncStones(e.target.checked)}
            className="mt-1 w-4 h-4 accent-green-500"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Triangle size={16} className="text-green-400" /> 스톤 진행도 (UW · 카드 · 보조모듈)
              </span>
              <span className="text-sm font-mono">
                {preview.progressDiffCount > 0 ? (
                  <span className="text-green-300 font-bold">
                    변경 {preview.progressDiffCount}건 · UW {preview.progress.unlockedUwCount} · UW+ {preview.progress.unlockedPlusCount} · 카드 {preview.progress.cardMasteryCount}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    최신 상태 (변경 없음) · UW {preview.progress.unlockedUwCount} · 카드 {preview.progress.cardMasteryCount}
                  </span>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-2 flex-wrap">
              <span>보조 모듈 {preview.progress.unlockedAssistCount}/4 슬롯 반영</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                <ShieldCheck size={12} />
                스톤 계획표({preview.progress.preservedPlanCount}건) 및 연구 토글 보존
              </span>
              {preview.progress.consumedPlanCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 font-semibold">
                  계획표 자동 완료 -{preview.progress.consumedPlanCount}건
                </span>
              )}
            </p>
          </div>
        </label>
      </div>

      {/* 적용 버튼 */}
      <div className="flex items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
        >
          닫기
        </button>
        <button
          type="button"
          onClick={onApplySync}
          disabled={isApplying || (!syncBattles && !syncTiers && !syncModules && !syncStones)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white shadow-lg shadow-blue-600/20 transition-all"
        >
          {isApplying ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
          선택 항목 DB에 반영
        </button>
      </div>
    </div>
  );
}
