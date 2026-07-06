-- Create document_versions table
-- Migration: 012_create_document_versions_table.sql

CREATE TABLE document_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_document_version UNIQUE (document_id, version_number)
);

-- Create indexes
CREATE INDEX idx_document_versions_document_id ON document_versions(document_id);
CREATE INDEX idx_document_versions_version_number ON document_versions(version_number DESC);
CREATE INDEX idx_document_versions_created_by ON document_versions(created_by);
CREATE INDEX idx_document_versions_created_at ON document_versions(created_at DESC);

-- Enable Row Level Security
ALTER TABLE document_versions ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view versions of documents they have access to
CREATE POLICY "Users can view versions of accessible documents"
    ON document_versions FOR SELECT
    USING (
        document_id IN (
            SELECT d.id FROM documents d
            WHERE d.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR d.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- Owners and editors can create versions
CREATE POLICY "Owners and editors can create versions"
    ON document_versions FOR INSERT
    WITH CHECK (
        created_by = auth.uid() AND
        document_id IN (
            SELECT d.id FROM documents d
            WHERE d.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR d.project_id IN (
                SELECT project_id FROM project_members
                WHERE user_id = auth.uid() AND role IN ('owner', 'editor')
            )
        )
    );

-- Versions are immutable (no updates allowed)
-- Versions can only be deleted when document is deleted (CASCADE)
