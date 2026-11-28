---
title: 'Minefield: mine-sweeping puzzle'
type: 'feature'
created: '2026-11-23'
status: 'done'
baseline_revision: '56667effcfb9bb728787b5d1e83998cace8c1a47'
review_loop_iteration: 0
followup_review_recommended: false
followup_pass: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      Docs drift after Minefield: docs/CODEBASE_MAP.md frontmatter (total_files, total_tokens, last_mapped) and the 18-files line are stale, the spec tree line has no status, the Minefield section still describes marking via pointerdown button 2 (now contextmenu), the setText convention line omits Minefield, and CLAUDE.md and the README "add a game" text don't describe the DOM-plus-rAF-timer shape Minefield uses. The map's Loop row (render each frame), the cellEls rebuild note (count only) and total_files (should be 21) are also out of date.
    evidence: |-
      Review pass 1 (blind-hunter, verification-gap). CODEBASE_MAP and CLAUDE.md are agent-context docs, so the fix is deferred; a cartographer re-map refreshes them.
    location: >-
      docs/CODEBASE_MAP.md, CLAUDE.md, README.md
    severity: low
  - summary: >-
      CLAUDE.md shared-shape paragraph covers only turn-based DOM games that skip step(dt) and rAF; Minefield is a DOM game that keeps its rAF timer, so the next DOM game has no rule for that shape.
    evidence: |-
      Follow-up 2 review pass (blind-hunter). CLAUDE.md is an agent-context file, so the fix is deferred.
    location: >-
      CLAUDE.md
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no mine-sweeping puzzle. The user wants one in a single HTML file: three difficulties (9x9/10, 16x16/40, 30x16/99), a safe first click, left-click reveal with an iterative flood fill for zeros, right-click flag cycling, chording, a mine counter, a timer, a reset button without a smiley, a win when every safe cell is revealed, and a Board model kept separate from rendering. Stretch: long-press to flag on touch.

**Approach:** Add `minefield.html` under the name "Minefield" with an original look (no smiley, not the look of any existing product), plus `tests/test-minefield.mjs` driving it through `tests/harness.mjs`. The board model is plain functions over a plain object; a turn-based DOM layer renders it and handles input, like `twofold.html`.

## Boundaries & Constraints

**Always:**
- One self-contained HTML file, vanilla JS, inline CSS, exactly one bare `<script>`. DOM grid of cell buttons; no canvas.
- Board model, no DOM or globals, testable through `run()`: `newBoard(w, h, mines)` (all cells hidden, no mines yet), `placeMines(board, safe, rand)` (puts exactly `mines` mines on random cells, never on the `safe` cell or its neighbours, then computes neighbour counts), `reveal(board, i)`, `cycleMark(board, i)`, `chord(board, i)`, `status(board)` returning `'ready' | 'playing' | 'won' | 'lost'`. Cells are a flat array indexed `y * w + x`. Model functions may mutate the board they are given; they never touch the DOM.
- Difficulties: Easy 9x9 with 10 mines, Medium 16x16 with 40, Hard 30x16 (30 wide, 16 tall) with 99. Choosing one starts a new game.
- First click: mines are placed on the first reveal, excluding the clicked cell and its neighbours, so the first click always opens an area.
- Reveal: revealing a 0 cell opens its connected region with an iterative breadth-first queue (no recursion), including the numbered border; flagged cells are never opened by a flood. Revealing a mine loses.
- Marks: right click cycles hidden → flag → question → hidden. Flags and question marks block reveal. The mine counter shows mines minus flags (can go negative).
- Chord: clicking a revealed number whose adjacent flag count equals the number reveals every adjacent hidden, unflagged cell (and can lose if a flag is wrong). Otherwise it does nothing.
- Timer: starts on the first reveal, counts whole seconds, stops on win or loss, caps at 999. Time runs in `step(dt)` driven by a rAF `frame` loop with dt capped at 100 ms (no `setInterval`).
- Win: every non-mine cell revealed. On win, remaining mines show as flags and the counter reads 0. On loss, all mines show, the clicked mine is marked, and wrong flags are marked.
- Reset: a text button ("New game", no face or smiley) restarts the current difficulty. Input on the board is ignored after a win or loss.
- Right click and long press never open the browser context menu on the board.
- Long press (stretch): a touch held at least 450 ms without moving more than 10 px cycles the mark of that cell and suppresses the click that follows.
- A11y: board `role="grid"` with an `aria-label`; each cell is a `button` with an `aria-label` describing its state; an `aria-live="polite"` status line that changes only when its text changes (won, lost).

