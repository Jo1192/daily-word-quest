import { WORDS, VALID_GUESSES, type WordEntry } from './words'

export const WORD_LEN = 5
export const MAX_GUESSES = 6

export type LetterState = 'correct' | 'present' | 'absent' | 'empty' | 'typing'

/** Day key in the player's local timezone, e.g. "2026-12-04". */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Deterministic 32-bit hash of a string (FNV-1a). */
function fnv1a(str: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** The word of the day: same date -> same word for every player. */
export function wordForDay(date: Date = new Date()): WordEntry {
  const idx = fnv1a(dayKey(date)) % WORDS.length
  return WORDS[idx]
}

/** A random word for Practice mode (not the daily word). */
export function randomWord(exclude: string): WordEntry {
  let w: WordEntry
  do {
    w = WORDS[Math.floor(Math.random() * WORDS.length)]
  } while (w.word === exclude)
  return w
}

export function isValidGuess(guess: string): boolean {
  return guess.length === WORD_LEN && VALID_GUESSES.has(guess)
}

/**
 * Score one guess against the answer, Wordle-style, with correct
 * duplicate-letter handling (a letter can only be "present" as many
 * times as it appears in the answer, after "correct" matches).
 */
export function evaluateGuess(guess: string, answer: string): LetterState[] {
  const result: LetterState[] = Array(WORD_LEN).fill('absent')
  const remaining = new Map<string, number>()
  for (let i = 0; i < WORD_LEN; i++) {
    if (guess[i] === answer[i]) {
      result[i] = 'correct'
    } else {
      remaining.set(answer[i], (remaining.get(answer[i]) ?? 0) + 1)
    }
  }
  for (let i = 0; i < WORD_LEN; i++) {
    if (result[i] === 'correct') continue
    const count = remaining.get(guess[i]) ?? 0
    if (count > 0) {
      result[i] = 'present'
      remaining.set(guess[i], count - 1)
    }
  }
  return result
}

export interface Stats {
  played: number
  wins: number
  currentStreak: number
  maxStreak: number
  /** guess distribution: index 0 = won in 1 guess ... index 5 = won in 6 */
  distribution: number[]
  lastPlayedDay: string | null
  lastWonDay: string | null
}

export const EMPTY_STATS: Stats = {
  played: 0,
  wins: 0,
  currentStreak: 0,
  maxStreak: 0,
  distribution: [0, 0, 0, 0, 0, 0],
  lastPlayedDay: null,
  lastWonDay: null,
}

export function loadStats(): Stats {
  try {
    const raw = localStorage.getItem('dwq-stats')
    if (!raw) return { ...EMPTY_STATS, distribution: [...EMPTY_STATS.distribution] }
    const parsed = JSON.parse(raw) as Partial<Stats>
    return {
      ...EMPTY_STATS,
      ...parsed,
      distribution: Array.isArray(parsed.distribution)
        ? [...parsed.distribution, 0, 0, 0, 0, 0, 0].slice(0, 6)
        : [...EMPTY_STATS.distribution],
    }
  } catch {
    return { ...EMPTY_STATS, distribution: [...EMPTY_STATS.distribution] }
  }
}

export function saveStats(s: Stats): void {
  try {
    localStorage.setItem('dwq-stats', JSON.stringify(s))
  } catch {
    /* storage unavailable (private mode) — game still works */
  }
}

/** Apply one finished daily game to the stats. Returns the new stats. */
export function recordGame(
  prev: Stats,
  day: string,
  won: boolean,
  guessCount: number,
): Stats {
  if (prev.lastPlayedDay === day) return prev // already recorded today
  const next: Stats = {
    ...prev,
    played: prev.played + 1,
    distribution: [...prev.distribution],
    lastPlayedDay: day,
  }
  if (won) {
    next.wins += 1
    next.distribution[guessCount - 1] += 1
    const yesterday = dayKey(new Date(new Date(day + 'T12:00:00').getTime() - 86400000))
    next.currentStreak = prev.lastWonDay === yesterday ? prev.currentStreak + 1 : 1
    next.maxStreak = Math.max(next.maxStreak, next.currentStreak)
    next.lastWonDay = day
  } else {
    next.currentStreak = 0
  }
  return next
}

/** Seconds until local midnight (next daily word). */
export function secondsToMidnight(now: Date = new Date()): number {
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000))
}

export function formatCountdown(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}

/** Emoji share grid for a finished game, e.g. for Reddit/X. */
export function shareText(
  day: string,
  guesses: string[],
  answer: string,
  won: boolean,
  mode: 'daily' | 'practice',
): string {
  const dayNum = Math.floor(
    (new Date(day + 'T12:00:00').getTime() - new Date('2026-12-04T12:00:00').getTime()) / 86400000,
  ) + 1
  const rows = guesses
    .map((g) =>
      evaluateGuess(g, answer)
        .map((s) => (s === 'correct' ? '🟩' : s === 'present' ? '🟨' : '⬛'))
        .join(''),
    )
    .join('\n')
  const score = won ? `${guesses.length}/6` : 'X/6'
  const label = mode === 'daily' ? `Daily Word Quest #${dayNum}` : 'Daily Word Quest (practice)'
  return `${label}  ${score}\n\n${rows}\n\nPlay free: daily word, new every day.`
}
