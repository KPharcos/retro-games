---
title: 'Crossline: tic-tac-toe against an unbeatable computer'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_revision: 'cf9742942a5b9ca4cb98213ebe663bc6ca2013f4'
review_loop_iteration: 0
followup_review_recommended: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      The node suite never renders Crossline in a browser, so layout, colour contrast, the highlight look and native button keyboard activation are unchecked by tests.
    evidence: |-
      Review pass 1 (intent-alignment). Tests check the highlight only as the class string and a CSS regex. Pass 1's two layout bugs (warped rows, header overflow) were found only by a headless Chrome probe. Same suite-wide limit as Echopad and Molebop. Settle with a browser check at 320 px and desktop width.
    location: >-
      crossline.html (CSS)
    severity: medium (unverified)
  - summary: >-
      docs/CODEBASE_MAP.md says alpha-beta was "checked against plain minimax on all 5478 O-to-move positions", but no such check is in the repo and only 4,520 of those positions are non-terminal.
    evidence: |-
      Review pass 1 (verification-gap, blind-hunter). An agent-context doc, so deferred to the next cartographer refresh. Two reviewers re-ran the comparison independently on the 4,520 non-terminal positions: 0 mismatches.
    location: >-
      docs/CODEBASE_MAP.md (Crossline pure rules row)
    severity: low
  - summary: >-
      CODEBASE_MAP metadata is stale: last_mapped is a round placeholder, total_tokens was not updated for the three new files, and the Crossline test notes omit the @import ban.
    evidence: |-
      Review pass 1 (blind-hunter). Agent-context doc; refresh with cartographer.
    location: >-
      docs/CODEBASE_MAP.md (frontmatter, test notes)
    severity: low
  - summary: >-
      CLAUDE.md's Stack parenthetical lists DOM games out of alphabetical order, and its turn-based paragraph now names crossline.html but still says "CSS animates", though Crossline has no animation.
    evidence: |-
      Review pass 1 (blind-hunter). The order was already non-alphabetical before this change (Twofold; Echopad; ...). Agent-context file, so deferred.
    location: >-
      CLAUDE.md (Stack line, turn-based paragraph)
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no tic-tac-toe. The user wants one in a single HTML file: 3x3 grid, human X vs computer O, human first with a toggle to let the computer start, a minimax AI with depth scoring (faster wins, slower losses) that never loses, win detection over the 8 lines plus draw, a highlighted winning line, a wins / losses / draws tally, a Restart button, and a pure `getBestMove(board)` separate from the UI. Stretch: an Easy mode where the computer plays a random legal move 40% of the time.

