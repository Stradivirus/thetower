import { useState, useEffect, lazy, Suspense } from 'react';
import { getFullReport } from '../api/reports';
import { useReports } from '../contexts/ReportContext';
import type { FullReportV2 } from '../types/report';
import { T } from '../locales';
import ReportDetailV2 from './ReportDetailV2';

// 레거시 V1 상세 페이지는 V1 리포트 열람 시에만 지연 로드
const ReportDetailV1 = lazy(() => import('./V1/ReportDetailV1'));

interface Props {
  battleDate: string; // 조회할 리포트의 날짜 ID
  onBack: () => void;  // 뒤로 가기 핸들러
}

export default function ReportDetailPage({ battleDate, onBack }: Props) {
  const [data, setData] = useState<FullReportV2 | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const { deleteReportFromState, updateReportMemoInState, updateReportTournamentInState } = useReports();
  
  // 삭제 확인 팝업 상태 (V1, V2 공통 사용을 위해 부모에서 관리)
  const [deletePopup, setDeletePopup] = useState<{isOpen: boolean; x: number; y: number;}>({ isOpen: false, x: 0, y: 0 });

  const Text = T.detail; 
  const Common = T.common; 

  // 초기 데이터 로드 (취소 가드 + 에러 처리)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);

    getFullReport(battleDate)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load report detail:', err);
          setError(err instanceof Error ? err.message : '리포트를 불러오지 못했습니다.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [battleDate, retryCount]);

  /** 메모 수정 시 페이지 새로고침 없이 상세 데이터 및 전역 목록 상태 동기화 */
  const handleMemoUpdated = (newNotes: string) => {
    setData(prev => prev ? { ...prev, main: { ...prev.main, notes: newNotes } } : prev);
    updateReportMemoInState(battleDate, newNotes);
  };

  /** 토너먼트 플래그 수정 시 상세 데이터 및 전역 목록 상태 동기화 */
  const handleTournamentUpdated = (isTournament: boolean) => {
    setData(prev => prev ? { ...prev, main: { ...prev.main, is_tournament: isTournament } } : prev);
    updateReportTournamentInState(battleDate, isTournament);
  };

  /** 삭제 버튼 클릭 시 확인 팝업 표시 */
  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletePopup({ isOpen: true, x: e.clientX, y: e.clientY + 20 });
  };

  /** 실제 삭제 수행 */
  const handleConfirmDelete = async () => {
    try {
      await deleteReportFromState(battleDate);
      onBack();
    } catch (err) {
      console.error(err);
      alert(Text.ERR_DELETE);
    } finally {
      setDeletePopup(prev => ({ ...prev, isOpen: false }));
    }
  };

  if (loading) return <div className="text-center text-slate-400 py-20">{Common.LOADING}</div>;
  if (error || !data) {
    return (
      <div className="max-w-md mx-auto my-20 p-6 rounded-xl bg-slate-900 border border-slate-800 text-center space-y-4">
        <p className="text-sm text-rose-400 font-medium">
          {error || '리포트를 찾을 수 없습니다.'}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            다시 시도
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            돌아가기
          </button>
        </div>
      </div>
    );
  }

  // V2 데이터 존재 여부에 따라 분기 처리
  const handleClosePopup = () => setDeletePopup(prev => ({ ...prev, isOpen: false }));

  if (data.v2_main) {
    return (
      <ReportDetailV2
        data={data}
        onBack={onBack}
        onDelete={handleDeleteClick}
        deletePopup={deletePopup}
        onClosePopup={handleClosePopup}
        handleConfirmDelete={handleConfirmDelete}
        onMemoUpdated={handleMemoUpdated}
        onTournamentUpdated={handleTournamentUpdated}
      />
    );
  }

  // 기본적으로 V1 페이지 렌더링 (지연 로드)
  return (
    <Suspense fallback={<div className="text-center text-slate-400 py-20">{Common.LOADING}</div>}>
      <ReportDetailV1
        data={data}
        onBack={onBack}
        onDelete={handleDeleteClick}
        deletePopup={deletePopup}
        onClosePopup={handleClosePopup}
        handleConfirmDelete={handleConfirmDelete}
      />
    </Suspense>
  );
}
