/**
 * 파일명: thetower/front/src/utils/gdriveSyncConfig.ts
 * 용도: Google Drive(Apps Script) 연동·자동 동기화 설정(localStorage) 및 모듈/스톤 diff 계산 공통 유틸리티
 */
import { generateSavePayload } from './moduleDataUtils';
import type { MappedModulesSummary } from './datMappers';

export const LS_GD_URL = 'thetower_gdrive_url';
export const LS_GD_KEY = 'thetower_gdrive_key';
export const LS_GD_AUTO_ENABLED = 'thetower_gdrive_auto_enabled';
export const LS_GD_AUTO_INTERVAL = 'thetower_gdrive_auto_interval';
export const LS_GD_AUTO_TARGETS = 'thetower_gdrive_auto_targets';
export const LS_GD_LAST_SIG = 'thetower_gdrive_last_sig';

export const GDRIVE_CONFIG_EVENT = 'gdrive:config-changed';

export const GDRIVE_WEBAPP_URL_REGEX =
  /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

const LEGACY_GDRIVE_KEYS = [
  LS_GD_URL,
  LS_GD_KEY,
  LS_GD_AUTO_ENABLED,
  LS_GD_AUTO_INTERVAL,
  LS_GD_AUTO_TARGETS,
  LS_GD_LAST_SIG,
];

export interface AutoSyncTargets {
  battles: boolean;
  tiers: boolean;
  modules: boolean;
  stones: boolean;
}

export interface GdriveSyncConfig {
  url: string;
  key: string;
  autoEnabled: boolean;
  intervalMinutes: number;
  targets: AutoSyncTargets;
}

export const DEFAULT_AUTO_TARGETS: AutoSyncTargets = {
  battles: true,
  tiers: true,
  modules: false,
  stones: false,
};

function emptyGdriveConfig(): GdriveSyncConfig {
  return {
    url: '',
    key: '',
    autoEnabled: false,
    intervalMinutes: 15,
    targets: { ...DEFAULT_AUTO_TARGETS },
  };
}

/**
 * 현재 로그인된 JWT(access_token)의 sub(username)을 추출해 사용자별 스토리지 네임스페이스로 사용합니다.
 * 비로그인·게스트·토큰 파싱 실패 시 null을 반환합니다.
 */
export function getActiveGdriveUserScope(): string | null {
  try {
    const token = localStorage.getItem('access_token');
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const jsonStr = atob(padded);
    const payload = JSON.parse(jsonStr);
    const sub = typeof payload?.sub === 'string' ? payload.sub.trim() : '';
    return sub || null;
  } catch {
    return null;
  }
}

function scopedKey(base: string, scope: string): string {
  return `${base}::${scope}`;
}

export function normalizeGdriveUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/^['"]+|['"]+$/g, '');
}

/**
 * Google Apps Script 공식 HTTPS 웹앱 URL만 허용합니다.
 * (임의 도메인·평문 http:// 로 SECRET_KEY가 전송되는 것을 차단)
 */
export function isValidGdriveWebAppUrl(rawUrl: string): boolean {
  const clean = normalizeGdriveUrl(rawUrl);
  if (!GDRIVE_WEBAPP_URL_REGEX.test(clean)) return false;
  try {
    const parsed = new URL(clean);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      !parsed.search &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}

export function clearLegacyUnscopedGdriveKeys(): void {
  try {
    for (const k of LEGACY_GDRIVE_KEYS) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

export function notifyGdriveConfigChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(GDRIVE_CONFIG_EVENT));
  }
}

function migrateLegacyKeysToScopeIfNeeded(scope: string): void {
  try {
    const existingScopedUrl = (localStorage.getItem(scopedKey(LS_GD_URL, scope)) || '').trim();
    const legacyUrl = (localStorage.getItem(LS_GD_URL) || '').trim();
    if (!existingScopedUrl && legacyUrl) {
      for (const base of LEGACY_GDRIVE_KEYS) {
        const val = localStorage.getItem(base);
        if (val !== null) {
          localStorage.setItem(scopedKey(base, scope), val);
        }
      }
      clearLegacyUnscopedGdriveKeys();
    }
  } catch {
    // ignore storage errors
  }
}

export function readGdriveConfig(): GdriveSyncConfig {
  const scope = getActiveGdriveUserScope();
  if (!scope) {
    return emptyGdriveConfig();
  }
  try {
    migrateLegacyKeysToScopeIfNeeded(scope);
    const url = (localStorage.getItem(scopedKey(LS_GD_URL, scope)) || '').trim();
    const key = (localStorage.getItem(scopedKey(LS_GD_KEY, scope)) || '').trim();
    const autoEnabled = localStorage.getItem(scopedKey(LS_GD_AUTO_ENABLED, scope)) === '1';
    const rawInt = Number(localStorage.getItem(scopedKey(LS_GD_AUTO_INTERVAL, scope)) || 15);
    const intervalMinutes = [5, 15, 30, 60].includes(rawInt) ? rawInt : 15;
    let targets = { ...DEFAULT_AUTO_TARGETS };
    const rawTargets = localStorage.getItem(scopedKey(LS_GD_AUTO_TARGETS, scope));
    if (rawTargets) {
      const parsed = JSON.parse(rawTargets);
      if (parsed && typeof parsed === 'object') {
        targets = {
          battles: Boolean(parsed.battles),
          tiers: Boolean(parsed.tiers),
          modules: Boolean(parsed.modules),
          stones: Boolean(parsed.stones),
        };
      }
    }
    return { url, key, autoEnabled, intervalMinutes, targets };
  } catch {
    return emptyGdriveConfig();
  }
}

