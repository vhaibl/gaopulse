-- Create orchestration_jobs table
-- Migration: 016_create_orchestration_jobs_table.sql
-- Purpose: Track project-level synchronization orchestration

CREATE TABLE orchestration_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'partial', 'failed')),
    total_repositories INTEGER NOT NULL DEFAULT 0,
    successful INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    rate_limited INTEGER NOT NULL DEFAULT 0,
    skipped INTEGER NOT NULL DEFAULT 0,
    job_ids JSONB DEFAULT '[]'::jsonb,
    result JSONB,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes
CREATE INDEX idx_orchestration_jobs_project_id ON orchestration_jobs(project_id);
CREATE INDEX idx_orchestration_jobs_status ON orchestration_jobs(status);
CREATE INDEX idx_orchestration_jobs_created_at ON orchestration_jobs(created_at DESC);

-- Composite index for finding active jobs
CREATE INDEX idx_orchestration_jobs_active ON orchestration_jobs(project_id, status)
    WHERE status IN ('pending', 'running');

-- Enable Row Level Security
ALTER TABLE orchestration_jobs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view orchestration jobs for projects they have access to
CREATE POLICY "Users can view orchestration jobs for their projects"
    ON orchestration_jobs FOR SELECT
    USING (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR project_id IN (
            SELECT project_id FROM project_members WHERE user_id = auth.uid()
        )
    );

-- System and authorized users can create orchestration jobs
CREATE POLICY "System can create orchestration jobs"
    ON orchestration_jobs FOR INSERT
    WITH CHECK (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR project_id IN (
            SELECT project_id FROM project_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
        )
    );

-- System can update orchestration jobs
CREATE POLICY "System can update orchestration jobs"
    ON orchestration_jobs FOR UPDATE
    USING (true);

-- System can delete old orchestration jobs
CREATE POLICY "System can delete orchestration jobs"
    ON orchestration_jobs FOR DELETE
    USING (true);
