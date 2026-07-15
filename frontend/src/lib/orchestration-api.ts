/**
 * API Client for AI Agent Orchestration System
 * Provides typed methods for all orchestration endpoints
 */

import type {
  AgentsListResponse,
  AgentDetailResponse,
  OrchestrationAgent,
  TasksListResponse,
  OrchestrationTask,
  TaskStatus,
  MetricsAggregateResponse,
  EventsListResponse,
  EventCategory,
  OrchestrationRun,
  CreateTaskRequest,
  UpdateTaskRequest,
  CreateAgentRequest,
  OrchestrationSetting,
  SettingsListResponse,
  SystemStatusResponse,
} from '@gaopulse/shared';

// API base URL should not include /api as it's already in NEXT_PUBLIC_API_URL
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

let isRedirecting = false;

export class OrchestrationApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public details?: any
  ) {
    super(message);
    this.name = 'OrchestrationApiError';
  }
}

/**
 * Handle authentication failures by clearing token and redirecting to login
 */
function handleAuthFailure() {
  if (isRedirecting) return;
  isRedirecting = true;

  try {
    localStorage.removeItem('auth_token');

    import('../lib/supabase').then(({ browserClient }) => {
      try {
        browserClient.auth.signOut();
      } catch (e) {
        console.warn('Sign out failed:', e);
      }
    });

    const loginUrl = new URL('/login', window.location.origin);
    const currentPath = window.location.pathname;
    if (currentPath !== '/login' && currentPath !== '/register') {
      loginUrl.searchParams.set('redirect', currentPath);
    }
    window.location.href = loginUrl.toString();
  } catch (error) {
    isRedirecting = false;
    console.error('Auth failure handling error:', error);
  }
}

async function fetchOrchestrationApi(
  endpoint: string,
  options: RequestInit = {}
): Promise<any> {
  const token = localStorage.getItem('auth_token');

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401 || response.status === 403) {
    handleAuthFailure();
    throw new OrchestrationApiError(
      'Authentication failed. Redirecting to login...',
      response.status
    );
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      error: 'Unknown error',
      message: response.statusText,
    }));

    throw new OrchestrationApiError(
      errorData.message || errorData.error || 'Request failed',
      response.status,
      errorData.details !== undefined ? errorData.details : errorData
    );
  }

  return response.json();
}

/**
 * Orchestration API Client
 * Provides methods for interacting with the AI Agent Orchestration System
 */
