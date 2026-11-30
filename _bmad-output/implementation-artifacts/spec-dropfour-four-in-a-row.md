---
title: 'Dropfour: four-in-a-row against an alpha-beta computer'
type: 'feature'
created: '2026-11-30'
status: 'done'
baseline_revision: 'a1daa3576bdaf1f8f998306941f0b5f2f06fc1b2'
review_loop_iteration: 0
followup_pass: true
followup_review_recommended: false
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
  - summary: >-
      A scroll swipe that starts on Dropfour's canvas drops a disc, because the game acts on pointerdown before the browser knows the touch is a pan.
    evidence: |-
      Review pass 2 (edge-case, blind-hunter, verification-gap). Reproduced in headless Chrome touch emulation at 844x390: pointerdown, then pointercancel, the page scrolled 175 px and a disc dropped in column 4. Undo takes it back. This spec's contract and CLAUDE.md's shape rule both put a canvas game's pointer input on pointerdown, so the fix changes that rule. The pass-2 height cap keeps the board on screen at 844x390, but the status line and move list still need a scroll there. Settle by deciding whether the shape rule should let a canvas game act on click, or on pointerup with a pointercancel path.
    location: >-
      dropfour.html (pointerdown listener), CLAUDE.md (shape rule, pointer input)
    severity: medium
  - summary: >-
      docs/CODEBASE_MAP.md names Echopad before Dropfour in its change-listener line, against the repo's alphabetical rule.
    evidence: |-
      Review pass 2 (edge-case), confirmed at the line. Agent-context doc: refresh with the cartographer.
    location: >-
      docs/CODEBASE_MAP.md:519
    severity: low
  - summary: >-
      CLAUDE.md's shared game shape does not cover a timer outside step(dt); Dropfour is the only game using setTimeout, and reset and undo must clear it.
    evidence: |-
      Review pass 2 (blind-hunter). grep finds setTimeout in dropfour.html only. The intent asks for it. Agent-context file.
    location: >-
      CLAUDE.md (new games follow the shared shape)
    severity: low
  - summary: >-
      The test-dropfour.mjs paragraph in docs/CODEBASE_MAP.md is behind the test.
    evidence: |-
      Review pass 2 (verification-gap), confirmed. It names only the depth-4 reference and the draws/texts recording; it omits the depth-5 reference, the search-count bound, the call, arc, fill and stroke recording, and the pass-2 position, highlight, held-key, CSS-pin and game-flow checks. Agent-context doc.
    location: >-
      docs/CODEBASE_MAP.md:412
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md gives about 20 ms for a depth-7 search in Node, but the worst case measured is 208 ms.
    evidence: |-
      Found in review pass 2 while verifying the late-fall-start finding. Over 2,406 seeded random computer-to-move positions: median 4.3 ms, p99 58.9 ms, max 208.2 ms. About 20 ms holds for the empty board. A slow phone is unmeasured. Agent-context doc.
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

