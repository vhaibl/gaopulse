'use client';

import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import type { OrchestrationEvent, EventCategory } from '@gaopulse/shared';

export interface EventsFilters {
  category?: EventCategory;
  agent_id?: string;
  page?: number;
  limit?: number;
}

async function fetchEvents(filters?: EventsFilters): Promise<{ events: OrchestrationEvent[]; total: number }> {
  return orchestrationApi.events.list(filters);
}

// SSE reconnect configuration
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAY_MS = 2000;

export function useEvents(filters: EventsFilters = {}) {
  const queryClient = useQueryClient();
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch events with TanStack Query - initial load + fallback polling
  const { data = { events: [], total: 0 }, isLoading, error, refetch } = useQuery<
    { events: OrchestrationEvent[]; total: number },
    Error
  >({
    queryKey: ['orchestration', 'events', filters],
    queryFn: () => fetchEvents(filters),
    refetchInterval: 30000, // Fallback polling every 30 seconds
    refetchOnWindowFocus: true,
  });

  // Cleanup function for SSE connection and timers
  const cleanupSSE = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  // Subscribe to real-time updates via Server-Sent Events (SSE)
  useEffect(() => {
    const connectSSE = () => {
      // Close any existing connection before opening a new one
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }

      const eventSource = orchestrationApi.events.getStream();
      eventSourceRef.current = eventSource;

      // On successful connection, reset reconnect attempts
      eventSource.onopen = () => {
        reconnectAttemptsRef.current = 0;
      };

      // Handle incoming events - prepend new event to the cache
      eventSource.onmessage = (messageEvent: MessageEvent<string>) => {
        try {
          const newEvent: OrchestrationEvent = JSON.parse(messageEvent.data);
          // Optimistically add the new event to the top of the list
          queryClient.setQueryData<{ events: OrchestrationEvent[]; total: number }>(
            ['orchestration', 'events', filters],
            (oldData) => {
              if (!oldData) {
                return { events: [newEvent], total: 1 };
              }
              // Avoid duplicates if the event is already present
              const exists = oldData.events.some((evt) => evt.id === newEvent.id);
              if (exists) {
                return oldData;
              }
              return {
                events: [newEvent, ...oldData.events],
                total: oldData.total + 1,
              };
            }
          );
        } catch (parseError) {
          console.error('Failed to parse SSE event:', parseError);
        }
      };

      // On error, attempt to reconnect (max 3 attempts with 2s delay)
      eventSource.onerror = () => {
        eventSource.close();
        eventSourceRef.current = null;

        if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttemptsRef.current += 1;
          console.warn(
            `SSE connection lost. Reconnect attempt ${reconnectAttemptsRef.current}/${MAX_RECONNECT_ATTEMPTS}...`
          );
          // Also invalidate to trigger a refetch as a fallback
          queryClient.invalidateQueries({ queryKey: ['orchestration', 'events', filters] });

          reconnectTimerRef.current = setTimeout(() => {
            connectSSE();
          }, RECONNECT_DELAY_MS);
        } else {
          console.error('SSE connection failed after max reconnect attempts. Falling back to polling.');
          // Invalidate to ensure polling continues to provide updates
          queryClient.invalidateQueries({ queryKey: ['orchestration', 'events', filters] });
        }
      };
    };

    connectSSE();

    // Cleanup on unmount or when filters change
    return cleanupSSE;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, filters.category, filters.agent_id, filters.page, filters.limit]);

  return {
    events: data.events,
    total: data.total,
    isLoading,
    error,
    refetch,
  };
}
