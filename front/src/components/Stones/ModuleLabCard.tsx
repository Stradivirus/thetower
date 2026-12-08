/**
 * 파일명: thetower/front/src/components/Stones/ModuleLabCard.tsx
 * 용도: 상단 모듈 선택 바 우측에 나란히 배치되는 탭(Main/Sub) 연동 상시 노출 Lab 카드
 */
import { FlaskConical } from 'lucide-react';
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
  typeLabel: string;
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
  typeLabel,
  selectedStat,
  isUnlocked,
  progress,
  updateProgress,
}: ModuleLabCardProps) {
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

  // 현재 탭(Main / Sub)에 해당하는 연구 항목만 상시 노출
  const items: LabItem[] = [];
  if (!isUnlocked || selectedStat === 'main') {
    items.push({
      key: primaryMainLabKey,
      label: '주모듈 주옵',
      value: primaryMainLab,
      totalPct: 100 + primaryMainLab,
      tooltip: `기본 100% + 연구 ${primaryMainLab}% (최대 Lv.30)`,
      accent: 'text-amber-300',
    });
    if (isUnlocked) {
      items.push({
        key: assistMainLabKey,
        label: '어시 주옵',
        value: assistMainLab,
        totalPct: Math.min(130, stoneMainPct + assistMainLab),
        tooltip: `스톤 ${stoneMainPct}% + 연구 ${assistMainLab}% (최대 Lv.30)`,
        accent: 'text-cyan-300',
      });
    }
  } else {
    items.push({
      key: assistSubLabKey,
      label: '어시 부옵',
      value: assistSubLab,
      totalPct: Math.min(100, stoneSubPct + assistSubLab),
      tooltip: `스톤 ${stoneSubPct}% + 연구 ${assistSubLab}% (최대 Lv.30)`,
      accent: 'text-emerald-300',
    });
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden flex flex-col h-full">
      {/* 상단 슬림 헤더 (좌측 4개 모듈 카드 헤더와 높이 통일) */}
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-800/40">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 min-w-0">
          <FlaskConical size={13} className="text-blue-400 shrink-0" />
          <span className="truncate">{typeLabel} Lab</span>
        </div>
        <span className="text-[10px] font-mono text-slate-500 shrink-0">Max 30</span>
      </div>

      {/* 본문: Main(2줄) 기준 최소 높이를 고정해 Main/Sub 전환 시 높이 흔들림 방지 */}
      <div className="px-3 py-1.5 min-h-[66px] flex-1 flex flex-col justify-center gap-1.5 bg-slate-950/40">
        {items.map((item) => (
          <div
            key={item.key}
            title={item.tooltip}
            className="flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                {item.label}
              </span>
              <span className={`text-[11px] font-mono font-bold ${item.accent}`}>
                {item.totalPct}%
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={item.value <= 0}
                onClick={() => updateLabLevel(item.key, item.value - 1)}
                className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-[11px] font-bold border border-slate-700 transition-colors disabled:opacity-35"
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
                className="w-10 h-6 text-center bg-slate-900 border border-slate-700 rounded-md text-[11px] font-mono font-bold text-white focus:outline-none focus:border-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                disabled={item.value >= MAX_LAB_LEVEL}
                onClick={() => updateLabLevel(item.key, item.value + 1)}
                className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-[11px] font-bold border border-slate-700 transition-colors disabled:opacity-35"
              >
                +
              </button>
              <button
                type="button"
                onClick={() =>
                  updateLabLevel(item.key, item.value === MAX_LAB_LEVEL ? 0 : MAX_LAB_LEVEL)
                }
                className="px-1.5 h-6 rounded-md bg-slate-800 hover:bg-blue-500/20 text-[10px] font-mono font-bold text-slate-300 hover:text-blue-300 border border-slate-700 transition-colors"
              >
                {item.value === MAX_LAB_LEVEL ? '0' : 'MAX'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
