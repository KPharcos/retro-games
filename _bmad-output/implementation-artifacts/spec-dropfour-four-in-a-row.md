---
title: 'Dropfour: four-in-a-row against an alpha-beta computer'
type: 'feature'
created: '2026-11-30'
status: 'done'
baseline_revision: 'a1daa3576bdaf1f8f998306941f0b5f2f06fc1b2'
review_loop_iteration: 0
followup_review_recommended: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      The node suite never runs Dropfour in a real browser, so the fall animation, win ring, pointer column mapping, focus moves, aria-live announcements and the main-thread freeze during the search are unchecked outside stubs.
    evidence: |-
      Review pass 1 (intent-alignment). Tests use a recording canvas proxy, a fixed getBoundingClientRect and stubbed timers. The implementer took one headless Chrome screenshot of a staged position before the review patches. Settle with a browser run at phone and desktop width, Hard difficulty timing on a slow device, and a screen reader pass.
    location: >-
      dropfour.html (render, pointerdown, focus in render)
    severity: medium (unverified)
  - summary: >-
      docs/CODEBASE_MAP.md is stale for Dropfour: the spec tree line says "status: in-progress at implementation; no review passes yet", total_files is still 44, and the HUD gotcha says the canvas games draw their score though Dropfour has none.
    evidence: |-
      Review pass 1 (blind-hunter, verification-gap). grep shows line 3 `total_files: 44`, line 144 the in-progress note, line 522 the score claim. Agent-context doc; refresh with the cartographer.
    location: >-
      docs/CODEBASE_MAP.md:3, docs/CODEBASE_MAP.md:144, docs/CODEBASE_MAP.md:522
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md says one headless Chrome screenshot was checked at implementation, a claim no spec or test records.
    evidence: |-
      Review pass 1 (blind-hunter). The implementer's report says it took the screenshot; nothing in the repo keeps it. Agent-context doc; reword at the next cartographer refresh.
    location: >-
      docs/CODEBASE_MAP.md:538
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no gravity four-in-a-row game. The user wants one in a single HTML file: 7 columns x 6 rows, click a column or press 1-7 to drop a disc with a short fall animation, a computer opponent using minimax with alpha-beta pruning (depth 5, heuristic over every window of 4 plus a centre-column bonus) run inside a `setTimeout` behind a "thinking..." indicator, win detection on rows, columns and both diagonals with the winning four highlighted, a draw when the board fills, and board logic as pure functions with unit tests for win detection. Stretch: difficulty select (depth 2 / 5 / 7) and move history with undo.

