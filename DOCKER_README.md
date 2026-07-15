# GaoPulse Docker Deployment

Quick start guide for deploying GaoPulse using Docker Compose.

## Prerequisites

- Docker 20.10+
- Docker Compose 2.0+
- Supabase account (production project)

## Quick Start

1. **Clone and configure:**

```bash
git clone https://github.com/your-org/gaopulse.git
cd gaopulse

# Create environment file
cp .env.example .env
# Edit .env with your production values
```

2. **Start services:**

```bash
# Without nginx (direct access)
docker-compose up -d

# With nginx reverse proxy
docker-compose --profile with-nginx up -d
```

3. **Access application:**

- Frontend: http://localhost:3003
- Backend API: http://localhost:3001
- Backend Health: http://localhost:3001/health

## Environment Configuration

Edit `.env` file with your production values:

```bash
# Required
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...
JWT_SECRET=$(openssl rand -hex 32)
ENCRYPTION_KEY=$(openssl rand -hex 16)

# Optional
FRONTEND_URL=http://localhost:3003
NEXT_PUBLIC_API_URL=http://localhost:3001/api
GITCODE_CLIENT_ID=your_client_id
GITCODE_CLIENT_SECRET=your_client_secret
```

## Service Management

```bash
# View logs
docker-compose logs -f
docker-compose logs -f backend
docker-compose logs -f frontend

# Restart services
docker-compose restart

# Stop services
docker-compose down

# Rebuild after code changes
docker-compose up -d --build
```

## Production Setup with Nginx

1. **Update nginx configuration:**

Edit `nginx/nginx.conf`:
- Replace `example.com` with your domain
- Replace `api.example.com` with your API domain

2. **Configure SSL:**

```bash
# Install certbot
sudo apt-get install certbot

# Get SSL certificates
sudo certbot certonly --standalone \
  -d example.com \
  -d api.example.com

# Copy certificates
sudo cp /etc/letsencrypt/live/example.com/fullchain.pem nginx/ssl/
sudo cp /etc/letsencrypt/live/example.com/privkey.pem nginx/ssl/
```

3. **Uncomment SSL lines in `nginx/nginx.conf`**

4. **Start with nginx:**

```bash
docker-compose --profile with-nginx up -d
```

## Volumes

Data persisted in Docker volumes:

- `backend-cache`: SQLite cache database
- `backend-logs`: Application logs
- `redis-data`: Redis persistence
- `nginx-logs`: Nginx access/error logs

## Backup

```bash
# Backup volumes
docker run --rm -v gaopulse_backend-cache:/data -v $(pwd):/backup \
  alpine tar czf /backup/cache-backup.tar.gz -C /data .

# Restore volumes
docker run --rm -v gaopulse_backend-cache:/data -v $(pwd):/backup \
  alpine tar xzf /backup/cache-backup.tar.gz -C /data
```

## Troubleshooting

**Container won't start:**
```bash
docker-compose logs <service-name>
docker-compose ps
```

**Reset everything:**
```bash
docker-compose down -v  # Warning: deletes all data!
docker-compose up -d
```

**Check health:**
```bash
docker-compose ps
curl http://localhost:3001/health
curl http://localhost:3003
```

For detailed deployment instructions, see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).
