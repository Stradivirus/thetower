/**
 * 파일명: thetower/front/src/utils/datMappers.ts
 * 용도: 복호화된 playerInfo.dat 객체를 thetower의 전투 기록·티어 기록·모듈·스톤(UserProgress) 포맷으로 변환
 * 검증: 실제 DB(owner_id=1)와 playerInfo.dat 1:1 교차 검증 완료
 */
import type { DatSyncReportItem } from '../api/reports';
import type { ModulePresetsMap, UserProgress } from '../types/gameData';

// ============================================================
// 1. 공통 포맷터 (숫자·시간·날짜)
// ============================================================
const GAME_UNITS = [
  '', 'K', 'M', 'B', 'T', 'q', 'Q', 's', 'S', 'O', 'N', 'D',
  'aa', 'ab', 'ac', 'ad', 'ae', 'af', 'ag', 'ah', 'ai', 'aj', 'ak', 'al', 'am', 'an', 'ao', 'ap',
];

/** 큰 숫자를 게임 리포트 표기 문자열로 변환 (예: 9.2156e+43 -> "92.15ac") */
export function formatGameMetric(value: unknown): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num < 1000) {
    return Number.isInteger(num) ? String(num) : String(Math.floor(num));
  }
  const exp = Math.floor(Math.log10(num) / 3);
  if (exp < GAME_UNITS.length) {
    const scaled = num / Math.pow(1000, exp);
    // 소수 둘째 자리 절사 (게임 리포트 표기와 동일)
    const truncated = Math.floor(scaled * 100) / 100;
    return `${truncated.toFixed(2)}${GAME_UNITS[exp]}`;
  }
  return num.toExponential(2);
}

/** 정수 카운트 포맷 (1000 이상은 K/M 단위 또는 정수 유지) */
function formatIntString(value: unknown): string {
  const num = Math.round(Number(value || 0));
  if (!Number.isFinite(num) || num <= 0) return '0';
  return String(num);
}

