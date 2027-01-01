/**
 * 파일명: thetower/front/src/components/Modal/DatSync/useDatSyncModal.ts
 * 용도: DatSyncModal의 Google Drive 설정·.dat 복호화·dry_run 미리보기·DB 반영 상태 관리 훅
 */
import { useState, useRef, useEffect } from 'react';
import { base64ToBytes, parseDatBytes } from '../../../utils/datParser';
import { clearCachedDatSave, setCachedDatSave } from '../../../utils/datSessionCache';
import {
  mapDatBattleHistory,
  mapDatModules,
  mapDatProgress,
  mapDatTierRecords,
} from '../../../utils/datMappers';
import { syncDatReports } from '../../../api/reports';
import { saveModules } from '../../../api/modules';
import { saveProgress } from '../../../api/progress';
import {
  readGdriveConfig,
  saveGdriveConfig,
  clearGdriveConfig,
  setLastDriveSig,
  buildGdriveFetchUrl,
  isValidGdriveWebAppUrl,
  normalizeGdriveUrl,
  countModuleDiffs,
  countProgressDiffs,
  type AutoSyncTargets,
} from '../../../utils/gdriveSyncConfig';
import { useGameData } from '../../../contexts/GameDataContext';
import { useReports } from '../../../contexts/ReportContext';
import { useStatsCache } from '../../../contexts/StatsCacheContext';
import { fmtDateTime, type ParsedPreview } from './types';

