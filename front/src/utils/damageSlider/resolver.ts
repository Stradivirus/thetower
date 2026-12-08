/**
 * 파일명: thetower/front/src/utils/damageSlider/resolver.ts
 * 용도: 뎀슬 메모 파싱, 티어별 시간순 자동 유지(Carry-Forward), 동일 스펙 구간 분리 및 웨이브 보정 기울기 추정
 */
import type { GtPlusAnalysisItem } from '../../types/report';
import { normalizeTierLabel } from '../gtPlusAnalysis';
import type { DamageSliderRunMetrics, ResolvedSliderInfo } from './types';

export function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function meanOrNull(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!valid.length) return null;
  return mean(valid);
}

/**
 * 메모 문자열에서 뎀슬 값(0~35)을 추출합니다.
 * 예: "뎀슬 19", "뎀슬19", "뎀슬 -19", "DS 18", "SL 20", "Damage Slider 15"
 */
export function parseDamageSliderFromNotes(notes?: string | null): number | null {
  if (!notes) return null;
  const text = notes.trim();
  if (!text) return null;

  const krMatch = text.match(/뎀슬\s*[-:]?\s*(\d{1,2})/);
  if (krMatch) {
    const val = parseInt(krMatch[1], 10);
    if (val >= 0 && val <= 35) return val;
  }

  const enMatch = text.match(/\b(?:damage\s*slider|ds|sl)\s*[-:]?\s*(\d{1,2})\b/i);
  if (enMatch) {
    const val = parseInt(enMatch[1], 10);
    if (val >= 0 && val <= 35) return val;
  }

  return null;
}

/**
 * 전체 전투 기록(필터링 전)을 티어별 시간순(과거 -> 최신)으로 순회하여
 * 미기록 판에 직전 입력된 뎀슬 값을 자동 상속(Carry-Forward)합니다.
 */
export function buildCarryForwardSliderMap(
  allItems: GtPlusAnalysisItem[]
): Map<string, ResolvedSliderInfo> {
  const result = new Map<string, ResolvedSliderInfo>();

  const byTier = new Map<string, GtPlusAnalysisItem[]>();
  for (const item of allItems) {
    if (item.is_tournament) continue;
    const tierKey = normalizeTierLabel(item.tier);
    const list = byTier.get(tierKey) || [];
    list.push(item);
    byTier.set(tierKey, list);
  }

  for (const list of byTier.values()) {
    const asc = [...list].sort(
      (a, b) => new Date(a.battle_date).getTime() - new Date(b.battle_date).getTime()
    );
    let lastSlider: number | null = null;
    for (const item of asc) {
      const explicit = parseDamageSliderFromNotes(item.notes);
      if (explicit !== null) {
        lastSlider = explicit;
        result.set(item.battle_date, { slider: explicit, source: 'explicit' });
      } else if (lastSlider !== null) {
        result.set(item.battle_date, { slider: lastSlider, source: 'inherited' });
      } else {
        result.set(item.battle_date, { slider: null, source: 'unassigned' });
      }
    }
  }

  return result;
}

/**
 * 최신 판 기준으로 코인 배율(cpwPerWave) 및 골타플 비율(gcToGtRatio)이
 * 유사한 최근 동일 스펙 구간만 자동 분리합니다.
 */
export function extractCurrentSpecEpoch(
  runsNewestFirst: DamageSliderRunMetrics[]
): DamageSliderRunMetrics[] {
  if (runsNewestFirst.length <= 2) return runsNewestFirst;

  const head = runsNewestFirst.slice(0, Math.min(3, runsNewestFirst.length));
  const headCpw = head
    .map((r) => r.cpwPerWave)
    .filter((v): v is number => v !== null && v > 0);
  const headGcGt = head
    .map((r) => r.gtRun.gcToGtRatio)
    .filter((v) => v > 0);

  const refCpw = headCpw.length ? mean(headCpw) : null;
  const refGcGt = headGcGt.length ? mean(headGcGt) : null;

  const epoch: DamageSliderRunMetrics[] = [];
  for (const run of runsNewestFirst) {
    let broken = false;

    if (refCpw !== null && run.cpwPerWave !== null && run.cpwPerWave > 0) {
      const ratio = run.cpwPerWave / refCpw;
      if (ratio < 0.85 || ratio > 1.15) broken = true;
    }

    if (refGcGt !== null && run.gtRun.gcToGtRatio > 0) {
      const ratio = run.gtRun.gcToGtRatio / refGcGt;
      if (ratio < 0.85 || ratio > 1.15) broken = true;
    }

    if (broken && epoch.length >= 2) {
      break;
    }
    epoch.push(run);
  }

  return epoch;
}

/**
 * 필터링된 판들로부터 웨이브당 NoSkp CPH 기울기(선형 회귀)를 추정합니다.
 */
export function estimateWaveSlope(runs: DamageSliderRunMetrics[]): number {
  const valid = runs.filter((r) => r.noSkipCph > 0 && r.gtRun.raw.wave > 0);
  if (valid.length < 4) return 0;

  const avgW = mean(valid.map((r) => r.gtRun.raw.wave));
  const avgY = mean(valid.map((r) => r.noSkipCph));

  let cov = 0;
  let varW = 0;
  for (const r of valid) {
    const dw = r.gtRun.raw.wave - avgW;
    cov += dw * (r.noSkipCph - avgY);
    varW += dw * dw;
  }
  if (varW < 10000) return 0;

  const rawSlope = cov / varW;
  const maxSlope = (avgY * 0.04) / 100;
  return Math.max(0, Math.min(rawSlope, maxSlope));
}
