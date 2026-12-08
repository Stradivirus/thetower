/**
 * 파일명: thetower/front/src/components/Stones/ModuleTab.tsx
 * 용도: 스톤 계산기 페이지의 'Modules' 탭 컨텐츠
 * 기능: 모듈 슬롯별 해금 상태 확인, 메인/서브 스탯 효율 강화 비용 테이블 표시 및 업그레이드 관리
 */
import { useState } from 'react';
import { Sword, Shield, Zap, Box, Disc, Star, Lock, FlaskConical } from 'lucide-react';
import moduleCosts from '../../data/module_costs.json';
import { stoneStyles as styles, formatNum, ResetButton } from './StoneShared';
import { calculateModuleSlotEfficiencyStones } from '../../utils/stoneCalculations';

const MAX_LAB_LEVEL = 30;

function getStoneEfficiencyPct(level: number, maxLevel: number): number {
  const clamped = Math.min(Math.max(level || 0, 0), maxLevel);
  if (clamped <= 0) return 1;
  const found = moduleCosts.common_efficiency.levels.find((l) => l.level === clamped);
  return found ? found.value : clamped;
}

interface Props {
  progress: Record<string, any>;
  updateProgress: (key: string, level: number) => void;
}

export default function ModuleTab({ progress, updateProgress }: Props) {
  // 현재 선택된 모듈 타입 및 스탯 종류 상태 관리
  const [selectedType, setSelectedType] = useState<'attack' | 'defense' | 'generator' | 'core'>('attack');
  const [selectedStat, setSelectedStat] = useState<'main' | 'sub'>('main');

  // 모듈 종류 정의 (아이콘 및 테마 색상 포함)
  const moduleTypes = [
    { id: 'attack', label: 'Attack', icon: Sword, color: 'text-rose-400', border: 'border-rose-500/50' },
    { id: 'defense', label: 'Defense', icon: Shield, color: 'text-blue-400', border: 'border-blue-500/50' },
    { id: 'generator', label: 'Generator', icon: Zap, color: 'text-yellow-400', border: 'border-yellow-500/50' },
    { id: 'core', label: 'Core', icon: Box, color: 'text-purple-400', border: 'border-purple-500/50' },
  ] as const;

  // 스탯 종류 정의 (메인/서브)
  const statTypes = [
    { id: 'main', label: 'Main Stat', icon: Star },
    { id: 'sub', label: 'Sub Stat', icon: Disc },
  ] as const;

  /** 현재 선택된 모듈의 슬롯이 해금(Unlock)되었는지 여부를 확인합니다. */
  const isUnlocked = progress[`module_unlock_${selectedType}`] >= 1;

  // 현재 선택된 탭의 진행도 키 생성
  const currentKey = `module_${selectedType}_${selectedStat}`;
  const currentLevel = progress[currentKey] || 0;

  // 서브 스탯의 경우 최대 70레벨까지만 제한 (displayLevel 69에 대응)
  const maxAllowedLevel = selectedStat === 'sub' ? 70 : 100;

  /** 아직 도달하지 않은 레벨의 비용 데이터만 필터링합니다. */
  const remainingLevels = moduleCosts.common_efficiency.levels
    .slice(0, maxAllowedLevel)
    .map((lv, idx) => ({ ...lv, displayLevel: idx === 0 ? 'Base' : idx }))
    .filter(lv => lv.level > currentLevel);

  const totalCost = remainingLevels.reduce((acc, cur) => acc + cur.cost, 0);

  const activeTypeInfo = moduleTypes.find(t => t.id === selectedType)!;

  // 현재 슬롯의 스톤 효율(%) 및 연구 보너스(0~30%)
  const stoneMainPct = getStoneEfficiencyPct(Number(progress[`module_${selectedType}_main`] || 0), 100);
  const stoneSubPct = getStoneEfficiencyPct(Number(progress[`module_${selectedType}_sub`] || 0), 70);

  const primaryMainLabKey = `module_lab_${selectedType}_primary_main`;
  const assistMainLabKey = `module_lab_${selectedType}_assist_main`;
  const assistSubLabKey = `module_lab_${selectedType}_assist_sub`;

  const primaryMainLab = Math.min(MAX_LAB_LEVEL, Math.max(0, Number(progress[primaryMainLabKey] || 0)));
  const assistMainLab = Math.min(MAX_LAB_LEVEL, Math.max(0, Number(progress[assistMainLabKey] || 0)));
  const assistSubLab = Math.min(MAX_LAB_LEVEL, Math.max(0, Number(progress[assistSubLabKey] || 0)));

  const updateLabLevel = (labKey: string, nextVal: number) => {
    const clamped = Math.min(MAX_LAB_LEVEL, Math.max(0, Math.round(nextVal)));
    updateProgress(labKey, clamped);
  };

  const labCards = [
    {
      key: primaryMainLabKey,
      title: '주모듈 주옵션',
      subLabel: 'Primary Bonus',
      value: primaryMainLab,
      totalPct: 100 + primaryMainLab,
      breakdown: `기본 100% + 연구 ${primaryMainLab}%`,
      accent: 'text-amber-300',
      locked: false,
    },
    {
      key: assistMainLabKey,
      title: '어시 주옵션',
      subLabel: 'Assist Bonus',
      value: assistMainLab,
      totalPct: Math.min(130, stoneMainPct + assistMainLab),
      breakdown: `스톤 ${stoneMainPct}% + 연구 ${assistMainLab}%`,
      accent: 'text-cyan-300',
      locked: !isUnlocked,
    },
    {
      key: assistSubLabKey,
      title: '어시 부옵션',
      subLabel: 'Assist Substats',
      value: assistSubLab,
      totalPct: Math.min(100, stoneSubPct + assistSubLab),
      breakdown: `스톤 ${stoneSubPct}% + 연구 ${assistSubLab}%`,
      accent: 'text-emerald-300',
      locked: !isUnlocked,
    },
  ];

  return (
    <div className="flex flex-col items-center animate-fade-in w-full">
      
      {/* 1. 모듈 종류 선택 섹션 (4개 슬롯) */}
      <div className="flex flex-wrap justify-center gap-3 mb-4 w-full max-w-3xl">
        {moduleTypes.map((type) => {
          const typeUnlocked = progress[`module_unlock_${type.id}`] >= 1;
          const slotStones = calculateModuleSlotEfficiencyStones(progress, type.id);
          
          return (
            <button
              key={type.id}
              onClick={() => setSelectedType(type.id)}
              className={`
                flex flex-col items-center justify-center gap-0.5 px-4 py-2.5 rounded-xl border transition-all flex-1 min-w-[140px] relative overflow-hidden
                ${selectedType === type.id 
                  ? `bg-slate-800 ${type.border} ring-1 ring-offset-0 ring-offset-transparent ${type.color.replace('text-', 'ring-')}` 
                  : 'bg-slate-900 border-slate-800 text-slate-500 hover:bg-slate-800'
                }
                ${!typeUnlocked && selectedType !== type.id ? 'opacity-50' : ''}
              `}
            >
              {/* 잠김 상태일 때 자물쇠 아이콘 표시 */}
              {!typeUnlocked && (
                <div className="absolute top-1 right-1.5">
                  <Lock size={12} className="text-slate-600" />
                </div>
              )}

              <div className="flex items-center gap-2">
                <type.icon size={18} className={selectedType === type.id ? type.color : 'text-slate-500'} />
                <span className={`font-bold text-sm ${selectedType === type.id ? 'text-white' : ''}`}>
                  {type.label}
                </span>
              </div>
              <span className={`text-sm font-mono font-bold leading-tight ${selectedType === type.id ? 'text-yellow-400' : 'text-slate-400'}`}>
                {formatNum(slotStones)}
              </span>
            </button>
          );
        })}
      </div>

      {/* 1.5. 모듈 효율 연구 (Lab 0~30%, +1%/Lv) */}
      <div className="w-full max-w-2xl mb-6 bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <FlaskConical size={15} className="text-blue-400" />
            <span className="capitalize">{activeTypeInfo.label} 모듈 효율 연구 (Lab)</span>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            최대 Lv.30 (+30%) · 스톤 비용 미포함
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {labCards.map((card) => (
            <div
              key={card.key}
              className={`rounded-xl border p-3 bg-slate-950/70 transition-colors ${
                card.locked
                  ? 'border-slate-800/60 opacity-50'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs font-bold text-slate-200">{card.title}</span>
                <span className={`text-xs font-mono font-black ${card.accent}`}>
                  {card.locked ? '-' : `${card.totalPct}%`}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 mb-2.5">{card.subLabel}</div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={card.locked || card.value <= 0}
                  onClick={() => updateLabLevel(card.key, card.value - 1)}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs font-bold border border-slate-700 disabled:opacity-40"
                >
                  -
                </button>
                <input
                  type="number"
                  min={0}
                  max={MAX_LAB_LEVEL}
                  disabled={card.locked}
                  value={card.value}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    updateLabLevel(card.key, Number.isFinite(parsed) ? parsed : 0);
                  }}
                  className="w-full h-7 text-center bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono font-bold text-white focus:outline-none focus:border-blue-500 disabled:opacity-40"
                />
                <button
                  type="button"
                  disabled={card.locked || card.value >= MAX_LAB_LEVEL}
                  onClick={() => updateLabLevel(card.key, card.value + 1)}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs font-bold border border-slate-700 disabled:opacity-40"
                >
                  +
                </button>
                <button
                  type="button"
                  disabled={card.locked}
                  onClick={() =>
                    updateLabLevel(card.key, card.value === MAX_LAB_LEVEL ? 0 : MAX_LAB_LEVEL)
                  }
                  className="px-2 h-7 rounded-lg bg-slate-800 hover:bg-blue-500/20 text-[10px] font-mono font-bold text-slate-300 hover:text-blue-300 border border-slate-700 disabled:opacity-40"
                >
                  {card.value === MAX_LAB_LEVEL ? '0' : 'MAX'}
                </button>
              </div>

              <div className="mt-2 text-[10px] text-slate-500 font-mono truncate" title={card.breakdown}>
                {card.locked ? '어시스트 슬롯 해금 필요' : card.breakdown}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. 스탯 종류 선택 섹션 (슬롯이 해금된 경우에만 표시) */}
      {isUnlocked && (
        <div className="flex justify-center bg-slate-900/50 p-1 rounded-xl border border-slate-800 mb-8 animate-fade-in gap-1">
          {statTypes.map((stat) => {
            const statStones = calculateModuleSlotEfficiencyStones(progress, selectedType, stat.id);
            return (
              <button
                key={stat.id}
                onClick={() => setSelectedStat(stat.id)}
                className={`
                  flex flex-col items-center justify-center px-6 py-1.5 rounded-lg text-sm font-bold transition-all
                  ${selectedStat === stat.id 
                    ? 'bg-slate-700 text-white shadow-sm' 
                    : 'text-slate-500 hover:text-slate-300'
                  }
                `}
              >
                <div className="flex items-center gap-1.5">
                  <stat.icon size={14} />
                  <span>{stat.label}</span>
                </div>
                <span className={`text-sm font-mono font-bold leading-tight mt-0.5 ${selectedStat === stat.id ? 'text-yellow-400' : 'text-slate-400'}`}>
                  {formatNum(statStones)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. 비용 테이블 또는 잠김 안내 섹션 */}
      <div className={`w-full max-w-2xl ${styles.card} border-t-4 ${isUnlocked ? activeTypeInfo.border.replace('/50', '') : 'border-slate-700'} transition-colors duration-300`}>
        
        {/* 테이블 헤더 */}
        <div className={`${styles.uwHeader} ${!isUnlocked ? 'bg-slate-900/50' : ''}`}>
          <div className="flex items-center gap-2">
            {isUnlocked ? (
              <>
                <activeTypeInfo.icon size={16} className={activeTypeInfo.color} />
                <span className="capitalize">{activeTypeInfo.label} Module</span>
                <span className="text-slate-600">/</span>
                <span className="text-slate-300 capitalize">{selectedStat} Efficiency</span>
              </>
            ) : (
              <>
                <Lock size={16} className="text-slate-500" />
                <span className="text-slate-400 font-bold">{activeTypeInfo.label} Module Locked</span>
              </>
            )}
          </div>
          
          {/* 해금된 상태에서 진행도가 있을 때만 리셋 버튼 노출 */}
          {isUnlocked && currentLevel > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm font-mono font-bold text-yellow-400">
                {formatNum(calculateModuleSlotEfficiencyStones(progress, selectedType, selectedStat))}
              </span>
              <ResetButton onClick={(e) => { e.stopPropagation(); updateProgress(currentKey, 0); }} />
            </div>
          )}
        </div>

        {/* 테이블 본문 컨텐츠 */}
        {isUnlocked ? (
          <div className={styles.tableContainer}>
            <table className="w-full text-xs text-left">
              <thead>
                <tr>
                  <th className={styles.th}>Level</th>
                  <th className={styles.th}>Value</th>
                  <th className={styles.th}>Cost</th>
                  <th className={styles.th}>Cumul.</th>
                </tr>
              </thead>
              <tbody>
                {remainingLevels.map((lv, idx) => {
                   const cumulative = remainingLevels.slice(0, idx + 1).reduce((a, b) => a + b.cost, 0);
                   return (
                    <tr 
                      key={lv.level} 
                      className={styles.tr} 
                      onClick={() => updateProgress(currentKey, lv.level)}
                    >
                      <td className={styles.td}>
                        {lv.displayLevel === 'Base' ? <span className="text-slate-500 font-bold">Base</span> : lv.displayLevel}
                      </td>
                      <td className={`${styles.td} text-cyan-400`}>{lv.value}%</td>
                      <td className={`${styles.td} text-yellow-400`}>{lv.cost > 0 ? formatNum(lv.cost) : '-'}</td>
                      <td className={`${styles.td} text-slate-500`}>{cumulative > 0 ? formatNum(cumulative) : '-'}</td>
                    </tr>
                   );
                })}
                {/* 모든 레벨 완료 시 */}
                {remainingLevels.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    Maximum Level Reached! 🎉
                  </td></tr>
                )}
              </tbody>
              {remainingLevels.length > 0 && (
                <tfoot>
                  <tr>
                    <td className={styles.tfootTd} colSpan={2}>Total Left</td>
                    <td className={`${styles.tfootTd} text-yellow-400`}>{formatNum(totalCost)}</td>
                    <td className={styles.tfootTd}></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          /* 슬롯이 잠겨있을 때의 안내 화면 */
          <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-4">
            <div className="p-4 bg-slate-800/50 rounded-full">
              <Lock size={32} className="text-slate-600" />
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-slate-400 mb-1">Slot Locked</p>
              <p className="text-xs">Unlock this module slot in the <span className="text-blue-400 font-bold">Unlock Tab</span> first.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}