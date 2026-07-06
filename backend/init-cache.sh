#!/bin/bash
# Initialize SQLite cache database

cd "$(dirname "$0")"

if [ -f cache.db ]; then
    echo "⚠️  cache.db already exists"
    read -p "Reinitialize? This will delete existing cache (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Aborted."
        exit 0
    fi
    rm cache.db cache.db-shm cache.db-wal 2>/dev/null
fi

echo "📦 Initializing SQLite cache database..."
/usr/bin/sqlite3 cache.db < schema.sql

if [ $? -eq 0 ]; then
    echo "✅ SQLite cache initialized successfully at: $(pwd)/cache.db"
    echo ""
    echo "Cache statistics:"
    /usr/bin/sqlite3 cache.db "SELECT name FROM sqlite_master WHERE type='table';"
else
    echo "❌ Failed to initialize SQLite cache"
    exit 1
fi
