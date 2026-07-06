import Database from 'better-sqlite3';
import { logger } from '../utils/logger';
import path from 'path';
import fs from 'fs';

// Types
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
  labels: string; // JSON array as string
  assignees: string; // JSON array as string
  created_at_provider: number; // Unix timestamp
  updated_at_provider: number; // Unix timestamp
  merged_at_provider: number | null; // Unix timestamp
  cached_at: number; // Unix timestamp
  etag: string | null;
}

export interface PullRequestInput {
  provider_pr_id: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed' | 'merged';
  author: string;
  source_branch: string;
  target_branch: string;
  labels: string[];
  assignees: string[];
  created_at_provider: string | number;
  updated_at_provider: string | number;
  merged_at_provider?: string | number | null;
}

export interface PullRequestWithLinkedIssues extends CachedPullRequest {
  linked_issues: LinkedIssue[];
}

export interface LinkedIssue {
  issue_number: number;
  relation_type: 'fixes' | 'closes' | 'resolves' | 'references';
  repository_id: string;
}

export interface CacheSyncMetadata {
  repository_id: string;
  pull_requests_etag: string | null;
  pull_requests_last_sync_at: number | null;
  pull_requests_sync_status: 'pending' | 'running' | 'completed' | 'failed';
}

export interface CacheStatistics {
  operation: 'hit' | 'miss' | 'write' | 'invalidate';
  timestamp: number;
}

/**
 * Pull Request Cache Service
 * Manages SQLite-based caching for pull requests with ETag support and linked issue extraction
 */
export class PRCacheService {
  private db: Database.Database;
  private readonly dbPath: string;

  constructor(dbPath?: string) {
    // Default to backend/cache/pr_cache.db
    this.dbPath = dbPath || path.join(__dirname, '../../cache/pr_cache.db');

    // Ensure cache directory exists
    const cacheDir = path.dirname(this.dbPath);
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }

    // Initialize database
    this.db = new Database(this.dbPath);
    this.initializeSchema();

