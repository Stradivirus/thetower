/**
 * 파일명: thetower/front/src/components/Stones/ModuleTab.tsx
 * 용도: 스톤 계산기 페이지의 'Modules' 탭 컨텐츠
 * 기능: 모듈 슬롯별 해금 상태 확인, 메인/서브 스탯 효율 강화 비용 테이블 표시 및 업그레이드 관리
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
    { id: 'main', label: 'Main', icon: Star },
    { id: 'sub', label: 'Sub', icon: Disc },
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

  return (
    <div className="flex flex-col items-center animate-fade-in w-full">

      {/* 1. 모듈 종류 + Main/Sub 통합 선택 카드 (4개 슬롯, 1클릭 진입) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5 w-full max-w-3xl">
        {moduleTypes.map((type) => {
          const typeUnlocked = progress[`module_unlock_${type.id}`] >= 1;
          const isTypeSelected = selectedType === type.id;
          const slotStones = calculateModuleSlotEfficiencyStones(progress, type.id);

          return (
            <div
              key={type.id}
              className={`rounded-xl border overflow-hidden transition-all ${
                isTypeSelected
                  ? `bg-slate-900 ${type.border} ring-1 ${type.color.replace('text-', 'ring-')} shadow-md`
                  : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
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
                <div className="grid grid-cols-2 divide-x divide-slate-800/90">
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
                  className="w-full py-2.5 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500 bg-slate-950/40 hover:bg-slate-800/40 transition-colors"
                >
                  <Lock size={11} />
                  <span>Locked</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* 2. 탭 연동 접이식 모듈 효율 연구(Lab) 바 */}
      <ModuleLabCard
        selectedType={selectedType}
        selectedStat={selectedStat}
        isUnlocked={isUnlocked}
        progress={progress}
        updateProgress={updateProgress}
      />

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