**Never:**
- A smiley or face on the reset button; the look of any existing product; external assets; dependencies; `setInterval`; sound; canvas.
- Recursion in the flood fill.
- Editing `tests/harness.mjs` or the other games.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| New board | `newBoard(9, 9, 10)` | 81 hidden cells, no mines, status ready | none |
| Mine placement | `placeMines` with a safe cell | exactly N mines, none on the safe cell or its neighbours, counts correct | none |
| First click | first reveal anywhere | mines placed then, clicked cell is a 0 and opens a region | none |
| Flood fill | reveal a 0 | connected zeros and their numbered border revealed, nothing else; flagged cells stay hidden | large open board: no stack growth |
| Number | reveal a numbered cell | only that cell revealed | none |
| Mine | reveal a mine | lost, all mines shown, wrong flags marked, timer stops | further board input ignored |
| Marks | right click ×3 | flag → question → hidden; counter −1 then back | revealed cell: no change |
| Blocked | reveal on a flag or question | nothing happens | none |
| Chord | revealed 2 with 2 adjacent flags | adjacent hidden unflagged cells revealed | flag count differs: nothing |
| Chord loss | chord with a wrong flag | lost | none |
| Win | last safe cell revealed | won, mines flagged, counter 0, timer stops | further board input ignored |
| Timer | `step` before first reveal / after | stays 0 / counts seconds, caps at 999 | none |
| Difficulty | choose Medium / Hard | 16x16 with 40 / 30x16 with 99, timer 0 | none |
| Reset | New game | fresh board of the current difficulty, timer 0, counter = mines | none |
| Long press | touch held ≥ 450 ms, still | mark cycles, following click ignored | moved > 10 px or released early: normal click |
| Context menu | right click or long press on board | `preventDefault` | none |

</intent-contract>

## Code Map

- `twofold.html` -- nearest template for a turn-based DOM game: pure model functions at the top, shell state in top-level `let`s, `render()` writing the DOM via `setText`, click delegation on `document` by target (harness stub elements have no `addEventListener`), pointer handlers on `document`, `role="grid"` board, `aria-live` status.
- `snake.html` -- rAF `frame(t)` with `step(Math.min(t - last, 100))`, for the timer.
- `tests/harness.mjs` -- `load(file, globals)`; the default `document` stub lacks `createElement`, so tests pass a `document` (see `makeDoc()` in `tests/test-twofold.mjs`), a `Math` built with `Object.create(Math)` to pin `random`, and a recording `requestAnimationFrame` if needed.
- `tests/test-twofold.mjs` -- style reference for the new test.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- list the games and the test command; add Minefield.

## Tasks & Acceptance

**Execution:**
- `minefield.html` -- create the game per the intent contract -- the feature.
- `tests/test-minefield.mjs` -- assert every I/O matrix row; test the model functions directly through `run()`, including a large flood fill -- repo convention, guards the rules.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- add the game, its controls and `node tests/test-minefield.mjs` to the test command -- keep docs true.

**Acceptance Criteria:**
- Given the page opens, when nothing is clicked, then an Easy 9x9 board, mine counter 10, timer 0 and the New game button are shown.
- Given a Hard game, when the board renders, then it is 30 cells wide and 16 tall.

## Spec Change Log

## Review Triage Log

