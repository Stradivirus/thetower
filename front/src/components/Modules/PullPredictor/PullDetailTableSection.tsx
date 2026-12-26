/**
 * 파일명: thetower/front/src/components/Modules/PullPredictor/PullDetailTableSection.tsx
 * 용도: 선택한 고정 밴의 상세 에픽 뽑기표 (표시 개수, 모듈 검색, 5성 만들기 시뮬, 전체 500회 표)
 */
import { useMemo } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { RARITY_COLOR, RARITY_NAME } from '../../../utils/modulePullEngine';
import { PULL_RARITY_COLOR, PULL_RARITY_LABEL, type DetailSimData, type LoadedSave } from './types';

interface Props {
  save: LoadedSave;
  detailSim: DetailSimData;
  count: number;
  setCount: (v: number) => void;
  search: string;
  setSearch: (v: string) => void;
  ownedGems: number;
  crafts: Map<number, number>;
  showAllPulls: boolean;
  setShowAllPulls: (fn: (v: boolean) => boolean) => void;
  onResetToSave: () => void;
  onClearCrafts: () => void;
  onToggleCraft: (idx: number, n: number) => void;
}

export default function PullDetailTableSection({
  save,
  detailSim,
  count,
  setCount,
  search,
  setSearch,
  ownedGems,
  crafts,
  showAllPulls,
  setShowAllPulls,
  onResetToSave,
  onClearCrafts,
  onToggleCraft,
}: Props) {
  const q = search.trim().toLowerCase();
  const searchHits = useMemo(() => {
    if (!q) return [];
    return detailSim.epics.filter((e) => e.name.toLowerCase().includes(q));
  }, [detailSim, q]);

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-base font-bold text-white">선택한 고정 밴의 상세 에픽 뽑기표</h3>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onResetToSave}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
          >
            <RotateCcw size={13} /> 세이브 밴 복원
          </button>
          <button
            type="button"
            onClick={() => setShowAllPulls((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              showAllPulls
                ? 'bg-blue-600/30 border-sky-400 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            전체 뽑기(일반/희귀) {showAllPulls ? '숨기기' : '보기'}
          </button>
          {crafts.size > 0 && (
            <button
              type="button"
              onClick={onClearCrafts}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-950/60 hover:bg-amber-900/60 border border-amber-500/40 text-amber-300"
            >
              5성 만들기 초기화 ({crafts.size})
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-400">표시 개수:</span>
        {[50, 100, 300, 1000, 3000].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCount(c)}
            className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
              count === c
                ? 'bg-blue-600/30 border-sky-400 text-white'
                : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {c}뽑
          </button>
        ))}
        <input
          type="number"
          min={10}
          max={10000}
          step={10}
          value={count}
          onChange={(e) => setCount(Math.max(10, Math.min(10000, Math.floor(Number(e.target.value) || 300))))}
          className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100"
        />
        <div className="flex-1" />
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="모듈명 검색 (예: 전술, 무한)"
            className="bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 w-52"
          />
        </div>
      </div>

      {q && (
        <div className="text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2">
          {searchHits.length > 0 ? (
            <>
              <b className="text-amber-300">{search}</b> — 가장 빠른 등장:{' '}
              <b className="text-amber-300">{searchHits[0].n}번째</b> (💎{' '}
              {(searchHits[0].n * 20).toLocaleString('en-US')}){' '}
              {ownedGems >= searchHits[0].n * 20 ? (
                <span className="text-emerald-400 font-semibold">(보유 보석 충분)</span>
              ) : (
                <span className="text-rose-400 font-semibold">
                  (부족 {(searchHits[0].n * 20 - ownedGems).toLocaleString('en-US')})
                </span>
              )}{' '}
              · 총 {searchHits.length}회 ({searchHits.slice(0, 15).map((h) => h.n).join(', ')}
              {searchHits.length > 15 ? '…' : ''})
            </>
          ) : (
            <span>
              {search} — {count}뽑 안에 없음
            </span>
          )}
        </div>
      )}

      <div className="text-sm sm:text-base pb-3 border-b border-slate-800">
        {detailSim.epics[0] ? (
          <>
            다음 에픽:{' '}
            <b className={detailSim.epics[0].forcedEpic ? 'text-amber-300 text-lg' : 'text-purple-300 text-lg'}>
              {detailSim.epics[0].n}번째
            </b>{' '}
            <span className="text-slate-400">
              ({detailSim.epics[0].name} · 💎 {(detailSim.epics[0].n * 20).toLocaleString('en-US')})
            </span>{' '}
            · 범위 내 총 <b className="text-white">{detailSim.epics.length}개</b>
          </>
        ) : (
          <span className="text-slate-400">범위({count}뽑) 내 에픽 없음</span>
        )}
      </div>

      {/* 에픽 리스트 */}
      <div className="max-h-[480px] overflow-y-auto space-y-1 pr-1">
        {(() => {
          const occ = new Map<number, number>();
          const shownCrafted = new Set<number>();
          return detailSim.epics.map((e) => {
            const o = (occ.get(e.idx) || 0) + 1;
            occ.set(e.idx, o);
            const bestR = save.owned.bestRarity.get(e.idx) || 0;
            const rName = bestR ? RARITY_NAME[bestR] : '미보유';
            const cnt = save.owned.counts.get(e.idx) || 0;
            const clr = bestR ? RARITY_COLOR[bestR] : '#7f93a8';
            const is5 = save.owned.fiveStar.has(e.idx);
            const craftedEarlier = shownCrafted.has(e.idx) || (crafts.get(e.idx) === 0 && cnt >= 18);
            const canCraft = !is5 && !craftedEarlier && cnt + o >= 18;
            const checked = crafts.get(e.idx) === e.n;
            if (canCraft && checked) shownCrafted.add(e.idx);
            const isMatch = Boolean(q && e.name.toLowerCase().includes(q));

            return (
              <div
                key={e.n}
                className={`grid grid-cols-1 sm:grid-cols-[150px_190px_1fr] items-center gap-2 px-3 py-1.5 rounded-lg text-sm ${
                  isMatch
                    ? 'bg-amber-500/15 ring-1 ring-amber-400/50'
                    : 'bg-slate-950/40 hover:bg-slate-800/60'
                }`}
              >
                <span className={`font-mono ${e.forcedEpic ? 'text-amber-300 font-bold' : 'text-slate-300'}`}>
                  {e.n} (💎 {(e.n * 20).toLocaleString('en-US')})
                </span>
                <span className="text-purple-300 font-semibold">
                  {e.name} <span className="text-xs text-slate-400 font-normal">{o}번째</span>
                </span>
                <span className="flex items-center gap-3 flex-wrap text-xs">
                  <span style={{ color: clr }}>
                    현재 : {rName} ({cnt})
                  </span>
                  {canCraft && (
                    <label className="inline-flex items-center gap-1 text-amber-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleCraft(e.idx, e.n)}
                        className="accent-amber-400"
                      />
                      5성 만들기{checked ? ` · ${e.n}회 후` : ''}
                    </label>
                  )}
                </span>
              </div>
            );
          });
        })()}
      </div>

      {detailSim.firstPity && (
        <div className="text-xs font-bold text-amber-300">
          천장 확정: {detailSim.firstPity.n}번째에 에픽이 보장됩니다.
        </div>
      )}

      {/* 전체 뽑기 테이블 (최대 500개) */}
      {showAllPulls && (
        <div className="pt-3 border-t border-slate-800 space-y-2">
          <div className="text-xs text-slate-400">
            ※ 방어구 일반/레어 및 코어 레어가 등장하는 시점에서 밴에 따른 스텝 차이가 발생합니다. (최대 500회 표시)
          </div>
          <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-800">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="sticky top-0 bg-slate-950 text-slate-400">
                <tr>
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">등급</th>
                  <th className="py-2 px-3">슬롯</th>
                  <th className="py-2 px-3">모듈명</th>
                  <th className="py-2 px-3">소비 스텝</th>
                  <th className="py-2 px-3">비고</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {detailSim.rows.slice(0, 500).map((r) => {
                  const shiftMark =
                    r.type === '방어구' && r.rarity === 1 && r.totalSteps < 4
                      ? '방어 일반 -1'
                      : r.type === '방어구' && r.rarity === 2 && r.totalSteps < 10
                        ? `방어 레어 -${10 - r.totalSteps}`
                        : r.type === '코어' && r.rarity === 2 && r.totalSteps < 10
                          ? `코어 레어 -${10 - r.totalSteps}`
                          : '';
                  return (
                    <tr key={r.n} className="hover:bg-slate-800/40">
                      <td className="py-1.5 px-3 font-mono text-slate-400">{r.n}</td>
                      <td className={`py-1.5 px-3 ${PULL_RARITY_COLOR[r.rarity]}`}>{PULL_RARITY_LABEL[r.rarity]}</td>
                      <td className="py-1.5 px-3 text-slate-300">{r.type}</td>
                      <td className="py-1.5 px-3 text-white">{r.name}</td>
                      <td className="py-1.5 px-3 text-slate-300">{r.totalSteps}</td>
                      <td className="py-1.5 px-3 text-slate-400">
                        {r.forcedEpic ? '에픽 천장' : r.forcedRare ? '10연차 희귀' : ''}
                        {shiftMark ? ` ${shiftMark}` : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
