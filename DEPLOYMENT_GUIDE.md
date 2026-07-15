# GaoPulse Production Deployment Guide

This guide covers deploying GaoPulse to production using:
- **Frontend:** Vercel
- **Backend:** Railway
- **Database:** Supabase (Production)
- **Cache:** SQLite (ephemeral on Railway) or Railway Volume (persistent)

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Supabase Production Setup](#supabase-production-setup)
3. [Backend Deployment (Railway)](#backend-deployment-railway)
4. [Frontend Deployment (Vercel)](#frontend-deployment-vercel)
5. [Environment Variables Reference](#environment-variables-reference)
6. [SSL & Domain Setup](#ssl--domain-setup)
7. [Post-Deployment Configuration](#post-deployment-configuration)
8. [Monitoring & Logging](#monitoring--logging)
9. [Troubleshooting](#troubleshooting)
10. [Alternative: Docker Deployment](#alternative-docker-deployment)

---

## Prerequisites

Before deploying, ensure you have:

- [ ] **Supabase Account** (https://supabase.com)
- [ ] **Vercel Account** (https://vercel.com)
- [ ] **Railway Account** (https://railway.app)
- [ ] **Custom Domain** (optional, recommended)
- [ ] **GitHub Repository** with GaoPulse code
- [ ] **Node.js 18+** locally for testing builds
- [ ] **Supabase CLI** installed (`npm install -g supabase`)

### Generate Required Secrets

```bash
# Generate JWT secret (32+ characters)
openssl rand -hex 32

# Generate encryption key (exactly 32 hex characters)
openssl rand -hex 16
```

---

## Supabase Production Setup

### 1. Create Production Project

1. Go to https://supabase.com/dashboard
2. Click **"New Project"**
3. Choose organization and set:
   - **Project Name:** `gaopulse-prod`
   - **Database Password:** Generate strong password (save it!)
   - **Region:** Choose closest to your users
4. Wait 2-3 minutes for project initialization

### 2. Apply Database Migrations

```bash
# Link to production project
supabase link --project-ref <your-project-ref>

# Push all migrations
supabase db push

# Verify migrations
supabase db diff
```

**Alternative:** Manual migration via SQL Editor in Supabase Dashboard:
1. Open **SQL Editor** in Supabase Dashboard
2. Run each migration file from `supabase/migrations/` in order (001 → 026)

### 3. Configure Auth Settings

In Supabase Dashboard → **Authentication** → **Settings**:

1. **Site URL:** Set to your frontend domain (e.g., `https://gaopulse.example.com`)
2. **Redirect URLs:** Add:
   - `https://gaopulse.example.com/auth/callback`
   - `https://gaopulse.example.com/login`
3. **JWT Expiry:** Default (3600 seconds) or adjust as needed
4. **Email Auth:** Enable if using email/password
5. **Rate Limits:** Configure for production (stricter than dev)

### 4. Enable Realtime (for sync_jobs)

In Supabase Dashboard → **Database** → **Replication**:

1. Find `sync_jobs` table
2. Enable **Realtime** replication
3. Verify with: `SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';`

### 5. Collect Production Credentials

From Supabase Dashboard → **Settings** → **API**:

- `SUPABASE_URL`: Project URL (e.g., `https://xxx.supabase.co`)
- `SUPABASE_ANON_KEY`: `anon` public key
- `SUPABASE_SERVICE_KEY`: `service_role` key ⚠️ **KEEP SECRET!**

---

## Backend Deployment (Railway)

Railway provides automatic deployments from Git with persistent storage options.

### 1. Create Railway Project

1. Go to https://railway.app/new
2. Click **"Deploy from GitHub repo"**
3. Select your GaoPulse repository
4. Railway auto-detects workspace structure

### 2. Configure Service Settings

#### Root Directory
- Set **Root Directory:** `backend`
- Set **Build Command:** `npm install && npm run build`
- Set **Start Command:** `npm run start`

#### Environment Variables

Add all variables from [Environment Variables Reference](#environment-variables-reference):

```bash
# In Railway Dashboard → Variables:
NODE_ENV=production
PORT=3001
FRONTEND_URL=https://your-frontend.vercel.app

# Supabase
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...

# JWT
JWT_SECRET=<your-generated-jwt-secret>

# Encryption
ENCRYPTION_KEY=<your-32-char-hex-key>

# APIs
GITHUB_API_URL=https://api.github.com
GITCODE_API_URL=https://api.gitcode.com/api/v5

# Optional: GitCode OAuth
GITCODE_CLIENT_ID=<your-gitcode-client-id>
GITCODE_CLIENT_SECRET=<your-gitcode-client-secret>
GITCODE_REDIRECT_URI=https://your-frontend.vercel.app/auth/callback/gitcode

# Logging
LOG_LEVEL=info
```

### 3. Persistent SQLite Cache (Optional)

By default, Railway uses ephemeral storage (cache resets on redeploy).

**Option A: Railway Volume (Persistent)**

1. In Railway Dashboard → **Service** → **Volumes**
2. Click **"New Volume"**
3. Set:
   - **Mount Path:** `/app/cache`
   - **Size:** 1GB (adjust as needed)
4. Update environment variable:
   ```bash
   SQLITE_DB_PATH=/app/cache/cache.db
   ```

**Option B: Ephemeral (Simpler, cache rebuilds on deploy)**

Keep default `SQLITE_DB_PATH=./cache.db` (no volume needed).

### 4. Deploy & Verify

1. Railway auto-deploys on push to main branch
2. Check **Deployments** tab for build logs
3. Once deployed, Railway provides a public URL: `https://xxx.railway.app`
4. Test health endpoint: `curl https://xxx.railway.app/health`

### 5. Run Seed Script (First Deploy Only)

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login and link
railway login
railway link

# Run seed in production
railway run npm run seed
```

**Or use Supabase SQL Editor** to manually insert demo user.

---

## Frontend Deployment (Vercel)

Vercel provides automatic deployments with built-in CDN and SSL.

### 1. Import Project

1. Go to https://vercel.com/new
2. Click **"Import Git Repository"**
3. Select your GaoPulse repository
4. Vercel detects Next.js automatically

### 2. Configure Build Settings

- **Framework Preset:** Next.js
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `.next` (default)
- **Install Command:** `npm install`
- **Node Version:** 18.x or higher

### 3. Environment Variables

Add in Vercel Dashboard → **Settings** → **Environment Variables**:

```bash
# Backend API
NEXT_PUBLIC_API_URL=https://your-backend.railway.app/api

# Supabase (Frontend)
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

**Important:** Only use `NEXT_PUBLIC_` prefix for client-side variables!

### 4. Deploy

1. Click **"Deploy"**
2. Vercel builds and deploys automatically
3. Production URL: `https://your-project.vercel.app`
4. Test: Open URL in browser, verify login works

### 5. Update Backend CORS

⚠️ **Critical:** Update Railway backend `FRONTEND_URL`:

```bash
# In Railway Dashboard → Variables:
FRONTEND_URL=https://your-project.vercel.app
```

Redeploy backend for CORS to take effect.

---

## Environment Variables Reference

### Backend (Railway)

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `NODE_ENV` | Yes | Environment mode | `production` |
| `PORT` | No | Server port (Railway auto-sets) | `3001` |
| `FRONTEND_URL` | Yes | Frontend origin for CORS | `https://app.example.com` |
| `SUPABASE_URL` | Yes | Supabase project URL | `https://xxx.supabase.co` |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon/public key | `eyJ...` |
| `SUPABASE_SERVICE_KEY` | Yes | Supabase service role key | `eyJ...` |
| `JWT_SECRET` | Yes | JWT signing secret (32+ chars) | `a1b2c3...` |
| `ENCRYPTION_KEY` | Yes | AES-256 key for tokens (32 hex) | `a1b2c3d4...` (16 bytes hex) |
| `GITHUB_API_URL` | No | GitHub API base URL | `https://api.github.com` |
| `GITCODE_API_URL` | No | GitCode API base URL | `https://api.gitcode.com/api/v5` |
| `GITCODE_CLIENT_ID` | No | GitCode OAuth client ID | `abc123` |
| `GITCODE_CLIENT_SECRET` | No | GitCode OAuth secret | `secret123` |
| `GITCODE_REDIRECT_URI` | No | OAuth callback URL | `https://app.example.com/auth/callback/gitcode` |
| `SQLITE_DB_PATH` | No | SQLite cache path | `./cache.db` or `/app/cache/cache.db` |
| `LOG_LEVEL` | No | Winston log level | `info` |
| `REDIS_URL` | No | Redis URL (optional) | `redis://...` |

### Frontend (Vercel)

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `NEXT_PUBLIC_API_URL` | Yes | Backend API URL | `https://api.example.com/api` |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL | `https://xxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key | `eyJ...` |

---

## SSL & Domain Setup

### Backend (Railway)

**Option 1: Use Railway Subdomain (Free SSL)**
- Railway provides: `https://xxx.railway.app`
- SSL automatically managed
- No setup required

**Option 2: Custom Domain**

1. In Railway Dashboard → **Settings** → **Domains**
2. Click **"Add Domain"**
3. Enter your domain: `api.example.com`
4. Add DNS records at your registrar:
   ```
   Type: CNAME
   Name: api
   Value: xxx.railway.app
   ```
5. Wait for DNS propagation (5-60 minutes)
6. Railway auto-provisions SSL via Let's Encrypt

### Frontend (Vercel)

**Option 1: Vercel Subdomain (Free SSL)**
- Vercel provides: `https://your-project.vercel.app`
- SSL automatically managed

**Option 2: Custom Domain**

1. In Vercel Dashboard → **Settings** → **Domains**
2. Click **"Add Domain"**
3. Enter your domain: `gaopulse.example.com` or `example.com`
4. Add DNS records at your registrar:
   ```
   # For subdomain:
   Type: CNAME
   Name: gaopulse
   Value: cname.vercel-dns.com

   # For apex domain:
   Type: A
   Name: @
   Value: 76.76.21.21
   ```
5. Wait for verification
6. Vercel auto-provisions SSL

**Update Environment Variables:**

After adding custom domains, update:
- Railway `FRONTEND_URL` → `https://gaopulse.example.com`
- Vercel `NEXT_PUBLIC_API_URL` → `https://api.example.com/api`
- Supabase **Site URL** → `https://gaopulse.example.com`
- Supabase **Redirect URLs** → Add custom domain URLs

---

## Post-Deployment Configuration

### 1. Create Demo User

Option A: Via Railway CLI:
```bash
railway run npm run seed
```

Option B: Via Supabase SQL Editor:
```sql
-- Insert demo user (password: demo123)
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES (
  gen_random_uuid(),
  'demo@gaopulse.com',
  crypt('demo123', gen_salt('bf')),
  now(),
  now(),
  now()
);
```

### 2. Test Authentication

1. Open frontend: `https://your-frontend.vercel.app/login`
2. Login with: `demo@gaopulse.com` / `demo123`
3. Verify:
   - Dashboard loads
   - Projects page accessible
   - No CORS errors in browser console

### 3. Test Repository Integration

1. Add a GitHub repository with valid token
2. Click **"Validate Token"** → Should succeed
3. Navigate to **Issues** → Should load cached data
4. Check Railway logs for sync activity

### 4. Verify Rate Limiting

Check `rate_limit_tracker` table in Supabase:
```sql
SELECT * FROM rate_limit_tracker ORDER BY updated_at DESC LIMIT 10;
```

### 5. Configure CORS (If Needed)

If encountering CORS errors:

1. Verify `FRONTEND_URL` in Railway exactly matches Vercel URL (including `https://`, no trailing slash)
2. Check backend logs for CORS error messages
3. Test with: `curl -H "Origin: https://your-frontend.vercel.app" https://your-backend.railway.app/health`

---

## Monitoring & Logging

### Railway (Backend)

**View Logs:**
1. Railway Dashboard → **Deployments** → Select deployment
2. Click **"View Logs"**
3. Filter by log level: `info`, `error`, `warn`

**Metrics:**
- Railway Dashboard → **Metrics**
- Shows: CPU, Memory, Network usage
- Set up alerts for high resource usage

**Log Retention:**
- Railway retains logs for 7 days on Hobby plan
- Upgrade for longer retention

### Vercel (Frontend)

**View Logs:**
1. Vercel Dashboard → **Deployments** → Select deployment
2. Click **"Functions"** → **"Logs"**
3. Shows: Build logs, runtime logs, errors

**Analytics:**
- Vercel Dashboard → **Analytics**
- Shows: Page views, real user metrics, Web Vitals
- Free tier: 100k events/month

**Error Tracking:**
- Integrate Sentry or LogRocket for detailed error tracking
- Add in `frontend/src/app/layout.tsx`:

```typescript
// Example: Sentry integration
import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
});
```

### Supabase

**Database Logs:**
1. Supabase Dashboard → **Logs**
2. View: Postgres logs, API logs, Auth logs
3. Retention: 7 days (free tier)

**Performance:**
1. Supabase Dashboard → **Database** → **Query Performance**
2. Shows: Slow queries, table statistics
3. Optimize indexes based on slow queries

**Monitoring:**
- Enable **Database Webhooks** for critical events
- Set up email alerts for:
  - High error rate
  - Database approaching limits
  - Failed migrations

### External Monitoring (Recommended)

**Uptime Monitoring:**
- Use [UptimeRobot](https://uptimerobot.com) (free)
- Monitor endpoints:
  - Frontend: `https://your-frontend.vercel.app`
  - Backend: `https://your-backend.railway.app/health`
- Alert via email/SMS on downtime

**Application Performance Monitoring (APM):**
- [New Relic](https://newrelic.com) (free tier available)
- [Datadog](https://www.datadoghq.com)
- [Better Stack](https://betterstack.com)

**Log Aggregation:**
- [Logtail](https://logtail.com)
- [Papertrail](https://www.papertrail.com)

---

## Troubleshooting

### Build Failures

**Backend (Railway):**
```bash
# Common issues:
# 1. TypeScript errors
npm run build  # Test locally first

# 2. Missing dependencies
npm install --workspaces

# 3. Environment variables not set
# Check Railway Dashboard → Variables
```

**Frontend (Vercel):**
```bash
# Test build locally:
cd frontend
npm run build

# Common issues:
# 1. Next.js ESLint errors → Fix or disable strict mode
# 2. Missing environment variables → Add to Vercel
# 3. Type errors → Run `npm run lint` locally
```

### CORS Errors

**Symptom:** Browser console shows:
```
Access to fetch at 'https://backend.railway.app/api/...' from origin 'https://frontend.vercel.app' has been blocked by CORS
```

**Fix:**
1. Verify `FRONTEND_URL` in Railway matches Vercel URL exactly
2. No trailing slash in `FRONTEND_URL`
3. Must include protocol: `https://`
4. Redeploy backend after changing `FRONTEND_URL`

### Database Connection Issues

**Symptom:** 500 errors, logs show "Could not connect to database"

**Fix:**
1. Verify Supabase credentials in Railway environment
2. Check Supabase project is active (not paused)
3. Test connection:
   ```bash
   railway run node -e "const { createClient } = require('@supabase/supabase-js'); const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY); client.from('projects').select('count').then(console.log);"
   ```

### SQLite Cache Issues

**Symptom:** Cache not persisting between deploys

**Fix:**
1. Ensure Railway Volume is mounted (see [Backend Deployment](#backend-deployment-railway))
2. Verify `SQLITE_DB_PATH` points to volume path
3. Check volume is attached in Railway Dashboard

### Rate Limit Exceeded

**Symptom:** GitHub/GitCode API returns 429 (Too Many Requests)

**Fix:**
1. Check `rate_limit_tracker` table for current limits
2. Wait for rate limit reset (shown in `reset_at` column)
3. Reduce sync frequency in code if needed
4. Use authenticated requests (higher limits)

### Authentication Failures

**Symptom:** Users cannot login, 401 errors

**Fix:**
1. Verify `JWT_SECRET` matches between backend and Supabase
2. Check Supabase **Site URL** and **Redirect URLs** are correct
3. Test demo user login
4. Check backend logs for JWT validation errors

### Deployment Rollback

**Railway:**
1. Dashboard → **Deployments**
2. Find previous working deployment
3. Click **"Redeploy"**

**Vercel:**
1. Dashboard → **Deployments**
2. Find previous deployment
3. Click **"⋯"** → **"Promote to Production"**

---

## Alternative: Docker Deployment

For self-hosting on VPS or cloud VM (AWS EC2, DigitalOcean, etc.).

### Docker Compose Setup

See `docker-compose.yml` in project root for complete configuration.

**Deploy:**

```bash
# Clone repository
git clone https://github.com/your-org/gaopulse.git
cd gaopulse

# Create .env file
cp .env.example .env
# Edit .env with production values

# Build and start
docker-compose up -d

# View logs
docker-compose logs -f

# Stop
docker-compose down
```

**Services:**
- Backend: `http://localhost:3001`
- Frontend: `http://localhost:3003`
- Redis: `localhost:6379` (optional, for rate limiting)

**Reverse Proxy (Nginx):**

```nginx
# /etc/nginx/sites-available/gaopulse
server {
    listen 80;
    server_name gaopulse.example.com;

    location / {
        proxy_pass http://localhost:3003;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

server {
    listen 80;
    server_name api.gaopulse.example.com;

    location / {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

**SSL with Certbot:**
```bash
sudo certbot --nginx -d gaopulse.example.com -d api.gaopulse.example.com
```

---

## Security Checklist

Before going live, verify:

- [ ] All environment variables are set correctly
- [ ] `SUPABASE_SERVICE_KEY` is never exposed to frontend
- [ ] CORS is restricted to your frontend domain only
- [ ] Supabase RLS policies are enabled on all tables
- [ ] Rate limiting is configured
- [ ] SSL/HTTPS is enabled on all domains
- [ ] Database backups are enabled (Supabase auto-backups)
- [ ] Monitoring and alerting are set up
- [ ] Demo user password is changed (or demo user is disabled)
- [ ] Error messages don't leak sensitive information

---

## Performance Optimization

### Backend

1. **Enable Redis for Rate Limiting** (optional):
   - Add Redis addon in Railway
   - Set `REDIS_URL` environment variable
   - Reduces database load for rate limit checks

2. **Connection Pooling:**
   - Supabase handles connection pooling automatically
   - For custom databases, configure `pg-pool`

3. **Caching Strategy:**
   - Ephemeral cache (default): Faster deploys, cache rebuilds
   - Persistent volume: Slower deploys, cache survives restarts

### Frontend

1. **Enable Vercel Edge Network:**
   - Automatically enabled for static assets
   - Add `export const runtime = 'edge'` for edge API routes

2. **Image Optimization:**
   - Use Next.js `<Image>` component
   - Configure `next.config.js` for external image domains

3. **Code Splitting:**
   - Next.js handles automatically
   - Use dynamic imports for heavy components:
     ```typescript
     const HeavyComponent = dynamic(() => import('./HeavyComponent'))
     ```

---

## Backup & Disaster Recovery

### Database Backups (Supabase)

**Automatic:**
- Supabase Pro: Daily backups, 7-day retention
- Supabase Free: No automatic backups

**Manual Backup:**
```bash
# Install PostgreSQL client
brew install postgresql  # macOS
# or: sudo apt-get install postgresql-client  # Linux

# Backup database
pg_dump "postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres" > backup.sql

# Restore
psql "postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres" < backup.sql
```

### Application State

**Export projects/repositories:**
```sql
-- In Supabase SQL Editor
COPY (SELECT * FROM projects) TO '/tmp/projects.csv' CSV HEADER;
COPY (SELECT * FROM repositories) TO '/tmp/repositories.csv' CSV HEADER;
```

**Backup strategy:**
- Schedule daily database backups
- Store backups in S3 or cloud storage
- Test restore procedure monthly

---

## Scaling Considerations

### When to Scale

Monitor these metrics:

1. **Railway Backend:**
   - CPU > 80% sustained
   - Memory > 80% sustained
   - Response time > 500ms average

2. **Vercel Frontend:**
   - Build time > 5 minutes
   - Edge function errors increase
   - Web Vitals degrade

3. **Supabase:**
   - Active connections > 60 (free tier limit)
   - Database size approaching 500MB (free tier)

### Scaling Options

**Railway:**
- Upgrade to Pro ($20/month)
- Enable horizontal scaling (multiple instances)
- Add Redis for caching and session storage

**Vercel:**
- Upgrade to Pro ($20/month per member)
- Enable Edge Network (automatic)
- Use Vercel KV for session storage

**Supabase:**
- Upgrade to Pro ($25/month)
- Connection pooling (Supavisor)
- Read replicas for analytics queries

---

## Support & Resources

**Documentation:**
- GaoPulse: `GAOPULSE_DEVELOPMENT_PLAN.md`
- Railway: https://docs.railway.app
- Vercel: https://vercel.com/docs
- Supabase: https://supabase.com/docs

**Community:**
- Railway Discord: https://discord.gg/railway
- Vercel Discord: https://vercel.com/discord
- Supabase Discord: https://discord.supabase.com

**Status Pages:**
- Railway: https://status.railway.app
- Vercel: https://vercel-status.com
- Supabase: https://status.supabase.com

---

## Next Steps

After successful deployment:

1. ✅ Test all critical features (login, repo sync, documents)
2. ✅ Set up monitoring and alerts
3. ✅ Configure custom domains
4. ✅ Enable backups
5. ✅ Document any deployment-specific configuration
6. ✅ Train team on production access
7. ✅ Plan for scaling and optimization

**Production Checklist:** [Security Checklist](#security-checklist)

---

*Last Updated: 2026-07-15*
