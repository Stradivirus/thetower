/**
 * 파일명: thetower/front/src/components/Modules/PullPredictor/PullSaveLoader.tsx
 * 용도: Google Drive 원클릭 .dat 불러오기 + 로컬 드래그&드롭 업로드 + 세이브 요약 상태 바
 */
import { useRef, useState } from 'react';
import { AlertCircle, Cloud, Loader2, Sparkles, Upload } from 'lucide-react';
import { MODULE_NAME_BY_INDEX, SUBSTAT_CLUSTER_NAMES } from '../../../utils/modulePullEngine';
import type { LoadedSave } from './types';

interface Props {
  save: LoadedSave | null;
  isLoading: boolean;
  errorMsg: string | null;
  driveConfigured: boolean;
  ownedGems: number;
  non5Epics: number[];
  onLoadFromDrive: () => void;
  onLocalFile: (file: File) => void;
}

export default function PullSaveLoader({
  save,
  isLoading,
  errorMsg,
  driveConfigured,
  ownedGems,
  non5Epics,
  onLoadFromDrive,
  onLocalFile,
}: Props) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles size={18} className="text-purple-400" /> 세이브 파일(<code>playerInfo.dat</code>) 불러오기
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            이미 설정된 Google Drive 연동으로 원클릭 불러오거나, 로컬 <code>.dat</code> 파일을 바로 올릴 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadFromDrive}
          disabled={isLoading}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 ${
            driveConfigured
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
          }`}
        >
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Cloud size={16} />}
          {driveConfigured ? 'Google Drive에서 최신 .dat 불러오기' : 'Google Drive 미연동 (우측 동기화에서 설정)'}
        </button>
      </div>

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
          const f = e.dataTransfer.files?.[0];
          if (f) onLocalFile(f);
        }}
        className={`cursor-pointer border-2 border-dashed rounded-xl p-4 text-center transition-all ${
          isDragging
            ? 'border-purple-400 bg-purple-500/10'
            : 'border-slate-700 bg-slate-950/50 hover:border-slate-500 hover:bg-slate-900/80'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".dat,*/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLocalFile(f);
            e.target.value = '';
          }}
        />
        <div className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-200">
          <Upload size={16} className="text-purple-400" />
          여기에 <code>playerInfo.dat</code> 파일을 드래그하거나 클릭해서 선택하세요
        </div>
        <div className="text-xs text-slate-500 mt-1">
          브라우저 내부에서만 복호화됩니다 (외부 서버 전송 없음 · v29+ TDS1 + gzip + NRBF 지원)
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/40 text-red-300 text-sm">
          <AlertCircle size={17} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 세이브 요약 상태 바 */}
      {save && (
        <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-800 text-xs">
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
            파일: <b className="text-white">{save.fileName}</b>
          </span>
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-amber-500/40 text-slate-300">
            보유 보석: <b className="text-amber-300">💎 {ownedGems.toLocaleString('en-US')}</b>
          </span>
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-purple-500/40 text-slate-300">
            에픽 천장: <b className="text-purple-300">{save.data.modulePity || 0} / 150</b>
          </span>
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
            희귀 천장: <b className="text-sky-300">{save.data.moduleRarePity || 0} / 10</b>
          </span>
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
            세이브 방어 밴:{' '}
            <b className="text-white">
              {save.savedArmorBanIds.map((id) => SUBSTAT_CLUSTER_NAMES[id] || id).join(', ') || '없음'}
            </b>
          </span>
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
            세이브 코어 밴: <b className="text-white">{save.savedCoreBanIds.length}개</b>
          </span>
          <span className="px-3 py-1 rounded-full bg-slate-950 border border-emerald-500/40 text-slate-300">
            미완성(비5성) 에픽:{' '}
            <b className="text-emerald-300">
              {non5Epics.length ? non5Epics.map((id) => MODULE_NAME_BY_INDEX[id]).join(', ') : '전부 5성'}
            </b>
          </span>
        </div>
      )}
    </div>
  );
}
