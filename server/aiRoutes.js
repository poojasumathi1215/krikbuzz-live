
const express = require('express');
const router = express.Router();

let aiClient;

async function getAIClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is missing in server/.env');
  }

  if (!aiClient) {
    const { GoogleGenAI } = await import('@google/genai');
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY
    });
  }

  return aiClient;
}

async function askGemini(prompt) {
  const ai = await getAIClient();

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt
  });

  return response.text || 'Sorry, AI could not generate a response.';
}

// AI Commentary
router.post('/commentary', async (req, res) => {
  try {
    const { match, latestBall } = req.body;

    if (!match || !latestBall) {
      return res.status(400).json({
        error: 'Match details and latest ball are required.'
      });
    }

    const prompt = `
You are a professional cricket commentator for Krikbuzz Live.

Write exciting, natural cricket commentary in 2 or 3 sentences.

Current match information:
${JSON.stringify(match)}

Latest ball:
${JSON.stringify(latestBall)}

Do not invent scores, players, or events.
Use only the information provided.
`;

    const commentary = await askGemini(prompt);

    res.json({ success: true, commentary });
  } catch (error) {
    console.error('AI Commentary Error:', error.message);
    res.status(500).json({
      error: 'AI commentary generation failed.'
    });
  }
});

// Ask the Match
router.post('/ask', async (req, res) => {
  try {
    const { question, match } = req.body;

    if (
      typeof question !== 'string' ||
      !question.trim() ||
      question.length > 500
    ) {
      return res.status(400).json({
        error: 'Enter a question between 1 and 500 characters.'
      });
    }

    if (!match) {
      return res.status(400).json({
        error: 'Current match details are required.'
      });
    }

    const prompt = `
You are Krikbuzz Live's cricket AI assistant.

Answer the user's cricket question using the match information below.

Match information:
${JSON.stringify(match)}

User question:
${question.trim()}

Rules:
- Give a simple and clear answer.
- Use only the supplied match information for match-specific facts.
- Never invent live scores or statistics.
- If information is missing, clearly say so.
- Predictions must be described as estimates, not guaranteed results.
`;

    const answer = await askGemini(prompt);

    res.json({ success: true, answer });
  } catch (error) {
    console.error('Ask Match Error:', error.message);
    res.status(500).json({
      error: 'AI assistant is temporarily unavailable.'
    });
  }
});

module.exports = router;
