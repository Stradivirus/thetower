/**
 * 파일명: thetower/front/src/utils/dat/battleMapper.ts
 * 용도: playerInfo.dat의 battleHistory 및 highestWaveThisTier를 thetower 전투/티어 기록 포맷으로 변환
 */
import type { DatSyncReportItem } from '../../api/reports';
import {
  dotnetTicksToKstMinuteIso,
  formatDuration,
  formatGameMetric,
  formatIntString,
  toSafeInt,
} from './formatters';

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
