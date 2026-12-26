/**
 * 파일명: thetower/front/src/utils/modulePull/pathFinder.ts
 * 용도: 방어구(5패턴) × 코어(3패턴) 밴 전환 BFS 최단 에픽 경로 탐색 및 연속 체인 탐색기
 */
import {
  MODULE_NAME_BY_INDEX,
  type EpicPathResult,
  type OwnedModulesInfo,
  type PathFinderOptions,
  type PullRow,
  type RngState,
  type ScheduleSegment,
} from './constants';
import { moduleType } from './helpers';
import {
  buildBands,
  nextState,
  pickMod,
  simulateWithSchedule,
} from './simulator';

function stepDeltaFor(type: string, rar: number, armorPat: number, coreMode: number): number {
  if (rar === 4) return 14;
  if (rar === 1) return type === '방어구' && (armorPat === 3 || armorPat === 4) ? 3 : 4;
  if (type === '방어구') return armorPat === 0 ? 10 : armorPat === 1 || armorPat === 3 ? 9 : 8;
  if (type === '코어') return coreMode === 0 ? 10 : coreMode === 6 ? 9 : 8;
  return 10;
}

function pullSwitchEarlier(rows: PullRow[], schedule: ScheduleSegment[], unit: number): ScheduleSegment[] {
  if (schedule.length <= 1 || unit === 10) return schedule;
  const out = schedule.map((s) => ({ ...s }));
  for (let k = 1; k < out.length; k++) {
    const prev = out[k - 1];
    const cur = out[k];
    let p = cur.fromPull;
    while (p - 1 > prev.fromPull) {
      const r = rows[p - 2];
      const dOld = stepDeltaFor(r.type, r.rarity, prev.armorPat, prev.coreMode);
      const dNew = stepDeltaFor(r.type, r.rarity, cur.armorPat, cur.coreMode);
      if (dOld !== dNew) break;
      p--;
    }
    cur.fromPull = p;
  }
  return out;
}

