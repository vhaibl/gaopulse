#!/bin/bash

# Full database reset with seeding ALL modules
# Usage: ./reset-db.sh

set -e

echo "🔄 Starting full database reset with complete seeding..."

# Step 1: Reset Supabase database
echo ""
echo "1️⃣ Resetting Supabase database..."
supabase db reset

# Step 2: Seed all modules
echo ""
echo "2️⃣ Seeding all modules..."
./seed-all.sh

echo ""
echo "✅ Database reset complete!"
echo ""
echo "🌐 Open http://localhost:3003 to view the application"
echo "🤖 Open http://localhost:3003/orchestration to view agents"
