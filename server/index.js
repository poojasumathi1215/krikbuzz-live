
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const pool = require('./db');
const authRoutes = require('./auth');
const aiRoutes = require('./aiRoutes');

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;
const MATCH_ID = 'demo';

const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173'
];

// ------------------------------------
// MIDDLEWARE
// ------------------------------------

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '20kb' }));
app.use('/api/auth', authRoutes);
app.use('/api/ai', aiRoutes);

// ------------------------------------
// SOCKET.IO
// ------------------------------------

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST']
  }
});

// ------------------------------------
// GLOBAL MATCH STATE
// ------------------------------------

let match = null;
let ballHistory = [];
let generatingBall = false;
let ballTimer = null;

const predictionBands = {
  '0-5': { min: 0, max: 5 },
  '6-10': { min: 6, max: 10 },
  '11+': { min: 11, max: Infinity }
};

// ------------------------------------
// CHAT MODERATION AND RATE LIMIT
// ------------------------------------

const chatRateLimits = new Map();

const CHAT_WINDOW_MS = 10000;
const CHAT_MAX_MESSAGES = 5;

const abusiveWords = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'motherfucker',
  'idiot',
  'stupid'
];

function containsAbusiveContent(message) {
  const normalized = message.toLowerCase();

  return abusiveWords.some(word => {
    const pattern = new RegExp(`\\b${word}\\b`, 'i');
    return pattern.test(normalized);
  });
}

function checkChatRateLimit(userId) {
  const now = Date.now();

  const previous =
    chatRateLimits.get(String(userId)) || [];

  const recent = previous.filter(
    timestamp => now - timestamp < CHAT_WINDOW_MS
  );

  if (recent.length >= CHAT_MAX_MESSAGES) {
    chatRateLimits.set(String(userId), recent);
    return false;
  }

  recent.push(now);
  chatRateLimits.set(String(userId), recent);

  return true;
}

// ------------------------------------
// MATCH CALCULATIONS
// ------------------------------------

function getOvers() {
  return `${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6}`;
}

function getRunRate() {
  if (!match || match.legalBalls === 0) {
    return '0.00';
  }

  return (
    match.score / (match.legalBalls / 6)
  ).toFixed(2);
}

function getMatchData() {
  if (!match) return null;

  return {
    ...match,
    overs: getOvers(),
    runRate: getRunRate(),
    balls: ballHistory.slice(-20).reverse()
  };
}

// ------------------------------------
// LOAD MATCH FROM POSTGRESQL
// ------------------------------------

async function loadMatch() {
  const matchResult = await pool.query(
    'SELECT * FROM matches WHERE match_id = $1',
    [MATCH_ID]
  );

  if (matchResult.rows.length === 0) {
    throw new Error(
      'Demo match not found. Run node init-db.js first.'
    );
  }

  const row = matchResult.rows[0];

  match = {
    id: row.match_id,
    team1: row.team1,
    team2: row.team2,
    battingTeam: row.batting_team,
    innings: Number(row.innings),
    score: Number(row.score),
    wickets: Number(row.wickets),
    legalBalls: Number(row.legal_balls),
    seq: Number(row.seq),
    status: row.status
  };

  const ballsResult = await pool.query(
    `SELECT *
     FROM balls
     WHERE match_id = $1
     ORDER BY seq DESC
     LIMIT 500`,
    [MATCH_ID]
  );

  ballHistory = ballsResult.rows.reverse().map(row => ({
    type: 'ball',
    seq: Number(row.seq),
    innings: Number(row.innings),
    over: row.over_label,
    runs: Number(row.runs),
    wicket: row.wicket,
    result: row.result,
    commentary: row.commentary,
    score: Number(row.score_after),
    wickets: Number(row.wickets_after),
    legalBalls: Number(row.legal_balls_after),
    battingTeam: Number(row.innings) === 1
      ? 'India'
      : 'Australia'
  }));

  console.log(
    'Match and ball history loaded from PostgreSQL.'
  );
}

// ------------------------------------
// AUTHENTICATION MIDDLEWARE
// ------------------------------------

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Please login first.'
      });
    }

    const token = header.split(' ')[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const result = await pool.query(
      `SELECT id, name, email, role
       FROM users
       WHERE id = $1`,
      [decoded.sub]
    );

    if (!result.rows.length) {
      return res.status(401).json({
        message: 'User account not found.'
      });
    }

    req.user = result.rows[0];
    next();

  } catch (error) {
    return res.status(401).json({
      message: 'Invalid or expired authentication token.'
    });
  }
}

