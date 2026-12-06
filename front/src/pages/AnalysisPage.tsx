/**
 * 파일명: thetower/front/src/pages/AnalysisPage.tsx
 * 용도: 심층 전투 분석 페이지 (서브 탭: 토너 분석 / 골타플 분석)
 */
import { useState } from 'react';
import { BarChart3, Trophy, Coins, Sparkles } from 'lucide-react';
import TournamentAnalysisTab from '../components/Analysis/TournamentAnalysisTab';

type AnalysisSubTab = 'tournament' | 'gtplus';

export default function AnalysisPage() {
  const [activeTab, setActiveTab] = useState<AnalysisSubTab>('tournament');

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 페이지 타이틀 + 서브 탭 스위처 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2.5 flex-wrap">
            <BarChart3 className="text-cyan-400" size={24} />
            {activeTab === 'tournament' ? (
              <>
                <span>토너먼트 심층 분석</span>
                <span className="text-xs font-semibold text-amber-300/90 bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                  신화리그만 가능
                </span>
              </>
            ) : (
              <span>골타플 심층 분석</span>
            )}
          </h1>
        </div>

        <div className="inline-flex bg-slate-900 border border-slate-800 rounded-xl p-1 gap-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('tournament')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
              activeTab === 'tournament'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Trophy size={15} />
            <span>토너 분석</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('gtplus')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
              activeTab === 'gtplus'
                ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 shadow-sm'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Coins size={15} />
            <span>골타플 분석</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-semibold">
              예정
            </span>
          </button>
        </div>
      </div>

      {/* 서브 탭 본문 */}
      {activeTab === 'tournament' ? (
        <TournamentAnalysisTab />
      ) : (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-yellow-500/10 border border-yellow-500/30 flex items-center justify-center mx-auto">
            <Sparkles size={24} className="text-yellow-400" />
          </div>
          <h2 className="text-lg font-bold text-white">골타플(Golden Tower+) 분석 준비 중</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            V2 기록의 <span className="text-yellow-300 font-semibold">최대 골든 콤보</span>,{' '}
            <span className="text-yellow-300 font-semibold">골든 콤보 코인 비중</span>, 시간당 코인 효율 비교 기능이 2차 업데이트로 추가될 예정입니다.
          </p>
        </div>
      )}
    </div>
  );
}
