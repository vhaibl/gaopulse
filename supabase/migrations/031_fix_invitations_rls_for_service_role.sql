-- Fix RLS policies for project_invitations to work with service role
-- The backend uses service role client, so we need to allow service role to bypass RLS

-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Users can view their invitations and project members can view project invitations" ON project_invitations;
DROP POLICY IF EXISTS "Project owners and editors can create invitations" ON project_invitations;
DROP POLICY IF EXISTS "Users can update their own invitations" ON project_invitations;
DROP POLICY IF EXISTS "Inviters can delete their invitations" ON project_invitations;

-- Create more permissive policies that allow service role access
-- Service role bypasses RLS by default, but we keep RLS enabled for anon/authenticated roles

-- Policy: Allow service role and users to view their invitations
CREATE POLICY "Service role and users can view invitations"
  ON project_invitations
  FOR SELECT
  USING (
    -- Service role can see everything
    auth.jwt()->>'role' = 'service_role'
    OR
    -- Regular users can see invitations for their email
    invitee_email = (SELECT email FROM auth.users WHERE id = auth.uid())
    OR
    -- Or if they are project members
    EXISTS (
      SELECT 1 FROM project_members
      WHERE project_members.project_id = project_invitations.project_id
        AND project_members.user_id = auth.uid()
    )
  );

-- Policy: Allow service role and project members to create invitations
CREATE POLICY "Service role and project members can create invitations"
  ON project_invitations
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members
      WHERE project_members.project_id = project_invitations.project_id
        AND project_members.user_id = auth.uid()
        AND project_members.role IN ('owner', 'editor')
    )
    OR
    auth.jwt()->>'role' = 'service_role'
  );

-- Policy: Allow service role and users to update invitations
CREATE POLICY "Service role and users can update invitations"
  ON project_invitations
  FOR UPDATE
  USING (
    auth.jwt()->>'role' = 'service_role'
    OR
    invitee_email = (SELECT email FROM auth.users WHERE id = auth.uid())
    OR
    inviter_id = auth.uid()
  )
  WITH CHECK (
    auth.jwt()->>'role' = 'service_role'
    OR
    invitee_email = (SELECT email FROM auth.users WHERE id = auth.uid())
    OR
    inviter_id = auth.uid()
  );

-- Policy: Allow service role and inviters to delete invitations
CREATE POLICY "Service role and inviters can delete invitations"
  ON project_invitations
  FOR DELETE
  USING (
    auth.jwt()->>'role' = 'service_role'
    OR
    inviter_id = auth.uid()
  );
