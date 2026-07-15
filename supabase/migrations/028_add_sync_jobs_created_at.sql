-- Add created_at column to sync_jobs
-- Migration: 028_add_sync_jobs_created_at.sql
--
-- The sync_jobs table (created in 014) was missing a `created_at` column,
-- but both the backend (syncJobsController.getActiveSyncJobs selects and
-- orders by created_at) and the frontend (useSyncJobs type expects
-- created_at: string) rely on it. Without it, GET /api/repositories/sync-jobs/active
-- returns HTTP 500 (PostgREST 42703 "column sync_jobs.created_at does not exist").

ALTER TABLE sync_jobs
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

-- Backfill any pre-existing rows (defaults to now() on add, this is a no-op safety net)
UPDATE sync_jobs SET created_at = COALESCE(started_at, now()) WHERE created_at IS NULL;

-- Index to support ordering active jobs by creation time
CREATE INDEX IF NOT EXISTS idx_sync_jobs_created_at ON sync_jobs(created_at DESC);
