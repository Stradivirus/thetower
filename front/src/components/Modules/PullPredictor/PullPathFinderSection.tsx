/**
 * 파일명: thetower/front/src/components/Modules/PullPredictor/PullPathFinderSection.tsx
 * 용도: BFS 최단 에픽 경로 탐색기(옵션 컨트롤 + 경로 카드 목록 + 실전 대조표)
 */
import { Fragment } from 'react';
import { Zap } from 'lucide-react';
import {
  ARMOR_PATTERNS,
  CORE_MODES,
  formatRangeGuide,
  MODULE_NAME_BY_INDEX,
  type EpicPathResult,
} from '../../../utils/modulePullEngine';
import { PULL_RARITY_COLOR, PULL_RARITY_LABEL } from './types';

interface Props {
  pfTarget: string;
  setPfTarget: (v: string) => void;
  pfChain: number;
  setPfChain: (v: number) => void;
  pfMaxSw: number;
  setPfMaxSw: (v: number) => void;
  pfUnit: number;
  setPfUnit: (v: number) => void;
  pfAllowCore: boolean;
  setPfAllowCore: (v: boolean) => void;
  pfMaxPulls: number;
  setPfMaxPulls: (v: number) => void;
  non5Epics: number[];
  fiveStarEpics: number[];
  items: EpicPathResult[];
  ms: number;
  selectedPathIdx: number;
  setSelectedPathIdx: (idx: number) => void;
}

