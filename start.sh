#!/bin/bash
# GaoPulse Quick Start Script

set -e

echo "🚀 Starting GaoPulse Development Environment"
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "❌ Error: .env file not found"
    echo "Please copy .env.example to .env and configure your Supabase credentials"
    exit 1
fi

# Check if Supabase is configured
if grep -q "your_supabase_url_here" .env || grep -q "your-project.supabase.co" .env; then
    echo "⚠️  Warning: Supabase credentials not configured"
    echo "Please update SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_KEY in .env"
    echo ""
    echo "See SETUP_INSTRUCTIONS.md for details"
    exit 1
fi

# Check if SQLite cache exists
if [ ! -f backend/cache.db ]; then
    echo "📦 Initializing SQLite cache..."
    cd backend
    /usr/bin/sqlite3 cache.db < schema.sql
    cd ..
    echo "✓ SQLite cache initialized"
else
    echo "✓ SQLite cache already initialized"
fi

# Check if node_modules exist
if [ ! -d backend/node_modules ]; then
    echo "📦 Installing backend dependencies..."
    cd backend && npm install && cd ..
fi

if [ ! -d frontend/node_modules ]; then
    echo "📦 Installing frontend dependencies..."
    cd frontend && npm install && cd ..
fi

echo ""
echo "✅ Environment ready!"
echo ""
echo "To start development servers:"
echo "  Backend:  cd backend && npm run dev"
echo "  Frontend: cd frontend && npm run dev"
echo ""
echo "Or run them in separate terminals"
