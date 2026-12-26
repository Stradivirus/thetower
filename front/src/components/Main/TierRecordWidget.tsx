/**
 * 파일명: thetower/front/src/components/Main/TierRecordWidget.tsx
 * 용도: 티어별 서버 최고 기록과 개인 기록을 비교 표시하는 사이드 위젯
 * 기능: 실시간 기록 페칭, 위젯 가시성 및 티어 범위 설정 저장(Local Storage), 클릭 시 티어별 히스토리 이동
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { type TierRecord } from '../../api/stats';
import { useStatsCache } from '../../contexts/StatsCacheContext';
import { useGameData } from '../../contexts/GameDataContext';
import { ChevronDown, ChevronUp, Settings, X, Trophy, Info, ExternalLink, TrendingUp, CalendarDays, CalendarRange, Calendar, Cloud, Plus, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react'; 
import { T } from '../../locales'; 
import { formatNumber } from '../../utils/format';
import { GDRIVE_CONFIG_EVENT, isGdriveConfigured, readGdriveConfig } from '../../utils/gdriveSyncConfig';
import type { AutoSyncState } from '../../hooks/useAutoDatSync';

// 로컬 스토리지 키 상수 정의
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
    getGlobalMaxWavesCached,
    getWeeklyStatsCached,
    getWeeklyTrendsCached,
    getMonthlyTrendsCached
  } = useStatsCache();

  const [isVisible, setIsVisible] = useState(true);
  const [isExpanded, setIsExpanded] = useState(true);
  const [minTier, setMinTier] = useState(1);
  const [maxTier, setMaxTier] = useState(20);
  const [showSettings, setShowSettings] = useState(false);
  const [driveMeta, setDriveMeta] = useState(() => {
    const cfg = readGdriveConfig();
    return { configured: isGdriveConfigured(cfg), autoEnabled: cfg.autoEnabled };
  });

  useEffect(() => {
    const syncFlag = () => {
      const cfg = readGdriveConfig();
      setDriveMeta({ configured: isGdriveConfigured(cfg), autoEnabled: cfg.autoEnabled });
    };
    window.addEventListener(GDRIVE_CONFIG_EVENT, syncFlag);
    window.addEventListener('storage', syncFlag);
    return () => {
      window.removeEventListener(GDRIVE_CONFIG_EVENT, syncFlag);
      window.removeEventListener('storage', syncFlag);
    };
  }, []);

  const hasDriveConfig = driveMeta.configured;
  const isAutoSyncEnabled = driveMeta.configured && driveMeta.autoEnabled;
  const isAutoSyncBusy = autoSyncState?.status === 'checking' || autoSyncState?.status === 'syncing';
  
  // 평균 데이터 상태 추가
  const [avgStats, setAvgStats] = useState<{ daily: number; weekly: number; monthly: number }>({ 
    daily: 0, 
    weekly: 0,
    monthly: 0
  });
  
  const Text = T.main.WIDGET; 
  const ChartText = T.history.CHART;
  const { isLoggedIn, isGuest } = useGameData();
  const canView = isLoggedIn || isGuest;

  // 데이터 및 사용자 설정 로드
  useEffect(() => {
    if (!canView) return;

    const loadData = async () => {
      try {
        // 1. 최고 기록 로드
        const data = await getGlobalMaxWavesCached();
        if (Array.isArray(data)) {
          setRecords(data);
        } else {
          setRecords([]); 
        }

        // 2. 평균 통계 로드
        const [dailyRes, weeklyRes, monthlyRes] = await Promise.all([
          getWeeklyStatsCached(),
          getWeeklyTrendsCached(),
          getMonthlyTrendsCached()
        ]);

        // 일평균 계산 (최근 7일 코인 합계 / 데이터 개수)
        const dailyData = dailyRes.daily_stats || [];
        const dailyAvg = dailyData.length > 0 
          ? dailyData.reduce((acc: number, cur: any) => acc + cur.total_coins, 0) / dailyData.length 
          : 0;

        // 주간 평균 계산 (최근 8주 코인 합계 / 데이터 개수)
        const weeklyData = weeklyRes.weekly_stats || [];
        const weeklyAvg = weeklyData.length > 0
          ? weeklyData.reduce((acc: number, cur: any) => acc + cur.total_coins, 0) / weeklyData.length
          : 0;

        // 월간 평균 계산 (최근 6개월 코인 합계 / 데이터 개수)
        const monthlyData = monthlyRes.monthly_stats || [];
        // 진행 중인 달을 제외할지 여부: useGrowthStats와 동일하게 데이터가 1개보다 많으면 마지막(진행중) 제외
        const dataToSummarize = monthlyData.length > 1 ? monthlyData.slice(0, -1) : monthlyData;
        const monthlyAvg = dataToSummarize.length > 0
          ? dataToSummarize.reduce((acc: number, cur: any) => acc + cur.total_coins, 0) / dataToSummarize.length
          : 0;

        setAvgStats({ daily: dailyAvg, weekly: weeklyAvg, monthly: monthlyAvg });

      } catch (error) {
        console.error("데이터를 불러오는데 실패했습니다:", error);
        setRecords([]);
      }
    };
    loadData();

    // 저장된 설정 불러오기
    const savedVisible = localStorage.getItem(STORAGE_KEY_VISIBLE);
    const savedMinTier = localStorage.getItem(STORAGE_KEY_MIN_TIER);
    const savedMaxTier = localStorage.getItem(STORAGE_KEY_MAX_TIER);
    
    if (savedVisible !== null) setIsVisible(savedVisible === 'true');
    if (savedMinTier !== null) setMinTier(parseInt(savedMinTier, 10));
    if (savedMaxTier !== null) setMaxTier(parseInt(savedMaxTier, 10));
  }, [canView, isLoggedIn, isGuest, getGlobalMaxWavesCached, getWeeklyStatsCached, getWeeklyTrendsCached, getMonthlyTrendsCached]);

  /** 위젯 표시 여부 토글 */
  const toggleVisibility = () => {
    const newState = !isVisible;
    setIsVisible(newState);
    localStorage.setItem(STORAGE_KEY_VISIBLE, String(newState));
  };

  /** 최소 표시 티어 변경 핸들러 */
  const handleMinTierChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10) || 1;
    setMinTier(val);
    localStorage.setItem(STORAGE_KEY_MIN_TIER, String(val));
  };

  /** 최대 표시 티어 변경 핸들러 */
  const handleMaxTierChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10) || 20;
    setMaxTier(val);
    localStorage.setItem(STORAGE_KEY_MAX_TIER, String(val));
  };

  if (!canView) return null;

  // 위젯이 숨겨진 상태일 때의 플로팅 버튼 뷰
  if (!isVisible) {
    return (
      <div className="fixed right-6 bottom-6 md:bottom-24 z-50 flex flex-col items-center gap-2.5">
        {isLoggedIn && onOpenDatSync && (
          <button
            onClick={onOpenDatSync}
            className="hidden md:flex relative h-12 w-12 items-center justify-center rounded-full bg-emerald-600/95 text-white shadow-lg shadow-emerald-600/25 transition-transform hover:scale-110 hover:bg-emerald-500 active:scale-95 border border-emerald-400/40"
            title={
              isAutoSyncBusy
                ? (autoSyncState?.message || '동기화 중...')
                : hasDriveConfig
                  ? 'Google Drive에서 최신 .dat 불러오기'
                  : 'playerInfo.dat / Google Drive 동기화'
            }
          >
            {isAutoSyncBusy ? <RefreshCw size={20} className="animate-spin" /> : <Cloud size={21} />}
            {isAutoSyncEnabled && !isAutoSyncBusy && (
              <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-lime-300 ring-2 ring-slate-950" />
            )}
          </button>
        )}
        {isLoggedIn && onOpenReport && (
          <button
            onClick={onOpenReport}
            className="hidden md:flex h-12 w-12 items-center justify-center rounded-full bg-blue-600/95 text-white shadow-lg shadow-blue-600/25 transition-transform hover:scale-110 hover:bg-blue-500 active:scale-95 border border-blue-400/40"
            title={`${T.layout.NAV.ADD} (V)`}
          >
            <Plus size={22} />
          </button>
        )}
        <button
          onClick={toggleVisibility}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-800 text-yellow-400 shadow-lg transition-transform hover:scale-110 hover:bg-gray-700 active:scale-95 border border-gray-600 hover:border-yellow-400"
          title={Text.TOGGLE_ON}
        >
          <Trophy size={28} />
        </button>
      </div>
    );
  }

  const safeRecords = Array.isArray(records) ? records : [];
  const filteredRecords = safeRecords.filter(r => r.tier >= minTier && r.tier <= maxTier);

  return (
    <div className="fixed right-6 top-24 w-64 z-40 flex flex-col gap-2">
      {/* 빠른 액션 버튼 (동기화/드라이브 불러오기 / 기록 추가 · 데스크톱 로그인 사용자 전용) */}
      {isLoggedIn && (onOpenDatSync || onOpenReport) && (
        <div className="hidden md:flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            {onOpenDatSync && (
              <button
                onClick={onOpenDatSync}
                className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-lg text-white text-xs font-bold shadow-lg border transition-all active:scale-95 whitespace-nowrap ${
                  isAutoSyncBusy
                    ? 'bg-emerald-700/95 border-emerald-400/60 shadow-emerald-500/25'
                    : 'bg-emerald-600/90 hover:bg-emerald-500 border-emerald-400/30 shadow-emerald-600/20'
                }`}
                title={
                  isAutoSyncBusy
                    ? (autoSyncState?.message || '동기화 중...')
                    : hasDriveConfig
                      ? 'Google Drive에서 최신 .dat 자동 불러오기'
                      : 'playerInfo.dat / Google Drive 동기화'
                }
              >
                {isAutoSyncBusy ? (
                  <RefreshCw size={14} className="shrink-0 animate-spin" />
                ) : (
                  <Cloud size={15} className="shrink-0" />
                )}
                <span>
                  {isAutoSyncBusy
                    ? (autoSyncState?.status === 'syncing' ? '동기화 중...' : '확인 중...')
                    : hasDriveConfig
                      ? '드라이브 불러오기'
                      : T.layout.NAV.DAT_SYNC}
                </span>
                {isAutoSyncEnabled && !isAutoSyncBusy && (
                  <span className="w-2 h-2 rounded-full bg-lime-300 shrink-0" title="자동 동기화 ON" />
                )}
              </button>
            )}
            {onOpenReport && (
              <button
                onClick={onOpenReport}
                className="shrink-0 flex items-center justify-center gap-1 px-2.5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-600/20 border border-blue-400/30 transition-all active:scale-95 whitespace-nowrap"
                title={`${T.layout.NAV.ADD} (V)`}
              >
                <Plus size={15} className="shrink-0" />
                <span>{T.layout.NAV.ADD}</span>
                <span className="text-[10px] font-mono bg-blue-700/80 px-1 py-0.5 rounded text-blue-100 border border-blue-400/30 leading-none">
                  V
                </span>
              </button>
            )}
          </div>

          {/* 자동 동기화 완료 / 오류 슬림 알림 배지 */}
          {autoSyncState?.status === 'done' && autoSyncState.message && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-[11px] font-medium shadow">
              <CheckCircle2 size={13} className="shrink-0" />
              <span className="truncate">{autoSyncState.message}</span>
            </div>
          )}
          {autoSyncState?.status === 'error' && autoSyncState.message && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-950/90 border border-red-500/40 text-red-300 text-[11px] font-medium shadow">
              <AlertCircle size={13} className="shrink-0" />
              <span className="truncate">{autoSyncState.message}</span>
            </div>
          )}
        </div>
      )}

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
        {/* 위젯 헤더 */}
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

        {/* 티어 범위 설정 패널 */}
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

        {/* 기록 테이블 (확장 시 노출) */}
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
                        <td className="py-2 pl-2 text-gray-300 group-hover:text-yellow-400 font-bold transition-colors">T{record.tier}</td>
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
                  <span className="text-[12px] text-slate-500 font-medium">
                    {Text.CLICK_INFO}
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Lab Link (하단으로 이동) */}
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