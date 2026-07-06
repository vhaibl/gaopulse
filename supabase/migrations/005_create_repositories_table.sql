-- Create repositories table
-- Migration: 005_create_repositories_table.sql

CREATE TABLE repositories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    provider repository_provider NOT NULL,
    url TEXT NOT NULL,
    display_name TEXT NOT NULL,
    token_encrypted TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    repo_name TEXT NOT NULL,
    is_validated BOOLEAN NOT NULL DEFAULT false,
    last_sync_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_repositories_project_id ON repositories(project_id);
CREATE INDEX idx_repositories_provider ON repositories(provider);
CREATE INDEX idx_repositories_owner_repo ON repositories(owner_name, repo_name);
CREATE INDEX idx_repositories_is_validated ON repositories(is_validated);
CREATE INDEX idx_repositories_last_sync_at ON repositories(last_sync_at DESC);

-- Create trigger for updated_at
CREATE TRIGGER update_repositories_updated_at
    BEFORE UPDATE ON repositories
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE repositories ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view repositories in projects they have access to
CREATE POLICY "Users can view repositories in their projects"
    ON repositories FOR SELECT
    USING (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR
        project_id IN (
            SELECT project_id FROM project_members WHERE user_id = auth.uid()
        )
    );

-- Project owners and editors can add repositories
CREATE POLICY "Project owners and editors can add repositories"
    ON repositories FOR INSERT
    WITH CHECK (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR
        project_id IN (
            SELECT project_id FROM project_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
        )
    );

-- Project owners and editors can update repositories
CREATE POLICY "Project owners and editors can update repositories"
    ON repositories FOR UPDATE
    USING (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR
        project_id IN (
            SELECT project_id FROM project_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
        )
    );

-- Only project owners can delete repositories
CREATE POLICY "Project owners can delete repositories"
    ON repositories FOR DELETE
    USING (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        )
    );
