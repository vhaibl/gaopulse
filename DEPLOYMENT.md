# GaoPulse Deployment Guide

Полное руководство по развертыванию GaoPulse на различных платформах.

## Table of Contents

1. [Local Development](#local-development)
2. [Docker Deployment](#docker-deployment)
3. [Vercel (Frontend)](#vercel-frontend)
4. [Railway (Backend)](#railway-backend)
5. [Render](#render)
6. [Self-Hosted (VPS)](#self-hosted-vps)
7. [Kubernetes](#kubernetes)
8. [Environment Variables](#environment-variables)
9. [Health Checks & Monitoring](#health-checks--monitoring)
10. [Troubleshooting](#troubleshooting)

---

## Local Development

### Prerequisites

- Node.js 18+ (recommend 20)
- npm 9+
- Docker & Docker Compose (optional, for local services)
- Git

### Setup

1. Clone the repository:
```bash
git clone https://github.com/vhaibl/gaopulse.git
cd gaopulse
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your development values
```

4. Start Supabase (local):
```bash
supabase start
supabase db reset  # Apply migrations
```

5. Seed demo data:
```bash
cd backend && npm run seed && cd ..
```

6. Start development servers:
```bash
npm run dev
# Frontend: http://localhost:3003
# Backend: http://localhost:3001
```

---

## Docker Deployment

### Local Docker Development

1. Create `.env.docker` for development:
```bash
cp .env.example .env.docker
```

2. Start services:
```bash
# Development setup (backend + frontend + redis)
docker-compose up -d

# Production setup with nginx
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# With local PostgreSQL
docker-compose --profile local-db up -d
```

3. Initialize database:
```bash
docker exec gaopulse-backend npm run seed
```

4. Access services:
- Frontend: http://localhost:3003
- Backend API: http://localhost:3001/api
- Redis: localhost:6379
- Nginx: http://localhost

### Docker Images

Build custom images:

```bash
# Backend image
docker build -f backend/Dockerfile -t gaopulse-backend:latest .

# Frontend image
docker build -f frontend/Dockerfile -t gaopulse-frontend:latest .

# Push to registry
docker tag gaopulse-backend:latest your-registry.com/gaopulse-backend:latest
docker push your-registry.com/gaopulse-backend:latest
```

---

## Vercel (Frontend)

### Setup

1. Create Vercel project:
```bash
npm install -g vercel
vercel link
```

2. Set environment variables in Vercel dashboard:
   - Go to Project Settings → Environment Variables
   - Add for **Production**, **Preview**, **Development**:
     ```
     NEXT_PUBLIC_API_URL
     NEXT_PUBLIC_SUPABASE_URL
     NEXT_PUBLIC_SUPABASE_ANON_KEY
     ```

3. Deploy:
```bash
vercel deploy --prod
```

### Configuration

- **Framework Preset:** Next.js
- **Root Directory:** frontend
- **Build Command:** `npm run build:frontend`
- **Output Directory:** frontend/.next
- **Install Command:** `npm install`

### Environment Variable References

Use Vercel's environment variable system for secrets:

```json
{
  "env": {
    "NEXT_PUBLIC_API_URL": "@gaopulse-api-url",
    "NEXT_PUBLIC_SUPABASE_URL": "@gaopulse-supabase-url",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY": "@gaopulse-supabase-anon-key"
  }
}
```

### Custom Domain

1. In Vercel dashboard, go to Settings → Domains
2. Add your domain and configure DNS records
3. Update `FRONTEND_URL` in backend config

---

## Railway (Backend)

### Setup

1. Create Railway project:
```bash
npm install -g @railway/cli
railway login
railway init
```

2. Connect GitHub repository:
   - Railway dashboard → New Project → Deploy from GitHub
   - Select gaopulse repository

3. Add services:
   - **Backend:** Deploy from /backend directory
   - **PostgreSQL:** Add from Railway templates (optional, use Supabase instead)
   - **Redis:** Add from Railway templates

4. Set environment variables:
   - Go to Project Settings → Variables
   - Add all variables from `.env.production.example`

5. Deploy:
```bash
railway deploy
```

### Configuration

Railway uses `backend/railway.json`:

```json
{
  "build": {
    "builder": "NIXPACKS",
    "buildCommand": "npm install && npm run build:backend"
  },
  "deploy": {
    "startCommand": "npm start --workspace=backend",
    "healthcheckPath": "/health"
  }
}
```

### Health Checks

Railway automatically monitors:
- Endpoint: `GET /health`
- Interval: 30 seconds
- Timeout: 10 seconds
- Auto-restart on failure

---

## Render

### Setup

1. Create Render account and new project
2. Connect GitHub repository
3. Create services (in order):
   - PostgreSQL (optional, use Supabase instead)
   - Redis
   - Backend
   - Frontend

### Backend Service

1. **Environment:** Node
2. **Build Command:** `npm run build:backend`
3. **Start Command:** `npm start --workspace=backend`
4. **Plan:** Standard or higher
5. **Environment Variables:** All from `.env.production.example`

### Frontend Service

1. **Environment:** Node
2. **Build Command:** `npm run build:frontend`
3. **Start Command:** `npm start --workspace=frontend`
4. **Plan:** Free or Starter

### Using render.yaml

```bash
# Deploy with render.yaml config
cat render.yaml | render deploy
```

---

## Self-Hosted (VPS)

### Prerequisites

- Ubuntu 20.04+ or similar Linux distribution
- Docker & Docker Compose installed
- SSL certificate (Let's Encrypt)
- Domain name

### Setup Steps

1. SSH to your VPS:
```bash
ssh root@your-vps-ip
```

2. Clone repository:
```bash
git clone https://github.com/vhaibl/gaopulse.git
cd gaopulse
```

3. Create production environment file:
```bash
cp .env.production.example .env.production
nano .env.production
# Edit with your values
```

4. Set up SSL certificates:
```bash
sudo apt-get install certbot python3-certbot-nginx
sudo certbot certonly --standalone -d your-domain.com
```

5. Configure Nginx:
```bash
mkdir -p docker/nginx/ssl
cp /etc/letsencrypt/live/your-domain.com/fullchain.pem docker/nginx/ssl/
cp /etc/letsencrypt/live/your-domain.com/privkey.pem docker/nginx/ssl/
```

6. Start services:
```bash
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

7. Enable auto-renewal:
```bash
sudo systemctl enable certbot.timer
sudo systemctl start certbot.timer
```

### Systemd Service

Create `/etc/systemd/system/gaopulse.service`:

```ini
[Unit]
Description=GaoPulse Docker Compose Service
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
WorkingDirectory=/root/gaopulse
ExecStart=/usr/bin/docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
ExecStop=/usr/bin/docker-compose -f docker-compose.yml -f docker-compose.prod.yml down
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable gaopulse
sudo systemctl start gaopulse
```

### Monitoring & Logs

```bash
# View logs
docker-compose -f docker-compose.yml -f docker-compose.prod.yml logs -f

# View service status
docker-compose ps

# Service health
curl http://localhost:3001/health
```

---

## Kubernetes

### Prerequisites

- kubectl configured
- Helm 3+
- Kubernetes cluster (1.21+)

### Create Helm Chart

1. Create chart structure:
```bash
mkdir -p helm/gaopulse
cd helm/gaopulse
```

2. Create `Chart.yaml`:
```yaml
apiVersion: v2
name: gaopulse
version: 1.0.0
appVersion: "1.0.0"
description: Collaborative project management for GitHub/GitCode
```

3. Create values.yaml:
```yaml
replicaCount: 2

backend:
  image: your-registry/gaopulse-backend:latest
  replicas: 2
  resources:
    requests:
      memory: "256Mi"
      cpu: "250m"
    limits:
      memory: "512Mi"
      cpu: "500m"

frontend:
  image: your-registry/gaopulse-frontend:latest
  replicas: 2
  resources:
    requests:
      memory: "128Mi"
      cpu: "100m"
    limits:
      memory: "256Mi"
      cpu: "250m"

redis:
  enabled: true
  replicas: 1
```

### Deploy

```bash
# Create namespace
kubectl create namespace gaopulse

# Create secrets
kubectl create secret generic gaopulse-secrets \
  --from-literal=supabase-url=$SUPABASE_URL \
  --from-literal=supabase-anon-key=$SUPABASE_ANON_KEY \
  --from-literal=jwt-secret=$JWT_SECRET \
  --from-literal=encryption-key=$ENCRYPTION_KEY \
  -n gaopulse

# Install Helm chart
helm install gaopulse ./helm/gaopulse -n gaopulse

# Check deployment
kubectl get all -n gaopulse
```

---

## Environment Variables

### Required Variables

```bash
# Application
NODE_ENV=production
PORT=3001
FRONTEND_URL=https://your-frontend-domain.com

# Supabase (Production)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...

# Security
JWT_SECRET=your-random-jwt-secret
ENCRYPTION_KEY=your-32-hex-character-encryption-key

# Database (if using local PostgreSQL)
DATABASE_URL=postgresql://...
DIRECT_URL=postgresql://...

# Frontend
NEXT_PUBLIC_API_URL=https://your-api-domain.com/api
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

### Optional Variables

```bash
# Redis
REDIS_URL=redis://host:6379
REDIS_PASSWORD=your-redis-password

# GitHub/GitCode OAuth
GITCODE_CLIENT_ID=...
GITCODE_CLIENT_SECRET=...
GITCODE_REDIRECT_URI=https://your-domain.com/auth/callback/gitcode

# Logging
LOG_LEVEL=info  # error, warn, info, debug
```

See `.env.production.example` for complete reference with descriptions.

---

## Health Checks & Monitoring

### Backend Health Check

```bash
# Simple check
curl http://backend:3001/health

# With verbose output
curl -v http://backend:3001/health
```

Response format:
```json
{
  "status": "healthy",
  "timestamp": "2026-07-15T12:00:00Z",
  "uptime": 3600,
  "database": "connected",
  "cache": "connected"
}
```

### Monitoring Services

#### Prometheus Metrics

Enable metrics export:
```bash
# Backend exposes metrics at /metrics
curl http://backend:3001/metrics
```

#### Docker Stats

```bash
docker stats gaopulse-backend gaopulse-frontend gaopulse-redis
```

#### Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend

# Last 100 lines
docker-compose logs --tail=100 backend
```

### Alerting

Configure alerts for:
- Service down (health check fails)
- High memory usage (>80%)
- High CPU usage (>80%)
- Disk space low (<20% free)
- Database connection failures
- Redis connection failures

---

## Troubleshooting

### Common Issues

#### 1. Backend Won't Start

```bash
# Check logs
docker logs gaopulse-backend

# Verify environment variables
docker exec gaopulse-backend env | grep SUPABASE

# Check database connection
curl -X POST http://localhost:3001/api/health
```

#### 2. Frontend Can't Connect to Backend

```bash
# Check CORS configuration
curl -H "Origin: http://localhost:3000" -v http://localhost:3001/api/

# Verify NEXT_PUBLIC_API_URL
docker exec gaopulse-frontend grep -r "NEXT_PUBLIC_API_URL" .env
```

#### 3. Redis Connection Failed

```bash
# Test Redis connection
docker exec gaopulse-redis redis-cli ping

# Check Redis logs
docker logs gaopulse-redis

# Verify REDIS_URL
docker exec gaopulse-backend env | grep REDIS
```

#### 4. Database Migrations Failed

```bash
# Check Supabase migrations
supabase status

# Reapply migrations
supabase db reset

# Seed data
npm run seed
```

#### 5. Docker Compose Port Conflicts

```bash
# Find what's using the port
lsof -i :3001

# Change port in docker-compose.yml
# Or stop the conflicting service
```

### Debug Mode

Enable debug logging:

```bash
# In .env or docker-compose.yml
LOG_LEVEL=debug

# Restart services
docker-compose restart backend
```

### Performance Issues

```bash
# Check resource usage
docker stats

# View slow queries (if using PostgreSQL)
docker exec gaopulse-postgres psql -U postgres -d gaopulse \
  -c "SELECT * FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;"

# Clear Redis cache
docker exec gaopulse-redis redis-cli FLUSHALL
```

### Reset Everything

⚠️ **Warning: This deletes all data**

```bash
# Stop all services
docker-compose down

# Remove volumes
docker volume rm gaopulse_*

# Start fresh
docker-compose up -d
npm run seed
```

---

## Production Checklist

Before deploying to production:

- [ ] All environment variables configured
- [ ] Supabase production project created
- [ ] ENCRYPTION_KEY securely backed up
- [ ] Database migrations applied
- [ ] SSL certificate installed
- [ ] Domain DNS configured
- [ ] CORS origins restricted
- [ ] Rate limiting configured
- [ ] Monitoring and alerting enabled
- [ ] Backup strategy implemented
- [ ] Log aggregation configured
- [ ] Security headers configured
- [ ] HSTS enabled
- [ ] Admin user created
- [ ] Staging environment tested

---

## Support

For issues or questions:

1. Check [GitHub Issues](https://github.com/vhaibl/gaopulse/issues)
2. Review logs: `docker-compose logs -f`
3. Run health check: `curl http://localhost:3001/health`
4. Contact: support@gaopulse.com

