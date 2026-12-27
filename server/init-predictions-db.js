require('dotenv').config();

const pool = require('./db');

async function createPredictionsTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS predictions (
        id BIGSERIAL PRIMARY KEY,

        match_id TEXT NOT NULL
          REFERENCES matches(match_id)
          ON DELETE CASCADE,

        user_id BIGINT NOT NULL
          REFERENCES users(id)
          ON DELETE CASCADE,

        innings INTEGER NOT NULL,

        target_over INTEGER NOT NULL,

        prediction_band VARCHAR(10) NOT NULL
          CHECK (
            prediction_band IN ('0-5', '6-10', '11+')
          ),

        actual_runs INTEGER,

        points INTEGER NOT NULL DEFAULT 0,

        status VARCHAR(15) NOT NULL DEFAULT 'PENDING'
          CHECK (
            status IN ('PENDING', 'CORRECT', 'CLOSE', 'INCORRECT')
          ),

        created_at TIMESTAMPTZ DEFAULT NOW(),

        UNIQUE(match_id, user_id, innings, target_over)
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_predictions_match
      ON predictions(match_id, innings, target_over);
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_predictions_user
      ON predictions(user_id);
    `);

    console.log('================================');
    console.log('PREDICTIONS TABLE CREATED!');
    console.log('Fan predictions: Ready');
    console.log('Duplicate prevention: Ready');
    console.log('Points tracking: Ready');
    console.log('================================');

  } catch (error) {
    console.error('PREDICTIONS TABLE ERROR:');
    console.error(error.message);
    process.exitCode = 1;

  } finally {
    await pool.end();
  }
}

createPredictionsTable();