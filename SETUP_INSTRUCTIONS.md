# GaoPulse Environment Setup

## Required: Supabase Configuration

You need to set up a Supabase project and update the `.env` file:

### 1. Create Supabase Project

1. Go to https://app.supabase.com
2. Click "New Project"
3. Choose organization and project name: `gaopulse`
4. Set a strong database password
5. Select region closest to you
6. Wait for project to be provisioned (~2 minutes)

### 2. Get Supabase Credentials

Once your project is ready:

1. Go to **Project Settings** → **API**
2. Copy the following values to `.env`:
   - **Project URL** → `SUPABASE_URL`
   - **anon public key** → `SUPABASE_ANON_KEY`
   - **service_role key** → `SUPABASE_SERVICE_KEY` (⚠️ Keep this secret!)

### 3. Update .env File

Replace these placeholders in `/home/vhaibl/gaopulse/.env`:

```bash
SUPABASE_URL=https://xxxxxxxxxxxxx.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 4. Run Database Migrations

```bash
cd /home/vhaibl/gaopulse

# Check if Supabase CLI is installed
supabase --version

# If not installed:
npm install -g supabase

# Link to your project
supabase link --project-ref YOUR_PROJECT_REF

# Run migrations
supabase db push

# Or manually run SQL in Supabase SQL Editor:
# Copy contents from /home/vhaibl/gaopulse/supabase/migrations/*.sql
```

### 5. Initialize SQLite Cache

```bash
cd /home/vhaibl/gaopulse/backend
sqlite3 cache.db < schema.sql
```

### 6. Run Seed Script

```bash
cd /home/vhaibl/gaopulse/backend
npm run seed
```

### 7. Start Development Servers

```bash
# Terminal 1 - Backend
cd /home/vhaibl/gaopulse/backend
npm run dev

# Terminal 2 - Frontend
cd /home/vhaibl/gaopulse/frontend
npm run dev
```

## Access the Application

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:3001
- **Demo Login:** 
  - Email: `demo@gaopulse.com`
  - Password: `demo123456`

## Generated Secrets (Already Set)

✅ **JWT_SECRET** - Generated securely
✅ **ENCRYPTION_KEY** - 32-character AES-256 key
✅ **Other configs** - Set to development defaults

## Next Steps

1. Set up Supabase project (⚠️ Required)
2. Update `.env` with Supabase credentials
3. Run migrations
4. Initialize SQLite cache
5. Run seed script
6. Start dev servers
