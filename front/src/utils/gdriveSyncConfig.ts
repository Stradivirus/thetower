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

export function readGdriveConfig(): GdriveSyncConfig {
  try {
    const url = (localStorage.getItem(LS_GD_URL) || '').trim();
    const key = (localStorage.getItem(LS_GD_KEY) || '').trim();
    const autoEnabled = localStorage.getItem(LS_GD_AUTO_ENABLED) === '1';
    const rawInt = Number(localStorage.getItem(LS_GD_AUTO_INTERVAL) || 15);
    const intervalMinutes = [5, 15, 30, 60].includes(rawInt) ? rawInt : 15;
    let targets = { ...DEFAULT_AUTO_TARGETS };
    const rawTargets = localStorage.getItem(LS_GD_AUTO_TARGETS);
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
    return {
      url: '',
      key: '',
      autoEnabled: false,
      intervalMinutes: 15,
      targets: { ...DEFAULT_AUTO_TARGETS },
    };
  }
}

export function isGdriveConfigured(cfg?: GdriveSyncConfig): boolean {
  const c = cfg || readGdriveConfig();
  return Boolean(c.url.trim() && c.key.trim());
}

export function saveGdriveConfig(partial: Partial<GdriveSyncConfig>): GdriveSyncConfig {
  const prev = readGdriveConfig();
  const next: GdriveSyncConfig = {
    ...prev,
    ...partial,
    targets: partial.targets ? { ...prev.targets, ...partial.targets } : prev.targets,
  };
  try {
    localStorage.setItem(LS_GD_URL, next.url.trim());
    localStorage.setItem(LS_GD_KEY, next.key.trim());
    localStorage.setItem(LS_GD_AUTO_ENABLED, next.autoEnabled ? '1' : '0');
    localStorage.setItem(LS_GD_AUTO_INTERVAL, String(next.intervalMinutes));
    localStorage.setItem(LS_GD_AUTO_TARGETS, JSON.stringify(next.targets));
    window.dispatchEvent(new Event(GDRIVE_CONFIG_EVENT));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearGdriveConfig(): void {
  try {
    localStorage.removeItem(LS_GD_URL);
    localStorage.removeItem(LS_GD_KEY);
    localStorage.removeItem(LS_GD_AUTO_ENABLED);
    localStorage.removeItem(LS_GD_AUTO_INTERVAL);
    localStorage.removeItem(LS_GD_AUTO_TARGETS);
    localStorage.removeItem(LS_GD_LAST_SIG);
    window.dispatchEvent(new Event(GDRIVE_CONFIG_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function getLastDriveSig(): string {
  try {
    return localStorage.getItem(LS_GD_LAST_SIG) || '';
  } catch {
    return '';
  }
}

export function setLastDriveSig(sig: string): void {
  try {
    if (sig) localStorage.setItem(LS_GD_LAST_SIG, sig);
    else localStorage.removeItem(LS_GD_LAST_SIG);
  } catch {
    // ignore
  }
}

export function buildGdriveFetchUrl(baseUrl: string, key: string, metaOnly: boolean): string {
  const cleanUrl = baseUrl.trim().replace(/^['"]+|['"]+$/g, '');
  const sep = cleanUrl.includes('?') ? '&' : '?';
  return `${cleanUrl}${sep}key=${encodeURIComponent(key.trim())}${metaOnly ? '&meta=1' : ''}&_t=${Date.now()}`;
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
