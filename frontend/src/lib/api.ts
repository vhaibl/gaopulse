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
      errorData.details
    );
  }

  return response.json();
}

export const api = {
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
