# ✅ GaoPulse - Развертывание завершено!

## 🌐 Публичный доступ
**https://gao.vaso.lol**

---

## 🔑 Демо-доступ
```
Email:    demo@gaopulse.com
Password: demo123456
```

---

## 📊 Архитектура развертывания

```
┌─────────────────────────────────────────────────────────┐
│                   ИНТЕРНЕТ (HTTPS)                      │
└───────────────────────┬─────────────────────────────────┘
                        │
                        ↓
┌─────────────────────────────────────────────────────────┐
│        Cloudflare DNS & Proxy (с SSL)                   │
│        gao.vaso.lol → 92.112.126.61                     │
└───────────────────────┬─────────────────────────────────┘
                        │
                        ↓
┌─────────────────────────────────────────────────────────┐
│        Caddy Web Server (порты 80, 443)                 │
│        - Автоматический SSL (Let's Encrypt)             │
│        - HTTP → HTTPS редирект                          │
│        - Reverse Proxy                                  │
└───────────────────────┬─────────────────────────────────┘
                        │
        ┌───────────────┴────────────────┐
        │                                │
        ↓                                ↓
┌──────────────────┐          ┌───────────────────┐
│   Frontend       │          │   Backend API     │
│   Next.js        │          │   Express         │
│   Port: 3003     │          │   Port: 3001      │
└────────┬─────────┘          └─────────┬─────────┘
         │                              │
         └──────────────┬───────────────┘
                        │
                        ↓
                ┌───────────────┐
                │   Supabase    │
                │   Port: 54321 │
                └───────┬───────┘
                        │
                        ↓
                ┌───────────────┐
                │  PostgreSQL   │
                │  Port: 54322  │
                └───────────────┘
```

---

## 🚀 Состояние сервисов

| Сервис | Статус | Адрес | Описание |
|--------|--------|-------|----------|
| **Frontend** | ✅ Работает | https://gao.vaso.lol | Next.js на порту 3003 |
| **Backend** | ✅ Работает | https://gao.vaso.lol/api | Express на порту 3001 |
| **Supabase** | ✅ Работает | http://127.0.0.1:54321 | Локальный инстанс |
| **PostgreSQL** | ✅ Работает | localhost:54322 | База данных |
| **Caddy** | ✅ Работает | :80, :443 | Веб-сервер с SSL |

---

## 🔒 Безопасность

- ✅ **SSL/TLS**: Автоматические сертификаты Let's Encrypt через Caddy
- ✅ **HTTPS**: Принудительное перенаправление с HTTP
- ✅ **HTTP/2**: Включен
- ✅ **Cloudflare Proxy**: Защита от DDoS
- ✅ **Локальные сервисы**: Supabase/PostgreSQL доступны только с localhost
- ✅ **Cookie Domain**: Настроен для `.vaso.lol`

---

## 📁 Конфигурационные файлы

### 1. Caddy (`/etc/caddy/Caddyfile`)
```caddy
gao.vaso.lol {
    reverse_proxy localhost:3003
    
    handle /api/* {
        reverse_proxy localhost:3001
    }
    
    encode gzip
    
    log {
        output file /var/log/caddy/gao.vaso.lol.log
    }
}
```

### 2. Environment (`.env`)
```bash
FRONTEND_URL=https://gao.vaso.lol
COOKIE_DOMAIN=.vaso.lol
SUPABASE_URL=http://127.0.0.1:54321
```

### 3. Frontend (`frontend/.env.local`)
```bash
NEXT_PUBLIC_API_URL=https://gao.vaso.lol/api
```

---

## 🛠️ Управление сервисами

### Проверка статуса
```bash
# Все сервисы
ps aux | grep -E "(tsx watch|next dev)" | grep -v grep

# Frontend
curl https://gao.vaso.lol

# Backend
curl https://gao.vaso.lol/api/health

# Supabase
supabase status

# Caddy
sudo caddy validate --config /etc/caddy/Caddyfile
```

### Перезапуск

**Backend:**
```bash
pkill -f "tsx watch"
cd /home/vhaibl/gaopulse/backend
nohup npm run dev > /tmp/backend.log 2>&1 &
```

**Frontend:**
```bash
pkill -f "next dev"
cd /home/vhaibl/gaopulse/frontend
nohup npm run dev > /tmp/frontend.log 2>&1 &
```

**Caddy (без простоя):**
```bash
sudo caddy reload --config /etc/caddy/Caddyfile
```

**Supabase:**
```bash
supabase stop
supabase start
```

### Просмотр логов
```bash
# Backend
tail -f /tmp/backend.log

# Frontend
tail -f /tmp/frontend.log

# Caddy access log
sudo tail -f /var/log/caddy/gao.vaso.lol.log

# Caddy system log
sudo journalctl -u caddy -f
```

---

## 🌍 DNS конфигурация

**Домен:** vaso.lol  
**Управление:** Cloudflare

