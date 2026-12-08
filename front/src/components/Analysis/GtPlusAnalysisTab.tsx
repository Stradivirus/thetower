/**
 * 파일명: thetower/front/src/components/Analysis/GtPlusAnalysisTab.tsx
 * 용도: 분석 페이지 내 골타플(Golden Tower+) 핵심 KPI & 스펙 요약 탭 컨테이너
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coins } from 'lucide-react';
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
import GtPlusFilterBar, { type RunRangeOption } from './GtPlus/GtPlusFilterBar';
import GtPlusKpiCards from './GtPlus/GtPlusKpiCards';
import DamageSliderSection from './GtPlus/DamageSliderSection';
import GtPlusRunDetailCard from './GtPlus/GtPlusRunDetailCard';
import GtPlusRunTable from './GtPlus/GtPlusRunTable';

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
  const baseBonusPct = spec.hasConfiguredPlus ? spec.bonusPct : effectiveBonusPct;
  const damageSliderAnalysis = useMemo(
    () =>
      analyzeDamageSliders(
        filteredRuns,
        sliderMap,
        baseBonusPct,
        effectiveBonusPct,
        onlyCurrentEpoch
      ),
    [
      filteredRuns,
      sliderMap,
      baseBonusPct,
      effectiveBonusPct,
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
      <GtPlusFilterBar
        activeTier={activeTier}
        tierOptions={tierOptions}
        totalItemCount={items.length}
        runRange={runRange}
        minWave={minWave}
        excludeTournament={excludeTournament}
        filteredCount={filteredRuns.length}
        onChangeTier={setSelectedTier}
        onChangeRunRange={setRunRange}
        onChangeMinWave={setMinWave}
        onChangeExcludeTournament={setExcludeTournament}
      />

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
