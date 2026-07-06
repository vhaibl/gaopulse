-- Create rate_limit_tracker table
-- Migration: 015_create_rate_limit_tracker_table.sql

CREATE TABLE rate_limit_tracker (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repository_id UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    provider repository_provider NOT NULL,
    requests_remaining INTEGER NOT NULL,
    requests_limit INTEGER NOT NULL,
    reset_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_rate_limit_tracker_repository_id ON rate_limit_tracker(repository_id);
CREATE INDEX idx_rate_limit_tracker_provider ON rate_limit_tracker(provider);
CREATE INDEX idx_rate_limit_tracker_reset_at ON rate_limit_tracker(reset_at);

-- Composite index for finding current rate limits
CREATE INDEX idx_rate_limit_tracker_active ON rate_limit_tracker(repository_id, provider, updated_at DESC);

-- Unique constraint to ensure one rate limit record per repository-provider pair
CREATE UNIQUE INDEX idx_rate_limit_tracker_unique ON rate_limit_tracker(repository_id, provider);

-- Create trigger for updated_at
CREATE TRIGGER update_rate_limit_tracker_updated_at
    BEFORE UPDATE ON rate_limit_tracker
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE rate_limit_tracker ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view rate limits for repositories they have access to
CREATE POLICY "Users can view rate limits for their repositories"
    ON rate_limit_tracker FOR SELECT
    USING (
        repository_id IN (
            SELECT r.id FROM repositories r
            WHERE r.project_id IN (
                SELECT id FROM projects WHERE owner_id = auth.uid()
            ) OR r.project_id IN (
                SELECT project_id FROM project_members WHERE user_id = auth.uid()
            )
        )
    );

-- System can manage rate limit tracking
CREATE POLICY "System can manage rate limits"
    ON rate_limit_tracker FOR ALL
    USING (true)
    WITH CHECK (true);
