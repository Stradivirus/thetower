/**
 * 파일명: thetower/front/src/components/Modules/ModuleHeader.tsx
 * 용도: 모듈 관리 페이지 상단 컨트롤 바
 * 기능: 장착/인벤토리 탭 전환, 변경 사항 저장 및 요약 버튼 제공, 스티키 헤더 적용
 */
import { List, Layers, Box, Sparkles, Table2 } from 'lucide-react';

interface Props {
  handleSave: () => void;                                                        // 저장 버튼 클릭 핸들러
  isChanged: boolean;                                                            // 변경 사항 존재 여부
  token: string | null;                                                          // 로그인 토큰 (버튼 활성화 여부 결정)
  viewMode: 'equipped' | 'inventory' | 'predict' | 'substats';                   // 현재 선택된 뷰 모드
  setViewMode: (mode: 'equipped' | 'inventory' | 'predict' | 'substats') => void;// 모드 변경 함수
}

export default function ModuleHeader({ 
  handleSave, isChanged, token,
  viewMode, setViewMode 
}: Props) {
  return (
    <div className="flex flex-col md:flex-row items-center justify-between gap-4 py-4 border-b border-slate-800 shrink-0 sticky top-0 bg-slate-950/95 backdrop-blur z-50 shadow-md">
      
      {/* 탭 전환 버튼 그룹 */}
      <div className="flex bg-slate-900/50 p-1 rounded-xl border border-slate-800">
        {/* 장착 정보 탭 */}
        <button
          onClick={() => setViewMode('equipped')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
            viewMode === 'equipped' 
              ? 'bg-slate-700 text-white shadow-sm' 
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          <Layers size={16} /> Equipped
        </button>
        {/* 인벤토리 탭 */}
        <button
          onClick={() => setViewMode('inventory')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
            viewMode === 'inventory' 
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-sm' 
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          <Box size={16} /> Inventory
        </button>
        {/* 모듈뽑 예측 탭 */}
        <button
          onClick={() => setViewMode('predict')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
            viewMode === 'predict' 
              ? 'bg-purple-600/20 text-purple-300 border border-purple-500/40 shadow-sm' 
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          <Sparkles size={16} /> 모듈뽑 예측
        </button>
        {/* 모듈 부옵션 표 탭 */}
        <button
          onClick={() => setViewMode('substats')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
            viewMode === 'substats' 
              ? 'bg-cyan-600/20 text-cyan-300 border border-cyan-500/40 shadow-sm' 
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          <Table2 size={16} /> 부옵션 표
        </button>
      </div>

      {/* 액션 버튼 그룹 */}
      <button 
        onClick={handleSave}
        className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all border text-sm bg-cyan-500/10 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500/20"
      >
        <List size={16} /> {!token ? 'Summary' : (isChanged ? 'Save & Summary*' : 'Save & Summary')}
      </button>
    </div>
  );
}