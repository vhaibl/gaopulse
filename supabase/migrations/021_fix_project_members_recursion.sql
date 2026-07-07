-- Fix infinite recursion in project_members SELECT policy
-- The original policy checked project_members within project_members query

DROP POLICY IF EXISTS "Users can view members of their projects" ON project_members;

CREATE POLICY "Users can view members of their projects"
    ON project_members FOR SELECT
    USING (
        -- User is the project owner
        project_id IN (
            SELECT id FROM projects WHERE owner_id = auth.uid()
        )
        -- OR user is a member (direct check without subquery)
        OR user_id = auth.uid()
    );
