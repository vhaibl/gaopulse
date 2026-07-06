-- Create ENUM types for GaoPulse database
-- Migration: 001_create_enum_types.sql

-- Project member roles
CREATE TYPE project_role AS ENUM ('owner', 'editor', 'viewer');

-- Repository providers
CREATE TYPE repository_provider AS ENUM ('github', 'gitcode');

-- Issue states
CREATE TYPE issue_state AS ENUM ('open', 'closed');

-- Pull request states
CREATE TYPE pr_state AS ENUM ('open', 'closed', 'merged');

-- Issue-PR relation types
CREATE TYPE relation_type AS ENUM ('fixes', 'references');

-- Sync job types
CREATE TYPE sync_type AS ENUM ('issues', 'pull_requests', 'full');

-- Sync job statuses
CREATE TYPE sync_status AS ENUM ('pending', 'running', 'completed', 'failed');
