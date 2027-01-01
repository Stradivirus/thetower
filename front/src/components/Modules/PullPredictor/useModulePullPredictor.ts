/**
 * 파일명: thetower/front/src/components/Modules/PullPredictor/useModulePullPredictor.ts
 * 용도: ModulePullPredictor의 세이브 로드(캐시/Drive/로컬), 밴 상태, BFS·매트릭스·상세 시뮬레이션 훅
 */
import { useState, useMemo, useRef, useEffect } from 'react';
import { base64ToBytes, parseDatBytes } from '../../../utils/datParser';
import { DAT_CACHE_EVENT, getCachedDatSave, setCachedDatSave } from '../../../utils/datSessionCache';
import {
  buildGdriveFetchUrl,
  GDRIVE_CONFIG_EVENT,
  isGdriveConfigured,
  readGdriveConfig,
} from '../../../utils/gdriveSyncConfig';
import {
  ARMOR_COMMON_IDS,
  ARMOR_PATTERNS,
  ARMOR_RARE_IDS,
  armorPatternFromBans,
  CORE_COMMON_RARE_IDS,
  CORE_MODES,
  coreModeFromBans,
  extractOwnedInfo,
  findFastestEpicChain,
  findFastestEpicPaths,
  readBanIds,
  simulatePulls,
  STANDARD_EPICS,
  type EpicPathResult,
} from '../../../utils/modulePullEngine';
import type {
  CompactPullSaveData,
  PullWorkerRequest,
  PullWorkerResponse,
} from '../../../utils/modulePull/pullWorker';
import type { DetailSimData, LoadedSave, MatrixData } from './types';

function extractCompactPullData(data: Record<string, any>): CompactPullSaveData {
  return {
    moduleRandom: {
      s0: Number(data.moduleRandom?.s0 || 0),
      s1: Number(data.moduleRandom?.s1 || 0),
      s2: Number(data.moduleRandom?.s2 || 0),
      s3: Number(data.moduleRandom?.s3 || 0),
    },
    modulePity: Number(data.modulePity || 0),
    moduleRarePity: Number(data.moduleRarePity || 0),
    ultimateWeaponLevel: Array.isArray(data.ultimateWeaponLevel) ? data.ultimateWeaponLevel : [],
    cannonSubstatBans: data.cannonSubstatBans,
    generatorSubstatBans: data.generatorSubstatBans,
  };
}

