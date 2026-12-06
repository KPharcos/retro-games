---
title: 'Hangman: letter-guessing word game with categories, SVG figure, streak and Hungarian mode'
type: 'feature'
created: '2026-12-06'
status: 'done'
baseline_revision: 'dae42ee5aa53eaef3d6c4ca32b068dc251d79d4c'
review_loop_iteration: 0
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      CLAUDE.md's streak note says hangman-streak resets on a loss but leaves out the skip rule (Next word or the language toggle after a guess counts as a loss).
    evidence: |-
      README and the codebase map both state the skip rule; CLAUDE.md line 25 only says "reset to 0 on a loss". Agent-context file, so deferred by rule.
    location: >-
      CLAUDE.md shared-shape saved-best bullet
    severity: low
  - summary: >-
      CLAUDE.md's onKey bullet still names only Wordfall as a game that reads typed letters from e.key; Hangman does too.
    evidence: |-
      hangman.html onKey reads letters from e.key with /^\p{L}$/u and keeps Enter on e.code; the diff updated the click-listener bullet but not this one. Agent-context file, so deferred by rule.
    location: >-
      CLAUDE.md shared-shape onKey bullet
    severity: low
---

<intent-contract>

## Intent

**Problem:** The collection has no letter-guessing word game. The user asked for Hangman as one HTML file: 150 English words in three categories (animals, food, countries) with the category shown as a hint; an on-screen A-Z keyboard plus physical keyboard; used letters disabled and coloured right/wrong; 6 wrong guesses allowed with a stick figure drawn part by part in SVG; a win/lose screen that reveals the word; a streak counter in `localStorage`. Stretch: a Hungarian mode with the accented letters á é í ó ö ő ú ü ű.

**Approach:** Add `hangman.html` (Hangman is a folk game, not a product, so the plain name is kept like `snake.html`) as a turn-based DOM game shaped like `crossline.html`: letter `<button>`s built once at load, one document `click` listener, keys read from `e.key` like Wordfall's typing, actions update state and call `render()` directly (no canvas, no `step`, no rAF). Build the Hungarian stretch. Add `tests/test-hangman.mjs` and list the game in the docs.

## Boundaries & Constraints

**Always:** one bare `<script>`; top-level `let` state; `reset()` (new word) and read-only `render()`; word lists per language `{ Animals: [...], Food: [...], Countries: [...] }`, exactly 50 unique single words per category in each language (150 per language), letters only, length ≥ 3, every word made only of that language's alphabet; EN alphabet A-Z, HU alphabet the 26 plus Á É Í Ó Ö Ő Ú Ü Ű (35, accented letters are separate guesses from their base letters; digraphs like SZ are just two letters); matching is on upper case (`toUpperCase()`); a new word is drawn uniformly from the current language's 150 and differs from the previous word; `MAX_WRONG = 6`; a guessed letter is counted once and can't be guessed again; the round is won when every letter of the word is guessed, lost on the 6th wrong letter; the SVG shows the gallows always and one more figure part per wrong guess in this order: head, body, left arm, right arm, left leg, right leg; the 35 letter buttons are created once (HU order), the 9 accented ones `hidden` in EN mode; a used letter gets class `right` or `wrong`, `aria-disabled="true"` and an accessible name like `A, in the word` / `A, not in the word`; wrong letters are also struck through so colour isn't the only cue; once the round ends every letter is `aria-disabled` and further guesses are ignored; a result panel shows `You win!` or `Out of guesses`, the word, the streak and a Next word button; on a loss the word row reveals the missing letters with a distinct class; `#status` is `aria-live="polite"` and reports each guess (`Yes, 2 × A.` / `No E. 4 wrong guesses left.`), the win and the loss with the word; streak: `localStorage` key `hangman-streak`, top-level `streak` read at load, re-read at round end (another tab may have changed it), +1 on a win, 0 on a loss, saved; every storage access in try/catch (blocked, missing or junk storage gives 0); starting a new word (Next word button, language toggle) while a round is unfinished **and** at least one guess has been made counts as a loss for the streak (no free skips); language toggle `#lang` "Hungarian" with `aria-pressed`, switching starts a new word in that language at once; focus-visible outline and a `forced-colors` block like Crossline's.

