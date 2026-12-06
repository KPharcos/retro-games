---
title: 'Hangman: letter-guessing word game with categories, SVG figure, streak and Hungarian mode'
type: 'feature'
created: '2026-12-06'
status: 'done'
baseline_revision: 'dae42ee5aa53eaef3d6c4ca32b068dc251d79d4c'
review_loop_iteration: 0
followup_pass: true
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
  - summary: >-
      Ctrl, Alt and Meta letters are dropped before the guess, so a Hungarian accent that needs AltGr or Option on some layout can only be guessed by clicking.
    evidence: |-
      hangman.html onKey returns on ctrlKey, metaKey or altKey before the letter branch, and Windows reports AltGr as Ctrl+Alt. Whether any Hungarian layout puts ő or ű on AltGr or Option is not checked. The contract's matrix row "Ctrl/Meta/Alt ignored" excludes these keys, so the intent itself needs a decision. Settle by checking the Hungarian Windows and macOS layouts and the modifier flags Chrome sends for AltGr.
    location: >-
      hangman.html onKey, the ctrlKey / metaKey / altKey return
    severity: medium (unverified)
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
| Next word | button, or Enter when the target isn't a button, after the end | new word, category shown, wrong 0, all letters enabled | Enter or Space on the focused button mid-round: no effect |
| Skip | Next word / toggle mid-round, ≥1 guess | streak 0 saved, new word | 0 guesses: streak kept |
| Keys | `e.key` letter in current alphabet, any case | guessed | Ctrl or Meta without Alt, `e.repeat`, non-letters, `á` in EN mode ignored; Alt and Ctrl+Alt letters (Option, AltGr) type |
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

