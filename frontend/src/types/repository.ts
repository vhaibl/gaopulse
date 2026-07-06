export interface Repository {
  id: string;
  project_id: string;
  provider: 'github' | 'gitcode';
  url: string;
  display_name: string;
  owner_name: string;
  repo_name: string;
  description?: string;
  is_validated: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateRepositoryInput {
  project_id: string;
  provider: 'github' | 'gitcode';
  url: string;
  display_name: string;
  token: string;
  owner_name: string;
  repo_name: string;
  description?: string;
}

export interface ValidationStatus {
  status: 'idle' | 'validating' | 'success' | 'error';
  message?: string;
}