// ------------------------------------
// ADMIN ROLE MIDDLEWARE
// ------------------------------------

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      message: 'Access denied. Admin permission required.'
    });
  }

  next();
}

// ------------------------------------
// HEALTH API
// ------------------------------------

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');

    res.json({
      status: 'ok',
      database: 'connected',
      authentication: 'enabled',
      websocket: 'enabled',
      predictions: 'enabled',
      chat: 'enabled',
      adminControls: 'enabled',
      ai: 'enabled',
      message: 'Krikbuzz Live backend running'
    });

  } catch (error) {
    res.status(503).json({
      status: 'error',
      database: 'disconnected'
    });
  }
});

// ------------------------------------
// MATCH API
// ------------------------------------

app.get('/api/matches', (req, res) => {
  if (!match) {
    return res.status(503).json({
      message: 'Match is loading.'
    });
  }

  res.json({
    matches: [getMatchData()]
  });
});

app.get('/api/matches/:id', (req, res) => {
  if (req.params.id !== MATCH_ID) {
    return res.status(404).json({
      error: 'Match not found.'
    });
  }

  if (!match) {
    return res.status(503).json({
      message: 'Match is loading.'
    });
  }

  res.json(getMatchData());
});

// ------------------------------------
// BALL HISTORY API
// ------------------------------------

app.get('/api/matches/:id/balls', async (req, res) => {
  try {
    if (req.params.id !== MATCH_ID) {
      return res.status(404).json({
        error: 'Match not found.'
      });
    }

    const since = Math.max(
      0,
      Number(req.query.since) || 0
    );

    const result = await pool.query(
      `SELECT *
       FROM balls
       WHERE match_id = $1
         AND seq > $2
       ORDER BY seq ASC`,
      [MATCH_ID, since]
    );

    res.json({
      balls: result.rows,
      latestSeq: match ? match.seq : 0
    });

  } catch (error) {
    console.error('Ball history error:', error.message);

    res.status(500).json({
      error: 'Unable to load ball history.'
    });
  }
});

// ------------------------------------
// FAN CHAT - LOAD LATEST 50 MESSAGES
// ------------------------------------

