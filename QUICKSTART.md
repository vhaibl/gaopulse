# GaoPulse Quick Start Guide

Быстрое руководство по запуску GaoPulse в различных сценариях.

## Contents

- [Local Development](#local-development)
- [Docker Local](#docker-local)
- [Vercel + Railway](#vercel--railway)
- [Self-Hosted Docker](#self-hosted-docker)

---

## Local Development

### 1-Minute Setup

```bash
# Clone and install
git clone https://github.com/vhaibl/gaopulse.git
cd gaopulse
npm install

# Configure
cp .env.example .env
# Edit .env with your Supabase credentials

# Start services
supabase start
supabase db reset

# Seed demo data
cd backend && npm run seed && cd ..

# Run development servers
npm run dev

# Access
# Frontend: http://localhost:3003
# Backend: http://localhost:3001
# Demo user: demo@gaopulse.com / demo123
```

### Development Commands

```bash
npm run dev              # Start both services
npm run dev:backend      # Backend only (port 3001)
npm run dev:frontend     # Frontend only (port 3003)
npm test                 # Run all tests
npm run lint             # Lint all workspaces
npm run clean            # Clean build artifacts
```

---

## Docker Local

### Prerequisites

```bash
docker --version        # Docker 20.10+
docker-compose --version # Docker Compose 2.0+
```

### 5-Minute Setup

```bash
# Clone
git clone https://github.com/vhaibl/gaopulse.git
cd gaopulse

# Configure environment
cp .env.example .env.docker
# Edit .env.docker with Supabase credentials

# Start Docker services
docker-compose --env-file .env.docker up -d

# Initialize database (first time only)
docker exec gaopulse-backend npm run seed

# Access services
# Frontend: http://localhost:3003
# Backend: http://localhost:3001
# Redis: localhost:6379
```

### Docker Commands

```bash
# View logs
docker-compose logs -f                    # All services
docker-compose logs -f backend            # Backend only
docker-compose logs --tail=100 backend    # Last 100 lines

# Service status
docker-compose ps

# Health checks
curl http://localhost:3001/health
curl http://localhost:3003

# Shell access
docker exec -it gaopulse-backend sh
docker exec -it gaopulse-frontend sh

# Stop/restart
docker-compose stop
docker-compose restart backend
docker-compose down        # Remove all containers
```

### Production Docker Setup

```bash
# Configure production env
cp .env.production.example .env.production
# Edit .env.production with all required values

# Start with production profile
docker-compose -f docker-compose.yml \
               -f docker-compose.prod.yml \
               --env-file .env.production \
               up -d

# Monitor
docker-compose ps
docker stats
docker-compose logs -f
```

---

## Vercel + Railway

### Step 1: Prepare Code

```bash
# Ensure code is on GitHub
git push origin main
```

### Step 2: Deploy Frontend to Vercel

1. Go to [vercel.com](https://vercel.com)
2. Click "New Project"
3. Import your GitHub repository
4. **Root Directory:** `frontend`
5. **Build Command:** `npm run build:frontend`
6. **Environment Variables** → Add:
   ```
   NEXT_PUBLIC_API_URL = https://your-railway-backend-url/api
   NEXT_PUBLIC_SUPABASE_URL = your-supabase-url
   NEXT_PUBLIC_SUPABASE_ANON_KEY = your-anon-key
   ```
7. Click "Deploy"

### Step 3: Deploy Backend to Railway

1. Go to [railway.app](https://railway.app)
2. Create "New Project" → "Deploy from GitHub"
3. Select gaopulse repository
4. **Root Directory:** `backend`
5. **Build Command:** `npm run build:backend`
6. **Start Command:** `npm start --workspace=backend`
7. **Environment Variables** → Add all from `.env.production.example`:
   ```
   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY
   JWT_SECRET, ENCRYPTION_KEY
   FRONTEND_URL, LOG_LEVEL
   ```
8. Click "Deploy"

### Step 4: Connect Services

1. Get Railway backend URL from deployment logs
2. Update Vercel `NEXT_PUBLIC_API_URL` with Railway URL
3. Update Railway `FRONTEND_URL` with Vercel URL
4. Redeploy both services

### Verify Deployment

```bash
# Test backend health
curl https://your-railway-backend.railway.app/health

# Test frontend
open https://your-vercel-frontend.vercel.app

# Check logs
# Vercel: Project → Deployments → View Logs
# Railway: Project → Deployments → View Logs
```

---

## Self-Hosted Docker

### On Your VPS

```bash
# SSH to server
ssh root@your-vps-ip

# Clone repository
git clone https://github.com/vhaibl/gaopulse.git
cd gaopulse

# Configure production environment
nano .env.production
# Fill in all required variables

# Set up SSL (Let's Encrypt)
sudo apt-get install certbot
sudo certbot certonly --standalone -d your-domain.com

# Copy certificates
mkdir -p docker/nginx/ssl
sudo cp /etc/letsencrypt/live/your-domain.com/fullchain.pem docker/nginx/ssl/
sudo cp /etc/letsencrypt/live/your-domain.com/privkey.pem docker/nginx/ssl/
sudo chown -R $USER:$USER docker/nginx/ssl/

# Start services
docker-compose -f docker-compose.yml \
               -f docker-compose.prod.yml \
               --env-file .env.production \
               up -d

# Verify
docker-compose ps
curl https://your-domain.com/health
```

### Systemd Auto-Start

Create `/etc/systemd/system/gaopulse.service`:

```ini
[Unit]
Description=GaoPulse Application
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=/root/gaopulse
User=root
ExecStart=/usr/bin/docker-compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d
ExecStop=/usr/bin/docker-compose -f docker-compose.yml -f docker-compose.prod.yml down
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable gaopulse
sudo systemctl start gaopulse
sudo systemctl status gaopulse
```

---

## Environment Variables Checklist

### Development (.env)

```bash
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
SUPABASE_URL=<your-supabase-url>
SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_KEY=<your-service-key>
JWT_SECRET=<random-string>
ENCRYPTION_KEY=<32-hex-chars>
```

### Production (.env.production)

```bash
NODE_ENV=production
FRONTEND_URL=https://your-frontend-domain.com
SUPABASE_URL=https://your-prod-project.supabase.co
SUPABASE_ANON_KEY=<production-anon-key>
SUPABASE_SERVICE_KEY=<production-service-key>
JWT_SECRET=<secure-random-secret>
ENCRYPTION_KEY=<secure-32-hex-chars>
NEXT_PUBLIC_API_URL=https://your-api-domain.com/api
NEXT_PUBLIC_SUPABASE_URL=https://your-prod-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<production-anon-key>
LOG_LEVEL=info
REDIS_URL=redis://redis:6379
```

---

## Troubleshooting

### Backend Won't Start

```bash
# Check logs
docker logs gaopulse-backend

# Verify environment variables
docker exec gaopulse-backend env | grep SUPABASE

# Test database connection
docker exec gaopulse-backend curl http://localhost:3001/health
```

### Frontend Can't Reach Backend

```bash
# Check API URL is correct
docker exec gaopulse-frontend env | grep NEXT_PUBLIC_API_URL

# Test from container
docker exec gaopulse-frontend curl http://backend:3001/health

# Check CORS headers
curl -H "Origin: http://localhost:3000" -v http://localhost:3001/health
```

### Database Issues

```bash
# Reset local Supabase
supabase db reset

# Reseed data
cd backend && npm run seed
```

### Docker Port Conflicts

```bash
# Find what's using the port
lsof -i :3001

# Use different port in docker-compose.yml
# Change: "3001:3001" to "3002:3001"
```

---

## Performance Tips

### Local Development

```bash
# Use hot reload (automatic on npm run dev)
npm run dev

# Run specific test file
npm test -- src/services/__tests__/cache.service.test.ts

# Check bundle size
npm run build:frontend
npx next-bundle-analyzer
```

### Docker Production

```bash
# Monitor resource usage
docker stats

# View slow queries (PostgreSQL)
docker exec gaopulse-postgres psql -U postgres -d gaopulse \
  -c "SELECT * FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;"

# Clear Redis cache
docker exec gaopulse-redis redis-cli FLUSHALL

# Rebuild without cache
docker-compose build --no-cache backend
```

---

## Monitoring

### Health Checks

```bash
# Backend
curl -s http://localhost:3001/health | jq .

# Frontend
curl -s http://localhost:3003 | head -20

# All services
for service in backend frontend redis; do
  echo "=== $service ==="
  docker exec gaopulse-$service curl -s http://localhost/health 2>/dev/null || echo "Not responding"
done
```

### Logs

```bash
# Real-time logs
docker-compose logs -f

# Errors only
docker-compose logs | grep -i error

# Last 100 lines
docker-compose logs --tail=100
```

---

## Next Steps

- [ ] Read full [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed guides
- [ ] Set up monitoring and alerting
- [ ] Configure backups
- [ ] Set up CI/CD pipeline
- [ ] Enable SSL/TLS
- [ ] Configure custom domain
- [ ] Set up log aggregation

---

## Support

For help:

1. Check logs: `docker-compose logs -f`
2. Run health check: `curl http://localhost:3001/health`
3. Review [DEPLOYMENT.md](./DEPLOYMENT.md)
4. Open GitHub issue: https://github.com/vhaibl/gaopulse/issues

