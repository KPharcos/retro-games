---
title: 'Letterlock: five-letter word guessing game with daily/random modes, stats and hard mode'
type: 'feature'
created: '2026-12-07'
status: 'done'
baseline_revision: '8a69c3948c4e4a420ac2fc6b1a5f908227e7a17f'
review_loop_iteration: 0
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred: []
---

<intent-contract>

## Intent

**Problem:** The collection has no guess-the-hidden-word game. The user asked for a 5-letter word guessing game as one HTML file with an original name and colours: 6 rows x 5 tiles; typing by keyboard or on-screen keys (Enter submits, Backspace deletes); guesses outside an allowed list of ~500 words rejected with a row shake; correct-spot / wrong-spot / not-in-word colouring with correct duplicate handling (two-pass); on-screen keys showing the best colour earned; a daily mode (word from the date) and a random mode; stats (played, win %, guess distribution). Stretch: hard mode where revealed hints must be used.

**Approach:** Add `letterlock.html` as a turn-based DOM game shaped like `hangman.html`: tiles and key buttons built once at load, one document `click` listener, letters from `e.key`, actions update state and call a read-only `render()` (no canvas, `step`, rAF or timers). Build the hard-mode stretch. Add `tests/test-letterlock.mjs` and list the game everywhere games are listed.

## Boundaries & Constraints

**Always:** one bare `<script>`; top-level `let` state; `reset()` and read-only `render()`; `WORDS`: 450–550 unique lower-case `a-z` 5-letter words, used both as the allowed list and the answer pool; `score(guess, answer)` returns 5 marks `correct`/`present`/`absent` by two passes (exact matches first consume their letters, then remaining letters left to right take `present` while unmatched copies remain); key colour = best mark earned so far (correct > present > absent), unused keys plain; `MAX_GUESSES = 6`; won when a guess equals the answer, lost after 6 misses; daily answer `WORDS[((day * 211) % N + N) % N]` where `day` = whole local calendar days since 2026-01-01 (211 coprime with N, so 365 straight days differ); random answer uniform over `WORDS` minus the previous answer; invalid submit (fewer than 5 letters, not in `WORDS`, hard-mode miss) keeps the typed letters, shakes the row (`Element.animate`, skipped under `prefers-reduced-motion` or when absent) and says why in `#status`; hard mode: every earlier `correct` letter stays in its spot (`2nd letter must be R`) and each letter marked `correct`/`present` in an earlier row appears at least that many times (`Guess must contain S`); hard mode changes only before the first guess of a game (else status `Hard mode changes only before the first guess.`); daily progress saved as JSON `{day, guesses}` under `letterlock-daily` after each daily guess and restored on load / switching to Daily when `day` matches (invalid or junk ignored), so a finished daily stays finished and is never counted twice; stats JSON `{played, wins, dist:[6]}` under `letterlock-stats`, read at load, re-read at game end (another tab) then updated and saved; junk or invalid shape counts as zeros; every storage access in try/catch (blocked storage keeps the in-memory values); leaving an unfinished random game with ≥1 guess (Random again or Daily) counts as a loss (status `Abandoned, counted as a loss.`), leaving the daily does not (it is saved); at game end the stats `<details>` opens and focus moves to `#random`; tiles carry non-colour cues (present tiles round, correct tiles square with a thick border) and each row is `role="img"` with an `aria-label` spelling the letters and marks; `#status` `aria-live="polite"` reports each scored guess with its marks and the end (`Solved in 3!` / `The word was CRANE.`) with played and win %; Enter submits even when focus sits on an on-screen key (native click prevented); Enter with letters typed submits even on a focused control button; Enter with an empty row on a focused control button leaves the button to act; `forced-colors` block and `:focus-visible` outline like Hangman's.

