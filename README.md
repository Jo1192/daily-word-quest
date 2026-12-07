# Daily Word Quest — Reddit Game of the Day (Devpost No 728)

A polished daily word game: guess the **5-letter word of the day in 6 tries**.
Every player worldwide gets the **same word on the same day** (date-seeded),
with a **category hint** (ANIMAL, FOOD, NATURE, OBJECT…) to make it fair and
fun for casual players. Streaks, stats, guess distribution and an emoji
share grid are built in. A **Practice mode** offers unlimited random words
for warm-ups and playtesting.

Built for the [Reddit Game of the Day](https://redditgameofday2026.devpost.com)
hackathon ($35,000 pool; closes **8 Dec 2026 18:00 PST = 9 Dec 2026 09:00 WIB**).

## How it plays

1. Type a 5-letter word (physical keyboard or the on-screen keyboard) and
   press Enter.
2. 🟩 green = right letter, right spot · 🟨 yellow = right letter, wrong
   spot · ⬛ grey = not in the word.
3. The hint chip shows the word's category, e.g. `Hint: ANIMAL`.
4. Win or lose, your result is saved: streak, win rate and guess
   distribution live in the Stats panel (📊). The emoji grid can be copied
   and shared — no spoilers, just squares.
5. A new word arrives at local midnight; a countdown shows the wait.

Duplicate letters are scored Wordle-style: a letter can only be "present"
as many times as it appears in the answer after exact matches.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build + preview:

```bash
npm run build      # runs tsc + vite build -> dist/
npm run preview    # http://localhost:4173
```

Logic tests (no browser needed — simulates full win/lose games, streaks,
duplicate-letter scoring, share text, word-list integrity):

```bash
npm run build      # installs esbuild via vite, used by the test
./node_modules/.bin/esbuild scripts/test-logic.ts --bundle --platform=node \
  --format=esm --outfile=/tmp/test-logic.mjs
node /tmp/test-logic.mjs
```

## Project layout

```
index.html            entry page
src/
  main.tsx            React bootstrap
  App.tsx             board, keyboard, modals, stats, share
  App.css             dark theme, tile flip/bounce animations
  game.ts             daily seed (FNV-1a of local date), scoring,
                      stats (localStorage), countdown, share text
  words.ts            409 validated 5-letter words + category hints
scripts/
  test-logic.ts       Node playtest (see above)
demo/                 screenshots + screen recording (ffmpeg)
```

No backend, no account, no ads, no tracking. State lives in
`localStorage` (`dwq-stats`, `dwq-daily`) on the player's device.

## Deploying to Devvit Web

Devvit Web apps are React + TypeScript apps deployed with the Devvit CLI.
This repo is a plain Vite app, so the adaptation is mechanical:

1. **Install the CLI and log in** (browser step — see "Submission checklist"
   below):
   ```bash
   npm install -g devvit
   devvit login          # Reddit account sign-in (browser)
   ```
2. **Scaffold a Devvit Web app and drop this code in**:
   ```bash
   devvit new --template web daily-word-quest
   # copy src/ (App.tsx, App.css, game.ts, words.ts, main.tsx) into the
   # scaffold's src/client/, keeping its devvit.json + server entry.
   # The game has no server needs: it is 100% client-side.
   ```
3. **Run locally against the Devvit playtest subreddit**:
   ```bash
   devvit playtest <your-playtest-subreddit>
   ```
4. **Upload (do NOT publish yet)**:
   ```bash
   devvit upload
   ```
   This creates the app listing. The contest explicitly says: submit the
   **listing link, NOT "submit for publishing"**.
5. **Post the demo** in a Devvit community (e.g. r/Devvit) with a short
   write-up + the listing link, and use that post link as the demo URL in
   the Devpost submission.
6. **Submit on Devpost** with: app listing link + demo post link +
   description + screenshots/video.

Notes for the Devvit port:
- `localStorage` works inside Devvit Web's iframe the same way; if the
  target subreddit's embed blocks it, the game still plays (stats just
  don't persist) — the code already guards every `localStorage` call.
- The share-copy uses `navigator.clipboard`; inside an iframe it falls
  back to a manual-copy message if the clipboard API is unavailable.
- No server, no secrets, no payments — nothing else to port.

## Submission checklist (what is left)

- [ ] `devvit login` with the Reddit account that will own the app
- [ ] `devvit upload` → copy the **app listing URL**
- [ ] Post the demo in a Devvit community → copy the **post URL**
- [ ] Devpost submission (https://redditgameofday2026.devpost.com):
      listing URL + demo post URL + description + screenshots/video
- [ ] Optional but recommended: get 2–3 playtesters to play the Daily word
      and note feedback (the contest explicitly rewards polish + playtester
      feedback and rejects "AI slop")
- [ ] Deadline: **9 Dec 2026 09:00 WIB** — submit at least a day early.

## Credits

Word bank: 409 common English 5-letter words, hand-curated and
script-validated (all exactly 5 lowercase letters, unique, with a category
hint). Game logic and UI written for this contest; no AI-generated assets.
