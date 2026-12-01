---
title: 'Wordfall: original falling-words typing game'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_revision: '46127382311c133e991ee06a7314f2bd55a7507a'
review_loop_iteration: 0
followup_review_recommended: false
followup_pass: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      docs/CODEBASE_MAP.md does not mention Wordfall: game counts, tree, module sections, test notes and test command still list eleven games.
    evidence: |-
      grep finds no Wordfall in the map. The map is cartographer output linked from CLAUDE.md, so the fix edits an agent-context doc; a cartographer re-map covers it.
    location: >-
      docs/CODEBASE_MAP.md
    severity: low
  - summary: >-
      Letters typed with AltGr may be dropped, since Windows reports AltGr as ctrlKey plus altKey and onKey rejects both; README says other layouts work.
    evidence: |-
      wordfall.html onKey letter guard `!e.ctrlKey && !e.metaKey && !e.altKey`. Settle by pressing an AltGr letter on Windows (e.g. a Hungarian layout on a keyboard without the 102nd key, for í) and logging the keydown fields.
    location: >-
      wordfall.html onKey
    severity: medium (unverified)
  - summary: >-
      Accents composed through an IME or a dead key that reports keydown key 'Process' may never reach type().
    evidence: |-
      onKey reads only keydown e.key; no compositionend/input listener. Settle by typing é with a dead-key layout and an IME on Windows, macOS and Linux browsers and checking the composed letter's keydown.
    location: >-
      wordfall.html onKey
    severity: medium (unverified)
  - summary: >-
      Real browser keyboard input is never exercised: tests send hand-made key objects only.
    evidence: |-
      tests/test-wordfall.mjs drives listeners.keydown with stub objects. Settle with a browser run typing English and Hungarian words on real layouts.
    location: >-
      tests/test-wordfall.mjs
    severity: medium (unverified)
  - summary: >-
      CLAUDE.md shape section says onKey reads e.code; Wordfall reads e.key for letters, a choice recorded in the spec Design Notes.
    evidence: |-
      Found in follow-up pass 2 by the intent, blind-hunter and edge-case layers. The fix edits CLAUDE.md, an agent-context file, so it is deferred; a game author following the shape doc would expect letters from e.code.
    location: >-
      CLAUDE.md
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no typing game. The user wants one in a single HTML file on a canvas: words fall from the top at random x, the player types them, the first word whose prefix matches is locked as the target with its typed letters highlighted, a completed word scores its length, a word reaching the bottom costs 1 of 5 lives, spawns start every 2 s and get 5% faster every 10 words, Backspace works, and an end screen shows score, words per minute and accuracy. Stretch: a Hungarian word list toggle.

**Approach:** Add `wordfall.html` (original name and look) in the repo's shared canvas shape, plus `tests/test-wordfall.mjs` driving it through `tests/harness.mjs`. Words move continuously by `dt` (no fixed step needed). The stretch goal is in scope.

## Boundaries & Constraints

**Always:**
- One self-contained HTML file, canvas `480x640`, vanilla JS, inline CSS, exactly one bare `<script>`; top-level `let` state; `reset()`, `step(dt)` (ms), read-only `render()`; `onKey(e)` via `document.addEventListener('keydown')`; rAF `frame` loop with dt capped at 100 ms.
- Two top-level arrays: `EN` = 200 unique common English words, `/^[a-z]+$/`; `HU` = 200 unique common Hungarian words, lowercase, may contain `áéíóöőúüű`. `lang` (`'en'` or `'hu'`) picks the list; default `'en'`.
- States `ready` → `playing` → `over`. `Enter` starts from `ready` and restarts from `over`. `KeyL` toggles `lang` only in `ready` and `over`; the change applies to the next game.
- Words: `{ text, x, y }` in an array in spawn order. On start one word spawns at once, then one each time `spawnT` reaches the interval. Interval = `2000 * 0.95 ** Math.floor(completed / 10)` ms. Fall speed 50 px/s. `x` random so the word (fixed advance `CHAR_W` per char) fits within 10 px of both edges.
- Typing: a key counts as a letter when `e.key` is one character matching `/^\p{L}$/u` with no Ctrl/Meta/Alt and not `e.repeat`; it is lowercased and appended to `buffer`. Control keys use `e.code` (`Backspace`, `Enter`, `KeyL`, `Space`).
- Lock: while no target, after each buffer change the target becomes the first word (spawn order) whose text starts with `buffer`. A locked target stays locked until completed, it reaches the bottom, or `buffer` is emptied.
- A letter key is correct when, after it, a target is locked and `buffer` is a prefix of its text; otherwise it is wrong. `accuracy = round(100 * correct / (correct + wrong))`, `0` when no letters were typed.
- `buffer === target.text` completes it: word removed, `score += text.length`, `completed++`, buffer cleared, target cleared.
- Backspace (repeat allowed, `preventDefault`) drops the last buffer char; emptying the buffer clears the target. It never changes the correct/wrong counts.
- A word whose `y` reaches the danger line `600` is removed and costs 1 life (start 5); if it was the target, buffer and target clear. At 0 lives state is `over`.
- `wpm = round(completed / (playMs / 60000))`, `0` when `playMs` is 0; `playMs` counts only `playing` time.
- Render: target's typed prefix in a highlight colour, rest normal; a mismatching buffer shows in an error colour on the input line under the danger line; HUD shows score, lives and language. Over screen draws `Score: N`, `WPM: N`, `Accuracy: N%`. `#status` (`aria-live="polite"`) is written only on change.

