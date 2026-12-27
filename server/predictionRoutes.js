const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const router = express.Router();

// AUTHENTICATION MIDDLEWARE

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
      'SELECT id, name, email, role FROM users WHERE id = $1',
      [decoded.sub]
    );

    if (!result.rows.length) {
      return res.status(401).json({
        message: 'User not found.'
      });
    }

    req.user = result.rows[0];
    next();

  } catch (error) {
    return res.status(401).json({
      message: 'Invalid or expired login session.'
    });
  }
}

// PREDICTION OPTIONS

const bands = {
  '0-5': { min: 0, max: 5 },
  '6-10': { min: 6, max: 10 },
  '11+': { min: 11, max: Infinity }
};

// SUBMIT PREDICTION

router.post('/predictions', authenticate, async (req, res) => {
  try {
    const { prediction } = req.body;

    if (!bands[prediction]) {
      return res.status(400).json({
        message: 'Select a valid prediction.'
      });
    }

    const matchResult = await pool.query(
      `SELECT innings, legal_balls, status
       FROM matches
       WHERE match_id = 'demo'`
    );

    if (!matchResult.rows.length) {
      return res.status(404).json({
        message: 'Match not found.'
      });
    }

    const current = matchResult.rows[0];

    if (current.status !== 'LIVE') {
      return res.status(400).json({
        message: 'Match is not live.'
      });
    }

    const legalBalls = Number(current.legal_balls);

    // Target the next complete over.
    const targetOver =
      Math.floor(legalBalls / 6) +
      (legalBalls % 6 === 0 ? 0 : 1);

    const result = await pool.query(
      `INSERT INTO predictions (
        match_id,
        user_id,
        innings,
        target_over,
        prediction_band
      )
      VALUES ('demo', $1, $2, $3, $4)
      RETURNING id, innings, target_over, prediction_band, points, status`,
      [
        req.user.id,
        current.innings,
        targetOver,
        prediction
      ]
    );

    res.status(201).json({
      message: 'Prediction submitted successfully!',
      prediction: result.rows[0]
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

// GET MY PREDICTIONS

router.get('/predictions/mine', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        innings,
        target_over,
        prediction_band,
        actual_runs,
        points,
        status,
        created_at
       FROM predictions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    res.json({
      predictions: result.rows
    });

  } catch (error) {
    res.status(500).json({
      message: 'Unable to load predictions.'
    });
  }
});

// LEADERBOARD

router.get('/leaderboard', async (req, res) => {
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
         AND p.match_id = 'demo'
       GROUP BY u.id, u.name
       ORDER BY points DESC, u.name ASC
       LIMIT 20`
    );

    res.json({
      leaderboard: result.rows
    });

  } catch (error) {
    res.status(500).json({
      message: 'Unable to load leaderboard.'
    });
  }
});

module.exports = router;