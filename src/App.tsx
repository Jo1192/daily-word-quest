import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  MAX_GUESSES,
  WORD_LEN,
  dayKey,
  evaluateGuess,
  formatCountdown,
  isValidGuess,
  loadStats,
  randomWord,
  recordGame,
  saveStats,
  secondsToMidnight,
  shareText,
  wordForDay,
  type LetterState,
  type Stats,
} from './game'
import type { WordEntry } from './words'
import './App.css'

const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']
const DAILY_KEY = 'dwq-daily'

interface DailySave {
  day: string
  guesses: string[]
  answer: string
}

function loadDailySave(day: string, answer: string): string[] {
  try {
    const raw = localStorage.getItem(DAILY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as DailySave
    return parsed.day === day && parsed.answer === answer ? parsed.guesses : []
  } catch {
    return []
  }
}

export default function App() {
  const today = useMemo(() => dayKey(), [])
  const dailyWord = useMemo(() => wordForDay(), [])
  const [mode, setMode] = useState<'daily' | 'practice'>('daily')
  const [practiceWord, setPracticeWord] = useState<WordEntry>(() =>
    randomWord(dailyWord.word),
  )
  const answer = mode === 'daily' ? dailyWord : practiceWord
  const hint = answer.hint

  const [guesses, setGuesses] = useState<string[]>(() =>
    loadDailySave(today, dailyWord.word),
  )
  const [practiceGuesses, setPracticeGuesses] = useState<string[]>([])
  const activeGuesses = mode === 'daily' ? guesses : practiceGuesses
  const [current, setCurrent] = useState('')
  const [toast, setToast] = useState('')
  const [stats, setStats] = useState<Stats>(loadStats)
  const [showHelp, setShowHelp] = useState(false)
  const [showStats, setShowStats] = useState(false)
  const [copied, setCopied] = useState(false)
  const [countdown, setCountdown] = useState(secondsToMidnight())
  const toastTimer = useRef<number | undefined>(undefined)

  const gameOver = activeGuesses.length >= MAX_GUESSES || activeGuesses[activeGuesses.length - 1] === answer.word
  const won = activeGuesses[activeGuesses.length - 1] === answer.word

  // Persist daily progress + record the result once when the daily game ends.
  const recordedRef = useRef(false)
  useEffect(() => {
    if (mode !== 'daily') return
    try {
      localStorage.setItem(
        DAILY_KEY,
        JSON.stringify({ day: today, guesses, answer: dailyWord.word } satisfies DailySave),
      )
    } catch {
      /* ignore */
    }
    if (gameOver && !recordedRef.current) {
      recordedRef.current = true
      const next = recordGame(stats, today, won, guesses.length)
      setStats(next)
      saveStats(next)
    }
  }, [guesses, mode, gameOver, won, today, dailyWord.word, stats])

  // Countdown ticker (daily mode only).
  useEffect(() => {
    if (mode !== 'daily') return
    const id = window.setInterval(() => setCountdown(secondsToMidnight()), 1000)
    return () => window.clearInterval(id)
  }, [mode])

  const flash = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2200)
  }, [])

  const submitGuess = useCallback(() => {
    if (gameOver) return
    const guess = current.toLowerCase()
    if (guess.length < WORD_LEN) {
      flash('Not enough letters')
      return
    }
    if (!isValidGuess(guess)) {
      flash('Not in word list')
      return
    }
    if (mode === 'daily') setGuesses((g) => [...g, guess])
    else setPracticeGuesses((g) => [...g, guess])
    setCurrent('')
  }, [current, gameOver, mode, flash])

  const onKey = useCallback(
    (key: string) => {
      if (gameOver) return
      if (key === 'ENTER') {
        submitGuess()
        return
      }
      if (key === 'BACK') {
        setCurrent((c) => c.slice(0, -1))
        return
      }
      if (/^[A-Z]$/.test(key) && current.length < WORD_LEN) {
        setCurrent((c) => c + key)
      }
    },
    [current, gameOver, submitGuess],
  )

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (showHelp || showStats) {
        if (e.key === 'Escape') {
          setShowHelp(false)
          setShowStats(false)
        }
        return
      }
      if (e.key === 'Enter') onKey('ENTER')
      else if (e.key === 'Backspace') onKey('BACK')
      else if (/^[a-zA-Z]$/.test(e.key)) onKey(e.key.toUpperCase())
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onKey, showHelp, showStats])

  // Keyboard letter states from all submitted guesses.
  const keyState = useMemo(() => {
    const map = new Map<string, LetterState>()
    const rank = (s: LetterState) =>
      s === 'correct' ? 3 : s === 'present' ? 2 : s === 'absent' ? 1 : 0
    for (const g of activeGuesses) {
      const ev = evaluateGuess(g, answer.word)
      for (let i = 0; i < WORD_LEN; i++) {
        const letter = g[i].toUpperCase()
        const prev = map.get(letter) ?? 'empty'
        if (rank(ev[i]) > rank(prev)) map.set(letter, ev[i])
      }
    }
    return map
  }, [activeGuesses, answer.word])

  const newPractice = () => {
    setPracticeWord(randomWord(answer.word))
    setPracticeGuesses([])
    setCurrent('')
  }

  const copyShare = async () => {
    const text = shareText(today, activeGuesses, answer.word, won, mode)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      flash('Copy failed — select the text manually')
    }
  }

  const winPct = stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0
  const maxDist = Math.max(1, ...stats.distribution)

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span className="logo" aria-hidden="true">🔤</span>
          <h1>Daily Word Quest</h1>
        </div>
        <div className="header-actions">
          <button className="icon-btn" onClick={() => setShowHelp(true)} aria-label="How to play">
            ?
          </button>
          <button
            className="icon-btn"
            onClick={() => setShowStats(true)}
            aria-label="Statistics"
          >
            📊
          </button>
        </div>
      </header>

      <div className="mode-tabs" role="tablist" aria-label="Game mode">
        <button
          role="tab"
          aria-selected={mode === 'daily'}
          className={mode === 'daily' ? 'active' : ''}
          onClick={() => {
            setMode('daily')
            setCurrent('')
          }}
        >
          📅 Daily · {today}
        </button>
        <button
          role="tab"
          aria-selected={mode === 'practice'}
          className={mode === 'practice' ? 'active' : ''}
          onClick={() => {
            setMode('practice')
            setCurrent('')
          }}
        >
          🎯 Practice
        </button>
      </div>

      <p className="hint">
        Hint: <strong>{hint}</strong>
        <span className="hint-sub"> · the word is a {hint.toLowerCase()}</span>
      </p>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      <main className="board" aria-label="Guess board">
        {Array.from({ length: MAX_GUESSES }).map((_, row) => {
          const guess = activeGuesses[row] ?? (row === activeGuesses.length ? current : '')
          const isSubmitted = row < activeGuesses.length
          const evaluation = isSubmitted ? evaluateGuess(guess, answer.word) : null
          const isWinningRow = isSubmitted && guess === answer.word
          return (
            <div className={`row${isWinningRow ? ' win-row' : ''}`} key={row}>
              {Array.from({ length: WORD_LEN }).map((_, col) => {
                const letter = guess[col] ?? ''
                const state: LetterState = isSubmitted
                  ? evaluation![col]
                  : letter
                    ? 'typing'
                    : 'empty'
                return (
                  <div className={`tile ${state}`} key={col}>
                    {letter.toUpperCase()}
                  </div>
                )
              })}
            </div>
          )
        })}
      </main>

      <div className="keyboard" aria-label="On-screen keyboard">
        {KEY_ROWS.map((row, i) => (
          <div className="kb-row" key={i}>
            {i === 2 && (
              <button className="key wide" onClick={() => onKey('ENTER')}>
                ENTER
              </button>
            )}
            {row.split('').map((letter) => (
              <button
                key={letter}
                className={`key ${keyState.get(letter) ?? ''}`}
                onClick={() => onKey(letter)}
              >
                {letter}
              </button>
            ))}
            {i === 2 && (
              <button className="key wide" onClick={() => onKey('BACK')} aria-label="Backspace">
                ⌫
              </button>
            )}
          </div>
        ))}
      </div>

      {gameOver && (
        <section className="result" aria-live="polite">
          <h2>{won ? '🎉 You got it!' : '😢 Out of guesses'}</h2>
          <p>
            {won ? (
              <>
                The word was <strong>{answer.word.toUpperCase()}</strong> — solved in{' '}
                <strong>{activeGuesses.length}/6</strong>.
              </>
            ) : (
              <>
                The word was <strong>{answer.word.toUpperCase()}</strong>. Better luck tomorrow!
              </>
            )}
          </p>
          {mode === 'daily' && (
            <p className="countdown">
              Next word in <strong>{formatCountdown(countdown)}</strong>
            </p>
          )}
          <div className="result-actions">
            <button className="primary-btn" onClick={copyShare}>
              {copied ? '✅ Copied!' : '📋 Share result'}
            </button>
            {mode === 'practice' ? (
              <button className="secondary-btn" onClick={newPractice}>
                🔄 New word
              </button>
            ) : (
              <button
                className="secondary-btn"
                onClick={() => {
                  setMode('practice')
                  setCurrent('')
                }}
              >
                🎯 Keep playing (Practice)
              </button>
            )}
          </div>
          <details className="share-preview">
            <summary>Preview share text</summary>
            <pre>{shareText(today, activeGuesses, answer.word, won, mode)}</pre>
          </details>
        </section>
      )}

      <footer className="footer">
        <p>
          One new word every day — the same word for everyone, worldwide.
          {mode === 'daily'
            ? ` Streak: ${stats.currentStreak} 🔥 · Played ${stats.played} · Won ${winPct}%.`
            : ' Practice words are random and do not affect your streak.'}
        </p>
        <p className="credit">Built for the Reddit Game of the Day hackathon (Devpost) · free, no account, no ads.</p>
      </footer>

      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="How to play">
            <h2>How to play</h2>
            <p>
              Guess the <strong>5-letter word</strong> in <strong>6 tries</strong>. Every day
              brings a new word — the same one for every player. The category hint narrows it
              down.
            </p>
            <div className="example">
              <div className="row demo">
                <div className="tile correct">W</div>
                <div className="tile">O</div>
                <div className="tile">R</div>
                <div className="tile">D</div>
                <div className="tile">S</div>
              </div>
              <p>
                <strong>W</strong> is in the word and in the right spot.
              </p>
              <div className="row demo">
                <div className="tile">L</div>
                <div className="tile present">I</div>
                <div className="tile">G</div>
                <div className="tile">H</div>
                <div className="tile">T</div>
              </div>
              <p>
                <strong>I</strong> is in the word but in the wrong spot.
              </p>
              <div className="row demo">
                <div className="tile">R</div>
                <div className="tile">O</div>
                <div className="tile absent">G</div>
                <div className="tile">U</div>
                <div className="tile">E</div>
              </div>
              <p>
                <strong>G</strong> is not in the word at all.
              </p>
            </div>
            <ul>
              <li>📅 <strong>Daily</strong>: one word a day, streaks and stats are saved on this device.</li>
              <li>🎯 <strong>Practice</strong>: unlimited random words — great for warming up.</li>
              <li>⌨️ Type on your keyboard or tap the on-screen keys. Press Enter to submit.</li>
              <li>📋 Share your emoji grid with friends — no spoilers, just squares.</li>
            </ul>
            <button className="primary-btn" onClick={() => setShowHelp(false)}>
              Got it — play!
            </button>
          </div>
        </div>
      )}

      {showStats && (
        <div className="modal-backdrop" onClick={() => setShowStats(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Statistics">
            <h2>Your statistics</h2>
            <div className="stat-grid">
              <div>
                <strong>{stats.played}</strong>
                <span>Played</span>
              </div>
              <div>
                <strong>{winPct}%</strong>
                <span>Win rate</span>
              </div>
              <div>
                <strong>{stats.currentStreak}</strong>
                <span>Streak 🔥</span>
              </div>
              <div>
                <strong>{stats.maxStreak}</strong>
                <span>Best streak</span>
              </div>
            </div>
            <h3>Guess distribution</h3>
            {stats.distribution.map((count, i) => (
              <div className="dist-row" key={i}>
                <span>{i + 1}</span>
                <div
                  className="dist-bar"
                  style={{ width: `${Math.max(count > 0 ? 8 : 0, (count / maxDist) * 100)}%` }}
                >
                  {count}
                </div>
              </div>
            ))}
            {stats.played === 0 && <p>Finish your first daily word to start tracking stats.</p>}
            <button className="primary-btn" onClick={() => setShowStats(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