**Approach:** Add `crossline.html` under the original name "Crossline" (folk-game rules, no product's name or look) plus `tests/test-crossline.mjs` driving it through `tests/harness.mjs`. It is a turn-based DOM game like `twofold.html`: nine `<button>` cells, no canvas, no `step(dt)`, no rAF loop; the computer replies synchronously inside the human's move. The stretch goal is in scope.

## Boundaries & Constraints

**Always:** exactly one bare `<script>`; top-level `let` state; `reset()` and read-only `render()`; `onKey(e)` on `e.code` via `document.addEventListener`; clicks via one document-level `click` listener. Board = 9-element array of `'X'`, `'O'` or `''`, index `r*3+c`. Pure rules (`LINES`, `winLine(board)`, `getBestMove(board)`) never touch the DOM, state or `Math.random`, and never mutate their input. `getBestMove(board)` returns the best index for O, or `-1` when the game is over (a line is complete or no cell is empty). Score: O win `10 - depth`, X win `depth - 10`, draw `0`, depth counted in plies from the board given (O's own move is depth 1); ties go to the lowest index. Easy mode lives in the shell: when on, `Math.random() < 0.4` picks a uniform random empty cell with a second `Math.random()` draw, else `getBestMove`. The tally counts from the human's side and survives Restart and toggles; it lasts only for the page session. Toggling "Computer starts" starts a new round with the new setting (an abandoned round is not tallied); toggling Easy applies from the computer's next move without a new round. Each cell has `aria-label` `Row r, column c, <X | O | empty>` (plus `, winning line`); `#status` is `aria-live="polite"` and written only on change. Winning cells get class `win` with a colour change and the label, not colour alone.

**Never:** canvas, `setTimeout`/`setInterval`/rAF, audio, external assets, `localStorage`, emoji, an "AI thinking" delay, two-player mode, board sizes other than 3x3, alternating starters.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Human move | human's turn, click empty cell | X placed, then O placed at once (unless X won or board full), status names the computer's cell | — |
| Ignored click | filled cell, or round over | nothing changes | — |
| Human wins (Easy) | X completes a line | three cells `win`, Wins +1, no O reply, status "You win…" | — |
| Computer wins | O completes a line | three cells `win`, Losses +1 | — |
| Draw | 9th mark, no line | Draws +1, no `win` cells | — |
| Immediate win | O can win now and also later | `getBestMove` takes the win now | — |
| Block | X threatens a line, O cannot win now | `getBestMove` blocks | — |
| Lost position | X has two open threats | `getBestMove` blocks one (slower loss) | — |
| Over board | complete line or full board | `getBestMove` returns `-1` | — |
| Never loses | every human sequence, both starters, Normal | X never completes a line | — |
| Computer starts | toggle on | new round, O already on the board (index 0 by tie-break), human to move | — |
| Restart | button or `KeyR` (no repeat, no Ctrl/Meta/Alt) | empty board (O placed first if Computer starts), tally kept | modified/repeat ignored |
| Easy random | Easy on, `Math.random` 0.39 then r | O at `empty[floor(r*empty.length)]` | — |
| Easy best | Easy on, `Math.random` 0.4 | O at `getBestMove` | — |

</intent-contract>

## Code Map

- `twofold.html` -- template for a turn-based DOM game: header boxes, `.buttons`, `#status`, `#hint`, `setText`, document `click` delegation by `e.target.id`, render-on-action.
- `pairflip.html` -- template for a DOM button grid: `cardEls` built with `createElement`/`appendChild`, `setAttr`, `aria-pressed` toggles, `onKey` repeat/modifier filter for `KeyR`, focus kept on a clicked toggle (`t.focus()`, Safari).
- `tests/harness.mjs` -- `load(file, globals)`; reach state with `run()`; a function fetched with `run('getBestMove')` can be called from the test with host arrays.
- `tests/test-pairflip.mjs:28-60` -- reusable `makeDoc()` (ids asserted against markup, `createElement`, write counts) and `stubMath` with a swappable `rand`.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- every game list, test command and section; Crossline goes alphabetically between Bricklash and Echopad. CI (`.github/workflows/test.yml`) globs tests, no edit.

## Tasks & Acceptance

**Execution:**
- `crossline.html` -- build the game: pure rules block, shell (`reset`, `play(i)`, `computerMove`, `onKey`, toggles), `render()` over nine reused buttons, CSS for X/O colours, `.win` highlight and `:focus-visible` -- the requested game.
- `tests/test-crossline.mjs` -- assert every matrix row, including the exhaustive never-loses search over both starters, purity (input untouched), markup bans, aria labels and change-only `#status` -- repo convention: every game ships a self-check.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- add Crossline to every list, test command, controls section and map section in alphabetical place; bump game counts -- repo rule on listing games.

**Acceptance Criteria:**
- Given the page loads, when nothing is pressed, then an empty 3x3 board, tally 0/0/0, "Computer starts" and "Easy" unpressed and status "Your move." show.
- Given a finished round, when Restart is pressed, then the board clears and the tally keeps its counts.
- Given Normal mode, when any sequence of human moves is played from either starter, then the human never wins.

## Spec Change Log

## Review Triage Log

### 2026-11-29 — Review pass
- verdicts: 25 findings — high 0, medium 5, low 12, false 7, maybe-false 1
- findings:
  - `[medium]` `[patch]` (verification-gap) Slower losses not pinned: `depth - 10` → `-10` passes every test — confirmed `getBestMove('XO.X.....')` = 6 (depth-blind picks 2); added that assert.
  - `[low]` `[patch]` (verification-gap) Turning Easy off never checked — added `aria-pressed` false and no-`Math.random` asserts after the second toggle.
  - `[low]` `[defer]` (verification-gap) CODEBASE_MAP claims a 5478-position pruning check not in the repo — agent-context doc; deferred.
  - `[medium]` `[patch]` (intent-alignment) No test tells "slower losses" apart — same root as row 1; same assert.
  - `[false]` `[reject]` (intent-alignment) Product never says "tic-tac-toe" — repo convention gives each game an original name; README describes it as noughts-and-crosses, and the rules are the requested ones.
  - `[maybe-false]` `[defer]` (intent-alignment) Tests never render in a browser — settle with a browser check; deferred medium (unverified).
  - `[false]` `[reject]` (intent-alignment) Easy's weaker-move rate is under 40% — the intent asks for a random move 40% of the time, which is exactly what is drawn; a random pick may coincide with the best one.
  - `[false]` `[reject]` (intent-alignment) Computer-starts toggle abandons the current round — spec'd behaviour (Boundaries), a defensible reading the auditor itself lists.
  - `[medium]` `[patch]` (edge-case) `#board` rows auto-size, board warps — headless Chrome measured rows 133/133/61 px after two marks; added `grid-template-rows: repeat(3, 1fr)`.
  - `[low]` `[patch]` (edge-case) Computer-wins test taps a cell O took (dead tap) and its comment says O plays 4 — taps `[1, 2, 5]`, comment fixed.
  - `[medium]` `[patch]` (edge-case) Loss depth never tested — same root as row 1; same assert.
  - `[medium]` `[patch]` (blind-hunter) Header overflows at phone width — measured 362 vs 360 at full width; header now wraps.
  - `[low]` `[patch]` (blind-hunter) Filled cells and finished boards still announce and look pressable — `aria-disabled` per cell plus `cursor: default`.
  - `[low]` `[reject]` (blind-hunter) Restart is silent when `#status` text is unchanged — only on a mid-round restart from "Your move."; the board shows it, and the opening text is fixed by an AC.
  - `[false]` `[reject]` (blind-hunter) Row/column text built twice — both build from the same formula today; no wrong label or status occurs.
  - `[false]` `[reject]` (blind-hunter) `result()` mutates the tally — called exactly once per placed mark (`play`, `computerMove`); no double count happens.
  - `[low]` `[defer]` (blind-hunter) Map cites the unrepo'd pruning check with an off count — same root as row 3; deferred.
  - `[low]` `[patch]` (blind-hunter) Untested: exact "You win!", Easy with Computer starts — added both asserts.
  - `[low]` `[patch]` (blind-hunter) Test helper names clash with game state (`draws`, `wins()`) — renamed `randomCalls`, `winCells()`.
  - `[low]` `[defer]` (blind-hunter) CLAUDE.md order and "CSS animates" wording — agent-context file; deferred.
  - `[low]` `[defer]` (blind-hunter) CODEBASE_MAP metadata stale (`last_mapped`, `total_tokens`, `@import` omission) — agent-context doc; deferred.
  - `[false]` `[reject]` (blind-hunter) Spec still `in-progress` while docs call the game finished — the workflow sets status at finalize; the Code Map line-range part would edit this spec, so rejected.
  - `[low]` `[reject]` (blind-hunter) No arrow keys between cells, hint lacks Tab — not asked; cells are native buttons in Tab order; arrow navigation adds a key handler.
  - `[false]` `[reject]` (blind-hunter) Focus stays on the last cell after a round — the cell stays focusable and Restart is one Tab away; nothing is stranded.
  - `[low]` `[reject]` (blind-hunter) AI repeats the same game — the spec'd lowest-index tie-break; the intent asks only that it never lose; varying ties adds a candidates helper and randomness.

## Verification

**Commands:**
- `node tests/test-crossline.mjs` -- expected: exits 0.
- `for t in tests/test-*.mjs; do node "$t" || exit 1; done` -- expected: all pass.

**Manual checks (if no CLI):**
- Open `crossline.html`: X/O readable, winning line highlighted, buttons toggle `aria-pressed`.

## Auto Run Result

Status: done

**Summary:** Added Crossline, an original-named tic-tac-toe game: a 3x3 grid of DOM buttons, human X against a computer O that uses depth-scored minimax (with alpha-beta pruning, same picks as plain minimax) and never loses in Normal mode. It has a Computer starts toggle, an Easy mode (a random move 40% of the time), win and draw detection with a highlighted winning line, a wins / losses / draws tally that survives Restart, and a pure `getBestMove(board)`.

**Files changed:**
- `crossline.html` -- the game: pure rules (`LINES`, `winLine`, `getBestMove`), turn-based shell, `render()` over nine reused buttons.
- `tests/test-crossline.mjs` -- self-check: every matrix row, an exhaustive never-loses walk from both starters, purity, markup bans, labels, `aria-disabled`, change-only `#status`.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- Crossline listed in alphabetical place everywhere, test command, controls section, map section; game count eleven.
- `_bmad-output/implementation-artifacts/spec-crossline-tictactoe.md` -- this spec.

**Review findings (pass 1, 25 findings):**
- Patched (3 medium and 5 low entries): slower-loss assert (`XO.X.....` → 6); equal grid rows; wrapping header; `aria-disabled` plus `cursor: default` on dead cells; Easy-off asserts; dead tap and comment in the Computer-wins test; exact "You win!" and Easy + Computer starts asserts; test helper renames.
- Deferred (4): no browser rendering in the suite (medium, unverified); CODEBASE_MAP pruning-check claim; CODEBASE_MAP metadata; CLAUDE.md order and "CSS animates" wording.
- Rejected: product name lacks "tic-tac-toe" (repo naming convention); Easy weaker-move rate (matches intent literally); toggle abandons round (spec'd); silent mid-round restart (rare, board shows it, AC fixes the text); duplicated row/column text (no wrong output); `result()` side effect (called once per mark); spec status mismatch (workflow-managed; line-range part edits the spec); no arrow keys (not asked); focus after a round (nothing stranded); repeated AI games (spec'd tie-break, intent only asks never-lose).

**Follow-up review recommendation:** `true`. Three medium entries were patched (slower-loss test, grid rows, header overflow). Unverified risk: the new `aria-disabled` state on native buttons is not checked with a real screen reader, and the wrapped header and equal rows are checked only in a desktop headless Chrome probe at a 294 px container, not on a real phone or Safari.

**Verification:** `node tests/test-crossline.mjs` passes; all 11 `tests/test-*.mjs` pass. Headless Chrome probe at a 294 px container: header 294/294 (no overflow), rows 87/87/87 after two marks (were 133/133/61 before the patch). Implementer mutation checks: tie-break, win and loss depth scoring, Easy threshold, Easy toggle, `KeyR`, `aria-disabled` all caught by the suite.

**Residual risks:** Empty-board search runs on each restart when the computer starts (about 12 ms in Node with pruning); slow phones unmeasured. Colour contrast measured by the implementer (X 6.1:1, O 4.7:1, winning cells 10.9:1), not re-checked in a browser.
