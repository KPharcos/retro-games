---
title: 'Glowgrid: original 5x5 lights-toggle puzzle with a GF(2) hint'
type: 'feature'
created: '2026-12-06'
status: 'done'
baseline_revision: 'c89656b0a7684699669d280c3219f7882eb64efb'
review_loop_iteration: 0
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred: []
---

<intent-contract>

## Intent

**Problem:** The collection has no lights-toggle puzzle. The user asked for one as a single HTML file with a DOM grid: 5x5 lights, a click toggles the cell and its 4 orthogonal neighbours, puzzles generated from all-off by 10-20 random clicks (so always solvable), win when all lights are off, move count and par (random clicks used) shown, New puzzle and Reset-to-start buttons; stretch: a "show hint" that highlights one cell of a real solution found by Gaussian elimination over GF(2).

**Approach:** Add `glowgrid.html` (original name; the classic toy's name is not used) as a turn-based DOM game shaped like `crossline.html`: 25 `<button>` cells in `#board`, one document `click` listener routing cells and page buttons by `e.target.id`, `onKey` on `e.code`, actions update state and call `render()` directly (no canvas, no `step`, no rAF). Pure rules (`press`, `solve`) are separate from the shell. Build the stretch hint. Add `tests/test-glowgrid.mjs` and list the game in the docs.

## Boundaries & Constraints

**Always:** one bare `<script>`; top-level `let` state; `reset()` and read-only `render()`; board is 25 booleans, index `r*5+c`; generation picks `par` **distinct** cells (10..20 inclusive, drawn with `Math.random`) and presses them from all-off, regenerating if the result is all off (a 12- or 16-cell quiet pattern can cancel to nothing); `solve(board)` is pure, returns the minimum-weight solution (array of 25 booleans, or of indices — implementer's choice, tests follow) among all solutions (rank 23, so 2 free variables, 4 candidates), or `null` when unsolvable; the hint marks the lowest index of that solution for the current board and clears on the next press, reset or new puzzle; cells keep accessible names (`Row r, column c, on|off`, `, hint` when hinted) and `aria-disabled="true"` once solved; `#status` is `aria-live="polite"`; focus-visible outline and a `forced-colors` block like Crossline's.

**Never:** no saved best / `localStorage` (no points score, like Crossline and Minefield); no canvas, timers, rAF, audio, external assets, emoji; no undo, size options, or move limit; never use the name "Lights Out" in the page or docs.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Centre press | all off, press 12 | 7, 11, 12, 13, 17 on; moves 1 | — |
| Corner / edge press | press 0; press 2 | 0,1,5 toggled; 1,2,3,7 toggled | no wrap-around |
| Generate | `reset()` | par in 10..20; start equals XOR of par distinct presses; not all off | quiet-pattern result → regenerate |
| Solve | board from one press at 12 | solution is exactly [12] | — |
| Unsolvable | only cell 0 on | `solve` → `null` | hint does nothing if `null` |
| Hint | press Hint | lowest cell of minimal solution gets `hint` class and label; status says so | none shown once solved |
| Win | last light turned off | status `Solved in N moves (par P).`; cells disabled; further cell clicks ignored | — |
| Reset to start | after moves | start board restored, moves 0, hint cleared, par unchanged | — |
| New puzzle | button or N | fresh board, moves 0, new par | — |
| Keys | R, N, H | reset, new, hint; `e.repeat` or Ctrl/Meta/Alt ignored | held Enter/Space preventDefault like Crossline |

</intent-contract>

## Code Map

- `crossline.html` -- golden shape: header boxes, `.buttons`, `#board` grid of created buttons (`cellEls`), `setText`/`setAttr` diffing in `render()`, document `click` routing by `t?.id`, `onKey` repeat/modifier guards, forced-colors block. Copy its style and palette.
- `tests/harness.mjs` -- `load(file, globals)`; pass a custom `document` and a stub `Math` (queued `random`).
- `tests/test-crossline.mjs:31-80` -- `makeDoc()` stub (persistent element per id, asserts every id is in the markup, `createElement`/`appendChild`) and `stubMath` queue: reuse the pattern.
- `CLAUDE.md` -- game count (eighteen → nineteen), game list, test file list, test command, turn-based DOM examples; insert Glowgrid after Gapwing (alphabetical).
- `README.md` -- game table (line ~14), play links (~28), clone list (~30), controls sections (`### Gapwing controls` ~133), test command (~287); insert after Gapwing.
- `docs/CODEBASE_MAP.md` -- diagram nodes (~27, ~48), tree (~142, ~162, specs ~185), module section after `### gapwing.html` (~331), tests heading (~520) and notes (~548), navigation/test command (~720); insert after Gapwing.
- `.github/workflows/test.yml` -- globs `tests/test-*.mjs`; no change.

## Tasks & Acceptance

**Execution:**
- `glowgrid.html` -- create the game per Intent/Boundaries: header boxes Moves and Par; buttons `#new` "New puzzle", `#restart` "Reset", `#hint` "Hint"; `#board` role=group 5x5; `#status`; help line `#keys` "Click / tap / Enter / Space: press a light · H: hint · R: reset · N: new puzzle"; pure `press(board, i)` (returns a new board) and `solve(board)`; shell `reset()` (new puzzle), `restart()` (back to start), `play(i)`, `showHint()` -- the user's requested game.
- `tests/test-glowgrid.mjs` -- assert markup (one script, banned APIs, ids, aria-live, forced-colors, no "Lights Out"), every I/O matrix row, `solve` correctness on 200 generated puzzles (applying it clears the board, weight ≤ par), purity of `press`/`solve`, regeneration when queued randoms pick a 12-cell quiet pattern, and render writes only on change -- rules need a self-check.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- list Glowgrid in its alphabetical place everywhere games are listed, as the project rule requires.

**Acceptance Criteria:**
- Given the page opens, when it loads, then a 5x5 grid shows some lights on, Moves 0 and Par between 10 and 20.
- Given any generated puzzle, when the player presses exactly the cells `solve` returns, then every light is off and the status reports the win with moves and par.
- Given an unsolved board, when the player clicks Hint, then exactly one cell is highlighted and pressing it keeps the board solvable in one fewer move.
- Given `node tests/test-glowgrid.mjs`, when run with the other tests, then all pass.

## Spec Change Log

## Review Triage Log

### 2026-12-06 — Review pass
- verdicts: 22 findings — high 0, medium 1, low 16, false 5, maybe-false 0
- findings:
  - `[low]` `[patch]` (verification-gap) solve's tie-break between equal-weight minimum solutions is unpinned; `<=` mutant passed — added a tied-board assertion (presses [0,2,4,5,7,9] vs [15,17,19,20,22,24]); `<=` mutant now fails.
  - `[false]` `[reject]` (intent) game titled Glowgrid, not "Lights Out" — deliberate: project and system rules forbid reusing an existing game's name; the mechanic is delivered in full.
  - `[false]` `[reject]` (intent) random clicks are distinct cells, not independent — a defensible reading of "10-20 random clicks"; repeats would cancel and make par count clicks that do nothing.
  - `[low]` `[patch]` (intent) button labels "Reset"/"Hint" drift from the user's "reset-to-start"/"show hint" — relabelled "Reset to start" and "Show hint"; tests and README follow.
  - `[low]` `[reject]` (intent) visible highlight/win checked only as class/aria/text in a stub DOM — repo-wide test approach; headless Chrome screenshot confirmed the hint ring and lit cells render.
  - `[low]` `[reject]` (edge-case) Approach says cells route by e.target.id, code routes cells by element identity like Crossline — no behaviour impact; the only fix is a spec edit.
  - `[false]` `[reject]` (blind) par is not the fewest presses — intent defines par as "number of random clicks used".
  - `[false]` `[reject]` (blind) no difficulty floor, some puzzles need ~4 presses — intent asks for 10-20 random clicks only; a floor would be new behaviour.
  - `[low]` `[reject]` (blind) win line says "1 move" where the matrix example says "moves" — correct grammar for N=1; the matrix row gives the format, not a ban on the singular.
  - `[low]` `[patch]` (blind) map tree said spec `status: in-progress` — now `status: done`.
  - `[low]` `[patch]` (blind) map frontmatter totals stale — total_files and prose count 67, last_mapped 2026-12-06; total_tokens left.
  - `[false]` `[reject]` (blind) spec missing from the reviewed diff — by design: the workflow keeps the spec out of the diff and gives it only to the edge-case layer.
  - `[low]` `[reject]` (blind) H/R/N read only on e.code — CLAUDE.md makes the e.key fallback optional; needs new branches for non-QWERTY layouts, rare.
  - `[low]` `[reject]` (blind) no arrow-key roving focus on the grid — not asked; Crossline and Pairflip don't have it; adds a feature.
  - `[medium]` `[patch]` (blind) no status feedback after a press, so screen readers hear nothing — a non-winning press now sets #status to the lit count ("6 lights on." / "1 light on."); goal text kept after reset and new puzzle.
  - `[low]` `[patch]` (blind) #hint button not disabled once solved — render() sets aria-disabled on #hint, dimmed by CSS; tested at load, after win, after reset.
  - `[low]` `[reject]` (blind) cell name built twice (cellName and aria-label) — same pattern as Crossline; no named caller that diverges.
  - `[low]` `[patch]` (blind) 32-bit bitmasks silently cap the board at 30 cells — added a `shortcut:` comment in solve().
  - `[low]` `[patch]` (blind) hint tie-break untested — grouped with the verification-gap row above; same assertion.
  - `[low]` `[reject]` (blind) the name check covers only the page, not docs — docs are clean; guarding them is test scope nobody asked for.
  - `[low]` `[reject]` (blind) click on a non-cell, non-button target untested — plain fall-through in a 4-branch if/else; no reachable failure.
  - `[low]` `[reject]` (blind) #hint is a button here but help text in Boxpush/Lanehop/Wordfall — renaming spans html, tests and docs; harm limited to cross-game greps.

## Design Notes

GF(2) solver: rows as 26-bit ints (bits 0-24 = which presses toggle that cell, bit 25 = cell lit). Eliminate to RREF; a row `0…0|1` means unsolvable. Free columns (2 on 5x5) are enumerated (2^f assignments); each pivot variable = its row's rhs XOR the free values it references; keep the lowest-weight result. The toggle matrix is symmetric, so row i = column i = press i's mask.

## Verification

**Commands:**
- `node tests/test-glowgrid.mjs` -- expected: exits 0.
- `for t in tests/test-*.mjs; do node "$t" || exit 1; done` -- expected: all exit 0.

**Manual checks (if no CLI):**
- Open `glowgrid.html`: pressing lights toggles a plus shape; Hint marks a cell; solving shows the win line.

## Auto Run Result

Status: done

**Summary:** Added Glowgrid, an original 5x5 lights-toggle puzzle (turn-based DOM, Crossline shape): a press toggles a plus; puzzles come from 10-20 distinct random presses on an all-off board (redrawn if they cancel out); Moves and Par shown; New puzzle, Reset to start and Show hint buttons plus N/R/H keys; the hint marks the lowest cell of the fewest-press solution from GF(2) Gaussian elimination over all 4 null-space candidates.

**Files:**
- `glowgrid.html` -- the game.
- `tests/test-glowgrid.mjs` -- rules, generation replay, solver min-weight and tie-break, every I/O matrix row, shell and keys.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- Glowgrid listed after Gapwing everywhere.

**Review:** 22 findings. Patched 7 entries (medium 1, low 6): screen-reader status after a press, #hint disabled once solved, user-worded button labels, tie-break test, 32-bit shortcut comment, two map fixes. Deferred none. Rejected 15 (5 false, 10 low) with reasons in the triage log.

**Follow-up review:** false -- one medium and no high patched.

**Verification:** `for t in tests/test-*.mjs; do node "$t"; done` -- all 19 pass after the patches. Headless Chrome screenshot shows the grid, Moves/Par and the hint ring on the hinted cell.

**Residual risks:** the dimmed Show hint button and the forced-colors look were not viewed in a browser; `total_tokens` in the codebase map was not recomputed.
