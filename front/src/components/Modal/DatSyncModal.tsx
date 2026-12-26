/**
 * 파일명: thetower/front/src/components/Modal/DatSyncModal.tsx
 * 용도: Google Drive (Apps Script) 또는 로컬 playerInfo.dat 업로드를 통해
 *       전투 기록·티어 최고 기록·모듈·스톤 데이터를 미리보기 후 원클릭 동기화하는 모달
 */
import { useState, useRef, useEffect } from 'react';
import {
  X,
  Cloud,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Swords,
  Trophy,
  Box,
  Triangle,
  ShieldCheck,
  Loader2,
  BookOpen,
  Copy,
  Check,
  Settings,
  Unlink,
  Clock,
  ArrowLeft,
  SlidersHorizontal,
} from 'lucide-react';
import useEscKey from '../../hooks/useEscKey';
import type { AutoSyncState } from '../../hooks/useAutoDatSync';
import { base64ToBytes, parseDatBytes } from '../../utils/datParser';
import { clearCachedDatSave, setCachedDatSave } from '../../utils/datSessionCache';
import {
  mapDatBattleHistory,
  mapDatModules,
  mapDatProgress,
  mapDatTierRecords,
  type MappedModulesSummary,
  type MappedProgressSummary,
} from '../../utils/datMappers';
import {
  syncDatReports,
  type DatSyncReportItem,
  type DatSyncResponse,
} from '../../api/reports';
import { saveModules } from '../../api/modules';
import { saveProgress } from '../../api/progress';
import {
  readGdriveConfig,
  saveGdriveConfig,
  clearGdriveConfig,
  setLastDriveSig,
  buildGdriveFetchUrl,
  countModuleDiffs,
  countProgressDiffs,
  type AutoSyncTargets,
} from '../../utils/gdriveSyncConfig';
import { useGameData } from '../../contexts/GameDataContext';
import { useReports } from '../../contexts/ReportContext';
import { useStatsCache } from '../../contexts/StatsCacheContext';

interface DatSyncModalProps {
  onClose: () => void;
  autoSyncState?: AutoSyncState;
}

