require('dotenv').config();

const pool = require('./db');

async function testDatabase() {
  try {
    const result = await pool.query(
      'SELECT NOW() AS current_time, current_database() AS database_name'
    );

    console.log('================================');
    console.log('DATABASE CONNECTED SUCCESSFULLY!');
    console.log('Database:', result.rows[0].database_name);
    console.log('Time:', result.rows[0].current_time);
    console.log('================================');

  } catch (error) {
    console.error('DATABASE CONNECTION FAILED!');
    console.error(error.message);
    process.exitCode = 1;

  } finally {
    await pool.end();
  }
}

testDatabase();