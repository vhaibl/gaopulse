import Database from 'better-sqlite3';
import { logger } from '../utils/logger';
import path from 'path';

// Types
export interface CachedIssue {
  id: string;
  repository_id: string;
  provider_issue_id: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  author: string;
  labels: string; // JSON array
  assignees: string; // JSON array
  created_at_provider: number;
  updated_at_provider: number;
  closed_at_provider: number | null;
  cached_at: number;
  etag: string | null;
}

export interface CachedPullRequest {
  id: string;
  repository_id: string;
  provider_pr_id: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed' | 'merged';
  author: string;
  source_branch: string;
  target_branch: string;
  labels: string; // JSON array
  assignees: string; // JSON array
  created_at_provider: number;
  updated_at_provider: number;
  merged_at_provider: number | null;
  cached_at: number;
  etag: string | null;
}

export interface CacheSyncMetadata {
  repository_id: string;
  issues_etag: string | null;
  issues_last_sync_at: number | null;
  issues_sync_status: 'pending' | 'running' | 'completed' | 'failed';
  pull_requests_etag: string | null;
  pull_requests_last_sync_at: number | null;
  pull_requests_sync_status: 'pending' | 'running' | 'completed' | 'failed';
  created_at: number;
  updated_at: number;
}

export interface LinkedPR {
  prNumber: number;
  keyword: string; // 'fixes', 'closes', 'resolves', etc.
}

/**
 * SQLite Cache Service
 * Handles local caching of issues and pull requests with ETag support
 */
export class CacheService {
  private db: Database.Database;

  constructor(dbPath: string = path.join(process.cwd(), 'cache.db')) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('cache_size = -10000');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('temp_store = MEMORY');

