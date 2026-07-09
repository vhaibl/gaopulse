const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
// The public URL already proxies through /api, so strip a trailing /api to avoid double prefixes
const API_BASE_URL = rawApiUrl.replace(/\/api\/?$/, '');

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

async function fetchApi(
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
};