**Approach:** Add `dropfour.html` under the original name "Dropfour" (folk-game rules; no product's name, art or blue-frame/red-yellow look) plus `tests/test-dropfour.mjs` driving it through `tests/harness.mjs`. A canvas game with `step(dt)` and a rAF `frame` loop (the loop drives the fall), DOM controls beside it. Both stretch goals are in scope.

## Boundaries & Constraints

**Always:** exactly one bare `<script>`; top-level `let` state; `reset()`, `step(dt)` (ms), read-only `render()`; `onKey(e)` on `e.code` via `document.addEventListener`; canvas clicks via one document `pointerdown` listener (column from `getBoundingClientRect`), buttons via one document `click` listener, the select via one document `change` listener. Board = 42-element array of `0` (empty), `1` (human) or `2` (computer), index `r*7+c`, row 0 at the top. Pure rules (`dropRow(board, col)` → lowest empty row or `-1`; `winLine(board)` → the 4 indices of a complete line or `null`; `isFull(board)`; `evaluate(board)` heuristic for player 2; `bestMove(board, depth)` → column for player 2, or `-1` when the game is over) never touch the DOM, state, timers or `Math.random`, and never mutate input. Heuristic per window of 4 holding no disc of the other side: 3 own + 1 empty +5, 2 own + 2 empty +2; 3 opponent + 1 empty −4; +3 per own disc in the centre column. Terminal scores: computer win `1e6 + remaining depth`, human win `−1e6 − remaining depth` (faster wins, slower losses), draw `0`. Columns are searched centre-out `[3,2,4,1,5,0,6]`; ties keep the earlier column in that order. The human always moves first. `moves` (array of columns) is the history; undo pops the last move, and pops again if that leaves the computer to move, so the human is always to move after an undo; it rebuilds `board` from `moves`, clears any pending computer timer and is ignored while a disc falls or with no moves. Difficulty `<select id="depth">` offers 2 / 5 / 7, default 5, read when the computer's timer fires (applies from the next computer move, no new game). New game (button or `KeyN`) clears the board and any pending timer. Input (column click, `Digit1`–`Digit7`, `Numpad1`–`Numpad7`) is ignored while a disc falls, while the computer thinks, after the game ends, and on full columns; key repeat and Ctrl/Meta/Alt are ignored. `#status` is `aria-live="polite"`, written only on change; it shows "Computer is thinking..." during the timer, names each computer column, and announces the result. The winning four is drawn with a ring and a centre mark, not colour alone. Disc colours differ in luminance.

**Never:** Web Workers, `setInterval`, audio, external assets, `localStorage`, emoji, two-player mode, board sizes other than 7x6, a computer-first toggle, a score tally, `Math.random` in the AI.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Human drop | human to move, key `Digit4` | a disc falls in column 4 and lands on the lowest empty row after a fall shorter than 0.5 s; then the thinking status shows and one computer timer is set | — |
| Computer reply | timer fires | `bestMove(board, depth)` disc falls; on landing, status names the column and "Your move." | — |
| Busy input | disc falling or computer thinking | clicks and keys do nothing | — |
| Full column | column with 6 discs | nothing happens | — |
| Horizontal / vertical / both diagonal wins | four in a line | `winLine` returns those 4 indices; game over; status "You win!" or "Computer wins." | — |
| Row wrap | discs at c=4..6 of row r and c=0 of row r+1 | `winLine` → `null` | — |
| Draw | 42nd disc lands, no line | status "Draw."; input ignored | — |
| Immediate win / block | computer can win now / human threatens to win next | `bestMove` wins now / blocks | — |
| Over board | complete line or full board | `bestMove` → `-1` | — |
| Undo | after a human+computer pair, game over, or while thinking | board back to the last human-to-move position, timer cleared | ignored while falling or with no moves |
| Difficulty | select changes to 7 mid-game | next computer move uses depth 7 | — |
| Keys | `KeyN`, `KeyU`; repeat or modifier | new game / undo; ignored | — |

</intent-contract>

## Code Map

- `wordfall.html:154-259` -- canvas template: `setText(id, v)` change-only writes, `frame(t)` with `step(Math.min(t - last, 100))`, `render()` drawing then writing `#status`, `role="img"` canvas, hint line.
- `crossline.html` -- minimax/alpha-beta pattern (`value`, `getBestMove`), buttons CSS (`.buttons`, `:focus-visible`, forced-colors block), document `click` delegation by `t?.id`, `onKey` repeat/modifier filter.
- `tests/harness.mjs` -- `load(file, globals)`; globals override `document`, `setTimeout`, `clearTimeout`, `Math`; `run(code)` reads top-level `let`.
- `tests/test-crossline.mjs:34-75` -- `makeDoc()` pattern asserting ids exist in markup; extend with a canvas element (`getContext`, `getBoundingClientRect`) and `value` for the select.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- every game list, play link, controls section, test command and map section; Dropfour goes alphabetically between Crossline and Echopad. CI globs tests, no edit.

## Tasks & Acceptance

**Execution:**
- `dropfour.html` -- pure rules block, shell (`reset`, `drop(col)`, `step`, computer timer, `undo`, `onKey`, listeners), canvas `render()` with column numbers, falling disc, win ring and thinking text, DOM controls (New game, Undo, depth select, `#status`, `#history`, hint) -- the requested game.
- `tests/test-dropfour.mjs` -- assert every matrix row: `winLine` on all four directions at edge positions plus the row wrap and a non-line, `dropRow`/`isFull`, `bestMove` win/block/−1/purity, depth 7 search under 2 s, shell flows through stubbed timers and `step` -- repo convention.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- add Dropfour to every list in alphabetical place, bump counts to thirteen -- repo listing rule.

**Acceptance Criteria:**
- Given the page loads, when nothing is pressed, then an empty board, depth 5 selected, Undo disabled and status "Your move. Press 1-7 or click a column." show.
- Given a game in progress, when New game is pressed mid-think, then the board clears and the pending computer move never lands.
- Given `#history`, when moves are made or undone, then it lists the moves in order as numbered pairs of columns (human first).

## Spec Change Log

## Review Triage Log

### 2026-11-30 — Review pass
- verdicts: 29 findings — high 0, medium 3, low 21, false 4, maybe-false 1
- findings:
  - `[false]` `[reject]` (intent-alignment) Renamed from "Connect Four" to "Dropfour" — repo convention gives every game an original name with folk-game rules (Crossline for tic-tac-toe); the rules and board are the requested ones.
  - `[false]` `[reject]` (intent-alignment) Page freezes while the search runs — the intent names `setTimeout` as the mechanism; a pruned depth-7 search is 7-21 ms in Node (6,845 search calls), so no perceptible freeze occurs.
  - `[maybe-false]` `[defer]` (intent-alignment) Tests never run in a real browser — settle with a browser and screen-reader pass; deferred medium (unverified).
  - `[low]` `[reject]` (intent-alignment) Only one four is ringed when a disc completes two lines or five in a row — the intent says "highlight winning four"; rare, and the fix adds a second line search to render.
  - `[false]` `[reject]` (intent-alignment) Undo pops a human+computer pair, not one ply — a defensible reading the spec fixes; one-ply undo would hand the human the computer's turn.
  - `[low]` `[reject]` (edge-case) Multi-line win rings only the first window — same root and reason as the intent-alignment row above.
  - `[low]` `[patch]` (edge-case) Focus stranded on disabled Undo after KeyU/KeyN — `render()` now moves focus to `#new` when `#undo` turns disabled while focused; click-only line removed.
  - `[low]` `[patch]` (edge-case) A second undo in a row is not announced — undo note now names the moves left on the board.
  - `[false]` `[reject]` (edge-case) Depth-7 wall-clock assert flaky in CI — measured about 20 ms against a 2 s bound (100x headroom); the new search-count bound pins pruning without timing.
  - `[low]` `[patch]` (blind-hunter) Stuck focus after N / U keys — same root as the edge-case focus row; same fix.
  - `[low]` `[patch]` (blind-hunter) Second undo not announced — same root as the edge-case undo row; same fix.
  - `[medium]` `[patch]` (blind-hunter) Human's own move and full-column presses never reach `#status`, so a screen-reader player cannot find full columns — status now "You played column N. Computer is thinking..." and "Column N is full.".
  - `[low]` `[patch]` (blind-hunter) Computer disc 2.75:1 against the light disc and called "dark" though lighter than the frame — colour `#238a7e` (about 3.5:1); hint, canvas label and README say "teal".
  - `[low]` `[reject]` (blind-hunter) No `prefers-reduced-motion` handling — a 0.45 s straight drop; the fix adds a matchMedia branch for a motion unlikely to trouble users.
  - `[low]` `[reject]` (blind-hunter) Falling disc briefly covers its column number — visible for a few frames as the disc enters from above; cosmetic.
  - `[low]` `[patch]` (blind-hunter) `delays[0] >= 0` passes a 0 ms delay — now asserts 250.
  - `[low]` `[patch]` (blind-hunter) Reference comparison only at depth 4 — added depth 5 on 20 late-game positions (full columns) and 5 early ones.
  - `[low]` `[defer]` (blind-hunter) CODEBASE_MAP stale (spec status, total_files, "draw their score") — agent-context doc; deferred.
  - `[low]` `[reject]` (blind-hunter) Spec Busy-input row conflicts with the Undo/Keys rows — the fix edits this build's spec; code follows the specific rows.
  - `[low]` `[defer]` (blind-hunter) Map's headless-Chrome claim not traceable — agent-context doc; deferred.
  - `[low]` `[patch]` (blind-hunter) README overstates the AI ("puts off a loss as long as it can") — now qualified as within its search depth.
  - `[low]` `[reject]` (blind-hunter) Undo stays enabled but does nothing while a disc falls — a 0.45 s window; the fix adds disabled-state logic for a rarely met moment.
  - `[medium]` `[patch]` (verification-gap) Falling-disc draw untested — ctx proxy records arcs and fill colour; asserts the disc is drawn light in its column, moves down between steps and stops on the bottom row.
  - `[low]` `[patch]` (verification-gap) Winning centre mark untested — asserts 4 centre marks with a line and none after undo.
  - `[medium]` `[patch]` (verification-gap) Alpha-beta cutoff untested — depth-7 empty-board search must stay under 50,000 calls (6,845 pruned, 960,792 unpruned).
  - `[low]` `[patch]` (verification-gap) Undo enabled with one move never checked — asserted after the first human disc lands.
  - `[low]` `[patch]` (verification-gap) Focus kept on a non-emptying undo never checked — asserted, plus the KeyU/KeyN focus path.
  - `[low]` `[patch]` (verification-gap) Disc colour assignment untested — asserts human light, computer teal, hole dark (filed defer; patched since the same recorder serves the fall test).
  - `[low]` `[defer]` (verification-gap, other) Map spec line says in-progress — same root as the blind-hunter map row; deferred with it.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: all suites pass.

## Auto Run Result

**Summary:** Added Dropfour, an original four-in-a-row game on a 7x6 canvas board. Click a column or press 1-7 (Digit or Numpad); the disc falls in under 0.5 s (rAF + `step(dt)`). The computer replies after a 250 ms `setTimeout` behind "Computer is thinking...", using alpha-beta minimax over every window of four plus a centre-column bonus, centre-out ordering, faster wins and slower losses. Wins across, down and both diagonals get a ring and centre mark; a full board is a draw. Pure rules (`dropRow`, `winLine`, `isFull`, `evaluate`, `bestMove`). Stretch goals in: Easy/Medium/Hard select (depth 2/5/7, default 5), a numbered move history and undo back to the last human-to-move position.

**Files changed:**
- `dropfour.html` -- the game.
- `tests/test-dropfour.mjs` -- pure-rule tests (all four win directions, row wrap, draw, win/block, purity, pruned vs unpruned reference at depths 4 and 5, search-count bound) and shell flows through stubbed timers.
- `README.md` -- game table, play link, clone list, controls section, test command.
- `CLAUDE.md` -- game count, lists and test command.
- `docs/CODEBASE_MAP.md` -- diagram, tree, module section, test notes, gotcha, navigation.

**Review findings:** 29 findings; 13 entries patched (3 medium: status announcements for own move and full columns, fall-draw test, pruning test; 10 low: focus on disabled Undo, repeated-undo announcement, disc contrast and wording, README AI wording, delay assert, depth-5 reference, centre-mark, Undo-enabled, focus-kept and colour tests). Deferred: real-browser run (medium unverified), stale map metadata (low), untraceable map screenshot claim (low). Rejected: rename (repo convention), freeze (search is ~20 ms), pair undo (spec reading), multi-line rings, reduced motion, disc over number, Undo during fall, CI timing flake, spec-row conflict (fix edits the spec).

**Follow-up review recommendation:** `true`. Patched: high 0, medium 3, low 10 entries. Unverified risk: the patched focus move inside `render()` and the new `#status` announcements have never run in a real browser or screen reader.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 13 suites pass after the patches. Implementer mutation runs failed the new tests for each patched rule (no centre mark, no fall draw, landed-at-once draw, swapped colours, no cutoff, Undo disabled below 2 moves, always-focus, 0 ms delay).

**Residual risks:** no real-browser, Safari/Firefox, touch or screen-reader run; a second press on the same full column repeats the same status text, so it is not re-announced.