### 2026-12-06 — Review pass (follow-up)
- verdicts: 38 findings — high 0, medium 0, low 36, false 2, maybe-false 0
- findings:
  - `[low]` `[reject]` (intent) carried: tests drive a stub DOM and source-text regexes, not a rendered page — the auditor's own headless Chrome probe found the stubbed behaviours holding (26 and 35 keys, part visibility, `aria-disabled`, `line-through`, an `ő` guess, a 13-letter word on one row); 320px viewport, forced-colors rendering, contrast and screen-reader names were not probed, recorded as residual risk.
  - `[low]` `[reject]` (intent) carried: CSS expectations (forced-colors, line-through, 13-slot fit) are checked as regexes over the source — the 13-slot claim is now tied to the word data by a max-length assertion (row 18).
  - `[low]` `[reject]` (intent) the Enter double-fire rule is tested by calling `onKey` with a fake button target, not by a native click — the repo's tests have no browser; the guard is asserted both ways (button target, non-button target).
  - `[low]` `[reject]` (intent) the doc lists and their alphabetical order are asserted by no test — no test does that for any game; the project keeps the lists by reading.
  - `[false]` `[reject]` (intent) the small ambiguities (uniform over 149, no re-read on a loss, blocked storage counting in memory) — each reading is inside the contract: "differs from the previous word", "0 on a loss", "blocked, missing or junk storage gives 0" at load.
  - `[low]` `[patch]` (verification-gap) `HU_NAMES` asserted only for Állatok and Ételek; a missing or misspelled Countries label passed — test now checks `Országok` for a Hungarian Countries word and that the `HU_NAMES` keys equal the `WORDS.hu` keys.
  - `[low]` `[patch]` (verification-gap) a new word after a loss is untested, so a `!won` skip condition passed — tests take a new word after a loss by `#again` and by `#lang`: no `Skipped` prefix, streak still 0.
  - `[low]` `[patch]` (verification-gap) the script's `PARTS` order is never read, so a reordered list passed — test asserts `PARTS` equals the expected order and the visible parts equal `PARTS.slice(0, n)` for 1 to 6 wrong letters.
  - `[low]` `[patch]` (verification-gap) per-key `aria-label` unchecked after a new word, so stale "A, in the word" passed — every visible key's label is asserted equal to its letter after the new word.
  - `[low]` `[patch]` (verification-gap) `#reveal` after a loss is never asserted — loss block asserts `The word was ZEBRA · Streak 0`.
  - `[low]` `[reject]` (verification-gap) a new word with the same category and length writes identical `#status` text, so `aria-live` stays silent — only back-to-back rerolls with no guess in between can repeat the text (a finished round always changes it); the fix needs new state, so it is not a direct correction.
  - `[low]` `[reject]` (blind) after a new word focus sits on `#next`, so a stray Enter or Space mid-round wipes the streak — the skip rule is the contract's, the README states it and the status says "Skipped, streak reset." afterwards; moving focus off the button was the first pass's fix for focus falling to the body.
  - `[low]` `[reject]` (blind) "Skipped, streak reset." shows even when the streak was already 0 — harmless wording; a fix adds a branch.
  - `[low]` `[patch]` (blind) `lang="hu"` on `#word` and `#keys` sits over English labels ("Word, 5 letters…", "Á, in the word") — verified in `render()`; `lang` now set on `#category` only, tests and map row follow.
  - `[low]` `[reject]` (blind) the live region lacks the word pattern, and the focus move to `#again` may cut the announcement — the pattern is new content nobody asked for; the cut-off is speculation; the word row has its own label.
  - `[low]` `[reject]` (blind) an `ő` or `á` in English mode is ignored without a hint, and `ı` upper-cases to `I` — the contract row says an `á` in English mode is ignored; `toUpperCase()` matching is the contract's.
  - `[low]` `[reject]` (blind) after a loss with reads working and writes failing, the next win re-reads the old stored streak — rare (quota or private-mode storage); the `shortcut:` comment and the map gotcha already name the limit; the fix needs a failure flag.
  - `[low]` `[patch]` (blind) the "13 slots fit" CSS comment is not tied to the data — test asserts the longest word in both languages is at most 13 letters.
  - `[low]` `[patch]` (blind) the junk, `-3` and `null` storage cases assert only the verdict — each now asserts the streak is 1 after the win.
  - `[low]` `[reject]` (blind) the uniform-draw test checks only the two ends — the middle is the same index expression; a stub run over many draws would test `Math.floor`.
  - `[low]` `[reject]` (blind) no test clicks a non-key or `null` target — a plain fall-through in a three-branch if/else, as in Crossline.
  - `[low]` `[reject]` (blind) no test checks the `#lang` label in each state — the label is static ("Hungarian") and `aria-pressed` is asserted.
  - `[false]` `[reject]` (blind) spec `in-review` against the map's `done` — in-flight workflow state; finalize sets `done`; the spec is kept out of the reviewed diff by design.
  - `[low]` `[patch]` (blind) map `last_mapped` still the Glowgrid time — set to the current UTC time in both places; `total_tokens` stays carried over, as the map says (rerunning the scanner is a separate job).
  - `[low]` `[patch]` (blind) `e.key` notes name only Wordfall — map sequence note and the Game shape bullet now name Hangman too; the CLAUDE.md bullet is the carried defer, not added again.
  - `[low]` `[patch]` (blind) map `setText` conventions bullet has no Hangman entry — added: `#category`, `#wrong`, `#streak`, `#verdict`, `#reveal`, `#status` through `setText(el, v)`, plus `setAttr`, `setHidden`, `setClass`.
  - `[low]` `[defer]` (blind) carried: CLAUDE.md streak note omits the skip rule — already in the deferred list; fix edits an agent-context file.
  - `[low]` `[patch]` (blind) README: the Enter row carried the skip note that only the button earns — split into two rows; "150 words" per language and the static Hungarian label wording rejected as not wrong.
  - `[low]` `[reject]` (blind) two "Next word" buttons should be one — the first pass fixed the duplicate on purpose by hiding `#next`; one button would be a redesign.
  - `[low]` `[reject]` (blind) words repeat too soon — the contract excludes only the previous word.
  - `[low]` `[reject]` (edge-case) a repeated category and length writes the same status text — same root as the verification-gap row above.
  - `[low]` `[reject]` (edge-case) the word in `#reveal` and `#status` carries no `lang` — a mixed-language sentence needs an inline span; the same row's English-label mis-tag is fixed above.
  - `[low]` `[reject]` (edge-case) Enter with an empty `e.code` and `e.key` `Enter` is ignored — CLAUDE.md keeps control keys on `e.code`.
  - `[low]` `[reject]` (edge-case) Enter on a focused used key after the round does nothing — making Enter act there would fire `nextWord()` and then the key's own click against the new word, so the fix is not trivial.
  - `[low]` `[reject]` (edge-case) carried: a stored streak of hundreds of digits loses precision — reachable only by hand-editing storage; a guard adds a branch.
  - `[low]` `[reject]` (edge-case) free rerolls before the first guess — the contract's Skip row says "0 guesses: streak kept"; the fix would edit the spec.
  - `[low]` `[patch]` (edge-case) map `setText` bullet lacks Hangman — same root as the blind row above; same fix.
  - `[low]` `[patch]` (edge-case) map `last_mapped` stale — same root as the blind row above; same fix.

