'use client';

import { useEffect, useRef, useState } from 'react';
import { orchestrationApi } from '@/lib/orchestration-api';

export interface CriticalAlert {
  id: string;
  type: 'agent_offline' | 'task_failure' | 'high_error_rate' | 'system_critical';
  severity: 'warning' | 'critical';
  message: string;
  timestamp: string;
  metadata?: { agentId?: string; taskId?: string };
}

const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAY_MS = 2000;
const MAX_ALERTS = 50;

function classifyEvent(raw: any): CriticalAlert | null {
  if (!raw || typeof raw !== 'object') return null;

  const severity = raw.severity;
  if (severity !== 'critical' && severity !== 'error' && severity !== 'warning') {
    return null;
  }

  const eventType = raw.event_type as string | undefined;
  let type: CriticalAlert['type'] = 'system_critical';
  if (eventType === 'agent_killed' || eventType === 'agent_idle') {
    type = 'agent_offline';
  } else if (eventType === 'task_failed') {
    type = 'task_failure';
  } else if (eventType === 'error' && raw.message?.toLowerCase?.().includes('rate')) {
    type = 'high_error_rate';
  }

  return {
    id: raw.id ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type,
    severity: severity === 'critical' ? 'critical' : 'warning',
    message: raw.message ?? `Event: ${eventType ?? 'unknown'}`,
    timestamp: raw.timestamp ?? new Date().toISOString(),
    metadata: { agentId: raw.agent_id, taskId: raw.task_id },
  };
}

export function useCriticalEvents() {
  const [alerts, setAlerts] = useState<CriticalAlert[]>([]);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const connect = () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }

      const es = orchestrationApi.events.getStream();
      eventSourceRef.current = es;

      es.onopen = () => {
        reconnectAttemptsRef.current = 0;
      };

      es.onmessage = (messageEvent: MessageEvent<string>) => {
        try {
          const raw = JSON.parse(messageEvent.data);
          const alert = classifyEvent(raw);
          if (!alert) return;

          setAlerts((prev) => {
            const exists = prev.some((a) => a.id === alert.id);
            if (exists) return prev;
            return [alert, ...prev].slice(0, MAX_ALERTS);
          });
        } catch {
          // Ignore malformed messages
        }
      };

      es.onerror = () => {
        es.close();
        eventSourceRef.current = null;

        if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttemptsRef.current += 1;
          reconnectTimerRef.current = setTimeout(connect, RECONNECT_DELAY_MS);
        }
      };
    };

    connect();

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, []);

  const dismissAlert = (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const clearAll = () => setAlerts([]);

  return { alerts, dismissAlert, clearAll };
}

export default useCriticalEvents;
