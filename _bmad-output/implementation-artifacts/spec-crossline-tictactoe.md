---
title: 'Crossline: tic-tac-toe against an unbeatable computer'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_revision: 'cf9742942a5b9ca4cb98213ebe663bc6ca2013f4'
review_loop_iteration: 0
followup_pass: true
followup_review_recommended: false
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
  - summary: >-
      docs/CODEBASE_MAP.md still lists the Crossline spec as "status: in-progress, no review pass yet".
    evidence: |-
      Review pass 2 (blind-hunter), confirmed. The line was written during implementation; the spec has since logged two review passes. Agent-context doc: refresh with cartographer.
    location: >-
      docs/CODEBASE_MAP.md:128
    severity: low
  - summary: >-
      CLAUDE.md's shape rule puts pointer input on `pointerdown`, but Crossline and Pairflip use one `click` listener, which keyboard Enter and Space on a button need.
    evidence: |-
      Review pass 3 (blind-hunter, intent-alignment). The intent says click. The rule text is agent-context, so the fix is a CLAUDE.md edit. Settle by deciding whether the shape rule should name click for button-based games.
    location: >-
      CLAUDE.md (shape rule, pointer input)
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md's Crossline layout row states layout results without noting that the node suite cannot see CSS, which Echopad's gotcha says.
    evidence: |-
      Review pass 3 (blind-hunter). The 320 px claim holds in headless Chrome after the pass-2 fixes. Agent-context doc: refresh with the cartographer.
    location: >-
      docs/CODEBASE_MAP.md (Crossline Layout row)
    severity: low
  - summary: >-
      The node suite never tests native Enter and Space activation of a focused cell; it checks only that Enter is not prevented.
    evidence: |-
      Review pass 3 (blind-hunter). The pass-2 headless-Chrome probe showed plain Enter and Space mark a focused cell, so no defect is known. Settle with a browser check; the map gotcha should state the limit.
    location: >-
      tests/test-crossline.mjs (Enter and Space keydown cases)
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no tic-tac-toe. The user wants one in a single HTML file: 3x3 grid, human X vs computer O, human first with a toggle to let the computer start, a minimax AI with depth scoring (faster wins, slower losses) that never loses, win detection over the 8 lines plus draw, a highlighted winning line, a wins / losses / draws tally, a Restart button, and a pure `getBestMove(board)` separate from the UI. Stretch: an Easy mode where the computer plays a random legal move 40% of the time.

