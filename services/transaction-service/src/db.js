const { Pool } = require('pg');

// Pool = group of reusable DB connections, no open new one per request
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

module.exports = pool;
