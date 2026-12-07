---
title: 'Letterlock: five-letter word guessing game with daily/random modes, stats and hard mode'
type: 'feature'
created: '2026-12-07'
status: 'done'
baseline_revision: '8a69c3948c4e4a420ac2fc6b1a5f908227e7a17f'
review_loop_iteration: 0
followup_pass: true
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      Three prose lists name Letterlock after other games instead of in alphabetical order.
    evidence: |-
      CLAUDE.md's onKey bullet says "as Wordfall and Letterlock do"; docs/CODEBASE_MAP.md says "wordfall, hangman and letterlock" in the sequence note and "Wordfall, Hangman and Letterlock" in the shared-shape bullet. CLAUDE.md asks for alphabetical order wherever games are listed. One fix is in an agent-context file, so deferred by rule.
    location: >-
      CLAUDE.md shared-shape onKey bullet; docs/CODEBASE_MAP.md keydown note and onKey bullet
    severity: low
  - summary: >-
      CLAUDE.md's shared-shape onKey bullet names Wordfall and Letterlock as e.key readers and omits Hangman.
    evidence: |-
      hangman.html's onKey reads letters from e.key with /^\p{L}$/u, as Wordfall and Letterlock do. CLAUDE.md is an agent-context file, so deferred by rule.
    location: >-
      CLAUDE.md shared-shape onKey bullet
    severity: low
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

