-- Create projects table
-- Migration: 003_create_projects_table.sql

CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_projects_owner_id ON projects(owner_id);
CREATE INDEX idx_projects_created_at ON projects(created_at DESC);

-- Create trigger for updated_at
CREATE TRIGGER update_projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can create their own projects
CREATE POLICY "Users can create projects"
    ON projects FOR INSERT
    WITH CHECK (owner_id = auth.uid());

-- Only owners can update projects
CREATE POLICY "Owners can update projects"
    ON projects FOR UPDATE
    USING (owner_id = auth.uid());

-- Only owners can delete projects
CREATE POLICY "Owners can delete projects"
    ON projects FOR DELETE
    USING (owner_id = auth.uid());

-- Note: SELECT policy will be added after project_members table is created
