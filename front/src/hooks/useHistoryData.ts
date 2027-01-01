/**
 * 파일명: thetower/front/src/hooks/useHistoryData.ts
 * 용도: 히스토리 페이지의 데이터 로딩, 필터링 및 통계 계산 로직 관리 (커스텀 훅)
 * 기능: 전체 리포트 로드, 월별 및 최근 7일 데이터 그룹화, 다양한 필터 상태 관리
 */
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import type { BattleMain } from '../types/report';
import type { MonthlyGroup, TournamentFilterMode } from '../types/history';
import { useReports } from '../contexts/ReportContext';

const PAGE_SIZE = 50;

export function useHistoryData() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const { reports: allReports, isLoading: reportsLoading, ensureAllReportsLoaded } = useReports();

  // 기록실 진입 시 전체 기록 지연 로드
  useEffect(() => {
    ensureAllReportsLoaded();
  }, [ensureAllReportsLoaded]);
  
  // 상태 관리: 뷰 모드, 필터, 확장 여부, 무한 스크롤 노출 개수
  const [viewMode, setViewMode] = useState<'group' | 'list'>('group');
  const [tournamentFilter, setTournamentFilter] = useState<TournamentFilterMode>('all');
  const [onlyMemo, setOnlyMemo] = useState(false);
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const tierFilter = searchParams.get('tier');

  const isLoading = reportsLoading;

  // 티어 필터 시 자동 리스트 모드 전환
  useEffect(() => {
    if (tierFilter) setViewMode('list');
  }, [tierFilter]);

  // 필터나 뷰 모드가 변경되면 노출 개수를 50개로 초기화
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [viewMode, tournamentFilter, onlyMemo, tierFilter]);

  /** 특정 월 토글 핸들러 */
  const toggleMonth = (monthKey: string) => {
    setExpandedMonths(prev => {
      const next = new Set(prev);
      if (next.has(monthKey)) next.delete(monthKey);
      else next.add(monthKey);
      return next;
    });
  };

  /** 토너먼트 필터 순환 핸들러 */
  const cycleTournamentFilter = () => {
    setTournamentFilter(prev => {
      if (prev === 'all') return 'include';
      if (prev === 'include') return 'exclude';
      return 'all';
    });
  };

  /** 리포트 상세 이동 핸들러 */
  const handleSelectReport = (date: string) => {
    navigate(`/report/${date}`);
  };

  /** 모든 필터가 적용된 리포트 목록 */
  const filteredReports = useMemo(() => {
    const isTourneyReport = (r: BattleMain) =>
      Boolean(r.is_tournament) || Boolean(r.notes?.includes('토너'));

    let result = allReports;
    if (tournamentFilter === 'include') {
      result = result.filter(isTourneyReport);
    } else if (tournamentFilter === 'exclude') {
      result = result.filter((r) => !isTourneyReport(r));
    }
    if (onlyMemo) {
      result = result.filter(r => r.notes && r.notes.trim().length > 0);
    }
    if (tierFilter) {
      result = result.filter(r => String(r.tier) === tierFilter);
    }
    return result;
  }, [allReports, tournamentFilter, onlyMemo, tierFilter]);

  /** 리스트 뷰에서 현재 화면에 렌더링할 리포트 목록 (50개 단위) */
  const visibleReports = useMemo(() => {
    return filteredReports.slice(0, visibleCount);
  }, [filteredReports, visibleCount]);

  const hasMore = visibleCount < filteredReports.length;

  /** 무한 스크롤 시 다음 50개 로드 */
  const loadMore = useCallback(() => {
    setVisibleCount(prev => Math.min(prev + PAGE_SIZE, filteredReports.length));
  }, [filteredReports.length]);

  /** 최근 7일 그룹 데이터 계산 */
  const recentGroup = useMemo((): MonthlyGroup | null => {
    if (tournamentFilter !== 'all' || onlyMemo || tierFilter || viewMode === 'list') return null;
    
    // 오늘 포함 7일 전 00:00:00 설정 (예: 21일이면 15일 00시부터)
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    startDate.setDate(startDate.getDate() - 6); 
    
    const recent = filteredReports.filter(r => new Date(r.battle_date) >= startDate);
    
    if (recent.length === 0) return null;

    const summary = { count: 0, total_coins: 0, total_cells: 0, total_shards: 0, avg_coins_per_game: 0, avg_coins_per_day: 0 };
    const uniqueDays = new Set<string>();
    recent.forEach(r => {
      summary.count += 1;
      summary.total_coins += r.coin_earned;
      summary.total_cells += r.cells_earned;
      summary.total_shards += r.reroll_shards_earned;
      uniqueDays.add(r.battle_date.split('T')[0]);
    });
    summary.avg_coins_per_game = Math.round(summary.total_coins / summary.count);
    summary.avg_coins_per_day = Math.round(summary.total_coins / uniqueDays.size);

    return { monthKey: 'recent', reports: recent, summary };
  }, [filteredReports, tournamentFilter, onlyMemo, tierFilter, viewMode]);

  /** 월별 그룹 데이터 계산 */
  const monthlyGroups = useMemo(() => {
    if (viewMode === 'list') return [];

    const groups: Record<string, { 
        monthKey: string, reports: BattleMain[], 
        summary: { count: number, total_coins: number, total_cells: number, total_shards: number },
        uniqueDays: Set<string>
    }> = {};

    filteredReports.forEach(report => {
      const date = new Date(report.battle_date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!groups[monthKey]) {
        groups[monthKey] = {
          monthKey, reports: [],
          summary: { count: 0, total_coins: 0, total_cells: 0, total_shards: 0 },
          uniqueDays: new Set()
        };
      }
      groups[monthKey].reports.push(report);
      groups[monthKey].summary.count += 1;
      groups[monthKey].summary.total_coins += report.coin_earned;
      groups[monthKey].summary.total_cells += report.cells_earned;
      groups[monthKey].summary.total_shards += report.reroll_shards_earned;
      groups[monthKey].uniqueDays.add(report.battle_date.split('T')[0]);
    });

    return Object.values(groups).map(g => ({
        monthKey: g.monthKey, reports: g.reports,
        summary: {
            ...g.summary,
            avg_coins_per_game: Math.round(g.summary.total_coins / g.summary.count),
            avg_coins_per_day: Math.round(g.summary.total_coins / g.uniqueDays.size)
        }
    })).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [filteredReports, viewMode]);

  return {
    isLoading,
    viewMode, setViewMode,
    tournamentFilter, cycleTournamentFilter,
    onlyMemo, setOnlyMemo,
    tierFilter, searchParams, setSearchParams,
    expandedMonths, toggleMonth,
    handleSelectReport,
    filteredReports,
    visibleReports,
    hasMore,
    loadMore,
    recentGroup,
    monthlyGroups,
    totalCount: filteredReports.length,
    isFilterActive: tournamentFilter !== 'all' || onlyMemo || !!tierFilter
  };
}
