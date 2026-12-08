/**
 * 파일명: thetower/front/src/components/Analysis/GtPlus/GtPlusFilterBar.tsx
 * 용도: 골타플 · 뎀슬 분석 탭의 티어 / 최근 판수 / 최소 웨이브 / 토너 제외 필터 바
 */
import { Filter } from 'lucide-react';

export type RunRangeOption = '10' | '20' | '50' | 'all';

const RUN_RANGE_OPTIONS: Array<{ value: RunRangeOption; label: string }> = [
  { value: '10', label: '최근 10판' },
  { value: '20', label: '최근 20판' },
  { value: '50', label: '최근 50판' },
  { value: 'all', label: '전체' },
];

const MIN_WAVE_OPTIONS = [0, 2000, 3500, 5000];

interface GtPlusFilterBarProps {
  activeTier: string;
  tierOptions: Array<{ tier: string; count: number }>;
  totalItemCount: number;
  runRange: RunRangeOption;
  minWave: number;
  excludeTournament: boolean;
  filteredCount: number;
  onChangeTier: (tier: string) => void;
  onChangeRunRange: (range: RunRangeOption) => void;
  onChangeMinWave: (wave: number) => void;
  onChangeExcludeTournament: (exclude: boolean) => void;
}

export default function GtPlusFilterBar({
  activeTier,
  tierOptions,
  totalItemCount,
  runRange,
  minWave,
  excludeTournament,
  filteredCount,
  onChangeTier,
  onChangeRunRange,
  onChangeMinWave,
  onChangeExcludeTournament,
}: GtPlusFilterBarProps) {
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
          <Filter size={13} className="text-yellow-400" />
          <span>분석 구간</span>
        </div>

        {/* 티어 선택 */}
        <select
          value={activeTier}
          onChange={(e) => onChangeTier(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-white focus:outline-none focus:border-yellow-500"
        >
          <option value="all">전체 티어 ({totalItemCount})</option>
          {tierOptions.map((opt) => (
            <option key={opt.tier} value={opt.tier}>
              {opt.tier} ({opt.count}판)
            </option>
          ))}
        </select>

        {/* 최근 판수 선택 */}
        <div className="inline-flex bg-slate-950 border border-slate-800 rounded-lg p-0.5 gap-0.5">
          {RUN_RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangeRunRange(opt.value)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                runRange === opt.value
                  ? 'bg-yellow-500/20 text-yellow-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* 최소 웨이브 필터 */}
        <div className="inline-flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 gap-0.5">
          {MIN_WAVE_OPTIONS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onChangeMinWave(w)}
              className={`px-2 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors ${
                minWave === w
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-500 hover:text-slate-200'
              }`}
            >
              {w === 0 ? '전체 W' : `W${w.toLocaleString()}+`}
            </button>
          ))}
        </div>
      </div>

      {/* 토너 제외 토글 + 필터 결과 건수 */}
      <div className="flex items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={excludeTournament}
            onChange={(e) => onChangeExcludeTournament(e.target.checked)}
            className="rounded border-slate-600 bg-slate-950 text-yellow-500 focus:ring-yellow-500/40"
          />
          <span>토너 제외</span>
        </label>
        <span className="text-xs font-mono text-slate-500">
          대상 <span className="text-slate-200 font-bold">{filteredCount}</span>판
        </span>
      </div>
    </div>
  );
}
