-- Create sync_jobs table
-- Migration: 014_create_sync_jobs_table.sql

CREATE TABLE sync_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repository_id UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    sync_type sync_type NOT NULL,
    status sync_status NOT NULL DEFAULT 'pending',
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT
);

-- Create indexes
CREATE INDEX idx_sync_jobs_repository_id ON sync_jobs(repository_id);
CREATE INDEX idx_sync_jobs_sync_type ON sync_jobs(sync_type);
CREATE INDEX idx_sync_jobs_status ON sync_jobs(status);
CREATE INDEX idx_sync_jobs_started_at ON sync_jobs(started_at DESC);
CREATE INDEX idx_sync_jobs_completed_at ON sync_jobs(completed_at DESC);

-- Composite index for finding active jobs
CREATE INDEX idx_sync_jobs_active ON sync_jobs(repository_id, status)
    WHERE status IN ('pending', 'running');

-- Enable Row Level Security
ALTER TABLE sync_jobs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view sync jobs for repositories they have access to
CREATE POLICY "Users can view sync jobs for their repositories"
    ON sync_jobs FOR SELECT
    USING (
        repository_id IN (
            SELECT r.id FROM repositories r
            WHERE r.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR r.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- System and authorized users can create sync jobs
CREATE POLICY "System can create sync jobs"
    ON sync_jobs FOR INSERT
    WITH CHECK (
        repository_id IN (
            SELECT r.id FROM repositories r
            WHERE r.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR r.project_id IN (
                SELECT project_id FROM project_members
                WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
            )
        )
    );

-- System can update sync jobs
CREATE POLICY "System can update sync jobs"
    ON sync_jobs FOR UPDATE
    USING (true);

-- System can delete old sync jobs
CREATE POLICY "System can delete sync jobs"
    ON sync_jobs FOR DELETE
    USING (true);
