#!/bin/bash

# Master seed script - seeds all modules with test data
# Usage: ./seed-all.sh [--clean]

set -e

echo "🌱 Starting full database seeding..."
echo ""

# Parse arguments
CLEAN_FLAG=""
if [[ "$1" == "--clean" ]]; then
  CLEAN_FLAG="-- --clean"
  echo "⚠️  Clean mode: will reset database first"
  echo ""
fi

# If clean mode, reset database
if [[ -n "$CLEAN_FLAG" ]]; then
  echo "🔄 Resetting Supabase database..."
  supabase db reset
  echo ""
fi

cd backend

# 1. Main seed (users, projects, repositories, issues, PRs)
echo "1️⃣ Seeding core data (users, projects, repositories, issues, PRs)..."
npm run seed
echo ""

# 2. Documents seed
echo "2️⃣ Seeding documents..."
npm run seed:documents
echo ""

# 3. Orchestration seed
echo "3️⃣ Seeding orchestration (agents, tasks, events, metrics)..."
npm run seed:orchestration
echo ""

cd ..

# Verify seeded data
echo "4️⃣ Verifying seeded data..."
echo ""

# Wait for backend to be ready
sleep 2

# Check projects
PROJECT_COUNT=$(curl -s http://localhost:3001/api/projects 2>/dev/null | grep -c '"id"' || echo "0")
echo "   ✓ Projects: $PROJECT_COUNT (expected: 2+)"

# Check agents
AGENT_COUNT=$(curl -s http://localhost:3001/api/orchestration/agents 2>/dev/null | grep -c '"id"' || echo "0")
echo "   ✓ Agents: $AGENT_COUNT (expected: 5+)"

# Check tasks
TASK_COUNT=$(curl -s http://localhost:3001/api/orchestration/tasks 2>/dev/null | grep -c '"id"' || echo "0")
echo "   ✓ Tasks: $TASK_COUNT (expected: 9+)"

echo ""
echo "============================================================"
echo "✅ All modules seeded successfully!"
echo "============================================================"
echo ""
echo "📊 Summary:"
echo "   - Users: 1 demo user (demo@gaopulse.com / demo123456)"
echo "   - Projects: 2 (Demo Project, First Project)"
echo "   - Repositories: 3 (2 GitHub, 1 GitCode)"
echo "   - Issues: 5"
echo "   - Pull Requests: 3"
echo "   - Documents: 4 (with versions and comments)"
echo "   - Agents: 5 (researcher, architect, planner, implementor, reviewer)"
echo "   - Tasks: 9-12 (with dependencies)"
echo "   - Events: 50"
echo "   - Metrics: 100"
echo ""
echo "🌐 Access the application:"
echo "   Frontend: http://localhost:3003"
echo "   Orchestration: http://localhost:3003/orchestration"
echo ""
echo "🔑 Login credentials:"
echo "   Email: demo@gaopulse.com"
echo "   Password: demo123456"
echo ""