**Approach:** Add `crossline.html` under the original name "Crossline" (folk-game rules, no product's name or look) plus `tests/test-crossline.mjs` driving it through `tests/harness.mjs`. It is a turn-based DOM game like `twofold.html`: nine `<button>` cells, no canvas, no `step(dt)`, no rAF loop; the computer replies synchronously inside the human's move. The stretch goal is in scope.

## Boundaries & Constraints

**Always:** exactly one bare `<script>`; top-level `let` state; `reset()` and read-only `render()`; `onKey(e)` on `e.code` via `document.addEventListener`; clicks via one document-level `click` listener. Board = 9-element array of `'X'`, `'O'` or `''`, index `r*3+c`. Pure rules (`LINES`, `winLine(board)`, `getBestMove(board)`) never touch the DOM, state or `Math.random`, and never mutate their input. `getBestMove(board)` returns the best index for O, or `-1` when the game is over (a line is complete or no cell is empty). Score: O win `10 - depth`, X win `depth - 10`, draw `0`, depth counted in plies from the board given (O's own move is depth 1); ties go to the lowest index, except that while O is lost a tie goes to a cell that blocks an X line. Easy mode lives in the shell: when on, `Math.random() < 0.4` picks a uniform random empty cell with a second `Math.random()` draw, else `getBestMove`. The tally counts from the human's side and survives Restart and toggles; it lasts only for the page session. Toggling "Computer starts" starts a new round with the new setting (an abandoned round is not tallied); toggling Easy applies from the computer's next move without a new round. Each cell has `aria-label` `Row r, column c, <X | O | empty>` (plus `, winning line`); `#status` is `aria-live="polite"` and written only on change. Winning cells get class `win` with a colour change and the label, not colour alone.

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

### 2026-11-29 — Review pass (follow-up)
- verdicts: 36 findings — high 0, medium 3, low 27, false 5, maybe-false 1
- findings:
  - `[low]` `[reject]` (edge-case) One mark completing two lines highlights only the first — real (`winLine` returns the first match), but it needs Easy and a double-line ninth mark; the intent asks to highlight "the winning line", one full line is shown, and the fix adds a second line scan in `render()`.
  - `[low]` `[patch]` (edge-case) Status wraps at 320–360 px and the centred page re-centres — confirmed in headless Chrome (board top 214.8 → 206.8 at 320 px; on the end message at 344 and 360 px); `#status` now reserves two 20 px lines and board top is constant at all 9 viewports probed.
  - `[medium]` `[patch]` (edge-case) Forced-colors mode erases the win highlight, pressed state and cell borders — confirmed: every cell and toggle computed black text on white with no border; added a forced-colors block (borders, `Highlight`, `CanvasText` focus ring, no shadow); computed styles and a screenshot now show grid, winning cells and pressed toggle.
  - `[low]` `[reject]` (edge-case) Ctrl/Alt/Meta + Enter/Space on a focused button still clicks — confirmed with synthetic DevTools key events; native button behaviour, a chord on a focused cell is unlikely in everyday use, and the fix adds a branch to `onKey`.
  - `[low]` `[patch]` (edge-case) Easy off mid-round can leave X a winning move although the README says the best is a draw — true by code (`play()` tallies X's line before O replies); the behaviour is spec'd, so the README claims are now limited to rounds played entirely with Easy off.
  - `[low]` `[reject]` (intent-alignment) With two X threats `getBestMove` can block neither, against the matrix row "blocks one (slower loss)" — confirmed independently: 166 of 508 boards (`XOXOX....` → 5), single threats 976/976 blocked. Every reply scores -8, so no block is slower; the code follows this contract's scoring and lowest-index tie rules and the original request's depth scoring. Rewording the row or preferring a block both need an edit to this spec, so rejected by rule. Not routed intent_gap: the request is met, no result changes under correct X play, and that route would revert the whole game. Left to the user as an open decision.
  - `[low]` `[patch]` (intent-alignment) Never-loses does not hold once Easy is switched off mid-round — same root as the Easy-off row above; README qualified.
  - `[low]` `[reject]` (intent-alignment) Only the first of two completed lines is highlighted — same root and reason as the first row.
  - `[false]` `[reject]` (intent-alignment) With Easy on the opening need not be cell 0 — "index 0 by tie-break" describes `getBestMove`; Easy makes any computer move random 40% of the time, as the intent asks.
  - `[false]` `[reject]` (intent-alignment) The win highlight is colour only — in normal mode a winning cell's background differs from a plain one at 6.51:1, a lightness change visible without hue; the forced-colors loss is the third row.
  - `[false]` `[reject]` (intent-alignment) The never-loses walk calls `play()` and judges with the app's `winLine` — the click path is covered by the `tap()` cases, and the auditor's own mutations show breaking any of the 8 lines fails the suite.
  - `[false]` `[reject]` (intent-alignment) Draw tally and status asserted only when the human starts — no starter-specific draw code exists; `result()`'s draw branch and `computerMove()`'s status template are both asserted.
  - `[low]` `[patch]` (intent-alignment) Read-only `render()` not checked against state — added a state snapshot around `render()` at the start and after a computer win.
  - `[maybe-false]` `[defer]` (intent-alignment) Tests never render in a browser — carried; already deferred as medium (unverified).
  - `[low]` `[patch]` (intent-alignment) The Draws box wraps to a second row — confirmed at every width from 320 to 1280 px, caused by pass 1's `flex-wrap` patch, which was checked only for overflow; the header is now a title row over a three-column tally grid.
  - `[false]` `[reject]` (intent-alignment) Additions beyond the contract (`aria-disabled`, held-key prevent, toggle focus, labels, hint, colour classes, docs) — a descriptive inventory with no bad outcome claimed or found.
  - `[low]` `[reject]` (blind-hunter) The AI often blocks neither of two threats — same root and reason as the two-threat row above.
  - `[low]` `[reject]` (blind-hunter) The lost-position fixture hides that — same root; a different fixture would pin whichever rule the spec settles on. The new reference-minimax test pins the current lowest-index rule.
  - `[low]` `[patch]` (blind-hunter) "Never loses" claim too broad — same root as the Easy-off row; README qualified.
  - `[low]` `[patch]` (blind-hunter) README omits that Restart and R also drop a round uncounted — confirmed; README now names all three.
  - `[low]` `[patch]` (blind-hunter) Pressed toggles differ by hue only (1.06:1) — added an inset ring. The first version, as I specified it, matched the page colour and only made the button look smaller (zoomed screenshot); now a yellow band sits over the dark ring.
  - `[low]` `[patch]` (blind-hunter) Board jumps on narrow phones — same root as the status-wrap row; same fix.
  - `[low]` `[reject]` (blind-hunter) A short landscape screen needs scrolling — confirmed at 667x375 (status bottom 536 px before this pass, 548 px after); the page scrolls so nothing is lost, landscape play is unlikely, and a height cap adds a new sizing rule.
  - `[low]` `[patch]` (blind-hunter) The page never says "You are X" and the hint omits tap — the hint now says both.
  - `[low]` `[patch]` (blind-hunter) Tests protect neither the layout and a11y rules nor read-only `render()` — added source-text pins and the state snapshot.
  - `[low]` `[patch]` (blind-hunter) Tests don't limit `preventDefault` — added held Tab, held ArrowDown and fresh Space asserts.
  - `[low]` `[patch]` (blind-hunter) Orphan test comment — moved to the tally assert.
  - `[low]` `[defer]` (blind-hunter) The map lists the spec as in-progress with no review — confirmed; agent-context doc; deferred.
  - `[low]` `[defer]` (blind-hunter) Map `last_mapped` is in the future — carried (pass 1 metadata row); the reviewer adds that a too-late stamp could make a refresh skip commits.
  - `[low]` `[defer]` (blind-hunter) Map's AI check claim is misleading — carried (pass 1 pruning-claim row).
  - `[low]` `[defer]` (blind-hunter) CLAUDE.md guidance doesn't fit Crossline — carried (pass 1 CLAUDE.md row).
  - `[medium]` `[patch]` (verification-gap) A winning ninth mark is never tested — added an Easy ninth-mark win; checking the full board first now fails the suite.
  - `[medium]` `[patch]` (verification-gap) AI picks off the Normal tree are barely tested — added an unpruned reference minimax over all 4520 positions; root beta 5 now fails the suite.
  - `[low]` `[patch]` (verification-gap) Keys that must be left alone are unchecked — same root as the `preventDefault` row; same asserts.
  - `[low]` `[reject]` (verification-gap) The computer doesn't always block with two threats — same root and reason as the two-threat row above.
  - `[low]` `[defer]` (verification-gap) The map's position count is wrong — carried (pass 1 pruning-claim row).

### 2026-11-29 — Review pass (follow-up, pass 3)
- verdicts: 34 findings — high 0, medium 1, low 20, false 11, maybe-false 2
- cascade: `intent_gap` exists, so every `patch` and `defer` row below is moot: not applied, and not written to `deferred`. Carried rows keep their earlier verdict and route. The intent-gap row re-routes an earlier reject; its evidence says why.
- findings:
  - `[low]` `[defer]` (blind-hunter) CLAUDE.md turn-based paragraph says "CSS animates" — `carried`: same claim as the pass-1 CLAUDE.md wording row. Crossline has no animation; the map's Twofold note already says so.
  - `[low]` `[defer]` (blind-hunter) CLAUDE.md Stack parenthetical is out of alphabetical order (Crossline first, Twofold before Echopad) — `carried`: same claim as the pass-1 CLAUDE.md order row.
  - `[low]` `[defer]` (blind-hunter) CLAUDE.md shape rule puts pointer input on `pointerdown`, but Crossline and Pairflip use one `click` listener — new. The intent says click, and keyboard Enter/Space on a button needs click. The fix edits CLAUDE.md (agent-context). Grouped with row 34.
  - `[low]` `[patch]` (blind-hunter) README says the computer "always opens in the top-left corner"; with Easy on the opening is random 40% of the time (`computerMove()`) — new. Grouped with row 28. Moot.
  - `[false]` `[reject]` (blind-hunter) README browser note omits `forced-colors` and `forced-color-adjust` — refutation: browsers without them ignore the `@media (forced-colors)` block, so nothing breaks. The note lists what breaks older browsers, which is complete.
  - `[low]` `[patch]` (blind-hunter) `Math.random() < 0.4` is a bare constant in `computerMove()` — confirmed. A named constant is a direct fix. Moot.
  - `[false]` `[reject]` (blind-hunter) `result()` both returns status text and bumps the tally — `carried`: same claim as the pass-2 row. `result()` runs once per placed mark (`play()` for the human, `computerMove()` for the computer).
  - `[low]` `[patch]` (blind-hunter) `computerMove()` builds `empty` on every call, but only the Easy branch uses it — confirmed. No visible effect; a direct move. Moot.
  - `[low]` `[reject]` (blind-hunter) The page never says what Easy does — new. Copy beyond the contract: the button is labelled, the README documents it, and the hint already wraps to two lines at 320 px. A design choice for the user.
  - `[false]` `[reject]` (blind-hunter) No way to reset the tally — refutation: the contract says the tally survives Restart and toggles and lasts for the page session. A reset is not in the contract.
  - `[low]` `[defer]` (blind-hunter) CODEBASE_MAP metadata: future `last_mapped`, an "Auto-generated" header on a hand-edited file, stale `total_tokens` and file count — `carried`: same claim as the pass-1 metadata row.
  - `[low]` `[defer]` (blind-hunter) CODEBASE_MAP pruning claim (5478 positions) and "about 12 ms" timing, which depends on the machine — `carried`: same claim as the pass-1 and pass-2 pruning rows.
  - `[low]` `[defer]` (blind-hunter) CODEBASE_MAP spec tree line says `in-progress, no review pass yet` — `carried`: same claim as the pass-2 spec-status row.
  - `[low]` `[defer]` (blind-hunter) CODEBASE_MAP Crossline layout row gives layout results without noting that the node suite cannot see CSS (Echopad's gotcha says so) — new. The 320 px claim holds: headless Chrome at 320×640 shows no overflow after the pass-2 fixes. Agent-context doc.
  - `[low]` `[defer]` (blind-hunter) CODEBASE_MAP Crossline test notes omit the `@import` ban — `carried`: same claim as the pass-1 metadata row.
  - `[low]` `[patch]` (blind-hunter) No test for a draw the computer completes (O fills the last cell, "Computer took … Draw.") — new. The path shares `result()` with the asserted human draw, so the fix is a small assertion. Moot.
  - `[low]` `[defer]` (blind-hunter) The node suite never tests native Enter/Space activation of a focused cell; it checks only that Enter is not prevented — new. The pass-2 headless-Chrome probe showed plain Enter and Space mark a focused cell, so no defect. The map gotcha should state the limit. Agent-context doc.
  - `[low]` `[reject]` (blind-hunter) CSS source-text pins break on harmless reflows — new. Loosening them weakens guards on the forced-colors, grid and pressed-ring rules that earlier passes found broken. That is a judgement call, not a direct correction.
  - `[false]` `[reject]` (blind-hunter) The spec is not in the patch, so matrix claims cannot be checked from the diff — refutation: the spec is committed at `_bmad-output/implementation-artifacts/spec-crossline-tictactoe.md`, the path the test comment cites. Leaving it out of this review's diff was the review's own choice.
  - `[low]` `[reject]` (edge-case-hunter) One mark completing two lines highlights only the first — `carried`: same claim as the pass-2 row. Checked this pass: a walk of every Normal-mode game, both starters, finds no mark that completes two lines, for O or X. The case needs Easy, as the earlier row said. The fix adds a second line scan, which is more than a direct correction.
  - `[false]` `[reject]` (verification-gap) Removing the alpha-beta cutoff passes the whole suite — refutation: the current code cuts at line 94 and passes the root window. The verification layer timed the pruned empty-board search at 12.7 ms in Node. The spec sets no time bound. A work-counting test is more than a direct correction.
  - `[low]` `[defer]` (verification-gap) CODEBASE_MAP says pruning was checked on all 5478 O-to-move positions — `carried`: same claim as the pass-1 and pass-2 pruning rows.
  - `[medium]` `[intent_gap]` (intent-alignment) The Lost position row, "`getBestMove` blocks one (slower loss)", does not hold. With two open X threats every O reply loses at the same depth, so the scoring and the lowest-index tie rule pick a cell that blocks nothing: 166 of 508 such boards (`XOXOX....` → 5, threats at 6 and 8). The root sits inside `<intent-contract>` (the matrix row and the tie rule in Boundaries), so this is an intent gap. Two readings: (a) keep the tie rule and reword the row; (b) while O is lost, a tie goes to a blocking cell. The attempted (b) change is saved at `_bmad-output/implementation-artifacts/crossline-lost-position-block.patch`. It changes picks on exactly those 166 boards, all already lost, and keeps every test green, including the pinned 569/73 endings and the 4,520-position reference. Pass 2 logged this finding as reject. The reject rule stops this build editing the contract; it does not hide a contradiction, so it is re-routed here.
  - `[false]` `[reject]` (intent-alignment) Restart dropping a round is not asserted at the restart — refutation: `restart()` is `reset()` plus `render()`, with no `result()` call, so an abandoned round is never tallied, and the README says so. A dedicated assertion would be a small addition, not a fix.
  - `[false]` `[reject]` (intent-alignment) The status reads "You win!" where the matrix says "You win…" — the ellipsis is shorthand; no reading requires that character.
  - `[false]` `[reject]` (intent-alignment) Tests cover reachable boards only, while `getBestMove` accepts any 9-cell board — refutation: the function has no mark-count logic and returns a defined index for any board. The contract defines it as the best index for O, or -1 when the game is over, and the code does that.
  - `[low]` `[defer]` (intent-alignment) CODEBASE_MAP 5478 claim — `carried`: same claim as row 22.
  - `[low]` `[patch]` (intent-alignment) README "always opens top-left" — same defect as row 4; grouped with it. Moot.
  - `[maybe-false]` `[defer]` (intent-alignment) No browser run of this game; tests call stored handlers with fake events, so visuals and assistive tech are unchecked — `carried`: same claim as the pass-1 deferred item. If wrong, it is medium (unverified).
  - `[false]` `[reject]` (intent-alignment) The 320 px no-overflow and 1.06:1 contrast claims — refutation: headless Chrome at 320×640 shows no horizontal overflow, and 1.06:1 is computed from the palette. The ~12 ms claim is carried under row 12.
  - `[maybe-false]` `[reject]` (intent-alignment) The README browser range ("about 2022 or later") is untested. If wrong it is low, so rejected under the low rule. Settle with an old-browser check.
  - `[false]` `[reject]` (intent-alignment) The win highlight is colour only — `carried`: same claim as the pass-2 row. A normal-mode winning background differs in lightness at 6.51:1, and the status line and label name the result.
  - `[false]` `[reject]` (intent-alignment) Event wiring is tested through stored handlers, and the harness keeps one listener per type, so a second listener would be invisible — refutation: the source has one `keydown` and one `click` listener on `document` (checked). The harness limit is already a map gotcha.
  - `[low]` `[defer]` (intent-alignment) The intent says click for pointer input; CLAUDE.md's shape note says `pointerdown` — same defect as row 3; grouped with it.

### 2026-11-29 — Patch round (pass 3, after the intent decision)
- verdicts: unchanged from the pass-3 entry above.
- decision: the user chose option (b) at the intent gap (row 23). The saved patch is applied, and the Boundaries tie rule is edited to match: ties go to the lowest index, except that while O is lost a tie goes to a cell that blocks an X line.
- patched rows:
  - rows 4 and 28 (README top-left): "with Easy off" added to the opening sentence.
  - row 6 (bare 0.4): `const EASY_RANDOM = 0.4;` at the top of the script; `computerMove()` uses it.
  - row 8 (empty list built on every move): built only inside Easy's random branch. The draw order is unchanged: the first `Math.random()` decides the chance, the second picks the cell.
  - row 16 (no test for a computer-completed draw): test added. Normal mode, computer first; O's ninth mark at 8 fills the board as `OOXXXOOXO`. Asserts the status, no `win` cells and Draws +1 by delta.
- deferred and written to the frontmatter: rows 3 and 34 (CLAUDE.md pointer rule), row 14 (map CSS-limit gotcha), row 17 (native Enter/Space test limit). Carried rows are not deferred again.
- reverted: the implementer's unrequested edit to `docs/CODEBASE_MAP.md`. It is agent-context and deferred to the cartographer.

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

### Follow-up review pass (2026-11-29)

Status: done

**Summary:** Second review of the finished game. The rules and AI are unchanged. Fixes cover layout, forced-colors and toggle visibility, the hint, two README claims and test gaps.

**Open decision for the user:** the I/O matrix row "Lost position: blocks one (slower loss)" is not true in general. When X has two threats every O reply loses equally fast, so the lowest-index tie-break applies and the computer blocks neither threat on 166 of 508 such boards (`XOXOX....` → 5). Only random Easy moves lead there. Options: (a) keep pure minimax and reword the row; (b) prefer a blocking cell among tied moves, changing the tie rule in the contract and in the test's reference minimax.

**Files changed:**
- `crossline.html` -- title row over a three-column tally grid; two-line status; ring on pressed toggles; forced-colors block; hint says "You are X" and "tap".
- `tests/test-crossline.mjs` -- ninth-mark win, reference minimax on 4520 positions, `preventDefault` limits, read-only state check, CSS and markup pins, comment moved.
- `README.md` -- never-loses limited to rounds played entirely with Easy off; Restart and R also drop a round uncounted.
- `docs/CODEBASE_MAP.md` -- the implementer also updated Crossline rows unasked to match the patches; checked and kept.
- This spec -- triage log, one deferred item, this result.

**Review findings (36):**
- Patched, 11 entries (high 0, medium 3, low 8): colour-only states (medium); ninth-mark win test (medium); reference-minimax test (medium); status reflow; tally wrap; README never-loses scope; README uncounted rounds; hint; CSS and read-only test pins; `preventDefault` test limits; test comment.
- Deferred: 1 new (map's spec-status line); 5 rows carried from pass 1.
- Rejected: second completed line not highlighted (needs Easy and a ninth mark; "the winning line" is shown; fix adds logic); modifier + Enter/Space activates (native, unlikely, adds a branch); two-threat blocking (any fix edits this spec; see the open decision); Easy opening not cell 0 (matches the intent); win highlight colour only (6.51:1 lightness change in normal mode); walk uses `play()` and `winLine` (both covered elsewhere); draw asserted for one starter (no separate code); list of additions (no defect); short landscape scroll (page scrolls, unlikely, adds a sizing rule).

**Follow-up review recommendation:** `false`. This follow-up patched no `high` entry.

**Verification:** all 11 `tests/test-*.mjs` pass on local Node. Headless Chrome at 320, 344, 360, 375, 390, 412, 500, 1280 and 667x375: tally boxes on one row, no horizontal overflow, board top unchanged from start through a computer win and Restart. Forced-colors emulation: cell borders, winning cells and pressed toggle visible; keyboard focus ring present in both modes. Plain Enter and Space mark a focused cell. Eight injected faults (root beta, loss depth, draw before win, `preventDefault`, Easy toggle, header grid, forced-colors block, status height) each fail the suite.

**Corrections to pass 1:**
- Its header fix left the Draws box alone on a second row at every width. It was checked only for overflow, with no look at the page.
- Its diff file included this spec, so reviewers meant to be spec-blind saw it. This pass left it out of the diff, but the blind and verification-gap reviewers still cite it, having reached it through the repository.
- The implementer reported that the "Lost position" row held only through the tie-break. The matrix audit let it pass, and the final report did not mention it.
- Its triage left two parts of one blind-hunter finding unlogged: board role and label unpinned (pinned now), and only two "Computer took" cell names asserted (not separately addressed).

**Residual risks:** not checked on a real phone, Safari, Firefox, a screen reader or real Windows High Contrast (Chrome emulation only); chords were synthetic key events; CI's Node 24 not run (nothing pushed). The longer hint wraps to two lines, and at 667x375 the status now ends 12 px lower.

### Follow-up review pass 3 (2026-11-29) — blocked

Status: blocked
Blocking condition: intent gap

**Unresolved question:** the Lost position row ("`getBestMove` blocks one (slower loss)") contradicts the scoring and the lowest-index tie rule in Boundaries when X has two open threats. Pick one:
- (a) keep lowest-index ties and reword the row, so a lost position promises no particular block;
- (b) while O is lost, a tie goes to a cell that blocks an X line, and the tie rule in Boundaries is edited to match. The saved patch implements (b).

**Saved patch:** `_bmad-output/implementation-artifacts/crossline-lost-position-block.patch` (option b). It was tested in the working tree, then reverted; it applies to HEAD with `git apply`. It changes picks on 166 of 4,520 reachable O-to-move boards, all double-threat positions where O is already lost. The 569/73 endings and the 4,520-position reference still pass. Option (a) needs no patch.

**Moot, not applied (cascade under the intent gap):** README "top-left" with Easy off; a named constant for the 0.4 Easy chance; moving the `empty` build into the Easy branch; an assertion for a computer-completed draw. This pass's deferrals are not written to `deferred`.

**Verification:** all 11 `tests/test-*.mjs` pass on HEAD after the attempt was reverted. The attempt passed the Crossline suite before the revert.

**Residual risks:** the patch is a candidate, checked only by the suite and a pick comparison. The review layers did not see it.

**Workflow note:** pass 2 logged this finding as reject. That rule stops this build from editing the contract, but it does not hide a contradiction, so it is re-routed here.

### Follow-up review pass 3 (2026-11-29) — done

Status: done

**Summary:** Third review of the finished game. The lost-position matrix row was a real contradiction in the contract. The user chose to block on lost ties, and that is applied. Four smaller review items were applied too. Normal-mode play is unchanged: picks change only on the 166 double-threat boards, all already lost, and the Normal-mode endings stay 569/73.

**Files changed:**
- `crossline.html` — lost-position tie-break; `EASY_RANDOM`; empty list built only for Easy's random pick.
- `tests/test-crossline.mjs` — double-threat block case; reference minimax with the same tie rule; computer-completed draw case.
- `README.md` — "with Easy off" on the opening sentence.
- `_bmad-output/implementation-artifacts/spec-crossline-tictactoe.md` — Boundaries tie rule (user decision), pass-3 triage, three deferrals, this result.
- `_bmad-output/implementation-artifacts/crossline-lost-position-block.patch` — the saved attempt, now applied.

**Review findings:** 34 across four layers. 5 patch rows (4 fixes, all low). 1 intent gap (medium), resolved by the user. 13 defer rows (3 new items; the rest carried). 15 reject rows. Each rejection and its reason is in the triage log.

**Follow-up review recommendation:** `false`. No high was patched.

**Verification:** all 11 `tests/test-*.mjs` pass. Mutations of the draw tally, the draw text and the Easy pick are each caught. Compared with the committed version, picks change on exactly 166 boards, all double-threat positions where O is already lost. The Normal-mode endings (569/73) and the 4,520-position reference pass.

**Residual risks:** the lost-tie rule is now the user's chosen reading; its visible effect is limited to Easy-mode positions. No browser, screen-reader or Safari run. CSS is checked as source text and in earlier headless-Chrome probes only.