export const orchestrationApi = {
  /**
   * Agent Management
   */
  agents: {
    /**
     * List all agents in the system
     */
    list: async (): Promise<AgentsListResponse> => {
      const json = await fetchOrchestrationApi('/orchestration/agents');
      return { agents: json.data || [] };
    },

    /**
     * Get detailed information about a specific agent
     * @param id - Agent UUID
     */
    get: async (id: string): Promise<AgentDetailResponse> => {
      const json = await fetchOrchestrationApi(`/orchestration/agents/${id}`);
      return { agent: json } as AgentDetailResponse;
    },

    /**
     * Spawn a new agent
     * @param data - Agent creation parameters
     */
    spawn: async (data: CreateAgentRequest): Promise<{ agent: OrchestrationAgent }> => {
      const json = await fetchOrchestrationApi('/orchestration/agents', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return { agent: json };
    },

    /**
     * Kill (terminate) an agent
     * @param id - Agent UUID
     */
    kill: async (id: string): Promise<void> => {
      await fetchOrchestrationApi(`/orchestration/agents/${id}`, {
        method: 'DELETE',
      });
    },

    /**
     * Update agent heartbeat (health check)
     * @param id - Agent UUID
     */
    heartbeat: async (id: string): Promise<void> => {
      await fetchOrchestrationApi(`/orchestration/agents/${id}/heartbeat`, {
        method: 'PUT',
      });
    },
  },

  /**
   * Task Management
   */
  tasks: {
    /**
     * List all tasks with optional filtering
     * @param filters - Optional filters for status and assigned agent
     */
    list: async (filters?: {
      status?: TaskStatus;
      assigned_agent_id?: string;
      search?: string;
      limit?: number;
    }): Promise<TasksListResponse> => {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.assigned_agent_id) params.append('assigned_agent_id', filters.assigned_agent_id);
      if (filters?.search) params.append('search', filters.search);
      if (filters?.limit) params.append('limit', filters.limit.toString());

      const query = params.toString();
      const endpoint = query ? `/orchestration/tasks?${query}` : '/orchestration/tasks';

      const json = await fetchOrchestrationApi(endpoint);
      return { tasks: json.data || [] };
    },

    /**
     * Get detailed information about a specific task
     * @param id - Task UUID
     */
    get: async (id: string): Promise<{ task: OrchestrationTask }> => {
      const json = await fetchOrchestrationApi(`/orchestration/tasks/${id}`);
      return { task: json };
    },

    /**
     * Get dependencies of a specific task
     * @param id - Task UUID
     */
    getDependencies: async (id: string): Promise<OrchestrationTask[]> => {
      const json = await fetchOrchestrationApi(`/orchestration/tasks/${id}/dependencies`);
      return Array.isArray(json) ? json : json?.data || [];
    },

    /**
     * Get subtasks of a specific task
     * @param id - Task UUID
     */
    getSubtasks: async (id: string): Promise<OrchestrationTask[]> => {
      const json = await fetchOrchestrationApi(`/orchestration/tasks/${id}/subtasks`);
      return Array.isArray(json) ? json : json?.data || [];
    },

    /**
     * Create a new task
     * @param data - Task creation parameters
     */
    create: async (data: CreateTaskRequest): Promise<{ task: OrchestrationTask }> => {
      const json = await fetchOrchestrationApi('/orchestration/tasks', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return { task: json };
    },

    /**
     * Update an existing task
     * @param id - Task UUID
     * @param data - Task update parameters
     */
    update: async (
      id: string,
      data: UpdateTaskRequest
    ): Promise<{ task: OrchestrationTask }> => {
      const json = await fetchOrchestrationApi(`/orchestration/tasks/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      return { task: json };
    },

    /**
     * Delete a task
     * @param id - Task UUID
     */
    delete: async (id: string): Promise<void> => {
      await fetchOrchestrationApi(`/orchestration/tasks/${id}`, {
        method: 'DELETE',
      });
    },
  },

  /**
   * Metrics and Analytics
   */
  metrics: {
    /**
     * Get current aggregated metrics
     */
    get: async (): Promise<MetricsAggregateResponse> => {
      const json = await fetchOrchestrationApi('/orchestration/metrics');
      return { metrics: json.data || [], pagination: json.pagination } as unknown as MetricsAggregateResponse;
    },

    /**
     * Get aggregated metrics for a specific time period
     * @param period - Time period (e.g., '1h', '24h', '7d', '30d')
     */
    getAggregated: async (period: string): Promise<MetricsAggregateResponse> => {
      return fetchOrchestrationApi(`/orchestration/metrics/aggregate?period=${period}`);
    },
  },

  /**
   * Event Stream and History
   */
  events: {
    /**
     * List events with pagination and optional filtering
     * @param params - Pagination and filter parameters
     */
    list: async (params?: {
      page?: number;
      limit?: number;
      category?: EventCategory;
    }): Promise<EventsListResponse> => {
      const searchParams = new URLSearchParams();
      if (params?.page) searchParams.append('page', params.page.toString());
      if (params?.limit) searchParams.append('limit', params.limit.toString());
      if (params?.category) searchParams.append('category', params.category);

      const query = searchParams.toString();
      const endpoint = query ? `/orchestration/events?${query}` : '/orchestration/events';

      const json = await fetchOrchestrationApi(endpoint);
      return { events: json.data || [], total: json.pagination?.total || 0 };
    },

    /**
     * Get Server-Sent Events (SSE) stream for real-time updates
     * @returns EventSource for listening to real-time events
     */
    getStream: (): EventSource => {
      const token = localStorage.getItem('auth_token');
      const url = `${API_BASE_URL}/orchestration/events/stream`;

      // EventSource doesn't support custom headers, so we pass token as query param
      const urlWithAuth = token ? `${url}?token=${encodeURIComponent(token)}` : url;

      return new EventSource(urlWithAuth);
    },
  },

  /**
   * Run History
   */
  runs: {
    /**
     * Get details of a specific run
     * @param id - Run UUID
     */
    get: async (id: string): Promise<{ run: OrchestrationRun }> => {
      const json = await fetchOrchestrationApi(`/orchestration/runs/${id}`);
      return { run: json };
    },

    /**
     * Get all runs for a specific agent
     * @param agentId - Agent UUID
     * @param limit - Maximum number of runs to return
     */
    getByAgent: async (agentId: string, limit?: number): Promise<{ runs: OrchestrationRun[] }> => {
      const query = limit !== undefined ? `?limit=${limit}` : '';
      const json = await fetchOrchestrationApi(`/orchestration/agents/${agentId}/runs${query}`);
      return { runs: Array.isArray(json) ? json : json.data || [] };
    },
  },

  /**
   * Settings Management
   */
  settings: {
    /**
     * List all orchestration settings
     */
    list: async (): Promise<SettingsListResponse> => {
      const json = await fetchOrchestrationApi('/orchestration/settings');
      return { data: json.data || [] };
    },

    /**
     * Get a specific setting by key
     * @param key - Setting key
     */
    get: async (key: string): Promise<OrchestrationSetting> => {
      const json = await fetchOrchestrationApi(`/orchestration/settings/${key}`);
      return json;
    },

    /**
     * Update a setting value
     * @param key - Setting key
     * @param value - New setting value
     */
    update: async (key: string, value: Record<string, any>): Promise<OrchestrationSetting> => {
      const json = await fetchOrchestrationApi(`/orchestration/settings/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ value }),
      });
      return json;
    },
  },

  /**
   * System Health
   */
  system: {
    /**
     * Get overall system status (agents, errors, rate limits)
     */
    status: async (): Promise<SystemStatusResponse> => {
      return fetchOrchestrationApi('/orchestration/system/status');
    },
  },
};
