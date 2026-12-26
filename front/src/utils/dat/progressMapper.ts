/**
 * 파일명: thetower/front/src/utils/dat/progressMapper.ts
 * 용도: playerInfo.dat의 UW·UW+·카드 마스터리·보조 모듈 슬롯을 UserProgress 포맷으로 변환 (stone_plan·*_lab_* 보존)
 */
import type { UserProgress } from '../../types/gameData';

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

  const preservedPlanCount = Array.isArray(merged.stone_plan) ? merged.stone_plan.length : 0;

  return {
    progress_json: merged,
    unlockedUwCount: nextUnlockedWeapons.length,
    unlockedPlusCount: nextUnlockedPlus.length,
    cardMasteryCount,
    unlockedAssistCount,
    preservedPlanCount,
  };
}
