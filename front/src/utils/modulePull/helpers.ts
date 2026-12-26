/**
 * 파일명: thetower/front/src/utils/modulePull/helpers.ts
 * 용도: 밴 패턴 판정, 모듈 슬롯 분류, 세이브 보유 모듈·밴 추출 순수 헬퍼
 */
import {
  ARMOR_COMMON_IDS,
  ARMOR_RARE_IDS,
  CORE_COMMON_RARE_IDS,
  RARITY_WEIGHT,
  type OwnedModulesInfo,
} from './constants';

export function armorPatternFromBans(banIds: number[]): number {
  const s = new Set(banIds);
  const c = ARMOR_COMMON_IDS.filter((id) => s.has(id)).length;
  const r = ARMOR_RARE_IDS.filter((id) => s.has(id)).length;
  if (c === 3 && r >= 1) return 4;
  if (c === 3 && r === 0) return 3;
  if (c + r >= 4) return 2;
  if (c + r === 3) return 1;
  return 0;
}

export function coreModeFromBans(banIds: number[]): number {
  const s = new Set(banIds);
  const cnt = CORE_COMMON_RARE_IDS.filter((id) => s.has(id)).length;
  if (cnt >= 7) return 7;
  if (cnt === 6) return 6;
  return 0;
}

export function moduleType(idx: number): string {
  if ((idx >= 1 && idx <= 10) || idx === 41 || idx === 45 || idx === 51) return '대포';
  if ((idx >= 11 && idx <= 20) || idx === 42 || idx === 46 || idx === 50) return '방어구';
  if ((idx >= 21 && idx <= 30) || idx === 43 || idx === 47 || idx === 53) return '발전기';
  return '코어';
}

export function readBanIds(list: any): number[] {
  if (!list || !Array.isArray(list._items)) return [];
  return list._items
    .slice(0, list._size || 0)
    .map((x: any) => Number(x?.value__ ?? x))
    .filter((n: number) => n > 0);
}

export function extractOwnedInfo(data: Record<string, any>): OwnedModulesInfo {
  const mods = [
    ...(data.inventory?._items?.slice(0, data.inventory._size || 0) || []),
    ...(data.moduleEquipped || []),
    ...((data.assistModuleSlots || []).map((s: any) => s?.equippedModule).filter(Boolean)),
  ];
  const seenGuid = new Set<string>();
  const fiveStar = new Set<number>();
  const counts = new Map<number, number>();
  const bestRarity = new Map<number, number>();

  for (const m of mods) {
    if (!m || !m.infoIndex) continue;
    if (m.guid) {
      if (seenGuid.has(m.guid)) continue;
      seenGuid.add(m.guid);
    }
    const idx = Number(m.infoIndex);
    const r = Number(m.currentRarity?.value__ ?? m.currentRarity ?? 0);
    if (r === 15) fiveStar.add(idx);
    const w = RARITY_WEIGHT[r] || 0;
    if (w > 0) counts.set(idx, (counts.get(idx) || 0) + w);
    if (!bestRarity.has(idx) || r > bestRarity.get(idx)!) bestRarity.set(idx, r);
  }
  return { fiveStar, counts, bestRarity };
}
