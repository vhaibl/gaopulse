# Database Seed Scripts

This directory contains database seed scripts for initializing the GaoPulse database with sample data.

## Available Scripts

### `seed.ts` - Demo User Seed

Creates a demo user account with sample projects, repositories, issues, and pull requests for demonstration and testing purposes.

## Usage

### Development (with tsx)

```bash
npm run seed
```

### Production (after build)

```bash
npm run build
npm run seed:prod
```

## What Gets Created

The seed script creates:

1. **Demo User**
   - Email: `demo@gaopulse.com`
   - Password: `demo123456`
   - Username: `demouser`

2. **Projects** (2)
   - GaoPulse Demo Project
   - My First Project

3. **Repositories** (3)
   - Demo App (GitHub)
   - Demo Backend API (GitHub)
   - First Repository (GitCode)

4. **Issues** (5)
   - Mix of open and closed issues
   - Various labels (bug, enhancement, documentation, etc.)
   - Sample assignees and authors

5. **Pull Requests** (3)
   - Mix of open and merged PRs
   - Linked to issues via relations

6. **Issue-PR Relations** (3)
   - Links between issues and PRs that fix them

7. **Issue Comments** (2)
   - Sample comments on issues

## Environment Variables Required

Make sure these environment variables are set before running the seed:

```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_supabase_service_key
ENCRYPTION_KEY=your_32_character_encryption_key
```

## Idempotency

The seed script is idempotent - it checks if the demo user already exists and skips seeding if found. This prevents duplicate data creation.

## Running After Migrations

The seed script should be run **after** all database migrations have been applied:

```bash
# 1. Apply migrations (via Supabase CLI or your migration tool)
supabase db push

# 2. Run seed
npm run seed
```

## Security Notes

- The seed uses `SUPABASE_SERVICE_KEY` to bypass Row Level Security (RLS) policies
- Demo repository tokens are encrypted but are dummy values
- Never use the demo user credentials in production
- The seed creates a user marked with `is_demo_user = true` for easy identification

## Customization

To customize the seed data, edit the arrays in `seed.ts`:

- `projects` - Add/modify project definitions
- `repositories` - Add/modify repository definitions
- `issues` - Add/modify issue definitions
- `pullRequests` - Add/modify PR definitions
- `relations` - Add/modify issue-PR relations
- `issueComments` - Add/modify comments

## Troubleshooting

### "Demo user already exists"

The seed has already been run. To re-seed:

1. Delete the demo user from the database
2. Run the seed script again

### "Missing Supabase credentials"

Ensure your `.env` file contains valid Supabase credentials.

### "ENCRYPTION_KEY must be exactly 32 characters"

Generate a 32-character encryption key:

```bash
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

Add it to your `.env` file as `ENCRYPTION_KEY`.