### 2026-11-23 — Review pass
- verdicts: 28 findings — high 0, medium 3, low 20, false 5, maybe-false 0
- findings:
  - `[false]` `[reject]` Named Minefield instead of Minesweeper (intent) — deliberate: repo rule against recreating a specific product's name or look, and the intent's "smiley-free" points the same way; the rules are standard.
  - `[low]` `[reject]` Right click cycles three states (flag, ?, none) rather than toggling a flag (intent) — spec choice matching the classic game; the counter counts flags only.
  - `[medium]` `[patch]` Mac Ctrl+click arrives as button 0, so it could not flag (intent) — grouped with the blind and edge marking rows; patched: marking moved to contextmenu.
  - `[low]` `[reject]` The timer sums capped frame times, not wall-clock time, and pauses in a hidden tab (intent) — the spec puts time in step(dt) with a 100 ms cap and no setInterval; the README says it pauses.
  - `[low]` `[reject]` Long press cycles the mark rather than only flagging, and is untested on a real phone (intent) — spec choice (same as right click); residual risk.
  - `[low]` `[reject]` Model separation is a convention: look() reads the global board.boom and shell functions render (intent) — the model functions are DOM-free and tested directly; the shell owns rendering by design.
  - `[false]` `[reject]` Iterative BFS (intent) — covered by a 300x300 flood and a source check; no defect.
  - `[false]` `[reject]` First click excludes the 3x3 and mines are placed on the first reveal only (intent) — spec choice that satisfies "first click is always safe"; no defect.
  - `[low]` `[reject]` Chord is left click only, no both-button chord (intent) — the intent says "click revealed number".
  - `[false]` `[reject]` The spec is not in the reviewed diff (intent) — excluded by design; committed at finalize.
  - `[low]` `[patch]` A question-marked mine on the loss screen is untested (verification) — patched: it renders as a mine.
  - `[low]` `[patch]` A question-marked mine on the win screen is untested (verification) — patched: it renders as a flag and the counter reads 0.
  - `[low]` `[defer]` CODEBASE_MAP totals and last_mapped are stale (verification) — agent-context doc; deferred.
  - `[low]` `[patch]` A long press in the after-loss test leaves suppress set, so the next chord assert proves nothing (edge) — patched: the press is ended and suppress asserted false.
  - `[low]` `[patch]` After a long press with no click, the next keyboard activation is swallowed (edge) — patched: keydown, pointerdown and any click clear suppress; detail-0 clicks are never swallowed.
  - `[medium]` `[patch]` Mac Ctrl+click is blocked from the context menu but marks nothing (edge) — grouped with the marking rows; patched.
  - `[low]` `[reject]` The spec says "like twofold.html" but render also runs from the rAF loop (edge) — the spec also requires the rAF timer; frame now renders only when the shown seconds change.
  - `[false]` `[reject]` Spec file untracked, so references dangle (blind-hunter) — committed at finalize.
  - `[low]` `[defer]` Map frontmatter and the 18-files line are stale (blind-hunter) — deferred with the docs drift.
  - `[low]` `[defer]` The setText convention line, the CLAUDE.md shape paragraph and the README add-a-game text don't cover Minefield's DOM-plus-timer shape (blind-hunter) — agent-context docs; deferred.
  - `[low]` `[patch]` Win message reads "in 1 seconds" (blind-hunter) — patched: singular at 1, with a test.
  - `[low]` `[reject]` role="grid" without rows or gridcells, and no arrow-key navigation across up to 480 cells (blind-hunter) — the spec requires role="grid"; keyboard navigation is beyond the intent and more than a direct correction. Residual risk.
  - `[medium]` `[patch]` Flagging only through pointerdown button 2 misses Mac Ctrl+click, the ContextMenu key and Shift+F10, and Ctrl+click may reveal (blind-hunter) — patched: marking via contextmenu, long press marks once, Ctrl+click never reveals; tests added.
  - `[low]` `[patch]` Number, flag-hover and wrong-flag colours fall below contrast minimums (blind-hunter) — patched: numbers at 5.0 or more, flag 3.17 on hidden and 4.06 on hover, wrong flag 4.61.
  - `[low]` `[patch]` render() runs on the whole board every frame and writes aria-pressed unchecked (blind-hunter) — patched: frame renders only when the shown seconds change; aria-pressed written on change; tested with a write counter.
  - `[low]` `[patch]` Board rebuild keyed on cell count only (blind-hunter) — patched: keyed on count or level; tested.
  - `[low]` `[patch]` Tests miss the 1-second message and a pending long press dropped by reset (blind-hunter) — patched: both added.
  - `[low]` `[reject]` The source check for a non-recursive flood is brittle (blind-hunter) — kept on purpose: the intent requires "iterative BFS, not recursion", and the check pins it alongside the 300x300 run.

