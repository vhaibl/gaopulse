-- Create document_comments table
-- Migration: 013_create_document_comments_table.sql

CREATE TABLE document_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    version_id UUID NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text_selection JSONB,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_document_comments_document_id ON document_comments(document_id);
CREATE INDEX idx_document_comments_version_id ON document_comments(version_id);
CREATE INDEX idx_document_comments_user_id ON document_comments(user_id);
CREATE INDEX idx_document_comments_created_at ON document_comments(created_at DESC);

-- GIN index for text_selection JSONB column
CREATE INDEX idx_document_comments_text_selection ON document_comments USING GIN (text_selection);

-- Create trigger for updated_at
CREATE TRIGGER update_document_comments_updated_at
    BEFORE UPDATE ON document_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE document_comments ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view comments on documents they have access to
CREATE POLICY "Users can view comments on accessible documents"
    ON document_comments FOR SELECT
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

-- Users can create comments on documents they have access to
CREATE POLICY "Users can comment on accessible documents"
    ON document_comments FOR INSERT
    WITH CHECK (
        user_id = auth.uid() AND
        document_id IN (
            SELECT d.id FROM documents d
            WHERE d.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR d.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- Users can update their own comments
CREATE POLICY "Users can update own document comments"
    ON document_comments FOR UPDATE
    USING (user_id = auth.uid());

-- Users can delete their own comments
CREATE POLICY "Users can delete own document comments"
    ON document_comments FOR DELETE
    USING (user_id = auth.uid());
