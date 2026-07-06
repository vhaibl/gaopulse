-- Create pr_comments table
-- Migration: 010_create_pr_comments_table.sql

CREATE TABLE pr_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pr_id UUID NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_pr_comments_pr_id ON pr_comments(pr_id);
CREATE INDEX idx_pr_comments_user_id ON pr_comments(user_id);
CREATE INDEX idx_pr_comments_created_at ON pr_comments(created_at DESC);

-- Create trigger for updated_at
CREATE TRIGGER update_pr_comments_updated_at
    BEFORE UPDATE ON pr_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE pr_comments ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view comments on PRs they have access to
CREATE POLICY "Users can view comments on accessible PRs"
    ON pr_comments FOR SELECT
    USING (
        pr_id IN (
            SELECT pr.id FROM pull_requests pr
            JOIN repositories r ON pr.repository_id = r.id
            WHERE r.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR r.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- Users can create comments on PRs they have access to
CREATE POLICY "Users can comment on accessible PRs"
    ON pr_comments FOR INSERT
    WITH CHECK (
        user_id = auth.uid() AND
        pr_id IN (
            SELECT pr.id FROM pull_requests pr
            JOIN repositories r ON pr.repository_id = r.id
            WHERE r.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR r.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- Users can update their own comments
CREATE POLICY "Users can update own comments"
    ON pr_comments FOR UPDATE
    USING (user_id = auth.uid());

-- Users can delete their own comments
CREATE POLICY "Users can delete own comments"
    ON pr_comments FOR DELETE
    USING (user_id = auth.uid());
