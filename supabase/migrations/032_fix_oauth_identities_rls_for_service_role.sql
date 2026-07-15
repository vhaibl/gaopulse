-- Fix RLS policies for oauth_identities to work with service role
-- The backend uses service role client for OAuth operations

-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Users can view their own OAuth identities" ON oauth_identities;
DROP POLICY IF EXISTS "Users can insert their own OAuth identities" ON oauth_identities;
DROP POLICY IF EXISTS "Users can update their own OAuth identities" ON oauth_identities;
DROP POLICY IF EXISTS "Users can delete their own OAuth identities" ON oauth_identities;

-- Create policies that allow service role access
-- Service role bypasses RLS by default, but we add explicit checks for clarity

-- Policy: Allow service role and users to view their OAuth identities
CREATE POLICY "Service role and users can view OAuth identities"
  ON oauth_identities
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR
    auth.jwt()->>'role' = 'service_role'
  );

-- Policy: Allow service role and users to insert their OAuth identities
CREATE POLICY "Service role and users can insert OAuth identities"
  ON oauth_identities
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    OR
    auth.jwt()->>'role' = 'service_role'
  );

-- Policy: Allow service role and users to update their OAuth identities
CREATE POLICY "Service role and users can update OAuth identities"
  ON oauth_identities
  FOR UPDATE
  USING (
    user_id = auth.uid()
    OR
    auth.jwt()->>'role' = 'service_role'
  )
  WITH CHECK (
    user_id = auth.uid()
    OR
    auth.jwt()->>'role' = 'service_role'
  );

-- Policy: Allow service role and users to delete their OAuth identities
CREATE POLICY "Service role and users can delete OAuth identities"
  ON oauth_identities
  FOR DELETE
  USING (
    user_id = auth.uid()
    OR
    auth.jwt()->>'role' = 'service_role'
  );

-- Grant service role full access (explicit grant)
GRANT ALL ON oauth_identities TO service_role;
