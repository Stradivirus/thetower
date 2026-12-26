/**
 * 파일명: thetower/front/src/components/Modal/DatSync/types.ts
 * 용도: DatSyncModal 하위 컴포넌트 공용 타입 및 시각 포맷 헬퍼
 */
import type { DatSyncReportItem, DatSyncResponse } from '../../../api/reports';
import type { MappedModulesSummary, MappedProgressSummary } from '../../../utils/datMappers';

export interface ParsedPreview {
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

export function fmtDateTime(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function fmtClock(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