export function useDatSyncModal() {
  const { progress: existingProgress, modules: existingModules, refreshData } = useGameData();
  const { refreshReports } = useReports();
  const { invalidateStatsCache } = useStatsCache();

  const [initialCfg] = useState(readGdriveConfig);
  const [gdUrl, setGdUrl] = useState<string>(initialCfg.url);
  const [gdKey, setGdKey] = useState<string>(initialCfg.key);
  const [autoEnabled, setAutoEnabled] = useState<boolean>(initialCfg.autoEnabled);
  const [autoInterval, setAutoInterval] = useState<number>(initialCfg.intervalMinutes);
  const [autoTargets, setAutoTargets] = useState<AutoSyncTargets>(initialCfg.targets);

  // 실제 저장(연동 완료)된 설정 기준으로만 "연동됨" 상태 표시
  const [isDriveConfigured, setIsDriveConfigured] = useState<boolean>(() =>
    Boolean(initialCfg.url && initialCfg.key && isValidGdriveWebAppUrl(initialCfg.url))
  );
  const [showDriveSettings, setShowDriveSettings] = useState<boolean>(
    () => !(initialCfg.url && initialCfg.key && isValidGdriveWebAppUrl(initialCfg.url))
  );
  const [showGuide, setShowGuide] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedPreview | null>(null);

  const [syncBattles, setSyncBattles] = useState(true);
  const [syncTiers, setSyncTiers] = useState(true);
  const [syncModules, setSyncModules] = useState(true);
  const [syncStones, setSyncStones] = useState(true);
  const [sliderNoteLevel, setSliderNoteLevel] = useState<number | null>(null);
  const [perRunNotes, setPerRunNotes] = useState<Record<string, string>>({});

  const autoFetchedRef = useRef(false);
  const autoPrefsMountedRef = useRef(false);
  const skipNextAutoPrefsSaveRef = useRef(false);

  // 자동 동기화 옵션 변경만 즉시 저장 (URL/비밀번호는 타이핑 중 저장·자동동기화 발화하지 않음, 연동 해제 직후 재저장 방지)
  useEffect(() => {
    if (!autoPrefsMountedRef.current) {
      autoPrefsMountedRef.current = true;
      return;
    }
    if (skipNextAutoPrefsSaveRef.current) {
      skipNextAutoPrefsSaveRef.current = false;
      return;
    }
    if (!isDriveConfigured) return;
    saveGdriveConfig({
      autoEnabled,
      intervalMinutes: autoInterval,
      targets: autoTargets,
    });
  }, [autoEnabled, autoInterval, autoTargets, isDriveConfigured]);

  useEffect(() => {
    if (autoFetchedRef.current) return;
    if (gdUrl.trim() && gdKey.trim() && isValidGdriveWebAppUrl(gdUrl)) {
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
    const cleanUrl = normalizeGdriveUrl(gdUrl);
    const cleanKey = gdKey.trim();
    if (!cleanUrl || !cleanKey) {
      setErrorMsg('Apps Script 웹앱 URL과 비밀번호(SECRET_KEY)를 모두 입력해 주세요.');
      return;
    }
    if (!isValidGdriveWebAppUrl(cleanUrl)) {
      setErrorMsg('올바른 Google Apps Script 웹앱 URL(https://script.google.com/macros/s/.../exec)을 입력해 주세요.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const fetchUrl = buildGdriveFetchUrl(cleanUrl, cleanKey, false);
      const resp = await fetch(fetchUrl, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!resp.ok) {
        throw new Error(`Google Drive 요청 실패 (HTTP ${resp.status})`);
      }
      const data = await resp.json();
      if (!data || !data.ok) {
        throw new Error(data?.error || 'Google Drive에서 .dat 파일을 불러오지 못했습니다.');
      }
      if (!data.base64) {
        throw new Error('응답에 파일 본문(base64)이 없습니다.');
      }
      // 연결 성공 시에만 URL/비밀번호를 안전하게 저장
      saveGdriveConfig({
        url: cleanUrl,
        key: cleanKey,
        autoEnabled,
        intervalMinutes: autoInterval,
        targets: autoTargets,
      });
      setIsDriveConfigured(true);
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
    skipNextAutoPrefsSaveRef.current = true;
    clearGdriveConfig();
    clearCachedDatSave();
    setIsDriveConfigured(false);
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

  const handleApplyBulkSlider = (lv: number | null) => {
    setSliderNoteLevel(lv);
    if (!preview) return;
    const insertedSet = new Set(preview.dryRunResult.inserted_dates || []);
    setPerRunNotes((prev) => {
      const next = { ...prev };
      for (const r of preview.reports) {
        if (!insertedSet.has(r.battle_date)) continue;
        if (r.is_tournament || r.notes?.startsWith('Dissonant -')) continue;
        next[r.battle_date] = lv === null ? '' : `뎀슬 ${lv}`;
      }
      return next;
    });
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

      if (syncModules) {
        await saveModules({
          inventory_json: preview.modules.inventory_json,
          equipped_json: preview.modules.equipped_json,
        });
        appliedParts.push(`모듈 ${preview.modules.ownedUniqueCount}종 반영`);
      }

      if (syncStones) {
        await saveProgress(preview.progress.progress_json);
        appliedParts.push('스톤 진행도 반영 (계획표 보존)');
      }

      invalidateStatsCache();
      await Promise.all([refreshReports(), refreshData()]);

      if (preview.driveSig) {
        setLastDriveSig(preview.driveSig);
      }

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
              progress: syncStones
                ? { ...prev.progress, consumedPlanCount: 0 }
                : prev.progress,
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

  return {
    gdUrl, setGdUrl, gdKey, setGdKey,
    autoEnabled, setAutoEnabled, autoInterval, setAutoInterval, autoTargets, setAutoTargets,
    isDriveConfigured, showDriveSettings, setShowDriveSettings, showGuide, setShowGuide,
    isLoading, isApplying, errorMsg, setErrorMsg, successMsg, preview,
    syncBattles, setSyncBattles, syncTiers, setSyncTiers, syncModules, setSyncModules, syncStones, setSyncStones,
    sliderNoteLevel, perRunNotes, setPerRunNotes,
    handleFetchFromDrive, handleDisconnectDrive, handleLocalFile, handleApplyBulkSlider, handleApplySync,
  };
}
