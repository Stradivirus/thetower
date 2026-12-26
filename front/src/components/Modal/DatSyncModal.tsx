/**
 * 파일명: thetower/front/src/components/Modal/DatSyncModal.tsx
 * 용도: playerInfo.dat 자동 동기화 모달 진입점 컨테이너
 * 기능: useDatSyncModal 훅과 가이드·드라이브 설정·미리보기 하위 뷰 조합
 */
import { X, Cloud, CheckCircle2, AlertCircle, BookOpen, ArrowLeft } from 'lucide-react';
import useEscKey from '../../hooks/useEscKey';
import type { AutoSyncState } from '../../hooks/useAutoDatSync';
import DatSyncGuideView from './DatSync/DatSyncGuideView';
import DatSyncDrivePanel from './DatSync/DatSyncDrivePanel';
import DatSyncPreviewSection from './DatSync/DatSyncPreviewSection';
import { useDatSyncModal } from './DatSync/useDatSyncModal';

interface DatSyncModalProps {
  onClose: () => void;
  autoSyncState?: AutoSyncState;
}

export default function DatSyncModal({ onClose, autoSyncState }: DatSyncModalProps) {
  useEscKey(onClose);
  const s = useDatSyncModal();

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 bg-slate-900/95 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              {s.showGuide ? <BookOpen size={22} className="text-blue-400" /> : <Cloud size={22} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-white leading-tight">
                {s.showGuide ? 'playerInfo.dat 동기화 방법 안내' : 'playerInfo.dat 자동 동기화'}
              </h2>
              <p className="text-sm text-slate-400 mt-0.5">
                {s.showGuide
                  ? '로컬 파일 업로드 또는 Google Drive 원클릭 연동 설정 방법입니다.'
                  : '브라우저 내부에서만 복호화되며, Apps Script 키는 서버로 전송되지 않습니다.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => s.setShowGuide((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold border transition-colors ${
                s.showGuide
                  ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-600'
                  : 'bg-slate-800 hover:bg-slate-700 text-blue-400 border-slate-700'
              }`}
            >
              {s.showGuide ? <ArrowLeft size={16} /> : <BookOpen size={16} />}
              <span>{s.showGuide ? '돌아가기' : '연동 방법'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="닫기 (ESC)"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {s.showGuide ? (
            <DatSyncGuideView onBack={() => s.setShowGuide(false)} onError={s.setErrorMsg} />
          ) : (
            <>
              <DatSyncDrivePanel
                gdUrl={s.gdUrl}
                setGdUrl={s.setGdUrl}
                gdKey={s.gdKey}
                setGdKey={s.setGdKey}
                isDriveConfigured={s.isDriveConfigured}
                showDriveSettings={s.showDriveSettings}
                setShowDriveSettings={s.setShowDriveSettings}
                autoEnabled={s.autoEnabled}
                setAutoEnabled={s.setAutoEnabled}
                autoInterval={s.autoInterval}
                setAutoInterval={s.setAutoInterval}
                autoTargets={s.autoTargets}
                setAutoTargets={s.setAutoTargets}
                autoSyncState={autoSyncState}
                isLoading={s.isLoading}
                isApplying={s.isApplying}
                hasPreview={Boolean(s.preview)}
                onFetchFromDrive={() => void s.handleFetchFromDrive()}
                onDisconnectDrive={s.handleDisconnectDrive}
                onLocalFile={(f) => void s.handleLocalFile(f)}
              />

              {s.errorMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/40 text-red-300 text-sm">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>{s.errorMsg}</span>
                </div>
              )}

              {s.successMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-sm">
                  <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                  <span>{s.successMsg}</span>
                </div>
              )}

              {s.preview && (
                <DatSyncPreviewSection
                  preview={s.preview}
                  syncBattles={s.syncBattles}
                  setSyncBattles={s.setSyncBattles}
                  syncTiers={s.syncTiers}
                  setSyncTiers={s.setSyncTiers}
                  syncModules={s.syncModules}
                  setSyncModules={s.setSyncModules}
                  syncStones={s.syncStones}
                  setSyncStones={s.setSyncStones}
                  sliderNoteLevel={s.sliderNoteLevel}
                  perRunNotes={s.perRunNotes}
                  setPerRunNotes={s.setPerRunNotes}
                  onApplyBulkSlider={s.handleApplyBulkSlider}
                  isApplying={s.isApplying}
                  onApplySync={() => void s.handleApplySync()}
                  onClose={onClose}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