### 2026-12-06 — Review pass (follow-up 2)
- verdicts: 40 findings — high 0, medium 0, low 33, false 2, maybe-false 5
- findings:
  - `[low]` `[defer]` (blind) carried: the CLAUDE.md streak bullet omits the skip rule and says blocked storage gives 0, but the game keeps the in-memory streak mid-session — same agent-context edit as the deferred CLAUDE.md streak item; not added again.
  - `[low]` `[reject]` (blind) carried: after a new word focus sits on the Next word button, so a stray Enter or Space mid-round fires its click and resets the streak; `onKey` guards only `over()`, and the test passes a `null` target. Not patched again. Flagged to the user: the matrix row "Enter mid-round: no effect" is not met while focus is on `#next`.
  - `[low]` `[reject]` (blind) free skips: a skip with no guess keeps the streak by the contract's Skip row ("0 guesses: streak kept"), and a reroll for a short word is the same rule; the reload escape is carried; the map's "(no free skips)" follows "at least one guess" in the same sentence, so it is accurate; "never repeats the previous one" is per page session.
  - `[low]` `[reject]` (blind) the in-game help omits the streak cost, Space on focused buttons and Hungarian letters — the help line text is pinned by the spec's Tasks and by the test, so the fix edits the spec.
  - `[low]` `[reject]` (blind) README counts: "150 words" is per language (carried reject); "35 letters" lists the nine accents, so it is not wrong; a streak shared by both languages does not mislead, so no sentence added.
  - `[low]` `[reject]` (blind) Hungarian digraphs: the contract's Always rule says "digraphs like SZ are just two letters", so szőlő shows five slots by design; the count is characters, as the contract gives.
  - `[low]` `[reject]` (blind) a skip does not reveal the skipped word: the contract's Skip row says "streak 0 saved, new word" and asks for no reveal, so adding one is new behaviour. The "Skipped, streak reset." prefix on a language toggle after a guess is the contract's toggle-is-a-skip rule.
  - `[low]` `[patch]` (blind) the shortcut comment on `settle()` had a limit but no upgrade trigger (ponytail form: `shortcut: <limit>, <when to upgrade>`). Patched: the comment now names the trigger; no code change. The stale re-read after a failed write (each win shows 1) is carried (reject).
  - `[low]` `[patch]` (blind) forced-colors figure rule `#figure line, #figure circle` (specificity 1,0,1) loses to `#figure .gallows` and `#figure .part` (1,1,0), so the author colours stayed in forced colours. Patched: the rule now targets `#figure .gallows, #figure .part`, and the test checks the block for it.
  - `[low]` `[reject]` (blind) `lang="hu"` only on `#category`: carried (the Hungarian UI stays English). The `notEqual(…'lang', 'hu')` assertions are not vacuous — a mutant setting `hu` on `#word` fails them — so that sub-claim is false.
  - `[maybe-false]` `[defer]` (blind) AltGr and Option letters are dropped by the Ctrl/Alt/Meta guard (`hangman.html` line 233). Same root as edge E2 and E3, verification V5 and intent R7: one entry. Settle by checking which Hungarian Windows and macOS layouts put ő or ű on AltGr or Option, and the modifier flags Chrome sends for AltGr. Deferred as medium (unverified).
  - `[low]` `[reject]` (blind) CODEBASE_MAP `total_tokens` carried over and not recomputed: carried (the map says so; rerunning the scanner is a separate job).
  - `[low]` `[reject]` (blind) the spec is not in the reviewed diff and its working-tree status is in-review: carried (the spec is the claims file by design; status goes to done at finalize).
  - `[low]` `[reject]` (blind) test gaps: no focus-trap test (carried, stub approach); "render() not asserted read-only" is false for the code — render() reads state and writes only the DOM through setText, setAttr, setHidden and setClass; a uniform-draw check at the two ends only (carried).
  - `[low]` `[reject]` (edge-case) carried: Enter or Space on a focused Next word or Hungarian button mid-round fires its click and skips — same claim as the blind trap row; not patched again.
  - `[maybe-false]` `[defer]` (edge-case) the Ctrl/Alt/Meta guard drops AltGr and Option letters — same root as the blind AltGr row; deferred with it as medium (unverified). Whether ő or ű cannot be typed depends on layout facts not checked here.
  - `[maybe-false]` `[defer]` (edge-case) accents that need AltGr or Option cannot be typed, though clicking works — same root; deferred with the entry above (unverified).
  - `[low]` `[reject]` (edge-case) the help line says Enter gives the next word when the round is over, and a focused Next word or Hungarian button runs its click mid-round — same trap as the blind row; the help text is spec-pinned.
  - `[low]` `[patch]` (verification-gap) figure parts not asserted after a new word that follows misses — a mutant drawing parts only when drawn passed. Patched: the new-word helper asserts no part is visible after `#again` and after `#lang`.
  - `[low]` `[patch]` (verification-gap) word row not asserted after a new word that follows a loss — a stale `Word, … A` label or a `slot missed` class would pass. Patched: the same helper asserts the blank label and class `slot` on every shown slot.
  - `[low]` `[patch]` (verification-gap) the Hungarian key order is pinned only for the nine accents — a misplaced base letter passed. Patched: the full 35-character order is asserted.
  - `[low]` `[reject]` (verification-gap) `.slot[hidden]` and the other CSS are checked by source regex only; a mutant forcing `display` passed — carried (stub DOM and source-text CSS checks, recorded in CODEBASE_MAP). A browser harness is more than a direct correction.
  - `[maybe-false]` `[defer]` (verification-gap) Ctrl, Alt and Meta letters never reach `guess()` — same root as the AltGr entry; deferred with it (unverified).
  - `[low]` `[reject]` (verification-gap) Enter with a key focused after the round does nothing — carried (round 2 edge row): firing `nextWord()` and then the key's own click against the new word makes the fix non-trivial.
  - `[low]` `[reject]` (intent) carried: reading divergence R4(a) — Enter on a focused button is left to its native click; same trap as the blind row. The matrix row "Enter mid-round: no effect" conflicts with it; flagged to the user.
  - `[maybe-false]` `[defer]` (intent) R7: the Ctrl/Alt/Meta guard drops AltGr and Option letters — same root as the AltGr entry. The matrix row "Ctrl/Meta/Alt ignored" literally excludes these keys, so whether AltGr counts is a decision for the user (deferred, unverified).
  - `[false]` `[reject]` (intent) R8: every letter key gets `preventDefault` before the guess check. Checked: the page has no text input and a letter key has no default action to block; Firefox Quick Find uses `'` and `/`, which the `\p{L}` test does not match.
  - `[low]` `[reject]` (intent) R10, mixed storage fallback (a read failure keeps the in-memory streak, a write failure re-reads the stored value) — carried (shortcut row).
  - `[low]` `[reject]` (intent) R11, a reload dodges the skip rule — the contract's Never list forbids a saved in-progress round, so the fix is excluded by the intent; accepted residual, recorded in CODEBASE_MAP.
  - `[low]` `[reject]` (intent) native click activation is untested (Enter on a focused button, a fake target used instead) — carried (stub DOM approach).
  - `[low]` `[reject]` (intent) held-key repeat is tested only with synthetic `repeat` flags — carried (stub DOM approach).
  - `[low]` `[reject]` (intent) paint (struck letters, colours, figure, focus ring, the 320px fit) is checked as source text or stub attributes, not painted — carried (CSS regex and stub DOM rows).
  - `[low]` `[reject]` (intent) `[hidden]` against author `display` is checked by regex only — carried (same as the CSS row above).
  - `[low]` `[reject]` (intent) focus is checked as the stub's last `focus()` call, with no focusability rule — carried (stub DOM approach).
  - `[low]` `[reject]` (intent) physical keyboard is tested with fake `e.key` strings; no layouts, dead keys or IME — carried (real layouts are not runnable in node).
  - `[low]` `[reject]` (intent) accessibility is checked as attribute values and a markup regex, with no screen reader — carried (stub DOM approach).
  - `[false]` `[reject]` (intent) storage is tested with plain `Error` throws, not `QuotaExceededError` — checked: the catch takes any error the same way, so the error type changes nothing. Cross-tab and real-reload behaviour is carried (stub approach).
  - `[low]` `[reject]` (intent) the spec is omitted from the reviewed diff — carried (by design).
  - `[low]` `[defer]` (intent) the CLAUDE.md `onKey` bullet names only Wordfall as an `e.key` reader — carried; already in the deferred list.
  - `[low]` `[defer]` (intent) the CLAUDE.md streak bullet omits the skip rule — carried; already in the deferred list.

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