**Never:** dependencies, external assets, `setInterval`, audio, storage, touch/on-screen keyboard, accent-insensitive matching, a spawn-interval floor, the look or name of an existing typing game, editing `tests/harness.mjs` or other games.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Start | `ready`, Enter | `playing`, 1 word on screen | — |
| Lock first | words `cat`, `car` (that order), type `c` | target `cat`, correct 1 | — |
| Locked stays | target `cat`, other word `car`, type `a`,`r` | target still `cat`, `r` wrong | — |
| Complete | target `cat`, buffer `ca`, type `t` | `cat` gone, score +3, completed +1 | — |
| No match | no word starts with `x`, type `x` | buffer `x`, no target, wrong 1 | — |
| Backspace | buffer `c`, target `cat` | buffer empty, no target | empty buffer: no-op |
| Bottom | word reaches y 600 | removed, lives -1; target/buffer clear if it was target | — |
| Last life | lives 1, word reaches bottom | state `over` | — |
| Spawn ramp | completed 10 | interval 1900 ms; completed 20 → 1805 ms | — |
| Ignored keys | key repeat letter, Ctrl+letter, digit | no buffer change, no count | — |
| Hungarian | `lang` `hu`, word `kő`, type `k`,`ő` | completes, score +2 | — |
| Language toggle | `KeyL` in `ready`/`over` | `lang` flips; in `playing` ignored, `l` is a letter | — |
| End stats | over after 2 words in 60 s, 9 correct, 1 wrong | WPM 2, Accuracy 90% | — |

</intent-contract>

## Code Map

- `gapwing.html` -- template canvas game: constants block, `reset`, `step`, `onKey`, `setText` (write-on-change), read-only `render`, `frame` with dt cap 100 ms, `#status`/`#hint` markup and CSS.
- `tests/harness.mjs` -- `load(file, globals)`; `run(code)` reaches top-level state; `key(code, repeat)` sends only `{code, repeat}` so letter tests call `listeners.keydown({...})` with `key` set; `texts` collects `fillText` strings; `measureText` returns undefined (hence fixed `CHAR_W`, no `measureText`).
- `tests/test-gapwing.mjs` -- assertion style to follow (plain `assert/strict`, comments per rule, markup regex on canvas size).
- `README.md` -- game table (line ~17), play links (~21), clone list (~23), controls sections (~143-171), test command (~180); Wordfall goes after Twofold.
- `CLAUDE.md` -- game list and count ("eleven" → "twelve"), test list, test command; Wordfall after Twofold. `docs/CODEBASE_MAP.md` is cartographer output: not edited here.
- `.github/workflows/test.yml` -- globs `tests/test-*.mjs`, no edit.

## Tasks & Acceptance

**Execution:**
- `wordfall.html` -- build the game per the contract: `EN`/`HU` arrays, state, `reset`, `spawn`, `step`, `type(ch)`, `backspace`, `onKey`, `render`, `frame` -- the requested game.
- `tests/test-wordfall.mjs` -- assert every matrix row plus list sizes/uniqueness/charsets, canvas size, one bare script, read-only `render()` and the over-screen texts -- repo convention: every game ships a self-check.
- `README.md`, `CLAUDE.md` -- add Wordfall to every list, controls section and test command in alphabetical place; bump counts -- repo rule on listing games.

**Acceptance Criteria:**
- Given the page loads, when nothing is pressed, then the ready screen shows the title, the current language and "Enter to start", and nothing falls.
- Given a game in progress, when the player types a word's letters in order, then the letters highlight on that word as typed and the word disappears on the last letter.
- Given a game over, when Enter is pressed, then a new game starts with score 0, 5 lives and the chosen language.

## Spec Change Log

- 2026-12-01 — superseded: "storage" under Never (line 74). Wordfall now keeps one best score for both word lists in `localStorage['wordfall-best']`, shown on the ready and game-over screens and in the game-over status; see `spec-saved-best-scores.md`.

## Review Triage Log

