/**
 * 파일명: thetower/front/src/components/Analysis/GtPlusAnalysisTab.tsx
 * 용도: 분석 페이지 내 골타플(Golden Tower+) 핵심 KPI & 스펙 요약 탭 컨테이너
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coins, Filter } from 'lucide-react';
import { getGtPlusAnalysis } from '../../api/reports';
import { useGameData } from '../../contexts/GameDataContext';
import type { GtPlusAnalysisItem } from '../../types/report';
import {
  GT_PLUS_VALUES,
  analyzeGtPlusRun,
  deriveGtPlusSpec,
  normalizeTierLabel,
  parseTierOrder,
  summarizeGtPlusRuns,
} from '../../utils/gtPlusAnalysis';
import {
  analyzeDamageSliders,
  buildCarryForwardSliderMap,
} from '../../utils/damageSliderAnalysis';
import GtPlusSpecCard from './GtPlus/GtPlusSpecCard';
import GtPlusKpiCards from './GtPlus/GtPlusKpiCards';
import DamageSliderSection from './GtPlus/DamageSliderSection';
import GtPlusRunDetailCard from './GtPlus/GtPlusRunDetailCard';
import GtPlusRunTable from './GtPlus/GtPlusRunTable';

type RunRangeOption = '10' | '20' | '50' | 'all';

const RUN_RANGE_OPTIONS: Array<{ value: RunRangeOption; label: string }> = [
  { value: '10', label: '최근 10판' },
  { value: '20', label: '최근 20판' },
  { value: '50', label: '최근 50판' },
  { value: 'all', label: '전체' },
];

const MIN_WAVE_OPTIONS = [0, 2000, 3500, 5000];

export default function GtPlusAnalysisTab() {
  const navigate = useNavigate();
  const { progress, modules } = useGameData();

  const [items, setItems] = useState<GtPlusAnalysisItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTier, setSelectedTier] = useState<string>('auto');
  const [runRange, setRunRange] = useState<RunRangeOption>('20');
  const [excludeTournament, setExcludeTournament] = useState(true);
  const [minWave, setMinWave] = useState<number>(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // 스펙 임시 보정 상태 (null이면 내 스펙 사용)
  const [overridePlusLevel, setOverridePlusLevel] = useState<number | null>(null);
  const [overrideDurationSec, setOverrideDurationSec] = useState<number | null>(null);
  const [onlyCurrentEpoch, setOnlyCurrentEpoch] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    getGtPlusAnalysis()
      .then((rows) => {
        if (!active) return;
        setItems(rows);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : '골타플 분석 데이터를 불러오지 못했습니다.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // 1. 사용자 진행도/모듈 기반 스펙 도출
  const spec = useMemo(() => deriveGtPlusSpec(progress, modules), [progress, modules]);

  const effectivePlusLevel =
    overridePlusLevel !== null ? overridePlusLevel : spec.gtPlusDisplayLevel;
  const effectiveBonusPct =
    effectivePlusLevel !== null
      ? GT_PLUS_VALUES[Math.min(effectivePlusLevel, GT_PLUS_VALUES.length - 1)] || 0
      : 0;
  const effectiveDurationSec =
    overrideDurationSec !== null ? overrideDurationSec : spec.totalDurationSec;
  const isOverridden = overridePlusLevel !== null || overrideDurationSec !== null;

  // 2. 보유 티어 목록 및 기본 주력 파밍 티어 자동 결정
  const { tierOptions, defaultTier } = useMemo(() => {
    const counts = new Map<string, number>();
    const recentFarmingCounts = new Map<string, number>();

    let farmingSeen = 0;
    for (const item of items) {
      const label = normalizeTierLabel(item.tier);
      counts.set(label, (counts.get(label) || 0) + 1);
      if (!item.is_tournament && farmingSeen < 20) {
        recentFarmingCounts.set(label, (recentFarmingCounts.get(label) || 0) + 1);
        farmingSeen += 1;
      }
    }

    const sortedTiers = Array.from(counts.entries())
      .sort((a, b) => parseTierOrder(b[0]) - parseTierOrder(a[0]))
      .map(([tier, count]) => ({ tier, count }));

    let bestTier = 'all';
    let bestCount = 0;
    for (const [tier, count] of recentFarmingCounts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestTier = tier;
      }
    }
    if (bestTier === 'all' && sortedTiers.length > 0) {
      bestTier = sortedTiers[0].tier;
    }

    return { tierOptions: sortedTiers, defaultTier: bestTier };
  }, [items]);

  const activeTier = selectedTier === 'auto' ? defaultTier : selectedTier;

  // 3. 필터링 + 판별 골타플 분석 계산
  const filteredRuns = useMemo(() => {
    const filtered = items.filter((item) => {
      if (excludeTournament && item.is_tournament) return false;
      if (activeTier !== 'all' && normalizeTierLabel(item.tier) !== activeTier) {
        return false;
      }
      if (minWave > 0 && item.wave < minWave) return false;
      return true;
    });

    const sliced =
      runRange === 'all' ? filtered : filtered.slice(0, parseInt(runRange, 10));

    return sliced.map((item) =>
      analyzeGtPlusRun(item, effectiveBonusPct, effectiveDurationSec)
    );
  }, [
    items,
    excludeTournament,
    activeTier,
    minWave,
    runRange,
    effectiveBonusPct,
    effectiveDurationSec,
  ]);

  // 4. 선택 구간 KPI 요약
  const summary = useMemo(() => summarizeGtPlusRuns(filteredRuns), [filteredRuns]);

  // 4-1. 전체 기록 기준 티어별 시간순 뎀슬 유지(Carry-Forward) 맵 + 뎀슬 분석
  const sliderMap = useMemo(() => buildCarryForwardSliderMap(items), [items]);
  const basePlusLevel = spec.hasConfiguredPlus ? spec.gtPlusDisplayLevel : effectivePlusLevel;
  const baseBonusPct = spec.hasConfiguredPlus ? spec.bonusPct : effectiveBonusPct;
  const damageSliderAnalysis = useMemo(
    () =>
      analyzeDamageSliders(
        filteredRuns,
        sliderMap,
        baseBonusPct,
        effectiveBonusPct,
        basePlusLevel,
        onlyCurrentEpoch
      ),
    [
      filteredRuns,
      sliderMap,
      baseBonusPct,
      effectiveBonusPct,
      basePlusLevel,
      onlyCurrentEpoch,
    ]
  );

  // 5. 선택된 단일 판
  const selectedRun = useMemo(() => {
    if (!filteredRuns.length) return null;
    return (
      filteredRuns.find((r) => r.raw.battle_date === selectedDate) || filteredRuns[0]
    );
  }, [filteredRuns, selectedDate]);

  if (loading) {
    return (
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 animate-pulse">
        골타플(Golden Tower+) V2 전투 기록을 분석하는 중...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-950/30 border border-rose-500/40 rounded-2xl p-6 text-rose-300 text-sm">
        {error}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
        <Coins size={40} className="mx-auto text-yellow-500/40" />
        <p className="text-slate-300 font-bold text-base">
          골타플(골든 콤보) 기록이 아직 없습니다.
        </p>
        <p className="text-slate-500 text-sm">
          V2 전투 리포트에 <span className="text-yellow-300 font-semibold">최대 골든 콤보</span> 또는{' '}
          <span className="text-yellow-300 font-semibold">골든 콤보 코인</span>이 포함되면 이곳에서 자동 분석됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 1. 내 골타 / 골타플 스펙 요약 */}
      <GtPlusSpecCard
        spec={spec}
        effectivePlusLevel={effectivePlusLevel}
        effectiveBonusPct={effectiveBonusPct}
        effectiveDurationSec={effectiveDurationSec}
        isOverridden={isOverridden}
        avgGtUptimePct={summary.avgGtUptimePct}
        totalRecordCount={items.length}
        onChangePlusLevel={setOverridePlusLevel}
        onChangeDurationSec={setOverrideDurationSec}
        onResetOverride={() => {
          setOverridePlusLevel(null);
          setOverrideDurationSec(null);
        }}
      />

      {/* 2. 분석 필터 바 */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
            <Filter size={13} className="text-yellow-400" />
            <span>분석 구간</span>
          </div>

          {/* 티어 선택 */}
          <select
            value={activeTier}
            onChange={(e) => setSelectedTier(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-white focus:outline-none focus:border-yellow-500"
          >
            <option value="all">전체 티어 ({items.length})</option>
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
                onClick={() => setRunRange(opt.value)}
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
                onClick={() => setMinWave(w)}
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
              onChange={(e) => setExcludeTournament(e.target.checked)}
              className="rounded border-slate-600 bg-slate-950 text-yellow-500 focus:ring-yellow-500/40"
            />
            <span>토너 제외</span>
          </label>
          <span className="text-xs font-mono text-slate-500">
            대상 <span className="text-slate-200 font-bold">{filteredRuns.length}</span>판
          </span>
        </div>
      </div>

      {/* 3. 핵심 KPI 4카드 + 선택 판 상세 + 판별 비교 테이블 */}
      {filteredRuns.length === 0 ? (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-400">
          선택한 필터 조건에 해당하는 골타플 기록이 없습니다. 티어나 최소 웨이브 조건을 조정해 보세요.
        </div>
      ) : (
        <>
          <GtPlusKpiCards
            summary={summary}
            effectiveBonusPct={effectiveBonusPct}
            effectiveDurationSec={effectiveDurationSec}
          />

          <DamageSliderSection
            analysis={damageSliderAnalysis}
            onlyCurrentEpoch={onlyCurrentEpoch}
            onToggleEpoch={setOnlyCurrentEpoch}
            effectivePlusLevel={effectivePlusLevel}
            effectiveBonusPct={effectiveBonusPct}
            isGtSimulated={overridePlusLevel !== null}
          />

          {selectedRun && (
            <GtPlusRunDetailCard
              run={selectedRun}
              effectiveBonusPct={effectiveBonusPct}
              effectiveDurationSec={effectiveDurationSec}
              onOpenReport={(battleDate) =>
                navigate(`/report/${encodeURIComponent(battleDate)}`)
              }
            />
          )}

          <GtPlusRunTable
            runs={filteredRuns}
            sliderMap={sliderMap}
            selectedDate={selectedRun?.raw.battle_date ?? null}
            onSelectRun={setSelectedDate}
          />
        </>
      )}
    </div>
  );
}