    logger.info('SQLite cache database initialized', { dbPath });
  }

  /**
   * Initialize database schema
   */
  initSchema(): void {
    const schemaPath = path.join(__dirname, '../../schema.sql');
    const schema = require('fs').readFileSync(schemaPath, 'utf-8');
    this.db.exec(schema);
    logger.info('Cache schema initialized');
  }

  // ============================================================================
  // SYNC METADATA
  // ============================================================================

  /**
   * Get sync metadata for a repository
   */
  getSyncMetadata(repositoryId: string): CacheSyncMetadata | null {
    const stmt = this.db.prepare(`
      SELECT * FROM cache_sync_metadata WHERE repository_id = ?
    `);
    return stmt.get(repositoryId) as CacheSyncMetadata | null;
  }

  /**
   * Update sync metadata for issues
   */
  updateIssuesSyncMetadata(
    repositoryId: string,
    etag: string | null,
    status: 'pending' | 'running' | 'completed' | 'failed'
  ): void {
    const stmt = this.db.prepare(`
      INSERT INTO cache_sync_metadata (
        repository_id, issues_etag, issues_last_sync_at, issues_sync_status, updated_at
      ) VALUES (?, ?, ?, ?, unixepoch())
      ON CONFLICT(repository_id) DO UPDATE SET
        issues_etag = excluded.issues_etag,
        issues_last_sync_at = excluded.issues_last_sync_at,
        issues_sync_status = excluded.issues_sync_status,
        updated_at = unixepoch()
    `);
    stmt.run(repositoryId, etag, Math.floor(Date.now() / 1000), status);
    logger.debug('Updated issues sync metadata', { repositoryId, etag, status });
  }

  /**
   * Update sync metadata for pull requests
   */
  updatePullRequestsSyncMetadata(
    repositoryId: string,
    etag: string | null,
    status: 'pending' | 'running' | 'completed' | 'failed'
  ): void {
    const stmt = this.db.prepare(`
      INSERT INTO cache_sync_metadata (
        repository_id, pull_requests_etag, pull_requests_last_sync_at, pull_requests_sync_status, updated_at
      ) VALUES (?, ?, ?, ?, unixepoch())
      ON CONFLICT(repository_id) DO UPDATE SET
        pull_requests_etag = excluded.pull_requests_etag,
        pull_requests_last_sync_at = excluded.pull_requests_last_sync_at,
        pull_requests_sync_status = excluded.pull_requests_sync_status,
        updated_at = unixepoch()
    `);
    stmt.run(repositoryId, etag, Math.floor(Date.now() / 1000), status);
    logger.debug('Updated PRs sync metadata', { repositoryId, etag, status });
  }

  // ============================================================================
  // ISSUES CACHE
  // ============================================================================

  /**
   * Cache a single issue
   */
  cacheIssue(issue: Omit<CachedIssue, 'cached_at'>): void {
    const stmt = this.db.prepare(`
      INSERT INTO cached_issues (
        id, repository_id, provider_issue_id, title, body, state, author,
        labels, assignees, created_at_provider, updated_at_provider,
        closed_at_provider, etag
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(repository_id, provider_issue_id) DO UPDATE SET
        title = excluded.title,
        body = excluded.body,
        state = excluded.state,
        author = excluded.author,
        labels = excluded.labels,
        assignees = excluded.assignees,
        created_at_provider = excluded.created_at_provider,
        updated_at_provider = excluded.updated_at_provider,
        closed_at_provider = excluded.closed_at_provider,
        cached_at = unixepoch(),
        etag = excluded.etag
    `);

    stmt.run(
      issue.id,
      issue.repository_id,
      issue.provider_issue_id,
      issue.title,
      issue.body,
      issue.state,
      issue.author,
      issue.labels,
      issue.assignees,
      issue.created_at_provider,
      issue.updated_at_provider,
      issue.closed_at_provider,
      issue.etag
    );
  }

  /**
   * Cache multiple issues in a transaction
   */
  cacheIssues(issues: Array<Omit<CachedIssue, 'cached_at'>>): void {
    const transaction = this.db.transaction((issueList: Array<Omit<CachedIssue, 'cached_at'>>) => {
      for (const issue of issueList) {
        this.cacheIssue(issue);
      }
    });

    transaction(issues);
    logger.info('Cached issues', { count: issues.length });
  }

  /**
   * Get cached issue by repository and issue number
   */
  getCachedIssue(repositoryId: string, issueNumber: number): CachedIssue | null {
    const stmt = this.db.prepare(`
      SELECT * FROM cached_issues
      WHERE repository_id = ? AND provider_issue_id = ?
    `);
    return stmt.get(repositoryId, issueNumber) as CachedIssue | null;
  }

  /**
   * Get all cached issues for a repository
   */
  getCachedIssues(
    repositoryId: string,
    options: {
      state?: 'open' | 'closed' | 'all';
      limit?: number;
      offset?: number;
    } = {}
  ): CachedIssue[] {
    let query = 'SELECT * FROM cached_issues WHERE repository_id = ?';
    const params: any[] = [repositoryId];

    if (options.state && options.state !== 'all') {
      query += ' AND state = ?';
      params.push(options.state);
    }

    query += ' ORDER BY updated_at_provider DESC';

    if (options.limit) {
      query += ' LIMIT ?';
      params.push(options.limit);

      if (options.offset) {
        query += ' OFFSET ?';
        params.push(options.offset);
      }
    }

    const stmt = this.db.prepare(query);
    return stmt.all(...params) as CachedIssue[];
  }

  /**
   * Search issues using full-text search
   */
  searchIssues(repositoryId: string, searchQuery: string): CachedIssue[] {
    const stmt = this.db.prepare(`
      SELECT i.* FROM cached_issues i
      INNER JOIN cached_issues_fts fts ON i.rowid = fts.rowid
      WHERE i.repository_id = ? AND cached_issues_fts MATCH ?
      ORDER BY rank
    `);
    return stmt.all(repositoryId, searchQuery) as CachedIssue[];
  }

  /**
   * Delete cached issue
   */
  deleteCachedIssue(repositoryId: string, issueNumber: number): void {
    const stmt = this.db.prepare(`
      DELETE FROM cached_issues
      WHERE repository_id = ? AND provider_issue_id = ?
    `);
    stmt.run(repositoryId, issueNumber);
  }

  // ============================================================================
  // PULL REQUESTS CACHE
  // ============================================================================

  /**
   * Cache a single pull request
   */
  cachePullRequest(pr: Omit<CachedPullRequest, 'cached_at'>): void {
    const stmt = this.db.prepare(`
      INSERT INTO cached_pull_requests (
        id, repository_id, provider_pr_id, title, body, state, author,
        source_branch, target_branch, labels, assignees, created_at_provider,
        updated_at_provider, merged_at_provider, etag
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(repository_id, provider_pr_id) DO UPDATE SET
        title = excluded.title,
        body = excluded.body,
        state = excluded.state,
        author = excluded.author,
        source_branch = excluded.source_branch,
        target_branch = excluded.target_branch,
        labels = excluded.labels,
        assignees = excluded.assignees,
        created_at_provider = excluded.created_at_provider,
        updated_at_provider = excluded.updated_at_provider,
        merged_at_provider = excluded.merged_at_provider,
        cached_at = unixepoch(),
        etag = excluded.etag
    `);

    stmt.run(
      pr.id,
      pr.repository_id,
      pr.provider_pr_id,
      pr.title,
      pr.body,
      pr.state,
      pr.author,
      pr.source_branch,
      pr.target_branch,
      pr.labels,
      pr.assignees,
      pr.created_at_provider,
      pr.updated_at_provider,
      pr.merged_at_provider,
      pr.etag
    );
  }

  /**
   * Cache multiple pull requests in a transaction
   */
  cachePullRequests(prs: Array<Omit<CachedPullRequest, 'cached_at'>>): void {
    const transaction = this.db.transaction((prList: Array<Omit<CachedPullRequest, 'cached_at'>>) => {
      for (const pr of prList) {
        this.cachePullRequest(pr);
      }
    });

    transaction(prs);
    logger.info('Cached pull requests', { count: prs.length });
  }

  /**
   * Get cached pull request by repository and PR number
   */
  getCachedPullRequest(repositoryId: string, prNumber: number): CachedPullRequest | null {
    const stmt = this.db.prepare(`
      SELECT * FROM cached_pull_requests
      WHERE repository_id = ? AND provider_pr_id = ?
    `);
    return stmt.get(repositoryId, prNumber) as CachedPullRequest | null;
  }

  /**
   * Get all cached pull requests for a repository
   */
  getCachedPullRequests(
    repositoryId: string,
    options: {
      state?: 'open' | 'closed' | 'merged' | 'all';
      limit?: number;
      offset?: number;
    } = {}
  ): CachedPullRequest[] {
    let query = 'SELECT * FROM cached_pull_requests WHERE repository_id = ?';
    const params: any[] = [repositoryId];

    if (options.state && options.state !== 'all') {
      query += ' AND state = ?';
      params.push(options.state);
    }

    query += ' ORDER BY updated_at_provider DESC';

    if (options.limit) {
      query += ' LIMIT ?';
      params.push(options.limit);

      if (options.offset) {
        query += ' OFFSET ?';
        params.push(options.offset);
      }
    }

    const stmt = this.db.prepare(query);
    return stmt.all(...params) as CachedPullRequest[];
  }

  /**
   * Search pull requests using full-text search
   */
  searchPullRequests(repositoryId: string, searchQuery: string): CachedPullRequest[] {
    const stmt = this.db.prepare(`
      SELECT pr.* FROM cached_pull_requests pr
      INNER JOIN cached_pull_requests_fts fts ON pr.rowid = fts.rowid
      WHERE pr.repository_id = ? AND cached_pull_requests_fts MATCH ?
      ORDER BY rank
    `);
    return stmt.all(repositoryId, searchQuery) as CachedPullRequest[];
  }

  /**
   * Delete cached pull request
   */
  deleteCachedPullRequest(repositoryId: string, prNumber: number): void {
    const stmt = this.db.prepare(`
      DELETE FROM cached_pull_requests
      WHERE repository_id = ? AND provider_pr_id = ?
    `);
    stmt.run(repositoryId, prNumber);
  }

  // ============================================================================
  // CACHE STATISTICS
  // ============================================================================

  /**
   * Record cache operation for statistics
   */
  recordCacheOperation(
    repositoryId: string,
    cacheType: 'issues' | 'pull_requests',
    operation: 'hit' | 'miss' | 'write' | 'invalidate'
  ): void {
    const stmt = this.db.prepare(`
      INSERT INTO cache_statistics (repository_id, cache_type, operation, timestamp)
      VALUES (?, ?, ?, unixepoch())
      ON CONFLICT(repository_id, cache_type, operation, timestamp) DO UPDATE SET
        count = count + 1
    `);
    stmt.run(repositoryId, cacheType, operation);
  }

  /**
   * Get cache statistics
   */
  getCacheStatistics(repositoryId: string, cacheType: 'issues' | 'pull_requests'): any[] {
    const stmt = this.db.prepare(`
      SELECT operation, SUM(count) as total_count
      FROM cache_statistics
      WHERE repository_id = ? AND cache_type = ?
      GROUP BY operation
    `);
    return stmt.all(repositoryId, cacheType);
  }

  // ============================================================================
  // UTILITY METHODS
  // ============================================================================

  /**
   * Clear all cache for a repository
   */
  clearRepositoryCache(repositoryId: string): void {
    const transaction = this.db.transaction(() => {
      this.db.prepare('DELETE FROM cached_issues WHERE repository_id = ?').run(repositoryId);
      this.db.prepare('DELETE FROM cached_pull_requests WHERE repository_id = ?').run(repositoryId);
      this.db.prepare('DELETE FROM cache_sync_metadata WHERE repository_id = ?').run(repositoryId);
      this.db.prepare('DELETE FROM cache_statistics WHERE repository_id = ?').run(repositoryId);
    });

    transaction();
    logger.info('Cleared repository cache', { repositoryId });
  }

  /**
   * Get stale cache entries (not synced in 24 hours)
   */
  getStaleRepositories(): Array<{ repository_id: string; issues_age_seconds: number; prs_age_seconds: number }> {
    const stmt = this.db.prepare(`
      SELECT * FROM stale_cache_entries
    `);
    return stmt.all() as Array<{ repository_id: string; issues_age_seconds: number; prs_age_seconds: number }>;
  }

  /**
   * Close database connection
   */
  close(): void {
    this.db.close();
    logger.info('Cache database closed');
  }
}

export default CacheService;