### 2026-11-29 — Review pass
- verdicts: 26 findings — high 0, medium 1, low 15, false 6, maybe-false 4
- findings:
  - `[medium]` `[patch]` (intent-alignment) `EN` was an alphabetical run `about`..`paper`: nothing from q–z, and the, you, with, water, year missing — confirmed by letter count. Replaced with 200 everyday words across the alphabet including those.
  - `[false]` `[reject]` (intent-alignment) With `care` spawned before `car`, typing `car` locks `care` — the intent says the first word whose prefix matches is locked; this is that rule.
  - `[false]` `[reject]` (intent-alignment) WPM is words finished per minute, not chars/5 — the intent says words per minute; the README states the meaning. No defect.
  - `[maybe-false]` `[defer]` (intent-alignment) Real browser keyboards, dead keys and IME never run — settle with a browser run on real layouts; deferred medium (unverified).
  - `[false]` `[reject]` (intent-alignment) `CHAR_W` spacing vs the real font is unchecked — same claim as the blind-hunter font row; refuted there.
  - `[low]` `[reject]` (intent-alignment) L switches only between games — the intent does not say when; changing it edits this spec.
  - `[low]` `[patch]` (verification-gap) Word letters after a mismatch were never colour-checked — test now asserts the word's `a` is `COL.text` with buffer `cx`.
  - `[low]` `[patch]` (verification-gap) The input line's matching colour was never observed — test now asserts `ca` is `COL.hit`.
  - `[low]` `[patch]` (verification-gap) Space `preventDefault` was unpinned — test asserts Space during play prevents default and types nothing.
  - `[false]` `[reject]` (verification-gap) The `return` after game over is untested — the reviewer found no visible effect: a stray spawn sits under the overlay and `start()` clears it.
  - `[low]` `[defer]` (blind-hunter) `docs/CODEBASE_MAP.md` has no Wordfall — fix edits agent-context; deferred to a cartographer re-map.
  - `[false]` `[reject]` (blind-hunter) Spec missing from the change — the spec is committed with the change at finalize.
  - `[maybe-false]` `[defer]` (blind-hunter) AltGr letters dropped, README overclaims layouts — cannot confirm Windows AltGr keydown fields here; deferred medium (unverified), grouped with the edge-case AltGr row.
  - `[low]` `[patch]` (blind-hunter) Numpad Enter cannot start; `KeyL` is physical on Dvorak — Numpad Enter now accepted (the Dvorak part is the edge-case Dvorak row, rejected).
  - `[low]` `[patch]` (blind-hunter) Hint said L works "before a game" though it works on game over too; "Magyar" vs "Hungarian" in an `lang="en"` page — hint now "between games", `LANG_NAME.hu` = 'Hungarian'. Untested Hungarian labels: no defect beyond the copy.
  - `[low]` `[reject]` (blind-hunter) Test `document` stubs accept any id — a rename of `#status` or `gameCanvas` is rare, and an id check adds a guard to three stubs.
  - `[low]` `[patch]` (blind-hunter) Dead keys, Space and keys in play untested — dead-key and Space tests added; Enter mid-game was already tested ("Enter restarted mid-game").
  - `[false]` `[reject]` (blind-hunter) A wider fallback font clips past `CHAR_W` — common monospace fonts advance 0.6 em, 13.2 px at 22 px, inside the 14 px cell.
  - `[low]` `[reject]` (edge-case-hunter) A word that spawns after the buffer was typed locks only on the next key — the spec ties locking to buffer changes; fixing edits this spec.
  - `[low]` `[patch]` (edge-case-hunter) Ctrl+L / Ctrl+Enter on start or game-over also switched language or started — Enter and KeyL now ignored with Ctrl/Meta/Alt there; tested.
  - `[low]` `[reject]` (edge-case-hunter) An `l` typed as the last life goes switches the next language — the game-over screen shows the language and one press reverts it; a guard adds timer state.
  - `[low]` `[patch]` (edge-case-hunter) Numpad Enter cannot start — grouped with the blind-hunter Numpad row; fixed and tested.
  - `[low]` `[reject]` (edge-case-hunter) On Dvorak the L hint names the wrong key — rare layout, and moving KeyL to `e.key` edits this spec's control-key rule.
  - `[maybe-false]` `[defer]` (edge-case-hunter) AltGr letters (e.g. í) cannot be typed on Windows — grouped with the blind-hunter AltGr row; deferred medium (unverified).
  - `[maybe-false]` `[defer]` (edge-case-hunter) IME/dead-key composition reporting `Process` never types — settle on real OS/IME setups; deferred medium (unverified).
  - `[low]` `[reject]` (edge-case-hunter) 199 correct + 1 wrong shows 100% — the spec says `round`; flooring edits this spec.