**Never:** no canvas, timers, rAF loop, audio, external assets, emoji; not the original game's name, wording or colours (no green/yellow/grey trio); no separate answer list, share text, streak counters, saved hard-mode setting, midnight rollover while the page stays open, or flip animation beyond a CSS colour transition.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Exact | answer CRANE, guess CRANE | all correct; `Solved in 1!`; stats played+1 wins+1 dist[0]+1 | — |
| Duplicates guess | answer ABBEY, guess BOBBY | B present, O absent, B correct, B absent, Y correct | — |
| Duplicates answer | answer SPEED, guess EERIE | E present, E present, R/I absent, E absent | — |
| Keys best | S present then S correct | S key `correct`; never downgrades | — |
| Short | 4 letters + Enter | `Not enough letters`, shake, row kept | — |
| Unknown | `zzzzz` + Enter | `Not in word list`, shake, row kept | — |
| Backspace | `CRA` + Backspace | `CR` | empty row: no-op |
| Sixth letter | 5 typed, press a letter | ignored | — |
| Loss | 6 wrong guesses | `The word was …`; stats played+1, wins unchanged | — |
| After end | letters, Enter, Backspace | ignored | — |
| Hard green | hard, row 1 marks R correct at 2, guess without R at 2 | `2nd letter must be R`, shake | — |
| Hard yellow | hard, S present earlier, guess without S | `Guess must contain S` | — |
| Hard toggle | after 1 guess mid-game | refused with status | — |
| Daily restore | daily with 2 saved guesses for today, reload | same 2 rows scored, typing continues on row 3 | junk/other day → fresh daily |
| Daily done | finished daily, reload | board finished, stats not re-counted, input ignored | — |
| Abandon | random game, 1 guess, click Random | loss counted, new answer | 0 guesses: not counted |
| Keys | `e.key` `a`/`A`, `e.repeat` letter, Ctrl/Meta letter, digits | letters type (upper case); repeats of letters type; Ctrl/Meta/non-letters ignored | — |
| Storage | getItem throws / junk JSON / setItem throws | zeros at load; play continues | caught |

</intent-contract>

## Code Map

- `hangman.html` -- golden shape: header `.box`es, `.buttons` with `aria-pressed`, element-taking `setText`/`setAttr`/`setHidden`/`setClass` diffing in `render()`, document `click` routing by element identity then `t?.id`, `onKey` guards (Ctrl/Meta, `e.target?.tagName`), storage try/catch read at load and re-read at end, focus moves after end, palette (`#1b2230`, `#2a3346`, `#3a4560`, `#ffcf5c`, `#9fd8e8`, `#ff9e7a`, `#a9b4c8`), forced-colors block. Copy style.
- `tests/test-hangman.mjs:8-81` -- markup asserts and `makeDoc()` stub (persistent element per id asserting the id is in the markup, `createElement`/`appendChild`, `focus`, write counter) plus queued `Math.random` and `memStorage`; reuse, adding `animate` (counted) and `open` property.
- `tests/harness.mjs` -- `load(file, globals)`; pass `document`, `Math`, `Date`, `localStorage`.
- `CLAUDE.md` -- count twenty → twenty-one, game list, test list, test command, Stack DOM line, turn-based DOM examples, no-points-score note (Letterlock keeps stats); insert after Lanehop.
- `README.md` -- table (~17), play links (~30), clone list (~32), add `### Letterlock controls` after Lanehop's (~175-183), test command (~321).
- `docs/CODEBASE_MAP.md` -- count/summary (~15), diagram nodes (~30, ~53), tree (~155, ~177, specs ~202), module section after `### lanehop.html` (~397-412), tests heading (~568) and a test note after Lanehop's (~621), sequence notes (~683), DOM-games bullet (~710), setText bullet (~711), saved-best bullet (~712), id-check gotcha (~725), navigation (~766) and test command (~776).
- `.github/workflows/test.yml` -- globs `tests/test-*.mjs`; no change.

## Tasks & Acceptance

