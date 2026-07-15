const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
// The public URL already proxies through /api, so strip a trailing /api to avoid double prefixes
const API_BASE_URL = rawApiUrl.replace(/\/api\/?$/, '');

let isRedirecting = false;

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public details?: any
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Handle authentication failures by clearing token and redirecting to login
 * Called when API returns 401 Unauthorized or 403 Forbidden
 */
export function handleAuthFailure() {
  if (isRedirecting) return; // Prevent multiple redirects

  const currentPath = window.location.pathname;
  if (currentPath === '/login' || currentPath === '/register' || currentPath.startsWith('/auth/callback')) {
    return; // Already on a public auth page - don't redirect
  }

  isRedirecting = true;

  try {
    // Clear localStorage token
    localStorage.removeItem('auth_token');

    // Sign out from Supabase (clears session)
    import('./supabase').then(({ browserClient }) => {
      try {
        browserClient.auth.signOut();
      } catch (e) {
        // SignOut might fail if already signed out
        console.warn('Sign out failed:', e);
      }
    });

    // Redirect to login page with current path as redirect param
    const currentPath = window.location.pathname;
    const loginUrl = new URL('/login', window.location.origin);
    if (currentPath !== '/login' && currentPath !== '/register') {
      loginUrl.searchParams.set('redirect', currentPath);
    }
    window.location.href = loginUrl.toString();
  } catch (error) {
    isRedirecting = false;
    console.error('Auth failure handling error:', error);
  }
}

async function fetchApi(
  endpoint: string,
  options: RequestInit = {}
): Promise<any> {
  // Get token from Supabase session (preferred) or fallback to localStorage
  let token = localStorage.getItem('auth_token');

  try {
    const { browserClient } = await import('./supabase');
    const { data: { session } } = await browserClient.auth.getSession();
    if (session?.access_token) {
      token = session.access_token;
    }
  } catch (error) {
    console.warn('Failed to get Supabase session, using localStorage token:', error);
  }

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  // Handle authentication failures (expired/invalid token)
  if (response.status === 401 || response.status === 403) {
    handleAuthFailure();
    throw new ApiError(
      'Authentication failed. Redirecting to login...',
      response.status
    );
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      error: 'Unknown error',
      message: response.statusText,
    }));

    throw new ApiError(
      errorData.message || errorData.error || 'Request failed',
      response.status,
      // Carry the full response body so callers can inspect structured
      // payloads (e.g. 409 conflict: { conflict: true, latest_version })
      errorData.details !== undefined ? errorData.details : errorData
    );
  }

  return response.json();
}