### 2026-11-29 — Review pass (follow-up)
- verdicts: 56 findings — high 0, medium 6, low 36, false 8, maybe-false 6
- findings:
  - `[false]` `[reject]` (intent-alignment) WPM is words finished per minute, not chars/5 — `carried`: the intent says words per minute and the README states the meaning.
  - `[false]` `[reject]` (intent-alignment) Spawn ramp read as interval x0.95 per 10 finished words — the intent says the interval shrinks 5% every 10 words, the contract fixes `2000 * 0.95 ** floor(completed / 10)`, and `interval()` matches.
  - `[false]` `[reject]` (intent-alignment) Bottom is the line at y=600, not the canvas edge — the contract names the danger line at 600.
  - `[false]` `[reject]` (intent-alignment) First match is spawn order, not lowest on screen — all words share a start height and speed, so the two coincide, and the contract says spawn order.
  - `[low]` `[reject]` (intent-alignment) Lock runs only when the buffer changes, not on spawn — `carried`: the spec ties locking to buffer changes; fixing edits this spec.
  - `[false]` `[reject]` (intent-alignment) The matching prefix stays lit after a typo — the contract asks for the typed prefix highlighted and a mismatching buffer in the error colour; both happen.
  - `[maybe-false]` `[defer]` (intent-alignment) AltGr letters rejected by the literal no-Ctrl/Alt rule — `carried`: AltGr row, already deferred medium (unverified).
  - `[low]` `[reject]` (intent-alignment) On game over, L changes the top-bar language while the finished game is still behind the overlay — real by code (the bar draws `lang`); cosmetic, a "Next language" line names the same choice, and keeping the old value adds state.
  - `[low]` `[defer]` (intent-alignment) `docs/CODEBASE_MAP.md` is not in the diff — `carried`: already deferred to a cartographer re-map.
  - `[false]` `[reject]` (intent-alignment) Extras beyond the intent (Numpad Enter, modifier filter, preventDefault, 30-letter tail, next-language line, hint, aria-label, README browser line) — none contradicts a contract rule, and the browser line fits the 2020-era `??` and `\p{L}` features named in it.
  - `[medium]` `[patch]` (intent-alignment) Deleting `playMs += dt` passes the tests, and the end-stat test sets state by hand — confirmed by sabotage. Test now asserts `step(1000)` in play gives `playMs` 1000.
  - `[low]` `[patch]` (intent-alignment) Deleting the end-screen `Score: N` draw passes because the top bar draws the same string — confirmed by sabotage. Test now requires two draws.
  - `[low]` `[patch]` (intent-alignment) Spawning low on the screen passes — confirmed by sabotage (y=590). Test now asserts `y === TOP`.
  - `[low]` `[patch]` (intent-alignment) Drawing every word at y=0 passes — confirmed by sabotage. Test now records and asserts positions.
  - `[low]` `[patch]` (intent-alignment) Drawing all letters at one x passes — confirmed by sabotage. Same position assertion.
  - `[low]` `[reject]` (intent-alignment) Removing the danger line passes — true by reading (no test records `fillRect`); the loss shows on first play and pinning it needs a new recorder.
  - `[low]` `[reject]` (intent-alignment) Moving the input line passes — true by reading (no assertion on its position); the move shows on first typing and pinning layout adds test code for an unlikely regression.
  - `[low]` `[reject]` (intent-alignment) Drawing lives off the canvas passes — true by reading (only the string is asserted); same reason as the input-line row.
  - `[medium]` `[patch]` (intent-alignment) Removing the rAF reschedule passes — confirmed by sabotage. Wiring test added.
  - `[low]` `[patch]` (intent-alignment) Removing `aria-live="polite"` passes — confirmed by sabotage. Markup assertion added.
  - `[maybe-false]` `[defer]` (intent-alignment) Hungarian and dead-key tests use ready-made key events — `carried`: real-browser and IME rows, already deferred medium (unverified).
  - `[false]` `[reject]` (intent-alignment) No test checks that words are common or that the Hungarian is correct — read all 200 `EN` and 200 `HU` entries: everyday words, Hungarian spellings and accents correct.
  - `[maybe-false]` `[reject]` (intent-alignment) Originality of the name "Wordfall" is unchecked — the repo cannot show whether another product uses it; settle with a name search. If true it is a name overlap only (low), with no copied rules or look.
  - `[low]` `[reject]` (intent-alignment) No test pins the banned APIs (setInterval, audio, storage, external assets) — grep finds none in `wordfall.html`; ban assertions guard an unlikely regression.
  - `[low]` `[defer]` (blind-hunter) `docs/CODEBASE_MAP.md` has no Wordfall — `carried`: already deferred.
  - `[maybe-false]` `[defer]` (blind-hunter) AltGr letters dropped — `carried`: already deferred medium (unverified).
  - `[low]` `[patch]` (blind-hunter) README says keys with Ctrl/Alt/Meta and repeats are ignored, but Backspace takes both — confirmed: Backspace returns before that filter, as the contract allows. README now limits the sentence to letters, Enter and L.
  - `[low]` `[reject]` (blind-hunter) L goes by physical key (Dvorak) — `carried`: Dvorak row. Its added Backspace-remap point is the edge-case remap row below, same route.
  - `[low]` `[reject]` (blind-hunter) A word spawning after matching letters were typed does not lock — `carried`: late-lock row. One Backspace re-runs the lock.
  - `[low]` `[reject]` (blind-hunter) An `l` typed just after death switches the language — `carried`: post-death `l` row.
  - `[low]` `[reject]` (blind-hunter) 199 right and 1 wrong shows 100% — `carried`: rounding row; the spec says `round`.
  - `[low]` `[patch]` (blind-hunter) README "speed-up every 10 words" reads as faster falling and "5% sooner" hides compounding — confirmed. Both places now say the gap between new words shrinks 5% each further 10 words; fall speed stays 50 px/s.
  - `[maybe-false]` `[defer]` (blind-hunter) Accent input is unproven although the README says accents work — `carried`: IME and AltGr rows, already deferred.
  - `[low]` `[reject]` (blind-hunter) Backspace removes one UTF-16 unit, so `İ` needs two presses — confirmed (`"İ".toLowerCase().length` is 2); neither list holds such a letter, so it only affects a rare typo, and the fix adds a branch.
  - `[medium]` `[patch]` (blind-hunter) Tests pass with the game loop unwired — confirmed by sabotage. Wiring test added.
  - `[low]` `[patch]` (blind-hunter) Tests miss spawn height and random word choice — confirmed by sabotage. Both asserted.
  - `[low]` `[patch]` (blind-hunter) Tests miss letter preventDefault, the 30-letter tail, top-bar language, "Next language", danger line and background clear — preventDefault, top-bar language and "Next language" now asserted; the other three are left (visible on first play, need new recorders).
  - `[low]` `[patch]` (blind-hunter) The Backspace relock test sets `target = null` by hand — confirmed. The state is now reached through real keys.
  - `[medium]` `[patch]` (verification-gap) Play time is never checked through `step()`, so WPM could always be 0 — assertion added.
  - `[low]` `[patch]` (verification-gap) Restart never checks `playMs` and `spawnT` reset — restart from non-zero clocks now asserts both are 0.
  - `[low]` `[patch]` (verification-gap) Nothing checks that only the locked target lights — a second word sharing the prefix is asserted unlit.
  - `[low]` `[patch]` (verification-gap) Letter positions are never checked — x, x+CHAR_W, x+2*CHAR_W on the word y asserted.
  - `[medium]` `[patch]` (verification-gap) rAF loop wiring unchecked — one call after load; `frame(0)` draws and queues another.
  - `[low]` `[patch]` (verification-gap) An untargeted buffer surviving another word falling is unchecked — case added.
  - `[low]` `[patch]` (verification-gap) Letter preventDefault unchecked — call count asserted.
  - `[low]` `[patch]` (verification-gap) L feedback half-checked — game-over "Next language" text and ready `#status` language now asserted.
  - `[low]` `[defer]` (verification-gap) (other finding) `docs/CODEBASE_MAP.md` does not mention Wordfall — `carried`: already deferred.
  - `[maybe-false]` `[defer]` (edge-case-hunter) AltGr letters dropped — `carried`: already deferred medium (unverified).
  - `[low]` `[reject]` (edge-case-hunter) A key remapped to Backspace keeps another `e.code` and does not erase — code matches `e.code` only (no real remap run); rare setup, and the fix adds a condition against the spec control-key rule.
  - `[low]` `[reject]` (edge-case-hunter) A two-unit letter is half-erased by Backspace — same defect and reason as the blind-hunter `İ` row.
  - `[medium]` `[patch]` (edge-case-hunter) `/` and `'` were not prevented in play, so Firefox Quick Find could take the keystrokes while words fell — confirmed by code, and Mozilla support answers say both keys open Quick Find outside text fields (not run in Firefox). Every plain one-character key is now prevented during play; tested.
  - `[low]` `[reject]` (edge-case-hunter) Post-death `l` switches language — `carried`: post-death `l` row.
  - `[low]` `[reject]` (edge-case-hunter) Dvorak: physical KeyL is not `l` — `carried`: Dvorak row.
  - `[low]` `[patch]` (edge-case-hunter) The game-over `#status` left out the language, so L gave a screen reader no feedback — confirmed. It now names the next language and L; tested.
  - `[low]` `[reject]` (edge-case-hunter) 199 right and 1 wrong shows 100% — `carried`: rounding row.
  - `[false]` `[reject]` (edge-case-hunter) (claim) an older `car` keeps the lock while the player types `cat` — `carried`: care/car row; this is the first-match lock the intent asks for.

