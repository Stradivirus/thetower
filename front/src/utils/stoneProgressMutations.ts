/**
 * 파일명: thetower/front/src/utils/stoneProgressMutations.ts
 * 용도: 스톤 진행도 및 계획표(stone_plan) 상태 변이 순수 함수 모음
 */
import baseStats from '../data/uw_base_stats.json';
import plusStats from '../data/uw_plus_stats.json';
import type { StonePlanItem } from './stonePlanCalculations';

/** 새로 해금된 무기(UW / UW+)의 Base 레벨(1)을 자동으로 열어주는 스탯 업데이트 맵 생성 */
export function buildAutoBaseStatUpdates(
  currentProgress: Record<string, any>,
  isPlus: boolean,
  addedWeapons: string[]
): Record<string, number> {
  const updates: Record<string, number> = {};
  const statsSource = (isPlus ? plusStats : baseStats) as Record<string, Record<string, any>>;
  const prefix = isPlus ? 'plus' : 'base';

  addedWeapons.forEach((uwKey) => {
    const statDict = statsSource[uwKey];
    if (!statDict) return;
    Object.keys(statDict).forEach((statName) => {
      const statKey = `${prefix}_${uwKey}_${statName}`;
      if (!currentProgress[statKey]) {
        updates[statKey] = 1;
      }
    });
  });

  return updates;
}

/** 일반 모드: 실제 진행도 반영 + 이미 계획표에 있던 해당 달성 단계 자동 소진 */
export function applyDirectProgressUpdate(
  progress: Record<string, any>,
  stonePlan: StonePlanItem[],
  key: string,
  value: any
): Record<string, any> {
  let nextPlan = stonePlan;

  if (stonePlan.length > 0) {
    if (key === 'unlocked_weapons' || key === 'unlocked_plus_weapons') {
      const newList: string[] = Array.isArray(value) ? value : [];
      nextPlan = stonePlan.reduce<StonePlanItem[]>((acc, item) => {
        if (item.key !== key) {
          acc.push(item);
          return acc;
        }
        const remaining = Array.isArray(item.targetValue)
          ? item.targetValue.filter((w: string) => !newList.includes(w))
          : [];
        if (remaining.length > 0) {
          acc.push({ ...item, targetValue: remaining });
        }
        return acc;
      }, []);
    } else if (key.startsWith('card_') || key.startsWith('bot_plus_')) {
      if (Number(value || 0) >= 1) {
        nextPlan = stonePlan.filter((item) => item.key !== key);
      }
    } else {
      const prevLv = Number(progress[key] || 0);
      const nextLv = Number(value || 0);
      if (nextLv > prevLv) {
        let removeCount = nextLv - prevLv;
        nextPlan = stonePlan.filter((item) => {
          if (item.key === key && removeCount > 0) {
            removeCount--;
            return false;
          }
          return true;
        });
      }
    }
  }

  let autoBaseUpdates: Record<string, number> = {};
  if (key === 'unlocked_weapons' || key === 'unlocked_plus_weapons') {
    const prevList: string[] = Array.isArray(progress[key]) ? progress[key] : [];
    const nextList: string[] = Array.isArray(value) ? value : [];
    const added = nextList.filter((w) => !prevList.includes(w));
    if (added.length > 0) {
      autoBaseUpdates = buildAutoBaseStatUpdates(
        progress,
        key === 'unlocked_plus_weapons',
        added
      );
    }
  }

  return {
    ...progress,
    ...autoBaseUpdates,
    [key]: value,
    ...(nextPlan !== stonePlan ? { stone_plan: nextPlan } : {}),
  };
}