export const api = {
  auth: {
    demoLogin: async () => {
      // Don't use fetchApi for demo login - we don't have a token yet
      const response = await fetch(`${API_BASE_URL}/api/auth/demo-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({
          error: 'Unknown error',
          message: response.statusText,
        }));

        throw new ApiError(
          errorData.message || errorData.error || 'Demo login failed',
          response.status,
          errorData.details !== undefined ? errorData.details : errorData
        );
      }

      return response.json();
    },

    getGitcodeStartUrl: () => {
      return `${API_BASE_URL}/api/auth/oauth/gitcode/start`;
    },

    gitcodeCallback: async (code: string, state: string) => {
      const response = await fetch(`${API_BASE_URL}/api/auth/oauth/gitcode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code, state }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({
          error: 'Unknown error',
          message: response.statusText,
        }));

        throw new ApiError(
          errorData.message || errorData.error || 'GitCode authentication failed',
          response.status,
          errorData.details !== undefined ? errorData.details : errorData
        );
      }

      return response.json();
    },
  },

  repositories: {
    create: async (data: any) => {
      return fetchApi('/api/repositories', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    listByProject: async (projectId: string) => {
      return fetchApi(`/api/projects/${projectId}/repositories`);
    },

    delete: async (id: string) => {
      return fetchApi(`/api/repositories/${id}`, {
        method: 'DELETE',
      });
    },
  },

  documents: {
    listByProject: async (projectId: string) => {
      return fetchApi(`/api/projects/${projectId}/documents`);
    },

    create: async (
      projectId: string,
      data: { title: string; slug?: string; content?: string }
    ) => {
      return fetchApi(`/api/projects/${projectId}/documents`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    get: async (id: string) => {
      return fetchApi(`/api/documents/${id}`);
    },

    update: async (id: string, data: { title?: string; slug?: string }) => {
      return fetchApi(`/api/documents/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    remove: async (id: string) => {
      return fetchApi(`/api/documents/${id}`, {
        method: 'DELETE',
      });
    },

    createVersion: async (
      id: string,
      data: { content: string; base_version: number }
    ) => {
      // On 409 the thrown ApiError.details carries { conflict: true, latest_version }
      return fetchApi(`/api/documents/${id}/versions`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    listVersions: async (id: string) => {
      return fetchApi(`/api/documents/${id}/versions`);
    },

    getVersion: async (id: string, versionNumber: number) => {
      return fetchApi(`/api/documents/${id}/versions/${versionNumber}`);
    },

    restoreVersion: async (id: string, versionNumber: number) => {
      return fetchApi(`/api/documents/${id}/restore/${versionNumber}`, {
        method: 'POST',
      });
    },

    listComments: async (id: string) => {
      return fetchApi(`/api/documents/${id}/comments`);
    },

    createComment: async (
      id: string,
      data: {
        content: string;
        version_id: string;
        text_selection?: {
          start_offset: number;
          end_offset: number;
          selected_text: string;
          version_number: number;
        };
      }
    ) => {
      return fetchApi(`/api/documents/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    updateComment: async (commentId: string, data: { content: string }) => {
      return fetchApi(`/api/comments/${commentId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    deleteComment: async (commentId: string) => {
      return fetchApi(`/api/comments/${commentId}`, {
        method: 'DELETE',
      });
    },
  },

  validation: {
    validateToken: async (
      projectId: string,
      data: { provider: string; url: string; token: string }
    ) => {
      return fetchApi(`/api/projects/${projectId}/validate-token`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    markValidated: async (repositoryId: string) => {
      return fetchApi(`/api/repositories/${repositoryId}/validate`, {
        method: 'PATCH',
      });
    },
  },

  orchestration: {
    // Agents
    listAgents: async () => {
      return fetchApi('/api/orchestration/agents');
    },

    getAgent: async (id: string) => {
      return fetchApi(`/api/orchestration/agents/${id}`);
    },

    spawnAgent: async (data: { role: string; task_id?: string }) => {
      return fetchApi('/api/orchestration/agents', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    killAgent: async (id: string) => {
      return fetchApi(`/api/orchestration/agents/${id}`, {
        method: 'DELETE',
      });
    },

    updateHeartbeat: async (id: string) => {
      return fetchApi(`/api/orchestration/agents/${id}/heartbeat`, {
        method: 'PATCH',
      });
    },

    getAgentRuns: async (agentId: string, limit?: number) => {
      const params = new URLSearchParams();
      if (limit) params.append('limit', limit.toString());
      const queryString = params.toString();
      return fetchApi(`/api/orchestration/agents/${agentId}/runs${queryString ? `?${queryString}` : ''}`);
    },

    // Tasks
    listTasks: async (filters?: { status?: string; role?: string }) => {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.role) params.append('role', filters.role);
      const queryString = params.toString();
      return fetchApi(`/api/orchestration/tasks${queryString ? `?${queryString}` : ''}`);
    },

    getTask: async (id: string) => {
      return fetchApi(`/api/orchestration/tasks/${id}`);
    },

    createTask: async (data: {
      title: string;
      description?: string;
      kind?: string;
      priority?: number;
      parent_id?: string;
      dependencies?: string[];
    }) => {
      return fetchApi('/api/orchestration/tasks', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    updateTask: async (id: string, data: Partial<{
      title: string;
      description: string;
      status: string;
      priority: number;
    }>) => {
      return fetchApi(`/api/orchestration/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
    },

    deleteTask: async (id: string) => {
      return fetchApi(`/api/orchestration/tasks/${id}`, {
        method: 'DELETE',
      });
    },

    // Metrics
    getMetrics: async () => {
      return fetchApi('/api/orchestration/metrics');
    },

    getAggregatedMetrics: async (period = '7d') => {
      return fetchApi(`/api/orchestration/metrics/aggregate?period=${period}`);
    },

    // Events
    listEvents: async (filters?: { category?: string; limit?: number; offset?: number }) => {
      const params = new URLSearchParams();
      if (filters?.category) params.append('category', filters.category);
      if (filters?.limit) params.append('limit', filters.limit.toString());
      if (filters?.offset) params.append('offset', filters.offset.toString());
      const queryString = params.toString();
      return fetchApi(`/api/orchestration/events${queryString ? `?${queryString}` : ''}`);
    },
  },

  // Sync jobs
  sync: {
    /** Get active (pending/running) sync jobs for the current user across all repositories */
    getActiveJobs: async () => {
      return fetchApi('/api/repositories/sync-jobs/active');
    },

    /** Get sync job history for a specific repository */
    getRepositoryJobs: async (repositoryId: string, limit = 10) => {
      return fetchApi(`/api/repositories/${repositoryId}/sync-jobs?limit=${limit}`);
    },

    /** Get details for a single sync job */
    getJobDetails: async (jobId: string) => {
      return fetchApi(`/api/repositories/sync-jobs/${jobId}`);
    },

    /** Retry a failed sync job */
    retryJob: async (jobId: string) => {
      return fetchApi(`/api/repositories/sync-jobs/${jobId}/retry`, {
        method: 'POST',
      });
    },

    /** Cancel a running or pending sync job */
    cancelJob: async (jobId: string) => {
      return fetchApi(`/api/repositories/sync-jobs/${jobId}/cancel`, {
        method: 'POST',
      });
    },
  },

  invitations: {
    /** Create a new project invitation */
    create: async (
      projectId: string,
      data: { inviteeEmail: string; role: 'editor' | 'viewer' }
    ) => {
      return fetchApi(`/api/projects/${projectId}/invitations`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    /** List all pending invitations for current user */
    listMine: async () => {
      return fetchApi('/api/invitations');
    },

    /** Accept an invitation */
    accept: async (invitationId: string) => {
      return fetchApi(`/api/invitations/${invitationId}/accept`, {
        method: 'POST',
      });
    },

    /** Decline an invitation */
    decline: async (invitationId: string) => {
      return fetchApi(`/api/invitations/${invitationId}/decline`, {
        method: 'POST',
      });
    },

    /** Cancel an invitation (inviter only) */
    cancel: async (invitationId: string) => {
      return fetchApi(`/api/invitations/${invitationId}`, {
        method: 'DELETE',
      });
    },
  },
};