**DNS запись:**
```
Type:    A
Name:    gao
Value:   92.112.126.61
Proxy:   ✅ Включен (оранжевое облако)
TTL:     Auto
```

---

## 📦 Данные в базе

- ✅ 1 демо-пользователь (demo@gaopulse.com)
- ✅ 2 проекта
- ✅ 3 репозитория (GitHub + GitCode)
- ✅ 5 Issues
- ✅ 3 Pull Requests
- ✅ 3 Issue-PR связи

---

## 🔄 Резервное копирование

### Создать бэкап
```bash
cd /home/vhaibl/gaopulse
supabase db dump -f backup-$(date +%Y%m%d-%H%M%S).sql
```

### Восстановить из бэкапа
```bash
psql postgresql://postgres:postgres@localhost:54322/postgres < backup.sql
```

---

## 🧪 Проверка работоспособности

### Автоматическая проверка
```bash
#!/bin/bash
echo "🔍 Проверка GaoPulse..."

# Frontend
if curl -sf https://gao.vaso.lol > /dev/null; then
    echo "✅ Frontend работает"
else
    echo "❌ Frontend недоступен"
fi

# Supabase
if supabase status | grep -q "supabase local development setup is running"; then
    echo "✅ Supabase работает"
else
    echo "❌ Supabase не запущен"
fi

# Services
if ps aux | grep -q "[t]sx watch"; then
    echo "✅ Backend работает"
else
    echo "❌ Backend не запущен"
fi

if ps aux | grep -q "[n]ext dev"; then
    echo "✅ Frontend процесс работает"
else
    echo "❌ Frontend процесс не запущен"
fi
```

### Ручная проверка
```bash
# SSL сертификат
curl -vI https://gao.vaso.lol 2>&1 | grep -i "ssl\|tls\|certificate"

# HTTP редирект
curl -I http://gao.vaso.lol

# API endpoint
curl https://gao.vaso.lol/api/health

# Frontend load
curl -s https://gao.vaso.lol | grep "<title>"
```

---

## 📚 Документация

- **Локальная разработка:** `RUNNING_LOCALLY.md`
- **План развития:** `GAOPULSE_DEVELOPMENT_PLAN.md`
- **Настройка проекта:** `SETUP_COMPLETE.md`
- **Публичное развертывание:** `DEPLOYMENT_PUBLIC.md` (этот файл)

---

## 🎯 Следующие шаги

1. **Тестирование**
   - Войти через https://gao.vaso.lol
   - Проверить все функции (проекты, репозитории, issues, PR)
   - Протестировать синхронизацию с GitHub/GitCode

2. **Мониторинг**
   - Настроить логирование ошибок
   - Добавить uptime мониторинг
   - Настроить алерты

3. **Оптимизация**
   - Включить Cloudflare кэширование
   - Настроить CDN для статики
   - Оптимизировать базу данных

4. **Функционал**
   - Продолжить разработку по `GAOPULSE_DEVELOPMENT_PLAN.md`
   - Добавить новые интеграции
   - Улучшить UI/UX

---

## ⚠️ Важные заметки

1. **Все сервисы локальные**: Supabase и PostgreSQL работают только на localhost
2. **SSL автоматический**: Caddy управляет сертификатами, ручная настройка не нужна
3. **Порты**:
   - Frontend: 3003 (локально)
   - Backend: 3001 (локально)
   - Caddy: 80, 443 (публично)
   - Supabase: 54321 (localhost)
   - PostgreSQL: 54322 (localhost)
4. **Логи**: Все логи в `/tmp/` и `/var/log/caddy/`
5. **Перезагрузка сервера**: После перезагрузки нужно перезапустить все сервисы вручную

---

## 🆘 Troubleshooting

### Сайт недоступен
```bash
# Проверить Caddy
sudo systemctl status caddy
curl http://127.0.0.1:2019/config/

# Проверить DNS
dig +short gao.vaso.lol

# Проверить порты
ss -tlnp | grep -E ':(80|443)'
```

### Frontend не работает
```bash
# Проверить процесс
ps aux | grep "[n]ext dev"

# Проверить логи
tail -50 /tmp/frontend.log

# Перезапустить
cd /home/vhaibl/gaopulse/frontend
npm run dev
```

### Backend не работает
```bash
# Проверить процесс
ps aux | grep "[t]sx watch"

# Проверить логи
tail -50 /tmp/backend.log

# Перезапустить
cd /home/vhaibl/gaopulse/backend
npm run dev
```

### Supabase не работает
```bash
# Проверить статус
supabase status

# Перезапустить
supabase stop
supabase start

# Проверить логи
supabase logs
```

---

## 🎉 Успех!

**GaoPulse успешно развернут и доступен по адресу:**

# 🌐 https://gao.vaso.lol

**Демо-доступ:**
- Email: `demo@gaopulse.com`
- Password: `demo123456`

---

*Документ создан: 2026-07-06*  
*Версия: 1.0*
