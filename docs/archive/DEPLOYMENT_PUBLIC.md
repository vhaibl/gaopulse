# GaoPulse Public Deployment

## 🌐 Live URL
**https://gao.vaso.lol**

## 🔐 Demo Access
- Email: `demo@gaopulse.com`
- Password: `demo123456`

## 📊 Architecture

```
Internet (HTTPS)
    ↓
Cloudflare DNS (gao.vaso.lol → 92.112.126.61)
    ↓
Caddy Web Server (Reverse Proxy + Auto SSL)
    ├── / → Next.js Frontend (localhost:3003)
    └── /api/* → Express Backend (localhost:3001)
            ↓
        Supabase (localhost:54321)
            ↓
        PostgreSQL (localhost:54322)
```

## 🔧 Configuration Files

### Caddy Configuration
**File:** `/etc/caddy/Caddyfile`
```caddy
gao.vaso.lol {
    # Frontend
    reverse_proxy localhost:3003

    # Backend API
    handle /api/* {
        reverse_proxy localhost:3001
    }

    # Enable gzip compression
    encode gzip

    # Log
    log {
        output file /var/log/caddy/gao.vaso.lol.log
    }
}
```

### Environment Variables
**File:** `.env`
- `FRONTEND_URL=https://gao.vaso.lol`
- `COOKIE_DOMAIN=.vaso.lol`

**File:** `frontend/.env.local`
- `NEXT_PUBLIC_API_URL=https://gao.vaso.lol/api`

## 🚀 Services Status

All services run locally on the server:
- ✅ **Frontend**: https://gao.vaso.lol (Next.js on :3003)
- ✅ **Backend API**: https://gao.vaso.lol/api (Express on :3001)
- ✅ **Supabase**: http://127.0.0.1:54321 (Local)
- ✅ **PostgreSQL**: localhost:54322 (Local)
- ✅ **Caddy**: Listening on :80, :443 (Auto SSL)

## 🔒 SSL/TLS

Caddy automatically obtains and renews SSL certificates from Let's Encrypt.
- Certificate management: Automatic
- HTTPS redirect: Enabled (HTTP → HTTPS)
- HTTP/2: Enabled

## 📝 Logs

- **Caddy access log**: `/var/log/caddy/gao.vaso.lol.log`
- **Backend log**: `/tmp/backend.log`
- **Frontend log**: `/tmp/frontend.log`
- **Caddy system log**: `journalctl -u caddy`

## 🛠️ Management Commands

### Check Status
```bash
# Check services
ps aux | grep -E "(tsx watch|next dev)" | grep -v grep
curl https://gao.vaso.lol/api/health
curl https://gao.vaso.lol

# Check Caddy
sudo caddy validate --config /etc/caddy/Caddyfile
curl -s http://127.0.0.1:2019/config/ | python3 -m json.tool
```

### Restart Services
```bash
# Restart Backend
pkill -f "tsx watch src/index.ts"
cd /home/vhaibl/gaopulse/backend && nohup npm run dev > /tmp/backend.log 2>&1 &

# Restart Frontend
pkill -f "next dev"
cd /home/vhaibl/gaopulse/frontend && nohup npm run dev > /tmp/frontend.log 2>&1 &

# Reload Caddy (no downtime)
sudo caddy reload --config /etc/caddy/Caddyfile
```

### View Logs
```bash
# Backend logs
tail -f /tmp/backend.log

# Frontend logs
tail -f /tmp/frontend.log

# Caddy logs
sudo tail -f /var/log/caddy/gao.vaso.lol.log

# Caddy system logs
sudo journalctl -u caddy -f
```

## 🔐 Security Notes

1. **Firewall**: Ensure ports 80 and 443 are open
2. **SSL**: Automatic HTTPS with Let's Encrypt
3. **Cloudflare**: DNS managed via Cloudflare
4. **Local Services**: Supabase/PostgreSQL only accessible from localhost
5. **Cookies**: Domain set to `.vaso.lol` for subdomain sharing

## 🌍 DNS Configuration

**Domain**: vaso.lol (Cloudflare managed)

**DNS Record**:
- Type: A
- Name: gao
- Content: 92.112.126.61
- Proxy: Yes (Orange cloud - Cloudflare proxy enabled)

## 📦 Data

Demo database includes:
- 1 demo user (demo@gaopulse.com)
- 2 projects
- 3 repositories (GitHub + GitCode)
- 5 Issues
- 3 Pull Requests

## 🔄 Backup & Restore

### Backup Database
```bash
cd /home/vhaibl/gaopulse
supabase db dump -f backup.sql
```

### Restore Database
```bash
psql postgresql://postgres:postgres@localhost:54322/postgres < backup.sql
```

## 📚 Additional Documentation

- Local Setup: `RUNNING_LOCALLY.md`
- Development Plan: `GAOPULSE_DEVELOPMENT_PLAN.md`
- Setup Summary: `SETUP_COMPLETE.md`

---

**🎉 GaoPulse доступен по адресу: https://gao.vaso.lol**