**Never:** no canvas, timers, rAF, audio, external assets, emoji; no difficulty options, hints beyond the category, best-streak record, saved language or saved in-progress round; no Enter/key shortcut that also fires when a focused button handles the same Enter.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Right guess | word ZEBRA, press A (button or key `a`) | A shown in word row; A button `right`, disabled; wrong 0 | — |
| Repeat letters | word GOOSE, press O | both O shown; status `Yes, 2 × O.` | — |
| Wrong guess | word ZEBRA, press Q | Q `wrong`, struck; wrong 1; SVG head visible only | — |
| Repeat guess | A again | ignored: no state change, no status write | — |
| Win | last missing letter guessed | `You win!`, word, streak+1 saved; letters all disabled | — |
| Lose | 6th wrong letter | full figure; `Out of guesses`; word revealed with missing letters marked; streak 0 saved | — |
| After end | any letter key/click | ignored | — |
| Next word | button, or Enter when the target isn't a button, after the end | new word, category shown, wrong 0, all letters enabled | Enter mid-round: no effect |
| Skip | Next word / toggle mid-round, ≥1 guess | streak 0 saved, new word | 0 guesses: streak kept |
| Keys | `e.key` letter in current alphabet, any case | guessed | Ctrl/Meta/Alt, `e.repeat`, non-letters, `á` in EN mode ignored |
| Hungarian | toggle on | 35 letters visible, HU word, HU category | `ő`/`Ő` key guesses Ő |
| Storage | getItem throws / `'junk'` / setItem throws | streak 0 at load; play continues | caught |

</intent-contract>

## Code Map

- `crossline.html` -- golden shape: header `.box`es, `.buttons`, created button grid (`cellEls`), `setText`/`setAttr` diffing in `render()`, document `click` routing by element identity then `t?.id`, `onKey` repeat/modifier guards and held Enter/Space `preventDefault`, `aria-pressed` toggle style, forced-colors block, palette (`#1b2230`, `#2a3346`, `#ffcf5c`, `#9fd8e8`, `#ff9e7a`). Copy style.
- `wordfall.html:87-118,167-178` -- `localStorage` try/catch read at load and re-read at game end; letters from `e.key` with `/^\p{L}$/u`, `plain` modifier check, `e.repeat`.
- `tests/harness.mjs` -- `load(file, globals)`; pass `document`, `Math` stub and `localStorage` stub via `globals`.
- `tests/test-crossline.mjs:31-75` -- `makeDoc()` stub (persistent element per id, asserts each id is in the markup, `createElement`/`appendChild`, attribute and text write counters) and queued `Math.random` stub; reuse, adding `hidden` as a property.
- `tests/test-wordfall.mjs:362-391` -- `memStorage` and throwing/junk storage stubs; reuse the pattern.
- `CLAUDE.md` -- count nineteen → twenty, game list, test file list, test command, DOM-grid stack line, turn-based DOM examples, no-points-score note (Hangman keeps a streak, not a best); insert after Glowgrid.
- `README.md` -- game table (~15), play links (~29), clone list (~31), `### Glowgrid controls` section (~142-156) → add `### Hangman controls` after it, test command (~304).
- `docs/CODEBASE_MAP.md` -- count (~15), diagram nodes (~28, ~50), tree (~148, ~169, specs ~193), module section after `### glowgrid.html` (~357), tests heading (~544) and notes (~593), DOM-games bullet (~684), gotchas (~708), navigation (~737) and test command (~748); insert after Glowgrid.
- `.github/workflows/test.yml` -- globs `tests/test-*.mjs`; no change.

## Tasks & Acceptance

**Execution:**
- `hangman.html` -- create the game per Intent/Boundaries: header boxes Category, Wrong (`n/6`), Streak; buttons `#lang` "Hungarian" (`aria-pressed`) and `#next` "Next word"; `<svg id="figure" role="img">` with gallows lines and parts `#head #torso #arm-left #arm-right #leg-left #leg-right` (visibility set from wrong count, `aria-label` "n of 6 parts drawn"); `#word` row; `#keys` letter grid; `#result` panel (`hidden` mid-round) with `#verdict` and the reveal; `#status`; help line `#help` "Click / tap / type a letter to guess · Enter: next word when the round is over". Pure helpers (`wrongCount`, `won`) separate from the shell `reset()`, `guess(letter)`, `nextWord()`, `onKey` -- the user's requested game.
- `tests/test-hangman.mjs` -- assert markup (one script, banned APIs, ids, aria-live, forced-colors, SVG part order), word lists (3 × 50 per language, unique, single word, alphabet-valid, at least one of each accented letter across the HU list), every I/O matrix row through clicks and `keydown`, streak persistence across loads and storage failures, render writes only on change -- rules need a self-check.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- list Hangman in its alphabetical place everywhere games are listed, as the project rule requires.

