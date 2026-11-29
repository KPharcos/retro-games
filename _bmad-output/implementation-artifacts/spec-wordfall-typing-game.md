---
title: 'Wordfall: original falling-words typing game'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_revision: '46127382311c133e991ee06a7314f2bd55a7507a'
review_loop_iteration: 0
followup_review_recommended: false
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