### 2026-11-29 — Review pass (follow-up 2)
- verdicts: 42 findings — high 0, medium 1, low 32, false 4, maybe-false 5
- findings:
  - `[low]` `[patch]` (intent-alignment) Enter-mid-game check passes whether Enter restarts or is ignored (label said restarted). Code ignores Enter in play, so the check was weak. Action: score, lives and word y pinned across Enter; message now says ignored. Same defect as the verification-gap row below.
  - `[low]` `[patch]` (intent-alignment) Hungarian row ran with lang 'en'. Action: lang set to 'hu' for the row and back to 'en' after. Residual: the kő check never reads lang (setWords supplies the word), so the precondition is set but inert.
  - `[low]` `[reject]` (intent-alignment) Spawn catch-up (two spawns in one step) untested. Reachable only once interval drops under about 100 ms, after roughly 590 finished words; no human reaches it (spawns pass 6 a second by 500 finished, lives run out first). Contract says 'each time spawnT reaches the interval', so a cap changes the rule. Left to the user.
  - `[low]` `[reject]` (intent-alignment) Input line position under the danger line not asserted; a mutant moving it passes. Visible on first play; pinning layout needs a position recorder for fillText. Same reason as the pass-1 row.
  - `[low]` `[reject]` (intent-alignment) carried: Never list and top-level let not asserted by tests; file complies by grep. Ban assertions guard an unlikely regression.
  - `[low]` `[reject]` (intent-alignment) Colour test calls type() and backspace() directly, skipping onKey. onKey paths are covered by the key tests; the colour test checks render output only.
  - `[false]` `[reject]` (intent-alignment) End-stats row injects counters instead of 60 s of play. Refuted: playMs advance is asserted through step(1000), and wpm() and accuracy() are asserted at 60000 ms with 9 correct and 1 wrong. Both halves are covered.
  - `[maybe-false]` `[defer]` (intent-alignment) carried: AltGr Ctrl+Alt never tested and README overclaims layouts. Carried AltGr row, deferred medium (unverified).
  - `[low]` `[defer]` (intent-alignment) carried: docs/CODEBASE_MAP.md not updated. Carried map row.
  - `[false]` `[reject]` (intent-alignment) carried: spec file had unstaged edits and is not in the patch. Refuted: the spec is the run record and is committed at finalize.
  - `[low]` `[defer]` (intent-alignment) CLAUDE.md shape section says onKey reads e.code; Wordfall reads e.key for letters, a choice recorded in the spec Design Notes. New deferred item: the fix edits CLAUDE.md, an agent-context file. Grouped with the blind-hunter and edge-case shape rows.
  - `[low]` `[patch]` (verification-gap) Enter mid-game restart passes the suite. Same defect as the intent row above; fixed with the same assertion change. Sabotage (Enter restarts in play) caught.
  - `[low]` `[patch]` (verification-gap) Ctrl, Meta and Alt + letter preventDefault unpinned; the count loop covered plain keys only. Action: counting stub per modifier, asserts 0. Sabotage (modifier gate dropped) caught.
  - `[low]` `[patch]` (verification-gap) Backspace with a modifier untested, although README says Backspace works either way. Action: Ctrl+Backspace on 'ca' gives 'c'. Sabotage (Backspace gated on plain) caught.
  - `[low]` `[patch]` (verification-gap) Enter auto-repeat on ready and over untested. Same defect as the blind-hunter row. Action: held Enter on game over leaves state over and score 7. Sabotage (Enter repeat allowed) caught.
  - `[low]` `[defer]` (verification-gap) carried: docs/CODEBASE_MAP.md. Carried map row.
  - `[maybe-false]` `[defer]` (verification-gap) carried: AltGr on Windows drops letters. Carried AltGr row, deferred medium (unverified).
  - `[maybe-false]` `[defer]` (verification-gap) carried: IME and dead-key composition reporting Process never types. Carried IME row, deferred medium (unverified).
  - `[low]` `[defer]` (blind-hunter) carried: docs/CODEBASE_MAP.md has no Wordfall. Carried map row.
  - `[false]` `[reject]` (blind-hunter) carried: spec not in the change. Refuted: spec committed at finalize.
  - `[medium]` `[patch]` (blind-hunter) Prefix-shadowed words: EN 19 pairs, HU 5 pairs (scan confirmed). A shorter word spawned earlier takes the lock; typing 'them' completes 'the' and leaves 'm' wrong. Action: lists rebuilt so no word prefixes another. EN drops the, be, do, go, man, to, us, we, young, your and gains animal, because, before, bring, garden, girl, morning, sister, summer, winter. HU swaps fa to fű, hall to tanul, borsó to uborka, haj to nyak. Pair scan now 0 and 0; no-prefix test added. 'the' is gone and 'there' kept: the implementer's call, residual for the user.
  - `[low]` `[patch]` (blind-hunter) Spawned word does not lock until the next letter or Backspace. A code fix (lock after spawn) would break the spec's lock rule, 'after each buffer change', so it is not applied. Action: README clause says so. Grouped with the edge-case rows on the same claim.
  - `[maybe-false]` `[defer]` (blind-hunter) carried: AltGr and Option letters dropped. Carried AltGr row, deferred medium (unverified).
  - `[low]` `[reject]` (blind-hunter) ő and ű words need a Hungarian layout. Contract allows áéíóöőúüű in HU, so the list is Hungarian by design, and README already says accents must match. A layout note would be docs only, not a defect against the contract.
  - `[low]` `[reject]` (blind-hunter) carried: L read by physical key on Dvorak. Carried Dvorak row; the contract lists KeyL as a control key on e.code.
  - `[low]` `[reject]` (blind-hunter) Unbounded spawn loop: interval underflows toward 0 and the while loop can run without end at very high counts. Unreachable by a human typist (spawns pass 6 a second by 500 finished, lives go first). A cap changes the contract's catch-up rule, so it is the user's call. Residual risk. Grouped with the intent catch-up row and the edge-case row.
  - `[low]` `[reject]` (blind-hunter) Words overprint once interval is under about 0.3 s (around 360 finished words). Contract says random x with no overlap rule; an overlap or lane rule is a new design call.
  - `[low]` `[patch]` (blind-hunter) Canvas id unpinned. Confirmed: harness getElementById ignores the id, so renaming gameCanvas in the script passes. Action: markup assert on the canvas id and on the script's getElementById('gameCanvas'). Sabotage caught.
  - `[low]` `[patch]` (blind-hunter) Enter auto-repeat untested on ready and over. Same defect as the verification-gap row. Fixed; sabotage caught.
  - `[low]` `[reject]` (blind-hunter) Feedback is canvas-only and colour-only: target and typed letters exist only on the canvas, and #status announces lives and game over only. Contract sets the visual cues (prefix highlight, error colour). A per-key readout is a new feature, and sibling canvas games share the gap. Residual risk.
  - `[low]` `[defer]` (blind-hunter) Shape docs out of step: CLAUDE.md shape says onKey reads e.code; Wordfall reads e.key for letters. Same as the intent row; grouped into the new deferred item.
  - `[low]` `[reject]` (blind-hunter) Two-letter words inflate WPM. Contract says 200 common English words and words per minute, with no minimum length. Not a defect against the contract.
  - `[low]` `[reject]` (blind-hunter) No blur pause: the game keeps running when the window loses focus but stays visible. README documents no pause; a pause on blur is a new feature.
  - `[low]` `[reject]` (edge-case-hunter) Spawn loop explodes past about 2300 completions with no cap. Same as the blind-hunter spawn-loop row; refused for the same reason. Cap is the user's call.
  - `[maybe-false]` `[defer]` (edge-case-hunter) carried: AltGr letters with ctrl+alt dropped on Windows. Carried AltGr row, deferred medium (unverified).
  - `[low]` `[reject]` (edge-case-hunter) carried: Dvorak or Colemak L key does nothing. Carried Dvorak row; contract makes KeyL a control key.
  - `[low]` `[patch]` (edge-case-hunter) Typed buffer matching a freshly spawned word does not lock until the next key. Same claim as the blind-hunter row. README clause only; the code fix contradicts the spec lock rule.
  - `[low]` `[patch]` (edge-case-hunter) Backspace leaves the buffer equal to a word on screen and does not complete it. Confirmed: backspace() had no completion check. Action: completion moved into complete(), called from type() and backspace(). Erase-to-complete test added; sabotage (backspace skips complete) caught.
  - `[low]` `[reject]` (edge-case-hunter) carried: Turkish dotted capital İ lowercases to two units. Carried İ row; neither list holds such a letter; typo-only; the fix adds a branch.
  - `[false]` `[reject]` (edge-case-hunter) carried: car spawned before cat locks car. Refuted: the contract's first spawn-order match rule. Carried first-match row.
  - `[low]` `[patch]` (edge-case-hunter) Spawn does not lock (claim form). Same as the blind-hunter and edge-case rows above; grouped; README clause applied.
  - `[low]` `[defer]` (edge-case-hunter) Shape claim: Approach says onKey is on e.code in the shared shape; Wordfall reads e.key for letters. Same as the intent row; grouped into the new deferred item.

