/**
 * 파일명: thetower/front/src/hooks/useStonesData.ts
 * 용도: 스톤 계산기 페이지의 상태 및 데이터 로직 관리
 * 기능: 진행도 업데이트, 로컬 스토리지 동기화, 서버 저장 및 변경 감지
 */
import { useState, useMemo, useEffect } from 'react';
import { saveProgress } from '../api/progress';
import { useTotalStones, useTabStones } from '../utils/stoneCalculations';
import { evaluateStonePlan, type StonePlanItem } from '../utils/stonePlanCalculations';
import {
  applyCompletePlanItem,
  applyDirectProgressUpdate,
  applyPlanProgressUpdate,
} from '../utils/stoneProgressMutations';
import { useGameData } from '../contexts/GameDataContext';

/**
 * 스톤 계산기 전용 상태 관리 커스텀 훅
 * @param token 인증 토큰
 */
export function useStonesData(token: string | null) {
  const { progress, modules, setProgress } = useGameData();

  // 마지막으로 서버에 저장된 상태 (변경 감지용)
  const [lastSavedProgress, setLastSavedProgress] = useState<Record<string, any>>({});
  const [isSaving, setIsSaving] = useState(false);
  // 계획 담기 모드 활성화 여부
  const [isPlanMode, setIsPlanMode] = useState(false);

  // 계정/토큰 전환 시 이전 계정의 저장 스냅샷 초기화
  useEffect(() => {
    setLastSavedProgress({});
  }, [token]);

  // 초기 로드 시 현재 진행도를 마지막 저장 상태로 설정
  useEffect(() => {
    if (Object.keys(progress).length > 0 && Object.keys(lastSavedProgress).length === 0) {
      setLastSavedProgress(progress);
    }
  }, [progress, lastSavedProgress]);

  const stonePlan: StonePlanItem[] = useMemo(() => {
    return Array.isArray(progress['stone_plan']) ? progress['stone_plan'] : [];
  }, [progress]);

  // 계획 시뮬레이션 평가 (가상 진행도, 단계별 비용, 총 계획 스톤량)
  const { effectiveProgress, evaluatedItems, totalPlanStones } = useMemo(() => {
    return evaluateStonePlan(progress, stonePlan);
  }, [progress, stonePlan]);

  // 총 사용 스톤량 및 탭별 사용 스톤량 계산 (실제 진행도 기준)
  const totalStonesUsed = useTotalStones(progress);
  const tabStonesUsed = useTabStones(progress);

  const syncProgress = (newProgress: Record<string, any>) => {
    setProgress(newProgress);
  };

  /** 개별 항목의 진행도를 업데이트하거나(일반 모드), 계획표에 단계를 추가합니다(계획 담기 모드). */
  const updateProgress = (key: string, value: any) => {
    // 연구소(Lab) 토글 및 모듈 효율 연구는 모드와 무관하게 즉시 반영
    if (key.endsWith('_on') || key.startsWith('module_lab_')) {
      syncProgress({ ...progress, [key]: value });
      return;
    }

    if (!isPlanMode) {
      syncProgress(applyDirectProgressUpdate(progress, stonePlan, key, value));
      return;
    }

    const next = applyPlanProgressUpdate(
      progress,
      effectiveProgress,
      stonePlan,
      key,
      value
    );
    if (next) syncProgress(next);
  };

  /** 여러 항목의 진행도를 한꺼번에 업데이트합니다. */
  const updateBatch = (updates: Record<string, any>) => {
    if (isPlanMode) return;
    syncProgress({ ...progress, ...updates });
  };

  /** 계획 항목 순서 이동 (위/아래) */
  const movePlanItem = (id: string, direction: 'up' | 'down') => {
    const idx = stonePlan.findIndex((item) => item.id === id);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= stonePlan.length) return;

    const nextPlan = [...stonePlan];
    const [moved] = nextPlan.splice(idx, 1);
    nextPlan.splice(targetIdx, 0, moved);
    syncProgress({ ...progress, stone_plan: nextPlan });
  };

  /** 계획 항목 개별 삭제 */
  const removePlanItem = (id: string) => {
    syncProgress({
      ...progress,
      stone_plan: stonePlan.filter((item) => item.id !== id),
    });
  };

  /** 계획 항목 완료 처리: 실제 내 진행도(progress)에 반영, 계획표에서 제거 후 서버에 자동 저장 */
  const completePlanItem = async (id: string) => {
    const newProg = applyCompletePlanItem(progress, stonePlan, id);
    if (!newProg) return;

    syncProgress(newProg);

    if (token) {
      setIsSaving(true);
      try {
        await saveProgress(newProg);
        setLastSavedProgress(newProg);
      } catch (e) {
        console.error('Auto-save on complete failed:', e);
        alert('완료 처리 저장에 실패했습니다.');
      } finally {
        setIsSaving(false);
      }
    }
  };

  /** 계획표 전체 비우기 */
  const clearPlan = () => {
    syncProgress({ ...progress, stone_plan: [] });
  };

  /** 카드 관련 진행도만 초기화합니다. */
  const resetCards = () => {
    if (isPlanMode) return;
    const newProg = { ...progress };
    Object.keys(newProg).forEach((k) => {
      if (k.startsWith('card_')) delete newProg[k];
    });
    syncProgress(newProg);
  };

  /** 모든 진행도 데이터를 초기화합니다 (계획표는 유지). */
  const resetAll = async () => {
    const preservedPlan = progress['stone_plan'] ? { stone_plan: progress['stone_plan'] } : {};
    setProgress(preservedPlan);
    localStorage.removeItem('thetower_progress');
    if (!token) {
      setLastSavedProgress(preservedPlan);
      return;
    }
    setIsSaving(true);
    try {
      await saveProgress(preservedPlan);
      setLastSavedProgress(preservedPlan);
    } catch (e) {
      console.error('Reset save failed:', e);
      alert('초기화 저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  /** 현재 상태를 서버에 영구 저장합니다. */
  const saveToServer = async () => {
    if (!token) return;
    setIsSaving(true);
    try {
      await saveProgress(progress);
      setLastSavedProgress(progress);
    } catch (e) {
      console.error('Save failed:', e);
      alert('저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  /** 실제 스톤 진행도(stone_plan 제외)가 서버 저장 상태와 다른지 여부를 확인합니다. */
  const isProgressChanged = useMemo(() => {
    const actualCurrent = { ...(progress || {}) };
    delete actualCurrent.stone_plan;
    const actualSaved = { ...(lastSavedProgress || {}) };
    delete actualSaved.stone_plan;
    return JSON.stringify(actualCurrent) !== JSON.stringify(actualSaved);
  }, [progress, lastSavedProgress]);

  /** 계획표(stone_plan)가 서버 저장 상태와 다른지 여부를 확인합니다. */
  const isPlanChanged = useMemo(() => {
    const currentPlan = Array.isArray(progress?.['stone_plan']) ? progress['stone_plan'] : [];
    const savedPlan = Array.isArray(lastSavedProgress?.['stone_plan'])
      ? lastSavedProgress['stone_plan']
      : [];
    return JSON.stringify(currentPlan) !== JSON.stringify(savedPlan);
  }, [progress, lastSavedProgress]);

  return {
    progress,
    displayProgress: isPlanMode ? effectiveProgress : progress,
    modulesState: modules,
    totalStonesUsed,
    tabStonesUsed,
    isPlanMode,
    setIsPlanMode,
    evaluatedItems,
    totalPlanStones,
    movePlanItem,
    removePlanItem,
    completePlanItem,
    clearPlan,
    isSaving,
    isProgressChanged,
    isPlanChanged,
    updateProgress,
    updateBatch,
    resetCards,
    resetAll,
    saveToServer,
  };
}
