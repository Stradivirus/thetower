/**
 * 파일명: thetower/front/src/utils/dat/moduleMapper.ts
 * 용도: playerInfo.dat의 모듈 인벤토리·장착·어시스트·프리셋을 UserModules 포맷으로 변환
 */
import type { ModulePresetsMap } from '../../types/gameData';

const EPIC_MODULE_BY_INDEX: Record<number, { name: string; slot: 'cannon' | 'armor' | 'generator' | 'core' }> = {
  // Cannon
  7: { name: '혼란 도래자', slot: 'cannon' },
  8: { name: '사형 선고', slot: 'cannon' },
  9: { name: '절멸자', slot: 'cannon' },
  10: { name: '아스트랄 구조', slot: 'cannon' },
  41: { name: '축소 광선', slot: 'cannon' },
  45: { name: '증폭 일격', slot: 'cannon' },
  51: { name: '황금 저격수', slot: 'cannon' },
  // Armor
  17: { name: '웜홀 재지향기', slot: 'armor' },
  18: { name: '음성 질량 프로젝터', slot: 'armor' },
  19: { name: '공간 변위기', slot: 'armor' },
  20: { name: '큐브 방지 포털', slot: 'armor' },
  42: { name: '날카로운 용기', slot: 'armor' },
  46: { name: '궤도 증강', slot: 'armor' },
  50: { name: '감시 프로토콜', slot: 'armor' },
  // Generator
  27: { name: '블랙홀 소화기', slot: 'generator' },
  28: { name: '펄서 수확기', slot: 'generator' },
  29: { name: '은하 압축기', slot: 'generator' },
  30: { name: '특이성 하네스', slot: 'generator' },
  43: { name: '프로젝트 자금', slot: 'generator' },
  47: { name: '회복 보너스', slot: 'generator' },
  53: { name: '무한 임계값', slot: 'generator' },
  // Core
  37: { name: '멀티버스 넥서스', slot: 'core' },
  38: { name: '차원 코어', slot: 'core' },
  39: { name: '하모니 도체', slot: 'core' },
  40: { name: 'Om 칩', slot: 'core' },
  44: { name: '자석 후크', slot: 'core' },
  48: { name: '태고의 붕괴', slot: 'core' },
  52: { name: '전술 탄막', slot: 'core' },
};

/**
 * Unity ModuleEffect enum ID -> thetower 서브옵션 문자열 ID 매핑 테이블 생성
 * (Cannon 1..80, Armor 81..154, Generator 155..216, Core 217..326, enemy_health_skip 328..331)
 */
function buildSubstatIdTable(): Record<number, string> {
  const spec: Array<[string, number]> = [
    // Cannon (1..80)
    ['attack_speed', 0], ['crit_chance', 0], ['crit_factor', 0], ['attack_range', 0], ['damage_per_meter', 0],
    ['multishot_chance', 1], ['multishot_targets', 2],
    ['rapid_fire_chance', 1], ['rapid_fire_duration', 1],
    ['bounce_shot_chance', 1], ['bounce_shot_targets', 2], ['bounce_shot_range', 1],
    ['super_crit_chance', 2], ['super_crit_multi', 2],
    ['rend_armor_chance', 3], ['rend_armor_multi', 3], ['max_rend_armor_multi', 3],
    // Armor (81..154) — 게임 내부 순서: 지뢰 확률(29) -> 지뢰 대미지(30) -> 지뢰 반경(31)
    ['health_regen', 0], ['defense_percent', 0], ['defense_absolute', 0],
    ['thorns_damage', 2], ['lifesteal', 2], ['knockback_chance', 2], ['knockback_force', 2],
    ['orb_speed', 2], ['orbs', 4], ['shockwave_size', 2], ['shockwave_frequency', 2],
    ['land_mine_chance', 1], ['land_mine_damage', 1], ['land_mine_radius', 1],
    ['death_defy', 3], ['wall_health', 2], ['wall_rebuild', 2],
    // Generator (155..216)
    ['cash_bonus', 0], ['cash_per_wave', 0], ['coins_kill_bonus', 0], ['coins_per_wave', 0],
    ['free_attack_upgrade', 0], ['free_defense_upgrade', 0], ['free_utility_upgrade', 0],
    ['interest_per_wave', 2], ['recovery_amount', 2], ['max_recovery', 2], ['package_chance', 2],
    ['enemy_attack_skip', 2],
    // Core (217..326)
    ['cl_damage', 0], ['cl_quantity', 2], ['cl_chance', 0],
    ['sm_damage', 0], ['sm_quantity', 2], ['sm_cooldown', 3],
    ['dw_damage', 0], ['dw_quantity', 3], ['dw_cooldown', 3],
    ['cf_duration', 3], ['cf_speed_reduction', 2], ['cf_cooldown', 3],
    ['ilm_damage', 0], ['ilm_quantity', 3], ['ilm_cooldown', 2],
    ['gt_bonus', 2], ['gt_duration', 3], ['gt_cooldown', 3],
    ['ps_damage', 0], ['ps_duration', 3], ['ps_cooldown', 1],
    ['bh_size', 0], ['bh_duration', 3], ['bh_cooldown', 3],
    ['sl_bonus', 0], ['sl_angle', 2],
  ];

  const table: Record<number, string> = {};
  let id = 1;
  for (const [key, startGrade] of spec) {
    for (let r = startGrade; r < 6; r++) {
      table[id++] = key;
    }
  }
  for (let r = 2; r < 6; r++) {
    table[326 + r] = 'enemy_health_skip';
  }
  return table;
}