### Follow-up pass 1 (2026-12-06)

**Summary:** Follow-up review of the committed Hangman change. The only code change: `lang` is now set on `#category` alone, since the word row and keys carry English labels. The rest is test coverage (Hungarian Countries label, new word after a loss, figure part order, key labels after a new word, loss reveal text, longest word at most 13 letters, streak after a win on junk storage) and doc fixes (map `last_mapped`, the `e.key` and `setText` notes, a README row split).

**Review:** 38 findings — high 0, medium 0, low 36, false 2. Patched 14 rows over 6 root causes, all low. Deferred none new: the CLAUDE.md streak-rule row is carried from the first pass. Rejected 23 with reasons in the triage log, 4 of them carried.

**Verification:** `for t in tests/test-*.mjs; do node "$t"; done` — all 20 pass after the patches. The patch diff was read in full. The implementer mutated four of the new assertions' targets (`!won` skip, `lang` on all three, a misspelled label, swapped legs) and the tests caught each.

**Follow-up review recommended:** false — no high patched on this pass (patched counts: low 14).

**Residual risks:** not played by hand in a real browser; 320px width, forced-colors rendering and screen-reader speech not checked; a page reload mid-round dodges the skip rule; if storage reads work but writes throw, the streak can re-read an old stored value.

### Follow-up pass 2 (2026-12-06)

