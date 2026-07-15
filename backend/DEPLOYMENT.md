# Backend Deployment Guide

## Railway Deployment

This backend is configured for deployment on Railway.app with automated build and health checks.

### Configuration Files

- **`railway.json`** - Primary Railway configuration with build, deploy, and health check settings
- **`Procfile`** - Fallback process definition for Railway
- **`.railwayignore`** - Files to exclude from deployment

### Deployment Steps

1. **Connect Repository to Railway:**
   ```bash
   # Install Railway CLI
   npm install -g @railway/cli
   
   # Login to Railway
   railway login
   
   # Initialize project
   railway init
   ```

2. **Configure Environment Variables:**
   
   Required environment variables in Railway dashboard:
   
   ```bash
   # Supabase Configuration
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_KEY=your-service-key
   
   # JWT Secret
   JWT_SECRET=your-jwt-secret-min-32-chars
   
   # Token Encryption (32 hex characters)
   ENCRYPTION_KEY=your-encryption-key-32-hex-chars
   
   # Frontend URL (Railway provides this)
   FRONTEND_URL=https://your-frontend.railway.app
   
   # Node Environment
   NODE_ENV=production
   
   # Port (Railway provides this automatically)
   PORT=${{PORT}}
   ```

3. **Deploy:**
   ```bash
   # Push to trigger deployment
   railway up
   
   # Or link to GitHub and enable auto-deploy
   railway link
   ```

### Health Check

Railway will monitor the `/health` endpoint:
- **Endpoint:** `GET /health`
- **Expected Response:** `{ "status": "ok", "timestamp": "..." }`
- **Timeout:** 300 seconds (5 minutes) for initial startup
- **Restart Policy:** Automatic restart on failure (max 10 retries)

### Build Process

1. Railway runs: `npm install && npm run build`
2. TypeScript compiles to `dist/` directory
3. Railway starts: `npm start` (runs `node dist/index.js`)
4. Server listens on Railway-provided `$PORT` variable

### Post-Deployment

After successful deployment:

1. **Run Database Migrations:**
   ```bash
   # Connect to Railway shell
   railway shell
   
   # Apply Supabase migrations (if not auto-applied)
   # Note: Supabase migrations should be run via Supabase CLI
   ```

2. **Seed Demo User (Optional):**
   ```bash
   railway run npm run seed:prod
   ```

3. **Verify Health:**
   ```bash
   curl https://your-backend.railway.app/health
   ```

### Monitoring

- **Logs:** `railway logs` or view in Railway dashboard
- **Metrics:** CPU, memory, and network usage in Railway dashboard
- **Health Checks:** Automatic monitoring via `/health` endpoint

### Troubleshooting

**Build Fails:**
- Check that all dependencies are in `package.json` (not `devDependencies` for production deps)
- Verify TypeScript compiles locally: `npm run build`
- Check Railway build logs for specific errors

**Application Crashes:**
- Check Railway logs: `railway logs`
- Verify all environment variables are set correctly
- Ensure Supabase connection is working
- Check ENCRYPTION_KEY is exactly 32 hex characters

**Health Check Fails:**
- Verify `/health` endpoint is accessible
- Check if application is binding to `process.env.PORT`
- Increase `healthcheckTimeout` in `railway.json` if startup is slow

**CORS Errors:**
- Update `FRONTEND_URL` environment variable to match frontend domain
- Verify CORS middleware in `src/index.ts` includes Railway frontend URL

### Alternative Deployment Platforms

If not using Railway, you can deploy to other platforms:

**Render:**
- Build Command: `npm install && npm run build`
- Start Command: `npm start`
- Add same environment variables as above

**Heroku:**
- Uses `Procfile` automatically
- Set buildpacks: `heroku buildpacks:set heroku/nodejs`
- Add environment variables via: `heroku config:set KEY=value`

**Docker:**
- Create `Dockerfile` (not included yet)
- Build: `docker build -t gaopulse-backend .`
- Run: `docker run -p 3001:3001 --env-file .env gaopulse-backend`

### Security Checklist

Before deploying to production:

- [ ] All environment variables are set (no defaults from `.env`)
- [ ] `ENCRYPTION_KEY` is a cryptographically secure random 32-hex string
- [ ] `JWT_SECRET` is a strong random string (min 32 characters)
- [ ] `SUPABASE_SERVICE_KEY` is kept secret (never in code/logs)
- [ ] CORS is configured to only allow your production frontend domain
- [ ] `NODE_ENV=production` is set
- [ ] Rate limiting is enabled (if implemented)
- [ ] Supabase RLS policies are enabled on all tables
- [ ] Database backups are configured in Supabase dashboard

### Performance Optimization

For production:

1. **Enable compression:**
   ```typescript
   // Add to src/index.ts
   import compression from 'compression';
   app.use(compression());
   ```

2. **Add rate limiting:**
   ```typescript
   // Add to src/index.ts
   import rateLimit from 'express-rate-limit';
   const limiter = rateLimit({
     windowMs: 15 * 60 * 1000, // 15 minutes
     max: 100 // limit each IP to 100 requests per windowMs
   });
   app.use('/api', limiter);
   ```

3. **Configure caching headers:**
   - Set appropriate Cache-Control headers for static responses
   - Use ETags for conditional requests (already implemented for GitHub/GitCode)

4. **Monitor memory usage:**
   - Railway provides automatic scaling
   - Monitor memory leaks via Railway metrics
   - Consider adding memory limit: `node --max-old-space-size=512 dist/index.js`

### Scaling

Railway supports horizontal scaling:
- Go to Railway dashboard → Service Settings → Scaling
- Enable replicas for high availability
- Configure load balancing (automatic with multiple replicas)

### Continuous Deployment

Enable automatic deployments:
1. Link GitHub repository to Railway
2. Enable auto-deploy on push to `main` branch
3. Configure branch preview deployments for PRs (optional)

### Rollback

If deployment fails:
```bash
# View deployment history
railway deployments

# Rollback to previous deployment
railway rollback [deployment-id]
```
