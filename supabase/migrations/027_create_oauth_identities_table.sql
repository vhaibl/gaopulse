-- Create oauth_identities table
-- Stores encrypted GitCode (and future) OAuth tokens linked to Supabase Auth users
-- Migration: 027_create_oauth_identities_table.sql

CREATE TABLE oauth_identities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'gitcode',
    provider_user_id TEXT NOT NULL,
    provider_login TEXT,
    provider_email TEXT,
    avatar_url TEXT,
    profile_url TEXT,
    access_token_encrypted TEXT,
    refresh_token_encrypted TEXT,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_provider_user UNIQUE (provider, provider_user_id)
);

-- Create indexes
CREATE INDEX idx_oauth_identities_user_id ON oauth_identities(user_id);
CREATE INDEX idx_oauth_identities_provider ON oauth_identities(provider);
CREATE INDEX idx_oauth_identities_provider_login ON oauth_identities(provider_login);

-- Enable Row Level Security
ALTER TABLE oauth_identities ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can only view their own OAuth identities
CREATE POLICY "Users can view their own OAuth identities"
    ON oauth_identities FOR SELECT
    USING (user_id = auth.uid());

-- Users can insert their own OAuth identities
CREATE POLICY "Users can insert their own OAuth identities"
    ON oauth_identities FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Users can update their own OAuth identities
CREATE POLICY "Users can update their own OAuth identities"
    ON oauth_identities FOR UPDATE
    USING (user_id = auth.uid());

-- Users can delete their own OAuth identities
CREATE POLICY "Users can delete their own OAuth identities"
    ON oauth_identities FOR DELETE
    USING (user_id = auth.uid());

-- Grant access to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON oauth_identities TO authenticated;

-- Auto-update updated_at on row change
CREATE OR REPLACE FUNCTION update_oauth_identities_updated_at()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER oauth_identities_updated_at
    BEFORE UPDATE ON oauth_identities
    FOR EACH ROW
    EXECUTE FUNCTION update_oauth_identities_updated_at();