export function findFastestEpicPaths(
  data: Record<string, any>,
  ownedInfo: OwnedModulesInfo,
  opts: PathFinderOptions = {}
): EpicPathResult[] {
  const {
    target = 'non5',
    maxSwitches = 2,
    unit = 1,
    allowCore = false,
    maxPulls = 150,
    savedArmorPat = 0,
    savedCoreMode = 0,
    savedCoreBanIds = [],
    startArmorPat = null,
    startCoreMode = null,
    startState = null,
    startEpicPity = null,
    startRarePity = null,
  } = opts;

  const prefArmorPat = startArmorPat ?? savedArmorPat;
  const prefCoreMode = startCoreMode ?? savedCoreMode;
  const baseSt = startState || data.moduleRandom;
  const MAX_STREAM = maxPulls * 14 + 32;
  const stream = new Uint32Array(MAX_STREAM);
  {
    const st: RngState = {
      s0: Number(baseSt.s0) >>> 0,
      s1: Number(baseSt.s1) >>> 0,
      s2: Number(baseSt.s2) >>> 0,
      s3: Number(baseSt.s3) >>> 0,
    };
    for (let i = 0; i < MAX_STREAM; i++) stream[i] = nextState(st);
  }
  const bands = buildBands(ownedInfo.fiveStar);
  const coreChoices = allowCore ? [0, 6, 7] : [prefCoreMode];
  const armorChoices = [0, 1, 2, 3, 4];
  const startEp = Math.max(0, Math.floor(Number(startEpicPity ?? data.modulePity ?? 0)));
  const startRp = Math.max(0, Math.floor(Number(startRarePity ?? data.moduleRarePity ?? 0)));

  const isTargetEpic = (rar: number, idx: number) => {
    if (rar !== 4) return false;
    if (target === 'any') return true;
    if (target === 'non5') return !ownedInfo.fiveStar.has(idx);
    return idx === Number(target);
  };

  const bestBySw = new Map<number, any>();
  let frontier = new Map<string, any>();

  for (const ap of armorChoices) {
    for (const cm of coreChoices) {
      const preSw = ap === prefArmorPat && cm === prefCoreMode ? 0 : 1;
      frontier.set(`0,${startEp},${startRp},${ap},${cm}`, {
        sw: 0,
        preSw,
        segs: [{ fromPull: 1, armorPat: ap, coreMode: cm }],
      });
    }
  }

  const unlimited = maxSwitches >= 99;

  for (let pull = 1; pull <= maxPulls; pull++) {
    const nextFrontier = new Map<string, any>();
    const canSwitchHere = pull > 1 && (unit === 1 || (pull - 1) % 10 === 0);

    for (const [key, stObj] of frontier) {
      const parts = key.split(',');
      const pos = Number(parts[0]);
      const ep = Number(parts[1]);
      const rp = Number(parts[2]);
      const curAp = Number(parts[3]);
      const curCm = Number(parts[4]);

      const forcedEpic = ep + 1 >= 150;
      const forcedRare = !forcedEpic && rp + 1 >= 10;
      let rar: number;
      const rr = ((stream[pos] & 0x7fffff) / 8388608) * 100;
      if (forcedEpic) rar = 4;
      else if (forcedRare) rar = 2;
      else rar = rr < 2.5 ? 4 : rr < 31.5 ? 2 : 1;
      const mr = ((stream[pos + 1] & 0x7fffff) / 8388608) * 100;
      const idx = pickMod(bands, rar, mr);
      const type = moduleType(idx);

      if (isTargetEpic(rar, idx)) {
        const swBucket = unlimited ? Math.min(stObj.sw, 99) : stObj.sw;
        const prevBest = bestBySw.get(swBucket);
        if (!prevBest || pull < prevBest.pull || (pull === prevBest.pull && stObj.preSw < prevBest.preSw)) {
          bestBySw.set(swBucket, { pull, idx, forcedEpic, sw: stObj.sw, preSw: stObj.preSw, segs: stObj.segs });
        }
        continue;
      }

      if (pull === maxPulls) continue;

      const nep = rar === 4 ? 0 : ep + 1;
      const nrp = rar === 2 ? 0 : rp + 1;

      const tryNext = (ap: number, cm: number, changed: boolean) => {
        const nsw = stObj.sw + (changed ? 1 : 0);
        if (!unlimited && nsw > maxSwitches) return;
        const d = stepDeltaFor(type, rar, ap, cm);
        const npos = pos + d;
        const nkey = unlimited ? `${npos},${nep},${nrp}` : `${npos},${nep},${nrp},${ap},${cm},${nsw}`;
        const prev = nextFrontier.get(nkey);
        if (!prev || nsw < prev.sw || (nsw === prev.sw && stObj.preSw < prev.preSw)) {
          const nsegs = changed ? [...stObj.segs, { fromPull: pull, armorPat: ap, coreMode: cm }] : stObj.segs;
          nextFrontier.set(nkey, { sw: nsw, preSw: stObj.preSw, segs: nsegs, ap, cm });
        }
      };

      tryNext(curAp, curCm, false);

      const banAffectsThisPull =
        (type === '방어구' && (rar === 1 || rar === 2)) || (allowCore && type === '코어' && rar === 2);
      if (canSwitchHere && (unlimited || stObj.sw < maxSwitches)) {
        if (unit === 10 || banAffectsThisPull) {
          const curDelta = stepDeltaFor(type, rar, curAp, curCm);
          const seenDeltas = new Set<number>([curDelta]);
          for (const ap of armorChoices) {
            for (const cm of coreChoices) {
              if (ap === curAp && cm === curCm) continue;
              const d = stepDeltaFor(type, rar, ap, cm);
              if (unit === 1 && seenDeltas.has(d)) continue;
              seenDeltas.add(d);
              tryNext(ap, cm, true);
            }
          }
        }
      }
    }

    if (unlimited) {
      const packed = new Map<string, any>();
      for (const [k, v] of nextFrontier) packed.set(`${k},${v.ap},${v.cm}`, v);
      frontier = packed;
    } else {
      frontier = nextFrontier;
    }

    if (bestBySw.has(0)) {
      const zero = bestBySw.get(0);
      if (zero && zero.pull === pull) break;
    }
    if (unlimited && bestBySw.size > 0) break;
  }

  const allFound = [...bestBySw.values()].sort(
    (a, b) => a.sw - b.sw || a.pull - b.pull || a.preSw - b.preSw
  );
  const pareto: EpicPathResult[] = [];
  let bestPullSoFar = Infinity;
  for (const item of allFound) {
    if (item.pull < bestPullSoFar) {
      bestPullSoFar = item.pull;
      const rawSim = simulateWithSchedule(
        data, ownedInfo, item.pull, item.segs, savedCoreMode, savedCoreBanIds, baseSt, startEp, startRp
      );
      const compactSched = pullSwitchEarlier(rawSim.rows, item.segs, unit);
      const verSim = simulateWithSchedule(
        data, ownedInfo, item.pull, compactSched, savedCoreMode, savedCoreBanIds, baseSt, startEp, startRp
      );
      const last = verSim.rows[verSim.rows.length - 1];
      if (last && last.rarity === 4 && last.idx === item.idx) {
        pareto.push({
          pull: item.pull,
          idx: item.idx,
          name: MODULE_NAME_BY_INDEX[item.idx] || `#${item.idx}`,
          forcedEpic: last.forcedEpic,
          switches: compactSched.length - 1,
          preSw: compactSched[0].armorPat === prefArmorPat && compactSched[0].coreMode === prefCoreMode ? 0 : 1,
          schedule: compactSched,
          rows: verSim.rows,
          finalState: verSim.finalState,
          finalEpicPity: verSim.finalEpicPity,
          finalRarePity: verSim.finalRarePity,
        });
      }
    }
  }
  return pareto.sort((a, b) => a.pull - b.pull || a.switches - b.switches);
}

