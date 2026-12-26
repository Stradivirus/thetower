/**
 * 파일명: thetower/front/src/components/Modules/PullPredictor/types.ts
 * 용도: 모듈뽑 예측 하위 컴포넌트 공용 타입 및 표시 상수
 */
import type {
  ArmorPattern,
  CoreMode,
  OwnedModulesInfo,
  PullRow,
} from '../../../utils/modulePullEngine';

export interface LoadedSave {
  fileName: string;
  data: Record<string, any>;
  owned: OwnedModulesInfo;
  savedArmorPattern: number;
  savedArmorBanIds: number[];
  savedCoreMode: number;
  savedCoreBanIds: number[];
}

export interface MatrixCell {
  ap: ArmorPattern;
  cm: CoreMode;
  epicsCount: number;
  firstMatch: PullRow | null;
  firstAny: PullRow | null;
  firstN: number;
}

export interface MatrixData {
  rows: MatrixCell[][];
  minFirst: number;
  simCount: number;
}

export interface DetailSimData {
  rows: PullRow[];
  epics: PullRow[];
  firstPity: PullRow | null;
}

export const PULL_RARITY_LABEL: Record<number, string> = {
  1: '일반',
  2: '희귀',
  4: '에픽',
};

export const PULL_RARITY_COLOR: Record<number, string> = {
  1: 'text-slate-300',
  2: 'text-sky-400',
  4: 'text-purple-400 font-bold',
};