## Design Notes

- Letters use `e.key` because `e.code` is the physical key and cannot yield `ő` or follow non-QWERTY layouts; control keys stay on `e.code` per the repo shape. Dead-key accents arrive as one composed `e.key`, so they work.
- "Words per minute" is read literally as words completed per minute of play, not the chars/5 typing-test measure.
- "Every 10 words" counts completed words, so the ramp follows the player's progress.
- "Backspace allowed" implies typos enter the buffer, so wrong letters are kept and must be erased; they are not silently rejected.

## Verification

**Commands:**
- `node tests/test-wordfall.mjs` -- expected: exits 0.
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: all pass.

**Manual checks (if no CLI):**
- Open `wordfall.html` in a browser: words fall, typed prefix highlights, end screen shows the three stats, `L` flips to Hungarian on the ready screen.

## Auto Run Result

**Summary:** Added Wordfall, an original falling-words typing game on a 480x640 canvas, with 200-word English and Hungarian lists (L toggles between games), sticky first-match target lock, per-letter highlight, 5 lives, a 2 s spawn interval shrinking 5% per 10 finished words, Backspace, and an end screen with score, WPM and accuracy.

**Files changed:**
- `wordfall.html` -- the game.
- `tests/test-wordfall.mjs` -- covers every matrix row plus lists, markup, colours, frame cap, live-region writes and key filters.
- `README.md` -- game table, play link, clone list, controls section, test command.
- `CLAUDE.md` -- game count, lists and test command.