### 2026-11-23 — Review pass (follow-up)
- verdicts: 45 findings — high 0, medium 0, low 39, false 6, maybe-false 0
- findings:
  - `[low]` `[reject]` First-click placement is done by the shell, so reveal on a fresh board does nothing (intent) — spec choice: the shell calls placeMines, then reveal.
  - `[low]` `[reject]` After placeMines and before any reveal, status reads playing, not ready (intent) — the spec is silent; unobservable in play because the shell reveals at once.
  - `[low]` `[reject]` Question marks do not stop a flood (intent) — the spec says flagged cells are never opened by a flood; the README states it.
  - `[false]` `[reject]` Win mutates the model while loss is derived at render (intent) — no defect; both are covered by tests.
  - `[false]` `[reject]` Right click is handled only through contextmenu (intent) — that covers right click, Ctrl+click, the menu key and Shift+F10; no defect.
  - `[low]` `[reject]` Long press and timer run on accumulated, capped step time (intent) — the spec requires step(dt) with a 100 ms cap.
  - `[false]` `[reject]` Timer unit and win predicate (intent) — milliseconds shown as whole seconds and a counter-based win; no defect.
  - `[low]` `[reject]` Chord opens question-marked neighbours (intent) — the spec says every adjacent hidden, unflagged cell; the README now says so.
  - `[false]` `[reject]` Extras: F, N, Ctrl+click, aria-pressed, hint line (intent) — allowed by the spec; no defect.
  - `[low]` `[reject]` Model tests build boards by writing internal fields (intent) — test structure; the public sequence is also exercised through the shell.
  - `[false]` `[reject]` Loss details (all mines, clicked mine, wrong flags) exist as DOM classes from look() (intent) — the spec describes them as display; no defect.
  - `[low]` `[reject]` Touch event order and frame pacing are only simulated (intent) — the repo has no browser harness; residual risk.
  - `[low]` `[reject]` role="grid" has no rows or gridcells (intent) — the spec requires role="grid"; residual risk.
  - `[low]` `[defer]` The map says pointerdown button 2 marks and that cells rebuild only on count (intent) — map fix; in the deferred docs item.
  - `[false]` `[reject]` The spec is not in the reviewed diff (intent) — excluded by design; committed at finalize.
  - `[low]` `[reject]` The timer and long press run on a capped clock, so a very slow device loses time (blind-hunter) — the spec mandates step(dt) with a 100 ms cap; the fix would edit this build's spec.
  - `[low]` `[patch]` README says only Hard scrolls sideways, but Medium needs about 448 px (blind-hunter) — patched: README says Medium and Hard.
  - `[low]` `[defer]` The map Input row describes button 2 marking (blind-hunter) — map fix; deferred.
  - `[low]` `[defer]` The map Loop row says render runs every frame (blind-hunter) — map fix; deferred.
  - `[low]` `[defer]` Map metadata (total_files, total_tokens, last_mapped) is stale (blind-hunter) — deferred.
  - `[low]` `[patch]` The hint and README omit Enter and Space, and focus is not described (blind-hunter) — patched: hint and README name Enter, Space, F and N; no CSS removes focus outlines, so none was added. Arrow-key navigation is rejected as beyond the intent; the grid role is required by the spec.
  - `[low]` `[patch]` A chord opens question-marked cells while the README says question marks block a click (blind-hunter) — patched: README states that a flood or chord opens them and only flags protect.
  - `[low]` `[patch]` Ctrl+click does nothing on Windows and Linux (blind-hunter) — patched: a ctxSeen flag; Ctrl+click is skipped only when a contextmenu followed it.
  - `[low]` `[reject]` New game has no confirm or undo, and N sits next to F (blind-hunter) — the spec asks for a New game button only; N is an extra and games are short; same call as Twofold.
  - `[low]` `[patch]` README has no browser-support note (blind-hunter) — patched: baseline line added.
  - `[low]` `[reject]` Tests are tied to source formatting: recursion check, CSS regex, banned strings (blind-hunter) — kept on purpose; the intent requires a non-recursive flood and the 300x300 run backs the check.
  - `[low]` `[reject]` Real-browser behaviour, sticky hover on touch and a best-time record are unchecked or absent (blind-hunter) — residual risk; a best time was not asked for.
  - `[low]` `[patch]` Ctrl+click is dead on non-Mac platforms (edge) — grouped with the blind-hunter row; patched there.
  - `[low]` `[patch]` A touch that slips past 10 px and keeps holding is still marked by the late contextmenu (edge) — patched: a slipped flag blocks it.
  - `[low]` `[patch]` A contextmenu before 450 ms followed by pointercancel leaves no mark (edge) — patched: an early contextmenu fires the pending press at once.
  - `[low]` `[patch]` A touch held on a revealed number, or after the game ends, swallows the next click (edge) — patched: a press starts only on a hidden cell in a live game.
  - `[low]` `[reject]` The frame cap makes the timer slower than real time on slow devices (edge) — same as the capped-clock row above.
  - `[low]` `[patch]` README says the first click always opens an area, but flags around it hold the flood (edge) — patched: README caveat added.
  - `[low]` `[defer]` Map total_files says 18 (edge) — map fix; deferred.
  - `[low]` `[defer]` Map Input row says button 2 marks (edge) — map fix; deferred.
  - `[low]` `[defer]` Map Loop row says render runs each frame (edge) — map fix; deferred.
  - `[low]` `[defer]` Map says cells rebuild only when the count changes (edge) — map fix; deferred.
  - `[low]` `[patch]` The N key has no test that can fail (verification) — patched: N from a marked, lost game resets the board, timer, status and cells.
  - `[low]` `[patch]` A chord next to already-open cells could leave left wrong, and no test sees it (verification) — patched: the 5x3 chord case and an already-open reveal.
  - `[low]` `[patch]` A long touch on a non-cell element could throw inside step() (verification) — patched: a touch on New game or the board leaves press null after step.
  - `[low]` `[patch]` First-click mine placement is not tied to Math.random (verification) — patched: different rnd values give different mine sets.
  - `[low]` `[patch]` A second finger can start a long press and nothing tests it (verification) — patched with a test; the reviewer suggested defer, but the guard is new code in this change.
  - `[low]` `[patch]` The Alt modifier on F and N is untested (verification) — patched.
  - `[low]` `[patch]` Three cell aria-label branches are unasserted (verification) — patched: 1 mine nearby, question mark, unexploded mine after a loss.
  - `[low]` `[defer]` Map metadata and prose drift (verification, other findings) — deferred with the map items above.