const SUBSTAT_ID_MAP = buildSubstatIdTable();

function mapDatRarityToThetower(rawRarity: unknown): number {
  const r = Number((rawRarity as any)?.value__ ?? rawRarity ?? 0);
  if (r >= 10) return 5;
  if (r >= 8) return 4;
  if (r >= 6) return 3;
  if (r >= 4) return 2;
  if (r >= 2) return 1;
  return 0;
}

function mapEffectsArray(rawEffects: unknown): string[] {
  if (!Array.isArray(rawEffects)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const rawId of rawEffects) {
    const numId = Number(rawId || 0);
    if (numId <= 0) continue;
    const mapped = SUBSTAT_ID_MAP[numId];
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out;
}

export interface MappedModulesSummary {
  inventory_json: Record<string, any>;
  equipped_json: Record<string, any>;
  ownedUniqueCount: number;
  totalInstancesCount: number;
  equippedCount: number;
  presetsCount: number;
}

export function mapDatModules(data: Record<string, any>): MappedModulesSummary {
  const rawInv: any[] = Array.isArray(data?.inventory?._items)
    ? data.inventory._items.slice(0, Number(data.inventory._size || 0))
    : [];
  const rawEquipped: any[] = Array.isArray(data?.moduleEquipped) ? data.moduleEquipped : [];
  const rawAssists: any[] = Array.isArray(data?.assistModuleSlots) ? data.assistModuleSlots : [];

  const equippedGuidPriority = new Map<string, number>();
  rawEquipped.forEach((m, idx) => {
    if (m?.guid) equippedGuidPriority.set(String(m.guid), 100 - idx);
  });
  rawAssists.forEach((s, idx) => {
    const m = s?.equippedModule;
    if (m?.guid && !equippedGuidPriority.has(String(m.guid))) {
      equippedGuidPriority.set(String(m.guid), 50 - idx);
    }
  });

  const allByGuid = new Map<string, any>();
  const collect = (m: any) => {
    if (!m || typeof m !== 'object') return;
    const infoIndex = Number(m.infoIndex || 0);
    if (!EPIC_MODULE_BY_INDEX[infoIndex]) return;
    const guid = String(m.guid || `${infoIndex}_${allByGuid.size}`);
    if (!allByGuid.has(guid)) {
      allByGuid.set(guid, {
        guid,
        infoIndex,
        name: EPIC_MODULE_BY_INDEX[infoIndex].name,
        slot: EPIC_MODULE_BY_INDEX[infoIndex].slot,
        rawRarity: Number(m.currentRarity?.value__ ?? m.currentRarity ?? 0),
        rarity: mapDatRarityToThetower(m.currentRarity),
        effects: mapEffectsArray(m.effects),
        priority: equippedGuidPriority.get(guid) || 0,
      });
    }
  };

  rawEquipped.forEach(collect);
  rawAssists.forEach((s) => collect(s?.equippedModule));
  rawInv.forEach(collect);

  const byName = new Map<string, any[]>();
  for (const mod of allByGuid.values()) {
    const list = byName.get(mod.name) || [];
    list.push(mod);
    byName.set(mod.name, list);
  }

  const guidToInstance = new Map<string, { name: string; instanceId: number; rarity: number; effects: string[] }>();
  const inventory_json: Record<string, any> = {};

  for (const [name, list] of byName.entries()) {
    list.sort((a, b) => {
      if (b.rawRarity !== a.rawRarity) return b.rawRarity - a.rawRarity;
      if (b.priority !== a.priority) return b.priority - a.priority;
      if (b.effects.length !== a.effects.length) return b.effects.length - a.effects.length;
      return a.guid.localeCompare(b.guid);
    });

    const instances: Record<string, any> = {};
    list.forEach((mod, idx) => {
      const instanceId = idx + 1;
      instances[String(instanceId)] = { rarity: mod.rarity, effects: mod.effects };
      guidToInstance.set(mod.guid, {
        name: mod.name,
        instanceId,
        rarity: mod.rarity,
        effects: mod.effects,
      });
    });

    const primary = list[0];
    inventory_json[name] = {
      rarity: primary.rarity,
      effects: primary.effects,
      ...(list.length > 0 ? { instances } : {}),
    };
  }

  const slotNames: Array<'cannon' | 'armor' | 'generator' | 'core'> = ['cannon', 'armor', 'generator', 'core'];
  const equipped_json: Record<string, any> = {};
  let equippedCount = 0;

  slotNames.forEach((slotName, idx) => {
    const mainMod = rawEquipped[idx];
    if (mainMod?.guid && guidToInstance.has(String(mainMod.guid))) {
      equipped_json[`equipped_${slotName}_main`] = { ...guidToInstance.get(String(mainMod.guid)) };
      equippedCount++;
    }
    const subMod = rawAssists[idx]?.equippedModule;
    if (subMod?.guid && guidToInstance.has(String(subMod.guid))) {
      equipped_json[`equipped_${slotName}_sub`] = { ...guidToInstance.get(String(subMod.guid)) };
      equippedCount++;
    }
  });

  const rawPresetItems: any[] = Array.isArray(data?.modulePresets?._items)
    ? data.modulePresets._items.slice(0, Number(data.modulePresets._size || 5))
    : [];

  const presets: ModulePresetsMap = {};
  let presetsCount = 0;

  for (let i = 1; i <= 5; i++) {
    const p = rawPresetItems[i - 1];
    const slots: Record<string, any> = {};
    if (p && typeof p === 'object') {
      const primaryGuids: any[] = Array.isArray(p.primaryModuleGuids) ? p.primaryModuleGuids : [];
      const assistGuids: any[] = Array.isArray(p.assistModuleGuids) ? p.assistModuleGuids : [];
      slotNames.forEach((slotName, sIdx) => {
        const pGuid = primaryGuids[sIdx];
        if (pGuid && guidToInstance.has(String(pGuid))) {
          slots[`equipped_${slotName}_main`] = { ...guidToInstance.get(String(pGuid)) };
        }
        const aGuid = assistGuids[sIdx];
        if (aGuid && guidToInstance.has(String(aGuid))) {
          slots[`equipped_${slotName}_sub`] = { ...guidToInstance.get(String(aGuid)) };
        }
      });
    }
    if (Object.keys(slots).length > 0) presetsCount++;
    presets[String(i)] = {
      id: i,
      name: (p && typeof p.presetName === 'string' && p.presetName.trim()) ? p.presetName.trim() : `Preset ${i}`,
      slots,
    };
  }

  const activePreset = Math.min(5, Math.max(1, Number(data?.currentModulePreset ?? 0) + 1));
  equipped_json['active_preset'] = activePreset;
  equipped_json['presets'] = presets;

  return {
    inventory_json,
    equipped_json,
    ownedUniqueCount: Object.keys(inventory_json).length,
    totalInstancesCount: allByGuid.size,
    equippedCount,
    presetsCount,
  };
}
