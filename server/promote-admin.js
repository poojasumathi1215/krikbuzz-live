require('dotenv').config();

const pool = require('./db');

async function promoteAdmin() {
  const email = (process.argv[2] || '').trim().toLowerCase();

  if (!email) {
    console.error(
      'Usage: node promote-admin.js your-email@example.com'
    );
    process.exitCode = 1;
    await pool.end();
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET role = 'admin'
       WHERE email = $1
       RETURNING id, name, email, role`,
      [email]
    );

    if (result.rows.length === 0) {
      console.error(
        'User not found. Create the account first.'
      );
      process.exitCode = 1;
      return;
    }

    console.log('================================');
    console.log('ADMIN ROLE ASSIGNED SUCCESSFULLY!');
    console.log('Name:', result.rows[0].name);
    console.log('Role:', result.rows[0].role);
    console.log('================================');

  } catch (error) {
    console.error('Admin creation failed:', error.message);
    process.exitCode = 1;

  } finally {
    await pool.end();
  }
}

promoteAdmin();