### 2026-12-07 — Review pass (follow-up)
- verdicts: 41 findings — high 2, medium 10, low 27, false 2, maybe-false 0
- findings:
  - `[medium]` `[patch]` (intent) hard mode leaks across modes: a started daily picks up a toggle made in Random — `hard` was one global; a started daily now keeps the setting of its first guess; tested both ways.
  - `[low]` `[reject]` (intent) carried: a stale second tab overwrites a finished daily — needs two tabs on one daily; a cross-tab re-read adds branches; map gotcha.
  - `[medium]` `[patch]` (intent) held Enter on the winning guess auto-repeats onto the newly focused Random and wipes the finished board — reproduced in headless Chrome; a repeated Enter is now prevented and does nothing; tested with a focused Random.
  - `[medium]` `[patch]` (intent) after a loss the answer is off screen — Chrome measured #status top 876px against a 667px and a 720px viewport; #status moved above the stats panel and scrolled into view at game end.
  - `[low]` `[patch]` (intent) carried: write-only storage failure pins stats at stored + 1 — marked by the `shortcut:` comment from the first pass.
  - `[false]` `[reject]` (intent) the eight colours are Hangman's — the contract bans the source game's green/yellow/grey, which the page does not use, and its Code Map says to copy the repo palette.
  - `[low]` `[reject]` (intent) refusal messages resemble the source game's wording — plain functional phrases that the I/O matrix requires verbatim; changing them means editing this build's spec.
  - `[medium]` `[patch]` (intent) carried: common words (raise, slate, arise) are refused — the list sits at the 550 cap; the first pass added the commonest words.
  - `[low]` `[patch]` (intent) map says both totals were counted, but total_tokens is unchanged — the sentence now says total_tokens carries over.
  - `[false]` `[reject]` (intent) additions beyond the contract (Alt chords, `2 × E`, trailing period, stricter stats check, summary as a control) — each serves a contract rule or a first-pass patch; no bad outcome.
  - `[low]` `[reject]` (intent) carried: layout, visibility and rendering are only checked by stub and source regex — repo-wide approach; this pass added a headless Chrome probe.
  - `[low]` `[patch]` (verification-gap) hard mode untested with two earlier rows — two page flows added.
  - `[low]` `[patch]` (verification-gap) hard mode staying on across a new game unpinned — asserted.
  - `[low]` `[patch]` (verification-gap) in-memory daily beating a shorter stored record untested — case added.
  - `[low]` `[patch]` (verification-gap) shaken element only checked on row 1 — row-2 element asserted.
  - `[low]` `[patch]` (verification-gap) bad `dist` entry with a matching sum untested — fixture added.
  - `[low]` `[patch]` (verification-gap) Enter on the Statistics summary with letters typed untested — asserted.
  - `[medium]` `[patch]` (verification-gap) hard mode can be changed mid-daily by going through Random — same root as the intent hard-mode row; same fix.
  - `[low]` `[patch]` (verification-gap) map total_tokens claim — same root as the intent totals row; same fix.
  - `[high]` `[patch]` (edge-case) focus stays on Random after a new game, so one stray Enter on an empty row throws the game away and saves a false loss — the click handler now blurs the mode button; the game-end focus move is unchanged; tested.
  - `[medium]` `[patch]` (edge-case) held Enter on the final guess starts new random games — same root as the intent held-Enter row; same fix.
  - `[medium]` `[patch]` (edge-case) hard toggled in Random (or lost on reload) changes a started daily — in-session half: same root as the intent hard-mode row; the reload half is carried from the first pass (rejected: the contract excludes a saved setting).
  - `[low]` `[patch]` (edge-case) a daily restored from storage isn't mirrored in memory, so a cleared key allows a replay — `daily = [...guesses]` in `reset()`; tested.
  - `[low]` `[reject]` (edge-case) carried: a tab loaded yesterday overwrites today's record — stale-tab root; fix needs guards.
  - `[low]` `[reject]` (edge-case) carried: another tab advancing today's daily leads to a double count or overwrite — two-tab root; map gotcha.
  - `[low]` `[reject]` (edge-case) a random game can draw today's daily answer — 1 in 549 per game, and excluding it changes the contract's random rule.
  - `[low]` `[reject]` (edge-case) pressing Random twice or a refused Hard toggle twice repeats the status text, so it isn't re-announced — rare, and the fix adds a helper across two more paths.
  - `[low]` `[reject]` (edge-case) carried: a clock before 2026-01-01 shows `Daily #0` or negative — needs a wrong clock.
  - `[low]` `[reject]` (edge-case) carried: the spec names `setMode`, the code `newGame` — the fix edits this build's spec.
  - `[low]` `[defer]` (edge-case) three prose lists add Letterlock after other games instead of alphabetically — one fix is in CLAUDE.md, an agent-context file, so the entry is deferred.
  - `[high]` `[patch]` (blind) held Enter after a Random click abandons the game and saves a loss — same root as the intent held-Enter row; same fix.
  - `[medium]` `[patch]` (blind) hard mode changes mid-game through Random — same root as the intent hard-mode row; same fix.
  - `[low]` `[reject]` (blind) clicking the already-active Daily clears the typed row — loses at most five unsent letters on an unusual click; the fix adds a guard.
  - `[medium]` `[patch]` (blind) #status is below the fold — same root as the intent off-screen row; same fix.
  - `[medium]` `[patch]` (blind) carried: common words (green, being, color, sorry, among) are still refused — list at the 550 cap.
  - `[low]` `[patch]` (blind) a `WORDS` edit re-scores a saved daily against a new answer, with no warning for developers — warning added to the map's change note; saving the answer would add fields and branches.
  - `[low]` `[patch]` (blind) no colour legend and no abandon warning on the page — both added to `#help`.
  - `[low]` `[patch]` (blind) absent-key strikethrough is lost on Safari below 26.2 — confirmed in MDN compat data (`includes_thickness`); split into two declarations.
  - `[low]` `[patch]` (blind) distribution bars vanish in forced colours — `.bar` gets a CanvasText border there; not verified in real forced colours.
  - `[low]` `[patch]` (blind) map totals stale — same root as the intent totals row; same fix.
  - `[low]` `[patch]` (blind) map says a screenshot showed the shake — gotcha rewritten to what was actually seen.