const APPS_SCRIPT_TEMPLATE = `// Google Apps Script (script.google.com) — 최신 .dat 조회용 웹앱
const FOLDER_ID = '여기에_구글드라이브_폴더_ID_입력';
const SECRET_KEY = '여기에_본인_비밀번호_입력';

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const key = String(params.key || '');
    if (!SECRET_KEY || SECRET_KEY === '여기에_본인_비밀번호_입력') {
      return jsonOut({ ok: false, error: 'SECRET_KEY를 먼저 설정해 주세요.' });
    }
    if (key !== SECRET_KEY) {
      return jsonOut({ ok: false, error: '비밀번호(key)가 일치하지 않습니다.' });
    }
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const files = folder.getFiles();
    let latest = null, latestMs = -1;
    while (files.hasNext()) {
      const f = files.next();
      if (f.isTrashed()) continue;
      if (!f.getName().toLowerCase().endsWith('.dat')) continue;
      const ms = f.getLastUpdated().getTime();
      if (!latest || ms > latestMs) { latest = f; latestMs = ms; }
    }
    if (!latest) return jsonOut({ ok: false, error: '폴더에 .dat 파일이 없습니다.' });
    const payload = {
      ok: true,
      id: latest.getId(),
      name: latest.getName(),
      updatedMs: latestMs,
      size: latest.getSize(),
    };
    if (String(params.meta || '') !== '1') {
      payload.base64 = Utilities.base64Encode(latest.getBlob().getBytes());
    }
    return jsonOut(payload);
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

interface ParsedPreview {
  sourceName: string;
  updatedAtText: string | null;
  driveSig?: string;
  reports: DatSyncReportItem[];
  highestWaves: Record<number, number>;
  dryRunResult: DatSyncResponse;
  modules: MappedModulesSummary;
  progress: MappedProgressSummary;
  moduleDiffCount: number;
  progressDiffCount: number;
}

function fmtDateTime(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function fmtClock(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export default function DatSyncModal({ onClose, autoSyncState }: DatSyncModalProps) {
  useEscKey(onClose);

  const { progress: existingProgress, modules: existingModules, refreshData } = useGameData();
  const { refreshReports } = useReports();
  const { invalidateStatsCache } = useStatsCache();

  const initialCfg = readGdriveConfig();
  const [gdUrl, setGdUrl] = useState<string>(initialCfg.url);
  const [gdKey, setGdKey] = useState<string>(initialCfg.key);
  const [autoEnabled, setAutoEnabled] = useState<boolean>(initialCfg.autoEnabled);
  const [autoInterval, setAutoInterval] = useState<number>(initialCfg.intervalMinutes);
  const [autoTargets, setAutoTargets] = useState<AutoSyncTargets>(initialCfg.targets);

  const isDriveConfigured = Boolean(gdUrl.trim() && gdKey.trim());
  const [showDriveSettings, setShowDriveSettings] = useState<boolean>(() => !Boolean(initialCfg.url && initialCfg.key));
  const [showGuide, setShowGuide] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [preview, setPreview] = useState<ParsedPreview | null>(null);

  // 항목별 반영 체크박스
  const [syncBattles, setSyncBattles] = useState(true);
  const [syncTiers, setSyncTiers] = useState(true);
  const [syncModules, setSyncModules] = useState(true);
  const [syncStones, setSyncStones] = useState(true);
  const [sliderNoteLevel, setSliderNoteLevel] = useState<number | null>(null);
  const [perRunNotes, setPerRunNotes] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoFetchedRef = useRef(false);

  useEffect(() => {
    saveGdriveConfig({
      url: gdUrl,
      key: gdKey,
      autoEnabled,
      intervalMinutes: autoInterval,
      targets: autoTargets,
    });
  }, [gdUrl, gdKey, autoEnabled, autoInterval, autoTargets]);

  // 이미 Google Drive 연동 정보가 저장된 경우 모달 오픈 시 자동으로 최신 .dat 불러오기
  useEffect(() => {
    if (autoFetchedRef.current) return;
    if (gdUrl.trim() && gdKey.trim()) {
      autoFetchedRef.current = true;
      void handleFetchFromDrive();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const processDatBuffer = async (
    bytes: Uint8Array,
    sourceName: string,
    updatedMs?: number,
    driveSig?: string
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const parsed = await parseDatBytes(bytes);
      setCachedDatSave(sourceName, parsed);
      const reports = mapDatBattleHistory(parsed);
      const highestWaves = mapDatTierRecords(parsed);
      const modules = mapDatModules(parsed);
      const progress = mapDatProgress(parsed, existingProgress);
      const moduleDiffCount = countModuleDiffs(existingModules, modules);
      const progressDiffCount = countProgressDiffs(existingProgress, progress.progress_json);

      // 백엔드 dry_run 호출로 정확한 신규/중복(±2분 + ±24시간 시간대 보정) 건수 확인
      const dryRunResult = await syncDatReports({
        reports,
        highest_waves: highestWaves,
        dry_run: true,
      });

      setPreview({
        sourceName,
        updatedAtText: updatedMs ? fmtDateTime(updatedMs) : null,
        driveSig,
        reports,
        highestWaves,
        dryRunResult,
        modules,
        progress,
        moduleDiffCount,
        progressDiffCount,
      });

      setSyncBattles(dryRunResult.inserted_count > 0);
      setSyncTiers(dryRunResult.tier_updated_count > 0);
      setSyncModules(moduleDiffCount > 0);
      setSyncStones(progressDiffCount > 0);

      // 신규 전투 개별 메모 초기화 (토너/불협화음 자동 메모 프리필)
      const initNotes: Record<string, string> = {};
      const insertedSet = new Set(dryRunResult.inserted_dates || []);
      for (const r of reports) {
        if (insertedSet.has(r.battle_date)) {
          initNotes[r.battle_date] = r.notes || '';
        }
      }
      setPerRunNotes(initNotes);
      setSliderNoteLevel(null);
    } catch (err: any) {
      setPreview(null);
      setErrorMsg(err?.message || '파일 복호화 또는 분석 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFetchFromDrive = async () => {
    const cleanUrl = gdUrl.trim().replace(/^['"]+|['"]+$/g, '');
    const cleanKey = gdKey.trim();
    if (!cleanUrl || !cleanKey) {
      setErrorMsg('Apps Script 웹앱 URL과 비밀번호(SECRET_KEY)를 모두 입력해 주세요.');
      return;
    }
    if (!/^https?:\/\//i.test(cleanUrl)) {
      setErrorMsg('올바른 웹앱 URL(https://script.google.com/macros/s/.../exec)을 입력해 주세요.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const fetchUrl = buildGdriveFetchUrl(cleanUrl, cleanKey, false);
      const resp = await fetch(fetchUrl);
      const data = await resp.json();
      if (!data || !data.ok) {
        throw new Error(data?.error || 'Google Drive에서 .dat 파일을 불러오지 못했습니다.');
      }
      if (!data.base64) {
        throw new Error('응답에 파일 본문(base64)이 없습니다.');
      }
      const bytes = base64ToBytes(data.base64);
      const sig = `${data.id}|${data.updatedMs}|${data.size}`;
      await processDatBuffer(
        bytes,
        `${data.name || 'playerInfo.dat'} (Google Drive)`,
        Number(data.updatedMs || 0) || undefined,
        sig
      );
    } catch (err: any) {
      setErrorMsg(`Google Drive 연동 오류: ${err?.message || String(err)}`);
      setIsLoading(false);
    }
  };

  const handleDisconnectDrive = () => {
    clearGdriveConfig();
    clearCachedDatSave();
    setGdUrl('');
    setGdKey('');
    setAutoEnabled(false);
    setAutoInterval(15);
    setAutoTargets({ battles: true, tiers: true, modules: false, stones: false });
    setShowDriveSettings(true);
    setPreview(null);
    setErrorMsg(null);
    setSuccessMsg('Google Drive 연동이 해제되었습니다.');
  };

  const handleLocalFile = async (file: File) => {
    try {
      const ab = await file.arrayBuffer();
      await processDatBuffer(new Uint8Array(ab), file.name, file.lastModified);
    } catch (err: any) {
      setErrorMsg(err?.message || '로컬 파일 읽기에 실패했습니다.');
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      setErrorMsg('클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
    }
  };

  const handleApplySync = async () => {
    if (!preview) return;
    if (!syncBattles && !syncTiers && !syncModules && !syncStones) {
      setErrorMsg('반영할 항목을 하나 이상 선택해 주세요.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsApplying(true);

    try {
      const appliedParts: string[] = [];

      // 1) 전투 기록 및/또는 티어 최고 기록
      if (syncBattles || syncTiers) {
        const reportsToSend = syncBattles
          ? preview.reports.map((r) => {
              if (Object.prototype.hasOwnProperty.call(perRunNotes, r.battle_date)) {
                const edited = (perRunNotes[r.battle_date] || '').trim();
                return { ...r, notes: edited || null };
              }
              return r;
            })
          : [];
        const res = await syncDatReports({
          reports: reportsToSend,
          highest_waves: syncTiers ? preview.highestWaves : {},
          dry_run: false,
        });
        if (syncBattles) {
          appliedParts.push(`신규 전투 ${res.inserted_count}건 등록 (중복 ${res.skipped_count}건 스킵)`);
        }
        if (syncTiers) {
          appliedParts.push(`티어 최고 기록 ${res.tier_updated_count}건 갱신`);
        }
      }

      // 2) 모듈 인벤토리·장착·프리셋
      if (syncModules) {
        await saveModules({
          inventory_json: preview.modules.inventory_json,
          equipped_json: preview.modules.equipped_json,
        });
        appliedParts.push(`모듈 ${preview.modules.ownedUniqueCount}종 반영`);
      }

      // 3) 스톤 진행도 (plan_json / *_lab_* 보존 병합)
      if (syncStones) {
        await saveProgress(preview.progress.progress_json);
        appliedParts.push('스톤 진행도 반영 (계획표 보존)');
      }

      // 전역 캐시 및 컨텍스트 즉시 갱신
      invalidateStatsCache();
      await Promise.all([refreshReports(), refreshData()]);

      if (preview.driveSig) {
        setLastDriveSig(preview.driveSig);
      }

      // 반영 후 최신 상태로 dry_run 및 변경 건수 갱신
      const nextDryRun = await syncDatReports({
        reports: preview.reports,
        highest_waves: preview.highestWaves,
        dry_run: true,
      });
      setPreview((prev) =>
        prev
          ? {
              ...prev,
              dryRunResult: nextDryRun,
              moduleDiffCount: syncModules ? 0 : prev.moduleDiffCount,
              progressDiffCount: syncStones ? 0 : prev.progressDiffCount,
            }
          : null
      );
      setSyncBattles(nextDryRun.inserted_count > 0);
      setSyncTiers(nextDryRun.tier_updated_count > 0);
      if (syncModules) setSyncModules(false);
      if (syncStones) setSyncStones(false);

      setSuccessMsg(`동기화 완료: ${appliedParts.join(' · ')}`);
    } catch (err: any) {
      setErrorMsg(`저장 중 오류 발생: ${err?.message || String(err)}`);
    } finally {
      setIsApplying(false);
    }
  };

  const tzSkippedCount = preview
    ? preview.dryRunResult.skipped_items.filter((s) => s.reason === 'timezone_shift_match').length
    : 0;

  const newInsertedDateSet = new Set(preview?.dryRunResult.inserted_dates || []);
  const newReportsList = preview
    ? preview.reports
        .filter((r) => newInsertedDateSet.has(r.battle_date))
        .sort((a, b) => b.battle_date.localeCompare(a.battle_date))
    : [];
  const newDissonanceCount = newReportsList.filter((r) => r.notes?.startsWith('Dissonant -')).length;
  const newTourneyCount = newReportsList.filter((r) => r.is_tournament).length;
  const QUICK_SLIDERS = [0, 17, 18, 19, 20, 21];
  const ALL_SLIDERS = Array.from({ length: 36 }, (_, i) => i);

  const applyBulkSliderToRegularRuns = (lv: number | null) => {
    setSliderNoteLevel(lv);
    setPerRunNotes((prev) => {
      const next = { ...prev };
      for (const r of newReportsList) {
        // 토너·불협화음 자동 태그는 건드리지 않고 일반 전투만 일괄 적용
        if (r.is_tournament || r.notes?.startsWith('Dissonant -')) continue;
        next[r.battle_date] = lv === null ? '' : `뎀슬 ${lv}`;
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 bg-slate-900/95 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              {showGuide ? <BookOpen size={22} className="text-blue-400" /> : <Cloud size={22} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-white leading-tight">
                {showGuide ? 'playerInfo.dat 동기화 방법 안내' : 'playerInfo.dat 자동 동기화'}
              </h2>
              <p className="text-sm text-slate-400 mt-0.5">
                {showGuide
                  ? '로컬 파일 업로드 또는 Google Drive 원클릭 연동 설정 방법입니다.'
                  : '브라우저 내부에서만 복호화되며, Apps Script 키는 서버로 전송되지 않습니다.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold border transition-colors ${
                showGuide
                  ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-600'
                  : 'bg-slate-800 hover:bg-slate-700 text-blue-400 border-slate-700'
              }`}
            >
              {showGuide ? <ArrowLeft size={16} /> : <BookOpen size={16} />}
              <span>{showGuide ? '돌아가기' : '연동 방법'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="닫기 (ESC)"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* 본문: 연동 방법 전체 뷰 <-> 동기화 메인 뷰 전환 */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {showGuide ? (
            <div className="space-y-6 text-sm leading-relaxed text-slate-300">
              {/* 방법 1 */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 space-y-2.5">
                <div className="text-base font-bold text-white">
                  방법 1. 로컬 파일 직접 업로드 (가장 간편 · 설정 불필요)
                </div>
                <ul className="list-disc pl-5 space-y-2 text-slate-300">
                  <li>
                    안드로이드 / LDCloud / BlueStacks 경로:
                    <br />
                    <code className="inline-block mt-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-blue-300 text-xs break-all border border-slate-800">
                      /Android/data/com.TechTreeGames.TheTower/files/playerInfo.dat
                    </code>
                  </li>
                  <li>
                    해당 파일을 PC/폰으로 복사하거나 공유한 뒤, 동기화 화면의 드롭 영역에 끌어다 놓으면 최근 전투 최대 29판·티어·모듈·스톤이 한 번에 분석됩니다.
                  </li>
                </ul>
              </div>

              {/* 방법 2 */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-base font-bold text-emerald-400">
                    방법 2. Google Drive 원클릭 연동 (Apps Script · 최초 1회)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white transition-colors"
                  >
                    {copiedScript ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    {copiedScript ? '코드 복사 완료!' : 'Apps Script 코드 복사'}
                  </button>
                </div>
                <ol className="list-decimal pl-5 space-y-3 text-slate-300">
                  <li>
                    Google Drive에 <code className="text-blue-300">playerInfo.dat</code>를 올릴 폴더를 만들고, 주소창의 폴더 ID를 복사합니다.
                    <br />
                    <span className="text-slate-400">
                      (예: drive/folders/<b className="text-white font-bold">1AbCdEf...</b>)
                    </span>
                  </li>
                  <li>
                    <a
                      href="https://script.google.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline font-semibold"
                    >
                      script.google.com
                    </a>
                    에서 <b className="text-white">[새 프로젝트]</b>를 열고 위 <b className="text-white">「Apps Script 코드 복사」</b> 내용을 붙여넣은 뒤, <code className="text-emerald-300">FOLDER_ID</code>와 <code className="text-emerald-300">SECRET_KEY</code>를 본인 값으로 수정해 저장합니다.
                  </li>
                  <li>
                    우측 상단 <b className="text-white">[배포] → [새 배포] → 유형: [웹 앱]</b> 선택 후, 실행: <b className="text-white">나</b> / 액세스 권한: <b className="text-white">모든 사용자</b>로 배포하고 발급된 <code className="text-blue-300">/exec</code> URL을 복사합니다.
                  </li>
                  <li>
                    동기화 화면에 웹앱 URL과 설정한 비밀번호를 넣으면 이후부터 드라이브에 <code className="text-blue-300">playerInfo.dat</code>를 올릴 때마다 버튼 한 번으로 자동 동기화됩니다.
                  </li>
                </ol>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                >
                  <ArrowLeft size={16} />
                  동기화 화면으로 돌아가기
                </button>
              </div>
            </div>
          ) : (
            <>
            {/* 1. Google Drive (Apps Script) 연동 */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-base font-bold text-emerald-400 flex items-center gap-2">
                  <Cloud size={18} /> Google Drive 연동 (Apps Script)
                  {isDriveConfigured && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      연동됨
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {isDriveConfigured && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowDriveSettings((v) => !v)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                      >
                        <Settings size={14} />
                        {showDriveSettings ? '설정 접기' : '연동 설정'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDisconnectDrive}
                        disabled={isLoading || isApplying}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-950/60 hover:bg-red-900/70 text-red-300 border border-red-500/30 transition-colors"
                        title="저장된 Google Drive URL과 비밀번호, 자동 동기화 설정을 초기화합니다."
                      >
                        <Unlink size={14} />
                        연동 해제
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleFetchFromDrive}
                    disabled={isLoading || isApplying}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors"
                  >
                    {isLoading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    {isDriveConfigured ? '다시 불러오기' : '드라이브에서 불러오기'}
                  </button>
                </div>
              </div>

              {showDriveSettings && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={gdUrl}
                      onChange={(e) => setGdUrl(e.target.value)}
                      placeholder="Apps Script 웹앱 URL (https://script.google.com/macros/s/.../exec)"
                      className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="password"
                      value={gdKey}
                      onChange={(e) => setGdKey(e.target.value)}
                      placeholder="비밀번호 (SECRET_KEY)"
                      className="bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <p className="text-xs text-slate-400">
                    입력한 URL과 비밀번호는 브라우저에만 저장되며, 다음부터 모달을 열면 자동으로 최신 <code>.dat</code>를 불러옵니다.
                  </p>
                </>
              )}

              {/* 자동 동기화 설정 (연동 시 노출) */}
              {isDriveConfigured && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-100 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoEnabled}
                        onChange={(e) => setAutoEnabled(e.target.checked)}
                        className="w-4 h-4 accent-emerald-500"
                      />
                      <Clock size={15} className="text-emerald-400" />
                      <span>페이지 첫 접속 시 자동 동기화</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <select
                        value={autoInterval}
                        onChange={(e) => setAutoInterval(Number(e.target.value))}
                        disabled={!autoEnabled}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-40 focus:outline-none focus:border-emerald-500"
                      >
                        <option value={5}>열린 동안 5분마다</option>
                        <option value={15}>열린 동안 15분마다</option>
                        <option value={30}>열린 동안 30분마다</option>
                        <option value={60}>열린 동안 60분마다</option>
                      </select>
                    </div>
                  </div>
                  <p className="pl-6 text-sm text-white leading-relaxed">
                    ※ 사이트에 접속할 때 1회 자동 확인하며, 브라우저 탭이 열려 있는 동안만 설정 주기마다 추가 확인합니다.
                    <br />
                    (페이지를 닫으면 동작하지 않음)
                  </p>

                  {autoEnabled && (
                    <div className="flex items-center justify-between gap-2 flex-wrap pl-6 pt-1 text-sm text-slate-200">
                      <div className="flex items-center gap-4 flex-wrap">
                        <span className="text-slate-400 text-xs font-semibold">자동 반영 항목:</span>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={autoTargets.battles}
                            onChange={(e) => setAutoTargets((prev) => ({ ...prev, battles: e.target.checked }))}
                            className="w-4 h-4 accent-blue-500"
                          />
                          전투 기록
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={autoTargets.tiers}
                            onChange={(e) => setAutoTargets((prev) => ({ ...prev, tiers: e.target.checked }))}
                            className="w-4 h-4 accent-yellow-500"
                          />
                          티어 기록
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={autoTargets.modules}
                            onChange={(e) => setAutoTargets((prev) => ({ ...prev, modules: e.target.checked }))}
                            className="w-4 h-4 accent-amber-500"
                          />
                          모듈
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={autoTargets.stones}
                            onChange={(e) => setAutoTargets((prev) => ({ ...prev, stones: e.target.checked }))}
                            className="w-4 h-4 accent-green-500"
                          />
                          스톤
                        </label>
                      </div>
                      {autoSyncState?.lastCheckedAt && (
                        <span className="text-xs text-slate-400 font-mono">
                          마지막 확인 {fmtClock(autoSyncState.lastCheckedAt)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {isLoading && !preview && (
                <div className="flex items-center gap-2 text-sm text-emerald-300 pt-1">
                  <Loader2 size={16} className="animate-spin" />
                  <span>Google Drive에서 최신 <code>playerInfo.dat</code>를 불러와 분석하는 중...</span>
                </div>
              )}
            </div>

            {/* 2. 로컬 .dat 파일 직접 업로드 */}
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
                const file = e.dataTransfer.files?.[0];
                if (file) void handleLocalFile(file);
              }}
              className={`cursor-pointer border-2 border-dashed rounded-xl p-5 text-center transition-all ${
                isDragging
                  ? 'border-blue-400 bg-blue-500/10'
                  : 'border-slate-700 bg-slate-950/40 hover:border-slate-500 hover:bg-slate-900/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".dat,*/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleLocalFile(file);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center justify-center gap-2 text-base font-semibold text-slate-100">
                <Upload size={18} className="text-blue-400" />
                또는 로컬 <code>playerInfo.dat</code> 파일 드래그 & 드롭 / 선택
              </div>
              <p className="text-xs text-slate-400 mt-1.5">
                Apps Script 설정 없이도 일반 유저 누구나 파일 업로드만으로 바로 동기화할 수 있습니다.
              </p>
            </div>

            {/* 오류 / 완료 배너 */}
            {errorMsg && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/40 text-red-300 text-sm">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-sm">
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* 3. 동기화 미리보기 & 선택 반영 */}
            {preview && (
              <div className="bg-slate-950/70 border border-slate-700/80 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-800">
                  <div className="text-base font-bold text-white">
                    동기화 미리보기 · <span className="text-blue-400">{preview.sourceName}</span>
                  </div>
                  {preview.updatedAtText && (
                    <span className="text-xs font-mono text-slate-400">
                      수정 시각: {preview.updatedAtText}
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {/* 전투 기록 */}
                  <div className="p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 space-y-2.5">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncBattles}
                        onChange={(e) => setSyncBattles(e.target.checked)}
                        className="mt-1 w-4 h-4 accent-blue-500"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                            <Swords size={16} className="text-blue-400" /> 전투 기록 (battleHistory)
                          </span>
                          <span className="text-sm font-mono">
                            <b className="text-emerald-400">신규 {preview.dryRunResult.inserted_count}건</b>
                            <span className="text-slate-400"> / 중복 스킵 {preview.dryRunResult.skipped_count}건</span>
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1.5">
                          최근 {preview.reports.length}판 분석 · 불협화음·토너 자동 메모 · ±2분 및 시간대 차이(±24시간) 중복 차단
                          {tzSkippedCount > 0 && (
                            <span className="text-amber-400"> · 시간대 차이 중복 {tzSkippedCount}건 감지</span>
                          )}
                          {(newDissonanceCount > 0 || newTourneyCount > 0) && (
                            <span className="text-purple-300">
                              {' '}· 신규 중 {newDissonanceCount > 0 ? `불협화음 ${newDissonanceCount}건` : ''}
                              {newDissonanceCount > 0 && newTourneyCount > 0 ? ' / ' : ''}
                              {newTourneyCount > 0 ? `토너 ${newTourneyCount}건` : ''} 자동 태그
                            </span>
                          )}
                        </p>
                      </div>
                    </label>

                    {/* 방식 B: 신규 일반 전투 일괄 뎀슬 선택 + 판별 개별 메모 리스트 */}
                    {syncBattles && preview.dryRunResult.inserted_count > 0 && (
                      <div className="pl-7 pt-2.5 border-t border-slate-800/80 space-y-2.5 text-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold shrink-0">
                            <SlidersHorizontal size={13} /> 일반 전투 일괄 뎀슬:
                          </span>
                          <button
                            type="button"
                            onClick={() => applyBulkSliderToRegularRuns(null)}
                            className={`px-2 py-1 rounded-md border font-semibold transition-colors ${
                              sliderNoteLevel === null
                                ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            비움 (상속)
                          </button>
                          {QUICK_SLIDERS.map((lv) => (
                            <button
                              key={lv}
                              type="button"
                              onClick={() => applyBulkSliderToRegularRuns(lv)}
                              className={`px-2 py-1 rounded-md border font-mono font-semibold transition-colors ${
                                sliderNoteLevel === lv
                                  ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-emerald-500/40'
                              }`}
                            >
                              {lv}
                            </button>
                          ))}
                          <select
                            value={sliderNoteLevel === null ? '' : String(sliderNoteLevel)}
                            onChange={(e) => applyBulkSliderToRegularRuns(e.target.value === '' ? null : Number(e.target.value))}
                            className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                            title="0~35 전체 뎀슬 선택"
                          >
                            <option value="">전체 (0~35)</option>
                            {ALL_SLIDERS.map((lv) => (
                              <option key={lv} value={lv}>
                                뎀슬 {lv}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* 신규 전투 판별 개별 메모 입력 */}
                        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                          {newReportsList.map((r) => {
                            const shortDate = r.battle_date.slice(5, 16).replace('T', ' ');
                            const noteVal = perRunNotes[r.battle_date] ?? '';
                            return (
                              <div
                                key={r.battle_date}
                                className="flex items-center gap-2 bg-slate-950/70 border border-slate-800/90 rounded-lg px-2.5 py-1.5"
                              >
                                <span className="font-mono text-[11px] text-slate-400 shrink-0 w-[86px]">
                                  {shortDate}
                                </span>
                                <span className="text-[11px] font-bold text-cyan-300 shrink-0 w-[76px]">
                                  T{r.tier} W{r.wave}
                                </span>
                                <input
                                  type="text"
                                  value={noteVal}
                                  onChange={(e) =>
                                    setPerRunNotes((prev) => ({
                                      ...prev,
                                      [r.battle_date]: e.target.value,
                                    }))
                                  }
                                  placeholder="메모 비움 (기존 뎀슬 상속)"
                                  className="flex-1 min-w-0 bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                                />
                                <div className="hidden sm:flex items-center gap-1 shrink-0">
                                  {[0, 19, 20].map((lv) => (
                                    <button
                                      key={lv}
                                      type="button"
                                      onClick={() =>
                                        setPerRunNotes((prev) => ({
                                          ...prev,
                                          [r.battle_date]: `뎀슬 ${lv}`,
                                        }))
                                      }
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border transition-colors ${
                                        noteVal === `뎀슬 ${lv}`
                                          ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-emerald-300'
                                      }`}
                                      title={`이 판에 '뎀슬 ${lv}' 입력`}
                                    >
                                      {lv}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 티어 최고 기록 */}
                  <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncTiers}
                      onChange={(e) => setSyncTiers(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-yellow-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                          <Trophy size={16} className="text-yellow-400" /> 티어 최고 기록
                        </span>
                        <span className="text-sm font-mono text-yellow-300 font-semibold">
                          서버 갱신 {preview.dryRunResult.tier_updated_count}개 티어
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5">
                        세이브 내 {Object.keys(preview.highestWaves).length}개 티어 최고 웨이브 확인
                      </p>
                    </div>
                  </label>

                  {/* 모듈 관리 */}
                  <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncModules}
                      onChange={(e) => setSyncModules(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-amber-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                          <Box size={16} className="text-amber-400" /> 모듈 인벤토리 · 장착 · 프리셋
                        </span>
                        <span className="text-sm font-mono">
                          {preview.moduleDiffCount > 0 ? (
                            <span className="text-amber-300 font-bold">
                              변경 {preview.moduleDiffCount}건 · {preview.modules.ownedUniqueCount}종 ({preview.modules.totalInstancesCount}개)
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              최신 상태 (변경 없음) · {preview.modules.ownedUniqueCount}종
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5">
                        장착 {preview.modules.equippedCount}슬롯 · 프리셋 {preview.modules.presetsCount}개 · 서브옵션 전체 자동 매핑
                      </p>
                    </div>
                  </label>

                  {/* 스톤 계산기 */}
                  <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncStones}
                      onChange={(e) => setSyncStones(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-green-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-base font-bold text-slate-100 flex items-center gap-2">
                          <Triangle size={16} className="text-green-400" /> 스톤 진행도 (UW · 카드 · 보조모듈)
                        </span>
                        <span className="text-sm font-mono">
                          {preview.progressDiffCount > 0 ? (
                            <span className="text-green-300 font-bold">
                              변경 {preview.progressDiffCount}건 · UW {preview.progress.unlockedUwCount} · UW+ {preview.progress.unlockedPlusCount} · 카드 {preview.progress.cardMasteryCount}
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              최신 상태 (변경 없음) · UW {preview.progress.unlockedUwCount} · 카드 {preview.progress.cardMasteryCount}
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-2 flex-wrap">
                        <span>보조 모듈 {preview.progress.unlockedAssistCount}/4 슬롯 반영</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                          <ShieldCheck size={12} />
                          스톤 계획표({preview.progress.preservedPlanCount}건) 및 연구 토글 보존
                        </span>
                      </p>
                    </div>
                  </label>
                </div>

                {/* 적용 버튼 */}
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                  >
                    닫기
                  </button>
                  <button
                    type="button"
                    onClick={handleApplySync}
                    disabled={isApplying || (!syncBattles && !syncTiers && !syncModules && !syncStones)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white shadow-lg shadow-blue-600/20 transition-all"
                  >
                    {isApplying ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    선택 항목 DB에 반영
                  </button>
                </div>
              </div>
            )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
