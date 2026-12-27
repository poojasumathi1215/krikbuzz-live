
# Krikbuzz Live – AI Cricket Match Centre

Krikbuzz Live is a real-time cricket match centre that combines live score simulation, ball-by-ball commentary, fan interaction, match predictions and AI-powered cricket insights.

> **Note:** This project currently uses a simulated cricket match feed for demonstration. It is not connected to an official live cricket data provider.

## Features

- Real-time cricket score updates using Socket.IO.
- Ball-by-ball history with reconnect replay.
- User registration and login using JWT authentication.
- Fan chat with message persistence.
- Chat moderation and rate limiting.
- Over-based match predictions.
- Prediction scoring:
  - Exact prediction: 10 points.
  - Nearest incorrect prediction: 3 points.
  - Other incorrect predictions: 0 points.
- Leaderboard.
- AI-powered match questions using Gemini.
- AI-generated cricket commentary.
- Admin-only match simulation endpoint.

## Technology Stack

### Frontend
- React
- Vite
- JavaScript
- CSS

### Backend
- Node.js
- Express.js
- Socket.IO
- JWT Authentication

### Database
- PostgreSQL
- Neon PostgreSQL

### AI
- Google Gemini API
- `@google/genai`

## Project Structure

```text
krikbuzz-live/
├── src/
│   ├── App.jsx
│   ├── App.css
│   ├── Auth.css
│   └── main.jsx
├── server/
│   ├── index.js
│   ├── db.js
│   ├── auth.js
│   ├── aiRoutes.js
│   ├── init-db.js
│   ├── init-auth-db.js
│   ├── init-predictions-db.js
│   ├── init-chat-db.js
│   ├── package.json
│   └── .env.example
├── README.md
├── ARCHITECTURE.md
└── .gitignore
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/poojasumathi1215/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Install backend dependencies

```bash
cd server
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the `server` directory.

Add the following variables using your own credentials:

```env
PORT=5000
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_secure_random_secret
GEMINI_API_KEY=your_gemini_api_key
```

Never upload `.env` or expose API keys and database credentials on GitHub.

### 5. Start the backend

From the `server` directory:

```bash
npm start
```

### 6. Start the frontend

Open another terminal:

```bash
cd krikbuzz-live
npm run dev
```

Open:

http://localhost:5173

## Main API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Backend health |
| GET | `/api/matches` | Match information |
| GET | `/api/matches/demo` | Match details |
| GET | `/api/matches/demo/balls` | Ball history |
| POST | `/api/auth/signup` | User registration |
| POST | `/api/auth/login` | User login |
| GET | `/api/auth/me` | Current user |
| GET | `/api/chat` | Chat history |
| POST | `/api/chat` | Send chat message |
| POST | `/api/predictions` | Submit prediction |
| GET | `/api/predictions/mine` | User predictions |
| GET | `/api/leaderboard` | Leaderboard |
| POST | `/api/ai/ask` | Ask Match AI |
| POST | `/api/ai/commentary` | AI commentary |

Protected endpoints require a valid JWT token.

## Real-Time Communication

Krikbuzz Live uses Socket.IO to broadcast ball updates and fan chat messages to connected users.

The backend stores match and ball history in PostgreSQL so clients can retrieve missed ball updates after reconnecting.

## Prediction System

Users predict the total runs scored in the next over.

Available prediction bands:

- 0–5 runs
- 6–10 runs
- 11+ runs

Predictions are locked once the over begins. Points are assigned after the over is completed.

## AI Integration

The Gemini API supports:

- Asking questions about the current demo match.
- Generating contextual cricket commentary.

AI responses depend on the match information supplied by the backend.

## Security

- JWT-based authentication.
- Password hashing.
- Protected admin routes.
- Chat message length validation.
- Chat moderation.
- Chat rate limiting.
- Environment variables for sensitive credentials.

## Limitations

- Match data is simulated for demonstration.
- Official live cricket data integration is not currently implemented.
- AI responses depend on Gemini API availability and configured API access.

## Repository

GitHub: https://github.com/poojasumathi1215/krikbuzz-live

## Author

Krikbuzz Live – AI Cricket Match Centre
