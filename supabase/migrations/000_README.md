# GaoPulse Supabase Migrations

This directory contains SQL migration files for the GaoPulse project database schema.

## Migration Order

The migrations should be applied in numerical order:

1. **001_create_enum_types.sql** - Create all ENUM types used across tables
2. **002_create_users_table.sql** - Create users table with RLS policies
3. **003_create_projects_table.sql** - Create projects table
4. **004_create_project_members_table.sql** - Create project membership table
5. **005_create_repositories_table.sql** - Create repositories table
6. **006_create_issues_table.sql** - Create issues cache table
7. **007_create_pull_requests_table.sql** - Create pull requests cache table
8. **008_create_issue_pr_relations_table.sql** - Create issue-PR relationships table
9. **009_create_issue_comments_table.sql** - Create issue comments table
10. **010_create_pr_comments_table.sql** - Create PR comments table
11. **011_create_documents_table.sql** - Create documents table
12. **012_create_document_versions_table.sql** - Create document versions table
13. **013_create_document_comments_table.sql** - Create document comments table
14. **014_create_sync_jobs_table.sql** - Create sync jobs tracking table
15. **015_create_rate_limit_tracker_table.sql** - Create rate limit tracker table

## Features

### ENUM Types
- `project_role` - owner, editor, viewer
- `repository_provider` - github, gitcode
- `issue_state` - open, closed
- `pr_state` - open, closed, merged
- `relation_type` - fixes, references
- `sync_type` - issues, pull_requests, full
- `sync_status` - pending, running, completed, failed

### Key Features

#### Automatic Timestamps
- All tables with `updated_at` have triggers to automatically update the timestamp
- Uses `update_updated_at_column()` function

#### Row-Level Security (RLS)
- All tables have RLS enabled
- Policies enforce:
  - Users can only access data from projects they own or are members of
  - Role-based permissions (owner, editor, viewer)
  - Users can only edit/delete their own comments
  - System operations have special policies for sync processes

#### Indexes
- Primary key indexes on all `id` columns
- Foreign key indexes for efficient joins
- Composite indexes for common query patterns
- GIN indexes for JSONB columns (labels, assignees, text_selection)
- Full-text search indexes on issue/PR titles and bodies
- Unique constraints where needed

#### Foreign Keys
- Cascade deletes where appropriate (e.g., deleting project deletes all related data)
- Proper referential integrity throughout

### Security Considerations

1. **Token Encryption**: Repository tokens are stored encrypted (encryption handled by application layer)
2. **RLS Policies**: Strict access control based on project membership
3. **Role-Based Access**: Different permissions for owner, editor, viewer roles
4. **System Operations**: Separate policies for automated sync processes

### Usage with Supabase CLI

```bash
# Apply all migrations
supabase db push

# Or apply individually
psql -h <host> -U <user> -d <database> -f 001_create_enum_types.sql
psql -h <host> -U <user> -d <database> -f 002_create_users_table.sql
# ... etc
```

### Usage with Supabase Dashboard

1. Navigate to SQL Editor in Supabase Dashboard
2. Copy and paste each migration file in order
3. Execute each migration

## Database Schema Overview

### Core Tables
- **users** - User accounts and authentication
- **projects** - User-created projects
- **project_members** - Project membership and roles
- **repositories** - GitHub/GitCode repository connections

### Cache Tables
- **issues** - Cached issue data with ETag support
- **pull_requests** - Cached PR data with ETag support
- **issue_pr_relations** - Links between issues and PRs

### Commenting System
- **issue_comments** - Internal comments on issues
- **pr_comments** - Internal comments on PRs
- **document_comments** - Comments on document versions

### Documentation
- **documents** - Collaborative markdown documents
- **document_versions** - Version history for documents

### System Tables
- **sync_jobs** - Track synchronization status
- **rate_limit_tracker** - Monitor API rate limits

## Notes

- All timestamps use `TIMESTAMP WITH TIME ZONE` for proper timezone handling
- JSONB is used for flexible data storage (labels, assignees, text selections)
- UUIDs are used for all primary keys with `gen_random_uuid()` defaults
- Cache tables store provider-specific IDs separately from internal UUIDs