export function findFastestEpicChain(
  data: Record<string, any>,
  ownedInfo: OwnedModulesInfo,
  opts: PathFinderOptions = {}
): EpicPathResult[] {
  const chainCount = Math.max(1, Math.min(10, Number(opts.chainCount || 1)));
  const chain: EpicPathResult[] = [];
  let curState: RngState = data.moduleRandom;
  let curEp = Math.max(0, Math.floor(Number(data.modulePity || 0)));
  let curRp = Math.max(0, Math.floor(Number(data.moduleRarePity || 0)));
  let curArmor = opts.savedArmorPat ?? 0;
  let curCore = opts.savedCoreMode ?? 0;
  let cumPulls = 0;

  for (let step = 1; step <= chainCount; step++) {
    const paths = findFastestEpicPaths(data, ownedInfo, {
      ...opts,
      startArmorPat: curArmor,
      startCoreMode: curCore,
      startState: curState,
      startEpicPity: curEp,
      startRarePity: curRp,
    });
    if (!paths.length) break;
    const best = paths[0];
    cumPulls += best.pull;
    chain.push({ step, cumPulls, cumGems: cumPulls * 20, ...best });
    curState = best.finalState;
    curEp = best.finalEpicPity;
    curRp = best.finalRarePity;
    const lastSeg = best.schedule[best.schedule.length - 1];
    curArmor = lastSeg.armorPat;
    curCore = lastSeg.coreMode;
  }
  return chain;
}

export function formatRangeGuide(fromPull: number, toPull: number, unit: number): string {
  const cnt = toPull - fromPull + 1;
  const gems = cnt * 20;
  if (unit === 10 || (cnt >= 10 && cnt % 10 === 0)) {
    return `${fromPull}~${toPull}뽑 (10연차 ${cnt / 10}회 · 💎${gems.toLocaleString('en-US')})`;
  }
  if (cnt > 10) {
    const tens = Math.floor(cnt / 10);
    const ones = cnt % 10;
    return `${fromPull}~${toPull}뽑 (10연차 ${tens}회+단뽑 ${ones}회 · 💎${gems.toLocaleString('en-US')})`;
  }
  return `${fromPull}~${toPull}뽑 (단뽑 ${cnt}회 · 💎${gems.toLocaleString('en-US')})`;
}