**Review findings:** 26 findings; 8 rows patched in 6 entries (1 medium: English list; 5 low: two colour tests, Space/dead-key tests, Numpad Enter, copy, modifier chords). Deferred: codebase map (low), AltGr (medium unverified), IME composition (medium unverified), real-keyboard run (medium unverified). Rejected with reasons in the triage log: care/car lock, WPM meaning, font clipping, L timing, return-after-over, spec-not-in-diff, id stubs, late lock, post-death `l`, Dvorak, rounding.

**Follow-up review recommendation:** `false`. Patched: high 0, medium 1, low 5 entries.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 12 suites pass after the patches. Implementer's mutants failed the tests for each patched rule. No real-keyboard browser run.

**Residual risks:** AltGr and IME input on some OS/layouts untested; `docs/CODEBASE_MAP.md` needs a cartographer re-map.

### Follow-up review pass (2026-11-29)

**Summary:** Two small behaviour fixes, two README corrections and a round of test hardening.
- In play, every plain one-character key now calls `preventDefault`, so `/` and `'` cannot open Firefox Quick Find.
- The game-over `#status` now names the next game's language and says L switches it.

**Files changed:**
- `wordfall.html` -- the two fixes above.
- `tests/test-wordfall.mjs` -- closed gaps in play time, restart clocks, loop wiring, draw positions, target-only highlight, spawn height and word choice, buffer survival, preventDefault, language feedback, end-screen score, `aria-live`; the relock case now uses real keys.
- `README.md` -- spawn-speed wording and which keys ignore modifiers and repeats.

