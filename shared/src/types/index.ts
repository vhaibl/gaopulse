// Shared types for GaoPulse

export enum UserRole {
  OWNER = 'owner',
  EDITOR = 'editor',
  VIEWER = 'viewer'
}

export enum RepositoryProvider {
  GITHUB = 'github',
  GITCODE = 'gitcode'
}

export enum IssueState {
  OPEN = 'open',
  CLOSED = 'closed'
}

export enum PullRequestState {
  OPEN = 'open',
  CLOSED = 'closed',
  MERGED = 'merged'
}

export enum SyncType {
  ISSUES = 'issues',
  PULL_REQUESTS = 'pull_requests',
  FULL = 'full'
}

export enum SyncStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

export interface User {
  id: string;
  email: string;
  username: string;
  is_demo_user: boolean;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  role: UserRole;
  joined_at: string;
}

export interface Repository {
  id: string;
  project_id: string;
  provider: RepositoryProvider;
  url: string;
  display_name: string;
  owner_name: string;
  repo_name: string;
  is_validated: boolean;
  last_sync_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Issue {
  id: string;
  repository_id: string;
  provider_issue_id: number;
  title: string;
  body: string;
  state: IssueState;
  author: string;
  labels: string[];
  assignees: string[];
  created_at_provider: string;
  updated_at_provider: string;
  closed_at_provider: string | null;
  cached_at: string;
  etag: string | null;
}

export interface PullRequest {
  id: string;
  repository_id: string;
  provider_pr_id: number;
  title: string;
  body: string;
  state: PullRequestState;
  author: string;
  source_branch: string;
  target_branch: string;
  labels: string[];
  assignees: string[];
  created_at_provider: string;
  updated_at_provider: string;
  merged_at_provider: string | null;
  cached_at: string;
  etag: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

// Re-export orchestration types
export * from './orchestration';