### 2026-11-30 — Review pass
- verdicts: 46 findings — high 0, medium 13, low 21, false 7, maybe-false 5
- findings:
  - `[low]` `[reject]` (intent-alignment) A full column writes "Column N is full." although the matrix says "nothing happens" — no disc, turn or board changes; pass 1 added the message so screen-reader players can find full columns; making the two agree means editing this spec. Left for the user to decide.
  - `[false]` `[reject]` (intent-alignment) Status still says thinking while the computer disc falls — the computer's turn is not over until the disc lands (not in `board`/`moves`, input still blocked); the contract's text during the timer and column name after the move both hold.
  - `[false]` `[reject]` (intent-alignment) Computer results carry a "Computer played column N." prefix — the contract asks the status to name each computer column and announce the result; one line does both.
  - `[false]` `[reject]` (intent-alignment) Additions not asked for — none breaks a Never rule; the opening status is required by an acceptance criterion; no bad outcome claimed.
  - `[false]` `[reject]` (intent-alignment) `render()` can call `focus()` — it writes no game state (the read-only test passes); focus is a DOM write like the `disabled` toggle beside it.
  - `[low]` `[reject]` (intent-alignment) After a slow search the computer disc is first drawn up to 100 ms into its fall — reachable (depth 7 peaks at 208 ms in Node, which corrects pass 1's "7-21 ms"), but 0.3 rows into a fall that starts a row above the board is imperceptible; the fix adds frame-time reset state.
  - `[false]` `[reject]` (intent-alignment) Diff edits docs beyond the two named files — CLAUDE.md's listing rule requires it.
  - `[low]` `[patch]` (intent-alignment) README says every human move names the column and thinking, but a winning move shows only "You win!" — sentence limited to moves that don't end the game.
  - `[maybe-false]` `[defer]` (intent-alignment) No real paint order for the thinking indicator — carried: same claim as pass 1's "Tests never run in a real browser".
  - `[maybe-false]` `[defer]` (intent-alignment) Fall visibility only simulated — carried: same pass-1 row.
  - `[maybe-false]` `[defer]` (intent-alignment) Column clicks tested on a fake rect, with up to 2 px border error — carried: same pass-1 row.
  - `[medium]` `[patch]` (intent-alignment) Win highlight counted but not located, so rings on wrong cells pass — ring and mark centres and colours now asserted.
  - `[false]` `[reject]` (intent-alignment) Tests compute no luminance ratio — the discs do differ (3.56:1) and the test pins both exact colours.
  - `[maybe-false]` `[defer]` (intent-alignment) Screen reader, focus, select and CSS only stubbed — carried: same pass-1 row.
  - `[false]` `[reject]` (intent-alignment) Tests go past the intent — extra checks cause no bad outcome.
  - `[medium]` `[patch]` (edge-case) Held Enter on focused Undo repeats clicks and wipes the game — reproduced in headless Chrome (10 moves to 0); `onKey` now cancels repeated Space/Enter/NumpadEnter, with a test; rerun gives 10 to 8.
  - `[medium]` `[defer]` (edge-case) Swipe or pinch starting on the canvas drops a disc — swipe reproduced (pinch not run); the fix changes the pointerdown rule in CLAUDE.md's shape and this contract.
  - `[low]` `[reject]` (edge-case) NumLock-off numpad key on the focused select changes difficulty and drops a disc — reproduced; needs NumLock off, the numpad and select focus at once; the fix adds a key guard.
  - `[maybe-false]` `[reject]` (edge-case) macOS Ctrl+click may drop a disc — needs a Mac to settle; low if true.
  - `[low]` `[reject]` (edge-case) Multi-line win rings only the first four — carried: same claim as pass 1's row; `winLine` and the ring loop are unchanged.
  - `[low]` `[defer]` (edge-case) Map names Echopad before Dropfour on the change-listener line — confirmed; agent-context doc.
  - `[medium]` `[patch]` (blind-hunter) Held Enter wipes the game — same root and fix as the edge-case row.
  - `[medium]` `[defer]` (blind-hunter) Swipe drops a disc — same root as the edge-case swipe row.
  - `[medium]` `[patch]` (blind-hunter) At 844x390 the bottom rows are off screen — reproduced (canvas to 536 px); container width now capped by viewport height; rerun gives bottom 383 px; CSS pinned.
  - `[low]` `[patch]` (blind-hunter) Board moves as the move list wraps — reproduced (top 216 to 200 px); `.history` reserves four lines; rerun shows a fixed top; CSS pinned.
  - `[low]` `[patch]` (blind-hunter) README: winning move omits the column — same fix as the intent-alignment README row.
  - `[low]` `[patch]` (blind-hunter) README says all input is ignored in busy and ended states — now says disc drops, and states when New game and Undo work.
  - `[low]` `[patch]` (blind-hunter) Screen readers get no board text or winning cells and README does not say so — limit now stated in README; no text board added (the move list already determines the board).
  - `[low]` `[reject]` (blind-hunter) Teal and empty hole are 2.01:1 and 2.26:1 against the frame — confirmed; cell states differ from each other by 3.56:1 or more, and no single frame colour fixes both pairs without breaking another.
  - `[medium]` `[patch]` (blind-hunter) Tests miss mirrored discs, rings, ring colour and label positions — cell, label, ring and mark positions and colours now asserted.
  - `[low]` `[reject]` (blind-hunter) Tests miss CSS and markup breakage — source-text pins cannot check layout and add upkeep; the rules patched this pass got pins.
  - `[low]` `[patch]` (blind-hunter) Full-column tap assert proves nothing — status reset before the tap, message asserted after.
  - `[low]` `[defer]` (blind-hunter) Map has the wrong spec status — carried: pass 1's stale-map row.
  - `[low]` `[defer]` (blind-hunter) Map totals stale — carried: pass 1's stale-map row.
  - `[low]` `[defer]` (blind-hunter) Map says canvas games draw a score — carried: pass 1's stale-map row.
  - `[low]` `[defer]` (blind-hunter) Map overstates the browser check — carried: pass 1's headless-Chrome claim row.
  - `[low]` `[defer]` (blind-hunter) CLAUDE.md does not cover the `setTimeout` pattern — confirmed; agent-context file.
  - `[medium]` `[patch]` (verification-gap) Full-board draw case in `search` untested — two near-full positions pinned (picks 2 and 4).
  - `[low]` `[patch]` (verification-gap) A winning 42nd disc never played through `step()` — flow added, asserts "Computer wins."
  - `[low]` `[patch]` (verification-gap) Draw status could be overwritten unnoticed — asserted again after the key loop.
  - `[medium]` `[patch]` (verification-gap) Win highlight position and visibility unchecked — same fix as the other highlight rows.
  - `[medium]` `[patch]` (verification-gap) Settled disc and label positions unchecked — all 42 cells and 7 labels asserted.
  - `[medium]` `[patch]` (verification-gap) Removal of the thinking text unchecked — asserted absent during the computer's fall and after it, with the band cleared before text.
  - `[medium]` `[patch]` (verification-gap) Easy and Hard depths indistinguishable in tests — one position pinned to picks 3, 0, 2 at depths 2, 5, 7.
  - `[medium]` `[defer]` (verification-gap, other) Swipe drops a disc — same root as the edge-case swipe row.
  - `[low]` `[defer]` (verification-gap, other) Map's test paragraph is behind the test — confirmed; agent-context doc.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: all suites pass.

## Auto Run Result

**Summary:** Dropfour is an original four-in-a-row game on a 7x6 canvas board: click or 1-7 to drop with a short fall, an alpha-beta computer behind a `setTimeout` "thinking" indicator, ringed winning four, draw on a full board, difficulty select (depth 2 / 5 / 7), move history and undo. This follow-up review pass fixed a held-Enter bug that wiped the game, made the board fit a landscape phone, stopped the board moving mid-game, corrected README claims and closed test gaps.

**Files changed (whole change since the baseline):**
- `dropfour.html` -- the game; this pass: held Space/Enter/NumpadEnter cancelled, width capped by viewport height, move list height reserved.
- `tests/test-dropfour.mjs` -- rule and shell tests; this pass: drawing positions and win highlight, two full-board search picks, per-depth picks, thinking-text removal, 42nd-disc win, draw status, full-column tap, held keys, CSS pins.
- `README.md` -- listings and controls section; this pass: winning-move status, which input is ignored, screen-reader limit, landscape and held-key notes.
- `CLAUDE.md` -- game count, lists and test command (unchanged in this pass).
- `docs/CODEBASE_MAP.md` -- map entries; this pass: the implementer also updated the Input and Layout rows, unasked, which the patches had made false.

**Review findings:** 46 rows.
- Patched: 13 entries (18 rows). Medium 6: held Enter, landscape height, drawing and highlight asserts, full-board search picks, thinking-text removal, per-depth picks. Low 7: move list shift, README winning move, README input rule, README screen-reader limit, full-column tap assert, 42nd-disc win, draw status.
- Deferred: 5 items added (swipe drops a disc, medium; map alphabetical order, CLAUDE.md timer pattern, map test paragraph, map search timing, all low). The last came from verification, not from a reviewer. 8 rows carried to pass-1 deferrals.
- Rejected, 14 rows: full-column message vs the matrix (matching them means a spec edit; user's call); status during the computer's fall, result prefix, unasked additions, focus in `render()`, extra docs, no luminance assert, extra tests (all false); late first fall frame (imperceptible); NumLock-off numpad on the select (needs three rare conditions); macOS Ctrl+click (unverified, low if true); multi-line ring (carried); frame contrast (states stay distinct, no single colour fixes it); CSS pins (cannot check layout).

**Follow-up review recommendation:** `false`. Follow-up pass with no `high` patched. Patched: high 0, medium 6, low 7.

**Verification:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 13 suites pass after the patches.
- Implementer reports 13 deliberate breakages, each failing the new tests.
- Headless Chrome, after the patches: held Enter and held Space on Undo each leave 8 of 10 moves (held Enter left 0 before). Board position is the same at 0, 8, 24 and 42 moves at 1000x900, 1366x650, 844x390, 667x375, 568x320, 390x844 and 360x640, with no horizontal overflow; the whole board is on screen at all of these except 568x320 (bottom at 344 of 320 px). One round played through key events at 844x390 ended in a computer win with ring and mark on the right four (screenshot checked, not kept in the repo).

**Corrections to the first pass:**
- Its "7-21 ms" depth-7 timing covered the empty board and one other position. Across 2,406 random positions: median 4.3 ms, p99 58.9 ms, max 208.2 ms in Node.
- Its full-column message departs from the matrix row "nothing happens"; the test was written to the new behaviour and the departure was not reported then.
- Its review diff included this spec, which only the edge-case reviewer should see. This pass left it out.
- In both passes the platform ran reviewers in the background, though the workflow asks for blocking calls; each pass waited for every reviewer before triage.

**Residual risks:** a swipe starting on the board still drops a disc (deferred). Safari, Firefox, a real phone and a screen reader are untested; on mobile browsers `100vh` can include the area behind the address bar, so the landscape fit may fall short there. Screens about 360 px tall or less may still need a scroll to see the whole board. A second press on the same full column is not re-announced. A disc that completes two lines rings only one.