export default function PullPathFinderSection({
  pfTarget,
  setPfTarget,
  pfChain,
  setPfChain,
  pfMaxSw,
  setPfMaxSw,
  pfUnit,
  setPfUnit,
  pfAllowCore,
  setPfAllowCore,
  pfMaxPulls,
  setPfMaxPulls,
  non5Epics,
  fiveStarEpics,
  items,
  ms,
  selectedPathIdx,
  setSelectedPathIdx,
}: Props) {
  const selectedPath = items[selectedPathIdx] || items[0] || null;

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Zap size={18} className="text-amber-400" /> 최단 에픽 경로 탐색기 (최소 보석 · BFS 정확 탐색)
        </h3>
        <span className="text-xs text-slate-400">
          뽑기 중간에 밴 옵션을 바꿔가며 보석을 최대한 아끼는 방식
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">목표:</span>
          <select
            value={pfTarget}
            onChange={(e) => setPfTarget(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
          >
            <option value="any">전체 에픽 아무거나</option>
            <option value="non5">미완성(비5성) 에픽 아무거나</option>
            {non5Epics.length > 0 && (
              <optgroup label="미완성 (비5성)">
                {non5Epics.map((id) => (
                  <option key={id} value={String(id)}>
                    {MODULE_NAME_BY_INDEX[id]}
                  </option>
                ))}
              </optgroup>
            )}
            {fiveStarEpics.length > 0 && (
              <optgroup label="보유 5성">
                {fiveStarEpics.map((id) => (
                  <option key={id} value={String(id)}>
                    {MODULE_NAME_BY_INDEX[id]}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">연속:</span>
          <select
            value={pfChain}
            onChange={(e) => setPfChain(Number(e.target.value))}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
          >
            <option value={1}>1개 (전환 횟수별 비교)</option>
            <option value={3}>3개 연속 최단</option>
            <option value={5}>5개 연속 최단</option>
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">최대 전환:</span>
          <select
            value={pfMaxSw}
            onChange={(e) => setPfMaxSw(Number(e.target.value))}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
          >
            <option value={0}>0회 (고정 밴)</option>
            <option value={1}>1회까지</option>
            <option value={2}>2회까지</option>
            <option value={3}>3회까지</option>
            <option value={99}>무제한 (최단)</option>
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">단위:</span>
          <select
            value={pfUnit}
            onChange={(e) => setPfUnit(Number(e.target.value))}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
          >
            <option value={1}>단뽑 허용</option>
            <option value={10}>10연차만</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700">
          <input
            type="checkbox"
            checked={pfAllowCore}
            onChange={(e) => setPfAllowCore(e.target.checked)}
            className="accent-purple-500"
          />
          <span>코어 밴 변경 포함</span>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">상한:</span>
          <input
            type="number"
            min={10}
            max={300}
            step={10}
            value={pfMaxPulls}
            onChange={(e) => setPfMaxPulls(Math.max(10, Math.min(300, Number(e.target.value) || 150)))}
            className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
          />
        </label>
      </div>

      {/* 탐색 결과 */}
      {items.length === 0 ? (
        <div className="text-xs text-slate-400 py-2">
          {pfMaxPulls}뽑 이내에 조건을 만족하는 에픽 경로가 없습니다. 상한 뽑기 수나 최대 전환 횟수를 늘려보세요. ({ms}ms)
        </div>
      ) : (
        <div className="space-y-2.5">
          {pfChain > 1 ? (
            <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-blue-950/40 border border-blue-500/30 text-sm">
              <span>
                연속 최단 <b className="text-white">{items.length}개 에픽</b> 완료 ({ms}ms)
              </span>
              <span>
                총 소모:{' '}
                <b className="text-amber-300">
                  {items[items.length - 1].cumPulls}뽑 (💎{' '}
                  {(items[items.length - 1].cumGems || 0).toLocaleString('en-US')})
                </b>
              </span>
              <span>
                에픽 1개당 평균:{' '}
                <b className="text-emerald-300">
                  {((items[items.length - 1].cumPulls || 0) / items.length).toFixed(1)}뽑 (💎{' '}
                  {Math.round((items[items.length - 1].cumGems || 0) / items.length).toLocaleString('en-US')})
                </b>
              </span>
            </div>
          ) : (
            <div className="text-xs text-slate-400">
              탐색 완료 ({ms}ms) · 전환 횟수별 최단 경로 {items.length}개 (클릭하면 아래 실전 대조표 표시)
            </div>
          )}

          {items.map((p, idx) => {
            const isSel = idx === selectedPathIdx;
            return (
              <div
                key={`${p.step || 0}-${idx}-${p.pull}-${p.switches}`}
                onClick={() => setSelectedPathIdx(idx)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all space-y-2 ${
                  isSel
                    ? 'bg-slate-800/90 border-amber-400/70 shadow-lg'
                    : 'bg-slate-950/60 border-slate-800 hover:border-blue-500/50 hover:bg-slate-900/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm sm:text-base font-bold text-purple-300">
                      {pfChain > 1 ? `[${p.step}번째 에픽 · 누적 ${p.cumPulls}뽑] ` : ''}
                      {p.pull}뽑 만에 {p.name}
                      {p.forcedEpic ? ' (천장)' : ''}
                    </span>
                    <span className="text-sm font-bold text-amber-300">
                      💎 {(p.pull * 20).toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span
                      className={`px-2 py-0.5 rounded border ${
                        p.preSw
                          ? 'bg-blue-950/80 text-sky-300 border-sky-500/40'
                          : 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                      }`}
                    >
                      {p.preSw ? '시작 전 밴 변경' : '직전 밴 그대로'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-purple-950/80 text-purple-200 border border-purple-500/40">
                      중간 전환 {p.switches}회
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-200">
                  {p.schedule.map((seg, si) => {
                    const toPull = si + 1 < p.schedule.length ? p.schedule[si + 1].fromPull - 1 : p.pull;
                    const ap = ARMOR_PATTERNS[seg.armorPat];
                    const cm = CORE_MODES.find((m) => m.id === seg.coreMode)!;
                    return (
                      <span key={si} className="inline-flex items-center gap-1.5">
                        {si > 0 && <span className="text-amber-400 font-bold">➔</span>}
                        <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                          <b className="text-sky-300">{si + 1}단계</b> {formatRangeGuide(seg.fromPull, toPull, pfUnit)} →{' '}
                          <b className="text-white">
                            {ap.short}
                            {pfAllowCore ? ` + ${cm.short}` : ''}
                          </b>
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* 실전 대조표 */}
          {selectedPath && (
            <div className="mt-3 p-4 rounded-xl bg-slate-950/80 border border-slate-700/80 space-y-2.5">
              <div className="text-xs sm:text-sm font-bold text-sky-300">
                실전 대조표 ({pfChain > 1 ? `${selectedPath.step}번째 에픽 구간 ` : ''}#1 ~ #{selectedPath.pull}{' '}
                {selectedPath.name}) — 게임에서 1~2뽑 결과가 아래 모듈명과 일치하는지 확인하며 진행하세요
              </div>
              <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-800">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="sticky top-0 bg-slate-900 text-slate-400">
                    <tr>
                      <th className="py-2 px-3">회차</th>
                      <th className="py-2 px-3">등급</th>
                      <th className="py-2 px-3">슬롯</th>
                      <th className="py-2 px-3">나오는 모듈</th>
                      <th className="py-2 px-3">스텝</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    <tr className="bg-amber-500/15 text-amber-300 font-bold">
                      <td colSpan={5} className="py-2 px-3 text-center">
                        ▶ 시작 세팅: {ARMOR_PATTERNS[selectedPath.schedule[0].armorPat].label} (
                        {ARMOR_PATTERNS[selectedPath.schedule[0].armorPat].recipe})
                        {pfAllowCore
                          ? ` / ${(CORE_MODES.find((m) => m.id === selectedPath.schedule[0].coreMode) || CORE_MODES[0]).label}`
                          : ''}
                      </td>
                    </tr>
                    {selectedPath.rows.map((r) => {
                      const sw = selectedPath.schedule.slice(1).find((s) => s.fromPull === r.n);
                      return (
                        <Fragment key={r.n}>
                          {sw && (
                            <tr className="bg-amber-500/15 text-amber-300 font-bold">
                              <td colSpan={5} className="py-2 px-3 text-center">
                                ⚡ 여기서 밴 변경! ({r.n - 1}뽑 직후) → {ARMOR_PATTERNS[sw.armorPat].label} (
                                {ARMOR_PATTERNS[sw.armorPat].recipe})
                                {pfAllowCore
                                  ? ` / ${(CORE_MODES.find((m) => m.id === sw.coreMode) || CORE_MODES[0]).label}`
                                  : ''}
                              </td>
                            </tr>
                          )}
                          <tr
                            className={r.n === selectedPath.pull ? 'bg-purple-500/20 font-bold' : 'hover:bg-slate-900/60'}
                          >
                            <td className="py-1.5 px-3 font-mono text-slate-400">#{r.n}</td>
                            <td className={`py-1.5 px-3 ${PULL_RARITY_COLOR[r.rarity]}`}>{PULL_RARITY_LABEL[r.rarity]}</td>
                            <td className="py-1.5 px-3 text-slate-300">{r.type}</td>
                            <td className="py-1.5 px-3 text-white">{r.name}</td>
                            <td className="py-1.5 px-3 text-slate-400">
                              {r.totalSteps}스텝{r.n === selectedPath.pull ? ' 🎯 목표 도달!' : ''}
                            </td>
                          </tr>
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