    logger.info('PR Cache Service initialized', { dbPath: this.dbPath });
  }

  /**
   * Initialize database schema from schema.sql
   */
  private initializeSchema(): void {
    try {
      const schemaPath = path.join(__dirname, '../../schema.sql');

      if (fs.existsSync(schemaPath)) {
        const schema = fs.readFileSync(schemaPath, 'utf8');
        this.db.exec(schema);
        logger.info('Database schema initialized from schema.sql');
      } else {
        logger.warn('schema.sql not found, creating minimal schema');
        this.createMinimalSchema();
      }
    } catch (error) {
      logger.error('Failed to initialize schema', { error });
      throw error;
    }
  }

  /**
   * Create minimal schema if schema.sql is not available
   */
  private createMinimalSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cached_pull_requests (
        id TEXT PRIMARY KEY NOT NULL,
        repository_id TEXT NOT NULL,
        provider_pr_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        body TEXT,
        state TEXT NOT NULL CHECK(state IN ('open', 'closed', 'merged')),
        author TEXT NOT NULL,
        source_branch TEXT NOT NULL,
        target_branch TEXT NOT NULL,
        labels TEXT,
        assignees TEXT,
        created_at_provider INTEGER NOT NULL,
        updated_at_provider INTEGER NOT NULL,
        merged_at_provider INTEGER,
        cached_at INTEGER NOT NULL DEFAULT (unixepoch()),
        etag TEXT,
        UNIQUE(repository_id, provider_pr_id)
      );

      CREATE TABLE IF NOT EXISTS cache_sync_metadata (
        repository_id TEXT PRIMARY KEY NOT NULL,
        issues_etag TEXT,
        issues_last_sync_at INTEGER,
        issues_sync_status TEXT DEFAULT 'pending',
        pull_requests_etag TEXT,
        pull_requests_last_sync_at INTEGER,
        pull_requests_sync_status TEXT DEFAULT 'pending',
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      );

      CREATE TABLE IF NOT EXISTS cache_statistics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        repository_id TEXT NOT NULL,
        cache_type TEXT NOT NULL CHECK(cache_type IN ('issues', 'pull_requests')),
        operation TEXT NOT NULL CHECK(operation IN ('hit', 'miss', 'write', 'invalidate')),
        count INTEGER NOT NULL DEFAULT 1,
        timestamp INTEGER NOT NULL DEFAULT (unixepoch()),
        UNIQUE(repository_id, cache_type, operation, timestamp)
      );
    `);
  }

  /**
   * Get a pull request from cache
   */
  getPullRequest(repositoryId: string, prNumber: number): CachedPullRequest | null {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM cached_pull_requests
        WHERE repository_id = ? AND provider_pr_id = ?
      `);

      const result = stmt.get(repositoryId, prNumber) as CachedPullRequest | undefined;

      if (result) {
        this.recordStatistic(repositoryId, 'hit');
        logger.debug('Cache hit for PR', { repositoryId, prNumber });
        return result;
      }

      this.recordStatistic(repositoryId, 'miss');
      logger.debug('Cache miss for PR', { repositoryId, prNumber });
      return null;
    } catch (error) {
      logger.error('Failed to get PR from cache', { repositoryId, prNumber, error });
      throw error;
    }
  }

  /**
   * Get all pull requests for a repository
   */
  getPullRequests(
    repositoryId: string,
    filters?: {
      state?: 'open' | 'closed' | 'merged';
      limit?: number;
      offset?: number;
    }
  ): CachedPullRequest[] {
    try {
      let sql = `
        SELECT * FROM cached_pull_requests
        WHERE repository_id = ?
      `;
      const params: any[] = [repositoryId];

      if (filters?.state) {
        sql += ' AND state = ?';
        params.push(filters.state);
      }

      sql += ' ORDER BY updated_at_provider DESC';

      if (filters?.limit) {
        sql += ' LIMIT ?';
        params.push(filters.limit);
      }

      if (filters?.offset) {
        sql += ' OFFSET ?';
        params.push(filters.offset);
      }

      const stmt = this.db.prepare(sql);
      const results = stmt.all(...params) as CachedPullRequest[];

      logger.debug('Retrieved PRs from cache', {
        repositoryId,
        count: results.length,
        filters,
      });

      return results;
    } catch (error) {
      logger.error('Failed to get PRs from cache', { repositoryId, error });
      throw error;
    }
  }

  /**
   * Store or update a pull request in cache
   */
  storePullRequest(
    repositoryId: string,
    pr: PullRequestInput,
    etag?: string
  ): void {
    try {
      const id = `${repositoryId}:pr:${pr.provider_pr_id}`;
      const now = Math.floor(Date.now() / 1000);

      const stmt = this.db.prepare(`
        INSERT INTO cached_pull_requests (
          id, repository_id, provider_pr_id, title, body, state,
          author, source_branch, target_branch, labels, assignees,
          created_at_provider, updated_at_provider, merged_at_provider,
          cached_at, etag
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
          cached_at = excluded.cached_at,
          etag = excluded.etag
      `);

      stmt.run(
        id,
        repositoryId,
        pr.provider_pr_id,
        pr.title,
        pr.body,
        pr.state,
        pr.author,
        pr.source_branch,
        pr.target_branch,
        JSON.stringify(pr.labels),
        JSON.stringify(pr.assignees),
        this.toUnixTimestamp(pr.created_at_provider),
        this.toUnixTimestamp(pr.updated_at_provider),
        pr.merged_at_provider ? this.toUnixTimestamp(pr.merged_at_provider) : null,
        now,
        etag || null
      );

      this.recordStatistic(repositoryId, 'write');
      logger.debug('Stored PR in cache', {
        repositoryId,
        prNumber: pr.provider_pr_id,
        etag,
      });
    } catch (error) {
      logger.error('Failed to store PR in cache', {
        repositoryId,
        prNumber: pr.provider_pr_id,
        error,
      });
      throw error;
    }
  }

  /**
   * Store multiple pull requests in a transaction
   */
  storePullRequests(
    repositoryId: string,
    prs: PullRequestInput[],
    etag?: string
  ): void {
    const transaction = this.db.transaction(() => {
      for (const pr of prs) {
        this.storePullRequest(repositoryId, pr, etag);
      }
    });

    try {
      transaction();
      logger.info('Stored multiple PRs in cache', {
        repositoryId,
        count: prs.length,
        etag,
      });
    } catch (error) {
      logger.error('Failed to store multiple PRs', { repositoryId, error });
      throw error;
    }
  }

  /**
   * Extract linked issues from PR body
   * Supports patterns like: fixes #123, closes #456, resolves #789, #123
   */
  extractLinkedIssues(body: string | null, repositoryId: string): LinkedIssue[] {
    if (!body) return [];

    const linkedIssues: LinkedIssue[] = [];

    // Pattern 1: "fixes/closes/resolves #123"
    const keywordPattern = /(fixes?|closes?|resolves?)\s+#(\d+)/gi;
    let match;

    while ((match = keywordPattern.exec(body)) !== null) {
      const keyword = match[1].toLowerCase();
      const issueNumber = parseInt(match[2], 10);

      let relationType: 'fixes' | 'closes' | 'resolves' = 'fixes';
      if (keyword.startsWith('close')) {
        relationType = 'closes';
      } else if (keyword.startsWith('resolve')) {
        relationType = 'resolves';
      }

      linkedIssues.push({
        issue_number: issueNumber,
        relation_type: relationType,
        repository_id: repositoryId,
      });
    }

    // Pattern 2: Simple "#123" references (without keywords)
    const simplePattern = /(?:^|\s)#(\d+)(?:\s|$|[,.])/g;

    while ((match = simplePattern.exec(body)) !== null) {
      const issueNumber = parseInt(match[1], 10);

      // Check if this issue wasn't already captured by keyword pattern
      const alreadyLinked = linkedIssues.some(
        (issue) => issue.issue_number === issueNumber
      );

      if (!alreadyLinked) {
        linkedIssues.push({
          issue_number: issueNumber,
          relation_type: 'references',
          repository_id: repositoryId,
        });
      }
    }

    return linkedIssues;
  }

  /**
   * Get a pull request with its linked issues
   */
  getPullRequestWithLinkedIssues(
    repositoryId: string,
    prNumber: number
  ): PullRequestWithLinkedIssues | null {
    const pr = this.getPullRequest(repositoryId, prNumber);
    if (!pr) return null;

    const linkedIssues = this.extractLinkedIssues(pr.body, repositoryId);

    return {
      ...pr,
      linked_issues: linkedIssues,
    };
  }

  /**
   * Get sync metadata for a repository
   */
  getSyncMetadata(repositoryId: string): CacheSyncMetadata | null {
    try {
      const stmt = this.db.prepare(`
        SELECT repository_id, pull_requests_etag, pull_requests_last_sync_at, pull_requests_sync_status
        FROM cache_sync_metadata
        WHERE repository_id = ?
      `);

      const result = stmt.get(repositoryId) as CacheSyncMetadata | undefined;
      return result || null;
    } catch (error) {
      logger.error('Failed to get sync metadata', { repositoryId, error });
      throw error;
    }
  }

  /**
   * Update sync metadata
   */
  updateSyncMetadata(
    repositoryId: string,
    metadata: {
      etag?: string;
      syncStatus?: 'pending' | 'running' | 'completed' | 'failed';
    }
  ): void {
    try {
      const now = Math.floor(Date.now() / 1000);

      const stmt = this.db.prepare(`
        INSERT INTO cache_sync_metadata (
          repository_id, pull_requests_etag, pull_requests_last_sync_at,
          pull_requests_sync_status, updated_at
        ) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(repository_id) DO UPDATE SET
          pull_requests_etag = COALESCE(excluded.pull_requests_etag, pull_requests_etag),
          pull_requests_last_sync_at = excluded.pull_requests_last_sync_at,
          pull_requests_sync_status = COALESCE(excluded.pull_requests_sync_status, pull_requests_sync_status),
          updated_at = excluded.updated_at
      `);

      stmt.run(
        repositoryId,
        metadata.etag || null,
        metadata.syncStatus ? now : null,
        metadata.syncStatus || 'pending',
        now
      );

      logger.debug('Updated sync metadata', { repositoryId, metadata });
    } catch (error) {
      logger.error('Failed to update sync metadata', { repositoryId, error });
      throw error;
    }
  }

  /**
   * Invalidate cache for a repository
   */
  invalidateCache(repositoryId: string): void {
    try {
      const deleteStmt = this.db.prepare(`
        DELETE FROM cached_pull_requests WHERE repository_id = ?
      `);
      const result = deleteStmt.run(repositoryId);

      const updateStmt = this.db.prepare(`
        UPDATE cache_sync_metadata
        SET pull_requests_etag = NULL,
            pull_requests_last_sync_at = NULL,
            pull_requests_sync_status = 'pending'
        WHERE repository_id = ?
      `);
      updateStmt.run(repositoryId);

      this.recordStatistic(repositoryId, 'invalidate');

      logger.info('Invalidated PR cache', {
        repositoryId,
        deletedCount: result.changes,
      });
    } catch (error) {
      logger.error('Failed to invalidate cache', { repositoryId, error });
      throw error;
    }
  }

  /**
   * Record cache statistics
   */
  private recordStatistic(
    repositoryId: string,
    operation: 'hit' | 'miss' | 'write' | 'invalidate'
  ): void {
    try {
      const stmt = this.db.prepare(`
        INSERT INTO cache_statistics (repository_id, cache_type, operation, timestamp)
        VALUES (?, 'pull_requests', ?, unixepoch())
        ON CONFLICT(repository_id, cache_type, operation, timestamp) DO UPDATE SET
          count = count + 1
      `);

      stmt.run(repositoryId, operation);
    } catch (error) {
      // Don't throw on statistics error
      logger.warn('Failed to record cache statistic', { repositoryId, operation, error });
    }
  }

  /**
   * Get cache statistics for a repository
   */
  getStatistics(repositoryId: string, hours: number = 24): CacheStatistics[] {
    try {
      const since = Math.floor(Date.now() / 1000) - hours * 3600;

      const stmt = this.db.prepare(`
        SELECT operation, timestamp, SUM(count) as count
        FROM cache_statistics
        WHERE repository_id = ?
          AND cache_type = 'pull_requests'
          AND timestamp >= ?
        GROUP BY operation, timestamp
        ORDER BY timestamp DESC
      `);

      return stmt.all(repositoryId, since) as CacheStatistics[];
    } catch (error) {
      logger.error('Failed to get cache statistics', { repositoryId, error });
      throw error;
    }
  }

  /**
   * Convert ISO string or Unix timestamp to Unix timestamp
   */
  private toUnixTimestamp(value: string | number): number {
    if (typeof value === 'number') {
      // Already a Unix timestamp
      return value;
    }
    // ISO string
    return Math.floor(new Date(value).getTime() / 1000);
  }

  /**
   * Close database connection
   */
  close(): void {
    try {
      this.db.close();
      logger.info('PR Cache Service closed');
    } catch (error) {
      logger.error('Failed to close database', { error });
      throw error;
    }
  }

  /**
   * Get database instance (for advanced queries)
   */
  getDatabase(): Database.Database {
    return this.db;
  }
}

// Export singleton instance
let cacheServiceInstance: PRCacheService | null = null;

export function getPRCacheService(dbPath?: string): PRCacheService {
  if (!cacheServiceInstance) {
    cacheServiceInstance = new PRCacheService(dbPath);
  }
  return cacheServiceInstance;
}

export default PRCacheService;
