/**
 * 파일명: thetower/front/src/components/Modules/ModulePullPredictor.tsx
 * 용도: 모듈 탭 내부 '모듈뽑 예측' 탭 UI
 * 기능:
 *  - 밴 변경 시 뽑기표가 바뀌는 원리 및 공격(대포)/발전기가 불가능한 이유 상세 안내
 *  - Google Drive 기존 연동 원클릭 로드 + 로컬 playerInfo.dat 드래그&드롭 복호화
 *  - BFS 최단 에픽 경로 탐색기(단일/연속 체인 + #1~목표 실전 대조표)
 *  - 5×3 고정 밴 테이블 비교 매트릭스, 방어구/코어 밴 직접 토글, 상세 에픽표 & 5성 만들기
 */
import { Fragment, useState, useMemo, useRef, useEffect } from 'react';
import {
  Cloud,
  Upload,
  Sparkles,
  BookOpen,
  Zap,
  AlertCircle,
  Search,
  RotateCcw,
  Loader2,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { base64ToBytes, parseDatBytes } from '../../utils/datParser';
import { DAT_CACHE_EVENT, getCachedDatSave, setCachedDatSave } from '../../utils/datSessionCache';
import {
  buildGdriveFetchUrl,
  GDRIVE_CONFIG_EVENT,
  isGdriveConfigured,
  readGdriveConfig,
} from '../../utils/gdriveSyncConfig';
import {
  ARMOR_COMMON_IDS,
  ARMOR_PATTERNS,
  ARMOR_RARE_IDS,
  armorPatternFromBans,
  CORE_COMMON_IDS,
  CORE_COMMON_RARE_IDS,
  CORE_MODES,
  CORE_RARE_IDS,
  coreModeFromBans,
  extractOwnedInfo,
  findFastestEpicChain,
  findFastestEpicPaths,
  formatRangeGuide,
  MODULE_NAME_BY_INDEX,
  RARITY_COLOR,
  RARITY_NAME,
  readBanIds,
  simulatePulls,
  STANDARD_EPICS,
  SUBSTAT_CLUSTER_NAMES,
  type EpicPathResult,
  type OwnedModulesInfo,
} from '../../utils/modulePullEngine';

interface LoadedSave {
  fileName: string;
  data: Record<string, any>;
  owned: OwnedModulesInfo;
  savedArmorPattern: number;
  savedArmorBanIds: number[];
  savedCoreMode: number;
  savedCoreBanIds: number[];
}

export default function ModulePullPredictor() {
  const [save, setSave] = useState<LoadedSave | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [driveConfigured, setDriveConfigured] = useState<boolean>(() => isGdriveConfigured());

  // 시뮬레이션 상태
  const [count, setCount] = useState<number>(300);
  const [search, setSearch] = useState<string>('');
  const [armorBans, setArmorBans] = useState<number[]>([]);
  const [coreBans, setCoreBans] = useState<number[]>([]);
  const [coreMode, setCoreMode] = useState<number>(0);
  const [crafts, setCrafts] = useState<Map<number, number>>(new Map());
  const [showAllPulls, setShowAllPulls] = useState<boolean>(false);

  // 최단 에픽 경로 탐색기(BFS) 옵션
  const [pfTarget, setPfTarget] = useState<string>('any');
  const [pfChain, setPfChain] = useState<number>(1);
  const [pfMaxSw, setPfMaxSw] = useState<number>(2);
  const [pfUnit, setPfUnit] = useState<number>(1);
  const [pfAllowCore, setPfAllowCore] = useState<boolean>(false);
  const [pfMaxPulls, setPfMaxPulls] = useState<number>(150);
  const [selectedPathIdx, setSelectedPathIdx] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  // 공용 메모리 캐시에 이미 복호화된 .dat가 있으면 즉시(0초) 적용, 없으면 Google Drive 연동 시 자동 1회 로드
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
      const resp = await fetch(buildGdriveFetchUrl(cfg.url, cfg.key, false));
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

  // 1) BFS 최단 에픽 경로 탐색 결과
  const pathFinderResult = useMemo(() => {
    if (!save) return { items: [] as EpicPathResult[], ms: 0 };
    const t0 = performance.now();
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
    const items =
      pfChain > 1
        ? findFastestEpicChain(save.data, save.owned, { ...baseOpts, chainCount: pfChain })
        : findFastestEpicPaths(save.data, save.owned, baseOpts);
    return { items, ms: Math.round(performance.now() - t0) };
  }, [save, pfTarget, pfChain, pfMaxSw, pfUnit, pfAllowCore, pfMaxPulls]);

  useEffect(() => {
    setSelectedPathIdx(0);
  }, [pathFinderResult.items]);

  // 2) 5x3 고정 밴 테이블 비교 매트릭스
  const matrixData = useMemo(() => {
    if (!save) return null;
    const simCount = Math.max(count, 300);
    const matchTarget = (idx: number) => {
      if (pfTarget === 'any') return true;
      if (pfTarget === 'non5') return !save.owned.fiveStar.has(idx);
      return idx === Number(pfTarget);
    };
    let minFirst = Infinity;
    const rows = ARMOR_PATTERNS.map((ap) =>
      CORE_MODES.map((cm) => {
        const sim = simulatePulls(save.data, save.owned, simCount, ap.sample, getEffectiveCoreBanIds(cm.id));
        const epics = sim.rows.filter((r) => r.rarity === 4);
        const firstMatch = epics.find((e) => matchTarget(e.idx)) || null;
        const firstAny = epics[0] || null;
        const firstN = firstMatch ? firstMatch.n : Infinity;
        if (firstN < minFirst) minFirst = firstN;
        return { ap, cm, epicsCount: epics.length, firstMatch, firstAny, firstN };
      })
    );
    return { rows, minFirst, simCount };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save, count, pfTarget]);

  // 3) 선택한 고정 밴 상세 시뮬레이션
  const detailSim = useMemo(() => {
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
  const non5Epics = useMemo(() => {
    if (!save) return [];
    return STANDARD_EPICS.filter((id) => !save.owned.fiveStar.has(id));
  }, [save]);
  const fiveStarEpics = useMemo(() => {
    if (!save) return [];
    return STANDARD_EPICS.filter((id) => save.owned.fiveStar.has(id));
  }, [save]);

  const selectedPath = pathFinderResult.items[selectedPathIdx] || pathFinderResult.items[0] || null;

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

  const q = search.trim().toLowerCase();
  const ownedGems = Number(save?.data?.gems || 0);
  const searchHits = useMemo(() => {
    if (!detailSim || !q) return [];
    return detailSim.epics.filter((e) => e.name.toLowerCase().includes(q));
  }, [detailSim, q]);

  const savedCoreCR = useMemo(() => {
    if (!save) return [];
    return save.savedCoreBanIds.filter((id) => CORE_COMMON_RARE_IDS.includes(id));
  }, [save]);

  const rLabel: Record<number, string> = { 1: '일반', 2: '희귀', 4: '에픽' };
  const rColor: Record<number, string> = { 1: 'text-slate-300', 2: 'text-sky-400', 4: 'text-purple-400 font-bold' };

  return (
    <div className="mt-5 space-y-5 text-slate-200">
      {/* 1. 원리 설명 카드 (왜 바뀌는가 + 공격/발전기가 안 되는 이유) */}
      <details open={!save} className="group bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
        <summary className="flex items-center justify-between cursor-pointer select-none">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <BookOpen size={17} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                모듈 뽑기 예측 원리 — 왜 밴을 바꾸면 뽑기표가 달라질까? (공격·발전기가 안 되는 이유)
              </h2>
              <p className="text-xs text-slate-400">
                브라우저 내부에서만 세이브 난수(moduleRandom)를 시뮬레이션하며 서버 전송은 없습니다.
              </p>
            </div>
          </div>
          <span className="text-xs text-slate-400 group-open:hidden">펼치기 ▾</span>
          <span className="text-xs text-slate-400 hidden group-open:inline">접기 ▴</span>
        </summary>

        <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-4 text-sm leading-relaxed text-slate-300">
          {/* 원리 */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-1.5">
              <Info size={15} /> 1. 왜 서브옵션 밴(Ban)을 바꾸면 다음 뽑기표가 바뀌나요?
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-300">
              <li>
                The Tower는 모듈을 뽑을 때 <b className="text-white">등급·종류 결정</b>뿐만 아니라, 뽑힌 모듈에 붙는{' '}
                <b className="text-white">초기 서브옵션 추첨</b>에도 <b className="text-purple-300">똑같은 난수 시드(<code>moduleRandom</code>)</b>를 순서대로 소비합니다.
              </li>
              <li>
                기본적으로 1회 뽑기당 <b className="text-white">일반 4스텝</b>(기본2 + 옵1×2),{' '}
                <b className="text-sky-300">희귀 10스텝</b>(기본2 + 옵4×2),{' '}
                <b className="text-purple-300">에픽 14스텝</b>(기본2 + 옵6×2)의 난수를 소모합니다.
              </li>
              <li>
                그런데 특정 등급의 서브옵션 풀을 <b className="text-amber-300">밴(Ban)으로 고갈</b>시키면, 뽑을 옵션이 부족해져 추첨 단계를 건너뛰면서{' '}
                <b className="text-white">난수 소비 스텝이 1~2칸 줄어듭니다</b>(예: 4→3스텝, 10→9·8스텝).
              </li>
              <li>
                난수 포인터가 1~2칸씩 덜 전진하면 <b className="text-emerald-300">그 뒤에 등장하는 모든 에픽 위치와 모듈 종류가 통째로 다른 테이블로 분기</b>됩니다.
              </li>
            </ul>
          </div>

          {/* 4개 슬롯 비교: 왜 방어구·코어만 되고 공격·발전기는 안 되나? */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* 안 되는 슬롯: 공격(대포) & 발전기 */}
            <div className="bg-rose-950/20 border border-rose-500/30 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-bold text-rose-300 flex items-center gap-1.5">
                <ShieldAlert size={15} /> 2. 공격(대포) · 발전기 밴이 안 되는 이유
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-300">
                <li>
                  <b className="text-rose-200">공격(대포):</b> 일반 시작 옵션이 <b className="text-white">5종</b>(공속·치확·치계·범위·거뎀), 희귀 시작 옵션이 <b className="text-white">5종</b> ={' '}
                  <b className="text-white">일반+희귀 총 10종</b>입니다. 최대 밴 칸 수로 아무리 막아도 남은 옵션이 일반 1개·희귀 4개보다 항상 많아서{' '}
                  <b className="text-rose-300">옵션 풀이 절대 고갈되지 않습니다</b> (스텝 항상 4/10 고정).
                </li>
                <li>
                  <b className="text-rose-200">발전기:</b> 일반 시작 옵션만 <b className="text-white">7종</b>(캐시 2종·코인 2종·무료 업글 3종)으로 풀이 매우 넓어, 최대 밴 칸 수로는 일반·희귀 옵션 풀을 고갈시킬 수 없습니다 (스텝 항상 4/10 고정).
                </li>
                <li className="text-slate-400">
                  ※ <b className="text-slate-200">에픽 이상</b>에서 시작하는 서브옵션을 밴하는 것도 일반·희귀 풀 고갈과 무관하므로 뽑기표에 영향을 주지 않습니다.
                </li>
              </ul>
            </div>

            {/* 되는 슬롯: 방어구 & 코어 */}
            <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-1.5">
                <Sparkles size={15} /> 3. 방어구(5패턴) · 코어(3패턴)가 되는 이유
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-300">
                <li>
                  <b className="text-emerald-200">방어구 (최대 4칸 밴 → 5패턴):</b> 일반 시작 <b className="text-white">3종</b>(체력 재생·방어 %·절대 방어) + 희귀(지뢰) <b className="text-white">3종</b> = <b className="text-white">총 6종</b>뿐입니다.
                  일반 3종을 다 막으면 <b className="text-amber-300">일반 4→3스텝</b>, 일반+지뢰 합 3~4개를 막으면 <b className="text-amber-300">희귀 10→9·8스텝</b>으로 줄어 총 5가지 패턴이 생깁니다.
                  <span className="text-slate-400"> (지뢰 확률/대미지/반경 중 무엇을 고르든 개수만 같으면 동일!)</span>
                </li>
                <li>
                  <b className="text-emerald-200">코어 (최대 7칸 밴 → 3패턴):</b> 일반 시작 <b className="text-white">8종</b> + 희귀 시작 <b className="text-white">1종</b>(유독성 늪 쿨다운) = <b className="text-white">총 9종</b>입니다.
                  9종 중 <b className="text-amber-300">6개 밴(희귀 9스텝)</b> 또는 <b className="text-amber-300">7개 밴(희귀 8스텝)</b>을 만들면 코어 희귀 등장 시 테이블이 갈라집니다.
                </li>
              </ul>
            </div>
          </div>

          {/* 최단 경로 vs 고정 밴 비교 */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
              <Zap size={15} /> 4. 「최단 경로」 vs 「고정 밴」 — 어떻게 골라 쓰나요?
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="p-3 rounded-lg bg-slate-900/70 border border-amber-500/25 space-y-1">
                <div className="font-bold text-amber-200">⚡ 최단 에픽 경로 (중간에 밴 바꿔가며 뽑기)</div>
                <p className="text-slate-300">
                  뽑는 도중 지정된 회차에서 방어구·코어 밴을 바꿔가며 <b className="text-white">보석을 최대한 아끼는 방식</b>입니다.
                  중간에 밴을 바꾸는 번거로움은 있지만, 가장 적은 뽑기로 목표 에픽에 도달할 수 있습니다.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-900/70 border border-sky-500/25 space-y-1">
                <div className="font-bold text-sky-200">📋 고정 밴 테이블 (귀찮으니 밴 1번만 맞추고 쭉 뽑기)</div>
                <p className="text-slate-300">
                  중간에 밴 바꾸기 귀찮을 때, <b className="text-white">시작 전에 딱 한 번만 밴을 맞춰두고 끝까지 편하게 뽑는 방식</b>입니다.
                  최단 경로와 보석 차이가 크지 않다면 고정 밴 「최단」 조합으로 쭉 뽑는 게 실수도 없고 훨씬 편합니다.
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            ※ 본 예측 도구는 세이브 파일(<code>playerInfo.dat</code>)의 현재 난수 상태를 브라우저 내부에서만 시뮬레이션하며, 게임 업데이트에 따라 동작이 달라질 수 있습니다.
          </p>
        </div>
      </details>

      {/* 2. 세이브 불러오기 카드 (Google Drive 연동 공유 + 로컬 드롭) */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles size={18} className="text-purple-400" /> 세이브 파일(<code>playerInfo.dat</code>) 불러오기
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              이미 설정된 Google Drive 연동으로 원클릭 불러오거나, 로컬 <code>.dat</code> 파일을 바로 올릴 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadFromDrive}
            disabled={isLoading}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 ${
              driveConfigured
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
            }`}
          >
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Cloud size={16} />}
            {driveConfigured ? 'Google Drive에서 최신 .dat 불러오기' : 'Google Drive 미연동 (우측 동기화에서 설정)'}
          </button>
        </div>

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleLocalFile(f);
          }}
          className={`cursor-pointer border-2 border-dashed rounded-xl p-4 text-center transition-all ${
            isDragging
              ? 'border-purple-400 bg-purple-500/10'
              : 'border-slate-700 bg-slate-950/50 hover:border-slate-500 hover:bg-slate-900/80'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".dat,*/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleLocalFile(f);
              e.target.value = '';
            }}
          />
          <div className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-200">
            <Upload size={16} className="text-purple-400" />
            여기에 <code>playerInfo.dat</code> 파일을 드래그하거나 클릭해서 선택하세요
          </div>
          <div className="text-xs text-slate-500 mt-1">
            브라우저 내부에서만 복호화됩니다 (외부 서버 전송 없음 · v29+ TDS1 + gzip + NRBF 지원)
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/40 text-red-300 text-sm">
            <AlertCircle size={17} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 세이브 요약 상태 바 */}
        {save && (
          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-800 text-xs">
            <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
              파일: <b className="text-white">{save.fileName}</b>
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-950 border border-amber-500/40 text-slate-300">
              보유 보석: <b className="text-amber-300">💎 {ownedGems.toLocaleString('en-US')}</b>
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-950 border border-purple-500/40 text-slate-300">
              에픽 천장: <b className="text-purple-300">{save.data.modulePity || 0} / 150</b>
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
              희귀 천장: <b className="text-sky-300">{save.data.moduleRarePity || 0} / 10</b>
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
              세이브 방어 밴:{' '}
              <b className="text-white">
                {save.savedArmorBanIds.map((id) => SUBSTAT_CLUSTER_NAMES[id] || id).join(', ') || '없음'}
              </b>
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
              세이브 코어 밴: <b className="text-white">{save.savedCoreBanIds.length}개</b>
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-950 border border-emerald-500/40 text-slate-300">
              미완성(비5성) 에픽:{' '}
              <b className="text-emerald-300">
                {non5Epics.length ? non5Epics.map((id) => MODULE_NAME_BY_INDEX[id]).join(', ') : '전부 5성'}
              </b>
            </span>
          </div>
        )}
      </div>

      {/* 세이브 로드 후 분석 영역 */}
      {save && matrixData && detailSim && (
        <>
          {/* 3. 최단 에픽 경로 탐색기 (BFS) */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Zap size={18} className="text-amber-400" /> 최단 에픽 경로 탐색기 (최소 보석 · BFS 정확 탐색)
              </h3>
              <span className="text-xs text-slate-400">
                뽑기 중간에 밴 옵션을 바꿔가며 보석을 최대한 아끼는 방식
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">목표:</span>
                <select
                  value={pfTarget}
                  onChange={(e) => setPfTarget(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  <option value="any">전체 에픽 아무거나</option>
                  <option value="non5">미완성(비5성) 에픽 아무거나</option>
                  {non5Epics.length > 0 && (
                    <optgroup label="미완성 (비5성)">
                      {non5Epics.map((id) => (
                        <option key={id} value={String(id)}>
                          {MODULE_NAME_BY_INDEX[id]}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {fiveStarEpics.length > 0 && (
                    <optgroup label="보유 5성">
                      {fiveStarEpics.map((id) => (
                        <option key={id} value={String(id)}>
                          {MODULE_NAME_BY_INDEX[id]}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">연속:</span>
                <select
                  value={pfChain}
                  onChange={(e) => setPfChain(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  <option value={1}>1개 (전환 횟수별 비교)</option>
                  <option value={3}>3개 연속 최단</option>
                  <option value={5}>5개 연속 최단</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">최대 전환:</span>
                <select
                  value={pfMaxSw}
                  onChange={(e) => setPfMaxSw(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  <option value={0}>0회 (고정 밴)</option>
                  <option value={1}>1회까지</option>
                  <option value={2}>2회까지</option>
                  <option value={3}>3회까지</option>
                  <option value={99}>무제한 (최단)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">단위:</span>
                <select
                  value={pfUnit}
                  onChange={(e) => setPfUnit(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  <option value={1}>단뽑 허용</option>
                  <option value={10}>10연차만</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700">
                <input
                  type="checkbox"
                  checked={pfAllowCore}
                  onChange={(e) => setPfAllowCore(e.target.checked)}
                  className="accent-purple-500"
                />
                <span>코어 밴 변경 포함</span>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">상한:</span>
                <input
                  type="number"
                  min={10}
                  max={300}
                  step={10}
                  value={pfMaxPulls}
                  onChange={(e) => setPfMaxPulls(Math.max(10, Math.min(300, Number(e.target.value) || 150)))}
                  className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </label>
            </div>

            {/* 탐색 결과 */}
            {pathFinderResult.items.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">
                {pfMaxPulls}뽑 이내에 조건을 만족하는 에픽 경로가 없습니다. 상한 뽑기 수나 최대 전환 횟수를 늘려보세요. ({pathFinderResult.ms}ms)
              </div>
            ) : (
              <div className="space-y-2.5">
                {pfChain > 1 ? (
                  <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-blue-950/40 border border-blue-500/30 text-sm">
                    <span>
                      연속 최단 <b className="text-white">{pathFinderResult.items.length}개 에픽</b> 완료 ({pathFinderResult.ms}ms)
                    </span>
                    <span>
                      총 소모:{' '}
                      <b className="text-amber-300">
                        {pathFinderResult.items[pathFinderResult.items.length - 1].cumPulls}뽑 (💎{' '}
                        {(pathFinderResult.items[pathFinderResult.items.length - 1].cumGems || 0).toLocaleString('en-US')})
                      </b>
                    </span>
                    <span>
                      에픽 1개당 평균:{' '}
                      <b className="text-emerald-300">
                        {(
                          (pathFinderResult.items[pathFinderResult.items.length - 1].cumPulls || 0) /
                          pathFinderResult.items.length
                        ).toFixed(1)}
                        뽑 (💎{' '}
                        {Math.round(
                          (pathFinderResult.items[pathFinderResult.items.length - 1].cumGems || 0) /
                            pathFinderResult.items.length
                        ).toLocaleString('en-US')}
                        )
                      </b>
                    </span>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400">
                    탐색 완료 ({pathFinderResult.ms}ms) · 전환 횟수별 최단 경로 {pathFinderResult.items.length}개 (클릭하면 아래 실전 대조표 표시)
                  </div>
                )}

                {pathFinderResult.items.map((p, idx) => {
                  const isSel = idx === selectedPathIdx;
                  return (
                    <div
                      key={`${p.step || 0}-${idx}-${p.pull}-${p.switches}`}
                      onClick={() => setSelectedPathIdx(idx)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all space-y-2 ${
                        isSel
                          ? 'bg-slate-800/90 border-amber-400/70 shadow-lg'
                          : 'bg-slate-950/60 border-slate-800 hover:border-blue-500/50 hover:bg-slate-900/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm sm:text-base font-bold text-purple-300">
                            {pfChain > 1 ? `[${p.step}번째 에픽 · 누적 ${p.cumPulls}뽑] ` : ''}
                            {p.pull}뽑 만에 {p.name}
                            {p.forcedEpic ? ' (천장)' : ''}
                          </span>
                          <span className="text-sm font-bold text-amber-300">
                            💎 {(p.pull * 20).toLocaleString('en-US')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-bold">
                          <span
                            className={`px-2 py-0.5 rounded border ${
                              p.preSw
                                ? 'bg-blue-950/80 text-sky-300 border-sky-500/40'
                                : 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                            }`}
                          >
                            {p.preSw ? '시작 전 밴 변경' : '직전 밴 그대로'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-purple-950/80 text-purple-200 border border-purple-500/40">
                            중간 전환 {p.switches}회
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-200">
                        {p.schedule.map((seg, si) => {
                          const toPull = si + 1 < p.schedule.length ? p.schedule[si + 1].fromPull - 1 : p.pull;
                          const ap = ARMOR_PATTERNS[seg.armorPat];
                          const cm = CORE_MODES.find((m) => m.id === seg.coreMode)!;
                          return (
                            <span key={si} className="inline-flex items-center gap-1.5">
                              {si > 0 && <span className="text-amber-400 font-bold">➔</span>}
                              <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                                <b className="text-sky-300">{si + 1}단계</b> {formatRangeGuide(seg.fromPull, toPull, pfUnit)} →{' '}
                                <b className="text-white">
                                  {ap.short}
                                  {pfAllowCore ? ` + ${cm.short}` : ''}
                                </b>
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* 실전 대조표 */}
                {selectedPath && (
                  <div className="mt-3 p-4 rounded-xl bg-slate-950/80 border border-slate-700/80 space-y-2.5">
                    <div className="text-xs sm:text-sm font-bold text-sky-300">
                      실전 대조표 ({pfChain > 1 ? `${selectedPath.step}번째 에픽 구간 ` : ''}#1 ~ #{selectedPath.pull}{' '}
                      {selectedPath.name}) — 게임에서 1~2뽑 결과가 아래 모듈명과 일치하는지 확인하며 진행하세요
                    </div>
                    <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-800">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="sticky top-0 bg-slate-900 text-slate-400">
                          <tr>
                            <th className="py-2 px-3">회차</th>
                            <th className="py-2 px-3">등급</th>
                            <th className="py-2 px-3">슬롯</th>
                            <th className="py-2 px-3">나오는 모듈</th>
                            <th className="py-2 px-3">스텝</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          <tr className="bg-amber-500/15 text-amber-300 font-bold">
                            <td colSpan={5} className="py-2 px-3 text-center">
                              ▶ 시작 세팅: {ARMOR_PATTERNS[selectedPath.schedule[0].armorPat].label} (
                              {ARMOR_PATTERNS[selectedPath.schedule[0].armorPat].recipe})
                              {pfAllowCore
                                ? ` / ${(CORE_MODES.find((m) => m.id === selectedPath.schedule[0].coreMode) || CORE_MODES[0]).label}`
                                : ''}
                            </td>
                          </tr>
                          {selectedPath.rows.map((r) => {
                            const sw = selectedPath.schedule.slice(1).find((s) => s.fromPull === r.n);
                            return (
                              <Fragment key={r.n}>
                                {sw && (
                                  <tr className="bg-amber-500/15 text-amber-300 font-bold">
                                    <td colSpan={5} className="py-2 px-3 text-center">
                                      ⚡ 여기서 밴 변경! ({r.n - 1}뽑 직후) → {ARMOR_PATTERNS[sw.armorPat].label} (
                                      {ARMOR_PATTERNS[sw.armorPat].recipe})
                                      {pfAllowCore
                                        ? ` / ${(CORE_MODES.find((m) => m.id === sw.coreMode) || CORE_MODES[0]).label}`
                                        : ''}
                                    </td>
                                  </tr>
                                )}
                                <tr
                                  className={r.n === selectedPath.pull ? 'bg-purple-500/20 font-bold' : 'hover:bg-slate-900/60'}
                                >
                                  <td className="py-1.5 px-3 font-mono text-slate-400">#{r.n}</td>
                                  <td className={`py-1.5 px-3 ${rColor[r.rarity]}`}>{rLabel[r.rarity]}</td>
                                  <td className="py-1.5 px-3 text-slate-300">{r.type}</td>
                                  <td className="py-1.5 px-3 text-white">{r.name}</td>
                                  <td className="py-1.5 px-3 text-slate-400">
                                    {r.totalSteps}스텝{r.n === selectedPath.pull ? ' 🎯 목표 도달!' : ''}
                                  </td>
                                </tr>
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 4. 고정 밴 5x3 비교 매트릭스 */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-bold text-white">고정 밴 15개 테이블 비교 (가장 빨리 나오는 순 강조)</h3>
              <span className="text-xs text-slate-400">
                중간 변경이 귀찮을 때! 시작 전 밴 1번만 고정하고 끝까지 쭉 뽑는 방식 · 셀 클릭 시 아래 상세표 전환
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950 text-slate-300">
                    <th className="border border-slate-800 p-2.5 text-left min-w-[170px]">방어구 밴 패턴</th>
                    {CORE_MODES.map((cm) => (
                      <th key={cm.id} className="border border-slate-800 p-2.5 text-left min-w-[200px]">
                        {cm.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrixData.rows.map((row) => {
                    const ap = row[0].ap;
                    return (
                      <tr key={ap.id}>
                        <th className="border border-slate-800 bg-slate-950/70 p-2.5 text-left align-top">
                          <div className="text-slate-100 font-bold">{ap.label}</div>
                          <div className="text-[11px] text-slate-400 font-normal mt-0.5">{ap.desc}</div>
                        </th>
                        {row.map((cell) => {
                          const isSelected = cell.ap.id === currentArmorPat && cell.cm.id === coreMode;
                          const isSaved = cell.ap.id === save.savedArmorPattern && cell.cm.id === save.savedCoreMode;
                          const isFastest = cell.firstN === matrixData.minFirst && Number.isFinite(matrixData.minFirst);
                          const fm = cell.firstMatch;
                          return (
                            <td
                              key={cell.cm.id}
                              onClick={() => {
                                setArmorBans([...cell.ap.sample]);
                                handleSelectCoreMode(cell.cm.id);
                              }}
                              className={`border border-slate-800 p-2.5 align-top cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-950/70 ring-2 ring-inset ring-sky-400'
                                  : isFastest
                                    ? 'bg-emerald-950/35 hover:bg-emerald-950/55'
                                    : 'bg-slate-950/40 hover:bg-slate-800/60'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span className="font-bold text-purple-300 text-sm">
                                  {fm ? `${fm.n}번째 ${fm.name}${fm.forcedEpic ? ' (천장)' : ''}` : `${matrixData.simCount}뽑 내 없음`}
                                </span>
                                <span className="flex items-center gap-1 shrink-0">
                                  {isSaved && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-950 text-sky-300 border border-sky-500/40">
                                      세이브
                                    </span>
                                  )}
                                  {isFastest && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                                      최단
                                    </span>
                                  )}
                                </span>
                              </div>
                              {fm && (
                                <div className="text-amber-300 font-bold mt-1">
                                  💎 {(fm.n * 20).toLocaleString('en-US')}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-400 mt-1">
                                {matrixData.simCount}뽑 총 {cell.epicsCount}개
                                {cell.firstAny && (!fm || cell.firstAny.n < fm.n)
                                  ? ` · 전체 첫 에픽 ${cell.firstAny.n}번째(${cell.firstAny.name})`
                                  : ''}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 5. 고정 밴 조합 직접 테스트 */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-bold text-white">고정 밴 조합 직접 테스트</h3>
              <span className="px-3 py-1 rounded-full bg-slate-950 border border-purple-500/40 text-xs text-slate-200">
                현재 선택: <b className="text-purple-300">{ARMOR_PATTERNS[currentArmorPat].label}</b> +{' '}
                <b className="text-purple-300">{(CORE_MODES.find((m) => m.id === coreMode) || CORE_MODES[0]).label}</b>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 방어구 밴 */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-sm font-bold text-sky-300">
                  <span>방어구 밴 (최대 4칸 · 일반/지뢰만 영향)</span>
                  <span className="font-mono text-xs text-slate-400">{armorBans.length}/4</span>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">일반 시작 (3종 — 3개 다 밴하면 방어 일반 4→3스텝):</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ARMOR_COMMON_IDS.map((id) => {
                      const on = armorBans.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggleArmorBan(id)}
                          className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                            on
                              ? 'bg-rose-950/70 border-rose-500/70 text-rose-200 font-bold'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {on ? '✕ ' : '+ '}
                          {SUBSTAT_CLUSTER_NAMES[id]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">
                    지뢰/레어 시작 (3종 — 일반+지뢰 합계 3밴→레어9스텝, 4밴→레어8스텝):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ARMOR_RARE_IDS.map((id) => {
                      const on = armorBans.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggleArmorBan(id)}
                          className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                            on
                              ? 'bg-rose-950/70 border-rose-500/70 text-rose-200 font-bold'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {on ? '✕ ' : '+ '}
                          {SUBSTAT_CLUSTER_NAMES[id]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 코어 밴 */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-sm font-bold text-purple-300">
                  <span>코어 밴 (최대 7칸 · 일반 8종 + 레어 1종만 영향)</span>
                  <span className="font-mono text-xs text-slate-400">{coreBans.length}/7</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CORE_MODES.map((cm) => (
                    <button
                      key={cm.id}
                      type="button"
                      onClick={() => handleSelectCoreMode(cm.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        coreMode === cm.id
                          ? 'bg-blue-600/30 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {cm.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">일반 시작 (8종) + 레어 시작 (1종):</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[...CORE_COMMON_IDS, ...CORE_RARE_IDS].map((id) => {
                      const on = coreBans.includes(id);
                      const isRare = CORE_RARE_IDS.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggleCoreBan(id)}
                          className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                            on
                              ? 'bg-rose-950/70 border-rose-500/70 text-rose-200 font-bold'
                              : isRare
                                ? 'bg-slate-900 border-sky-500/40 text-sky-300 hover:border-sky-400'
                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {on ? '✕ ' : '+ '}
                          {SUBSTAT_CLUSTER_NAMES[id]}
                          {isRare ? ' (레어)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">
                  현재 세이브 코어 일반·레어 밴({savedCoreCR.length}개):{' '}
                  {savedCoreCR.map((id) => SUBSTAT_CLUSTER_NAMES[id]).join(', ') || '없음'}
                </div>
              </div>
            </div>
          </div>

          {/* 6. 선택한 고정 밴의 상세 에픽 뽑기표 */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-bold text-white">선택한 고정 밴의 상세 에픽 뽑기표</h3>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleResetToSave}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
                >
                  <RotateCcw size={13} /> 세이브 밴 복원
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllPulls((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    showAllPulls
                      ? 'bg-blue-600/30 border-sky-400 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  전체 뽑기(일반/희귀) {showAllPulls ? '숨기기' : '보기'}
                </button>
                {crafts.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setCrafts(new Map())}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-950/60 hover:bg-amber-900/60 border border-amber-500/40 text-amber-300"
                  >
                    5성 만들기 초기화 ({crafts.size})
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">표시 개수:</span>
              {[50, 100, 300, 1000, 3000].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCount(c)}
                  className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                    count === c
                      ? 'bg-blue-600/30 border-sky-400 text-white'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {c}뽑
                </button>
              ))}
              <input
                type="number"
                min={10}
                max={10000}
                step={10}
                value={count}
                onChange={(e) => setCount(Math.max(10, Math.min(10000, Math.floor(Number(e.target.value) || 300))))}
                className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100"
              />
              <div className="flex-1" />
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="모듈명 검색 (예: 전술, 무한)"
                  className="bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 w-52"
                />
              </div>
            </div>

            {q && (
              <div className="text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2">
                {searchHits.length > 0 ? (
                  <>
                    <b className="text-amber-300">{search}</b> — 가장 빠른 등장:{' '}
                    <b className="text-amber-300">{searchHits[0].n}번째</b> (💎{' '}
                    {(searchHits[0].n * 20).toLocaleString('en-US')}){' '}
                    {ownedGems >= searchHits[0].n * 20 ? (
                      <span className="text-emerald-400 font-semibold">(보유 보석 충분)</span>
                    ) : (
                      <span className="text-rose-400 font-semibold">
                        (부족 {(searchHits[0].n * 20 - ownedGems).toLocaleString('en-US')})
                      </span>
                    )}{' '}
                    · 총 {searchHits.length}회 ({searchHits.slice(0, 15).map((h) => h.n).join(', ')}
                    {searchHits.length > 15 ? '…' : ''})
                  </>
                ) : (
                  <span>
                    {search} — {count}뽑 안에 없음
                  </span>
                )}
              </div>
            )}

            <div className="text-sm sm:text-base pb-3 border-b border-slate-800">
              {detailSim.epics[0] ? (
                <>
                  다음 에픽:{' '}
                  <b className={detailSim.epics[0].forcedEpic ? 'text-amber-300 text-lg' : 'text-purple-300 text-lg'}>
                    {detailSim.epics[0].n}번째
                  </b>{' '}
                  <span className="text-slate-400">
                    ({detailSim.epics[0].name} · 💎 {(detailSim.epics[0].n * 20).toLocaleString('en-US')})
                  </span>{' '}
                  · 범위 내 총 <b className="text-white">{detailSim.epics.length}개</b>
                </>
              ) : (
                <span className="text-slate-400">범위({count}뽑) 내 에픽 없음</span>
              )}
            </div>

            {/* 에픽 리스트 */}
            <div className="max-h-[480px] overflow-y-auto space-y-1 pr-1">
              {(() => {
                const occ = new Map<number, number>();
                const shownCrafted = new Set<number>();
                return detailSim.epics.map((e) => {
                  const o = (occ.get(e.idx) || 0) + 1;
                  occ.set(e.idx, o);
                  const bestR = save.owned.bestRarity.get(e.idx) || 0;
                  const rName = bestR ? RARITY_NAME[bestR] : '미보유';
                  const cnt = save.owned.counts.get(e.idx) || 0;
                  const clr = bestR ? RARITY_COLOR[bestR] : '#7f93a8';
                  const is5 = save.owned.fiveStar.has(e.idx);
                  const craftedEarlier = shownCrafted.has(e.idx) || (crafts.get(e.idx) === 0 && cnt >= 18);
                  const canCraft = !is5 && !craftedEarlier && cnt + o >= 18;
                  const checked = crafts.get(e.idx) === e.n;
                  if (canCraft && checked) shownCrafted.add(e.idx);
                  const isMatch = Boolean(q && e.name.toLowerCase().includes(q));

                  return (
                    <div
                      key={e.n}
                      className={`grid grid-cols-1 sm:grid-cols-[150px_190px_1fr] items-center gap-2 px-3 py-1.5 rounded-lg text-sm ${
                        isMatch
                          ? 'bg-amber-500/15 ring-1 ring-amber-400/50'
                          : 'bg-slate-950/40 hover:bg-slate-800/60'
                      }`}
                    >
                      <span className={`font-mono ${e.forcedEpic ? 'text-amber-300 font-bold' : 'text-slate-300'}`}>
                        {e.n} (💎 {(e.n * 20).toLocaleString('en-US')})
                      </span>
                      <span className="text-purple-300 font-semibold">
                        {e.name} <span className="text-xs text-slate-400 font-normal">{o}번째</span>
                      </span>
                      <span className="flex items-center gap-3 flex-wrap text-xs">
                        <span style={{ color: clr }}>
                          현재 : {rName} ({cnt})
                        </span>
                        {canCraft && (
                          <label className="inline-flex items-center gap-1 text-amber-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCraft(e.idx, e.n)}
                              className="accent-amber-400"
                            />
                            5성 만들기{checked ? ` · ${e.n}회 후` : ''}
                          </label>
                        )}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>

            {detailSim.firstPity && (
              <div className="text-xs font-bold text-amber-300">
                천장 확정: {detailSim.firstPity.n}번째에 에픽이 보장됩니다.
              </div>
            )}

            {/* 전체 뽑기 테이블 (최대 500개) */}
            {showAllPulls && (
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <div className="text-xs text-slate-400">
                  ※ 방어구 일반/레어 및 코어 레어가 등장하는 시점에서 밴에 따른 스텝 차이가 발생합니다. (최대 500회 표시)
                </div>
                <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-800">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="sticky top-0 bg-slate-950 text-slate-400">
                      <tr>
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">등급</th>
                        <th className="py-2 px-3">슬롯</th>
                        <th className="py-2 px-3">모듈명</th>
                        <th className="py-2 px-3">소비 스텝</th>
                        <th className="py-2 px-3">비고</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {detailSim.rows.slice(0, 500).map((r) => {
                        const shiftMark =
                          r.type === '방어구' && r.rarity === 1 && r.totalSteps < 4
                            ? '방어 일반 -1'
                            : r.type === '방어구' && r.rarity === 2 && r.totalSteps < 10
                              ? `방어 레어 -${10 - r.totalSteps}`
                              : r.type === '코어' && r.rarity === 2 && r.totalSteps < 10
                                ? `코어 레어 -${10 - r.totalSteps}`
                                : '';
                        return (
                          <tr key={r.n} className="hover:bg-slate-800/40">
                            <td className="py-1.5 px-3 font-mono text-slate-400">{r.n}</td>
                            <td className={`py-1.5 px-3 ${rColor[r.rarity]}`}>{rLabel[r.rarity]}</td>
                            <td className="py-1.5 px-3 text-slate-300">{r.type}</td>
                            <td className="py-1.5 px-3 text-white">{r.name}</td>
                            <td className="py-1.5 px-3 text-slate-300">{r.totalSteps}</td>
                            <td className="py-1.5 px-3 text-slate-400">
                              {r.forcedEpic ? '에픽 천장' : r.forcedRare ? '10연차 희귀' : ''}
                              {shiftMark ? ` ${shiftMark}` : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
