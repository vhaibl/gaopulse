-- SQLite Schema for Local Caching Layer
-- Optimized for fast reads with indexed lookups and ETag-based sync tracking
-- Created: 2026-07-06

-- ============================================================================
-- CACHE METADATA
-- ============================================================================

-- Track sync status and ETag information for repositories
CREATE TABLE IF NOT EXISTS cache_sync_metadata (
    repository_id TEXT PRIMARY KEY NOT NULL,
    issues_etag TEXT,
    issues_last_sync_at INTEGER, -- Unix timestamp
    issues_sync_status TEXT CHECK(issues_sync_status IN ('pending', 'running', 'completed', 'failed')) DEFAULT 'pending',
    pull_requests_etag TEXT,
    pull_requests_last_sync_at INTEGER, -- Unix timestamp
    pull_requests_sync_status TEXT CHECK(pull_requests_sync_status IN ('pending', 'running', 'completed', 'failed')) DEFAULT 'pending',
    created_at INTEGER NOT NULL DEFAULT (unixepoch()), -- Unix timestamp
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())  -- Unix timestamp
);

-- Index for quick sync status lookups
CREATE INDEX IF NOT EXISTS idx_cache_sync_metadata_status
ON cache_sync_metadata(issues_sync_status, pull_requests_sync_status);

-- ============================================================================
-- ISSUES CACHE
-- ============================================================================

CREATE TABLE IF NOT EXISTS cached_issues (
    id TEXT PRIMARY KEY NOT NULL,
    repository_id TEXT NOT NULL,
    provider_issue_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    state TEXT NOT NULL CHECK(state IN ('open', 'closed')),
    author TEXT NOT NULL,
    labels TEXT, -- JSON array stored as text
    assignees TEXT, -- JSON array stored as text
    created_at_provider INTEGER NOT NULL, -- Unix timestamp
    updated_at_provider INTEGER NOT NULL, -- Unix timestamp
    closed_at_provider INTEGER, -- Unix timestamp, nullable
    cached_at INTEGER NOT NULL DEFAULT (unixepoch()), -- Unix timestamp
    etag TEXT, -- Individual issue ETag for conditional requests

    -- Composite unique constraint for provider ID per repository
    UNIQUE(repository_id, provider_issue_id)
);

-- Indexes for fast reads and common queries
CREATE INDEX IF NOT EXISTS idx_cached_issues_repository
ON cached_issues(repository_id);

CREATE INDEX IF NOT EXISTS idx_cached_issues_state
ON cached_issues(repository_id, state);

CREATE INDEX IF NOT EXISTS idx_cached_issues_author
ON cached_issues(repository_id, author);

CREATE INDEX IF NOT EXISTS idx_cached_issues_updated
ON cached_issues(repository_id, updated_at_provider DESC);

CREATE INDEX IF NOT EXISTS idx_cached_issues_created
ON cached_issues(repository_id, created_at_provider DESC);

-- Full-text search index for title and body
CREATE VIRTUAL TABLE IF NOT EXISTS cached_issues_fts USING fts5(
    id UNINDEXED,
    title,
    body,
    content='cached_issues',
    content_rowid='rowid'
);

-- Triggers to keep FTS index in sync
CREATE TRIGGER IF NOT EXISTS cached_issues_fts_insert
AFTER INSERT ON cached_issues BEGIN
    INSERT INTO cached_issues_fts(rowid, id, title, body)
    VALUES (new.rowid, new.id, new.title, new.body);
END;

CREATE TRIGGER IF NOT EXISTS cached_issues_fts_delete
AFTER DELETE ON cached_issues BEGIN
    INSERT INTO cached_issues_fts(cached_issues_fts, rowid) VALUES('delete', old.rowid);
END;

CREATE TRIGGER IF NOT EXISTS cached_issues_fts_update
AFTER UPDATE ON cached_issues BEGIN
    INSERT INTO cached_issues_fts(cached_issues_fts, rowid) VALUES('delete', old.rowid);
    INSERT INTO cached_issues_fts(rowid, id, title, body)
    VALUES (new.rowid, new.id, new.title, new.body);
END;

-- ============================================================================
-- PULL REQUESTS CACHE
-- ============================================================================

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
    labels TEXT, -- JSON array stored as text
    assignees TEXT, -- JSON array stored as text
    created_at_provider INTEGER NOT NULL, -- Unix timestamp
    updated_at_provider INTEGER NOT NULL, -- Unix timestamp
    merged_at_provider INTEGER, -- Unix timestamp, nullable
    cached_at INTEGER NOT NULL DEFAULT (unixepoch()), -- Unix timestamp
    etag TEXT, -- Individual PR ETag for conditional requests

    -- Composite unique constraint for provider ID per repository
    UNIQUE(repository_id, provider_pr_id)
);

-- Indexes for fast reads and common queries
CREATE INDEX IF NOT EXISTS idx_cached_prs_repository
ON cached_pull_requests(repository_id);

