# Database Seeding Guide

## Complete Database Seeding

После каждого `supabase db reset` необходимо добавить тестовые данные для **всех модулей**.

### Quick Start

```bash
# Полный сброс + seeding всех модулей (рекомендуется)
./reset-db.sh

# Или только seeding без сброса
./seed-all.sh
```

## Что создаётся

### 1. Core Data (Users, Projects, Repositories, Issues, PRs)

**Script:** `backend/src/scripts/seed.ts`

**Создаёт:**
- **User:** 1 demo user
  - Email: `demo@gaopulse.com`
  - Password: `demo123456`
  - Username: `demouser`
  
- **Projects:** 2 шт.
  - "GaoPulse Demo Project" - демонстрационный проект
  - "My First Project" - starter проект
  
- **Repositories:** 3 шт.
  - Demo App (GitHub) - github.com/gaopulse/demo-app
  - Demo Backend API (GitHub) - github.com/gaopulse/demo-backend
  - First Repository (GitCode) - gitcode.com/mycompany/first-repo
  
- **Issues:** 5 шт.
  - #1: Add user authentication (closed)
  - #2: Fix memory leak in cache service (open)
  - #3: Improve API documentation (open)
  - #4: Add rate limiting (open)
  - #5: Database query optimization (open)
  
- **Pull Requests:** 3 шт.
  - #101: feat: implement JWT authentication (open)
  - #102: fix: resolve memory leak (open)
  - #103: perf: optimize database queries (merged)
  
- **Issue-PR Relations:** 3 связи
- **Comments:** 2 комментария к issues

**Команда:**
```bash
cd backend && npm run seed
```

### 2. Documents

**Script:** `backend/src/scripts/seed-documents.ts`

**Создаёт:**
- **Documents:** 4 документа
  - Project Architecture Overview (2 версии)
  - API Design Guidelines
  - Team Meeting Notes - Sprint Planning
  - Getting Started Guide
  
- **Versions:** 5 версий документов
- **Comments:** 4 комментария (включая text selection comments)

**Команда:**
```bash
cd backend && npm run seed:documents
```

### 3. Orchestration (Agents, Tasks, Events, Metrics)

**Script:** `backend/src/scripts/seed-orchestration.ts`

**Создаёт:**
- **Agents:** 5 агентов
  - 1 Researcher (running)
  - 1 Architect (running) 
  - 1 Planner (idle)
  - 1 Implementor (idle)
  - 1 Reviewer (completed)

- **Tasks:** 9-12 задач
  - Hierarchical structure (parent → children)
  - Dependencies между задачами
  - Различные статусы (pending, ready, in_progress, completed, failed)
  - 3-4 задачи назначены на агентов

- **Events:** 50 событий
  - agent_spawned, task_started, task_completed, task_failed
  - Категории: good, bad, warn, info

- **Metrics:** 100 метрик
  - token_usage, task_completed, task_failed, duration
  - По всем агентам и задачам

**Команда:**
```bash
cd backend && npm run seed:orchestration
```

**С очисткой старых данных:**
```bash
npm run seed:orchestration -- --clean
```

## Master Scripts

### seed-all.sh

Запускает все seed скрипты последовательно:

```bash
./seed-all.sh          # Seed всех модулей
./seed-all.sh --clean  # С предварительным db reset
```

### reset-db.sh

Полный сброс базы + seeding:

```bash
./reset-db.sh
```

Эквивалентно:
```bash
supabase db reset
./seed-all.sh
```

## Проверка данных

### Via API

```bash
# Projects (требует auth)
curl -s http://localhost:3001/api/projects \
  -H "Authorization: Bearer <token>"

# Agents
curl -s http://localhost:3001/api/orchestration/agents | grep -c '"id"'
# Expected: 5+

# Tasks  
curl -s http://localhost:3001/api/orchestration/tasks | grep -c '"id"'
# Expected: 9+

# Metrics summary
curl -s http://localhost:3001/api/orchestration/metrics/summary | python3 -m json.tool
```

### Via UI

```bash
# Login
http://localhost:3003/login
# Email: demo@gaopulse.com
# Password: demo123456

# Projects
http://localhost:3003/projects

# Orchestration
http://localhost:3003/orchestration
```

## NPM Scripts Reference

```json
{
  "seed": "tsx src/scripts/seed.ts",
  "seed:documents": "tsx src/scripts/seed-documents.ts", 
  "seed:orchestration": "tsx src/scripts/seed-orchestration.ts",
  "reset:full": "cd .. && supabase db reset && cd backend && npm run seed && npm run seed:documents && npm run seed:orchestration"
}
```

## Workflow Integration

### After `git pull` (if migrations changed)

```bash
./reset-db.sh
```

### Daily development

Данные сохраняются между перезапусками:
```bash
# No seeding needed
npm run dev
```

### Fresh start

```bash
./reset-db.sh
```

### Seeding отдельного модуля

```bash
cd backend

# Только core data
npm run seed

# Только documents  
npm run seed:documents

# Только orchestration
npm run seed:orchestration
```

## Troubleshooting

| Problem | Solution |
|---------|----------|
| "Database connection failed" | `supabase status && supabase start` |
| "Foreign key constraint" | Run in order: reset → seed → seed:documents → seed:orchestration |
| "Duplicate key" (orchestration) | `npm run seed:orchestration -- --clean` |
| "User already exists" | Normal, seed script reuses existing demo user |
| Backend not running | `npm run dev:backend` |

## Data Summary

После полного seeding в базе:

```
Users:              1 demo user
Projects:           2
Repositories:       3  
Issues:             5
Pull Requests:      3
Issue-PR Relations: 3
Issue Comments:     2
Documents:          4
Document Versions:  5
Document Comments:  4
Agents:             5
Tasks:              9-12
Events:             50
Metrics:            100
```

**Total records:** ~200+ записей для демонстрации всех функций

## Important Notes

⚠️ **Всегда запускать seed после `supabase db reset`**

⚠️ **Порядок важен для orchestration:**
1. `supabase db reset` (создаёт таблицы)
2. `npm run seed` (создаёт пользователя и проекты)
3. `npm run seed:documents` (создаёт документы)
4. `npm run seed:orchestration` (создаёт агентов и задачи)

⚠️ **Token encryption:**
Seed использует dummy tokens для demo. В продакшене использовать реальные токены.

## Files Reference

- **Master scripts:**
  - `./reset-db.sh` - Full reset + seeding
  - `./seed-all.sh` - Seed all modules (no reset)
  
- **Seed scripts:**
  - `backend/src/scripts/seed.ts` - Core data
  - `backend/src/scripts/seed-documents.ts` - Documents
  - `backend/src/scripts/seed-orchestration.ts` - Orchestration
  
- **Documentation:**
  - `docs/DATABASE_SEEDING.md` (this file)
  - `docs/QUICK_REFERENCE_SEEDING.md` - Quick reference

---

**Last Updated:** 2026-07-09  
**Version:** 2.0 (Complete seeding system)
