/**
 * 파일명: thetower/front/src/components/Main/QuickMemoPopover.tsx
 * 용도: 메인/기록실 목록의 메모 칸에서 상세 페이지 이동 없이 1클릭으로 메모·뎀슬·토너·불협화음을 수정하는 인라인 팝오버
 */
import React, { useState, useRef, useEffect } from 'react';
import { Pencil, Check, Trash2, SlidersHorizontal, Trophy, Zap, Loader2 } from 'lucide-react';
import { updateMemo } from '../../api/reports';
import { useReports } from '../../contexts/ReportContext';
import { useGameData } from '../../contexts/GameDataContext';

interface QuickMemoPopoverProps {
  battleDate: string;
  notes?: string | null;
  compact?: boolean;
}

const QUICK_SLIDERS = [0, 17, 18, 19, 20, 21];
const ALL_SLIDERS = Array.from({ length: 36 }, (_, i) => i);
const DISSONANT_PRESETS = [
  { label: '공격', value: 'Dissonant - Attack' },
  { label: '방어', value: 'Dissonant - Defense' },
  { label: '유틸', value: 'Dissonant - Utility' },
  { label: '궁극', value: 'Dissonant - Ultimate' },
];

/** 기존 메모가 있으면 뎀슬 N만 교체하고, 없으면 뒤에 붙이거나 단독 설정 */
function mergeSliderIntoNote(current: string, level: number): string {
  const trimmed = current.trim();
  const sliderTag = `뎀슬 ${level}`;
  if (!trimmed) return sliderTag;
  if (/뎀슬\s*[-:]?\s*\d{1,2}/.test(trimmed)) {
    return trimmed.replace(/뎀슬\s*[-:]?\s*\d{1,2}/, sliderTag);
  }
  return `${trimmed} ${sliderTag}`;
}

export default function QuickMemoPopover({ battleDate, notes, compact = false }: QuickMemoPopoverProps) {
  const { isLoggedIn } = useGameData();
  const { updateReportMemoInState } = useReports();

  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(notes || '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(notes || '');
  }, [notes]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const stop = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const commitMemo = async (nextValue: string) => {
    const cleaned = nextValue.trim();
    if (cleaned === (notes || '').trim()) {
      setIsOpen(false);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await updateMemo(battleDate, cleaned);
      updateReportMemoInState(battleDate, cleaned);
      setDraft(cleaned);
      setIsOpen(false);
    } catch (err) {
      console.error('Quick memo update failed:', err);
      setSaveError('메모 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  // 비로그인(둘러보기) 모드는 기존 읽기 전용 표시 유지
  if (!isLoggedIn) {
    if (!notes) {
      return compact ? null : <span className="text-slate-800 text-xs">-</span>;
    }
    return (
      <div
        className={`bg-blue-500/10 border border-blue-500/30 px-2 rounded text-[10px] text-blue-300 truncate ${
          compact ? 'py-0.5 max-w-full inline-block' : 'py-1 w-full text-center cursor-help'
        }`}
        title={notes}
      >
        {notes}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative w-full flex justify-center items-center" onClick={stop}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setDraft(notes || '');
          setSaveError(null);
          setIsOpen((v) => !v);
        }}
        className={
          notes
            ? `group/memo flex items-center justify-center gap-1.5 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 hover:border-blue-400/60 px-2 rounded text-[11px] text-blue-300 transition-colors ${
                compact ? 'py-0.5 max-w-full' : 'py-1 w-full'
              }`
            : `group/memo flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] text-slate-400 hover:text-blue-300 bg-slate-900/50 hover:bg-blue-500/10 border border-dashed border-slate-700/80 hover:border-blue-500/50 transition-colors ${
                compact ? '' : 'w-full'
              }`
        }
        title={notes ? `${notes} (클릭 시 편집 가능)` : '클릭 시 메모 편집 가능'}
      >
        {notes ? (
          <>
            <span className="truncate">{notes}</span>
            <Pencil size={10} className="shrink-0 text-blue-400/80 group-hover/memo:text-blue-300" />
          </>
        ) : (
          <span className="inline-flex items-center gap-1 truncate">
            <Pencil size={10} className="shrink-0 text-slate-500 group-hover/memo:text-blue-400" />
            <span>{compact ? '메모 입력' : '클릭 시 편집 가능'}</span>
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="absolute right-0 top-full mt-1.5 z-50 w-[280px] bg-slate-900 border border-blue-500/40 rounded-xl p-3 shadow-2xl text-left space-y-2.5"
          onClick={stop}
        >
          {/* 자유 텍스트 입력 */}
          <div className="flex items-center gap-1.5">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void commitMemo(draft);
                }
              }}
              placeholder="메모 입력 (Enter 저장)"
              disabled={saving}
              className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => void commitMemo(draft)}
              disabled={saving}
              className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 transition-colors"
              title="저장"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            </button>
            {notes && (
              <button
                type="button"
                onClick={() => void commitMemo('')}
                disabled={saving}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-900/70 text-slate-400 hover:text-red-300 border border-slate-700 disabled:opacity-50 transition-colors"
                title="메모 비우기"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>

          {/* 뎀슬 원클릭 입력 */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-400">
              <span className="inline-flex items-center gap-1">
                <SlidersHorizontal size={11} /> 뎀슬 원클릭 저장
              </span>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value !== '') {
                    void commitMemo(mergeSliderIntoNote(draft, Number(e.target.value)));
                  }
                }}
                disabled={saving}
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] text-slate-300 focus:outline-none focus:border-emerald-500"
              >
                <option value="">0~35 선택</option>
                {ALL_SLIDERS.map((lv) => (
                  <option key={lv} value={lv}>
                    뎀슬 {lv}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {QUICK_SLIDERS.map((lv) => (
                <button
                  key={lv}
                  type="button"
                  disabled={saving}
                  onClick={() => void commitMemo(mergeSliderIntoNote(draft, lv))}
                  className="py-1 rounded-md bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-500/50 text-[11px] font-mono font-semibold text-slate-200 hover:text-emerald-300 transition-colors"
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>

          {/* 토너 · 불협화음 원클릭 입력 */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={saving}
                onClick={() => void commitMemo('토너')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-yellow-500/20 border border-slate-700 hover:border-yellow-500/50 text-[11px] font-semibold text-yellow-400 transition-colors"
              >
                <Trophy size={11} /> 토너
              </button>
              <span className="inline-flex items-center gap-0.5 text-[10px] text-purple-400 font-semibold ml-1">
                <Zap size={10} /> 불협:
              </span>
              {DISSONANT_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  disabled={saving}
                  onClick={() => void commitMemo(p.value)}
                  className="px-1.5 py-1 rounded-md bg-slate-800 hover:bg-purple-500/20 border border-slate-700 hover:border-purple-500/50 text-[10px] font-semibold text-purple-300 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {saveError && (
            <p className="text-[11px] text-rose-400 font-medium pt-1">{saveError}</p>
          )}
        </div>
      )}
    </div>
  );
}
