/**
 * 파일명: thetower/front/src/components/Modal/DatSync/DatSyncDrivePanel.tsx
 * 용도: Google Drive (Apps Script) 연동 설정, 자동 동기화 옵션, 로컬 .dat 드롭존 패널
 */
import { useRef, useState } from 'react';
import { Clock, Cloud, Loader2, RefreshCw, Settings, Unlink, Upload } from 'lucide-react';
import type { AutoSyncState } from '../../../hooks/useAutoDatSync';
import type { AutoSyncTargets } from '../../../utils/gdriveSyncConfig';
import { fmtClock } from './types';

interface Props {
  gdUrl: string;
  setGdUrl: (v: string) => void;
  gdKey: string;
  setGdKey: (v: string) => void;
  isDriveConfigured: boolean;
  showDriveSettings: boolean;
  setShowDriveSettings: (fn: (v: boolean) => boolean) => void;
  autoEnabled: boolean;
  setAutoEnabled: (v: boolean) => void;
  autoInterval: number;
  setAutoInterval: (v: number) => void;
  autoTargets: AutoSyncTargets;
  setAutoTargets: (fn: (prev: AutoSyncTargets) => AutoSyncTargets) => void;
  autoSyncState?: AutoSyncState;
  isLoading: boolean;
  isApplying: boolean;
  hasPreview: boolean;
  onFetchFromDrive: () => void;
  onDisconnectDrive: () => void;
  onLocalFile: (file: File) => void;
}

export default function DatSyncDrivePanel({
  gdUrl,
  setGdUrl,
  gdKey,
  setGdKey,
  isDriveConfigured,
  showDriveSettings,
  setShowDriveSettings,
  autoEnabled,
  setAutoEnabled,
  autoInterval,
  setAutoInterval,
  autoTargets,
  setAutoTargets,
  autoSyncState,
  isLoading,
  isApplying,
  hasPreview,
  onFetchFromDrive,
  onDisconnectDrive,
  onLocalFile,
}: Props) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <>
      {/* 1. Google Drive (Apps Script) 연동 */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-base font-bold text-emerald-400 flex items-center gap-2">
            <Cloud size={18} /> Google Drive 연동 (Apps Script)
            {isDriveConfigured && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                연동됨
              </span>
            )}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {isDriveConfigured && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDriveSettings((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                >
                  <Settings size={14} />
                  {showDriveSettings ? '설정 접기' : '연동 설정'}
                </button>
                <button
                  type="button"
                  onClick={onDisconnectDrive}
                  disabled={isLoading || isApplying}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-950/60 hover:bg-red-900/70 text-red-300 border border-red-500/30 transition-colors"
                  title="저장된 Google Drive URL과 비밀번호, 자동 동기화 설정을 초기화합니다."
                >
                  <Unlink size={14} />
                  연동 해제
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onFetchFromDrive}
              disabled={isLoading || isApplying}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors"
            >
              {isLoading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
              {isDriveConfigured ? '다시 불러오기' : '드라이브에서 불러오기'}
            </button>
          </div>
        </div>

        {showDriveSettings && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={gdUrl}
                onChange={(e) => setGdUrl(e.target.value)}
                placeholder="Apps Script 웹앱 URL (https://script.google.com/macros/s/.../exec)"
                className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <input
                type="password"
                value={gdKey}
                onChange={(e) => setGdKey(e.target.value)}
                placeholder="비밀번호 (SECRET_KEY)"
                className="bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <p className="text-xs text-slate-400">
              입력한 URL과 비밀번호는 브라우저에만 저장되며, 다음부터 모달을 열면 자동으로 최신 <code>.dat</code>를 불러옵니다.
            </p>
          </>
        )}

        {/* 자동 동기화 설정 (연동 시 노출) */}
        {isDriveConfigured && (
          <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-100 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoEnabled}
                  onChange={(e) => setAutoEnabled(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                <Clock size={15} className="text-emerald-400" />
                <span>페이지 첫 접속 시 자동 동기화</span>
              </label>

              <div className="flex items-center gap-2">
                <select
                  value={autoInterval}
                  onChange={(e) => setAutoInterval(Number(e.target.value))}
                  disabled={!autoEnabled}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-40 focus:outline-none focus:border-emerald-500"
                >
                  <option value={5}>열린 동안 5분마다</option>
                  <option value={15}>열린 동안 15분마다</option>
                  <option value={30}>열린 동안 30분마다</option>
                  <option value={60}>열린 동안 60분마다</option>
                </select>
              </div>
            </div>
            <p className="pl-6 text-sm text-white leading-relaxed">
              ※ 사이트에 접속할 때 1회 자동 확인하며, 브라우저 탭이 열려 있는 동안만 설정 주기마다 추가 확인합니다.
              <br />
              (페이지를 닫으면 동작하지 않음)
            </p>

            {autoEnabled && (
              <div className="flex items-center justify-between gap-2 flex-wrap pl-6 pt-1 text-sm text-slate-200">
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="text-slate-400 text-xs font-semibold">자동 반영 항목:</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoTargets.battles}
                      onChange={(e) => setAutoTargets((prev) => ({ ...prev, battles: e.target.checked }))}
                      className="w-4 h-4 accent-blue-500"
                    />
                    전투 기록
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoTargets.tiers}
                      onChange={(e) => setAutoTargets((prev) => ({ ...prev, tiers: e.target.checked }))}
                      className="w-4 h-4 accent-yellow-500"
                    />
                    티어 기록
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoTargets.modules}
                      onChange={(e) => setAutoTargets((prev) => ({ ...prev, modules: e.target.checked }))}
                      className="w-4 h-4 accent-amber-500"
                    />
                    모듈
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoTargets.stones}
                      onChange={(e) => setAutoTargets((prev) => ({ ...prev, stones: e.target.checked }))}
                      className="w-4 h-4 accent-green-500"
                    />
                    스톤
                  </label>
                </div>
                {autoSyncState?.lastCheckedAt && (
                  <span className="text-xs text-slate-400 font-mono">
                    마지막 확인 {fmtClock(autoSyncState.lastCheckedAt)}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {isLoading && !hasPreview && (
          <div className="flex items-center gap-2 text-sm text-emerald-300 pt-1">
            <Loader2 size={16} className="animate-spin" />
            <span>Google Drive에서 최신 <code>playerInfo.dat</code>를 불러와 분석하는 중...</span>
          </div>
        )}
      </div>

      {/* 2. 로컬 .dat 파일 직접 업로드 */}
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onLocalFile(file);
        }}
        className={`cursor-pointer border-2 border-dashed rounded-xl p-5 text-center transition-all ${
          isDragging
            ? 'border-blue-400 bg-blue-500/10'
            : 'border-slate-700 bg-slate-950/40 hover:border-slate-500 hover:bg-slate-900/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".dat,*/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onLocalFile(file);
            e.target.value = '';
          }}
        />
        <div className="flex items-center justify-center gap-2 text-base font-semibold text-slate-100">
          <Upload size={18} className="text-blue-400" />
          또는 로컬 <code>playerInfo.dat</code> 파일 드래그 & 드롭 / 선택
        </div>
        <p className="text-xs text-slate-400 mt-1.5">
          Apps Script 설정 없이도 일반 유저 누구나 파일 업로드만으로 바로 동기화할 수 있습니다.
        </p>
      </div>
    </>
  );
}
