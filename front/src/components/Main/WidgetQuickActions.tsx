/**
 * 파일명: thetower/front/src/components/Main/WidgetQuickActions.tsx
 * 용도: 우측 사이드 위젯의 빠른 액션 버튼(Google Drive 동기화 / 기록 추가 / 자동 동기화 배지) 및 접힘 상태 플로팅 버튼
 */
import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, Plus, RefreshCw, Trophy } from 'lucide-react';
import { T } from '../../locales';
import { GDRIVE_CONFIG_EVENT, isGdriveConfigured, readGdriveConfig } from '../../utils/gdriveSyncConfig';
import type { AutoSyncState } from '../../hooks/useAutoDatSync';

function useDriveMeta() {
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

  return driveMeta;
}

interface QuickActionsProps {
  isLoggedIn: boolean;
  onOpenReport?: () => void;
  onOpenDatSync?: () => void;
  autoSyncState?: AutoSyncState;
}

export function WidgetQuickActions({
  isLoggedIn,
  onOpenReport,
  onOpenDatSync,
  autoSyncState,
}: QuickActionsProps) {
  const driveMeta = useDriveMeta();
  if (!isLoggedIn || (!onOpenDatSync && !onOpenReport)) return null;

  const hasDriveConfig = driveMeta.configured;
  const isAutoSyncEnabled = driveMeta.configured && driveMeta.autoEnabled;
  const isAutoSyncBusy = autoSyncState?.status === 'checking' || autoSyncState?.status === 'syncing';

  return (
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
  );
}

interface CollapsedFabProps extends QuickActionsProps {
  onShowWidget: () => void;
  toggleOnTitle: string;
}

export function WidgetCollapsedFab({
  isLoggedIn,
  onOpenReport,
  onOpenDatSync,
  autoSyncState,
  onShowWidget,
  toggleOnTitle,
}: CollapsedFabProps) {
  const driveMeta = useDriveMeta();
  const hasDriveConfig = driveMeta.configured;
  const isAutoSyncEnabled = driveMeta.configured && driveMeta.autoEnabled;
  const isAutoSyncBusy = autoSyncState?.status === 'checking' || autoSyncState?.status === 'syncing';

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
        onClick={onShowWidget}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-800 text-yellow-400 shadow-lg transition-transform hover:scale-110 hover:bg-gray-700 active:scale-95 border border-gray-600 hover:border-yellow-400"
        title={toggleOnTitle}
      >
        <Trophy size={28} />
      </button>
    </div>
  );
}
