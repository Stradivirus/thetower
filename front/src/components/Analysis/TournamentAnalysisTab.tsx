/**
 * 파일명: thetower/front/src/components/Analysis/TournamentAnalysisTab.tsx
 * 용도: 분석 페이지 내 신화 리그(T23+) 토너먼트 함대 전용 추정 딜 분석 탭 컨테이너
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { getTournamentAnalysis } from '../../api/reports';
import type { TournamentAnalysisItem } from '../../types/report';
import {
  analyzeMythicRun,
  summarizeMythicRuns,
  type MythicRunAnalysis,
} from '../../utils/mythicFleetAnalysis';
import RunDetailPanel from './Tournament/RunDetailPanel';
import RunComparisonTable from './Tournament/RunComparisonTable';
import TournamentSummarySection from './Tournament/TournamentSummarySection';

export default function TournamentAnalysisTab() {
  const navigate = useNavigate();
  const [items, setItems] = useState<TournamentAnalysisItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getTournamentAnalysis('23')
      .then((rows) => {
        if (!active) return;
        setItems(rows);
        if (rows.length > 0) {
          setSelectedDate(rows[0].battle_date);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : '토너 분석 데이터를 불러오지 못했습니다.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const analyzedRuns = useMemo<MythicRunAnalysis[]>(() => {
    return items.map((item) => analyzeMythicRun(item));
  }, [items]);

  const summary = useMemo(() => summarizeMythicRuns(analyzedRuns), [analyzedRuns]);

  const selectedRun = useMemo(() => {
    if (!analyzedRuns.length) return null;
    return analyzedRuns.find((r) => r.raw.battle_date === selectedDate) || analyzedRuns[0];
  }, [analyzedRuns, selectedDate]);

  if (loading) {
    return (
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 animate-pulse">
        신화 리그(T23+) 토너먼트 기록을 분석하는 중...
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

  if (analyzedRuns.length === 0) {
    return (
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
        <Trophy size={40} className="mx-auto text-amber-500/40" />
        <p className="text-slate-300 font-bold text-base">
          신화 리그(T23+) 토너먼트 기록이 아직 없습니다.
        </p>
        <p className="text-slate-500 text-sm">
          리포트 추가 시 <span className="text-amber-400 font-semibold">토너</span> 버튼을 체크하거나,
          기존 T23 기록 상세 페이지에서 토너로 지정하면 이곳에 자동 집계됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      {/* SECTION 1: 판당 함대 전용 추정 분석 (상단) */}
      <section className="space-y-5">
        {selectedRun && (
          <RunDetailPanel
            run={selectedRun}
            onOpenReport={(battleDate) => navigate(`/report/${encodeURIComponent(battleDate)}`)}
          />
        )}
        <RunComparisonTable
          runs={analyzedRuns}
          selectedDate={selectedRun?.raw.battle_date ?? null}
          onSelectRun={setSelectedDate}
        />
      </section>

      {/* 섹션 구분선 */}
      <div className="my-12 flex items-center gap-4">
        <div className="flex-1 border-t border-dashed border-slate-700/80" />
        <span className="px-3.5 py-1 rounded-full bg-slate-900 border border-slate-700/80 text-xs font-bold text-slate-400 tracking-wide">
          토너 전체 누적 분석
        </span>
        <div className="flex-1 border-t border-dashed border-slate-700/80" />
      </div>

      {/* SECTION 2: 토너 전체 누적 분석 (하단) */}
      <TournamentSummarySection runs={analyzedRuns} summary={summary} />
    </div>
  );
}
