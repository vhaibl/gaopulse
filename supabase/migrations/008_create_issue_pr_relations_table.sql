-- Create issue_pr_relations table
-- Migration: 008_create_issue_pr_relations_table.sql

CREATE TABLE issue_pr_relations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    pr_id UUID NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
    relation_type relation_type NOT NULL,
    CONSTRAINT unique_issue_pr_relation UNIQUE (issue_id, pr_id)
);

-- Create indexes
CREATE INDEX idx_issue_pr_relations_issue_id ON issue_pr_relations(issue_id);
CREATE INDEX idx_issue_pr_relations_pr_id ON issue_pr_relations(pr_id);
CREATE INDEX idx_issue_pr_relations_type ON issue_pr_relations(relation_type);

-- Enable Row Level Security
ALTER TABLE issue_pr_relations ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view relations for issues/PRs they have access to
CREATE POLICY "Users can view issue-PR relations in their projects"
    ON issue_pr_relations FOR SELECT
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

-- System can manage relations during sync
CREATE POLICY "System can manage issue-PR relations"
    ON issue_pr_relations FOR ALL
    USING (true)
    WITH CHECK (true);
