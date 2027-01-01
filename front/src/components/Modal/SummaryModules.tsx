/**
 * 파일명: thetower/front/src/components/Modal/SummaryModules.tsx
 * 용도: 요약 모달 내에서 장착 중인 모듈들의 상세 정보 표시
 * 기능: 타입별(Cannon, Armor 등) 메인/어시스트 모듈 렌더링, 연구 등급에 따른 등급 보정 및 효율(%) 계산 표시
 */
import { Bookmark } from 'lucide-react';
import { useGameData } from '../../contexts/GameDataContext';
import { 
  MODULE_TYPES, 
  RARITIES, 
  DISPLAY_ORDER, 
  type EquippedModule,
} from '../Modules/ModuleConstants';
import { computePresetSwitchState } from '../../utils/moduleStateMutations';
import { MODULE_TYPES as REROLL_DATA, getSubEffectName } from '../../data/module_reroll_data';
import moduleCosts from '../../data/module_costs.json';
import { T } from '../../locales'; 

export default function SummaryModules() {
  const { modules, progress, setModules } = useGameData();

  const activePresetId = modules.active_preset || 1;
  const presets = modules.presets || {};

  /** 
   * [프리셋 조회/전환] 요약 창에서 다른 프리셋의 장착 현황을 조회합니다.
   * 공통 순수 함수(computePresetSwitchState)를 재사용하여 슬롯을 교체합니다.
   */
  const handleSelectPreset = (targetId: number) => {
    if (targetId === activePresetId) return;
    const { newState } = computePresetSwitchState(modules, presets, activePresetId, targetId);
    setModules(newState);
  };

  // 슬롯 ID와 연구 키 매핑 테이블
  const slotIdMap: Record<string, string> = {
    'cannon': 'attack', 'armor': 'defense', 'generator': 'generator', 'core': 'core'
  };

  /** 모듈 타입별 시각적 테마(네온 색상 및 글로우 효과) 정의 */
  const typeColors: Record<string, { border: string; shadow: string; hoverGlow: string }> = {
    'cannon': {
      border: 'border-red-500',
      shadow: 'shadow-[0_0_15px_rgba(239,68,68,0.2)]',
      hoverGlow: 'hover:shadow-[0_0_20px_rgba(239,68,68,0.3)]'
    },
    'armor': {
      border: 'border-blue-500',
      shadow: 'shadow-[0_0_15px_rgba(59,130,246,0.2)]',
      hoverGlow: 'hover:shadow-[0_0_20px_rgba(59,130,246,0.3)]'
    },
    'generator': {
      border: 'border-yellow-500',
      shadow: 'shadow-[0_0_15px_rgba(234,179,8,0.2)]',
      hoverGlow: 'hover:shadow-[0_0_20px_rgba(234,179,8,0.3)]'
    },
    'core': {
      border: 'border-purple-500',
      shadow: 'shadow-[0_0_15px_rgba(168,85,247,0.2)]',
      hoverGlow: 'hover:shadow-[0_0_20px_rgba(168,85,247,0.3)]'
    }
  };

  /** 연구 레벨에 따른 어시스트 슬롯 효율(%) 수치를 반환합니다. */
  const getEfficiencyPercent = (level: number) => {
    const costs = moduleCosts as any;
    const efficiencyTable = costs.sub_efficiency || costs.common_efficiency;
    const effData = efficiencyTable?.levels?.find((l: any) => l.level === (level || 1));
    return effData ? effData.value : 1; 
  };

  /** 모듈 이름을 현재 언어에 맞게 변환합니다. (데이터 키는 KR 기준) */
  const getLocalizedModuleName = (typeId: string, rawName: string) => {
    const localized = (T.data as any)?.MODULES?.[typeId]?.[rawName];
    return localized?.name || rawName;
  };

  /** 
   * 개별 모듈 아이템을 렌더링합니다.
   * - 어시스트 슬롯의 경우 연구 해금 등급에 따라 시각적 등급이 제한될 수 있습니다.
   * - 효율(%)에 따라 부옵션의 수치를 실시간으로 계산하여 표시합니다.
   */
  const renderModuleItem = (
    typeId: string,
    moduleData: EquippedModule | undefined,
    slotType: 'MAIN' | 'ASSIST',
    unlockLevel: number,
    mainEfficiency: number,
    subEfficiency: number
  ) => {
    if (!moduleData) return null;

    // 등급 제한 로직 (어시스트 슬롯 전용)
    let visualRarity = moduleData.rarity;
    if (slotType === 'ASSIST') {
      const maxRarityIndex = unlockLevel > 0 ? Math.min(5, unlockLevel + 1) : 0;
      visualRarity = Math.min(moduleData.rarity, maxRarityIndex);
    }

    const rarityInfo = RARITIES[visualRarity] || RARITIES[0];
    const availableEffects = REROLL_DATA[typeId] || [];

    return (
      <div className={`relative ${slotType === 'ASSIST' ? 'mt-4 pt-4 border-t-2 border-slate-700/50' : ''}`}>
        {/* 모듈 이름 및 태그 */}
          <div className="flex justify-between items-center mb-1 gap-2">
          <h4
            className="font-bold text-slate-100 text-sm truncate flex-1 min-w-0"
            title={getLocalizedModuleName(typeId, moduleData.name)}
          >
            {getLocalizedModuleName(typeId, moduleData.name)}
          </h4>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${rarityInfo.color} ${rarityInfo.border} ${rarityInfo.bg}`}
              title={rarityInfo.label}
            >
              {rarityInfo.short}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                slotType === 'MAIN'
                  ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/50'
                  : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/50'
              }`}
              title={slotType}
            >
              {slotType[0]}
            </span>
          </div>
        </div>

        {/* 부가 정보 (Main/Sub 효율 분리 표기) */}
        {slotType === 'ASSIST' && (
          <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mb-2 text-[10px] text-slate-400">
            <span className="whitespace-nowrap">
              Main: <span className="font-mono font-bold text-slate-300">{mainEfficiency}%</span>
            </span>
            <span className="text-slate-600">/</span>
            <span className="whitespace-nowrap">
              Sub: <span className="font-mono font-bold text-slate-300">{subEfficiency}%</span>
            </span>
          </div>
        )}
        {slotType === 'MAIN' && (
          mainEfficiency > 100 ? (
            <div className="flex items-center gap-1.5 mb-2 text-[10px] text-slate-400">
              <span className="whitespace-nowrap">
                Main: <span className="font-mono font-bold text-amber-300">{mainEfficiency}%</span>
              </span>
            </div>
          ) : (
            <div className="mb-2"></div>
          )
        )}

        {/* 부옵션 리스트: 효율에 따른 계산된 수치 표시 */}
        {moduleData.effects && moduleData.effects.length > 0 ? (
          <div className="space-y-1 bg-slate-950/30 p-2 rounded-lg border border-slate-800/50">
            {moduleData.effects.map((effectId, idx) => {
              if (!effectId) return null;
              const effectData = availableEffects.find(e => e.id === effectId);
              if (!effectData) return null;

              const baseVal = effectData.values[moduleData.rarity];
              let displayVal = baseVal;

              // 서브 효율(%) 반영 계산
              if (typeof baseVal === 'number') {
                const calculated = baseVal * (subEfficiency / 100);
                displayVal = Number.isInteger(calculated) ? calculated : parseFloat(calculated.toFixed(2));
              }

              return (
                <div key={idx} className="flex justify-between items-center text-xs leading-tight">
                  <span className="text-slate-400 truncate pr-2" title={effectData.name}>
                    {getSubEffectName(effectData)}
                  </span>
                  <span className="font-mono font-bold text-slate-200 whitespace-nowrap">
                    {displayVal}{effectData.unit}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-[10px] text-slate-600 italic px-1">{T.summary.MODULES.NO_SUB}</div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {/* 프리셋 전환 바 (번호 전용 콤팩트 디자인) */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border border-slate-800 rounded-xl">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 select-none">
          <Bookmark size={14} className="text-blue-400" />
          <span>Preset</span>
        </div>

        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((id) => {
            const preset = presets[id.toString()] || { id, name: `Preset ${id}`, slots: {} };
            const isActive = activePresetId === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectPreset(id)}
                title={preset.name ? `${id}: ${preset.name}` : `Preset ${id}`}
                className={`
                  w-7 h-7 rounded-lg text-xs font-mono font-bold transition-all border flex items-center justify-center select-none cursor-pointer
                  ${isActive
                    ? 'bg-blue-600 text-white border-blue-400 shadow-sm shadow-blue-500/30 ring-1 ring-blue-400'
                    : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200'
                  }
                `}
              >
                {id}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 content-start">
        {DISPLAY_ORDER.map((typeId) => {
          const typeConfig = MODULE_TYPES.find(t => t.id === typeId);
          if (!typeConfig) return null;

          const mainKey = `equipped_${typeId}_main`;
          const subKey = `equipped_${typeId}_sub`;

          const mainModule = modules[mainKey] as EquippedModule | undefined;
          const subModule = modules[subKey] as EquippedModule | undefined;

          // 관련 스톤 강화 및 연구(Lab) 효율 로드
          const mappedId = slotIdMap[typeId];
          const unlockKey = `module_unlock_${mappedId}`;
          const unlockLevel = progress[unlockKey] || 0;

          const primaryMainLab = Math.min(30, Math.max(0, Number(progress[`module_lab_${mappedId}_primary_main`] || 0)));
          const assistMainLab = Math.min(30, Math.max(0, Number(progress[`module_lab_${mappedId}_assist_main`] || 0)));
          const assistSubLab = Math.min(30, Math.max(0, Number(progress[`module_lab_${mappedId}_assist_sub`] || 0)));

          const primaryMainEfficiency = 100 + primaryMainLab;

          const mainEffLevel = progress[`module_${mappedId}_main`] || 0;
          const mainEfficiency = Math.min(130, getEfficiencyPercent(mainEffLevel) + assistMainLab);
          const subEffLevel = Math.min(70, Number(progress[`module_${mappedId}_sub`] || 0));
          const subEfficiency = Math.min(100, getEfficiencyPercent(subEffLevel) + assistSubLab);

          const colors = typeColors[typeId] || typeColors['cannon'];

          return (
            <div 
              key={typeId} 
              className={`bg-slate-900 border-2 ${colors.border} ${colors.shadow} ${colors.hoverGlow} rounded-xl overflow-hidden h-fit transition-all duration-300`}
            >
              {/* 슬롯 타입 헤더 */}
              <div className={`px-4 py-3 border-b-2 ${colors.border} flex items-center justify-between ${typeConfig.bg}`}>
                <div className="flex items-center gap-2">
                  <typeConfig.icon size={18} className={typeConfig.color} />
                  <span className="font-bold text-slate-200 text-sm uppercase tracking-wider">
                    {typeConfig.label}
                  </span>
                </div>
              </div>

              <div className="p-3">
                {/* 메인 슬롯 (주옵션 연구 반영, 부옵션은 100% 고정) */}
                {mainModule ? (
                  renderModuleItem(typeId, mainModule, 'MAIN', unlockLevel, primaryMainEfficiency, 100)
                ) : (
                  <div className="text-center py-4 text-xs text-slate-600 italic border-b-2 border-slate-700/50">
                    {T.summary.MODULES.NO_MAIN}
                  </div>
                )}

                {/* 어시스트 슬롯 */}
                {subModule ? (
                  renderModuleItem(typeId, subModule, 'ASSIST', unlockLevel, mainEfficiency, subEfficiency)
                ) : (
                  <div className="text-center py-4 text-xs text-slate-600 italic mt-2">
                    {T.summary.MODULES.NO_ASSIST}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}