**Review findings:** 56 findings. 23 rows patched in 16 entries. 8 rows deferred, all `carried` or restating an existing deferred item, so no new `deferred` items. 25 rows rejected; each reason is in the triage log.
- Medium entries patched (3): play time untested, game loop wiring untested, Firefox Quick Find.
- Low entries patched (13): restart clocks, target-only highlight, draw positions, untargeted buffer, letter preventDefault, L feedback tests, end-screen score assertion, spawn height and word choice, `aria-live` assertion, relock test, two README corrections, game-over `#status` language.

**Follow-up review recommendation:** `false`. Patched entries: high 0, medium 3, low 13.

**Verification:**
- All 12 `tests/test-*.mjs` suites pass.
- Sabotage check: 18 one-line breaks of `wordfall.html` all passed the old tests. After the patches, those 18 (the preventDefault one retargeted to the new code) and 2 more for the new fixes all fail the tests.
- No run in a real browser or on a real keyboard in this pass. The Quick Find fix rests on Mozilla's documented behaviour and the stub tests.
- Process deviation, both passes: the workflow requires blocking subagents, but the host ran them in the background and resumed the run when each finished.

**Correction to the first pass:** its result said "8 rows patched in 6 entries" and "medium 1, low 5". Its triage log shows 9 patched rows in 7 entries: medium 1, low 6. The verdict counts line in that log is correct, and the recommendation is unaffected.

**Residual risks:** AltGr and IME input are untested (deferred); the Design Notes statement that dead-key accents arrive as one composed `e.key` is likewise unproven. `docs/CODEBASE_MAP.md` still needs a cartographer re-map.

### Follow-up pass 2 (2026-11-29)

**Summary:** Closed the test holes the pass-3 reviewers found, fixed two behaviour gaps (word lists that trap the player; Backspace not finishing a re-typed word) and clarified one README sentence.

**Files changed:**
- `wordfall.html` -- word lists rebuilt with no prefix pairs; the completion check moved into `complete()`, called from `type()` and `backspace()`.
- `tests/test-wordfall.mjs` -- Enter mid-game, Hungarian precondition, modifier preventDefault, Ctrl+Backspace, Backspace-to-complete, held Enter on game over, prefix-free lists, canvas id.
- `README.md` -- one clause: a word that falls in after its start was typed locks on your next letter or Backspace.

**Review findings:** 42 rows. 13 patched in 9 entries (medium 1, low 8). 11 deferred: 8 carried and not re-appended, 3 new that map to one new deferred item (CLAUDE.md shape). 18 rejected, reasons in the triage log.

**Follow-up review recommendation:** `false`. Patched entries: high 0, medium 1, low 8.

**Verification:**
- All 12 `tests/test-*.mjs` suites pass.
- Eight new sabotage breaks each fail the tests: Enter restarts in play, Ctrl+Backspace ignored, backspace skips complete(), type skips complete(), prefix word back in the list, renamed getElementById, modifier+letter prevented, held Enter restarts on game over. The 20 earlier breaks are still caught.
- Pair scan: EN 0, HU 0.
- The Hungarian `lang` precondition cannot be sabotage-checked, because the kő check never reads `lang`.
- No real-browser or real-keyboard run.

**Residual risks:**
- 'the' removed from EN to clear prefix traps; 'there' kept. If 'the' should stay, drop them, then, these, they and there instead. User's call.
- Spawn count has no cap: past about 2000 finished words a spawn loop can flood or hang. A cap changes the contract's catch-up rule, so it is the user's call.
- Canvas-only feedback: no screen-reader readout of the target or typed letters (shared with other canvas games).
- AltGr, IME and real keyboards untested; docs/CODEBASE_MAP.md still lacks Wordfall.
