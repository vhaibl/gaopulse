-- Create documents table
-- Migration: 011_create_documents_table.sql

CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_project_slug UNIQUE (project_id, slug)
);

-- Create indexes
CREATE INDEX idx_documents_project_id ON documents(project_id);
CREATE INDEX idx_documents_slug ON documents(slug);
CREATE INDEX idx_documents_created_by ON documents(created_by);
CREATE INDEX idx_documents_created_at ON documents(created_at DESC);

-- Create trigger for updated_at
CREATE TRIGGER update_documents_updated_at
    BEFORE UPDATE ON documents
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view documents in projects they have access to
CREATE POLICY "Users can view documents in their projects"
    ON documents FOR SELECT
    USING (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR
        project_id IN (
            SELECT project_id FROM project_members WHERE user_id = auth.uid()
        )
    );

-- Users can create documents in projects they have access to (not viewers)
CREATE POLICY "Users can create documents in their projects"
    ON documents FOR INSERT
    WITH CHECK (
        created_by = auth.uid() AND (
            project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR
            project_id IN (
                SELECT project_id FROM project_members
                WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
            )
        )
    );

-- Owners and editors can update documents
CREATE POLICY "Owners and editors can update documents"
    ON documents FOR UPDATE
    USING (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR
        project_id IN (
            SELECT project_id FROM project_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
        )
    );

-- Owners and editors can delete documents
CREATE POLICY "Owners and editors can delete documents"
    ON documents FOR DELETE
    USING (
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        ) OR
        project_id IN (
            SELECT project_id FROM project_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
        )
    );
