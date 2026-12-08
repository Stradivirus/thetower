/**
 * 파일명: thetower/front/src/utils/gtPlus/types.ts
 * 용도: 골타플(Golden Tower+) 스펙, 단일 판 분석, 구간 요약 KPI 타입 정의
 */
import type { GtPlusAnalysisItem } from '../../types/report';

export interface GtPlusSpec {
  /** 1-based 저장 레벨 (0: 미해금, 1: Lv.0 해금, 6: Lv.5) */
  gtPlusRawLevel: number;
  /** 화면 표시 레벨 (0 ~ 14, 미해금 시 null) */
  gtPlusDisplayLevel: number | null;
  /** 콤보당 보너스 % (예: 0.18 -> +0.18%) */
  bonusPct: number;
  /** 골타플 누적 강화 스톤 */
  spentPlusStones: number;
  /** 다음 골타플 레벨업 비용 (만렙 시 null) */
  nextLevelCost: number | null;
  /** 다음 골타플 레벨 보너스 % (만렙 시 null) */
  nextBonusPct: number | null;

  /** 황금 타워 기본 지속시간 레벨 (1-based) */
  baseDurationRawLevel: number;
  /** 기본 지속시간 (초) */
  baseDurationSec: number;
  /** 연구 지속시간 보너스 (초) */
  labDurationSec: number;
  /** 메인 코어 부옵션 지속시간 (초) */
  mainCoreDurationSec: number;
  /** 어시스트(서브) 코어 부옵션 지속시간 (초) */
  subCoreDurationSec: number;
  /** 어시스트 코어 서브 스톤 효율 (%) */
  subCoreStoneEfficiencyPct: number;
  /** 어시스트 코어 서브 연구 보너스 (%) */
  subCoreLabEfficiencyPct: number;
  /** 어시스트 코어 서브 합산 효율 (%) */
  subCoreEfficiencyPct: number;
  /** 합산 총 황금 타워 지속시간 (초) */
  totalDurationSec: number;

  /** 기본 쿨다운 (초, 미설정 시 null) */
  baseCooldownSec: number | null;
  /** progress/modules에 골타플 스펙이 설정되어 있는지 여부 */
  hasConfiguredPlus: boolean;
  hasConfiguredDuration: boolean;
}

export interface GtPlusRunAnalysis {
  raw: GtPlusAnalysisItem;
  normalizedTier: string;
  gameTimeSec: number;
  gameTimeHours: number;
  realTimeSec: number;
  /** 골타플 코인 / 총 코인 (%) */
  gcSharePct: number;
  /** 골타플 코인 / 황금 타워 코인 배수 */
  gcToGtRatio: number;
  /** 복리 공식 ln(1 + gc/gt) / ln(1 + r) 기반 실효 평균 콤보 */
  nEff: number | null;
  /** 황금 타워 가동률 (gt_kills / total_enemies, %) */
  gtUptimePct: number | null;
  /** 예상 발동 횟수 (유효 가동 게임시간 / 지속시간) */
  estActivations: number | null;
  /** 1회 발동당 평균 골타플 수익 */
  avgCoinsPerActivation: number | null;
  /** 1회 최대 수익 / 1회 평균 수익 배수 */
  bestToAvgRatio: number | null;
  /** 단순 평균 콤보 (황금타워 처치수 / 예상 발동수) */
  simpleAvgCombo: number | null;
  /** 게임시간당 적 처치 밀도 (e/gh) */
  enemiesPerGameHour: number | null;
}

export interface GtPlusSummaryStats {
  runCount: number;
  avgWave: number;
  maxWave: number;
  avgCoins: number;
  avgCph: number;
  maxCph: number;
  avgGcCoins: number;
  maxGcCoins: number;
  avgGcSharePct: number;
  avgGcToGtRatio: number;
  avgNEff: number | null;
  maxNEff: number | null;
  avgSimpleCombo: number | null;
  avgMaxCombo: number;
  peakMaxCombo: number;
  avgEstActivations: number | null;
  avgCoinsPerActivation: number | null;
  avgBestComboCoins: number;
  peakBestComboCoins: number;
  avgBestToAvgRatio: number | null;
  avgGtUptimePct: number | null;
  avgEnemiesPerGameHour: number | null;
}