/** 계획 담기 모드: 클릭한 항목을 계획표(stone_plan)에 추가 또는 초과분 제거 */
export function applyPlanProgressUpdate(
  progress: Record<string, any>,
  effectiveProgress: Record<string, any>,
  stonePlan: StonePlanItem[],
  key: string,
  value: any
): Record<string, any> | null {
  const makeId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // 1. 기본 무기 / UW+ 해금 계획 담기
  if (key === 'unlocked_weapons' || key === 'unlocked_plus_weapons') {
    const prevList: string[] = Array.isArray(effectiveProgress[key])
      ? effectiveProgress[key]
      : [];
    const added = Array.isArray(value)
      ? value.filter((w: string) => !prevList.includes(w))
      : [];
    if (added.length === 0) return null;

    const newItems: StonePlanItem[] = added.map((w: string) => ({
      id: makeId(),
      category: 'unlock',
      key,
      targetValue: [w],
    }));
    return { ...progress, stone_plan: [...stonePlan, ...newItems] };
  }

  // 2. 카드 마스터리 계획 담기 / 취소
  if (key.startsWith('card_')) {
    const currentEff = Number(effectiveProgress[key] || 0);
    if (value === 1 && currentEff !== 1) {
      const newItem: StonePlanItem = {
        id: makeId(),
        category: 'card',
        key,
        targetValue: 1,
      };
      return { ...progress, stone_plan: [...stonePlan, newItem] };
    }
    if (value === 0) {
      const nextPlan = stonePlan.filter((item) => item.key !== key);
      if (nextPlan.length !== stonePlan.length) {
        return { ...progress, stone_plan: nextPlan };
      }
    }
    return null;
  }

  // 3. 레벨형 스탯 (UW Base, UW+, 모듈 슬롯, Bot+, 모듈 효율) 계획 담기
  const realLv = Number(progress[key] || 0);
  const currentEff = Number(effectiveProgress[key] || 0);
  const targetLv = Number(value || 0);

  if (targetLv === 0) {
    const nextPlan = stonePlan.filter((item) => item.key !== key);
    return nextPlan.length !== stonePlan.length
      ? { ...progress, stone_plan: nextPlan }
      : null;
  }

  if (targetLv > currentEff) {
    let category: StonePlanItem['category'] = 'base';
    if (key.startsWith('plus_')) category = 'plus';
    else if (key.startsWith('module_unlock_') || key.startsWith('bot_')) category = 'unlock';
    else if (key.startsWith('module_')) category = 'module';

    const newItems: StonePlanItem[] = [];
    for (let lv = currentEff + 1; lv <= targetLv; lv++) {
      newItems.push({ id: makeId(), category, key, targetValue: lv });
    }
    return { ...progress, stone_plan: [...stonePlan, ...newItems] };
  }

  if (targetLv < currentEff) {
    const keepCount = Math.max(0, targetLv - realLv);
    let seen = 0;
    const nextPlan = stonePlan.filter((item) => {
      if (item.key !== key) return true;
      seen++;
      return seen <= keepCount;
    });
    return nextPlan.length !== stonePlan.length
      ? { ...progress, stone_plan: nextPlan }
      : null;
  }

  return null;
}

/** 계획 항목 완료 처리: 실제 진행도에 반영하고 완료된 단계들을 계획표에서 제거 */
export function applyCompletePlanItem(
  progress: Record<string, any>,
  stonePlan: StonePlanItem[],
  id: string
): Record<string, any> | null {
  const targetIdx = stonePlan.findIndex((item) => item.id === id);
  if (targetIdx === -1) return null;

  const target = stonePlan[targetIdx];
  const newProg: Record<string, any> = { ...progress };

  if (target.key === 'unlocked_weapons' || target.key === 'unlocked_plus_weapons') {
    const currentList: string[] = Array.isArray(newProg[target.key])
      ? [...newProg[target.key]]
      : [];
    const toAdd: string[] = Array.isArray(target.targetValue) ? target.targetValue : [];
    const newlyAdded: string[] = [];
    toAdd.forEach((w) => {
      if (!currentList.includes(w)) {
        currentList.push(w);
        newlyAdded.push(w);
      }
    });
    newProg[target.key] = currentList;
    if (newlyAdded.length > 0) {
      Object.assign(
        newProg,
        buildAutoBaseStatUpdates(newProg, target.key === 'unlocked_plus_weapons', newlyAdded)
      );
    }
    newProg['stone_plan'] = stonePlan.filter((item) => item.id !== id);
  } else if (target.key.startsWith('card_') || target.key.startsWith('bot_plus_')) {
    newProg[target.key] = 1;
    newProg['stone_plan'] = stonePlan.filter((item) => item.id !== id);
  } else {
    let stepsCompleted = 0;
    for (let i = 0; i <= targetIdx; i++) {
      if (stonePlan[i].key === target.key) {
        stepsCompleted++;
      }
    }
    newProg[target.key] = Number(newProg[target.key] || 0) + stepsCompleted;
    newProg['stone_plan'] = stonePlan.filter(
      (item, idx) => !(item.key === target.key && idx <= targetIdx)
    );
  }

  return newProg;
}