function toSafeInt(value: unknown): number {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

/** 초(sec)를 게임 리포트 시간 문자열로 변환 (예: 26627.97 -> "7h 23m 47s") */
export function formatDuration(seconds: unknown): string {
  const total = Math.max(0, Math.floor(Number(seconds || 0)));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0 || d > 0) parts.push(`${h}h`);
  if (m > 0 || h > 0 || d > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

/**
 * .NET DateTime.ToBinary() 64비트 정수(UTC 틱)를 KST(UTC+9) 분 단위 ISO 문자열로 변환
 * 예: "2026-12-11T09:48:00"
 */
export function dotnetTicksToKstMinuteIso(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let ticks: bigint;
  try {
    const big = typeof raw === 'bigint' ? raw : BigInt(Math.round(Number(raw)));
    ticks = big & ((1n << 62n) - 1n);
  } catch {
    return null;
  }
  const EPOCH_TICKS = 621355968000000000n;
  if (ticks <= EPOCH_TICKS) return null;
  const unixMs = Number((ticks - EPOCH_TICKS) / 10000n);
  if (!Number.isFinite(unixMs)) return null;

  // KST (+9시간) 기준으로 YYYY-MM-DDTHH:MM:00 포맷 생성
  const kst = new Date(unixMs + 9 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = kst.getUTCFullYear();
  const mm = pad(kst.getUTCMonth() + 1);
  const dd = pad(kst.getUTCDate());
  const hh = pad(kst.getUTCHours());
  const mi = pad(kst.getUTCMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:00`;
}

// ============================================================
// 2. 전투 기록 매핑 (battleHistory -> DatSyncReportItem[])
// ============================================================
const ENEMY_TYPE_KR: Record<number, string> = {
  0: '기본',
  1: '신속',
  2: '탱킹',
  3: '원거리',
  4: '보스',
  5: '수호자',
  6: '뱀파이어',
  7: '스캐터',
  8: '스캐터',
  9: '광선',
  10: '파괴 공작원',
  11: '지휘관',
  12: '과전하',
  99: '',
};

const EXCLUDE_TOP_DAMAGE = new Set([
  '입힌 대미지', '오브', '블랙홀', '타워', '합계', '총합',
]);

/** .dat DissonanceManager+DissonanceType enum -> thetower 표준 메모 문자열 */
export const DISSONANCE_TYPE_NOTE: Record<number, string> = {
  1: 'Dissonant - Attack',
  2: 'Dissonant - Defense',
  3: 'Dissonant - Utility',
  4: 'Dissonant - Ultimate',
};

/**
 * 신규 일반 전투(토너먼트·불협화음 제외) 기록에만 선택한 뎀슬 메모('뎀슬 N')를 적용합니다.
 */
export function applyDamageSliderNoteToReports(
  reports: DatSyncReportItem[],
  sliderLevel: number | null
): DatSyncReportItem[] {
  if (sliderLevel === null || !Number.isFinite(sliderLevel)) {
    return reports;
  }
  const noteText = `뎀슬 ${sliderLevel}`;
  return reports.map((r) => {
    if (r.is_tournament || (r.notes && r.notes.trim() !== '')) {
      return r;
    }
    return { ...r, notes: noteText };
  });
}

export function mapDatBattleHistory(data: Record<string, any>): DatSyncReportItem[] {
  const list = data?.battleHistory;
  const items: any[] = Array.isArray(list?._items)
    ? list._items.slice(0, Number(list._size || 0))
    : [];

  const result: DatSyncReportItem[] = [];

  for (const b of items) {
    if (!b || typeof b !== 'object') continue;
    const battleDate = dotnetTicksToKstMinuteIso(b.battleDate);
    if (!battleDate) continue;

    const wave = toSafeInt(b.wave);
    const totalEnemies = toSafeInt(b.totalEnemies);
    if (wave <= 0 && totalEnemies <= 0) continue;

    const realSec = Math.max(0, Number(b.realTime || 0));
    const hours = realSec > 0 ? realSec / 3600 : 0;

    const coinEarned = toSafeInt(b.coinsEarned);
    const cellsEarned = toSafeInt(b.cellsEarned);
    const rerollShardsEarned = toSafeInt(b.rerollShardsEarned);
    const coinsPerHour = hours > 0 ? Math.round(coinEarned / hours) : 0;
    const cellsPerHour = hours > 0 ? Math.round(cellsEarned / hours) : 0;

    const killerVal = Number(b.killedBy?.value__ ?? b.killedBy ?? 99);
    const killer = ENEMY_TYPE_KR[killerVal] ?? '';

    const isTournament = Boolean(b.isTournament);
    const dissonanceVal = Number(b.dissonanceType?.value__ ?? b.dissonanceType ?? 0);
    const autoNote = isTournament
      ? '토너'
      : (DISSONANCE_TYPE_NOTE[dissonanceVal] ?? null);

    const damagePairs: Array<[string, number]> = [
      ['입힌 대미지', Number(b.damageDealt || 0)],
      ['투사체', Number(b.projectilesDamage || 0)],
      ['가시', Number(b.thornDamage || 0)],
      ['오브', Number(b.orbDamage || 0)],
      ['지뢰', Number(b.landMineDamage || 0)],
      ['전자', Number(b.electronsDamage || 0)],
      ['방어구 가르기', Number(b.rendArmorDamage || 0)],
      ['죽음의 광선', Number(b.deathRayDamage || 0)],
      ['스마트 미사일', Number(b.smartMissileDamage || 0)],
      ['내부 지뢰', Number(b.innerLandMineDamage || 0)],
      ['연쇄 번개', Number(b.chainLightningDamage || 0)],
      ['강타', Number(b.smiteDamage || 0)],
      ['죽음의 파동', Number(b.deathWaveDamage || 0)],
      ['유독성 늪', Number(b.swampDamage || 0)],
      ['블랙홀', Number(b.blackHoleDamage || 0)],
      ['화염 봇', Number(b.flameBotDamage || 0)],
      ['공격 칩', Number(b.guardianDamage || 0)],
    ];

    const damageSection: Record<string, string> = {};
    for (const [label, val] of damagePairs) {
      damageSection[label] = formatGameMetric(val);
    }

    const topDamages = damagePairs
      .filter(([label, val]) => !EXCLUDE_TOP_DAMAGE.has(label) && val > 0)
      .sort((a, bPair) => bPair[1] - a[1])
      .slice(0, 3)
      .map(([label]) => label);

    const damageJson = {
      damage: damageSection,
      damage_taken: {
        '타워': formatGameMetric(b.damageTaken),
        '장벽': formatGameMetric(b.damageTakenWall),
      },
      bonus_hp: {
        '죽음의 파동으로부터': formatGameMetric(b.hpFromDeathWave),
      },
      hp_regen: {
        '타워 체력 재생': formatGameMetric(b.towerHealthRegen),
        '장벽 체력 재생': formatGameMetric(b.wallHealthRegen),
        '회복 패키지': formatGameMetric(b.recoveryPackagesRegen),
        '생명력 흡수': formatGameMetric(b.lifesteal),
      },
      damage_block: {
        '방어 %': formatGameMetric(b.defensePercentBlocked),
        '절대 방어': formatGameMetric(b.defenseAbsoluteBlocked),
        '크로노 필드': formatGameMetric(b.chronoFieldBlocked),
        '연쇄 천둥': formatGameMetric(b.chainThunderBlocked),
        '화염 봇': formatGameMetric(b.flameBotBlocked),
        '태고의 붕괴': formatGameMetric(b.primordialCollapseBlocked),
        '음성 질량 프로젝터': formatGameMetric(b.magicOrbBlocked),
        '돔': formatGameMetric(b.theDomeBlocked),
      },
    };

    const utilityJson = {
      '회복 패키지': formatIntString(b.recoveryPackages),
      '무료 공격 업그레이드': formatIntString(b.freeAttackUpgrades),
      '무료 방어 업그레이드': formatIntString(b.freeDefenseUpgrades),
      '무료 유틸리티 업그레이드': formatIntString(b.freeUtilityUpgrades),
      '적 공격 레벨 건너뜀': formatIntString(b.attackLevelSkips),
      '적 체력 레벨 건너뜀': formatIntString(b.healthLevelSkips),
    };

    const statsJson = {
      stats: {
        '죽음 저항': formatIntString(b.deathDefy),
        '투사체 수': formatGameMetric(b.projectilesCount),
        '생성된 지뢰': formatIntString(b.landMinesSpawned),
        '에너지 보호막으로 흡수한 타격 수': formatIntString(b.energyShieldHitsAbsorbed),
        '건너뛴 웨이브': formatIntString(b.wavesSkipped),
        '핵무기': formatIntString(b.nukesUsed),
        '세컨드 윈드': formatIntString(b.secondWindsUsed),
        '데몬 모드': formatIntString(b.demonModesUsed),
        '천둥 봇 기절': formatGameMetric(b.thunderBotStuns),
      },
      enemy_hits: {
        '투사체': formatGameMetric(b.enemiesHitByProjectilesThisRound),
        '가시': formatGameMetric(b.enemiesHitByThornsThisRound),
        '죽음의 광선': formatGameMetric(b.enemiesHitByDeathRayThisRound),
        '연쇄 번개': formatGameMetric(b.enemiesHitByChainLightningThisRound),
        '스마트 미사일': formatGameMetric(b.enemiesHitBySmartMissilesThisRound),
        '내부 지뢰': formatGameMetric(b.enemiesHitByInnerLandMinesThisRound),
        '유독성 늪': formatGameMetric(b.enemiesHitByPoisonSwampThisRound),
        '블랙홀': formatGameMetric(b.enemiesHitByBlackHoleThisRound),
        '크로노 필드': formatGameMetric(b.enemiesHitByChronoFieldThisRound),
        '지뢰': formatGameMetric(b.enemiesHitByLandMineThisRound),
        '천둥 봇': formatGameMetric(b.enemiesHitByThunderBotThisRound),
        '화염 봇': formatGameMetric(b.enemiesHitByFlameBotThisRound),
        '공격 칩': formatGameMetric(b.enemiesHitByAttackChipThisRound),
        '궤도 증강': formatGameMetric(b.enemiesHitByOrbitalAugmentThisRound),
        '오브': formatGameMetric(b.orbHits),
        '죽음의 파동': formatGameMetric(b.taggedByDeathwave),
      },
      kill_effects: {
        '황금 타워': formatIntString(b.destroyedInGoldenTower),
        '스포트라이트': formatIntString(b.destroyedInSpotlight),
        '증폭 봇': formatIntString(b.destroyedInAmplifyBot),
        '황금 봇': formatIntString(b.destroyedInGoldenBot),
        '블랙홀': formatIntString(b.destroyedInBlackhole),
        '오브': formatIntString(b.destroyedInOrbs),
        '죽음의 파동': formatGameMetric(b.taggedByDeathwave),
        '사형 선고': formatIntString(b.destroyedByDeathPenalty),
      },
    };

    const enemyJson = {
      '적 합계': formatIntString(b.totalEnemies),
      '기본': formatIntString(b.totalBasic),
      '신속': formatIntString(b.totalFast),
      '탱킹': formatIntString(b.totalTank),
      '원거리': formatIntString(b.totalRanged),
      '보스': formatIntString(b.totalBoss),
      '수호자': formatIntString(b.totalProtector),
      '뱀파이어': formatIntString(b.totalVampire),
      '광선': formatIntString(b.totalRays),
      '스캐터': formatIntString(b.totalScatters),
      '파괴 공작원': formatIntString(b.totalSaboteurs),
      '지휘관': formatIntString(b.totalCommanders),
      '과전하': formatIntString(b.totalOvercharges),
      '소환된 적': formatGameMetric(b.guardianSummoned),
    };

    const coinJson = {
      '코인 획득': formatGameMetric(b.coinsEarned),
      '코인/처치': formatGameMetric(b.coinsFromCoinUpgrade),
      '코인/웨이브': formatGameMetric(b.coinsEarnedCPW),
      '웨이브 건너뛰기': formatGameMetric(b.coinsEarnedWaveSkip),
      '황금 타워': formatGameMetric(b.coinsFromGoldenTower),
      '골든 콤보': formatGameMetric(b.coinsFromGoldenTowerPlus),
      '블랙홀': formatGameMetric(b.coinsFromBlackHole),
      '스포트라이트': formatGameMetric(b.coinsFromSpotlight),
      '죽음의 파동': formatGameMetric(b.coinsFromDeathWave),
      '오브': formatGameMetric(b.coinsFromOrbs),
      '황금 봇': formatGameMetric(b.goldenBotCoinsEarned),
      '치명타 코인': formatGameMetric(b.coinsFromCritCoin),
      '기타 코인 보너스': formatGameMetric(b.coinsFromCoinBonuses),
      '현상금 코인': formatGameMetric(b.guardianCoinsStolen),
      '회수한 코인': formatGameMetric(b.guardianCoinsFetched),
    };

    const currencyJson = {
      '획득한 셀': formatGameMetric(b.cellsEarned),
      '다시 뽑기 파편 획득함': formatGameMetric(b.rerollShardsEarned),
      '보석': formatIntString(b.gemsThisRound),
      '보석 블록 탭': formatIntString(b.gemBlocksTapped),
      '광고 보석': formatIntString(b.adGemsThisRound),
      '보석 수집': formatIntString(b.guardianGems),
      '메달': formatIntString(b.guardianMedals),
      '다시 뽑기 파편': formatIntString(b.guardianRerollShards),
      '대포 파편': formatIntString(b.guardianCannonShards),
      '방어구 파편': formatIntString(b.guardianArmorShards),
      '발전기 파편': formatIntString(b.guardianGeneratorShards),
      '코어 파편': formatIntString(b.guardianCoreShards),
      '일반 모듈': formatIntString(b.guardianCommonModules),
      '희귀 모듈': formatIntString(b.guardianRareModules),
    };

    const killSourceJson = {
      '오브': formatIntString(b.destroyedByOrbs),
      '가시': formatIntString(b.destroyedByThorns),
      '죽음의 광선': formatIntString(b.destroyedByDeathRay),
      '지뢰': formatIntString(b.destroyedByLandMine),
      '투사체': formatIntString(b.destroyedByProjectiles),
      '연쇄 번개': formatIntString(b.destroyedByChainLightning),
      '스마트 미사일': formatIntString(b.destroyedBySmartMissiles),
      '죽음의 파동': formatIntString(b.destroyedByDeathWave),
      '내부 지뢰': formatIntString(b.destroyedByInnerLandMines),
      '유독성 늪': formatIntString(b.destroyedByPoisonSwamp),
      '블랙홀': formatIntString(b.destroyedByBlackHole),
      '화염 봇': formatIntString(b.destroyedByFlameBot),
      '기타': formatIntString(b.destroyedByOther),
    };

    result.push({
      battle_date: battleDate,
      tier: String(toSafeInt(b.tier) || 1),
      wave,
      is_tournament: isTournament,
      game_time: formatDuration(b.gameTime),
      real_time: formatDuration(b.realTime),
      coin_earned: coinEarned,
      coins_per_hour: coinsPerHour,
      cells_earned: cellsEarned,
      reroll_shards_earned: rerollShardsEarned,
      best_coins_per_minute: toSafeInt(b.highestCPM),
      killer,
      damage_dealt: formatGameMetric(b.damageDealt),
      damage_taken: formatGameMetric(b.damageTaken),
      total_enemies: totalEnemies,
      death_wave_kills: toSafeInt(b.taggedByDeathwave),
      spotlight_kills: toSafeInt(b.destroyedInSpotlight),
      golden_bot_kills: toSafeInt(b.destroyedInGoldenBot),
      top_damages: topDamages,
      notes: autoNote,
      cells_per_hour: cellsPerHour,
      max_wave_skip: toSafeInt(b.largestWaveSkip),
      best_skip_coins: toSafeInt(b.mostCoinsFromWaveSkip),
      best_skip_cells: toSafeInt(b.mostCellsFromWaveSkip),
      max_smart_missile_stack: toSafeInt(b.largestSmartMissileStack),
      max_golden_combo: toSafeInt(b.largestGoldenCombo),
      best_golden_combo_coins: toSafeInt(b.mostCoinsFromGoldenCombo),
      max_inner_mine_charge: toSafeInt(b.largestILMCharge),
      golden_combo_coins: toSafeInt(b.coinsFromGoldenTowerPlus),
      golden_tower_coins: toSafeInt(b.coinsFromGoldenTower),
      wave_skip_coins: toSafeInt(b.coinsEarnedWaveSkip),
      orb_coins: toSafeInt(b.coinsFromOrbs),
      coin_per_wave: toSafeInt(b.coinsEarnedCPW),
      gt_kills: toSafeInt(b.destroyedInGoldenTower),
      orb_kills: toSafeInt(b.destroyedByOrbs),
      cl_kills: toSafeInt(b.destroyedByChainLightning),
      orb_active: toSafeInt(b.destroyedInOrbs),
      bh_active: toSafeInt(b.destroyedInBlackhole),
      damage_json: damageJson,
      utility_json: utilityJson,
      stats_json: statsJson,
      enemy_json: enemyJson,
      coin_json: coinJson,
      currency_json: currencyJson,
      kill_source_json: killSourceJson,
    });
  }

  return result;
}

// ============================================================
// 3. 티어 최고 기록 매핑 (highestWaveThisTier)
// ============================================================
export function mapDatTierRecords(data: Record<string, any>): Record<number, number> {
  const arr = data?.highestWaveThisTier;
  const out: Record<number, number> = {};
  if (!Array.isArray(arr)) return out;
  for (let tier = 1; tier < arr.length; tier++) {
    const wave = toSafeInt(arr[tier]);
    if (wave > 0) out[tier] = wave;
  }
  return out;
}

// ============================================================
// 4. 모듈 인벤토리·장착·프리셋 매핑 (UserModules)
// ============================================================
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
  // enemy_health_skip (Epic..Ancestral -> 328..331)
  for (let r = 2; r < 6; r++) {
    table[326 + r] = 'enemy_health_skip';
  }
  return table;
}

const SUBSTAT_ID_MAP = buildSubstatIdTable();

function mapDatRarityToThetower(rawRarity: unknown): number {
  const r = Number((rawRarity as any)?.value__ ?? rawRarity ?? 0);
  if (r >= 10) return 5; // Ancestral (0~5성)
  if (r >= 8) return 4;  // Mythic / Mythic+
  if (r >= 6) return 3;  // Legendary / Legendary+
  if (r >= 4) return 2;  // Epic / Epic+
  if (r >= 2) return 1;  // Rare / Rare+
  return 0;              // Common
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

  // GUID 중복 제거 후 고유 에픽 모듈 수집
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

  // 이름별로 묶어 instanceId(1, 2, ...) 부여 (높은 등급 · 장착 중 · 서브옵션 개수 순 정렬)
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
      instances[String(instanceId)] = {
        rarity: mod.rarity,
        effects: mod.effects,
      };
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

  // 프리셋 1~5 매핑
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

// ============================================================
// 5. 스톤 진행도 매핑 (UserProgress — stone_plan 및 *_lab_* 보존)
// ============================================================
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
  // 기존 데이터 복사 — stone_plan 및 *_lab_* / 커스텀 키 보존
  const merged: UserProgress = { ...(existingProgress || {}) };

  // 1) UW 해금 및 Base 스탯 (.dat는 0-기반 업그레이드 횟수, thetower는 1-기반 레벨 -> 해금 시 +1)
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

  // 2) UW+ 해금 및 Plus 스탯 (해금 시 +1)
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

  // 3) 카드 마스터리 (32종)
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

  // 4) 보조 모듈 슬롯 (해금 등급 + 메인/서브 효율, thetower 1-기반 -> +1)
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
