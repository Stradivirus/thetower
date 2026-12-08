/**
 * 파일명: thetower/front/src/components/Stones/ModuleTab.tsx
 * 용도: 스톤 계산기 페이지의 'Modules' 탭 컨텐츠
 * 기능: Attack/Defense/Generator/Core(Main·Sub 1클릭) + 우측 상시 Lab 카드 일렬 배치 및 비용 테이블 관리
 */
import { useState } from 'react';
import { Sword, Shield, Zap, Box, Disc, Star, Lock } from 'lucide-react';
import moduleCosts from '../../data/module_costs.json';
import { stoneStyles as styles, formatNum, ResetButton } from './StoneShared';
import { calculateModuleSlotEfficiencyStones } from '../../utils/stoneCalculations';
import ModuleLabCard from './ModuleLabCard';

interface Props {
  progress: Record<string, any>;
  updateProgress: (key: string, level: number) => void;
}

export default function ModuleTab({ progress, updateProgress }: Props) {
  const [selectedType, setSelectedType] = useState<'attack' | 'defense' | 'generator' | 'core'>('attack');
  const [selectedStat, setSelectedStat] = useState<'main' | 'sub'>('main');

  // 4개 모듈 슬롯 정의 (Tailwind JIT 정적 클래스 명시)
  const moduleTypes = [
    {
      id: 'attack',
      label: 'Attack',
      icon: Sword,
      color: 'text-rose-400',
      borderActive: 'border-rose-500',
      topBorder: 'border-t-rose-500',
      ringActive: 'ring-rose-400/70',
      borderIdle: 'border-rose-500/30 hover:border-rose-500/60',
    },
    {
      id: 'defense',
      label: 'Defense',
      icon: Shield,
      color: 'text-blue-400',
      borderActive: 'border-blue-500',
      topBorder: 'border-t-blue-500',
      ringActive: 'ring-blue-400/70',
      borderIdle: 'border-blue-500/30 hover:border-blue-500/60',
    },
    {
      id: 'generator',
      label: 'Generator',
      icon: Zap,
      color: 'text-yellow-400',
      borderActive: 'border-yellow-500',
      topBorder: 'border-t-yellow-500',
      ringActive: 'ring-yellow-400/70',
      borderIdle: 'border-yellow-500/30 hover:border-yellow-500/60',
    },
    {
      id: 'core',
      label: 'Core',
      icon: Box,
      color: 'text-purple-400',
      borderActive: 'border-purple-500',
      topBorder: 'border-t-purple-500',
      ringActive: 'ring-purple-400/70',
      borderIdle: 'border-purple-500/30 hover:border-purple-500/60',
    },
  ] as const;

  const statTypes = [
    { id: 'main', label: 'Main', icon: Star },
    { id: 'sub', label: 'Sub', icon: Disc },
  ] as const;

  const isUnlocked = progress[`module_unlock_${selectedType}`] >= 1;
  const activeTypeInfo = moduleTypes.find((t) => t.id === selectedType)!;

  /** Main 또는 Sub 스탯 효율 비용 테이블 카드 렌더링 */
  const renderEfficiencyCard = (stat: 'main' | 'sub') => {
    const statKey = `module_${selectedType}_${stat}`;
    const statLevel = progress[statKey] || 0;
    const maxAllowedLevel = stat === 'sub' ? 70 : 100;
    const remainingLevels = moduleCosts.common_efficiency.levels
      .slice(0, maxAllowedLevel)
      .map((lv, idx) => ({ ...lv, displayLevel: idx === 0 ? 'Base' : idx }))
      .filter((lv) => lv.level > statLevel);
    const totalCost = remainingLevels.reduce((acc, cur) => acc + cur.cost, 0);
    const isFocused = selectedStat === stat;
    const StatIcon = stat === 'main' ? Star : Disc;

    return (
      <div
        key={stat}
        onClick={() => setSelectedStat(stat)}
        className={`w-full bg-slate-900 rounded-xl overflow-hidden mb-8 h-fit border border-t-4 transition-all duration-200 ${
          isFocused
            ? `${activeTypeInfo.borderActive} ${activeTypeInfo.topBorder} ring-1 ${activeTypeInfo.ringActive}`
            : `border-slate-800 ${activeTypeInfo.topBorder} opacity-85 hover:opacity-100`
        }`}
      >
        <div className={styles.uwHeader}>
          <div className="flex items-center gap-2">
            <StatIcon
              size={15}
              className={isFocused ? activeTypeInfo.color : 'text-slate-500'}
            />
            <span className="capitalize">{activeTypeInfo.label}</span>
            <span className="text-slate-600">/</span>
            <span className={isFocused ? 'text-white capitalize' : 'text-slate-300 capitalize'}>
              {stat} Efficiency
            </span>
          </div>

          {statLevel > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm font-mono font-bold text-yellow-400">
                {formatNum(calculateModuleSlotEfficiencyStones(progress, selectedType, stat))}
              </span>
              <ResetButton
                onClick={(e) => {
                  e.stopPropagation();
                  updateProgress(statKey, 0);
                }}
              />
            </div>
          )}
        </div>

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
                const cumulative = remainingLevels
                  .slice(0, idx + 1)
                  .reduce((a, b) => a + b.cost, 0);
                return (
                  <tr
                    key={lv.level}
                    className={styles.tr}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStat(stat);
                      updateProgress(statKey, lv.level);
                    }}
                  >
                    <td className={styles.td}>
                      {lv.displayLevel === 'Base' ? (
                        <span className="text-slate-500 font-bold">Base</span>
                      ) : (
                        lv.displayLevel
                      )}
                    </td>
                    <td className={`${styles.td} text-cyan-400`}>{lv.value}%</td>
                    <td className={`${styles.td} text-yellow-400`}>
                      {lv.cost > 0 ? formatNum(lv.cost) : '-'}
                    </td>
                    <td className={`${styles.td} text-slate-500`}>
                      {cumulative > 0 ? formatNum(cumulative) : '-'}
                    </td>
                  </tr>
                );
              })}
              {remainingLevels.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    Maximum Level Reached! 🎉
                  </td>
                </tr>
              )}
            </tbody>
            {remainingLevels.length > 0 && (
              <tfoot>
                <tr>
                  <td className={styles.tfootTd} colSpan={2}>
                    Total Left
                  </td>
                  <td className={`${styles.tfootTd} text-yellow-400`}>
                    {formatNum(totalCost)}
                  </td>
                  <td className={styles.tfootTd}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col animate-fade-in w-full">
      {/* 1. 상단 5열 일렬 배치: Attack / Defense / Generator / Core + 우측 Lab 상시 컨트롤 */}
      <div className="grid grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(285px,1.7fr)] gap-3 mb-5 w-full items-stretch">
        {moduleTypes.map((type) => {
          const typeUnlocked = progress[`module_unlock_${type.id}`] >= 1;
          const isTypeSelected = selectedType === type.id;
          const slotStones = calculateModuleSlotEfficiencyStones(progress, type.id);

          return (
            <div
              key={type.id}
              className={`rounded-xl border overflow-hidden transition-all flex flex-col ${
                isTypeSelected
                  ? `bg-slate-900 ${type.borderActive} ring-1 ${type.ringActive} shadow-md`
                  : `bg-slate-900/70 ${type.borderIdle}`
              } ${!typeUnlocked && !isTypeSelected ? 'opacity-55' : ''}`}
            >
              {/* 상단 헤더: 아이콘 + 이름 | 슬롯 총 스톤 */}
              <button
                type="button"
                onClick={() => setSelectedType(type.id)}
                className={`w-full px-3 py-2 flex items-center justify-between gap-1.5 border-b border-slate-800/90 transition-colors ${
                  isTypeSelected ? 'bg-slate-800/80' : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <type.icon
                    size={15}
                    className={isTypeSelected ? type.color : 'text-slate-500'}
                  />
                  <span
                    className={`font-bold text-xs truncate ${
                      isTypeSelected ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    {type.label}
                  </span>
                </div>
                <span
                  className={`text-xs font-mono font-bold shrink-0 ${
                    isTypeSelected ? 'text-yellow-400' : 'text-slate-400'
                  }`}
                >
                  {formatNum(slotStones)}
                </span>
              </button>

              {/* 하단: Main / Sub 좌우 반 분할 (잠금 시 Locked 표시) */}
              {typeUnlocked ? (
                <div className="grid grid-cols-2 divide-x divide-slate-800/90 flex-1">
                  {statTypes.map((stat) => {
                    const statStones = calculateModuleSlotEfficiencyStones(
                      progress,
                      type.id,
                      stat.id
                    );
                    const isHalfSelected = isTypeSelected && selectedStat === stat.id;

                    return (
                      <button
                        key={stat.id}
                        type="button"
                        onClick={() => {
                          setSelectedType(type.id);
                          setSelectedStat(stat.id);
                        }}
                        className={`py-2 px-1.5 flex flex-col items-center justify-center transition-colors ${
                          isHalfSelected
                            ? 'bg-slate-700/80 text-white'
                            : 'bg-slate-950/40 text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-1 text-[11px] font-semibold">
                          <stat.icon
                            size={11}
                            className={isHalfSelected ? type.color : 'text-slate-500'}
                          />
                          <span>{stat.label}</span>
                        </div>
                        <span
                          className={`text-xs font-mono font-bold mt-0.5 ${
                            isHalfSelected ? 'text-yellow-300' : 'text-slate-400'
                          }`}
                        >
                          {formatNum(statStones)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedType(type.id)}
                  className="w-full flex-1 py-2.5 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500 bg-slate-950/40 hover:bg-slate-800/40 transition-colors"
                >
                  <Lock size={11} />
                  <span>Locked</span>
                </button>
              )}
            </div>
          );
        })}

        {/* 5번째 칸: 선택된 슬롯/탭에 연동되는 상시 노출 Lab 카드 */}
        <div className="col-span-2 lg:col-span-1">
          <ModuleLabCard
            selectedType={selectedType}
            typeLabel={activeTypeInfo.label}
            selectedStat={selectedStat}
            isUnlocked={isUnlocked}
            progress={progress}
            updateProgress={updateProgress}
          />
        </div>
      </div>

      {/* 2. 하단 스톤 비용 테이블: Main / Sub 반반 2열 동시 표시 */}
      {isUnlocked ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
          {renderEfficiencyCard('main')}
          {renderEfficiencyCard('sub')}
        </div>
      ) : (
        <div className={`w-full ${styles.card} border-t-4 border-slate-700`}>
          <div className={`${styles.uwHeader} bg-slate-900/50`}>
            <div className="flex items-center gap-2">
              <Lock size={16} className="text-slate-500" />
              <span className="text-slate-400 font-bold">
                {activeTypeInfo.label} Module Locked
              </span>
            </div>
          </div>
          <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-4">
            <div className="p-4 bg-slate-800/50 rounded-full">
              <Lock size={32} className="text-slate-600" />
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-slate-400 mb-1">Slot Locked</p>
              <p className="text-xs">
                Unlock this module slot in the{' '}
                <span className="text-blue-400 font-bold">Unlock Tab</span> first.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