app.get('/api/chat', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         c.id,
         c.user_id,
         u.name AS username,
         c.message,
         c.created_at
       FROM chat_messages c
       JOIN users u ON u.id = c.user_id
       WHERE c.match_id = $1
         AND c.moderation_status = 'APPROVED'
       ORDER BY c.created_at DESC
       LIMIT 50`,
      [MATCH_ID]
    );

    res.json({
      messages: result.rows.reverse()
    });

  } catch (error) {
    console.error('Chat history error:', error.message);

    res.status(500).json({
      message: 'Unable to load chat messages.'
    });
  }
});

// ------------------------------------
// FAN CHAT - SEND MESSAGE
// ------------------------------------

app.post('/api/chat', authenticate, async (req, res) => {
  try {
    const message =
      typeof req.body?.message === 'string'
        ? req.body.message.trim()
        : '';

    if (!message) {
      return res.status(400).json({
        message: 'Message cannot be empty.'
      });
    }

    if (message.length > 500) {
      return res.status(400).json({
        message: 'Message cannot exceed 500 characters.'
      });
    }

    if (containsAbusiveContent(message)) {
      return res.status(422).json({
        message: 'Message rejected by content moderation.'
      });
    }

    if (!checkChatRateLimit(req.user.id)) {
      return res.status(429).json({
        message: 'Message limit reached. Please wait before sending again.'
      });
    }

    const saved = await pool.query(
      `INSERT INTO chat_messages (
         match_id,
         user_id,
         message,
         moderation_status
       )
       VALUES ($1, $2, $3, 'APPROVED')
       RETURNING id, user_id, message, created_at`,
      [MATCH_ID, req.user.id, message]
    );

    const chatMessage = {
      ...saved.rows[0],
      username: req.user.name
    };

    io.to(`match:${MATCH_ID}`).emit(
      'chat:message',
      chatMessage
    );

    res.status(201).json({
      message: 'Chat message sent successfully.',
      chatMessage
    });

  } catch (error) {
    console.error('Send chat error:', error.message);

    res.status(500).json({
      message: 'Unable to send chat message.'
    });
  }
});

// ------------------------------------
// PREDICTION SUBMISSION API
// ------------------------------------

app.post('/api/predictions', authenticate, async (req, res) => {
  try {
    const { prediction } = req.body || {};

    if (
      typeof prediction !== 'string' ||
      !Object.prototype.hasOwnProperty.call(
        predictionBands,
        prediction
      )
    ) {
      return res.status(400).json({
        message: 'Select 0-5, 6-10 or 11+ runs.'
      });
    }

    const result = await pool.query(
      `SELECT innings, legal_balls, wickets, status
       FROM matches
       WHERE match_id = $1`,
      [MATCH_ID]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        message: 'Match not found.'
      });
    }

    const current = result.rows[0];
    const legalBalls = Number(current.legal_balls);
    const wickets = Number(current.wickets);

    if (current.status !== 'LIVE') {
      return res.status(400).json({
        message: 'The match is not live.'
      });
    }

    if (legalBalls >= 120 || wickets >= 10) {
      return res.status(400).json({
        message: 'The current innings has ended.'
      });
    }

    if (legalBalls % 6 !== 0) {
      return res.status(409).json({
        message: 'Predictions are locked because this over has started. Try before the next over.'
      });
    }

    const targetOver = (legalBalls / 6) + 1;

    const saved = await pool.query(
      `INSERT INTO predictions (
        match_id,
        user_id,
        innings,
        target_over,
        prediction_band
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id,
                innings,
                target_over,
                prediction_band,
                points,
                status`,
      [
        MATCH_ID,
        req.user.id,
        Number(current.innings),
        targetOver,
        prediction
      ]
    );

    res.status(201).json({
      message: 'Prediction submitted successfully!',
      prediction: saved.rows[0]
    });

  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        message: 'You have already predicted this over.'
      });
    }

    console.error('Prediction error:', error.message);

    res.status(500).json({
      message: 'Unable to submit prediction.'
    });
  }
});

// ------------------------------------
// GET MY PREDICTIONS
// ------------------------------------

app.get('/api/predictions/mine', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         innings,
         target_over,
         prediction_band,
         actual_runs,
         points,
         status,
         created_at
       FROM predictions
       WHERE user_id = $1
         AND match_id = $2
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id, MATCH_ID]
    );

    res.json({
      predictions: result.rows
    });

  } catch (error) {
    console.error('My predictions error:', error.message);

    res.status(500).json({
      message: 'Unable to load predictions.'
    });
  }
});

// ------------------------------------
// LEADERBOARD API
// ------------------------------------

app.get('/api/leaderboard', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         u.id,
         u.name,
         COALESCE(SUM(p.points), 0)::INTEGER AS points,
         COUNT(p.id)::INTEGER AS predictions
       FROM users u
       LEFT JOIN predictions p
         ON p.user_id = u.id
        AND p.match_id = $1
       GROUP BY u.id, u.name
       ORDER BY points DESC, u.name ASC
       LIMIT 20`,
      [MATCH_ID]
    );

    res.json({
      leaderboard: result.rows
    });

  } catch (error) {
    console.error('Leaderboard error:', error.message);

    res.status(500).json({
      message: 'Unable to load leaderboard.'
    });
  }
});

// ------------------------------------
// WEBSOCKET CONNECTION
// ------------------------------------

io.on('connection', async (socket) => {
  const matchId =
    socket.handshake.query.matchId || MATCH_ID;

  const since = Math.max(
    0,
    Number(socket.handshake.query.since) || 0
  );

  if (matchId !== MATCH_ID) {
    socket.disconnect();
    return;
  }

  socket.join(`match:${MATCH_ID}`);

  console.log('Fan connected:', socket.id);

  try {
    const result = await pool.query(
      `SELECT *
       FROM balls
       WHERE match_id = $1
         AND seq > $2
       ORDER BY seq ASC`,
      [MATCH_ID, since]
    );

    result.rows.forEach(row => {
      socket.emit('ball', {
        type: 'ball',
        seq: Number(row.seq),
        over: row.over_label,
        runs: Number(row.runs),
        wicket: row.wicket,
        result: row.result,
        commentary: row.commentary,
        score: Number(row.score_after),
        wickets: Number(row.wickets_after),
        legalBalls: Number(row.legal_balls_after),
        innings: Number(row.innings),
        battingTeam: Number(row.innings) === 1
          ? 'India'
          : 'Australia'
      });
    });

  } catch (error) {
    console.error('Replay error:', error.message);
  }

  socket.on('disconnect', () => {
    console.log('Fan disconnected:', socket.id);
  });
});

// ------------------------------------
// RANDOM DEMO BALL OUTCOMES
// ------------------------------------

