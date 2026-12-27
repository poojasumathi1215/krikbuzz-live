require('dotenv').config();

const pool = require('./db');

async function initializeDatabase() {
  try {
    console.log('Creating Krikbuzz Live database tables...');

    // MATCHES TABLE
    await pool.query(`
      CREATE TABLE IF NOT EXISTS matches (
        match_id TEXT PRIMARY KEY,
        team1 TEXT NOT NULL,
        team2 TEXT NOT NULL,
        batting_team TEXT NOT NULL,
        innings INTEGER NOT NULL DEFAULT 1,
        score INTEGER NOT NULL DEFAULT 0,
        wickets INTEGER NOT NULL DEFAULT 0,
        legal_balls INTEGER NOT NULL DEFAULT 0,
        seq INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'LIVE',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // BALLS TABLE
    await pool.query(`
      CREATE TABLE IF NOT EXISTS balls (
        id BIGSERIAL PRIMARY KEY,
        match_id TEXT NOT NULL
          REFERENCES matches(match_id) ON DELETE CASCADE,
        seq BIGINT NOT NULL,
        innings INTEGER NOT NULL,
        over_label TEXT NOT NULL,
        runs INTEGER NOT NULL DEFAULT 0,
        wicket BOOLEAN NOT NULL DEFAULT FALSE,
        result TEXT NOT NULL,
        commentary TEXT NOT NULL,
        score_after INTEGER NOT NULL,
        wickets_after INTEGER NOT NULL,
        legal_balls_after INTEGER NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(match_id, seq)
      );
    `);

    // INDEX FOR BALL HISTORY
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_balls_match_seq
      ON balls(match_id, seq);
    `);

    // CREATE INITIAL DEMO MATCH
    await pool.query(`
      INSERT INTO matches (
        match_id,
        team1,
        team2,
        batting_team,
        innings,
        score,
        wickets,
        legal_balls,
        seq,
        status
      )
      VALUES (
        'demo',
        'India',
        'Australia',
        'India',
        1,
        145,
        3,
        92,
        3,
        'LIVE'
      )
      ON CONFLICT (match_id) DO NOTHING;
    `);

    // INITIAL BALL HISTORY
    await pool.query(`
      INSERT INTO balls (
        match_id,
        seq,
        innings,
        over_label,
        runs,
        wicket,
        result,
        commentary,
        score_after,
        wickets_after,
        legal_balls_after
      )
      VALUES
      (
        'demo', 2, 1, '15.1', 6,
        FALSE, '6',
        'Huge six over the boundary!',
        144, 3, 91
      ),
      (
        'demo', 3, 1, '15.2', 1,
        FALSE, '1',
        'Single taken. Good running!',
        145, 3, 92
      )
      ON CONFLICT (match_id, seq) DO NOTHING;
    `);

    console.log('--------------------------------');
    console.log('DATABASE INITIALIZED SUCCESSFULLY!');
    console.log('Matches table: Created');
    console.log('Balls table: Created');
    console.log('Demo match: Ready');
    console.log('--------------------------------');

    const result = await pool.query(`
      SELECT match_id, team1, team2, score, wickets
      FROM matches
    `);

    console.table(result.rows);

  } catch (error) {
    console.error('DATABASE INITIALIZATION FAILED');
    console.error(error.message);
    process.exitCode = 1;

  } finally {
    await pool.end();
  }
}

initializeDatabase();