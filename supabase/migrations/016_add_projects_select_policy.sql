-- Add SELECT policy for projects table
-- Simple policy: users can view projects they own
-- TODO: Add project_members check after resolving circular dependency

-- Users can view projects they own
CREATE POLICY "Users can view their projects"
    ON projects FOR SELECT
    USING (owner_id = auth.uid());
