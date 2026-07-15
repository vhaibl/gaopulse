-- Create project_invitations table for project invitation system
-- Sprint 5: Collaboration features

-- Create the invitations table
CREATE TABLE IF NOT EXISTS project_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invitee_email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ
);

-- Create indexes for efficient queries
CREATE INDEX idx_invitations_invitee ON project_invitations(invitee_email);
CREATE INDEX idx_invitations_token ON project_invitations(token);
CREATE INDEX idx_invitations_project_status ON project_invitations(project_id, status);
CREATE INDEX idx_invitations_expires ON project_invitations(expires_at);

-- Enable Row Level Security
ALTER TABLE project_invitations ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can view invitations sent to their email OR if they are project members
CREATE POLICY "Users can view their invitations and project members can view project invitations"
  ON project_invitations
  FOR SELECT
  USING (
    invitee_email = auth.email()
    OR
    EXISTS (
      SELECT 1 FROM project_members
      WHERE project_members.project_id = project_invitations.project_id
        AND project_members.user_id = auth.uid()
    )
  );

-- RLS Policy: Only project owners and editors can create invitations
CREATE POLICY "Project owners and editors can create invitations"
  ON project_invitations
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members
      WHERE project_members.project_id = project_invitations.project_id
        AND project_members.user_id = auth.uid()
        AND project_members.role IN ('owner', 'editor')
    )
  );

-- RLS Policy: Invitees can update (accept/decline) their invitations, inviters can cancel
CREATE POLICY "Users can update their own invitations"
  ON project_invitations
  FOR UPDATE
  USING (
    invitee_email = auth.email()
    OR
    inviter_id = auth.uid()
  )
  WITH CHECK (
    invitee_email = auth.email()
    OR
    inviter_id = auth.uid()
  );

-- RLS Policy: Only inviters can delete their invitations
CREATE POLICY "Inviters can delete their invitations"
  ON project_invitations
  FOR DELETE
  USING (inviter_id = auth.uid());

-- Add comment for documentation
COMMENT ON TABLE project_invitations IS 'Stores project invitations for user collaboration. Invitations expire after 7 days.';
COMMENT ON COLUMN project_invitations.token IS 'Unique token for invitation identification. Never exposed in API responses.';
COMMENT ON COLUMN project_invitations.role IS 'Role to be assigned upon acceptance. Can only be editor or viewer, not owner.';
COMMENT ON COLUMN project_invitations.status IS 'Invitation status: pending (awaiting response), accepted (user joined), declined (user rejected), cancelled (inviter revoked)';