### 2026-11-23 — Review pass (follow-up 2)
- verdicts: 49 findings — high 0, medium 0, low 47, false 2, maybe-false 0
- findings:
  - `[low]` `[reject]` carried — name Minefield, not Minesweeper (intent). Same as the pass-1 name row: the repo rule against recreating a product's name or look.
  - `[low]` `[reject]` carried — right click cycles three states and long press cycles the mark (intent). Spec choice; same as the pass-1 rows.
  - `[low]` `[patch]` The first-click flag-ring exception has no test (intent) — patched: flags on all eight neighbours, then the first click opens only that cell.
  - `[low]` `[reject]` carried — a flood or chord opens question-marked cells (intent). The README states it; same as the pass-2 row.
  - `[low]` `[reject]` carried — timer and long press run on capped step time, and pause in a hidden tab (intent). The spec mandates the 100 ms cap.
  - `[low]` `[reject]` carried — model separation is not asserted (intent). Same as the pass-1 row; the model is DOM-free and tested directly.
  - `[low]` `[reject]` carried — keyboard F/N and the Mac path are hand-sequenced; no real browser (intent). Residual risk; same as the pass-1 rows.
  - `[false]` `[reject]` carried — the spec is not in the reviewed diff (intent). Excluded by design; committed at finalize.
  - `[low]` `[reject]` carried — role="grid" over bare buttons with no arrow keys (intent). The spec requires role="grid".
  - `[low]` `[defer]` carried — the map says the tests cover the spec's I/O matrix, which the spec copy in this diff can't confirm (intent). Map fix; deferred.
  - `[low]` `[defer]` carried — CLAUDE.md's shared-shape paragraph does not cover a DOM game that keeps its rAF timer (blind-hunter). New deferred item: agent-context file.
  - `[low]` `[patch]` README: "reveal every other adjacent cell" reads as alternating cells (blind-hunter) — patched: "every adjacent cell that is not flagged".
  - `[low]` `[patch]` README: "450 ms" ignores that the browser's contextmenu can fire first (blind-hunter) — patched: "about 450 ms".
  - `[low]` `[reject]` carried — README says nothing is saved and there is no best time (blind-hunter). Same as the pass-1 row: a best time was not asked for.
  - `[low]` `[defer]` carried — map total_files should be 21, not 18 (blind-hunter). Map fix; deferred.
  - `[low]` `[defer]` carried — the map's spec entry has no status note (blind-hunter). Map fix; deferred.
  - `[low]` `[defer]` carried — the map Input row describes button 2 marking on pointerdown (blind-hunter). Map fix; deferred.
  - `[low]` `[defer]` carried — the map Loop row says render runs every frame (blind-hunter). Map fix; deferred.
  - `[low]` `[defer]` carried — the map State row omits the slipped and ctxSeen lets (blind-hunter). Map fix; deferred.
  - `[low]` `[defer]` carried — the map Render row's cell-rebuild clause (blind-hunter). Map fix; deferred.
  - `[low]` `[defer]` carried — the map's setText convention omits Minefield (blind-hunter). Map fix; deferred.
  - `[false]` `[reject]` carried — the spec file is uncommitted and not in the diff (blind-hunter). Same as the pass-1 row.
  - `[low]` `[reject]` carried — role="grid" with bare buttons (blind-hunter). Same as the intent row above.
  - `[low]` `[reject]` The live status only announces a win or loss, so reveals and flags are not announced (blind-hunter) — the spec limits the aria-live line to won and lost.
  - `[low]` `[reject]` carried — a frame gap over 100 ms slows the clock on a slow device (blind-hunter). Same as the capped-clock row; the spec mandates it.
  - `[low]` `[reject]` carried — New game, N and difficulty reset at once, with no confirm (blind-hunter). Same as the Snake and Twofold calls.
  - `[low]` `[patch]` ctxSeen is set by any contextmenu, so a Ctrl+Enter after a menu key is dropped (blind-hunter) — patched: the Ctrl guard no longer drops keyboard clicks (detail 0). Same fix as the edge row.
  - `[low]` `[reject]` `const status` and `function open` shadow window properties (blind-hunter). They work today; the names are local to the script.
  - `[low]` `[patch]` The hint's "Click a number: open around it" omits that the flags must match (blind-hunter) — patched: the hint says the flags must match.
  - `[low]` `[reject]` A counter assertion reads prevented() relative to a seeded value (blind-hunter). It passes and is clear enough.
  - `[low]` `[reject]` carried — the flood check is a source regex (blind-hunter). Kept on purpose; the intent requires a non-recursive flood and the 300x300 run backs it.
  - `[low]` `[reject]` Test sections share one game and depend on order (blind-hunter). Test structure only; no defect.
  - `[low]` `[patch]` After a touch slip, the keyboard ContextMenu key marks nothing (edge) — patched: a key ends a slipped touch.
  - `[low]` `[patch]` Ctrl+Enter or Ctrl+Space keyboard clicks are dropped after any contextmenu (edge) — patched: the Ctrl guard skips keyboard clicks.
  - `[low]` `[reject]` carried — a long press on a stalled device releases as a tap (edge). Same as the capped-clock row.
  - `[low]` `[reject]` A second finger while a press is pending: the first finger's release click reveals its cell (edge). A second finger is a multi-touch gesture, and the release is a normal tap; the same call as the swipe second-finger rows.
  - `[low]` `[patch]` A keydown or another pointer during a fired long press clears suppress, so the release click reveals a cell the long press cleared (edge) — patched: a key clears suppress only when no pointer is down.
  - `[low]` `[patch]` A contextmenu after the release click has consumed suppress marks a cell twice (edge) — patched: a long press that has fired blocks the following contextmenu until the next pointerdown.
  - `[low]` `[reject]` carried — the spec says the DOM layer is turn-based like twofold, but the timer uses rAF (edge). Same as the pass-1 row.
  - `[low]` `[defer]` carried — map total_files should be 21 (edge). Map fix; deferred.
  - `[low]` `[defer]` carried — the map says pointerdown handles button 2 (edge). Map fix; deferred.
  - `[low]` `[defer]` carried — the map's top-level lets omit slipped and ctxSeen (edge). Map fix; deferred.
  - `[low]` `[defer]` carried — the map's frame and render row is out of date (edge). Map fix; deferred.
  - `[low]` `[patch]` The difficulty buttons' aria-pressed is not checked after a switch (verification) — patched: all three values are checked after each switch.
  - `[low]` `[patch]` A pointerup from another pointer can cancel a pending long press (verification) — patched: the test releases a second pointer's id and expects the press to fire.
  - `[low]` `[patch]` The keyboard ContextMenu after a touch slip is untested (verification) — patched: the slip-then-key test; same fix as the edge row.
  - `[low]` `[reject]` role="grid" row and gridcell elements (verification) — same as the intent row above.
  - `[low]` `[patch]` The F-key assertion runs before any cell is focused, so it proves nothing (verification) — patched: focus a cell first, then assert it is flagged.
  - `[low]` `[defer]` carried — the map says pointerdown marks on button 2 (verification). Map fix; deferred.