export function useModulePullPredictor() {
  const [save, setSave] = useState<LoadedSave | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [driveConfigured, setDriveConfigured] = useState<boolean>(() => isGdriveConfigured());

  const [count, setCount] = useState<number>(300);
  const [search, setSearch] = useState<string>('');
  const [armorBans, setArmorBans] = useState<number[]>([]);
  const [coreBans, setCoreBans] = useState<number[]>([]);
  const [coreMode, setCoreMode] = useState<number>(0);
  const [crafts, setCrafts] = useState<Map<number, number>>(new Map());
  const [showAllPulls, setShowAllPulls] = useState<boolean>(false);

  const [pfTarget, setPfTarget] = useState<string>('any');
  const [pfChain, setPfChain] = useState<number>(1);
  const [pfMaxSw, setPfMaxSw] = useState<number>(2);
  const [pfUnit, setPfUnit] = useState<number>(1);
  const [pfAllowCore, setPfAllowCore] = useState<boolean>(false);
  const [pfMaxPulls, setPfMaxPulls] = useState<number>(150);
  const [selectedPathIdx, setSelectedPathIdx] = useState<number>(0);

  const autoLoadedRef = useRef(false);
  const lastCacheTsRef = useRef<number>(0);

  const applyParsedSave = (data: Record<string, any>, fileName: string) => {
    if (!data || !data.moduleRandom) {
      throw new Error('세이브 파일에서 moduleRandom 시드를 찾지 못했습니다.');
    }
    const owned = extractOwnedInfo(data);
    const savedArmor = readBanIds(data.armorSubstatBans);
    const savedCore = readBanIds(data.coreSubstatBans);
    const savedArmorPat = armorPatternFromBans(savedArmor);
    const savedCoreMd = coreModeFromBans(savedCore);

    setSave({
      fileName,
      data,
      owned,
      savedArmorPattern: savedArmorPat,
      savedArmorBanIds: savedArmor,
      savedCoreMode: savedCoreMd,
      savedCoreBanIds: savedCore,
    });
    setArmorBans(savedArmor.filter((id) => ARMOR_COMMON_IDS.includes(id) || ARMOR_RARE_IDS.includes(id)));
    setCoreBans(savedCore.filter((id) => CORE_COMMON_RARE_IDS.includes(id)));
    setCoreMode(savedCoreMd);
    setCrafts(new Map());
    setSelectedPathIdx(0);
  };

  useEffect(() => {
    const syncDriveFlag = () => setDriveConfigured(isGdriveConfigured());
    window.addEventListener(GDRIVE_CONFIG_EVENT, syncDriveFlag);
    window.addEventListener('storage', syncDriveFlag);
    return () => {
      window.removeEventListener(GDRIVE_CONFIG_EVENT, syncDriveFlag);
      window.removeEventListener('storage', syncDriveFlag);
    };
  }, []);

  useEffect(() => {
    const syncFromCache = () => {
      const cached = getCachedDatSave();
      if (cached && cached.data?.moduleRandom) {
        if (cached.updatedAt === lastCacheTsRef.current) return true;
        try {
          applyParsedSave(cached.data, cached.fileName);
          lastCacheTsRef.current = cached.updatedAt;
          return true;
        } catch {
          return false;
        }
      }
      return false;
    };

    const hit = syncFromCache();
    if (!hit && !autoLoadedRef.current && isGdriveConfigured()) {
      autoLoadedRef.current = true;
      void handleLoadFromDrive();
    }

    const onCacheUpdated = () => {
      const cached = getCachedDatSave();
      if (!cached) {
        setSave(null);
        lastCacheTsRef.current = 0;
        setErrorMsg(null);
        return;
      }
      syncFromCache();
    };
    window.addEventListener(DAT_CACHE_EVENT, onCacheUpdated);
    return () => {
      window.removeEventListener(DAT_CACHE_EVENT, onCacheUpdated);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDatBuffer = async (bytes: Uint8Array, fileName: string) => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const data = await parseDatBytes(bytes);
      applyParsedSave(data, fileName);
      setCachedDatSave(fileName, data);
      const latest = getCachedDatSave();
      if (latest) lastCacheTsRef.current = latest.updatedAt;
    } catch (err: any) {
      setErrorMsg(err?.message || '세이브 파일 복호화에 실패했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadFromDrive = async () => {
    const cfg = readGdriveConfig();
    if (!isGdriveConfigured(cfg)) {
      setErrorMsg('먼저 우측 [동기화] 메뉴에서 Google Drive 연동(URL · 비밀번호)을 설정하거나 아래에 로컬 .dat 파일을 올려주세요.');
      return;
    }
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const resp = await fetch(buildGdriveFetchUrl(cfg.url, cfg.key, false), {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!resp.ok) {
        throw new Error(`Google Drive 요청 실패 (HTTP ${resp.status})`);
      }
      const payload = await resp.json();
      if (!payload || !payload.ok || !payload.base64) {
        throw new Error(payload?.error || 'Google Drive에서 .dat 파일을 불러오지 못했습니다.');
      }
      await loadDatBuffer(base64ToBytes(payload.base64), `${payload.name || 'playerInfo.dat'} (Drive)`);
    } catch (err: any) {
      setErrorMsg(`Google Drive 불러오기 실패: ${err?.message || String(err)}`);
      setIsLoading(false);
    }
  };

  const handleLocalFile = async (file: File) => {
    try {
      const ab = await file.arrayBuffer();
      await loadDatBuffer(new Uint8Array(ab), file.name);
    } catch (err: any) {
      setErrorMsg(err?.message || '로컬 파일 읽기에 실패했습니다.');
    }
  };

  const getEffectiveCoreBanIds = (mode: number) => {
    if (!save) return [];
    if (mode === save.savedCoreMode) return save.savedCoreBanIds;
    return (CORE_MODES.find((m) => m.id === mode) || CORE_MODES[0]).sample;
  };

  const [pathFinderResult, setPathFinderResult] = useState<{ items: EpicPathResult[]; ms: number }>({
    items: [],
    ms: 0,
  });
  const [matrixData, setMatrixData] = useState<MatrixData | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const pfReqIdRef = useRef(0);
  const mxReqIdRef = useRef(0);

  const compactSaveData = useMemo(
    () => (save ? extractCompactPullData(save.data) : null),
    [save]
  );

  // Web Worker 생명주기 관리 (생성/실행 실패 시 안전 폴백)
  useEffect(() => {
    if (typeof Worker === 'undefined') return;
    let worker: Worker | null = null;
    try {
      worker = new Worker(
        new URL('../../../utils/modulePull/pullWorker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event: MessageEvent<PullWorkerResponse>) => {
        const msg = event.data;
        if (msg.type === 'pathFinder' && msg.reqId === pfReqIdRef.current) {
          setPathFinderResult({ items: msg.items, ms: msg.ms });
        } else if (msg.type === 'matrix' && msg.reqId === mxReqIdRef.current) {
          setMatrixData({ rows: msg.rows, minFirst: msg.minFirst, simCount: msg.simCount });
        } else if (msg.type === 'error') {
          setErrorMsg(`예측 계산 오류: ${msg.message}`);
        }
      };
      worker.onerror = () => {
        worker?.terminate();
        workerRef.current = null;
      };
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }
    return () => {
      worker?.terminate();
      workerRef.current = null;
    };
  }, []);

  // BFS 최단 경로 탐색을 Web Worker에서 비동기 실행 (메인 스레드 블로킹 제거)
  useEffect(() => {
    if (!save || !compactSaveData) {
      pfReqIdRef.current += 1;
      setPathFinderResult({ items: [], ms: 0 });
      return;
    }
    const reqId = ++pfReqIdRef.current;
    const baseOpts = {
      target: pfTarget,
      maxSwitches: pfMaxSw,
      unit: pfUnit,
      allowCore: pfAllowCore,
      maxPulls: Math.max(10, Math.min(300, pfMaxPulls)),
      savedArmorPat: save.savedArmorPattern,
      savedCoreMode: save.savedCoreMode,
      savedCoreBanIds: save.savedCoreBanIds,
    };

    if (workerRef.current) {
      const req: PullWorkerRequest = {
        type: 'pathFinder',
        reqId,
        data: compactSaveData,
        owned: save.owned,
        chainCount: pfChain,
        baseOpts,
      };
      workerRef.current.postMessage(req);
    } else {
      const t0 = performance.now();
      const items =
        pfChain > 1
          ? findFastestEpicChain(compactSaveData, save.owned, { ...baseOpts, chainCount: pfChain })
          : findFastestEpicPaths(compactSaveData, save.owned, baseOpts);
      setPathFinderResult({ items, ms: Math.round(performance.now() - t0) });
    }
  }, [save, compactSaveData, pfTarget, pfChain, pfMaxSw, pfUnit, pfAllowCore, pfMaxPulls]);

  useEffect(() => {
    setSelectedPathIdx(0);
  }, [pathFinderResult.items]);

  // 15개 밴 매트릭스 시뮬레이션을 Web Worker에서 비동기 실행
  useEffect(() => {
    if (!save || !compactSaveData) {
      mxReqIdRef.current += 1;
      setMatrixData(null);
      return;
    }
    const reqId = ++mxReqIdRef.current;
    const simCount = Math.max(count, 300);

    if (workerRef.current) {
      const req: PullWorkerRequest = {
        type: 'matrix',
        reqId,
        data: compactSaveData,
        owned: save.owned,
        simCount,
        pfTarget,
        savedCoreMode: save.savedCoreMode,
        savedCoreBanIds: save.savedCoreBanIds,
      };
      workerRef.current.postMessage(req);
    } else {
      const matchTarget = (idx: number) => {
        if (pfTarget === 'any') return true;
        if (pfTarget === 'non5') return !save.owned.fiveStar.has(idx);
        return idx === Number(pfTarget);
      };
      const getCoreBanIds = (mode: number) => {
        if (mode === save.savedCoreMode) return save.savedCoreBanIds;
        return (CORE_MODES.find((m) => m.id === mode) || CORE_MODES[0]).sample;
      };
      let minFirst = Infinity;
      const rows = ARMOR_PATTERNS.map((ap) =>
        CORE_MODES.map((cm) => {
          const sim = simulatePulls(compactSaveData, save.owned, simCount, ap.sample, getCoreBanIds(cm.id));
          const epics = sim.rows.filter((r) => r.rarity === 4);
          const firstMatch = epics.find((e) => matchTarget(e.idx)) || null;
          const firstAny = epics[0] || null;
          const firstN = firstMatch ? firstMatch.n : Infinity;
          if (firstN < minFirst) minFirst = firstN;
          return { ap, cm, epicsCount: epics.length, firstMatch, firstAny, firstN };
        })
      );
      setMatrixData({ rows, minFirst, simCount });
    }
  }, [save, compactSaveData, count, pfTarget]);

  const detailSim: DetailSimData | null = useMemo(() => {
    if (!save) return null;
    const { rows } = simulatePulls(
      save.data,
      save.owned,
      count,
      armorBans,
      getEffectiveCoreBanIds(coreMode),
      crafts
    );
    const epics = rows.filter((r) => r.rarity === 4);
    const firstPity = epics.find((e) => e.forcedEpic) || null;
    return { rows, epics, firstPity };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save, count, armorBans, coreMode, crafts]);

  const currentArmorPat = armorPatternFromBans(armorBans);
  const non5Epics = useMemo(() => (save ? STANDARD_EPICS.filter((id) => !save.owned.fiveStar.has(id)) : []), [save]);
  const fiveStarEpics = useMemo(() => (save ? STANDARD_EPICS.filter((id) => save.owned.fiveStar.has(id)) : []), [save]);
  const savedCoreCR = useMemo(
    () => (save ? save.savedCoreBanIds.filter((id) => CORE_COMMON_RARE_IDS.includes(id)) : []),
    [save]
  );

  const toggleArmorBan = (id: number) => {
    setArmorBans((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
    setCrafts(new Map());
  };

  const toggleCoreBan = (id: number) => {
    setCoreBans((prev) => {
      let next: number[];
      if (prev.includes(id)) next = prev.filter((x) => x !== id);
      else if (prev.length >= 7) return prev;
      else next = [...prev, id];
      setCoreMode(coreModeFromBans(next));
      return next;
    });
    setCrafts(new Map());
  };

  const handleSelectCoreMode = (cmId: number) => {
    setCoreMode(cmId);
    if (save && cmId === save.savedCoreMode) {
      setCoreBans(save.savedCoreBanIds.filter((id) => CORE_COMMON_RARE_IDS.includes(id)));
    } else {
      setCoreBans([...(CORE_MODES.find((m) => m.id === cmId) || CORE_MODES[0]).sample]);
    }
    setCrafts(new Map());
  };

  const handleResetToSave = () => {
    if (!save) return;
    setArmorBans(save.savedArmorBanIds.filter((id) => ARMOR_COMMON_IDS.includes(id) || ARMOR_RARE_IDS.includes(id)));
    setCoreBans(save.savedCoreBanIds.filter((id) => CORE_COMMON_RARE_IDS.includes(id)));
    setCoreMode(save.savedCoreMode);
    setCrafts(new Map());
  };

  const toggleCraft = (idx: number, n: number) => {
    setCrafts((prev) => {
      const next = new Map(prev);
      if (next.get(idx) === n) next.delete(idx);
      else next.set(idx, n);
      return next;
    });
  };

  return {
    save, isLoading, errorMsg, driveConfigured,
    count, setCount, search, setSearch,
    armorBans, setArmorBans, coreBans, coreMode, crafts, setCrafts, showAllPulls, setShowAllPulls,
    pfTarget, setPfTarget, pfChain, setPfChain, pfMaxSw, setPfMaxSw,
    pfUnit, setPfUnit, pfAllowCore, setPfAllowCore, pfMaxPulls, setPfMaxPulls,
    selectedPathIdx, setSelectedPathIdx,
    pathFinderResult, matrixData, detailSim,
    currentArmorPat, non5Epics, fiveStarEpics, savedCoreCR,
    ownedGems: Number(save?.data?.gems || 0),
    handleLoadFromDrive, handleLocalFile,
    toggleArmorBan, toggleCoreBan, handleSelectCoreMode, handleResetToSave, toggleCraft,
  };
}
