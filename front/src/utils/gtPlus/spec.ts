/**
 * 파일명: thetower/front/src/utils/gtPlus/spec.ts
 * 용도: 골타플(Golden Tower+) 스펙 도출, 티어/시간 파싱 헬퍼
 */
import baseStats from '../../data/uw_base_stats.json';
import plusStats from '../../data/uw_plus_stats.json';
import labConfig from '../../data/uw_lab_config.json';
import moduleCosts from '../../data/module_costs.json';
import { MODULE_TYPES as REROLL_DATA } from '../../data/module_reroll_data';
import type { EquippedModule } from '../../components/Modules/ModuleConstants';
import type { UserModules, UserProgress } from '../../types/gameData';
import { sumCostsUpToLevel } from '../stoneCalculations';
import type { GtPlusSpec } from './types';

export const GT_PLUS_VALUES: number[] = plusStats.golden_tower.golden_combo.values;
export const GT_PLUS_COSTS: number[] = plusStats.golden_tower.golden_combo.costs;

/**
 * 티어 문자열을 표준 표기(예: "18" -> "T18", "T18+" -> "T18+")로 정규화합니다.
 */
export function normalizeTierLabel(tier: string): string {
  const trimmed = String(tier || '').trim();
  if (!trimmed) return 'T?';
  const stripped = trimmed.replace(/^t/i, '');
  return `T${stripped}`;
}

/**
 * 티어 정렬용 숫자 값을 반환합니다.
 */
export function parseTierOrder(tierLabel: string): number {
  const m = tierLabel.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

/**
 * 게임 시간 / 실시간 문자열(예: "1d 6h 30m 15s", "1일 6시간 30분 15초")을 초 단위로 변환합니다.
 */
export function parseGameTimeToSeconds(timeStr: string): number {
  if (!timeStr) return 0;

  let days = 0;
  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  const dMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:d|일)/i);
  const hMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:h|시간)/i);
  const mMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:m(?!s)|분)/i);
  const sMatch = timeStr.match(/(\d+(?:\.\d+)?)\s*(?:s|초)/i);

  if (dMatch) days = parseFloat(dMatch[1]);
  if (hMatch) hours = parseFloat(hMatch[1]);
  if (mMatch) minutes = parseFloat(mMatch[1]);
  if (sMatch) seconds = parseFloat(sMatch[1]);

  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

/**
 * 어시스트 모듈 서브 효율(%)을 module_costs.json에서 조회합니다.
 */
function getSubEfficiencyPercent(level: number): number {
  const costs = moduleCosts as {
    sub_efficiency?: { levels?: Array<{ level: number; value: number }> };
    common_efficiency?: { levels?: Array<{ level: number; value: number }> };
  };
  const table = costs.sub_efficiency || costs.common_efficiency;
  const found = table?.levels?.find((l) => l.level === (level || 1));
  return found ? found.value : 1;
}

/**
 * 장착된 코어 모듈에서 Golden Tower - Duration 부옵션 보너스(초)를 추출합니다.
 */
function getCoreGtDurationBonus(
  mod: EquippedModule | undefined,
  efficiencyPct: number
): number {
  if (!mod || !Array.isArray(mod.effects) || !mod.effects.includes('gt_duration')) {
    return 0;
  }
  const coreEffects = REROLL_DATA.core || [];
  const gtDurEffect = coreEffects.find((e) => e.id === 'gt_duration');
  if (!gtDurEffect) return 0;

  const baseVal = gtDurEffect.values[mod.rarity];
  if (typeof baseVal !== 'number') return 0;

  return parseFloat((baseVal * (efficiencyPct / 100)).toFixed(2));
}

/**
 * 사용자의 progress / modules 데이터를 기반으로 현재 황금 타워 / 골타플 스펙을 계산합니다.
 */
export function deriveGtPlusSpec(
  progress: UserProgress,
  modules: UserModules
): GtPlusSpec {
  const gtPlusRawLevel = Number(progress['plus_golden_tower_golden_combo'] || 0);
  const hasConfiguredPlus = gtPlusRawLevel > 0;
  const clampedPlusIdx = hasConfiguredPlus
    ? Math.min(gtPlusRawLevel - 1, GT_PLUS_VALUES.length - 1)
    : -1;

  const gtPlusDisplayLevel = hasConfiguredPlus ? clampedPlusIdx : null;
  const bonusPct = hasConfiguredPlus ? GT_PLUS_VALUES[clampedPlusIdx] : 0;
  const spentPlusStones = hasConfiguredPlus
    ? sumCostsUpToLevel(GT_PLUS_COSTS, gtPlusRawLevel)
    : 0;
  const nextLevelCost =
    hasConfiguredPlus && gtPlusRawLevel < GT_PLUS_COSTS.length
      ? GT_PLUS_COSTS[gtPlusRawLevel]
      : null;
  const nextBonusPct =
    hasConfiguredPlus && gtPlusRawLevel < GT_PLUS_VALUES.length
      ? GT_PLUS_VALUES[gtPlusRawLevel]
      : null;

  const durValues = baseStats.golden_tower.duration.values;
  const baseDurationRawLevel = Number(progress['base_golden_tower_duration'] || 0);
  const hasConfiguredDuration = baseDurationRawLevel > 0;
  const baseDurationSec = hasConfiguredDuration
    ? durValues[Math.min(baseDurationRawLevel - 1, durValues.length - 1)]
    : 0;

  const labDurationSec =
    progress['golden_tower_lab_duration_on'] === 1
      ? labConfig.golden_tower.lab_duration.value
      : 0;

  const mainCore = modules['equipped_core_main'] as EquippedModule | undefined;
  const subCore = modules['equipped_core_sub'] as EquippedModule | undefined;
  const subEffLevel = Math.min(70, Math.max(0, Number(progress['module_core_sub'] || 0)));
  const subCoreStoneEfficiencyPct = getSubEfficiencyPercent(subEffLevel);
  const subCoreLabEfficiencyPct = Math.min(
    30,
    Math.max(0, Number(progress['module_lab_core_assist_sub'] || 0))
  );
  const subCoreEfficiencyPct = Math.min(
    100,
    subCoreStoneEfficiencyPct + subCoreLabEfficiencyPct
  );

  const mainCoreDurationSec = getCoreGtDurationBonus(mainCore, 100);
  const subCoreDurationSec = getCoreGtDurationBonus(subCore, subCoreEfficiencyPct);

  const totalDurationSec = parseFloat(
    (baseDurationSec + labDurationSec + mainCoreDurationSec + subCoreDurationSec).toFixed(2)
  );

  const cdValues = baseStats.golden_tower.cooldown.values;
  const cdRawLevel = Number(progress['base_golden_tower_cooldown'] || 0);
  const baseCooldownSec =
    cdRawLevel > 0 ? cdValues[Math.min(cdRawLevel - 1, cdValues.length - 1)] : null;

  return {
    gtPlusRawLevel,
    gtPlusDisplayLevel,
    bonusPct,
    spentPlusStones,
    nextLevelCost,
    nextBonusPct,
    baseDurationRawLevel,
    baseDurationSec,
    labDurationSec,
    mainCoreDurationSec,
    subCoreDurationSec,
    subCoreStoneEfficiencyPct,
    subCoreLabEfficiencyPct,
    subCoreEfficiencyPct,
    totalDurationSec,
    baseCooldownSec,
    hasConfiguredPlus,
    hasConfiguredDuration,
  };
}
