-- Grant basic table privileges to authenticated role
-- This is required for RLS policies to work properly

GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON project_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON repositories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON issues TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON pull_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON issue_pr_relations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON issue_comments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON pr_comments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON document_versions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON document_comments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON sync_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON rate_limit_tracker TO authenticated;

-- Grant usage on sequences
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
