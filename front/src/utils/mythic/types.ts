/**
 * 파일명: thetower/front/src/utils/mythic/types.ts
 * 용도: 신화 리그(T23+) 토너먼트 함대 전용 딜 분석 타입 정의
 */
import type { TournamentAnalysisItem } from '../../types/report';

export interface DamageSourceEntry {
  key: string;
  label: string;
  value: number;          // 함대 전용 추정 딜
  display: string;
  perShip: number;        // 함대 1척당 추정 딜
  perShipDisplay: string;
  reportTotal: number;    // 리포트 원본 전체 적 합산 딜
  reportDisplay: string;
}

export interface MythicRunAnalysis {
  raw: TournamentAnalysisItem;
  effWave: number;
  healthSkips: number;
  skipRatePct: number;

  // T23+ 함대 체력 & 처치 현황
  endFleetHp: number;
  lv1FleetHp: number;
  killedFleetHpSum: number;      // 처치 함대 누적 이론 체력 합 (W5, W15, W25...)
  avgKilledFleetHp: number;      // 처치 함대 1척 평균 이론 체력
  overcharge: number;
  commander: number;
  saboteur: number;
  killedFleets: number;

  // 잡몹/보스 제외 역산 가중치
  fleetHpWeightSharePct: number; // 전체 적 체력 가중 중 함대 비중 (%)
  bossFleetSharePct: number;     // 보스+함대 중 함대 비중 (%)
  wasFleetCapApplied: boolean;   // 전자 잡몹 딜 거품 상한 보정 여부
  pulsarNukeSavedHp: number;     // 펄서 레벨감소·핵무기 등 감축 추정 체력

  // 함대 전용 추정 딜 (잡몹·보스·함대 면역원 제외)
  estFleetPctTotal: number;
  estFleetRawTotal: number;
  estFleetTotal: number;
  estFleetRawPerShip: number;
  estFleetElecDmg: number;
  estFleetProjDmg: number;
  estFleetThornsDmg: number;
  estFleetClDmg: number;
  estFleetExclDpTotal: number;   // 사형 선고 제외 함대 추정 딜 합계 (그래프용)
  estFleetExclDpPerShip: number; // 사형 선고 제외 함대 1척당 추정 딜 (그래프용)

  estFleetPctSources: DamageSourceEntry[];
  estFleetRawSources: DamageSourceEntry[];

  // 리포트 원본 참고치 & 킬컷 격차 지표
  reportElecDmg: number;
  reportProjDmg: number;
  reportClDmg: number;
  electronHits: number;
  rawPerShipVsLv1Pct: number;    // 함대 1척당 추정 깡딜 ÷ Lv1 바닥 체력 (%)
  lv1GapPerShip: number;         // Lv1 바닥 체력 ÷ 함대 1척당 추정 깡딜 (배수)
}

export interface MythicSummaryStats {
  totalRuns: number;
  maxWave: number;
  avgWave: number;
  avgKilledFleets: number;
  topKiller: string;
  topKillerCount: number;
  topKillerPct: number;
  electronRunsCount: number;
  electronAvgWave: number;
  nonElectronAvgWave: number;
}
