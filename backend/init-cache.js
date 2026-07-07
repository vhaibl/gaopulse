const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

// Read schema
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

// Create database
const db = new Database('cache.db');

// Execute schema
const statements = schema.split(';').filter(s => s.trim());
statements.forEach(stmt => {
  if (stmt.trim()) {
    db.exec(stmt);
  }
});

console.log('✓ Cache database initialized');
db.close();
