/**
 * 파일명: thetower/front/src/utils/dat/progressMapper.ts
 * 용도: playerInfo.dat의 UW·UW+·카드 마스터리·보조 모듈 슬롯을 UserProgress 포맷으로 변환 (stone_plan·*_lab_* 보존)
 */
import type { UserProgress } from '../../types/gameData';
import type { StonePlanItem } from '../stonePlanCalculations';

const UW_DEFS: Array<{
  key: string;
  baseStats: [string, string, string];
  plusStat: string;
}> = [
  { key: 'chain_lightning', baseStats: ['damage', 'bolts', 'chance'], plusStat: 'smite' },
  { key: 'smart_missiles', baseStats: ['damage', 'quantity', 'cooldown'], plusStat: 'cover_fire' },
  { key: 'death_wave', baseStats: ['damage', 'quantity', 'cooldown'], plusStat: 'kill_wall' },
  { key: 'chrono_field', baseStats: ['duration', 'slow_percent', 'cooldown'], plusStat: 'chrono_loop' },
  { key: 'inner_land_mines', baseStats: ['damage', 'quantity', 'cooldown'], plusStat: 'charge_mines' },
  { key: 'golden_tower', baseStats: ['bonus', 'duration', 'cooldown'], plusStat: 'golden_combo' },
  { key: 'poison_swamp', baseStats: ['damage', 'duration', 'cooldown'], plusStat: 'death_creep' },
  { key: 'black_hole', baseStats: ['size', 'duration', 'cooldown'], plusStat: 'consume' },
  { key: 'spotlight', baseStats: ['bonus', 'angle', 'quantity'], plusStat: 'light_range' },
  { key: 'the_dome', baseStats: ['block', 'amplification', 'cooldown'], plusStat: 'preservation' },
];

/** .dat cardMasteryUnlocked 인덱스(0..39) -> thetower 카드명(32종) */
const CARD_MASTERY_INDEX_MAP: Record<number, string> = {
  0: 'Damage',
  1: 'Attack Speed',
  2: 'Health',
  3: 'Health Regen',
  4: 'Range',
  5: 'Cash',
  6: 'Coins',
  7: 'Slow Aura',
  10: 'Critical Chance',
  11: 'Enemy Balance',
  12: 'Extra Defense',
  13: 'Fortress',
  15: 'Free Upgrades',
  16: 'Extra Orb',
  18: 'Plasma Cannon',
  19: 'Critical Coin',
  20: 'Wave Skip',
  21: 'Intro Sprint',
  22: 'Land Mine Stun',
  23: 'Recovery Package Chance',
  25: 'Death Ray',
  26: 'Energy Net',
  27: 'Super Tower',
  28: 'Second Wind',
  29: 'Demon Mode',
  30: 'Energy Shield',
  31: 'Wave Accelerator',
  32: 'Berserker',
  33: 'Ultimate Crit',
  34: 'Nuke',
  35: 'Area of Effect',
  37: 'Cell',
};

const ASSIST_SLOT_IDS = ['attack', 'defense', 'generator', 'core'] as const;

export interface MappedProgressSummary {
  progress_json: UserProgress;
  unlockedUwCount: number;
  unlockedPlusCount: number;
  cardMasteryCount: number;
  unlockedAssistCount: number;
  preservedPlanCount: number;
  consumedPlanCount: number;
}

/**
 * .dat 동기화로 실제 진행도가 상승한 항목만큼 stone_plan에서 이미 달성된 계획을 자동 소진합니다.
 * - 무기/UW+ 해금: .dat에서 해금된 무기를 계획에서 제거
 * - 카드 마스터리: .dat에서 해금(1)된 카드를 계획에서 제거
 * - 모듈 슬롯 등급(module_unlock_*): 0->1부터 유료이므로 (nextLv - prevLv)만큼 앞에서 소진
 * - 레벨형 스탯(base_*, plus_*, module_*_main/sub): Base(1)는 해금 시 무료이므로 (nextLv - max(1, prevLv))만큼 소진
 */