const outcomes = [
  { runs: 0, wicket: false, text: 'Dot ball! Good bowling.' },
  { runs: 1, wicket: false, text: 'Quick single taken.' },
  { runs: 1, wicket: false, text: 'Rotating the strike!' },
  { runs: 2, wicket: false, text: 'Two runs completed!' },
  { runs: 3, wicket: false, text: 'Excellent running!' },
  { runs: 4, wicket: false, text: 'Beautiful boundary! FOUR!' },
  { runs: 6, wicket: false, text: 'Massive SIX!' },
  { runs: 0, wicket: true, text: 'OUT! What a wicket!' }
];

// ------------------------------------
// SETTLE OVER PREDICTIONS
// ------------------------------------

async function settlePredictions(
  client,
  completedInnings,
  completedOverNumber
) {
  const overLabel = `${completedOverNumber - 1}.%`;

  const actualResult = await client.query(
    `SELECT COALESCE(SUM(runs), 0)::INTEGER AS actual_runs
     FROM balls
     WHERE match_id = $1
       AND innings = $2
       AND over_label LIKE $3`,
    [MATCH_ID, completedInnings, overLabel]
  );

  const actualRuns = Number(
    actualResult.rows[0].actual_runs
  );

  const pendingResult = await client.query(
    `SELECT id, prediction_band
     FROM predictions
     WHERE match_id = $1
       AND innings = $2
       AND target_over = $3
       AND status = 'PENDING'`,
    [MATCH_ID, completedInnings, completedOverNumber]
  );

  const predictions = pendingResult.rows;

  const distances = predictions.map(item => {
    const band = predictionBands[item.prediction_band];

    const distance = Math.max(
      0,
      band.min - actualRuns,
      actualRuns - band.max
    );

    return {
      id: item.id,
      distance
    };
  });

  const wrongDistances = distances
    .filter(item => item.distance > 0)
    .map(item => item.distance);

  const closestWrongDistance = wrongDistances.length
    ? Math.min(...wrongDistances)
    : Infinity;

  for (const item of distances) {
    const correct = item.distance === 0;

    const closest =
      !correct &&
      item.distance === closestWrongDistance;

    const points = correct ? 10 : closest ? 3 : 0;

    const status = correct
      ? 'CORRECT'
      : closest
        ? 'CLOSE'
        : 'INCORRECT';

    await client.query(
      `UPDATE predictions
       SET actual_runs = $1,
           points = $2,
           status = $3
       WHERE id = $4`,
      [actualRuns, points, status, item.id]
    );
  }

  if (predictions.length > 0) {
    console.log(
      `Predictions settled: Over ${completedOverNumber}, ${actualRuns} runs.`
    );
  }
}

// ------------------------------------
// GENERATE AND SAVE CRICKET BALL
// ------------------------------------

