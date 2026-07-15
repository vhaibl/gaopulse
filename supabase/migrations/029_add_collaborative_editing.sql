-- Migration: Add collaborative editing support
-- 1. Add draft columns to documents table
-- 2. Create document_presence table for real-time presence tracking
-- 3. Enable Realtime on both tables
-- 4. Add RLS policies

-- Add draft tracking columns to documents table
ALTER TABLE documents
ADD COLUMN current_draft TEXT,
ADD COLUMN draft_updated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN draft_updated_by UUID REFERENCES auth.users(id);

-- Create document_presence table for tracking active editors
CREATE TABLE document_presence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cursor_position INTEGER DEFAULT 0,
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(document_id, user_id)
);

-- Create index for efficient presence queries
CREATE INDEX idx_document_presence_document_id ON document_presence(document_id);
CREATE INDEX idx_document_presence_last_seen ON document_presence(last_seen);

-- Enable Realtime on documents table (for draft updates)
ALTER PUBLICATION supabase_realtime ADD TABLE documents;

-- Enable Realtime on document_presence table
ALTER PUBLICATION supabase_realtime ADD TABLE document_presence;

-- RLS Policies for document_presence table

-- Enable RLS
ALTER TABLE document_presence ENABLE ROW LEVEL SECURITY;

-- Users can see presence for documents they have access to
CREATE POLICY "Users can view presence for accessible documents"
  ON document_presence
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM documents d
      JOIN projects p ON d.project_id = p.id
      WHERE d.id = document_presence.document_id
        AND (
          p.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = p.id
              AND pm.user_id = auth.uid()
          )
        )
    )
  );

-- Users can insert their own presence
CREATE POLICY "Users can insert own presence"
  ON document_presence
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM documents d
      JOIN projects p ON d.project_id = p.id
      WHERE d.id = document_presence.document_id
        AND (
          p.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = p.id
              AND pm.user_id = auth.uid()
          )
        )
    )
  );

-- Users can update their own presence
CREATE POLICY "Users can update own presence"
  ON document_presence
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Users can delete their own presence
CREATE POLICY "Users can delete own presence"
  ON document_presence
  FOR DELETE
  USING (user_id = auth.uid());

-- Add RLS policy for draft updates (users with edit access can update drafts)
CREATE POLICY "Users can update drafts for editable documents"
  ON documents
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = documents.project_id
        AND (
          p.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = p.id
              AND pm.user_id = auth.uid()
              AND pm.role IN ('owner', 'editor')
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = documents.project_id
        AND (
          p.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = p.id
              AND pm.user_id = auth.uid()
              AND pm.role IN ('owner', 'editor')
          )
        )
    )
  );

-- Function to automatically clean up stale presence (older than 5 minutes)
CREATE OR REPLACE FUNCTION cleanup_stale_presence()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM document_presence
  WHERE last_seen < NOW() - INTERVAL '5 minutes';
END;
$$;

-- Note: For production, you might want to set up a periodic job to call cleanup_stale_presence()
-- This can be done with pg_cron or an external scheduler