## Auto Run Result

- **Summary:** Built Minefield as `minefield.html`: a DOM-free board model (`newBoard`, `placeMines`, `reveal` with an iterative BFS flood, `cycleMark`, `chord`, `status`) under a DOM grid of cell buttons, with three difficulties, a safe first click that opens an area, flag and question marks, chording, a mine counter, a rAF-driven timer, a plain New game button, and long press to mark on touch. Three review passes fixed marking (contextmenu, Ctrl+click on every platform, early, slipped and double-fired long presses, and keyboard menu keys after a touch), a swallowed chord click, keyboard clicks dropped after a menu event, the win message, contrast, per-frame rendering, difficulty button state and many test gaps.
- **Files changed (whole change):**
  - `minefield.html` -- the game.
  - `tests/test-minefield.mjs` -- the model directly through `run()`, every I/O matrix row, input paths (contextmenu, Ctrl+click, long press, keyboard, a second pointer), rendering and labels, the N and F keys, chord with open neighbours, the first-click flag ring.
  - `README.md` -- games table, controls (Enter, Space, F, N), rules, phone and browser notes, test command.
  - `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- game list, test command, Minefield section.
- **Review findings, follow-up 2:** 49 findings: 0 high, 0 medium, 47 low, 2 false.
  - Patched: 13 rows in 8 fixes. Fixes: a key ends a slipped touch; a key during a long press keeps the release click swallowed; keyboard clicks are never dropped by the Ctrl guard; a fired long press blocks a late menu event; hint and README wording; six tests. One fix went past the request: a key clears the long-press flag when no pointer is down, so the keyboard menu key still marks after a long press.
  - Deferred: 14 rows (map drift, plus one CLAUDE.md note) in the deferred list.
  - Rejected: 20 low. The 2 false are the spec copy not being in the diff, and the same item uncommitted.
- **Follow-up review recommended:** false. No high or medium was patched.
- **Verification:** all five suites pass. I broke each new guard on purpose (Ctrl detail check, the fired check, the pointerDown check, the slip clear) and each break fails the suite.
- **Residual risks:**
  - Not played on a real phone or Mac; touch event order is simulated.
  - `role="grid"` has no rows or gridcells, and there are no arrow keys, so Hard means tabbing through 480 buttons.
  - Medium and Hard scroll sideways on a portrait phone.
  - The timer caps frames at 100 ms, so it runs slow on a stalled device; this follows the spec.
  - `docs/CODEBASE_MAP.md` still describes the old button-2 right-click path (deferred).
  - The README Play link stays dead until merge and GitHub Pages rebuild.

## Design Notes

Flood fill: `const queue = [i]; while (queue.length) { const j = queue.shift(); … if (count[j] === 0) push hidden unflagged neighbours not yet queued }` — a `seen` set (or marking revealed before pushing) keeps each cell queued once. Use an index pointer instead of `shift()` if needed for speed on 480 cells.

## Verification

**Commands:**
- `node tests/test-gapwing.mjs && node tests/test-snake.mjs && node tests/test-stackfall.mjs && node tests/test-twofold.mjs && node tests/test-minefield.mjs` -- expected: all five print their pass line, exit 0.

**Manual checks (if no CLI):**
- Open `minefield.html`: play each difficulty, flood fill, flag and question marks, chord, lose and win, reset, and long-press on a phone.
