require('dotenv').config();

const pool = require('./db');

async function createChatTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id BIGSERIAL PRIMARY KEY,

        match_id TEXT NOT NULL
          REFERENCES matches(match_id)
          ON DELETE CASCADE,

        user_id BIGINT NOT NULL
          REFERENCES users(id)
          ON DELETE CASCADE,

        message TEXT NOT NULL
          CHECK (
            char_length(message) BETWEEN 1 AND 500
          ),

        moderation_status VARCHAR(20)
          NOT NULL DEFAULT 'APPROVED',

        created_at TIMESTAMPTZ
          DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_match_time
      ON chat_messages(match_id, created_at DESC);
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_user
      ON chat_messages(user_id);
    `);

    console.log('================================');
    console.log('CHAT TABLE CREATED SUCCESSFULLY!');
    console.log('Message storage: Ready');
    console.log('User linking: Ready');
    console.log('Message length validation: Ready');
    console.log('================================');

  } catch (error) {
    console.error('CHAT TABLE CREATION FAILED');
    console.error(error.message);
    process.exitCode = 1;

  } finally {
    await pool.end();
  }
}

createChatTable();