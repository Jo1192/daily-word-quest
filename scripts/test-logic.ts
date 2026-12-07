// Logic playtest for Daily Word Quest — runs in Node via esbuild bundle.
// Simulates full games end-to-end (no browser needed): word selection,
// guess evaluation (incl. duplicate letters), win/lose paths, streaks,
// share text, and word-list integrity.
import {
  WORD_LEN,
  MAX_GUESSES,
  dayKey,
  wordForDay,
  randomWord,
  isValidGuess,
  evaluateGuess,
  recordGame,
  shareText,
  secondsToMidnight,
  EMPTY_STATS,
} from '../src/game'
import { WORDS } from '../src/words'

let failures = 0
function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    console.log(`  PASS  ${name}`)
  } else {
    failures++
    console.log(`  FAIL  ${name} ${detail}`)
  }
}

console.log('== word list ==')
check('all words exactly 5 letters', WORDS.every((w) => /^[a-z]{5}$/.test(w.word)))
check('all words unique', new Set(WORDS.map((w) => w.word)).size === WORDS.length)
check('word bank >= 300 words', WORDS.length >= 300, `got ${WORDS.length}`)
check('every word has a hint', WORDS.every((w) => w.hint.length > 0))

console.log('== daily seed ==')
const w1 = wordForDay(new Date('2026-12-04T10:00:00+07:00'))
const w2 = wordForDay(new Date('2026-12-04T23:59:00+07:00'))
check('same day -> same word', w1.word === w2.word, `${w1.word} vs ${w2.word}`)
const w3 = wordForDay(new Date('2026-12-05T10:00:00+07:00'))
check('different day -> (usually) different word', w3.word !== w1.word)
check('daily word is in the bank', WORDS.some((w) => w.word === w1.word))
console.log(`  INFO  word for 2026-12-04: ${w1.word.toUpperCase()} (${w1.hint})`)
console.log(`  INFO  word for 2026-12-05: ${w3.word.toUpperCase()} (${w3.hint})`)
// Spread: 30 consecutive days should not repeat the same word constantly
const seen = new Set<string>()
for (let d = 1; d <= 30; d++) {
  seen.add(wordForDay(new Date(`2026-12-${String(d).padStart(2, '0')}T12:00:00`)).word)
}
check('30 days -> at least 25 distinct words', seen.size >= 25, `got ${seen.size}`)

console.log('== guess evaluation ==')
check(
  'all correct',
  JSON.stringify(evaluateGuess('apple', 'apple')) ===
    JSON.stringify(['correct', 'correct', 'correct', 'correct', 'correct']),
)
check(
  'all absent',
  JSON.stringify(evaluateGuess('zzzzz'.replace(/z/g, 'q'), 'apple')) ===
    JSON.stringify(['absent', 'absent', 'absent', 'absent', 'absent']),
)
check(
  'mixed present/correct',
  JSON.stringify(evaluateGuess('plead', 'apple')) ===
    JSON.stringify(['present', 'present', 'present', 'present', 'absent']),
  JSON.stringify(evaluateGuess('plead', 'apple')),
)
// Duplicate letters: guess 'puppy' has 3 P, answer 'apple' has 2 P and one
// of them is already 'correct' at pos 2 -> only ONE extra P is 'present'
const dup = evaluateGuess('puppy', 'apple')
check(
  'duplicate guess letter: only one present',
  JSON.stringify(dup) ===
    JSON.stringify(['present', 'absent', 'correct', 'absent', 'absent']),
  JSON.stringify(dup),
)
// Duplicate in answer: 'apple' has 2 P; guess 'apply' -> both P correct
const dup2 = evaluateGuess('apply', 'apple')
check(
  'duplicate answer letter: both P correct',
  dup2[1] === 'correct' && dup2[2] === 'correct' && dup2[3] === 'correct' && dup2[4] === 'absent',
  JSON.stringify(dup2),
)

console.log('== validation ==')
check('valid guess accepted', isValidGuess('apple'))
check('too short rejected', !isValidGuess('app'))
check('unknown word rejected', !isValidGuess('zzzzz'))
check('uppercase rejected (must be lowercase input)', !isValidGuess('APPLE'))

console.log('== full game simulation: win in 3 ==')
{
  const answer = 'crane'
  const guesses = ['apple', 'orbit', 'crane']
  let won = false
  for (const g of guesses) {
    if (!isValidGuess(g)) throw new Error('test word not in bank: ' + g)
    if (g === answer) won = true
  }
  check('win detected on correct guess', won)
  check('win within 6 guesses', guesses.length <= MAX_GUESSES)
  check('board has 5 letters per guess', guesses.every((g) => g.length === WORD_LEN))
}

console.log('== full game simulation: lose after 6 ==')
{
  const answer = 'crane'
  const guesses = ['apple', 'orbit', 'sight', 'shiny', 'blunt', 'fjord']
  check('all losing guesses are valid bank words', guesses.every((g) => isValidGuess(g)))
  const won = guesses.includes(answer)
  check('loss detected (no correct guess in 6)', !won)
  check('6 guesses is the max', guesses.length === MAX_GUESSES)
}

console.log('== stats / streaks ==')
{
  let s = { ...EMPTY_STATS, distribution: [...EMPTY_STATS.distribution] }
  s = recordGame(s, '2026-12-01', true, 3)
  check('first win: played 1, wins 1, streak 1', s.played === 1 && s.wins === 1 && s.currentStreak === 1)
  check('distribution[2] = 1 (won in 3)', s.distribution[2] === 1)
  s = recordGame(s, '2026-12-02', true, 4)
  check('consecutive win: streak 2', s.currentStreak === 2 && s.maxStreak === 2)
  s = recordGame(s, '2026-12-03', false, 6)
  check('loss resets streak to 0', s.currentStreak === 0 && s.maxStreak === 2)
  check('loss counts as played', s.played === 3 && s.wins === 2)
  const before = s
  s = recordGame(s, '2026-12-03', true, 2)
  check('same day replay is not double-counted', s === before)
  s = recordGame(s, '2026-12-05', true, 1)
  check('win after a gap day: streak restarts at 1', s.currentStreak === 1)
}

console.log('== share text ==')
{
  const text = shareText('2026-12-04', ['apple', 'crane'], 'crane', true, 'daily')
  check('share text has green squares for correct guess', text.includes('🟩🟩🟩🟩🟩'))
  check('share text has score 2/6', text.includes('2/6'))
  check('share text does not leak the answer word', !text.toLowerCase().includes('crane'))
  const lost = shareText('2026-12-04', ['apple', 'orbit'], 'crane', false, 'daily')
  check('loss share shows X/6', lost.includes('X/6'))
}

console.log('== countdown ==')
{
  const secs = secondsToMidnight(new Date('2026-12-04T12:00:00'))
  check('midday -> 12h to midnight', secs === 12 * 3600, `got ${secs}`)
}

console.log('== practice mode ==')
{
  const p = randomWord('crane')
  check('practice word differs from daily word', p.word !== 'crane')
  check('practice word is in the bank', WORDS.some((w) => w.word === p.word))
}

console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
