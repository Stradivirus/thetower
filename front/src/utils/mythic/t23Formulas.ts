/**
 * 파일명: thetower/front/src/utils/mythic/t23Formulas.ts
 * 용도: 신화 리그(T23+, tourn=true) 게임 내부 체력 공식 및 한글 배수 포맷 유틸
 * 근거: v28.3/v29 libil2cpp.so 추출 T23+ 기본 적 체력 공식
 */
import { formatNumber } from '../format';

const T23_TIER_MULT = 7.1532e40;

/**
 * T23+ (신화 리그 6, tourn=true) 기본 적 체력 공식
 */
export function calcT23EnemyHealth(wave: number, isTournament: boolean = true): number {
  const w = Math.max(1, Math.floor(wave));
  const baseMod = isTournament ? 9.3 : 1;
  const scalingMod = isTournament ? 7.3 : 1;
  const expMod = isTournament ? 1.004 : 1;
  const hpExp = (isTournament ? 2.408 : 2.13) + 0.51;
  const steps = Math.max(0, Math.floor((w - 1) / 100));

  const poly = 0.05 * baseMod * Math.pow(w, hpExp) + 0.8 * scalingMod * w + 1.5;
  const additive =
    1 +
    (0.04 * Math.floor(w / 5) +
      0.05 * Math.floor(w / 10) +
      0.06 * Math.floor(w / 25) +
      0.08 * Math.floor(w / 50) +
      0.1 * Math.floor(w / 60) +
      0.18 * Math.floor(w / 72) +
      0.2 * Math.floor(w / 83) +
      0.21 * Math.floor(w / 94) +
      0.12 * Math.floor(w / 100) +
      0.1 * Math.floor(w / 107) +
      0.15 * Math.floor(w / 200) +
      0.35 * Math.floor(w / 900));

  const powers =
    Math.pow(1.035, Math.floor(w / 30)) *
    Math.pow(1.02, Math.floor(w / 60)) *
    Math.pow(1.025, Math.floor(w / 72)) *
    Math.pow(1.03, Math.floor(w / 83)) *
    Math.pow(1.03, Math.floor(w / 94)) *
    Math.pow(1.02, Math.floor(w / 100)) *
    Math.pow(1.02, Math.floor(w / 107)) *
    Math.pow(1.11, Math.floor(w / 139)) *
    Math.pow(1.11, Math.floor(w / 182)) *
    Math.pow(1.03, Math.floor(w / 200)) *
    Math.pow(1.13, Math.floor(w / 241)) *
    Math.pow(1.13, Math.floor(w / 332)) *
    Math.pow(1.06, Math.floor(w / 400)) *
    Math.pow(1.15, Math.floor(w / 900)) *
    Math.pow(1.15, Math.floor(w / 1024));

  return (
    poly *
    additive *
    powers *
    T23_TIER_MULT *
    Math.pow(expMod, w) *
    (isTournament ? Math.pow(1.65, steps) : 1)
  );
}

/** T23+ Lv1 바닥 함대 체력 (20x 기본 적 체력 ≈ 11.21ac) */
export const T23_PLUS_LV1_FLEET_HP = calcT23EnemyHealth(1, true) * 20;

/**
 * 큰 배수를 읽기 쉬운 한글 단위(예: 1만 9천배, 1억 5천만배)로 반올림 포맷
 */
export function formatKoreanMultiplier(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '-';
  if (n < 10) return `${n.toFixed(1)}배`;
  if (n < 9_999.5) return `${Math.round(n).toLocaleString()}배`;
  if (n < 99_995_000) {
    if (n < 999_500) {
      const roundedCheon = Math.round(n / 1_000);
      const man = Math.floor(roundedCheon / 10);
      const cheon = roundedCheon % 10;
      return cheon > 0 ? `${man}만 ${cheon}천배` : `${man}만배`;
    }
    return `${Math.round(n / 10_000).toLocaleString()}만배`;
  }
  if (n < 999_950_000_000) {
    if (n < 9_995_000_000) {
      const roundedCheonman = Math.round(n / 1e7);
      const eok = Math.floor(roundedCheonman / 10);
      const cheonman = roundedCheonman % 10;
      return cheonman > 0 ? `${eok}억 ${cheonman}천만배` : `${eok}억배`;
    }
    return `${Math.round(n / 1e8).toLocaleString()}억배`;
  }
  if (n < 1e16) {
    const jo = n / 1e12;
    return `${jo >= 10 ? Math.round(jo).toLocaleString() : jo.toFixed(1)}조배`;
  }
  return `${formatNumber(n)}배`;
}