export function isGdriveConfigured(cfg?: GdriveSyncConfig): boolean {
  const c = cfg || readGdriveConfig();
  return Boolean(c.url.trim() && c.key.trim() && isValidGdriveWebAppUrl(c.url));
}

export function saveGdriveConfig(partial: Partial<GdriveSyncConfig>): GdriveSyncConfig {
  const scope = getActiveGdriveUserScope();
  if (!scope) {
    return emptyGdriveConfig();
  }
  const prev = readGdriveConfig();
  const next: GdriveSyncConfig = {
    ...prev,
    ...partial,
    targets: partial.targets ? { ...prev.targets, ...partial.targets } : prev.targets,
  };
  try {
    localStorage.setItem(scopedKey(LS_GD_URL, scope), next.url.trim());
    localStorage.setItem(scopedKey(LS_GD_KEY, scope), next.key.trim());
    localStorage.setItem(scopedKey(LS_GD_AUTO_ENABLED, scope), next.autoEnabled ? '1' : '0');
    localStorage.setItem(scopedKey(LS_GD_AUTO_INTERVAL, scope), String(next.intervalMinutes));
    localStorage.setItem(scopedKey(LS_GD_AUTO_TARGETS, scope), JSON.stringify(next.targets));
    notifyGdriveConfigChanged();
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearGdriveConfig(): void {
  const scope = getActiveGdriveUserScope();
  try {
    if (scope) {
      for (const k of LEGACY_GDRIVE_KEYS) {
        localStorage.removeItem(scopedKey(k, scope));
      }
    }
    clearLegacyUnscopedGdriveKeys();
    notifyGdriveConfigChanged();
  } catch {
    // ignore storage errors
  }
}

export function getLastDriveSig(): string {
  const scope = getActiveGdriveUserScope();
  if (!scope) return '';
  try {
    return localStorage.getItem(scopedKey(LS_GD_LAST_SIG, scope)) || '';
  } catch {
    return '';
  }
}

export function setLastDriveSig(sig: string): void {
  const scope = getActiveGdriveUserScope();
  if (!scope) return;
  try {
    const k = scopedKey(LS_GD_LAST_SIG, scope);
    if (sig) localStorage.setItem(k, sig);
    else localStorage.removeItem(k);
  } catch {
    // ignore
  }
}

export function buildGdriveFetchUrl(baseUrl: string, key: string, metaOnly: boolean): string {
  const cleanUrl = normalizeGdriveUrl(baseUrl);
  const cleanKey = key.trim();
  if (!isValidGdriveWebAppUrl(cleanUrl)) {
    throw new Error(
      '허용되지 않은 URL입니다. https://script.google.com/macros/s/.../exec 형식의 Google Apps Script 웹앱 URL만 사용할 수 있습니다.'
    );
  }
  if (!cleanKey) {
    throw new Error('Google Drive 비밀번호(SECRET_KEY)가 비어 있습니다.');
  }
  const url = new URL(cleanUrl);
  url.searchParams.set('key', cleanKey);
  if (metaOnly) {
    url.searchParams.set('meta', '1');
  }
  url.searchParams.set('_t', String(Date.now()));
  return url.toString();
}

// ============================================================
// 정규화 Diff 비교 (모듈 / 스톤 실제 변경 여부 판정)
// ============================================================
function stableStringify(val: unknown): string {
  if (val === null || val === undefined) return 'null';
  if (Array.isArray(val)) {
    return `[${val.map(stableStringify).join(',')}]`;
  }
  if (typeof val === 'object') {
    const keys = Object.keys(val as Record<string, unknown>).sort();
    return `{${keys
      .map((k) => `${JSON.stringify(k)}:${stableStringify((val as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(val);
}

function normalizeProgressValue(key: string, val: unknown): unknown {
  if (val === undefined || val === null || val === 0 || val === false) return null;
  if (Array.isArray(val)) {
    if (val.length === 0) return null;
    if (key === 'unlocked_weapons' || key === 'unlocked_plus_weapons') {
      return [...val].sort();
    }
    return val;
  }
  return val;
}

export function countProgressDiffs(existing: Record<string, any>, next: Record<string, any>): number {
  const keys = new Set([...Object.keys(existing || {}), ...Object.keys(next || {})]);
  let diff = 0;
  keys.forEach((k) => {
    const a = normalizeProgressValue(k, existing?.[k]);
    const b = normalizeProgressValue(k, next?.[k]);
    if (stableStringify(a) !== stableStringify(b)) {
      diff++;
    }
  });
  return diff;
}

export function countModuleDiffs(
  existingModules: Record<string, any>,
  mapped: MappedModulesSummary
): number {
  const currentPayload = generateSavePayload(existingModules || {});
  let diff = 0;

  const invA = currentPayload.inventory_json || {};
  const invB = mapped.inventory_json || {};
  const invNames = new Set([...Object.keys(invA), ...Object.keys(invB)]);
  invNames.forEach((name) => {
    if (stableStringify(invA[name] || null) !== stableStringify(invB[name] || null)) {
      diff++;
    }
  });

  const eqA = currentPayload.equipped_json || {};
  const eqB = mapped.equipped_json || {};
  const eqKeys = new Set([...Object.keys(eqA), ...Object.keys(eqB)]);
  eqKeys.forEach((key) => {
    if (key === 'presets') {
      const pA = eqA.presets || {};
      const pB = eqB.presets || {};
      for (let i = 1; i <= 5; i++) {
        const id = String(i);
        if (stableStringify(pA[id] || null) !== stableStringify(pB[id] || null)) {
          diff++;
        }
      }
    } else if (stableStringify(eqA[key] || null) !== stableStringify(eqB[key] || null)) {
      diff++;
    }
  });

  return diff;
}
