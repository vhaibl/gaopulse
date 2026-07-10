# Quick Reference: Complete Database Seeding

## One-Line Commands

```bash
# 🚀 Full reset + all modules (recommended)
./reset-db.sh

# 🌱 Seed all modules (no reset)
./seed-all.sh

# 🔧 Manual: reset + seed
supabase db reset && ./seed-all.sh

# 🧹 Seed with database reset
./seed-all.sh --clean
```

## Individual Module Seeding

```bash
cd backend

# Core data (users, projects, repos, issues, PRs)
npm run seed

# Documents
npm run seed:documents

# Orchestration (agents, tasks, events, metrics)
npm run seed:orchestration

# Orchestration with cleanup
npm run seed:orchestration -- --clean
```

## What Gets Created

| Module | Items | Details |
|--------|-------|---------|
| **Users** | 1 | demo@gaopulse.com / demo123456 |
| **Projects** | 2 | Demo Project, First Project |
| **Repositories** | 3 | 2 GitHub, 1 GitCode (validated with dummy tokens) |
| **Issues** | 5 | Mix of open/closed with labels and assignees |
| **Pull Requests** | 3 | Open and merged PRs with descriptions |
| **Documents** | 4 | Architecture, API guides, meeting notes |
| **Doc Versions** | 5 | Multi-version support demonstrated |
| **Comments** | 6 | Issue comments (2) + document comments (4) |
| **Agents** | 5 | researcher, architect, planner, implementor, reviewer |
| **Tasks** | 9-12 | Hierarchical with dependencies, various statuses |
| **Events** | 50 | Agent and task lifecycle events |
| **Metrics** | 100 | Token usage, task completion, duration |

**Total:** ~200+ records across all tables

## Verification Commands

```bash
# ✅ Check all data
echo "Projects: $(curl -s http://localhost:3001/api/projects 2>/dev/null | grep -c '"id"' || echo 'Need auth')"
echo "Agents: $(curl -s http://localhost:3001/api/orchestration/agents | grep -c '"id"')"
echo "Tasks: $(curl -s http://localhost:3001/api/orchestration/tasks | grep -c '"id"')"

# ✅ Metrics summary
curl -s http://localhost:3001/api/orchestration/metrics/summary | python3 -m json.tool

# ✅ Login and check UI
open http://localhost:3003/login
# Email: demo@gaopulse.com
# Password: demo123456
```

## Data Breakdown by Module

### 1. Core Data (npm run seed)
```
Demo User
├── Project: "GaoPulse Demo Project"  
│   ├── Repository: Demo App (GitHub)
│   │   ├── Issue #1: Add user authentication [closed]
│   │   ├── Issue #2: Fix memory leak [open]
│   │   ├── Issue #3: Improve API docs [open]
│   │   ├── Issue #4: Add rate limiting [open]
│   │   ├── Issue #5: Database optimization [open]
│   │   ├── PR #101: feat: JWT auth → fixes #1
│   │   ├── PR #102: fix: memory leak → fixes #2
│   │   └── PR #103: perf: optimize queries → fixes #5
│   └── Repository: Demo Backend API (GitHub)
└── Project: "My First Project"
    └── Repository: First Repository (GitCode)
```

### 2. Documents (npm run seed:documents)
```
Documents
├── Project Architecture Overview (2 versions)
│   ├── Version 1.0: Initial architecture
│   └── Version 1.1: Updated with microservices
├── API Design Guidelines (1 version)
├── Team Meeting Notes - Sprint Planning (1 version)
└── Getting Started Guide (1 version)

Comments (4):
├── Text selection comment on architecture doc
├── General comment on API guidelines
└── 2 comments on meeting notes
```

### 3. Orchestration (npm run seed:orchestration)
```
Agents (5)
├── Researcher (running)
├── Architect (running)
├── Planner (idle)
├── Implementor (idle)
└── Reviewer (completed)

Tasks (9-12)
├── Epic: Implement authentication system
│   ├── Task: Design auth flow (ready)
│   ├── Task: Implement JWT (in_progress, assigned to implementor)
│   └── Task: Write tests (pending, depends on JWT)
├── Epic: Optimize performance
│   ├── Task: Profile app (completed)
│   ├── Task: Fix bottlenecks (in_progress)
│   └── Task: Benchmark (pending)
└── ... (more tasks)

Events (50): lifecycle events spread over time
Metrics (100): performance data for all agents/tasks
```

## Common Workflows

### Fresh Development Start
```bash
# 1. Reset everything
./reset-db.sh

# 2. Start servers
npm run dev

# 3. Login
open http://localhost:3003/login
# Use: demo@gaopulse.com / demo123456
```

### After Git Pull (migrations changed)
```bash
./reset-db.sh
npm run dev
```

### Test Specific Module
```bash
# Test orchestration only
cd backend
npm run seed:orchestration -- --clean

# Check in UI
open http://localhost:3003/orchestration
```

### Verify All Data
```bash
# Quick count
curl -s http://localhost:3001/api/orchestration/agents | python3 -c "import sys, json; print(f'Agents: {len(json.load(sys.stdin)[\"data\"])}')"

# Detailed check
./seed-all.sh  # Shows summary at the end
```

## Troubleshooting

| Problem | Solution |
|---------|----------|
| No data after reset | Run `./seed-all.sh` |
| "User already exists" | Normal, seed reuses existing user |
| "Foreign key constraint" | Run seeds in order: core → documents → orchestration |
| "Duplicate agent" | Use `npm run seed:orchestration -- --clean` |
| Backend not responding | `npm run dev:backend` in separate terminal |
| Can't login | Check demo user: `demo@gaopulse.com` / `demo123456` |

## Files Reference

### Scripts
- `./reset-db.sh` - Full reset + seeding
- `./seed-all.sh` - Seed all (no reset)
- `backend/src/scripts/seed.ts` - Core data
- `backend/src/scripts/seed-documents.ts` - Documents
- `backend/src/scripts/seed-orchestration.ts` - Orchestration

### Documentation
- `docs/DATABASE_SEEDING.md` - Complete guide
- `docs/QUICK_REFERENCE_SEEDING.md` - This file
- `README.md` - Includes seeding instructions

## Login Credentials

```
Email:    demo@gaopulse.com
Password: demo123456
Username: demouser
```

## Quick Checks

```bash
# Backend running?
curl http://localhost:3001/health

# Data seeded?
curl -s http://localhost:3001/api/orchestration/metrics/summary

# Frontend working?
open http://localhost:3003
```

---

**Last Updated:** 2026-07-09  
**Version:** 2.0 (Complete system)