**Acceptance Criteria:**
- Given the page opens, when it loads, then a category, a row of blanks, the empty gallows, 26 letter buttons and the saved streak are shown.
- Given Hungarian mode, when the player types the accented letters on a Hungarian layout, then they are guessed as separate letters and shown in the word.
- Given `node tests/test-hangman.mjs`, when run with the other tests, then all pass.

## Spec Change Log

## Review Triage Log

### 2026-12-06 — Review pass
- verdicts: 32 findings — high 0, medium 2, low 26, false 3, maybe-false 1
- findings:
  - `[low]` `[patch]` (blind) spec absent from the diff and the map tree says `status: in-progress` — the spec is kept out of the diff by design (claims file for the edge-case layer); the map tree line was stale and now reads `status: done`.
  - `[low]` `[patch]` (blind) map `total_files: 67` and "the 67 tracked project files" stale after adding 3 files — now 70, and the line says total_tokens carries over, not recomputed.
  - `[medium]` `[patch]` (blind) clicking #again hides it via render(), dropping focus to body so Tab restarts at the page top — #next/#again click now focuses #next after nextWord(); tested.
  - `[low]` `[patch]` (blind) Hungarian words, category and keys tagged lang="en" — render() sets `lang` on #category, #word, #keys; tested both ways.
  - `[low]` `[patch]` (blind) 13-letter HU words wrap mid-word on a 375px phone (≈415px vs ≈352px) — #word font min(24px, 5vw), gap 4px; source regex pins it.
  - `[low]` `[patch]` (blind) prevented() never asserted — counts now asserted for held Space/Enter, a letter, and Tab/'1'/plain Enter/Ctrl+e.
  - `[low]` `[patch]` (blind) #word aria-label untested — asserted mid-round and after the loss.
  - `[low]` `[patch]` (blind) loss #status omits the streak, unlike the win note and CLAUDE.md's game-over rule — loss note ends "Streak 0."; test updated.
  - `[low]` `[reject]` (blind) never-guessed keys don't look locked after the round — the result panel and verdict show the round is over; Crossline doesn't dim either; new styling.
  - `[low]` `[patch]` (blind) two visible "Next word" buttons at round end — render() hides #next while over; tested.
  - `[low]` `[defer]` (blind) CLAUDE.md streak note omits the skip rule — fix edits an agent-context file.
  - `[low]` `[defer]` (blind) CLAUDE.md onKey bullet names only Wordfall as an e.key reader — fix edits an agent-context file.
  - `[low]` `[patch]` (blind) README controls table rows for Next word / Hungarian don't mention the skip penalty — both rows now say "(after a guess mid-round, counts as a loss)".
  - `[low]` `[patch]` (edge-case) storage loop's `undefined` hits game()'s default memStorage, so the no-storage path never runs — loop uses `null` now.
  - `[maybe-false]` `[reject]` (edge-case) decomposed (NFD) accented e.key would fail /^\p{L}$/u — browsers deliver composed key values; would need a layout or IME that emits NFD to settle; if true only low.
  - `[low]` `[reject]` (edge-case) stored streak above MAX_SAFE_INTEGER goes imprecise — reachable only by hand-editing storage; a guard adds a branch.
  - `[medium]` `[patch]` (edge-case) focus drops to body when #again hides — same root as the blind focus row; same fix.
  - `[low]` `[patch]` (edge-case) map claims "missing" storage is covered — same root as the null-storage row; map wording now says null storage.
  - `[low]` `[patch]` (verification-gap) preventDefault unasserted — same as the blind row; same fix.
  - `[low]` `[patch]` (verification-gap) spare slots after a shorter word unchecked — asserts `___` after GOOSE → CAT.
  - `[low]` `[patch]` (verification-gap) #word aria-label unasserted — same as the blind row; same fix.
  - `[low]` `[patch]` (verification-gap) focus to #again only checked on a win — loss now asserts focus on #again.
  - `[low]` `[patch]` (verification-gap) HU category name in the new-word status unasserted (filed defer) — a one-line assertion, so patched: `Skipped, streak reset. New word: Állatok, 5 letters.`.
  - `[low]` `[reject]` (intent) colours never checked in a browser — repo-wide stub-DOM approach; implementer's headless Chrome screenshots showed the colours, struck letters and figure.
  - `[low]` `[reject]` (intent) used keys use aria-disabled, not `disabled`, so stay in Tab order — Crossline's pattern; native disabled would drop focus from the key just pressed; guess() ignores them.
  - `[low]` `[reject]` (intent) SVG never rendered in tests — as the colour row; screenshot taken at build.
  - `[false]` `[reject]` (intent) result is an inline panel, not a separate screen — the auditor lists the panel as a defensible reading; it reveals the word as asked.
  - `[low]` `[reject]` (intent) real keyboard layouts and dead keys not exercised — e.key carries the composed letter; a real-layout test can't run in node.
  - `[low]` `[reject]` (intent) mid-round language switch after a guess resets the streak — deliberate spec rule so a hard word can't be skipped free; #status announces the reset and the README states it.
  - `[low]` `[reject]` (intent) Hungarian mode keeps the UI in English — the stretch asks for words with accented letters; category names are translated.
  - `[false]` `[reject]` (intent) additions beyond the intent (mid-round Next word, no repeat word, focus, Enter, a11y labels) — each supports a requested feature and is in the spec.
  - `[false]` `[reject]` (intent) docs edited though the intent says single HTML file — the game is one file; repo rules require the listings.