export function reconcileStonePlanWithDat(
  existingProgress: UserProgress,
  nextProgress: UserProgress
): { nextPlan: StonePlanItem[]; consumedCount: number } {
  const rawPlan = existingProgress?.stone_plan;
  if (!Array.isArray(rawPlan) || rawPlan.length === 0) {
    return { nextPlan: Array.isArray(rawPlan) ? rawPlan : [], consumedCount: 0 };
  }

  const nextUnlockedSet = new Set<string>(
    Array.isArray(nextProgress.unlocked_weapons) ? nextProgress.unlocked_weapons : []
  );
  const nextPlusUnlockedSet = new Set<string>(
    Array.isArray(nextProgress.unlocked_plus_weapons) ? nextProgress.unlocked_plus_weapons : []
  );

  // 키별 소진할 레벨 수(budget) 계산
  const removeBudget = new Map<string, number>();
  const planHasLevelOneTarget = new Set<string>();
  for (const item of rawPlan as StonePlanItem[]) {
    if (Number(item.targetValue) === 1) {
      planHasLevelOneTarget.add(item.key);
    }
  }

  const allKeys = new Set<string>([
    ...Object.keys(existingProgress || {}),
    ...Object.keys(nextProgress || {}),
  ]);

  allKeys.forEach((key) => {
    if (key.startsWith('module_unlock_')) {
      const prevLv = Number(existingProgress?.[key] || 0);
      const nextLv = Number(nextProgress?.[key] || 0);
      if (nextLv > prevLv) {
        removeBudget.set(key, nextLv - prevLv);
      }
      return;
    }

    const isModuleEffStat = key.startsWith('module_') && !key.startsWith('module_lab_');
    const isBaseOneStat = key.startsWith('base_') || key.startsWith('plus_') || isModuleEffStat;

    if (isBaseOneStat) {
      const prevLv = Number(existingProgress?.[key] || 0);
      const nextLv = Number(nextProgress?.[key] || 0);
      // 모듈 효율 스탯이 0에서 시작해 계획표에 0->1 항목이 직접 들어있다면 0 기준으로 소진
      if (isModuleEffStat && prevLv === 0 && planHasLevelOneTarget.has(key)) {
        if (nextLv > 0) {
          removeBudget.set(key, nextLv);
        }
        return;
      }
      if (nextLv > 1) {
        const effectivePrev = Math.max(1, prevLv);
        if (nextLv > effectivePrev) {
          removeBudget.set(key, nextLv - effectivePrev);
        }
      }
    }
  });

  let consumedCount = 0;
  const nextPlan: StonePlanItem[] = [];

  for (const item of rawPlan as StonePlanItem[]) {
    const { key } = item;

    if (key === 'unlocked_weapons' || key === 'unlocked_plus_weapons') {
      const unlockedSet = key === 'unlocked_plus_weapons' ? nextPlusUnlockedSet : nextUnlockedSet;
      if (Array.isArray(item.targetValue)) {
        const remaining = item.targetValue.filter((w: string) => !unlockedSet.has(w));
        if (remaining.length === 0) {
          consumedCount += 1;
          continue;
        }
        if (remaining.length < item.targetValue.length) {
          consumedCount += item.targetValue.length - remaining.length;
          nextPlan.push({ ...item, targetValue: remaining });
          continue;
        }
      }
      nextPlan.push(item);
      continue;
    }

    if (key.startsWith('card_')) {
      if (Number(nextProgress?.[key] || 0) >= 1) {
        consumedCount += 1;
        continue;
      }
      nextPlan.push(item);
      continue;
    }

    const budget = removeBudget.get(key) || 0;
    if (budget > 0) {
      removeBudget.set(key, budget - 1);
      consumedCount += 1;
      continue;
    }

    nextPlan.push(item);
  }

  return { nextPlan, consumedCount };
}

