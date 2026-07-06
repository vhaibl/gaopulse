-- Add SELECT policy for projects after project_members table exists
-- Migration: 004a_add_projects_select_policy.sql

-- Users can view projects they own or are members of
CREATE POLICY "Users can view own or member projects"
    ON projects FOR SELECT
    USING (
        owner_id = auth.uid() OR
        id IN (
            SELECT project_id FROM project_members WHERE user_id = auth.uid()
        )
    );