## Design Notes

Status text after a right guess uses the count of that letter in the word; `×` is a plain character, not an emoji. The skip rule closes the obvious streak exploit (skip any hard word); a page reload mid-round still escapes it, accepted as residual because saving an in-progress round is out of scope.

## Verification

**Commands:**
- `node tests/test-hangman.mjs` -- expected: exits 0.
- `for t in tests/test-*.mjs; do node "$t" || exit 1; done` -- expected: all exit 0.

**Manual checks (if no CLI):**
- Open `hangman.html`: guessing draws the figure part by part; switching to Hungarian shows 35 keys; the result panel reveals the word.

## Auto Run Result

Status: done

**Summary:** Added Hangman, a letter-guessing word game (turn-based DOM, Crossline shape): 150 English words in Animals / Food / Countries with the category shown in the header; 26 on-screen letter buttons plus typed letters from `e.key`; used letters disabled and coloured (right blue, wrong orange and struck through); six wrong guesses draw an SVG stick figure part by part; a result panel and `#status` reveal the word; a win streak in `localStorage` (`hangman-streak`), with a new word mid-round after a guess counting as a loss. Stretch built: Hungarian mode with its own 150 words, Hungarian category names and 35 keys, Á É Í Ó Ö Ő Ú Ü Ű each a separate guess.

**Files:**
- `hangman.html` -- the game.
- `tests/test-hangman.mjs` -- markup, word lists, every I/O matrix row, keys, focus, streak and storage failures.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- Hangman listed after Glowgrid everywhere; count twenty.

**Review:** 32 findings (high 0, medium 2, low 26, false 3, maybe-false 1). Patched 10 entries (medium 1: focus lost after Next word from the result panel; low 9: duplicate Next word buttons, loss status streak, `lang` tags in Hungarian mode, long-word wrap on phones, README skip note, map status/totals and storage wording, and test gaps for preventDefault, word label, spare slots, loss focus, HU status, null storage). Deferred 2 (CLAUDE.md streak skip rule and onKey e.key example — agent-context files). Rejected 12 with reasons in the triage log: undimmed locked keys, NFD keys (maybe-false), oversized stored streak, browser-only checks of colour/SVG/layouts, aria-disabled vs disabled, language-switch streak reset, English UI in Hungarian mode, and three false intent rows.

**Follow-up review recommended:** false -- first pass patched no high and one medium (patched counts: medium 1, low 9).

**Verification:** `for t in tests/test-*.mjs; do node "$t"; done` -- all 20 pass after the patches. Diff read in full before review; patched lines spot-checked. Implementer took headless Chrome screenshots of a fresh page and a lost Hungarian round before review.

**Residual risks:** not played by hand in a real browser; the narrower word row (min(24px, 5vw)) and a real Hungarian keyboard layout not checked; a page reload mid-round dodges the skip rule; if storage reads work but writes throw, the streak sticks at stored + 1.