export function mapDatProgress(
  data: Record<string, any>,
  existingProgress: UserProgress = {}
): MappedProgressSummary {
  const merged: UserProgress = { ...(existingProgress || {}) };

  const uwUnlocked: boolean[] = Array.isArray(data?.ultimateWeaponUnlocked) ? data.ultimateWeaponUnlocked : [];
  const uwLevels: number[] = Array.isArray(data?.ultimateWeaponLevel) ? data.ultimateWeaponLevel : [];
  const nextUnlockedWeapons: string[] = [];

  UW_DEFS.forEach((uw, idx) => {
    const isUnlocked = Boolean(uwUnlocked[idx]);
    if (isUnlocked) {
      nextUnlockedWeapons.push(uw.key);
      uw.baseStats.forEach((statName, sIdx) => {
        const rawLv = Math.max(0, Math.floor(Number(uwLevels[idx * 3 + sIdx] || 0)));
        merged[`base_${uw.key}_${statName}`] = rawLv + 1;
      });
    } else {
      uw.baseStats.forEach((statName) => {
        delete merged[`base_${uw.key}_${statName}`];
      });
    }
  });
  merged.unlocked_weapons = nextUnlockedWeapons;

  const uwPlusUnlocked: boolean[] = Array.isArray(data?.ultimateWeaponPlusUnlocked) ? data.ultimateWeaponPlusUnlocked : [];
  const uwPlusLevels: number[] = Array.isArray(data?.ultimateWeaponPlusLevel) ? data.ultimateWeaponPlusLevel : [];
  const nextUnlockedPlus: string[] = [];

  UW_DEFS.forEach((uw, idx) => {
    const isPlusUnlocked = Boolean(uwPlusUnlocked[idx]);
    const plusKey = `plus_${uw.key}_${uw.plusStat}`;
    if (isPlusUnlocked) {
      nextUnlockedPlus.push(uw.key);
      const rawPlusLv = Math.max(0, Math.floor(Number(uwPlusLevels[idx] || 0)));
      merged[plusKey] = rawPlusLv + 1;
    } else {
      delete merged[plusKey];
    }
  });
  merged.unlocked_plus_weapons = nextUnlockedPlus;

  const cardMasteries: boolean[] = Array.isArray(data?.cardMasteryUnlocked) ? data.cardMasteryUnlocked : [];
  let cardMasteryCount = 0;
  Object.entries(CARD_MASTERY_INDEX_MAP).forEach(([idxStr, cardName]) => {
    const idx = Number(idxStr);
    const key = `card_${cardName}`;
    if (cardMasteries[idx]) {
      merged[key] = 1;
      cardMasteryCount++;
    } else {
      delete merged[key];
    }
  });

  const assistSlots: any[] = Array.isArray(data?.assistModuleSlots) ? data.assistModuleSlots : [];
  let unlockedAssistCount = 0;
  ASSIST_SLOT_IDS.forEach((slotId, idx) => {
    const slot = assistSlots[idx];
    const unlockKey = `module_unlock_${slotId}`;
    const mainKey = `module_${slotId}_main`;
    const subKey = `module_${slotId}_sub`;

    if (slot && slot.unlocked) {
      unlockedAssistCount++;
      merged[unlockKey] = Math.min(4, Math.max(1, Math.floor(Number(slot.uniqueEffectEfficiencyLevel || 0)) + 1));
      merged[mainKey] = Math.min(100, Math.max(1, Math.floor(Number(slot.mainEffectEfficiencyLevel || 0)) + 1));
      merged[subKey] = Math.min(100, Math.max(1, Math.floor(Number(slot.substatEfficiencyLevel || 0)) + 1));
    } else {
      delete merged[unlockKey];
      delete merged[mainKey];
      delete merged[subKey];
    }
  });

  let preservedPlanCount = 0;
  let consumedPlanCount = 0;
  if (Array.isArray(existingProgress?.stone_plan)) {
    const reconciled = reconcileStonePlanWithDat(existingProgress, merged);
    merged.stone_plan = reconciled.nextPlan;
    preservedPlanCount = reconciled.nextPlan.length;
    consumedPlanCount = reconciled.consumedCount;
  }

  return {
    progress_json: merged,
    unlockedUwCount: nextUnlockedWeapons.length,
    unlockedPlusCount: nextUnlockedPlus.length,
    cardMasteryCount,
    unlockedAssistCount,
    preservedPlanCount,
    consumedPlanCount,
  };
}
