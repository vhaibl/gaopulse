-- Create issue_comments table
-- Migration: 009_create_issue_comments_table.sql

CREATE TABLE issue_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_issue_comments_issue_id ON issue_comments(issue_id);
CREATE INDEX idx_issue_comments_user_id ON issue_comments(user_id);
CREATE INDEX idx_issue_comments_created_at ON issue_comments(created_at DESC);

-- Create trigger for updated_at
CREATE TRIGGER update_issue_comments_updated_at
    BEFORE UPDATE ON issue_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE issue_comments ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view comments on issues they have access to
CREATE POLICY "Users can view comments on accessible issues"
    ON issue_comments FOR SELECT
    USING (
        issue_id IN (
            SELECT i.id FROM issues i
            JOIN repositories r ON i.repository_id = r.id
            WHERE r.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR r.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- Users can create comments on issues they have access to
CREATE POLICY "Users can comment on accessible issues"
    ON issue_comments FOR INSERT
    WITH CHECK (
        user_id = auth.uid() AND
        issue_id IN (
            SELECT i.id FROM issues i
            JOIN repositories r ON i.repository_id = r.id
            WHERE r.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR r.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- Users can update their own comments
CREATE POLICY "Users can update own comments"
    ON issue_comments FOR UPDATE
    USING (user_id = auth.uid());

-- Users can delete their own comments
CREATE POLICY "Users can delete own comments"
    ON issue_comments FOR DELETE
    USING (user_id = auth.uid());
