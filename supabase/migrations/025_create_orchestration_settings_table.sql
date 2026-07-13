-- Migration: 025_create_orchestration_settings_table
-- Creates table for orchestration system settings with default values

-- Create orchestration_settings table
CREATE TABLE IF NOT EXISTS orchestration_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  category TEXT DEFAULT 'general',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE orchestration_settings ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Allow read for authenticated users" ON orchestration_settings
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow all for service role" ON orchestration_settings
  FOR ALL TO service_role USING (true);

-- Create index on key for fast lookups
CREATE INDEX idx_orchestration_settings_key ON orchestration_settings(key);

-- Create index on category for efficient grouping
CREATE INDEX idx_orchestration_settings_category ON orchestration_settings(category);

-- Insert default settings
INSERT INTO orchestration_settings (key, value, description, category) VALUES
  ('agent_defaults', '{"default_model":"deepseek-flash","max_tokens":5000}'::jsonb, 'Default agent configuration', 'agents'),
  ('rate_limits', '{"github":5000,"gitcode":400}'::jsonb, 'API rate limits per provider', 'limits'),
  ('notifications', '{"email_enabled":false,"slack_enabled":false}'::jsonb, 'Notification preferences', 'notifications'),
  ('features', '{"llm_review_enabled":false,"auto_assign_tasks":true}'::jsonb, 'Feature flags', 'features')
ON CONFLICT (key) DO NOTHING;

-- Create trigger function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_orchestration_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS update_orchestration_settings_updated_at_trigger ON orchestration_settings;
CREATE TRIGGER update_orchestration_settings_updated_at_trigger
  BEFORE UPDATE ON orchestration_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_orchestration_settings_updated_at();