CREATE INDEX IF NOT EXISTS idx_cached_prs_state
ON cached_pull_requests(repository_id, state);

CREATE INDEX IF NOT EXISTS idx_cached_prs_author
ON cached_pull_requests(repository_id, author);

CREATE INDEX IF NOT EXISTS idx_cached_prs_updated
ON cached_pull_requests(repository_id, updated_at_provider DESC);

CREATE INDEX IF NOT EXISTS idx_cached_prs_created
ON cached_pull_requests(repository_id, created_at_provider DESC);

CREATE INDEX IF NOT EXISTS idx_cached_prs_branches
ON cached_pull_requests(repository_id, source_branch, target_branch);

-- Full-text search index for title and body
CREATE VIRTUAL TABLE IF NOT EXISTS cached_pull_requests_fts USING fts5(
    id UNINDEXED,
    title,
    body,
    content='cached_pull_requests',
    content_rowid='rowid'
);

-- Triggers to keep FTS index in sync
CREATE TRIGGER IF NOT EXISTS cached_prs_fts_insert
AFTER INSERT ON cached_pull_requests BEGIN
    INSERT INTO cached_pull_requests_fts(rowid, id, title, body)
    VALUES (new.rowid, new.id, new.title, new.body);
END;

CREATE TRIGGER IF NOT EXISTS cached_prs_fts_delete
AFTER DELETE ON cached_pull_requests BEGIN
    INSERT INTO cached_pull_requests_fts(cached_pull_requests_fts, rowid) VALUES('delete', old.rowid);
END;

CREATE TRIGGER IF NOT EXISTS cached_prs_fts_update
AFTER UPDATE ON cached_pull_requests BEGIN
    INSERT INTO cached_pull_requests_fts(cached_pull_requests_fts, rowid) VALUES('delete', old.rowid);
    INSERT INTO cached_pull_requests_fts(rowid, id, title, body)
    VALUES (new.rowid, new.id, new.title, new.body);
END;

-- ============================================================================
-- CACHE STATISTICS
-- ============================================================================

-- Track cache performance and usage
CREATE TABLE IF NOT EXISTS cache_statistics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id TEXT NOT NULL,
    cache_type TEXT NOT NULL CHECK(cache_type IN ('issues', 'pull_requests')),
    operation TEXT NOT NULL CHECK(operation IN ('hit', 'miss', 'write', 'invalidate')),
    count INTEGER NOT NULL DEFAULT 1,
    timestamp INTEGER NOT NULL DEFAULT (unixepoch()), -- Unix timestamp

    UNIQUE(repository_id, cache_type, operation, timestamp)
);

-- Index for statistics queries
CREATE INDEX IF NOT EXISTS idx_cache_statistics_lookup
ON cache_statistics(repository_id, cache_type, timestamp DESC);

-- ============================================================================
-- HELPER VIEWS
-- ============================================================================

-- View for recent issues across repositories
CREATE VIEW IF NOT EXISTS recent_issues AS
SELECT
    i.*,
    m.issues_last_sync_at,
    m.issues_sync_status
FROM cached_issues i
LEFT JOIN cache_sync_metadata m ON i.repository_id = m.repository_id
ORDER BY i.updated_at_provider DESC;

-- View for recent PRs across repositories
CREATE VIEW IF NOT EXISTS recent_pull_requests AS
SELECT
    pr.*,
    m.pull_requests_last_sync_at,
    m.pull_requests_sync_status
FROM cached_pull_requests pr
LEFT JOIN cache_sync_metadata m ON pr.repository_id = m.repository_id
ORDER BY pr.updated_at_provider DESC;

-- View for stale cache entries (not synced in 24 hours)
CREATE VIEW IF NOT EXISTS stale_cache_entries AS
SELECT
    repository_id,
    issues_last_sync_at,
    pull_requests_last_sync_at,
    (unixepoch() - issues_last_sync_at) AS issues_age_seconds,
    (unixepoch() - pull_requests_last_sync_at) AS prs_age_seconds
FROM cache_sync_metadata
WHERE
    (unixepoch() - COALESCE(issues_last_sync_at, 0)) > 86400 OR
    (unixepoch() - COALESCE(pull_requests_last_sync_at, 0)) > 86400;

-- ============================================================================
-- PERFORMANCE OPTIMIZATION
-- ============================================================================

-- Enable Write-Ahead Logging for better concurrent access
PRAGMA journal_mode = WAL;

-- Optimize page size for performance (4KB is good for most workloads)
PRAGMA page_size = 4096;

-- Increase cache size to 10MB for better performance
PRAGMA cache_size = -10000;

-- Use synchronous=NORMAL for better write performance with acceptable safety
PRAGMA synchronous = NORMAL;

-- Enable foreign key constraints (for future use)
PRAGMA foreign_keys = ON;

-- Optimize temp storage
PRAGMA temp_store = MEMORY;

-- Auto-vacuum to keep database size manageable
PRAGMA auto_vacuum = INCREMENTAL;
