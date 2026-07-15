'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import type { SystemStatusResponse } from '@gaopulse/shared';

const REFETCH_INTERVAL_MS = 10000;

async function fetchSystemStatus(): Promise<SystemStatusResponse> {
  return orchestrationApi.system.status();
}

export function useSystemStatus() {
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

  const { data, isLoading, error, refetch } = useQuery<SystemStatusResponse, Error>({
    queryKey: ['orchestration', 'system-status'],
    queryFn: fetchSystemStatus,
    refetchInterval: isVisible ? REFETCH_INTERVAL_MS : false,
    refetchOnWindowFocus: true,
  });

  return {
    data,
    isLoading,
    error,
    refetch,
  };
}

export default useSystemStatus;
