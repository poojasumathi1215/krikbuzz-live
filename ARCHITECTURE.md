
# Krikbuzz Live – System Architecture

## 1. Overview

Krikbuzz Live is a web-based AI cricket match centre built using React, Node.js, Express, Socket.IO and PostgreSQL.

The system provides simulated real-time cricket updates, user authentication, fan chat, over predictions, leaderboard and Gemini-powered AI features.

## 2. High-Level Architecture

```text
                 USER / FAN
                      |
                      v
             REACT FRONTEND
                (Vite)
                      |
          HTTP REST API | Socket.IO
                      |
                      v
             NODE.JS BACKEND
                 (Express)
                      |
       +--------------+--------------+
       |              |              |
       v              v              v
 Authentication   Match Engine    AI Routes
    (JWT)         (Simulator)      (Gemini)
       |              |              |
       +--------------+--------------+
                      |
                      v
                POSTGRESQL
                 (Neon DB)
```

## 3. Frontend Architecture

The frontend is developed using React and Vite.

Responsibilities:

- Display match score and match information.
- Show ball-by-ball updates.
- Connect to the backend using Socket.IO.
- Provide user registration and login.
- Display fan chat.
- Allow users to submit over predictions.
- Display the leaderboard.
- Provide Ask Match and AI commentary interfaces.

Main files:

- `src/App.jsx`
- `src/App.css`
- `src/Auth.css`
- `src/main.jsx`

## 4. Backend Architecture

The backend is developed using Node.js and Express.js.

Responsibilities:

- Handle REST API requests.
- Authenticate users using JWT.
- Manage match information.
- Generate simulated ball events.
- Store match and ball history.
- Manage predictions and scoring.
- Handle fan chat and moderation.
- Communicate with the Gemini API.

Main files:

- `server/index.js`
- `server/db.js`
- `server/auth.js`
- `server/aiRoutes.js`

## 5. Real-Time Match Engine

The match engine generates a simulated ball event every three seconds.

Processing flow:

1. Generate a ball outcome.
2. Calculate runs and wickets.
3. Update the match score.
4. Store the ball in PostgreSQL.
5. Commit the database transaction.
6. Broadcast the ball update through Socket.IO.
7. Update connected frontend clients.

The backend also stores ball history to support replay after reconnection.

**Important:** This is a demonstration simulator, not an official live cricket feed.

## 6. Authentication

JWT authentication is used to protect user-specific operations.

Flow:

1. User submits registration details.
2. Backend hashes the password.
3. User details are stored in PostgreSQL.
4. User logs in with credentials.
5. Backend validates credentials.
6. Backend issues a JWT token.
7. Protected requests use the token for authentication.

## 7. Fan Chat

Socket.IO and PostgreSQL support the fan chat feature.

Features:

- Authenticated message submission.
- Message persistence.
- Real-time message broadcasting.
- Maximum five messages per ten seconds.
- Message length validation.
- Basic abusive-word moderation.

Rejected abusive messages return HTTP 422.

## 8. Prediction Engine

Users predict the total runs scored in the next over.

Prediction bands:

- 0–5 runs
- 6–10 runs
- 11+ runs

Predictions are accepted before the over begins.

After an over is completed:

- Exact band receives 10 points.
- Nearest incorrect band receives 3 points.
- Other incorrect bands receive 0 points.

Prediction results are stored in PostgreSQL and displayed through the leaderboard.

## 9. AI Integration

The system integrates Google's Gemini API through the `@google/genai` SDK.

Two AI features are provided:

### Ask Match

Users can ask questions about the current match.

The backend supplies the available match information to Gemini and returns the generated response.

### AI Commentary

The backend sends match information and the latest ball event to Gemini to generate contextual cricket commentary.

The Gemini API key is stored in the backend environment variables.

## 10. Database Architecture

PostgreSQL is used for persistent storage.

Main data areas:

- Users and authentication details.
- Match information.
- Ball-by-ball history.
- Fan chat messages.
- User predictions and prediction scores.

Neon PostgreSQL provides the hosted database.

## 11. Security Measures

- Password hashing.
- JWT authentication.
- Protected admin operations.
- Environment-based secret management.
- Chat rate limiting.
- Message validation.
- Basic abusive-content moderation.
- Database transactions for match updates.

## 12. Current Limitations and Future Enhancements

Current limitations:

- Cricket match data is simulated.
- Official live-score provider integration is not implemented.
- Chat moderation currently uses a basic word-filter approach.
- AI availability depends on Gemini API access.

Future enhancements:

- Integration with an authorized live cricket data provider.
- More advanced content moderation.
- Enhanced prediction analytics.
- Match notifications.
- Improved AI-powered cricket insights.
- Production monitoring and scalability improvements.

## 13. Conclusion

Krikbuzz Live demonstrates how real-time communication, database persistence, user authentication, prediction systems and generative AI can be combined into a single cricket match centre.
