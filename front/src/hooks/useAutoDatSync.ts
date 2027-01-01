/**
 * 파일명: thetower/front/src/hooks/useAutoDatSync.ts
 * 용도: Google Drive 자동 동기화 훅
 * 기능: 페이지 오픈 시 1회 즉시 확인 + 설정 주기(5~60분) 및 탭 복귀 시 ?meta=1 경량 체크 후,
 *       신규 .dat 감지 시 선택된 항목(전투/티어/모듈/스톤)만 자동 업로드 및 UI 상태 표시
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  GDRIVE_CONFIG_EVENT,
  readGdriveConfig,
  isGdriveConfigured,
  getLastDriveSig,
  setLastDriveSig,
  buildGdriveFetchUrl,
  countModuleDiffs,
  countProgressDiffs,
  type GdriveSyncConfig,
} from '../utils/gdriveSyncConfig';
import { base64ToBytes, parseDatBytes } from '../utils/datParser';
import { setCachedDatSave } from '../utils/datSessionCache';
import {
  mapDatBattleHistory,
  mapDatModules,
  mapDatProgress,
  mapDatTierRecords,
} from '../utils/datMappers';
import { syncDatReports } from '../api/reports';
import { saveModules } from '../api/modules';
import { saveProgress } from '../api/progress';
import { useGameData } from '../contexts/GameDataContext';
import { useReports } from '../contexts/ReportContext';
import { useStatsCache } from '../contexts/StatsCacheContext';

export interface AutoSyncState {
  status: 'idle' | 'checking' | 'syncing' | 'done' | 'error';
  message: string | null;
  lastCheckedAt: number | null;
}

export function useAutoDatSync(token: string | null): AutoSyncState {
  const { progress, modules, isLoading: gameDataLoading, refreshData } = useGameData();
  const { refreshReports } = useReports();
  const { invalidateStatsCache } = useStatsCache();

  const [config, setConfig] = useState<GdriveSyncConfig>(readGdriveConfig);
  const [state, setState] = useState<AutoSyncState>({
    status: 'idle',
    message: null,
    lastCheckedAt: null,
  });

  const inFlightRef = useRef(false);
  const lastCheckMsRef = useRef(0);
  const clearBannerTimerRef = useRef<number | null>(null);
  const progressRef = useRef(progress);
  const modulesRef = useRef(modules);
  const activeTokenRef = useRef(token);

  useEffect(() => {
    activeTokenRef.current = token;
  }, [token]);

  useEffect(() => {
    progressRef.current = progress;
    modulesRef.current = modules;
  }, [progress, modules]);

  // localStorage 변경(모달에서 설정 저장/연동 해제) 실시간 반영
  useEffect(() => {
    const syncCfg = () => setConfig(readGdriveConfig());
    window.addEventListener(GDRIVE_CONFIG_EVENT, syncCfg);
    window.addEventListener('storage', syncCfg);
    return () => {
      window.removeEventListener(GDRIVE_CONFIG_EVENT, syncCfg);
      window.removeEventListener('storage', syncCfg);
    };
  }, []);

  const scheduleBannerClear = useCallback((delayMs: number) => {
    if (clearBannerTimerRef.current) {
      window.clearTimeout(clearBannerTimerRef.current);
    }
    clearBannerTimerRef.current = window.setTimeout(() => {
      setState((prev) =>
        prev.status === 'done' || prev.status === 'error'
          ? { ...prev, status: 'idle', message: null }
          : prev
      );
    }, delayMs);
  }, []);

  const runCheck = useCallback(async () => {
    const cfg = readGdriveConfig();
    if (!token || !isGdriveConfigured(cfg) || !cfg.autoEnabled) return;

    const { battles, tiers, modules: syncMod, stones } = cfg.targets;
    if (!battles && !tiers && !syncMod && !stones) return;
    if (inFlightRef.current) return;

    const runToken = token;
    const isStaleSession = () => activeTokenRef.current !== runToken;

    inFlightRef.current = true;
    lastCheckMsRef.current = Date.now();
    setState((prev) => ({
      ...prev,
      status: 'checking',
      message: '동기화 확인 중...',
    }));

    try {
      // 1) 초경량 메타 정보(?meta=1) 조회로 파일 변경 여부 먼저 확인 (단순 GET 유지)
      const metaResp = await fetch(buildGdriveFetchUrl(cfg.url, cfg.key, true), {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (isStaleSession()) return;
      if (!metaResp.ok) {
        throw new Error(`드라이브 메타 조회 실패 (HTTP ${metaResp.status})`);
      }
      const meta = await metaResp.json();
      if (isStaleSession()) return;
      if (!meta || !meta.ok) {
        throw new Error(meta?.error || '드라이브 메타 조회 실패');
      }

      const sig = `${meta.id}|${meta.updatedMs}|${meta.size}`;
      const lastSig = getLastDriveSig();

      if (sig === lastSig) {
        setState({
          status: 'idle',
          message: null,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      // 2) 새 파일 감지 -> 본문 다운로드 및 복호화
      setState((prev) => ({
        ...prev,
        status: 'syncing',
        message: '동기화 중...',
      }));

      const fullResp = await fetch(buildGdriveFetchUrl(cfg.url, cfg.key, false), {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (isStaleSession()) return;
      if (!fullResp.ok) {
        throw new Error(`드라이브 파일 다운로드 실패 (HTTP ${fullResp.status})`);
      }
      const full = await fullResp.json();
      if (isStaleSession()) return;
      if (!full || !full.ok || !full.base64) {
        throw new Error(full?.error || '드라이브 파일 다운로드 실패');
      }

      const parsed = await parseDatBytes(base64ToBytes(full.base64));
      if (isStaleSession()) return;
      setCachedDatSave(`${full.name || 'playerInfo.dat'} (Google Drive)`, parsed);
      const updatedParts: string[] = [];
      let changedAny = false;

      if (battles || tiers) {
        const reports = battles ? mapDatBattleHistory(parsed) : [];
        const highestWaves = tiers ? mapDatTierRecords(parsed) : {};
        const res = await syncDatReports({
          reports,
          highest_waves: highestWaves,
          dry_run: false,
        });
        if (isStaleSession()) return;
        if (battles && res.inserted_count > 0) {
          updatedParts.push(`전투 +${res.inserted_count}건`);
          changedAny = true;
        }
        if (tiers && res.tier_updated_count > 0) {
          updatedParts.push(`티어 ${res.tier_updated_count}건`);
          changedAny = true;
        }
      }

      if (syncMod) {
        const mappedMod = mapDatModules(parsed);
        const modDiff = countModuleDiffs(modulesRef.current, mappedMod);
        if (modDiff > 0) {
          await saveModules({
            inventory_json: mappedMod.inventory_json,
            equipped_json: mappedMod.equipped_json,
          });
          if (isStaleSession()) return;
          updatedParts.push(`모듈 ${modDiff}건`);
          changedAny = true;
        }
      }

      if (stones) {
        const mappedProg = mapDatProgress(parsed, progressRef.current);
        const progDiff = countProgressDiffs(progressRef.current, mappedProg.progress_json);
        if (progDiff > 0) {
          await saveProgress(mappedProg.progress_json);
          if (isStaleSession()) return;
          updatedParts.push(`스톤 ${progDiff}건`);
          changedAny = true;
        }
      }

      if (isStaleSession()) return;
      setLastDriveSig(`${full.id}|${full.updatedMs}|${full.size}`);

      if (changedAny) {
        invalidateStatsCache();
        await Promise.all([refreshReports(), refreshData()]);
        setState({
          status: 'done',
          message: `자동 동기화 완료 (${updatedParts.join(' · ')})`,
          lastCheckedAt: Date.now(),
        });
        scheduleBannerClear(6000);
      } else {
        setState({
          status: 'idle',
          message: null,
          lastCheckedAt: Date.now(),
        });
      }
    } catch (err: any) {
      setState({
        status: 'error',
        message: err?.message || '자동 동기화 오류',
        lastCheckedAt: Date.now(),
      });
      scheduleBannerClear(6000);
    } finally {
      inFlightRef.current = false;
    }
  }, [token, invalidateStatsCache, refreshReports, refreshData, scheduleBannerClear]);

  // 페이지 로드 후 1회 즉시 체크 + 주기적 인터벌 + 탭 복귀 시 체크
  useEffect(() => {
    if (!token || !isGdriveConfigured(config) || !config.autoEnabled) {
      setState((prev) =>
        prev.status !== 'idle' || prev.message
          ? { ...prev, status: 'idle', message: null }
          : prev
      );
      return;
    }
    if (gameDataLoading) return;

    // 초기 진입 시 1회 체크 (이미 최근 30초 내 체크했다면 중복 호출 방지)
    let initTimer: number | null = null;
    if (Date.now() - lastCheckMsRef.current > 30_000) {
      initTimer = window.setTimeout(() => {
        void runCheck();
      }, 400);
    }

    const intervalMs = Math.max(5, config.intervalMinutes) * 60 * 1000;
    const pollTimer = window.setInterval(() => {
      if (document.hidden) return;
      void runCheck();
    }, intervalMs);

    const handleVisibility = () => {
      if (!document.hidden && Date.now() - lastCheckMsRef.current >= 60_000) {
        void runCheck();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (initTimer) window.clearTimeout(initTimer);
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [token, config, gameDataLoading, runCheck]);

  useEffect(() => {
    return () => {
      if (clearBannerTimerRef.current) {
        window.clearTimeout(clearBannerTimerRef.current);
      }
    };
  }, []);

  return state;
}
