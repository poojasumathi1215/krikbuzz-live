require('dotenv').config();

const pool = require('./db');

async function createUsersTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id BIGSERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role VARCHAR(10) NOT NULL DEFAULT 'fan'
          CHECK (role IN ('fan', 'admin')),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_users_email
      ON users (email);
    `);

    console.log('================================');
    console.log('USERS TABLE CREATED SUCCESSFULLY!');
    console.log('Fan role: Ready');
    console.log('Admin role: Ready');
    console.log('Password hashing: Ready');
    console.log('================================');

  } catch (error) {
    console.error('USER TABLE CREATION FAILED');
    console.error(error.message);
    process.exitCode = 1;

  } finally {
    await pool.end();
  }
}

createUsersTable();