**Summary:** Second follow-up review of the committed Hangman change. Five low patches: the forced-colors figure rule now targets `.gallows` and `.part`, so it outranks their own colours; the shortcut comment on `settle()` names its upgrade trigger; and three test asserts (figure parts and word-row state after a new word that follows a loss, and the full Hungarian key order).

**Review:** 40 findings — high 0, medium 0, low 33, false 2, maybe-false 5. Patched 5 entries, all low. Deferred 1 new entry: AltGr and Option letters dropped by the Ctrl/Alt/Meta guard (unverified, medium; five rows share its root). Rejected 27 with reasons in the triage log, 21 of them carried from earlier passes. Carried defers (CLAUDE.md streak and `onKey` bullets) were not added again.

**Verification:** `for t in tests/test-*.mjs; do node "$t"; done` — all 20 pass after the patches. The patch diff was read in full; the implementer reports it broke each new assert on purpose and the test caught each.

**Follow-up review recommended:** false — no high patched on this pass (patched counts: low 5).

**Residual risks:** AltGr and Option typing unverified on real Hungarian layouts (deferred). The matrix row "Enter mid-round: no effect" conflicts with focus sitting on the Next word button, so a stray Enter or Space mid-round can reset the streak; carried reject, flagged for a decision. Not played by hand in a real browser.

### User decisions after follow-up pass 2 (2026-12-06)

**Decisions (user answers):** (1) Enter and Space on the focused Next word or Hungarian button do nothing mid-round. (2) Ctrl+Alt (AltGr) and Alt (Option) letters type; plain Ctrl and Meta stay ignored. Both are implemented. The matrix rows above, the README controls and the map's input row were updated to match. The deferred AltGr/Option entry is kept (the list is append-only); decision (2) resolves it, though no layout was checked. The triage rows that said "flagged to the user" for the Enter trap are now resolved by decision (1).

**Verification:** `for t in tests/test-*.mjs; do node "$t"; done` — all 20 pass. Headless Chrome with real key events: Enter and Space on a focused `#next` or `#lang` mid-round leave word, streak and language unchanged; after a win, Enter on `#lang` still switches language and Space on `#again` still starts a new word.

**Consequences:** keyboard users can no longer skip or switch language mid-round; a click or tap still does. Alt+letter now reaches the page and can guess a letter, and it may block a browser menu shortcut such as Alt+F.

**Residual risks:** Firefox and Safari not checked; real AltGr and Option keys not tested on a physical keyboard.
