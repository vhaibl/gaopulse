# 🔧 Исправление проблемы "Failed to fetch"

## Проблема
При попытке логина через "Continue as Demo User" или ввода credentials появлялась ошибка **"Failed to fetch"**.

## Причина
Frontend пытался подключиться к `http://127.0.0.1:54321` из браузера пользователя, но это localhost **сервера**, а не клиента. Браузер не может достучаться до сервера по 127.0.0.1.

## Решение

### 1. Добавлен Supabase proxy в Caddy

**Файл:** `/etc/caddy/Caddyfile`

```caddy
gao.vaso.lol {
    # Frontend
    reverse_proxy localhost:3003

    # Backend API
    handle /api/* {
        reverse_proxy localhost:3001
    }

    # Supabase API (для клиентских запросов)
    handle /supabase/* {
        uri strip_prefix /supabase
        reverse_proxy localhost:54321
    }

    encode gzip
    
    log {
        output file /var/log/caddy/gao.vaso.lol.log
    }
}
```

### 2. Обновлен frontend .env.local

**Файл:** `frontend/.env.local`

**Было:**
```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
```

**Стало:**
```
NEXT_PUBLIC_SUPABASE_URL=https://gao.vaso.lol/supabase
```

### 3. Перезапущены сервисы

```bash
# Обновлен Caddyfile
sudo caddy reload --config /etc/caddy/Caddyfile

# Перезапущен frontend
pkill -f "next dev"
cd frontend && npm run dev
```

## Архитектура после исправления

```
┌─────────────────────────────────────────────┐
│          Браузер пользователя               │
└──────────────────┬──────────────────────────┘
                   │ HTTPS
                   ↓
┌─────────────────────────────────────────────┐
│         gao.vaso.lol (Caddy)                │
├─────────────────────────────────────────────┤
│  /              → Frontend (3003)           │
│  /api/*         → Backend (3001)            │
│  /supabase/*    → Supabase (54321) ← НОВОЕ │
└──────────────────┬──────────────────────────┘
                   │
        ┌──────────┼──────────┐
        ↓          ↓          ↓
    Frontend   Backend   Supabase
    (3003)     (3001)    (54321)
                            ↓
                      PostgreSQL
                        (54322)
```

## Проверка

### Тест Supabase через публичный URL:
```bash
curl https://gao.vaso.lol/supabase/auth/v1/health
# ✅ {"version":"v2.192.0","name":"GoTrue",...}
```

### Тест логина:
```bash
curl -X POST https://gao.vaso.lol/supabase/auth/v1/token?grant_type=password \
  -H "Content-Type: application/json" \
  -H "apikey: eyJ..." \
  -d '{"email":"demo@gaopulse.com","password":"demo123456"}'
# ✅ {"access_token":"eyJ...","user":{...}}
```

### В браузере:
1. Открыть https://gao.vaso.lol
2. Нажать "Continue as Demo User"
3. ✅ Должен войти и показать дашборд проектов

## Технические детали

### CORS заголовки
Supabase автоматически добавляет правильные CORS заголовки, так что проксирование работает без дополнительных настроек.

### URI strip_prefix
`uri strip_prefix /supabase` удаляет `/supabase` из пути перед проксированием:
- Запрос: `https://gao.vaso.lol/supabase/auth/v1/health`
- Проксируется как: `http://localhost:54321/auth/v1/health`

### Безопасность
- ✅ Supabase доступен только через HTTPS (SSL от Caddy)
- ✅ ANON_KEY публичный, но безопасен (Row Level Security в PostgreSQL)
- ✅ Прямой доступ к localhost:54321 закрыт извне

## Итог

**Проблема решена!** Теперь логин работает через публичный домен с правильным проксированием Supabase Auth API.

---
*Исправлено: 2026-07-06 19:10*