### 2026-12-07 — Review pass
- verdicts: 39 findings — high 0, medium 1, low 36, false 2, maybe-false 0
- groups: G1, docs say a finished daily "counts once" or is "never counted twice" with no tab limit (members: blind README row, intent README row, intent test-header row) → patch. G2, docs misstate the hard setting across a reload (members: intent README row, intent map row) → patch.
- findings:
  - `[low]` `[reject]` (blind) hard mode is lost on a reload, so a started hard daily accepts hint-breaking guesses — carried from pass 1 (hard-mode-not-saved row), same claim: `dailyHard` is in memory and the spec's Never clause rules out a saved hard-mode setting. The README overclaim is patched under G2.
  - `[low]` `[patch]` (blind) the stats read returns null while writes throw, so stats stay at 1 — carried from pass 1 (write-failure shortcut row): the shortcut comment already declares the reads-work-writes-fail case, and a null read is that case. No new change.
  - `[low]` `[reject]` (blind) a junk stats record is overwritten at the next finish, erasing its valid fields — new: the spec says junk counts as zeros; this needs corrupted storage, not everyday play; salvaging fields or a backup key adds branches and a key.
  - `[low]` `[reject]` (blind) the daily does not roll over at midnight in an open tab — carried from pass 2 (midnight row): the Never clause excludes rollover, and the README parenthetical already says the page picks the word up when it loads.
  - `[low]` `[patch]` (blind) the abandon wording overclaims: the help line and the `newGame()` comment say leaving counts as a loss, but a reload drops a game uncounted — new. Fixed: the help line now reads "by Random or Daily"; the `newGame()` comment says the same and notes that a reload still drops the game; the help-line assert is updated.
  - `[low]` `[patch]` (blind) README says a finished daily "counts once" with no tab limit — grouped in G1. Fixed: "counts once in one browser profile", with a note that two tabs open on one unfinished daily can each finish and count it.
  - `[medium]` `[patch]` (blind) eleven everyday words are still refused (being, ahead, aside, alien, local, green, raise, rough, shoot, stock, store) — carried from pass 1 (common-words rows, 36 added then). Not re-patched, per the carry rule. Erratum: the pass-2 log row for this item says patch, but no change was made; it stays residual. Adding these means dropping eleven rarer entries from the 550 cap, and any WORDS edit moves today's daily: a user decision.
  - `[low]` `[reject]` (blind) answers read oddly: one list serves as both guesses and answers, so a daily can be a function word (could, would, their) or obscure (adieu) — new: the Always clause makes WORDS both; a separate answer pool would change the contract; a quality call for the user.
  - `[low]` `[reject]` (blind) tests miss the hard-after-reload, null-read, junk-overwrite and midnight paths — new: each is an accepted limit (Never clause or shortcut); a test would pin the limit, not catch a defect.
  - `[low]` `[patch]` (blind) a refused hard-mode guess shakes the row, but the README says only short or unknown guesses do — new. Fixed: the README shake sentence now covers any refused guess. The "Hard mode:" label on the message is rejected: the matrix quotes the exact message text.
  - `[low]` `[patch]` (blind) the map header says total_files was counted at this refresh while last_mapped is old — carried from pass 2 (map header row): the wording patch from pass 2 already applies; `last_mapped` is the Cartographer's field and is not hand-edited. No new change.
  - `[false]` `[reject]` (blind) the spec's status is stale once committed (map says done, working spec says in-review) — the finalize step sets done and commits, and the committed state already matches the map. Transient review state.
  - `[low]` `[patch]` (blind) the Safari version claim in the `.key.absent` comment has no source — new. Fixed: the comment cites MDN browser-compat data (thickness inside the shorthand from Safari 26.2; the longhand from 12.1, confirmed against MDN's data this pass).
  - `[low]` `[defer]` (blind) CLAUDE.md's shared-shape bullet names Wordfall and Letterlock as `e.key` readers and omits Hangman — new: CLAUDE.md is an agent-context file, so deferred by rule; added to the frontmatter `deferred` list.
  - `[low]` `[reject]` (blind) today's daily answer is visible in the page source — carried from pass 1 (predictable-daily row). No map line added, per the carry rule.
  - `[low]` `[reject]` (edge-case) a page left open across local midnight keeps yesterday's word — carried from pass 2 (midnight row).
  - `[low]` `[reject]` (edge-case) a clock or time-zone change back to a finished day lets that daily be replayed and counted again — new: needs a clock change or a trip across midnight; a finished-days list would change the `{day, guesses}` storage shape.
  - `[low]` `[reject]` (edge-case) a hard daily reloaded loses its hard setting (persist `dailyHard`) — carried from pass 1 (hard-after-reload row).
  - `[low]` `[reject]` (edge-case) two tabs on one unfinished daily overwrite each other's record — carried from pass 1 and pass 2 (two-tab rows).
  - `[low]` `[reject]` (edge-case) Windows AltGr sets Ctrl and Alt, so a plain a–z letter typed on AltGr is dropped — new: rare layouts put plain a–z on AltGr; the contract says Ctrl letters are ignored; an AltGraph exception adds a rule the contract lacks.
  - `[low]` `[reject]` (edge-case) one Enter on a Tab-focused Random with an empty row abandons a started random game — new: the matrix says an empty-row Enter on a focused control leaves the button to act, and abandoning counts a loss; a guard would break that row. The held-Enter repeat was fixed in pass 2.
  - `[low]` `[reject]` (edge-case) a device clock before 2026-01-01 shows Daily #0 or a negative number — carried from pass 1 and pass 2 (clock rows).
  - `[low]` `[reject]` (edge-case) the spec's Tasks name a `setMode` function the code lacks — carried from pass 1 and pass 2 (setMode rows): the fix edits this build's spec.
  - `[low]` `[reject]` (edge-case) the Acceptance criterion "this game's bar marked" is unmet on a loss — new: the distribution counts wins only, so a loss has no bar; the fix edits this build's Acceptance wording, not the code.
  - `[low]` `[patch]` (verification-gap) WORDS is unpinned: a list edit silently moves every daily answer and the suite stays green — new. Fixed: the test pins exactly 550 words, strictly ascending, `WORDS[0]` as `about`, and the 2026-01-03 daily as `spare`; the map's change line says to update the pins with the list.
  - `[low]` `[patch]` (verification-gap) a green refusal is asserted at one position only, and the ORDINAL strings are untested — new. Fixed: asserts for a green at 1st, 3rd, 4th and 5th, each expected string checked against `hardMiss` first.
  - `[low]` `[patch]` (verification-gap) a regression that drops green copies from the hard-mode count would pass — new. The shipped code refuses the case correctly (verified); one assert added: `agent` after `arena` needs `2 × A`.
  - `[low]` `[patch]` (verification-gap) a repeated Backspace keydown is not pinned — new. The shipped code erases on repeats, as the map documents. Fixed: two repeated keydowns asserted.
  - `[low]` `[reject]` (verification-gap) reload drops hard mode on a started daily (Other finding) — carried from pass 1 (hard-after-reload row). The README part is patched under G2.
  - `[low]` `[reject]` (intent) hard enforcement after a reload — carried; same claim as the blind hard-after-reload row.
  - `[low]` `[reject]` (intent) two tabs double-count one daily — carried from pass 1 (two-tab rows).
  - `[low]` `[reject]` (intent) browser and DOM behaviour (Enter routing, focus, aria-live, shake, cues, forced colours) is checked only through stubs and source regex — carried from pass 1 (intent rows). A headless Chrome probe outside the suite covered these in pass 2.
  - `[low]` `[patch]` (intent) the README hard-mode row and daily paragraph say a started daily keeps its setting, with no limit — G2. Fixed: "while the page stays open", and a reload turns hard mode off because the setting is not saved.
  - `[low]` `[patch]` (intent) README says a finished daily "counts once" — G1, same fix as the blind README row.
  - `[low]` `[patch]` (intent) the test section header says "never counted twice" but the tests cover only reload and switching — G1. Fixed: "within one browser profile".
  - `[low]` `[patch]` (intent) the map gotcha discloses the two-tab double count but not the reload loss of hard mode — G2. Fixed: a sentence that `dailyHard` lives in memory only.
  - `[low]` `[reject]` (intent) midnight rollover is untested — carried from pass 2 (midnight row): the Never clause excludes it.
  - `[false]` `[reject]` (intent) additions beyond the contract (Alt ignored, the `2 × E` count, the trailing period, the stricter stats check, the summary as a control) — carried from pass 2 (additions row): each serves a contract rule or an earlier patch.
  - `[low]` `[reject]` (intent) Space on a focused on-screen key types its letter, and Space on a control clicks it — carried from pass 1 (Space row): native button behaviour; the contract names no Space rule.
  - Groups: G1 rows are the blind README "counts once", the intent README "counts once" and the intent test-header rows; G2 rows are the intent README hard-mode row and the intent map gotcha row.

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

### Follow-up review pass (2026-12-07)

Status: done

**Summary:** A second review of Letterlock. Fixed: a held or stray Enter could throw away a random game and save a false loss; hard mode leaked into a started daily; after a loss the answer was below the screen. Also added a colour legend and abandon warning, two CSS fallbacks, a restored-daily fix, test coverage and map corrections.

**Files changed:**
- `letterlock.html` -- repeated Enter never clicks; Daily/Random lose focus after starting a game; a started daily keeps its hard setting; `#status` above the stats panel and scrolled into view at game end; restored daily mirrored in memory; help-line legend; Safari strikethrough; forced-colours bar border.
- `tests/test-letterlock.mjs` -- asserts for each change and six earlier coverage gaps.
- `README.md`, `docs/CODEBASE_MAP.md` -- notes kept in step; two overstated map claims corrected.

**Review findings:** 41 findings. Patched 25 rows in 17 entries (high 2, medium 2, low 13); 3 more rows were carried patches from the first pass with no new action. Deferred 1 (prose list order). Rejected 12, reasons in the triage log: stale-tab daily overwrite and two-tab double count (three rows), Hangman palette, refusal wording, additions beyond the contract, stub-only surface, random drawing today's daily word, repeated status text on Random or Hard, pre-2026 clock, `setMode` naming, Daily click clearing the typed row.

**Follow-up review recommendation:** true -- two high entries were patched. Unverified risk: the new Enter and focus routing (`blur()` after Daily or Random, a repeated Enter never clicking) was checked only in headless Chrome and the stub DOM, not in Safari, Firefox or with a screen reader, where focus returning to the page body may be announced differently.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 21 pass; `TZ=UTC node tests/test-letterlock.mjs` -- pass. The implementer undid each fix in turn (11 code mutations) and the test caught all. Headless Chrome over the DevTools Protocol: held and second-tap Enter keep the game and save nothing; a held winning Enter keeps the finished board; hard mode stays per daily; the lost answer is on screen at 375x667, 1280x720 and 320x568; no horizontal overflow; no page errors; the mid-game screenshot shows the colours, round present tiles and key colours.

**Residual risks:** the 550-word list still refuses common words such as green, raise, slate and being (a longer list goes past the intent's "about 500"); on screens under about 660px tall a mid-game refusal message is below the fold (the row still shakes); two tabs or a reload keep the limits recorded in the first pass; forced colours were not verified in a real high-contrast mode; `hangman.html` has the same `line-through 2px` shorthand that Safari below 26.2 drops (not changed here).

### Follow-up review pass 2 (2026-12-07)

Status: done

**Summary:** Third review of Letterlock. No layer found a behaviour bug that needed a logic change. The patches are wording (help line, comments, README, map) and test pins: the word list is pinned exactly and in order, the daily answers are pinned, green refusals are checked at all five positions, green copies count in the hard-mode total, and a held Backspace is pinned.

**Files changed (this pass):**
- `letterlock.html` -- help line and `newGame()` comment say "by Random or Daily"; `.key.absent` comment cites MDN browser-compat data. No logic change.
- `tests/test-letterlock.mjs` -- word-list pins (count 550, ascending, `WORDS[0]`, the 2026-01-03 daily); green refusals at each position; the two-A case; held Backspace; updated help-line and header asserts.
- `README.md` -- hard-mode row and daily paragraph qualified (page open, reload, two tabs); shake sentence covers any refused guess.
- `docs/CODEBASE_MAP.md` -- gotcha on `dailyHard` being in memory; the words-change line says to update the pins; test note updated.
- `_bmad-output/implementation-artifacts/spec-letterlock-word-guess.md` -- this record.

**Review findings:** 39 findings. Patched 12 rows (all low; 12 new fixes). Carried with no new change: 2 (the stats shortcut and the map header wording, both applied in earlier passes). Residual: 1 (eleven common words still refused, carried medium, not re-patched). Deferred 1 (the Hangman omission in CLAUDE.md's onKey bullet). Rejected 23, each with its reason in the triage log above.

**Follow-up review recommendation:** false -- this pass patched no high entry, so the work has converged.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 21 pass; `TZ=UTC node tests/test-letterlock.mjs` -- pass. The implementer broke the code on purpose for each new assert (ordinal strings, Backspace repeats, the green count, word-list pins) and each one failed the test. The `.key.absent` longhand's Safari 12.1 claim was checked against MDN's browser-compat data. No browser run this pass: the changes are text, comments, tests and docs.

**Residual risks and decisions for the user:**
- A reload still turns hard mode off on a started daily. Fixing it means saving the setting, which the Never clause forbids; the docs now say so.
- Eleven common words are still refused (being, ahead, aside, alien, local, green, raise, rough, shoot, stock, store). Adding them means dropping eleven rarer words from the 550 cap; any WORDS edit also moves today's daily answer.
- Daily answers come from the same list as the guesses, so some are function words (could, would, their) or obscure (adieu). A separate answer pool would change the contract.
- Two tabs on one unfinished daily can each finish and count it, per browser profile.
- Stats stay at 1 if storage reads return null while writes throw (the shortcut case).
- Not checked this pass: Safari, Firefox, a screen reader, real forced-colours mode, and a real phone.
