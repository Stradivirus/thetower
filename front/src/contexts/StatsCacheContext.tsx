/**
 * 파일명: thetower/front/src/contexts/StatsCacheContext.tsx
 * 용도: 통계 및 요약 정보 API 응답 캐싱을 위한 전역 컨텍스트
 * 기능: 일간/주간/월간 통계 API 응답 임시 저장(Cache), 신규 업로드 시 캐시 파괴(Invalidation)
 */
import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import { getGlobalMaxWaves, type TierRecord } from '../api/stats';
import {
  getWeeklyStats,
  getWeeklyTrends,
  getMonthlyTrends,
  type WeeklyStatsResponse,
  type WeeklyTrendResponse,
  type MonthlyTrendResponse,
} from '../api/reports';

interface StatsCacheContextType {
  cacheVersion: string;
  getGlobalMaxWavesCached: () => Promise<TierRecord[]>;
  getWeeklyStatsCached: (limit?: number) => Promise<WeeklyStatsResponse>;
  getWeeklyTrendsCached: (limit?: number) => Promise<WeeklyTrendResponse>;
  getMonthlyTrendsCached: (limit?: number) => Promise<MonthlyTrendResponse>;
  invalidateStatsCache: () => void;
}

const StatsCacheContext = createContext<StatsCacheContextType | undefined>(undefined);

export const StatsCacheProvider: React.FC<{ children: React.ReactNode; authKey?: string }> = ({ children, authKey }) => {
  const globalMaxWavesRef = useRef<TierRecord[] | null>(null);
  const weeklyStatsRef = useRef<Map<number, WeeklyStatsResponse>>(new Map());
  const weeklyTrendsRef = useRef<Map<number, WeeklyTrendResponse>>(new Map());
  const monthlyTrendsRef = useRef<Map<number, MonthlyTrendResponse>>(new Map());
  const inFlightRef = useRef<Map<string, Promise<unknown>>>(new Map());
  const generationRef = useRef(0);
  const prevAuthKeyRef = useRef(authKey);
  const [invalidationCount, setInvalidationCount] = useState(0);

  // 인증 상태(로그인/둘러보기) 변경 시 자식 useEffect보다 먼저 동기적으로 캐시 초기화
  if (prevAuthKeyRef.current !== authKey) {
    prevAuthKeyRef.current = authKey;
    generationRef.current += 1;
    globalMaxWavesRef.current = null;
    weeklyStatsRef.current.clear();
    weeklyTrendsRef.current.clear();
    monthlyTrendsRef.current.clear();
    inFlightRef.current.clear();
  }

  const dedupeFetch = useCallback(<T,>(
    key: string,
    fetcher: () => Promise<T>,
    onSuccess: (data: T) => void
  ): Promise<T> => {
    const existing = inFlightRef.current.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const gen = generationRef.current;
    const promise = fetcher()
      .then((data) => {
        if (generationRef.current === gen) {
          onSuccess(data);
        }
        return data;
      })
      .finally(() => {
        if (inFlightRef.current.get(key) === promise) {
          inFlightRef.current.delete(key);
        }
      });

    inFlightRef.current.set(key, promise);
    return promise;
  }, []);

  const getGlobalMaxWavesCached = useCallback(async () => {
    if (globalMaxWavesRef.current) return globalMaxWavesRef.current;
    return dedupeFetch('globalMaxWaves', getGlobalMaxWaves, (data) => {
      globalMaxWavesRef.current = data;
    });
  }, [dedupeFetch]);

  const getWeeklyStatsCached = useCallback(async (limit: number = 7) => {
    const cached = weeklyStatsRef.current.get(limit);
    if (cached) return cached;
    return dedupeFetch(`weeklyStats:${limit}`, () => getWeeklyStats(limit), (data) => {
      weeklyStatsRef.current.set(limit, data);
    });
  }, [dedupeFetch]);

  const getWeeklyTrendsCached = useCallback(async (limit: number = 8) => {
    const cached = weeklyTrendsRef.current.get(limit);
    if (cached) return cached;
    return dedupeFetch(`weeklyTrends:${limit}`, () => getWeeklyTrends(limit), (data) => {
      weeklyTrendsRef.current.set(limit, data);
    });
  }, [dedupeFetch]);

  const getMonthlyTrendsCached = useCallback(async (limit: number = 6) => {
    const cached = monthlyTrendsRef.current.get(limit);
    if (cached) return cached;
    return dedupeFetch(`monthlyTrends:${limit}`, () => getMonthlyTrends(limit), (data) => {
      monthlyTrendsRef.current.set(limit, data);
    });
  }, [dedupeFetch]);

  const invalidateStatsCache = useCallback(() => {
    generationRef.current += 1;
    globalMaxWavesRef.current = null;
    weeklyStatsRef.current.clear();
    weeklyTrendsRef.current.clear();
    monthlyTrendsRef.current.clear();
    inFlightRef.current.clear();
    setInvalidationCount((c) => c + 1);
  }, []);

  const cacheVersion = `${authKey ?? ''}:${invalidationCount}`;

  const contextValue = useMemo(
    () => ({
      cacheVersion,
      getGlobalMaxWavesCached,
      getWeeklyStatsCached,
      getWeeklyTrendsCached,
      getMonthlyTrendsCached,
      invalidateStatsCache,
    }),
    [
      cacheVersion,
      getGlobalMaxWavesCached,
      getWeeklyStatsCached,
      getWeeklyTrendsCached,
      getMonthlyTrendsCached,
      invalidateStatsCache,
    ]
  );

  return (
    <StatsCacheContext.Provider value={contextValue}>
      {children}
    </StatsCacheContext.Provider>
  );
};

export const useStatsCache = () => {
  const context = useContext(StatsCacheContext);
  if (!context) {
    throw new Error('useStatsCache must be used within a StatsCacheProvider');
  }
  return context;
};