async function generateBall() {
  if (generatingBall || !match) {
    return false;
  }

  generatingBall = true;

  let client;

  try {
    client = await pool.connect();

    await client.query('BEGIN');

    if (
      match.legalBalls >= 120 ||
      match.wickets >= 10
    ) {
      const nextTeam =
        match.battingTeam === 'India'
          ? 'Australia'
          : 'India';

      const nextInnings =
        match.innings === 1 ? 2 : 1;

      const nextSeq = match.seq + 1;

      await client.query(
        `UPDATE matches
         SET batting_team = $1,
             innings = $2,
             score = 0,
             wickets = 0,
             legal_balls = 0,
             seq = $3,
             updated_at = NOW()
         WHERE match_id = $4`,
        [nextTeam, nextInnings, nextSeq, MATCH_ID]
      );

      await client.query('COMMIT');

      match = {
        ...match,
        battingTeam: nextTeam,
        innings: nextInnings,
        score: 0,
        wickets: 0,
        legalBalls: 0,
        seq: nextSeq
      };

      ballHistory = [];

      const inningsEvent = {
        seq: nextSeq,
        innings: nextInnings,
        battingTeam: nextTeam,
        commentary: `${nextTeam} innings started!`
      };

      io.to(`match:${MATCH_ID}`).emit(
        'innings',
        inningsEvent
      );

      return true;
    }

    const event = outcomes[
      Math.floor(Math.random() * outcomes.length)
    ];

    const ballLabel =
      `${Math.floor(match.legalBalls / 6)}.${(match.legalBalls % 6) + 1}`;

    const nextScore = match.score + event.runs;

    const nextWickets = Math.min(
      10,
      match.wickets + (event.wicket ? 1 : 0)
    );

    const nextBalls = match.legalBalls + 1;
    const nextSeq = match.seq + 1;

    const currentInnings = match.innings;
    const currentTeam = match.battingTeam;

    await client.query(
      `UPDATE matches
       SET score = $1,
           wickets = $2,
           legal_balls = $3,
           seq = $4,
           updated_at = NOW()
       WHERE match_id = $5`,
      [
        nextScore,
        nextWickets,
        nextBalls,
        nextSeq,
        MATCH_ID
      ]
    );

    await client.query(
      `INSERT INTO balls (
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
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        MATCH_ID,
        nextSeq,
        currentInnings,
        ballLabel,
        event.runs,
        event.wicket,
        event.wicket ? 'W' : String(event.runs),
        event.text,
        nextScore,
        nextWickets,
        nextBalls
      ]
    );

    const overFinished =
      nextBalls % 6 === 0 ||
      nextWickets >= 10;

    if (overFinished) {
      const completedOverNumber =
        Math.floor(match.legalBalls / 6) + 1;

      await settlePredictions(
        client,
        currentInnings,
        completedOverNumber
      );
    }

    await client.query('COMMIT');

    match.score = nextScore;
    match.wickets = nextWickets;
    match.legalBalls = nextBalls;
    match.seq = nextSeq;

    const ballData = {
      type: 'ball',
      seq: nextSeq,
      innings: currentInnings,
      battingTeam: currentTeam,
      over: ballLabel,
      runs: event.runs,
      wicket: event.wicket,
      result: event.wicket ? 'W' : String(event.runs),
      commentary: event.text,
      score: nextScore,
      wickets: nextWickets,
      legalBalls: nextBalls,
      overs: getOvers(),
      runRate: getRunRate()
    };

    ballHistory.push(ballData);

    if (ballHistory.length > 500) {
      ballHistory = ballHistory.slice(-500);
    }

    io.to(`match:${MATCH_ID}`).emit('ball', ballData);

    console.log(
      `Saved: ${ballLabel} | ${nextScore}/${nextWickets}`
    );

    return true;

  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }

    console.error(
      'Ball save failed:',
      error.message
    );

    return false;

  } finally {
    if (client) {
      client.release();
    }

    generatingBall = false;
  }
}

// ------------------------------------
// ADMIN-ONLY SIMULATOR API
// ------------------------------------

app.post(
  '/api/matches/:id/simulate',
  authenticate,
  requireAdmin,
  async (req, res) => {
    try {
      if (req.params.id !== MATCH_ID) {
        return res.status(404).json({
          message: 'Match not found.'
        });
      }

      if (generatingBall) {
        return res.status(409).json({
          message: 'Simulator is busy. Please try again.'
        });
      }

      const success = await generateBall();

      if (!success) {
        return res.status(500).json({
          message: 'Unable to generate the next ball.'
        });
      }

      res.json({
        message: 'Admin simulation successful!',
        match: getMatchData()
      });

    } catch (error) {
      console.error(
        'Admin simulation error:',
        error.message
      );

      res.status(500).json({
        message: 'Simulation failed.'
      });
    }
  }
);

// ------------------------------------
// START BACKEND
// ------------------------------------

async function startServer() {
  try {
    await loadMatch();

    server.listen(PORT, () => {
      console.log('================================');
      console.log('Krikbuzz Live Backend Started!');
      console.log('PostgreSQL: Connected');
      console.log('Authentication: Enabled');
      console.log('Admin Controls: Enabled');
      console.log('Predictions: Enabled');
      console.log('Fan Chat: Enabled');
      console.log('Gemini AI Routes: Enabled');
      console.log(`Server: http://localhost:${PORT}`);
      console.log('WebSocket: Ready');
      console.log('================================');

      // Start simulator only after successful server startup.
      if (!ballTimer) {
        ballTimer = setInterval(() => {
          generateBall();
        }, 3000);
      }
    });

  } catch (error) {
    console.error(
      'Server startup failed:',
      error.message
    );

    process.exitCode = 1;
  }
}

// ------------------------------------
// SERVER ERROR HANDLING
// ------------------------------------

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${PORT} is already in use. Stop the old backend first.`
    );

    process.exitCode = 1;
  } else {
    console.error('Server error:', error.message);
    process.exitCode = 1;
  }
});

// ------------------------------------
// GRACEFUL SHUTDOWN
// ------------------------------------

async function shutdown() {
  console.log('Stopping Krikbuzz Live backend...');

  if (ballTimer) {
    clearInterval(ballTimer);
    ballTimer = null;
  }

  io.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// ------------------------------------
// START APPLICATION
// ------------------------------------

startServer();