**Execution:**
- `letterlock.html` -- create the game per Intent/Boundaries: header `h1` Letterlock, boxes Mode (`Daily #n` / `Random`), Played, Win %; buttons `#daily`, `#random` (both `aria-pressed` by mode), `#hard` (`aria-pressed`); `#board` of 6 rows x 5 `.tile`s; `#keys` three QWERTY rows plus `Enter` and `Back` keys; `<details id="stats">` with played, win %, wins and 6 distribution bars (this game's row highlighted); `#status`; `#help` line. Pure helpers `score`, `hardMiss`, `dailyIndex` separate from the shell `reset()`, `typeLetter`, `erase`, `submit`, `setMode`, `onKey`.
- `tests/test-letterlock.mjs` -- assert markup (one script, banned APIs and colours, ids, aria-live, forced-colors), word list rules, `score` on the duplicate rows and random fuzz against a reference count check, every I/O matrix row through clicks and `keydown`, daily index distinctness over 365 days, storage persistence and failures, render writes only on change.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- list Letterlock in its alphabetical place everywhere games are listed.

**Acceptance Criteria:**
- Given the page opens, when it loads, then today's daily board, 26 letter keys plus Enter and Back, and saved stats are shown.
- Given a finished game, when it ends, then the stats panel opens with played, win % and the distribution with this game's bar marked.
- Given `node tests/test-letterlock.mjs`, when run with the other tests, then all pass.

## Spec Change Log

## Review Triage Log

### 2026-12-07 — Review pass
- verdicts: 37 findings — high 0, medium 2, low 33, false 2, maybe-false 0
- findings:
  - `[medium]` `[patch]` (blind) common words (about, which, there, their, after, first, …) missing from `WORDS`, so everyday guesses get "Not in word list" — verified 33 missing; the words were added and rarer ones dropped to stay inside 450–550.
  - `[low]` `[patch]` (blind) the same invalid-submit message twice leaves `#status` unchanged, so `aria-live` stays silent on the retry — the repeated note now differs by a trailing period; tested.
  - `[low]` `[reject]` (blind) typed letters aren't announced — screen readers echo typed keys and pressed buttons themselves; per-keystroke announcements would be new content.
  - `[low]` `[reject]` (blind) daily word predictable from the page source and the cycle repeats after N days — any client-side daily keeps its answer in the source; the cycle length is the list size the intent asked for.
  - `[low]` `[reject]` (blind) a clock before 2026-01-01 shows `Daily #0` or negative — needs a wrong device clock; the word pick still works; a clamp adds a guard.
  - `[low]` `[patch]` (blind) write-failure stats pin at stored + 1 without a `shortcut:` marker — `shortcut:` comment added in `settle()` and a map gotcha line.
  - `[low]` `[patch]` (blind) a reload drops an unfinished random game uncounted, undocumented — map gotcha now states it.
  - `[low]` `[reject]` (blind) hard mode isn't saved, so a reload lets a daily finish in normal mode — the spec's Never excludes a saved hard-mode setting; hard mode carries no separate stats.
  - `[low]` `[patch]` (blind) the original-colours test regex scans `WORDS` too — word check restricted to the `<style>` block.
  - `[low]` `[patch]` (blind) map tree says the spec is `in-progress` and file totals say 70 — now `done` and 73.
  - `[low]` `[reject]` (blind) spec untracked and names `setMode` where the code has `newGame` — the spec is committed at finalize; the fix edits this build's spec.
  - `[low]` `[reject]` (blind) absent tiles have no shape cue against typed tiles — only the current row holds typed tiles, so position tells them apart; each row's `aria-label` spells the marks.
  - `[low]` `[patch]` (blind) the exact word count is hard-coded in README and map — kept in step with the new list.
  - `[low]` `[reject]` (blind) the stats panel stays open into the next game — harmless; the player can close it.
  - `[low]` `[reject]` (intent) the shake is checked as an `animate()` call, not seen moving — repo-wide stub-DOM tests; the implementer's headless Firefox screenshots covered the look.
  - `[low]` `[reject]` (intent) colours checked only by source regex — same reason.
  - `[low]` `[reject]` (intent) key colours checked as class strings — same reason.
  - `[medium]` `[patch]` (intent) common words rejected under the one-list reading — same root as the blind word-list row; same fix.
  - `[false]` `[reject]` (intent) duplicate-letter scoring — the auditor found test and intent aligned (5000-pair fuzz against a reference); no divergence.
  - `[low]` `[reject]` (intent) the daily is per local date, so time zones differ, and two tabs can double count — local date is a defensible reading of "picked from date"; two tabs are a documented gotcha.
  - `[low]` `[reject]` (intent) one stats set for both modes and the abandon-as-loss rule are spec choices — both readings sit inside the intent; the abandon rule follows Hangman's skip rule.
  - `[low]` `[reject]` (intent) hard mode is the lenient reading — "revealed hints must be used" means green and yellow hints; absent letters are not hints.
  - `[low]` `[reject]` (intent) taps tested as synthetic clicks only — node suite can't drive touch; a click is what a tap delivers.
  - `[false]` `[reject]` (intent) tests trace to the spec, not the intent — the spec carries the intent verbatim plus design choices; not a defect.
  - `[low]` `[patch]` (verification-gap) DST test passes in UTC CI even with `Math.floor` — test pins `TZ=Europe/Budapest`.
  - `[low]` `[patch]` (verification-gap) Enter on a focused letter key with an empty row untested — asserted.
  - `[low]` `[patch]` (verification-gap) keys' `aria-disabled` never asserted `false` — asserted at load and after a new game.
  - `[low]` `[patch]` (verification-gap) non-integer stored stats untested — added to the storage-failure list.
  - `[low]` `[reject]` (verification-gap) two tabs can count one daily twice — needs two tabs on the same unfinished daily; a cross-tab re-read adds branches; already a map gotcha.
  - `[low]` `[reject]` (edge-case) a stale tab (two tabs, or open over midnight) overwrites today's saved daily — same two-tab root plus the spec's excluded midnight rollover; fix needs guards.
  - `[low]` `[patch]` (edge-case) write-failure stats stop rising — same root as the blind shortcut row; same fix.
  - `[low]` `[patch]` (edge-case) reload dodges the abandon rule — same root as the blind reload row; same fix.
  - `[low]` `[reject]` (edge-case) Space on a mouse-focused on-screen key clicks it again — Space activating the focused key is the keyboard-accessible behaviour; Space has no game meaning.
  - `[low]` `[patch]` (edge-case) Alt+letter shortcuts are typed and blocked — `onKey` returns on `altKey`; tested.
  - `[low]` `[patch]` (edge-case) repeated invalid note not re-announced — same root as the blind row; same fix.
  - `[low]` `[reject]` (edge-case) a clock before 2026-01-01 shows `Daily #0` or negative — same as the blind clock row: needs a wrong device clock; a clamp adds a guard.
  - `[low]` `[reject]` (edge-case) the spec names `setMode`, the code `newGame` — the fix edits this build's spec.

## Design Notes

Two-pass golden example:
```js
const marks = Array(5).fill('absent'), left = {};
for (let i = 0; i < 5; i++) if (g[i] === a[i]) marks[i] = 'correct'; else left[a[i]] = (left[a[i]] || 0) + 1;
for (let i = 0; i < 5; i++) if (marks[i] !== 'correct' && left[g[i]] > 0) { marks[i] = 'present'; left[g[i]]--; }
```
Daily progress is saved so a reload can't replay the daily for extra stats; abandoning a random game counts as a loss for the same reason (Hangman's skip rule).

