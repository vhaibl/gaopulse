-- Add description column to repositories table
-- This was referenced in the backend code but missing from the schema

ALTER TABLE repositories
ADD COLUMN description TEXT;

COMMENT ON COLUMN repositories.description IS 'Optional user-provided description for the repository';
