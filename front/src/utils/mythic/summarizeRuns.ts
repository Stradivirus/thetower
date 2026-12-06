/**
 * 파일명: thetower/front/src/utils/mythic/summarizeRuns.ts
 * 용도: 신화 토너(T23+) 전체 기록 누적 요약 통계 집계
 */
import type { MythicRunAnalysis, MythicSummaryStats } from './types';

export function summarizeMythicRuns(runs: MythicRunAnalysis[]): MythicSummaryStats {
  const totalRuns = runs.length;
  if (totalRuns === 0) {
    return {
      totalRuns: 0,
      maxWave: 0,
      avgWave: 0,
      avgKilledFleets: 0,
      topKiller: '-',
      topKillerCount: 0,
      topKillerPct: 0,
      electronRunsCount: 0,
      electronAvgWave: 0,
      nonElectronAvgWave: 0,
    };
  }

  let maxWave = 0;
  let sumWave = 0;
  let sumFleets = 0;
  const killerCounts = new Map<string, number>();

  let elecCnt = 0;
  let elecWaveSum = 0;
  let nonElecCnt = 0;
  let nonElecWaveSum = 0;

  for (const r of runs) {
    const w = r.raw.wave || 0;
    if (w > maxWave) maxWave = w;
    sumWave += w;
    sumFleets += r.killedFleets;

    const k = r.raw.killer || '미상';
    killerCounts.set(k, (killerCounts.get(k) || 0) + 1);

    if (r.reportElecDmg > 0 || r.electronHits > 0) {
      elecCnt += 1;
      elecWaveSum += w;
    } else {
      nonElecCnt += 1;
      nonElecWaveSum += w;
    }
  }

  let topKiller = '-';
  let topKillerCount = 0;
  for (const [k, c] of killerCounts.entries()) {
    if (c > topKillerCount) {
      topKiller = k;
      topKillerCount = c;
    }
  }

  return {
    totalRuns,
    maxWave,
    avgWave: sumWave / totalRuns,
    avgKilledFleets: sumFleets / totalRuns,
    topKiller,
    topKillerCount,
    topKillerPct: (topKillerCount / totalRuns) * 100,
    electronRunsCount: elecCnt,
    electronAvgWave: elecCnt > 0 ? elecWaveSum / elecCnt : 0,
    nonElectronAvgWave: nonElecCnt > 0 ? nonElecWaveSum / nonElecCnt : 0,
  };
}