## Verification

**Commands:**
- `node tests/test-letterlock.mjs` -- expected: exit 0
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: exit 0

**Manual checks (if no CLI):**
- Open `letterlock.html` in headless Chrome, screenshot a mid-game board: colours, round present tiles, key colours.

## Auto Run Result

Status: done

**Summary:** Added Letterlock, an original five-letter word guessing game in one HTML file: 6x5 board, physical and on-screen QWERTY input, a 550-word list used for both guesses and answers, two-pass scoring, best-mark key colours, a row shake on any refused submit, daily (local date, progress saved) and random modes, saved stats (played, win %, wins, guess distribution) and the hard-mode stretch.

**Files changed:**
- `letterlock.html` -- the game.
- `tests/test-letterlock.mjs` -- markup, word list, scoring fuzz, every I/O matrix row, storage, DST and render-on-change checks.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- Letterlock listed in its alphabetical place; README controls section; map module section, test note and gotchas.

**Review findings:** 37 findings. Patched 17 rows in 11 entries (medium 1 entry: the missing common words; low 10 entries: repeated-note announcement, `shortcut:` comment, Alt chords, reload gotcha, colour-test scope, map status and totals, word-count wording, DST time zone pin, Enter on a focused key with an empty row, key `aria-disabled` false, non-integer stats). Deferred: none. Rejected 20 rows, each with its reason in the triage log above (typed-letter announcements, predictable daily, pre-2026 clock (twice), unsaved hard mode, `setMode` naming in the spec (twice), absent-tile shape, open stats panel, stub-DOM surface notes, local-date daily, combined stats and abandon rule, lenient hard mode, synthetic taps, spec traceability, two-tab daily double count and stale-tab overwrite, Space on a focused key, duplicate scoring alignment).

**Follow-up review recommendation:** false -- first pass patched 0 high and 1 medium entry.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 21 pass; `TZ=UTC node tests/test-letterlock.mjs` -- pass. The implementer ran mutation checks (single-pass scoring, key downgrade, Enter rule, daily restore, abandon rule, `Math.floor` day, no Alt guard, unchanged repeated note) and each was caught; headless Firefox screenshots of a mid-game board and a finished game with stats open looked right.

**Residual risks:** two tabs on the same unfinished daily can count it twice; a tab left open past midnight keeps yesterday's daily; a reload drops an unfinished random game uncounted; only headless Firefox was looked at (no Chrome, Safari, phone touch or screen reader run); the 16 words dropped to make room are now refused as guesses.
