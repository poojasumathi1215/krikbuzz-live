const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.PGHOST,
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  port: Number(process.env.PGPORT || 5432),

  ssl: {
    rejectUnauthorized: false
  },

  max: 10,
  connectionTimeoutMillis: 10000
});

pool.on('error', (error) => {
  console.error('Unexpected database error:', error.message);
});

module.exports = pool;