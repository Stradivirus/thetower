/**
 * 파일명: thetower/front/src/components/Modal/SummaryModal.tsx
 * 용도: 사용자의 전체 게임 상태(모듈, 카드, 궁무)를 한눈에 보여주는 요약 모달
 * 기능: 하위 요약 컴포넌트들을 통합 레이아웃으로 배치, ESC 키 닫기 및 배경 클릭 닫기 지원
 */
import { useEffect, useState } from 'react';
import SummaryModules from './SummaryModules';
import { SummaryCards } from './SummaryCards';
import { SummaryWeapons } from './SummaryWeapons';
import SummaryModalMobile from './SummaryModalMobile';
import useEscKey from '../../hooks/useEscKey';

interface Props {
  isOpen: boolean;                  // 모달 오픈 여부
  onClose: () => void;              // 모달 닫기 핸들러
  progress: Record<string, any>;    // 사용자의 진행도 데이터
}

const MOBILE_QUERY = '(max-width: 767px)';

const getIsMobileViewport = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOBILE_QUERY).matches;
};

export default function UwSummaryModal({ isOpen, onClose, progress }: Props) {
  const [isMobile, setIsMobile] = useState<boolean>(getIsMobileViewport);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Rules of Hooks 준수: 모든 조건부 return 이전에 훅 호출 (모바일은 SummaryModalMobile이 ESC 처리)
  useEscKey(onClose, isOpen && !isMobile);

  // 모바일이면 전용 풀스크린 모달로 연결
  if (isMobile) {
    return (
      <SummaryModalMobile
        isOpen={isOpen}
        onClose={onClose}
        progress={progress}
      />
    );
  }

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Build summary"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
    >
      {/* 배경 오버레이 (클릭 시 닫힘) */}
      <div 
        className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-300 pointer-events-auto ${isOpen ? 'opacity-100' : 'opacity-0'}`} 
        onClick={onClose} 
      />
      
      {/* 모달 컨테이너: 내용물 크기에 맞춰 너비가 자동 조절됨 (w-fit) */}
      <div className={`relative w-fit max-w-[95vw] max-h-[90vh] bg-[#0f172a] border border-slate-800 rounded-2xl shadow-2xl transform transition-all duration-300 ease-in-out pointer-events-auto flex flex-col ${isOpen ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}>

        {/* 메인 컨텐츠 영역: 스크롤 가능 */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          
          <div className="flex gap-6 items-start">

            {/* 왼쪽 섹션: 장착 중인 모듈 정보 (고정 너비) */}
            <div className="w-[480px] shrink-0">
               <SummaryModules />
            </div>

            {/* 오른쪽 섹션: 마스터리 카드 및 궁극 무기 현황 */}
            <div className="flex flex-row gap-4 min-w-0">
              <SummaryWeapons progress={progress} />
              <SummaryCards progress={progress} />
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}