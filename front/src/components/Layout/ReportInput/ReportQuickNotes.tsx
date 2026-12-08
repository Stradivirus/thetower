/**
 * 파일명: thetower/front/src/components/Layout/ReportInput/ReportQuickNotes.tsx
 * 용도: 리포트 입력 모달 우측 포스트잇(퀵 메모) 사이드바 컴포넌트
 * 기능: 현재 포커스된 슬롯(#N)에 토너먼트 / 뎀슬(0, 17~21 및 0~35 전체 선택) / 불협화음 프리셋 메모 즉시 입력
 */
import { useEffect, useRef, useState } from 'react';
import { Trophy, Zap, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { T } from '../../../locales';

interface ReportQuickNotesProps {
  activeIndex: number;
  loading: boolean;
  onSelectNote: (noteValue: string) => void;
}

const QUICK_SLIDERS = [0, 17, 18, 19, 20, 21];
const ALL_SLIDERS = Array.from({ length: 36 }, (_, i) => i);

export default function ReportQuickNotes({
  activeIndex,
  loading,
  onSelectNote,
}: ReportQuickNotesProps) {
  const Text = T.detail;
  const [showAllSliders, setShowAllSliders] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  // 팝오버 바깥 클릭 시 자동 닫기
  useEffect(() => {
    if (!showAllSliders) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowAllSliders(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showAllSliders]);

  // 불협화음 서브 메뉴 데이터
  const DISSONANT_SUBS = [
    { key: 'attack',  label: Text.BTN_ATTACK,  value: 'Dissonant - Attack'  },
    { key: 'defense', label: Text.BTN_DEFENSE, value: 'Dissonant - Defense' },
    { key: 'util',    label: Text.BTN_UTILITY, value: 'Dissonant - Utility' },
    { key: 'ult',     label: Text.BTN_ULTIMATE, value: 'Dissonant - Ultimate' },
  ];

  const handleSelectSlider = (level: number) => {
    onSelectNote(`뎀슬 ${level}`);
    setShowAllSliders(false);
  };

  return (
    <div className="hidden xl:flex absolute top-4 -right-24 flex-col gap-1.5 w-[88px]">
      <div className="text-center text-sm font-extrabold text-blue-400 bg-slate-900/95 border border-blue-500/40 rounded-lg py-1.5 mb-0.5 shadow-md">
        #{activeIndex + 1} 메모
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={() => onSelectNote(Text.BTN_TOURNAMENT)}
        className="flex items-center justify-center gap-1.5 w-full py-2 bg-slate-800 hover:bg-yellow-500/20 border border-slate-600 hover:border-yellow-500/50 rounded-lg text-yellow-400 transition-all text-[11px] font-medium shadow-[2px_2px_0_#0f172a] disabled:opacity-50"
      >
        <Trophy size={12} className="text-yellow-500" />
        {Text.BTN_TOURNAMENT}
      </button>

      <div className="border-t border-slate-700 my-1" />

      {/* 뎀슬(Damage Slider) 퀵 선택 + 0~35 전체 선택 */}
      <div ref={pickerRef} className="relative flex flex-col gap-1.5">
        <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-400 py-0.5">
          <SlidersHorizontal size={11} />
          {Text.LBL_DAMAGE_SLIDER}
        </div>

        <div className="grid grid-cols-2 gap-1">
          {QUICK_SLIDERS.map((lv) => (
            <button
              key={lv}
              type="button"
              disabled={loading}
              onClick={() => handleSelectSlider(lv)}
              className="py-1.5 bg-slate-800 hover:bg-emerald-500/20 border border-slate-600 hover:border-emerald-500/50 rounded-lg text-slate-200 hover:text-emerald-300 transition-all text-[11px] font-mono font-semibold shadow-[2px_2px_0_#0f172a] disabled:opacity-50"
            >
              {lv}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => setShowAllSliders((prev) => !prev)}
          className={`flex items-center justify-center gap-1 w-full py-1.5 border rounded-lg transition-all text-[11px] font-medium shadow-[2px_2px_0_#0f172a] disabled:opacity-50 ${
            showAllSliders
              ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
              : 'bg-slate-800/90 hover:bg-emerald-500/15 border-slate-600 hover:border-emerald-500/50 text-slate-300 hover:text-emerald-300'
          }`}
        >
          <span>{Text.BTN_SLIDER_ALL}</span>
          <ChevronDown
            size={11}
            className={`transition-transform ${showAllSliders ? 'rotate-180' : ''}`}
          />
        </button>

        {showAllSliders && (
          <div className="absolute top-0 right-full mr-2 z-50 w-[228px] bg-slate-900 border border-emerald-500/40 rounded-xl p-2.5 shadow-2xl">
            <div className="flex items-center justify-between mb-2 px-0.5">
              <span className="text-[11px] font-bold text-emerald-400">
                {Text.LBL_DAMAGE_SLIDER} (0 ~ 35)
              </span>
              <span className="text-[10px] text-slate-500">클릭 입력</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {ALL_SLIDERS.map((lv) => {
                const isQuick = QUICK_SLIDERS.includes(lv);
                return (
                  <button
                    key={lv}
                    type="button"
                    disabled={loading}
                    onClick={() => handleSelectSlider(lv)}
                    className={`py-1.5 rounded-md text-[11px] font-mono font-semibold border transition-colors ${
                      isQuick
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
                        : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:bg-emerald-500/20 hover:border-emerald-500/50 hover:text-emerald-200'
                    }`}
                  >
                    {lv}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-700 my-1" />

      <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-purple-400 py-1">
        <Zap size={11} />
        {Text.LBL_DISSONANT}
      </div>

      {DISSONANT_SUBS.map((sub) => (
        <button
          key={sub.key}
          type="button"
          disabled={loading}
          onClick={() => onSelectNote(sub.value)}
          className="w-full py-1.5 bg-slate-800 hover:bg-purple-500/20 border border-slate-600 hover:border-purple-500/50 rounded-lg text-slate-300 hover:text-purple-300 transition-all text-[11px] font-medium shadow-[2px_2px_0_#0f172a] disabled:opacity-50"
        >
          {sub.label}
        </button>
      ))}
    </div>
  );
}
