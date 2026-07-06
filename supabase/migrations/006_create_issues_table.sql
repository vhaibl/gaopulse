-- Create issues table (cache table)
-- Migration: 006_create_issues_table.sql

CREATE TABLE issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repository_id UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    provider_issue_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    state issue_state NOT NULL,
    author TEXT NOT NULL,
    labels JSONB NOT NULL DEFAULT '[]'::jsonb,
    assignees JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at_provider TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at_provider TIMESTAMP WITH TIME ZONE NOT NULL,
    closed_at_provider TIMESTAMP WITH TIME ZONE,
    cached_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    etag TEXT,
    CONSTRAINT unique_repository_issue UNIQUE (repository_id, provider_issue_id)
);

-- Create indexes
CREATE INDEX idx_issues_repository_id ON issues(repository_id);
CREATE INDEX idx_issues_provider_issue_id ON issues(provider_issue_id);
CREATE INDEX idx_issues_state ON issues(state);
CREATE INDEX idx_issues_author ON issues(author);
CREATE INDEX idx_issues_created_at_provider ON issues(created_at_provider DESC);
CREATE INDEX idx_issues_updated_at_provider ON issues(updated_at_provider DESC);
CREATE INDEX idx_issues_cached_at ON issues(cached_at DESC);

-- GIN indexes for JSONB columns
CREATE INDEX idx_issues_labels ON issues USING GIN (labels);
CREATE INDEX idx_issues_assignees ON issues USING GIN (assignees);

-- Full text search index on title and body
CREATE INDEX idx_issues_search ON issues USING GIN (to_tsvector('english', title || ' ' || COALESCE(body, '')));

-- Enable Row Level Security
ALTER TABLE issues ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view issues from repositories in their projects
CREATE POLICY "Users can view issues from their project repositories"
    ON issues FOR SELECT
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

-- System can insert/update issues during sync
CREATE POLICY "System can manage issues"
    ON issues FOR ALL
    USING (true)
    WITH CHECK (true);
