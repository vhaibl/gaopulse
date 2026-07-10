const Database = require('better-sqlite3');
const fs = require('fs');

// Create/open database
const db = new Database('cache.db');

// Read and execute schema as single script
const schema = fs.readFileSync('schema.sql', 'utf8');
db.exec(schema);

console.log('✓ Cache database initialized successfully');
db.close();
