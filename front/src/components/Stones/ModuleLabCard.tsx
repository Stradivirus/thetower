/**
 * 파일명: thetower/front/src/components/Stones/ModuleLabCard.tsx
 * 용도: 모듈 슬롯·탭(Main/Sub) 연동 접이식 효율 연구(Lab 0~30%) 바
 */
import { useState } from 'react';
import { FlaskConical, ChevronDown } from 'lucide-react';
import moduleCosts from '../../data/module_costs.json';

const MAX_LAB_LEVEL = 30;

function getStoneEfficiencyPct(level: number, maxLevel: number): number {
  const clamped = Math.min(Math.max(level || 0, 0), maxLevel);
  if (clamped <= 0) return 1;
  const found = moduleCosts.common_efficiency.levels.find((l) => l.level === clamped);
  return found ? found.value : clamped;
}

interface ModuleLabCardProps {
  selectedType: 'attack' | 'defense' | 'generator' | 'core';
  selectedStat: 'main' | 'sub';
  isUnlocked: boolean;
  progress: Record<string, any>;
  updateProgress: (key: string, level: number) => void;
}

interface LabItem {
  key: string;
  label: string;
  value: number;
  totalPct: number;
  tooltip: string;
  accent: string;
}

export default function ModuleLabCard({
  selectedType,
  selectedStat,
  isUnlocked,
  progress,
  updateProgress,
}: ModuleLabCardProps) {
  const [isOpen, setIsOpen] = useState(false);

  const stoneMainPct = getStoneEfficiencyPct(
    Number(progress[`module_${selectedType}_main`] || 0),
    100
  );
  const stoneSubPct = getStoneEfficiencyPct(
    Number(progress[`module_${selectedType}_sub`] || 0),
    70
  );

  const primaryMainLabKey = `module_lab_${selectedType}_primary_main`;
  const assistMainLabKey = `module_lab_${selectedType}_assist_main`;
  const assistSubLabKey = `module_lab_${selectedType}_assist_sub`;

  const clampLab = (v: number) => Math.min(MAX_LAB_LEVEL, Math.max(0, Math.round(v)));
  const primaryMainLab = clampLab(Number(progress[primaryMainLabKey] || 0));
  const assistMainLab = clampLab(Number(progress[assistMainLabKey] || 0));
  const assistSubLab = clampLab(Number(progress[assistSubLabKey] || 0));

  const updateLabLevel = (labKey: string, nextVal: number) => {
    updateProgress(labKey, clampLab(nextVal));
  };

  // 현재 탭(Main / Sub)에 해당하는 연구 항목만 노출
  const items: LabItem[] = [];
  if (!isUnlocked || selectedStat === 'main') {
    items.push({
      key: primaryMainLabKey,
      label: '주모듈 주옵션',
      value: primaryMainLab,
      totalPct: 100 + primaryMainLab,
      tooltip: `기본 100% + 연구 ${primaryMainLab}% (최대 Lv.30)`,
      accent: 'text-amber-300',
    });
    if (isUnlocked) {
      items.push({
        key: assistMainLabKey,
        label: '어시 주옵션',
        value: assistMainLab,
        totalPct: Math.min(130, stoneMainPct + assistMainLab),
        tooltip: `스톤 ${stoneMainPct}% + 연구 ${assistMainLab}% (최대 Lv.30)`,
        accent: 'text-cyan-300',
      });
    }
  } else {
    items.push({
      key: assistSubLabKey,
      label: '어시 부옵션',
      value: assistSubLab,
      totalPct: Math.min(100, stoneSubPct + assistSubLab),
      tooltip: `스톤 ${stoneSubPct}% + 연구 ${assistSubLab}% (최대 Lv.30)`,
      accent: 'text-emerald-300',
    });
  }

  return (
    <div className="w-full max-w-2xl mb-4 bg-slate-900/75 border border-slate-800 rounded-xl overflow-hidden transition-colors">
      {/* 평소 1줄 요약 바 (클릭 시 펼침) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-800/40 transition-colors text-left"
      >
        <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-300">
            <FlaskConical size={13} className="text-blue-400" />
            <span>Lab</span>
          </span>

          {items.map((item) => (
            <span
              key={item.key}
              title={item.tooltip}
              className="inline-flex items-center gap-1.5 font-mono"
            >
              <span className="font-sans text-slate-400">{item.label}</span>
              <span className={`font-bold ${item.accent}`}>{item.totalPct}%</span>
              {item.value > 0 && (
                <span className="text-[10px] text-slate-500">(+{item.value})</span>
              )}
            </span>
          ))}
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 shrink-0">
          <span>{isOpen ? '닫기' : '수정'}</span>
          <ChevronDown
            size={13}
            className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* 펼침 영역: 컴팩트 인라인 조절 행 */}
      {isOpen && (
        <div className="px-4 py-3 border-t border-slate-800/80 bg-slate-950/50 space-y-2.5 animate-fade-in">
          {items.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3"
              title={item.tooltip}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-semibold text-slate-200 truncate">
                  {item.label}
                </span>
                <span className={`text-xs font-mono font-bold ${item.accent}`}>
                  {item.totalPct}%
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={item.value <= 0}
                  onClick={() => updateLabLevel(item.key, item.value - 1)}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs font-bold border border-slate-700 transition-colors disabled:opacity-35"
                >
                  -
                </button>
                <input
                  type="number"
                  min={0}
                  max={MAX_LAB_LEVEL}
                  value={item.value}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    updateLabLevel(item.key, Number.isFinite(parsed) ? parsed : 0);
                  }}
                  className="w-12 h-7 text-center bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono font-bold text-white focus:outline-none focus:border-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  disabled={item.value >= MAX_LAB_LEVEL}
                  onClick={() => updateLabLevel(item.key, item.value + 1)}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs font-bold border border-slate-700 transition-colors disabled:opacity-35"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLabLevel(item.key, item.value === MAX_LAB_LEVEL ? 0 : MAX_LAB_LEVEL)
                  }
                  className="w-11 h-7 rounded-lg bg-slate-800 hover:bg-blue-500/20 text-[10px] font-mono font-bold text-slate-300 hover:text-blue-300 border border-slate-700 transition-colors"
                >
                  {item.value === MAX_LAB_LEVEL ? '0' : 'MAX'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
