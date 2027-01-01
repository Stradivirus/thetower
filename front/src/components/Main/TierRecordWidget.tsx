/**
 * 파일명: thetower/front/src/components/Main/TierRecordWidget.tsx
 * 용도: 티어별 서버 최고 기록과 개인 기록, 평균 코인 통계를 표시하는 사이드 위젯
 * 기능: 실시간 기록 페칭, 위젯 가시성 및 티어 범위 설정 저장(Local Storage), 클릭 시 티어별 히스토리 이동
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { type TierRecord } from '../../api/stats';
import { useStatsCache } from '../../contexts/StatsCacheContext';
import { useGameData } from '../../contexts/GameDataContext';
import {
  ChevronDown,
  ChevronUp,
  Settings,
  X,
  Trophy,
  Info,
  ExternalLink,
  TrendingUp,
  CalendarDays,
  CalendarRange,
  Calendar,
} from 'lucide-react';
import { T } from '../../locales';
import { formatNumber } from '../../utils/format';
import type { AutoSyncState } from '../../hooks/useAutoDatSync';
import { WidgetCollapsedFab, WidgetQuickActions } from './WidgetQuickActions';

const STORAGE_KEY_VISIBLE = 'tier_widget_visible';
const STORAGE_KEY_MIN_TIER = 'tier_widget_min_tier';
const STORAGE_KEY_MAX_TIER = 'tier_widget_max_tier';

interface TierRecordWidgetProps {
  onOpenReport?: () => void;
  onOpenDatSync?: () => void;
  autoSyncState?: AutoSyncState;
}

const TierRecordWidget: React.FC<TierRecordWidgetProps> = ({ onOpenReport, onOpenDatSync, autoSyncState }) => {
  const navigate = useNavigate();
  const [records, setRecords] = useState<TierRecord[]>([]);
  const {
    cacheVersion,
    getGlobalMaxWavesCached,
    getWeeklyStatsCached,
    getWeeklyTrendsCached,
    getMonthlyTrendsCached,
  } = useStatsCache();

  const [isVisible, setIsVisible] = useState(true);
  const [isExpanded, setIsExpanded] = useState(true);
  const [minTier, setMinTier] = useState(1);
  const [maxTier, setMaxTier] = useState(20);
  const [showSettings, setShowSettings] = useState(false);

  const [avgStats, setAvgStats] = useState<{ daily: number; weekly: number; monthly: number }>({
    daily: 0,
    weekly: 0,
    monthly: 0,
  });

  const Text = T.main.WIDGET;
  const ChartText = T.history.CHART;
  const { isLoggedIn, isGuest } = useGameData();
  const canView = isLoggedIn || isGuest;

  useEffect(() => {
    const savedVisible = localStorage.getItem(STORAGE_KEY_VISIBLE);
    const savedMinTier = localStorage.getItem(STORAGE_KEY_MIN_TIER);
    const savedMaxTier = localStorage.getItem(STORAGE_KEY_MAX_TIER);

    if (savedVisible !== null) setIsVisible(savedVisible === 'true');
    if (savedMinTier !== null) setMinTier(parseInt(savedMinTier, 10));
    if (savedMaxTier !== null) setMaxTier(parseInt(savedMaxTier, 10));
  }, []);

  useEffect(() => {
    if (!canView) return;
    let cancelled = false;

    const loadData = async () => {
      try {
        const data = await getGlobalMaxWavesCached();
        if (cancelled) return;
        setRecords(Array.isArray(data) ? data : []);

        const [dailyRes, weeklyRes, monthlyRes] = await Promise.all([
          getWeeklyStatsCached(),
          getWeeklyTrendsCached(),
          getMonthlyTrendsCached(),
        ]);
        if (cancelled) return;

        const dailyData = dailyRes.daily_stats || [];
        const dailyAvg = dailyData.length > 0
          ? dailyData.reduce((acc: number, cur: any) => acc + cur.total_coins, 0) / dailyData.length
          : 0;

        const weeklyData = weeklyRes.weekly_stats || [];
        const weeklyAvg = weeklyData.length > 0
          ? weeklyData.reduce((acc: number, cur: any) => acc + cur.total_coins, 0) / weeklyData.length
          : 0;

        const monthlyData = monthlyRes.monthly_stats || [];
        const dataToSummarize = monthlyData.length > 1 ? monthlyData.slice(0, -1) : monthlyData;
        const monthlyAvg = dataToSummarize.length > 0
          ? dataToSummarize.reduce((acc: number, cur: any) => acc + cur.total_coins, 0) / dataToSummarize.length
          : 0;

        setAvgStats({ daily: dailyAvg, weekly: weeklyAvg, monthly: monthlyAvg });
      } catch (error) {
        if (!cancelled) {
          console.error('데이터를 불러오는데 실패했습니다:', error);
          setRecords([]);
        }
      }
    };
    void loadData();

    return () => {
      cancelled = true;
    };
  }, [canView, cacheVersion, getGlobalMaxWavesCached, getWeeklyStatsCached, getWeeklyTrendsCached, getMonthlyTrendsCached]);

  const toggleVisibility = () => {
    const newState = !isVisible;
    setIsVisible(newState);
    localStorage.setItem(STORAGE_KEY_VISIBLE, String(newState));
  };

  const handleMinTierChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10) || 1;
    setMinTier(val);
    localStorage.setItem(STORAGE_KEY_MIN_TIER, String(val));
  };

  const handleMaxTierChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10) || 20;
    setMaxTier(val);
    localStorage.setItem(STORAGE_KEY_MAX_TIER, String(val));
  };

  if (!canView) return null;

  if (!isVisible) {
    return (
      <WidgetCollapsedFab
        isLoggedIn={isLoggedIn}
        onOpenReport={onOpenReport}
        onOpenDatSync={onOpenDatSync}
        autoSyncState={autoSyncState}
        onShowWidget={toggleVisibility}
        toggleOnTitle={Text.TOGGLE_ON}
      />
    );
  }

  const safeRecords = Array.isArray(records) ? records : [];
  const filteredRecords = safeRecords.filter((r) => r.tier >= minTier && r.tier <= maxTier);

  return (
    <div className="fixed right-6 top-24 w-64 z-40 flex flex-col gap-2">
      <WidgetQuickActions
        isLoggedIn={isLoggedIn}
        onOpenReport={onOpenReport}
        onOpenDatSync={onOpenDatSync}
        autoSyncState={autoSyncState}
      />

      {/* 평균 통계 요약 섹션 */}
      <div className="bg-gray-900/90 backdrop-blur-sm border border-gray-700 rounded-lg shadow-lg overflow-hidden flex flex-col divide-y divide-gray-800">
        <div className="px-3 py-2 flex items-center justify-between bg-slate-800/30">
          <div className="flex items-center gap-1.5 text-blue-400">
            <TrendingUp size={14} />
            <span className="text-xs font-bold uppercase tracking-wider">Average Earnings</span>
          </div>
        </div>

        <div className="p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-gray-400">
              <CalendarDays size={14} />
              <span className="text-[11px] font-medium">{ChartText.LABEL_AVG_DAILY.replace(':', '')}</span>
            </div>
            <span className="text-sm font-mono font-bold text-yellow-400">
              {avgStats.daily > 0 ? formatNumber(avgStats.daily) : '-'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-gray-400">
              <CalendarRange size={14} />
              <span className="text-[11px] font-medium">{ChartText.LABEL_AVG_WEEKLY.replace(':', '')}</span>
            </div>
            <span className="text-sm font-mono font-bold text-yellow-400">
              {avgStats.weekly > 0 ? formatNumber(avgStats.weekly) : '-'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-gray-400">
              <Calendar size={14} />
              <span className="text-[11px] font-medium">{ChartText.LABEL_AVG_MONTHLY.replace(':', '')}</span>
            </div>
            <span className="text-sm font-mono font-bold text-yellow-400">
              {avgStats.monthly > 0 ? formatNumber(avgStats.monthly) : '-'}
            </span>
          </div>
        </div>
      </div>

      {/* 메인 최고 기록 위젯 */}
      <div className="bg-gray-900/90 backdrop-blur-sm border border-gray-700 rounded-lg shadow-2xl overflow-hidden transition-all">
        <div className="flex items-center justify-between p-3 border-b border-gray-700">
          <div className="flex items-center gap-2">
            <Trophy size={18} className="text-yellow-400" />
            <span className="text-yellow-400 font-bold">{Text.TITLE}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="p-1 hover:bg-gray-700 rounded text-gray-400"
              title={Text.SETTINGS}
            >
              <Settings size={16} />
            </button>
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1 hover:bg-gray-700 rounded text-gray-400"
            >
              {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            <button
              onClick={toggleVisibility}
              className="p-1 hover:bg-gray-700 rounded text-gray-400"
              title={Text.TOGGLE_OFF}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {showSettings && isExpanded && (
          <div className="p-3 bg-gray-800 border-b border-gray-700 text-sm space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-gray-300">{Text.MIN_TIER}</label>
              <input
                type="number"
                min="1"
                max="30"
                value={minTier}
                onChange={handleMinTierChange}
                className="w-16 bg-gray-700 border border-gray-600 rounded px-2 py-1 text-center text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="text-gray-300">{Text.MAX_TIER}</label>
              <input
                type="number"
                min="1"
                max="30"
                value={maxTier}
                onChange={handleMaxTierChange}
                className="w-16 bg-gray-700 border border-gray-600 rounded px-2 py-1 text-center text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        )}

        {isExpanded && (
          <div className="p-2">
            {filteredRecords.length === 0 ? (
              <div className="text-center text-gray-500 py-4 text-sm">{Text.NO_RECORD}</div>
            ) : (
              <>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-400 border-b border-gray-700">
                      <th className="pb-2 text-left pl-2 w-1/4">{Text.COL_TIER}</th>
                      <th className="pb-2 text-right w-1/3">{Text.COL_MY}</th>
                      <th className="pb-2 text-right pr-2 w-1/3">{Text.COL_MAX}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((record) => (
                      <tr
                        key={record.tier}
                        className="hover:bg-slate-800/80 transition-all cursor-pointer group active:scale-[0.98]"
                        onClick={() => navigate(`/history?tier=${record.tier}`)}
                      >
                        <td className="py-2 pl-2 text-gray-300 group-hover:text-yellow-400 font-bold transition-colors">
                          T{record.tier}
                        </td>
                        <td className="py-2 text-right font-mono font-bold text-green-400">
                          {record.my_wave > 0 ? record.my_wave.toLocaleString() : '-'}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono font-bold text-blue-400">
                          {record.max_wave.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-3 pt-2 border-t border-gray-800/50 flex items-center justify-center gap-1.5">
                  <Info size={10} className="text-slate-500" />
                  <span className="text-[12px] text-slate-500 font-medium">{Text.CLICK_INFO}</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Lab Link */}
      <a
        href="https://td-lab.pages.dev"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-between px-4 py-3 bg-gray-900/90 backdrop-blur-sm border border-gray-700 rounded-lg shadow-lg hover:border-blue-500/50 hover:bg-blue-500/10 text-blue-400 transition-all group"
      >
        <span className="text-sm font-bold tracking-tight">{Text.LAB_LINK}</span>
        <ExternalLink size={16} className="opacity-50 group-hover:opacity-100 transition-all" />
      </a>
    </div>
  );
};

export default TierRecordWidget;
