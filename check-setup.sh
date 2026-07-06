#!/bin/bash
# Complete project setup check

echo "🔍 GaoPulse Project Setup Check"
echo "================================"
echo ""

# Check .env
echo "1. Environment Configuration"
if [ ! -f .env ]; then
    echo "   ❌ .env file not found"
    exit 1
fi

if grep -q "your-project.supabase.co" .env; then
    echo "   ⚠️  Supabase credentials not configured"
    echo "   Please update SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_KEY"
    echo ""
    echo "   See SETUP_INSTRUCTIONS.md for details"
    exit 1
else
    echo "   ✅ .env configured"
fi

# Check SQLite
echo ""
echo "2. SQLite Cache"
if [ -f backend/cache.db ]; then
    echo "   ✅ SQLite cache initialized"
else
    echo "   ⚠️  SQLite cache not found, initializing..."
    cd backend && /usr/bin/sqlite3 cache.db < schema.sql && cd ..
    echo "   ✅ SQLite cache created"
fi

# Check dependencies
echo ""
echo "3. Dependencies"
if [ -d backend/node_modules ] && [ -d frontend/node_modules ]; then
    echo "   ✅ Dependencies installed"
else
    echo "   ⚠️  Installing dependencies..."
    cd backend && npm install --silent && cd ..
    cd frontend && npm install --silent && cd ..
    echo "   ✅ Dependencies installed"
fi

# Check builds
echo ""
echo "4. Build Status"
cd backend
if npm run build > /dev/null 2>&1; then
    echo "   ✅ Backend builds successfully"
else
    echo "   ❌ Backend build failed"
    exit 1
fi
cd ..

cd frontend
if npm run build > /dev/null 2>&1; then
    echo "   ✅ Frontend builds successfully"
else
    echo "   ❌ Frontend build failed"
    exit 1
fi
cd ..

echo ""
echo "================================"
echo "✅ Project setup complete!"
echo ""
echo "Next steps:"
echo "  1. Start backend:  cd backend && npm run dev"
echo "  2. Start frontend: cd frontend && npm run dev"
echo "  3. Visit: http://localhost:3000"
echo ""
echo "Demo credentials:"
echo "  Email: demo@gaopulse.com"
echo "  Password: demo123456"
