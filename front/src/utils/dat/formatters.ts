/**
 * 파일명: thetower/front/src/utils/dat/formatters.ts
 * 용도: playerInfo.dat 매핑용 공통 숫자·시간·날짜(.NET DateTime 틱 -> KST ISO) 포맷터
 */
const GAME_UNITS = [
  '', 'K', 'M', 'B', 'T', 'q', 'Q', 's', 'S', 'O', 'N', 'D',
  'aa', 'ab', 'ac', 'ad', 'ae', 'af', 'ag', 'ah', 'ai', 'aj', 'ak', 'al', 'am', 'an', 'ao', 'ap',
];

/** 큰 숫자를 게임 리포트 표기 문자열로 변환 (예: 9.2156e+43 -> "92.15ac") */
export function formatGameMetric(value: unknown): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num < 1000) {
    return Number.isInteger(num) ? String(num) : String(Math.floor(num));
  }
  const exp = Math.floor(Math.log10(num) / 3);
  if (exp < GAME_UNITS.length) {
    const scaled = num / Math.pow(1000, exp);
    const truncated = Math.floor(scaled * 100) / 100;
    return `${truncated.toFixed(2)}${GAME_UNITS[exp]}`;
  }
  return num.toExponential(2);
}

/** 정수 카운트 포맷 */
export function formatIntString(value: unknown): string {
  if (typeof value === 'bigint') {
    return value <= 0n ? '0' : value.toString();
  }
  const num = Math.round(Number(value || 0));
  if (!Number.isFinite(num) || num <= 0) return '0';
  return String(num);
}

export function toSafeInt(value: unknown): number {
  if (typeof value === 'bigint') {
    if (value <= 0n) return 0;
    return Number(value);
  }
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

/** 초(sec)를 게임 리포트 시간 문자열로 변환 (예: 26627.97 -> "7h 23m 47s") */
export function formatDuration(seconds: unknown): string {
  const total = Math.max(0, Math.floor(Number(seconds || 0)));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0 || d > 0) parts.push(`${h}h`);
  if (m > 0 || h > 0 || d > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

/**
 * .NET DateTime.ToBinary() 64비트 정수(UTC 틱)를 KST(UTC+9) 분 단위 ISO 문자열로 변환
 * 예: "2026-12-11T09:48:00"
 */
export function dotnetTicksToKstMinuteIso(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let ticks: bigint;
  try {
    const big = typeof raw === 'bigint' ? raw : BigInt(Math.round(Number(raw)));
    ticks = big & ((1n << 62n) - 1n);
  } catch {
    return null;
  }
  const EPOCH_TICKS = 621355968000000000n;
  if (ticks <= EPOCH_TICKS) return null;
  const unixMs = Number((ticks - EPOCH_TICKS) / 10000n);
  if (!Number.isFinite(unixMs)) return null;

  const kst = new Date(unixMs + 9 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = kst.getUTCFullYear();
  const mm = pad(kst.getUTCMonth() + 1);
  const dd = pad(kst.getUTCDate());
  const hh = pad(kst.getUTCHours());
  const mi = pad(kst.getUTCMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:00`;
}
