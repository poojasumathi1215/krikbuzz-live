
import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import './App.css'
import './Auth.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

const initialMatch = {
  score: 145,
  wickets: 3,
  legalBalls: 92,
  battingTeam: 'India',
  innings: 1,
  seq: 3,
  balls: []
}

function App() {
  // AUTHENTICATION STATES
  const [authUser, setAuthUser] = useState(null)
  const [token, setToken] = useState('')
  const [authChecked, setAuthChecked] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: ''
  })

  // DASHBOARD STATES
  const [activeTab, setActiveTab] = useState('Overview')
  const [match, setMatch] = useState(initialMatch)
  const [connectionStatus, setConnectionStatus] = useState('Connecting')

  // PREDICTION STATES
  const [prediction, setPrediction] = useState('')
  const [myPredictions, setMyPredictions] = useState([])
  const [leaderboard, setLeaderboard] = useState([])
  const [predictionMessage, setPredictionMessage] = useState('')
  const [predictionLoading, setPredictionLoading] = useState(false)

  // CHAT STATES
  const [chatText, setChatText] = useState('')
  const [messages, setMessages] = useState([])
  const [chatError, setChatError] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [chatSending, setChatSending] = useState(false)

  // GEMINI AI STATES
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')

  const [commentary, setCommentary] = useState('')
  const [commentaryLoading, setCommentaryLoading] = useState(false)
  const [commentaryError, setCommentaryError] = useState('')

  // -----------------------------------
  // RESTORE LOGIN SESSION
  // -----------------------------------

  useEffect(() => {
    const savedToken = sessionStorage.getItem('krikbuzz_token')

    if (!savedToken) {
      setAuthChecked(true)
      return
    }

    async function verifySession() {
      try {
        const response = await fetch(`${API_URL}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${savedToken}`
          }
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error('Session expired. Please login again.')
        }

        setToken(savedToken)
        setAuthUser(data.user)

      } catch (error) {
        sessionStorage.removeItem('krikbuzz_token')
        setAuthError(error.message)

      } finally {
        setAuthChecked(true)
      }
    }

    verifySession()
  }, [])

  // -----------------------------------
  // LOGIN AND SIGNUP
  // -----------------------------------

  const handleAuth = async (event) => {
    event.preventDefault()

    setAuthError('')
    setAuthLoading(true)

    try {
      const endpoint = authMode === 'signup' ? 'signup' : 'login'

      const body = authMode === 'signup'
        ? form
        : {
            email: form.email,
            password: form.password
          }

      const response = await fetch(`${API_URL}/api/auth/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed.')
      }

      sessionStorage.setItem('krikbuzz_token', data.token)

      setToken(data.token)
      setAuthUser(data.user)

      setForm({
        name: '',
        email: '',
        password: ''
      })

      setActiveTab('Overview')

    } catch (error) {
      setAuthError(error.message)

    } finally {
      setAuthLoading(false)
    }
  }

  // -----------------------------------
  // LOGOUT
  // -----------------------------------

  const handleLogout = () => {
    sessionStorage.removeItem('krikbuzz_token')

    setToken('')
    setAuthUser(null)
    setMatch(initialMatch)
    setActiveTab('Overview')
    setConnectionStatus('Disconnected')

    setMyPredictions([])
    setPrediction('')
    setLeaderboard([])
    setPredictionMessage('')

    setMessages([])
    setChatText('')
    setChatError('')

    setQuestion('')
    setAnswer('')
    setAiError('')
    setCommentary('')
    setCommentaryError('')
  }

  // -----------------------------------
  // CONNECT LIVE MATCH WEBSOCKET
  // -----------------------------------

  useEffect(() => {
    if (!token || !authUser) return

    let active = true
    let socket

    async function connectMatch() {
      try {
        setConnectionStatus('Connecting')

        const response = await fetch(`${API_URL}/api/matches/demo`)

        if (!response.ok) {
          throw new Error('Unable to load match.')
        }

        const data = await response.json()

        if (!active) return

        setMatch({
          ...data,
          balls: (data.balls || []).map(ball => ({
            over: ball.over,
            result: ball.result,
            text: ball.commentary || ball.text
          }))
        })

        socket = io(API_URL, {
          autoConnect: false,
          transports: ['websocket'],
          query: {
            matchId: 'demo',
            since: String(data.seq || 0)
          }
        })

        socket.on('connect', () => {
          if (active) setConnectionStatus('Connected')
        })

        socket.on('disconnect', () => {
          if (active) setConnectionStatus('Disconnected')
        })

        socket.on('connect_error', error => {
          console.error('Socket error:', error.message)

          if (active) setConnectionStatus('Disconnected')
        })

        // RECEIVE NEW BALL
        socket.on('ball', ball => {
          if (!active) return

          setMatch(current => {
            if (ball.seq <= (current.seq || 0)) return current

            return {
              ...current,
              score: ball.score,
              wickets: ball.wickets,
              legalBalls: ball.legalBalls,
              battingTeam: ball.battingTeam,
              innings: ball.innings,
              seq: ball.seq,
              balls: [
                {
                  over: ball.over,
                  result: ball.result,
                  text: ball.commentary
                },
                ...(current.balls || [])
              ].slice(0, 8)
            }
          })
        })

        // RECEIVE NEW INNINGS
        socket.on('innings', event => {
          if (!active) return

          setMatch(current => {
            if (event.seq <= (current.seq || 0)) return current

            return {
              ...current,
              score: 0,
              wickets: 0,
              legalBalls: 0,
              battingTeam: event.battingTeam,
              innings: event.innings,
              seq: event.seq,
              balls: [
                {
                  over: '0.0',
                  result: '▶',
                  text: event.commentary
                },
                ...(current.balls || [])
              ].slice(0, 8)
            }
          })
        })

        // RECEIVE REAL-TIME FAN CHAT
        socket.on('chat:message', chatMessage => {
          if (!active) return

          setMessages(previous => {
            if (
              previous.some(
                item => String(item.id) === String(chatMessage.id)
              )
            ) {
              return previous
            }

            return [...previous, chatMessage].slice(-50)
          })
        })

        socket.connect()

      } catch (error) {
        console.error(error.message)

        if (active) setConnectionStatus('Disconnected')
      }
    }

    connectMatch()

    return () => {
      active = false

      if (socket) socket.disconnect()
    }
  }, [token, authUser])

  // -----------------------------------
  // LOAD CHAT HISTORY
  // -----------------------------------

  useEffect(() => {
    if (!token) return

    let active = true

    async function loadChatHistory() {
      setChatLoading(true)

      try {
        const response = await fetch(`${API_URL}/api/chat`)
        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load chat messages.')
        }

        if (active) {
          setMessages(data.messages || [])
          setChatError('')
        }

      } catch (error) {
        if (active) setChatError(error.message)

      } finally {
        if (active) setChatLoading(false)
      }
    }

    loadChatHistory()

    return () => {
      active = false
    }
  }, [token])

  // -----------------------------------
  // LOAD PREDICTIONS AND LEADERBOARD
  // -----------------------------------

  useEffect(() => {
    if (!token) return

    let active = true

    async function loadPredictionData() {
      try {
        const [predictionResponse, leaderboardResponse] = await Promise.all([
          fetch(`${API_URL}/api/predictions/mine`, {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }),

          fetch(`${API_URL}/api/leaderboard`)
        ])

        const predictionData = await predictionResponse.json()
        const leaderboardData = await leaderboardResponse.json()

        if (!predictionResponse.ok) {
          throw new Error(
            predictionData.message || 'Unable to load predictions.'
          )
        }

        if (!leaderboardResponse.ok) {
          throw new Error(
            leaderboardData.message || 'Unable to load leaderboard.'
          )
        }

        if (active) {
          setMyPredictions(predictionData.predictions || [])
          setLeaderboard(leaderboardData.leaderboard || [])
        }

      } catch (error) {
        console.error('Prediction loading error:', error.message)
      }
    }

    loadPredictionData()

    const refreshTimer = setInterval(loadPredictionData, 10000)

    return () => {
      active = false
      clearInterval(refreshTimer)
    }
  }, [token])

  // -----------------------------------
  // MATCH CALCULATIONS
  // -----------------------------------

  const completedOvers = Math.floor(match.legalBalls / 6)
  const remainingBalls = match.legalBalls % 6

  const overs = `${completedOvers}.${remainingBalls}`

  const runRate = match.legalBalls === 0
    ? '0.00'
    : (match.score / (match.legalBalls / 6)).toFixed(2)

  // -----------------------------------
  // MATCH DATA FOR GEMINI
  // -----------------------------------

  const getMatchData = () => ({
    team1: 'India',
    team2: 'Australia',
    battingTeam: match.battingTeam,
    score: match.score,
    wickets: match.wickets,
    overs,
    runRate
  })

  // -----------------------------------
  // GEMINI AI - ASK THE MATCH
  // -----------------------------------

  const askQuestion = async () => {
    if (!question.trim()) {
      setAiError('Please enter a question.')
      return
    }

    if (aiLoading) return

    setAiLoading(true)
    setAiError('')
    setAnswer('')

    try {
      const response = await fetch(`${API_URL}/api/ai/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          question: question.trim(),
          match: getMatchData()
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'AI assistant is unavailable.')
      }

      setAnswer(data.answer || 'No answer received from AI.')

    } catch (error) {
      setAiError(error.message)

    } finally {
      setAiLoading(false)
    }
  }

  // -----------------------------------
  // GEMINI AI - LIVE COMMENTARY
  // -----------------------------------

  const generateCommentary = async () => {
    const latestBall = match.balls?.[0]

    if (!latestBall) {
      setCommentaryError('Waiting for the first ball update.')
      return
    }

    if (commentaryLoading) return

    setCommentaryLoading(true)
    setCommentaryError('')
    setCommentary('')

    try {
      const response = await fetch(`${API_URL}/api/ai/commentary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          match: getMatchData(),
          latestBall: {
            over: latestBall.over,
            result: latestBall.result,
            description: latestBall.text
          }
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Commentary generation failed.')
      }

      setCommentary(data.commentary || 'No commentary received.')

    } catch (error) {
      setCommentaryError(error.message)

    } finally {
      setCommentaryLoading(false)
    }
  }

  // -----------------------------------
  // PREDICTION SUBMISSION
  // -----------------------------------

  const submitPrediction = async () => {
    if (!prediction) {
      setPredictionMessage('Please select a prediction first.')
      return
    }

    if (predictionLoading) return

    const predictionValue = {
      '0–5 Runs': '0-5',
      '6–10 Runs': '6-10',
      '11+ Runs': '11+'
    }[prediction]

    setPredictionLoading(true)
    setPredictionMessage('')

    try {
      const response = await fetch(`${API_URL}/api/predictions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          prediction: predictionValue
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Prediction submission failed.')
      }

      setPredictionMessage(
        data.message || 'Prediction submitted successfully!'
      )

      setPrediction('')

      const [myResponse, boardResponse] = await Promise.all([
        fetch(`${API_URL}/api/predictions/mine`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }),

        fetch(`${API_URL}/api/leaderboard`)
      ])

      const myData = await myResponse.json()
      const boardData = await boardResponse.json()

      if (myResponse.ok) setMyPredictions(myData.predictions || [])
      if (boardResponse.ok) setLeaderboard(boardData.leaderboard || [])

    } catch (error) {
      setPredictionMessage(error.message)

    } finally {
      setPredictionLoading(false)
    }
  }

  // -----------------------------------
  // NAVIGATION
  // -----------------------------------

  const navItems = [
    { icon: '▦', label: 'Overview' },
    { icon: '🎯', label: 'Predictions' },
    { icon: '🏆', label: 'Leaderboard' },
    { icon: '💬', label: 'Fan Chat' },
    { icon: '🤖', label: 'Ask the Match' }
  ]

  // -----------------------------------
  // FAN CHAT
  // -----------------------------------

  const sendMessage = async () => {
    const cleanMessage = chatText.trim()

    if (!cleanMessage || chatSending) return

    if (cleanMessage.length > 500) {
      setChatError('Message cannot exceed 500 characters.')
      return
    }

    setChatSending(true)
    setChatError('')

    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          message: cleanMessage
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Unable to send message.')
      }

      if (data.chatMessage) {
        setMessages(previous => {
          if (
            previous.some(
              item => String(item.id) === String(data.chatMessage.id)
            )
          ) {
            return previous
          }

          return [...previous, data.chatMessage].slice(-50)
        })
      }

      setChatText('')
      setChatError('')

    } catch (error) {
      setChatError(error.message)

    } finally {
      setChatSending(false)
    }
  }

  // -----------------------------------
  // LOADING SCREEN
  // -----------------------------------

  if (!authChecked) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">🏏</div>
          <h2>Krikbuzz<span>Live</span></h2>
          <p>Checking your account...</p>
        </div>
      </div>
    )
  }

  // -----------------------------------
  // LOGIN / SIGNUP PAGE
  // -----------------------------------

  if (!authUser) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">🏏</div>

          <h1>Krikbuzz<span>Live</span></h1>

          <p className="auth-subtitle">
            Your ultimate live cricket destination
          </p>

          <div className="auth-tabs">
            <button
              type="button"
              className={authMode === 'login' ? 'auth-active' : ''}
              onClick={() => {
                setAuthMode('login')
                setAuthError('')
              }}
            >
              Login
            </button>

            <button
              type="button"
              className={authMode === 'signup' ? 'auth-active' : ''}
              onClick={() => {
                setAuthMode('signup')
                setAuthError('')
              }}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleAuth}>
            {authMode === 'signup' && (
              <div className="auth-field">
                <label>Full Name</label>

                <input
                  type="text"
                  placeholder="Enter your name"
                  value={form.name}
                  onChange={event =>
                    setForm({ ...form, name: event.target.value })
                  }
                  minLength={2}
                  maxLength={100}
                  required
                />
              </div>
            )}

            <div className="auth-field">
              <label>Email Address</label>

              <input
                type="email"
                placeholder="Enter your email"
                value={form.email}
                onChange={event =>
                  setForm({ ...form, email: event.target.value })
                }
                required
              />
            </div>

            <div className="auth-field">
              <label>Password</label>

              <input
                type="password"
                placeholder="Minimum 8 characters"
                value={form.password}
                onChange={event =>
                  setForm({ ...form, password: event.target.value })
                }
                minLength={8}
                required
              />
            </div>

            {authError && (
              <div className="auth-error">{authError}</div>
            )}

            <button
              className="auth-submit"
              type="submit"
              disabled={authLoading}
            >
              {authLoading
                ? 'Please wait...'
                : authMode === 'signup'
                  ? 'Create Fan Account'
                  : 'Login to Krikbuzz'}
            </button>
          </form>

          <p className="auth-footer">
            By continuing, you agree to use Krikbuzz Live responsibly.
          </p>
        </div>
      </div>
    )
  }

  // -----------------------------------
  // AUTHENTICATED DASHBOARD
  // -----------------------------------

  return (
    <div className="app-shell">

      {/* SIDEBAR */}

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">🏏</div>

          <div>
            <h2>Krikbuzz<span>Live</span></h2>
            <p>CRICKET CENTRE</p>
          </div>
        </div>

        <div className="menu-heading">MENU</div>

        <nav className="navigation">
          {navItems.map(item => (
            <button
              key={item.label}
              className={`nav-item ${activeTab === item.label ? 'active' : ''}`}
              onClick={() => setActiveTab(item.label)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="online-dot"></div>
          <span>Demo match is running</span>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="top-label">INDIA AI OPEN · ROUND 2</p>
            <h2>Cricket Match Centre</h2>
          </div>

          <div className="profile">
            <span className="live-status">
              <span></span>
              {connectionStatus.toUpperCase()}
            </span>

            <div className="user-info">
              <strong>{authUser.name}</strong>
              <small>{authUser.role.toUpperCase()}</small>
            </div>

            <button className="logout-button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </header>

        <div className="page-content">

          {/* OVERVIEW */}

          {activeTab === 'Overview' && (
            <>
              <div className="welcome">
                <div>
                  <p className="eyebrow">WELCOME TO KRIKBUZZ LIVE</p>
                  <h1>Match <span>Overview</span></h1>
                  <p className="subtitle">
                    Every ball. Every moment. Every excitement.
                  </p>
                </div>

                <div className="cricket-emoji">🏏</div>
              </div>

              <section className="match-card">
                <div className="match-top">
                  <span className="live-badge">
                    <span></span> LIVE DEMO
                  </span>

                  <span className="match-type">
                    INTERNATIONAL · T20
                  </span>
                </div>

                <div className="match-title">
                  INDIA <span>VS</span> AUSTRALIA
                </div>

                <div className="teams-score">
                  <div className="team">
                    <div className="team-flag">🇮🇳</div>
                    <h3>India</h3>
                    <p>
                      {match.battingTeam === 'India' ? 'Batting Now' : 'Home Team'}
                    </p>
                  </div>

                  <div className="score">
                    <h1>
                      {match.score}<span>/{match.wickets}</span>
                    </h1>

                    <p>{overs} Overs</p>

                    <div className="run-rate">
                      Run Rate <strong>{runRate}</strong>
                    </div>
                  </div>

                  <div className="team">
                    <div className="team-flag">🇦🇺</div>
                    <h3>Australia</h3>
                    <p>
                      {match.battingTeam === 'Australia' ? 'Batting Now' : 'Away Team'}
                    </p>
                  </div>
                </div>

                <div className="match-footer">
                  <span>🏟️ Demo Cricket Stadium</span>
                  <span>{match.battingTeam} Batting</span>
                </div>
              </section>

              {/* STATISTICS */}

              <div className="stats-grid">
                <div className="stat-card">
                  <p>TOTAL RUNS</p>
                  <h2>{match.score}</h2>
                  <span>{match.battingTeam} Score</span>
                </div>

                <div className="stat-card">
                  <p>WICKETS</p>
                  <h2>{String(match.wickets).padStart(2, '0')}</h2>
                  <span>Wickets fallen</span>
                </div>

                <div className="stat-card">
                  <p>OVERS</p>
                  <h2>{overs}</h2>
                  <span>Overs completed</span>
                </div>

                <div className="stat-card">
                  <p>RUN RATE</p>
                  <h2>{runRate}</h2>
                  <span>Current run rate</span>
                </div>
              </div>

              {/* BALL FEED AND MATCH INSIGHT */}

              <div className="content-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <p className="eyebrow">MATCH UPDATES</p>
                      <h3>Ball-by-ball feed</h3>
                    </div>

                    <span className="tag">LIVE</span>
                  </div>

                  <div className="ball-list">
                    {(match.balls || []).map((ball, index) => (
                      <div
                        className="ball-item"
                        key={`${ball.over}-${index}`}
                      >
                        <span className="over-number">{ball.over}</span>

                        <span
                          className={`ball-result ${
                            ball.result === '4'
                              ? 'four'
                              : ball.result === '6'
                                ? 'six'
                                : ''
                          }`}
                        >
                          {ball.result}
                        </span>

                        <p>{ball.text}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel ai-panel">
                  <div className="ai-icon">🤖</div>

                  <p className="eyebrow">MATCH INSIGHT</p>
                  <h3>Live Match Insight</h3>

                  <p>
                    {match.battingTeam} have scored {match.score} runs
                    and lost {match.wickets} wickets.
                    Current run rate is {runRate}.
                  </p>

                  <p>
                    Latest update: {match.balls?.[0]?.text || 'Waiting for ball...'}
                  </p>

                  <button
                    className="secondary-button"
                    onClick={() => setActiveTab('Ask the Match')}
                  >
                    Ask about this match →
                  </button>

                  <button
                    className="secondary-button"
                    onClick={generateCommentary}
                    disabled={commentaryLoading || !match.balls?.length}
                  >
                    {commentaryLoading
                      ? 'Generating...'
                      : '🤖 Generate AI Commentary'}
                  </button>

                  {commentaryError && (
                    <p className="small-note">{commentaryError}</p>
                  )}

                  {commentary && (
                    <div className="answer-box">
                      <strong>🤖 Gemini AI Commentary</strong>
                      <p>{commentary}</p>
                    </div>
                  )}
                </section>
              </div>

              {/* PREDICTION PREVIEW */}

              <section className="panel prediction-preview">
                <div>
                  <p className="eyebrow">FAN ENGAGEMENT</p>
                  <h3>Predict the next over!</h3>
                  <p>Choose your expected runs and participate.</p>
                </div>

                <button
                  className="primary-button"
                  onClick={() => setActiveTab('Predictions')}
                >
                  Make Prediction →
                </button>
              </section>
            </>
          )}

          {/* PREDICTIONS PAGE */}

          {activeTab === 'Predictions' && (
            <section className="panel full-panel">
              <p className="eyebrow">FAN CHALLENGE</p>

              <h1>Next Over <span>Prediction</span></h1>

              <p className="subtitle">
                Predict the total runs in the next over.
              </p>

              <div className="prediction-options">
                {['0–5 Runs', '6–10 Runs', '11+ Runs'].map(option => (
                  <button
                    key={option}
                    onClick={() => {
                      setPrediction(option)
                      setPredictionMessage('')
                    }}
                    className={prediction === option ? 'selected' : ''}
                  >
                    🎯 {option}
                  </button>
                ))}
              </div>

              <button
                className="primary-button"
                onClick={submitPrediction}
                disabled={predictionLoading || !prediction}
              >
                {predictionLoading ? 'Submitting...' : 'Submit Prediction'}
              </button>

              {predictionMessage && (
                <div className="success-message">
                  {predictionMessage}
                </div>
              )}

              <div style={{ marginTop: 30 }}>
                <div className="panel-heading">
                  <h3>My Predictions</h3>
                  <span className="tag">
                    {myPredictions.length} TOTAL
                  </span>
                </div>

                {myPredictions.map(item => (
                  <div className="leader-row" key={item.id}>
                    <strong>Over {item.target_over}</strong>
                    <span>{item.prediction_band} Runs</span>
                    <b>{item.points} pts</b>
                  </div>
                ))}

                {myPredictions.length === 0 && (
                  <p className="small-note">
                    No predictions submitted yet.
                  </p>
                )}
              </div>

              <p className="small-note">
                Predictions are stored in PostgreSQL.
                Points are updated after the target over is completed.
              </p>
            </section>
          )}

          {/* LEADERBOARD */}

          {activeTab === 'Leaderboard' && (
            <section className="panel full-panel">
              <p className="eyebrow">TOP FANS</p>
              <h1>Fan <span>Leaderboard</span></h1>

              {leaderboard.map((player, index) => (
                <div className="leader-row" key={player.id}>
                  <span>
                    {index === 0
                      ? '🥇'
                      : index === 1
                        ? '🥈'
                        : index === 2
                          ? '🥉'
                          : index + 1}
                  </span>

                  <strong>{player.name}</strong>
                  <b>{Number(player.points)} pts</b>
                </div>
              ))}

              {leaderboard.length === 0 && (
                <p className="small-note">
                  No leaderboard data available.
                </p>
              )}

              <p className="small-note">
                Leaderboard scores are loaded from PostgreSQL.
              </p>
            </section>
          )}

          {/* FAN CHAT */}

          {activeTab === 'Fan Chat' && (
            <section className="panel full-panel">
              <p className="eyebrow">CONNECT WITH FANS</p>
              <h1>Live Fan <span>Chat</span></h1>

              <div className="chat-messages">
                {chatLoading && (
                  <p className="small-note">Loading chat messages...</p>
                )}

                {!chatLoading && messages.length === 0 && (
                  <p className="small-note">
                    No messages yet. Start the conversation!
                  </p>
                )}

                {messages.map((message, index) => (
                  <div
                    className="chat-message"
                    key={message.id || index}
                  >
                    <strong>
                      {message.username || message.name || 'Fan'}
                    </strong>

                    <p>{message.message || message.text}</p>

                    {message.created_at && (
                      <small>
                        {new Date(message.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </small>
                    )}
                  </div>
                ))}
              </div>

              {chatError && (
                <div className="auth-error">{chatError}</div>
              )}

              <div className="chat-input">
                <input
                  value={chatText}
                  onChange={event => {
                    setChatText(event.target.value)
                    if (chatError) setChatError('')
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      sendMessage()
                    }
                  }}
                  placeholder="Type your message..."
                  maxLength={500}
                  disabled={chatSending}
                />

                <button
                  onClick={sendMessage}
                  disabled={chatSending || !chatText.trim()}
                >
                  {chatSending ? 'Sending...' : 'Send'}
                </button>
              </div>

              <p className="small-note">
                Messages are saved in PostgreSQL and shared with connected fans in real time.
                Maximum 5 messages per 10 seconds. Maximum 500 characters.
              </p>
            </section>
          )}

          {/* ASK THE MATCH - GEMINI AI */}

          {activeTab === 'Ask the Match' && (
            <section className="panel full-panel">
              <div className="ai-icon">🤖</div>

              <p className="eyebrow">CRICKET MATCH ASSISTANT</p>

              <h1>Ask the <span>Match</span></h1>

              <p className="subtitle">
                Ask questions about the current match using Gemini AI.
              </p>

              <div className="question-box">
                <input
                  value={question}
                  onChange={event => {
                    setQuestion(event.target.value)
                    setAiError('')
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter') askQuestion()
                  }}
                  placeholder="Example: What is India's current score?"
                  maxLength={500}
                  disabled={aiLoading}
                />

                <button
                  onClick={askQuestion}
                  disabled={aiLoading || !question.trim()}
                >
                  {aiLoading ? 'Thinking...' : 'Ask →'}
                </button>
              </div>

              {aiError && (
                <div className="auth-error">{aiError}</div>
              )}

              {answer && (
                <div className="answer-box">
                  <strong>🤖 Gemini AI Assistant</strong>
                  <p>{answer}</p>
                </div>
              )}

              <p className="small-note">
                Powered by Gemini AI. Answers use the current demo match information.
              </p>
            </section>
          )}

          {/* FOOTER */}

          <footer className="footer">
            <span>🏏 Krikbuzz Live</span>
            <span>India AI Open · Round 2</span>
          </footer>

        </div>
      </main>
    </div>
  )
}

export default App
