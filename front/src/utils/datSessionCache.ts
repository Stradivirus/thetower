/**
 * 파일명: thetower/front/src/utils/datSessionCache.ts
 * 용도: 브라우저 세션 메모리 내에서 복호화된 playerInfo.dat 객체를 동기화 모달·자동 동기화·모듈뽑 예측 탭 간 공유
 * 특징: 서버로 전송되지 않으며, 새로고침 또는 연동 해제 시 초기화됩니다.
 */

export const DAT_CACHE_EVENT = 'dat-cache:updated';

export interface CachedDatSave {
  fileName: string;
  data: Record<string, any>;
  updatedAt: number;
}

let cachedDatSave: CachedDatSave | null = null;

export function getCachedDatSave(): CachedDatSave | null {
  return cachedDatSave;
}

export function setCachedDatSave(fileName: string, data: Record<string, any>): void {
  cachedDatSave = {
    fileName,
    data,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DAT_CACHE_EVENT));
  }
}

export function clearCachedDatSave(): void {
  cachedDatSave = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DAT_CACHE_EVENT));
  }
}
