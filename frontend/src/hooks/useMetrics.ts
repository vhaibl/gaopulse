'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import type { MetricsAggregateResponse } from '@gaopulse/shared';

const DEFAULT_PERIOD = '7d';
const REFETCH_INTERVAL_MS = 5000;

async function fetchMetrics(period: string): Promise<MetricsAggregateResponse> {
  return orchestrationApi.metrics.getAggregated(period);
}

export function useMetrics(period: string = DEFAULT_PERIOD) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsVisible(document.visibilityState === 'visible');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const { data, isLoading, error, refetch } = useQuery<MetricsAggregateResponse, Error>({
    queryKey: ['orchestration', 'metrics', period],
    queryFn: () => fetchMetrics(period),
    refetchInterval: isVisible ? REFETCH_INTERVAL_MS : false,
    refetchOnWindowFocus: true,
  });

  return {
    data,
    isLoading,
    error,
    refetch,
    period,
  };
}

export default useMetrics;
