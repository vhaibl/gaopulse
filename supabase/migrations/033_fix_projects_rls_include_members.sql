-- Fix Bug #3: Users can access projects they haven't been invited to
-- Update projects SELECT policy to include project members

DROP POLICY IF EXISTS "Users can view their projects" ON projects;

CREATE POLICY "Users can view their projects"
    ON projects FOR SELECT
    USING (
        -- User is the project owner
        owner_id = auth.uid()
        -- OR user is a project member
        OR id IN (
            SELECT project_id
            FROM project_members
            WHERE user_id = auth.uid()
        )
    );
