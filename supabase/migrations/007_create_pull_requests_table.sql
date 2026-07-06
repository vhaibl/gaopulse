-- Create pull_requests table (cache table)
-- Migration: 007_create_pull_requests_table.sql

CREATE TABLE pull_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repository_id UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    provider_pr_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    state pr_state NOT NULL,
    author TEXT NOT NULL,
    source_branch TEXT NOT NULL,
    target_branch TEXT NOT NULL,
    labels JSONB NOT NULL DEFAULT '[]'::jsonb,
    assignees JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at_provider TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at_provider TIMESTAMP WITH TIME ZONE NOT NULL,
    merged_at_provider TIMESTAMP WITH TIME ZONE,
    cached_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    etag TEXT,
    CONSTRAINT unique_repository_pr UNIQUE (repository_id, provider_pr_id)
);

-- Create indexes
CREATE INDEX idx_pull_requests_repository_id ON pull_requests(repository_id);
CREATE INDEX idx_pull_requests_provider_pr_id ON pull_requests(provider_pr_id);
CREATE INDEX idx_pull_requests_state ON pull_requests(state);
CREATE INDEX idx_pull_requests_author ON pull_requests(author);
CREATE INDEX idx_pull_requests_source_branch ON pull_requests(source_branch);
CREATE INDEX idx_pull_requests_target_branch ON pull_requests(target_branch);
CREATE INDEX idx_pull_requests_created_at_provider ON pull_requests(created_at_provider DESC);
CREATE INDEX idx_pull_requests_updated_at_provider ON pull_requests(updated_at_provider DESC);
CREATE INDEX idx_pull_requests_cached_at ON pull_requests(cached_at DESC);

-- GIN indexes for JSONB columns
CREATE INDEX idx_pull_requests_labels ON pull_requests USING GIN (labels);
CREATE INDEX idx_pull_requests_assignees ON pull_requests USING GIN (assignees);

-- Full text search index on title and body
CREATE INDEX idx_pull_requests_search ON pull_requests USING GIN (to_tsvector('english', title || ' ' || COALESCE(body, '')));

-- Enable Row Level Security
ALTER TABLE pull_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view pull requests from repositories in their projects
CREATE POLICY "Users can view pull requests from their project repositories"
    ON pull_requests FOR SELECT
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

-- System can insert/update pull requests during sync
CREATE POLICY "System can manage pull requests"
    ON pull_requests FOR ALL
    USING (true)
    WITH CHECK (true);
