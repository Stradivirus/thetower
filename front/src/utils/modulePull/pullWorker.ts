/**
 * 파일명: thetower/front/src/utils/modulePull/pullWorker.ts
 * 용도: 모듈뽑 BFS 최단 경로 탐색 및 15개 밴 매트릭스 시뮬레이션을 백그라운드 스레드에서 실행하는 Web Worker
 */
import {
  ARMOR_PATTERNS,
  CORE_MODES,
  type ArmorPattern,
  type CoreMode,
  type EpicPathResult,
  type OwnedModulesInfo,
  type PathFinderOptions,
  type PullRow,
} from './constants';
import { findFastestEpicChain, findFastestEpicPaths } from './pathFinder';
import { simulatePulls } from './simulator';

export interface CompactPullSaveData {
  moduleRandom: { s0: number; s1: number; s2: number; s3: number };
  modulePity?: number;
  moduleRarePity?: number;
  ultimateWeaponLevel?: unknown[];
  cannonSubstatBans?: unknown;
  generatorSubstatBans?: unknown;
}

export type PullWorkerRequest =
  | {
      type: 'pathFinder';
      reqId: number;
      data: CompactPullSaveData;
      owned: OwnedModulesInfo;
      chainCount: number;
      baseOpts: PathFinderOptions;
    }
  | {
      type: 'matrix';
      reqId: number;
      data: CompactPullSaveData;
      owned: OwnedModulesInfo;
      simCount: number;
      pfTarget: string;
      savedCoreMode: number;
      savedCoreBanIds: number[];
    };

export interface WorkerMatrixCell {
  ap: ArmorPattern;
  cm: CoreMode;
  epicsCount: number;
  firstMatch: PullRow | null;
  firstAny: PullRow | null;
  firstN: number;
}

export type PullWorkerResponse =
  | {
      type: 'pathFinder';
      reqId: number;
      items: EpicPathResult[];
      ms: number;
    }
  | {
      type: 'matrix';
      reqId: number;
      rows: WorkerMatrixCell[][];
      minFirst: number;
      simCount: number;
    }
  | {
      type: 'error';
      task: 'pathFinder' | 'matrix';
      reqId: number;
      message: string;
    };

self.onmessage = (event: MessageEvent<PullWorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'pathFinder') {
      const t0 = performance.now();
      const items =
        msg.chainCount > 1
          ? findFastestEpicChain(msg.data, msg.owned, { ...msg.baseOpts, chainCount: msg.chainCount })
          : findFastestEpicPaths(msg.data, msg.owned, msg.baseOpts);
      const res: PullWorkerResponse = {
        type: 'pathFinder',
        reqId: msg.reqId,
        items,
        ms: Math.round(performance.now() - t0),
      };
      self.postMessage(res);
      return;
    }

    if (msg.type === 'matrix') {
      const matchTarget = (idx: number) => {
        if (msg.pfTarget === 'any') return true;
        if (msg.pfTarget === 'non5') return !msg.owned.fiveStar.has(idx);
        return idx === Number(msg.pfTarget);
      };
      const getCoreBanIds = (mode: number) => {
        if (mode === msg.savedCoreMode) return msg.savedCoreBanIds;
        return (CORE_MODES.find((m) => m.id === mode) || CORE_MODES[0]).sample;
      };

      let minFirst = Infinity;
      const rows: WorkerMatrixCell[][] = ARMOR_PATTERNS.map((ap) =>
        CORE_MODES.map((cm) => {
          const sim = simulatePulls(msg.data, msg.owned, msg.simCount, ap.sample, getCoreBanIds(cm.id));
          const epics = sim.rows.filter((r) => r.rarity === 4);
          const firstMatch = epics.find((e) => matchTarget(e.idx)) || null;
          const firstAny = epics[0] || null;
          const firstN = firstMatch ? firstMatch.n : Infinity;
          if (firstN < minFirst) minFirst = firstN;
          return { ap, cm, epicsCount: epics.length, firstMatch, firstAny, firstN };
        })
      );
      const res: PullWorkerResponse = {
        type: 'matrix',
        reqId: msg.reqId,
        rows,
        minFirst,
        simCount: msg.simCount,
      };
      self.postMessage(res);
    }
  } catch (err) {
    const res: PullWorkerResponse = {
      type: 'error',
      task: msg.type,
      reqId: msg.reqId,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(res);
  }
};
