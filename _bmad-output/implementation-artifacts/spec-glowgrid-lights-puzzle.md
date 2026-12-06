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
deferred:
  - summary: >-
      Off cells have about 1.33:1 contrast against the board, below WCAG 1.4.11's 3:1 for control boundaries.
    evidence: |-
      .cell is #3a4560 on #2a3346 (relative luminance 0.060 vs 0.033). Lit cells are clearly visible and the grid layout shows where off cells are, but a low-vision player may not see the boundary. The palette is copied from crossline.html, so a fix should be made across both games.
    location: >-
      glowgrid.html .cell and #board colours
    severity: low
  - summary: >-
      `.idea/` is untracked and not in .gitignore, so a later `git add -A` would commit editor files.
    evidence: |-
      `git status` shows `?? .idea/`, present before this run (created 2026-12-03). Not caused by Glowgrid.
    location: >-
      .gitignore
    severity: low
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

### 2026-12-06 — Review pass (follow-up)
- verdicts: 24 findings — high 0, medium 0, low 20, false 4, maybe-false 0
- findings:
  - `[low]` `[reject]` (intent) tests exercise pure logic and a stub DOM, not a real browser, so a CSS typo would pass — carried: repo-wide test approach; a headless Chrome screenshot confirmed the hint ring and lit cells.
  - `[low]` `[reject]` (intent) post-win lockout is `aria-disabled` plus guards in play()/showHint(), not native `disabled` — Crossline locks the same way; the guards make a real click a no-op.
  - `[low]` `[patch]` (verification-gap) a press that leaves the lit count unchanged rewrites #status with identical text, so the aria-live region says nothing — verified: cell 2 pressed twice from {1, 2, 10} gives "3 lights on." both times. Fixed: status is `Move N: K lights on.`, new test pins two equal-count presses writing twice.
  - `[low]` `[patch]` (blind) test PRNG `seed * 1103515245` passes 2^53 and loses low bits — verified: 34 distinct values of seed % 512 over 30000 draws. Fixed: mulberry32 from the same seed; all assertions still pass.
  - `[false]` `[reject]` (blind) spec status in-review vs the map's `done`, and an empty Spec Change Log — the status is transient and is `done` at finalize; the Change Log is only written on a bad_spec loopback.
  - `[low]` `[patch]` (blind) map says totals were "measured by the scanner at this refresh" but total_tokens was not recomputed — fixed: the line now says total_files was counted at this refresh and total_tokens carries over from the previous scan.
  - `[false]` `[reject]` (blind) par is a loose generator count, not the optimum — carried: the intent defines par as "number of random clicks used".
  - `[low]` `[reject]` (blind) hints are free, unlimited and untracked — the intent sets no hint limit or penalty; a counter or cap is new behaviour.
  - `[false]` `[reject]` (blind) no undo, so a mis-tap costs moves — the intent specifies a move count of clicks and Reset to start as the way back; no bad outcome beyond the stated rules.
  - `[low]` `[reject]` (blind) CSS checked by brittle regexes and no browser run recorded — Crossline's test uses the same regex style; the headless Chrome check is recorded in Auto Run Result.
  - `[low]` `[reject]` (blind) 25 Tab stops and no arrow-key movement — carried: not asked; Crossline and Pairflip have none.
  - `[low]` `[reject]` (blind) focus stays on a disabled cell after a win, so reaching #new by Shift+Tab takes many presses — the N key starts a new puzzle in one press; moving focus is new behaviour and Crossline does not do it.
  - `[low]` `[reject]` (blind) light state lives in aria-label, not aria-pressed — the status line now reports each press; Crossline labels cells the same way.
  - `[low]` `[defer]` (blind) off cells (#3a4560 on #2a3346) have about 1.33:1 contrast, below WCAG 1.4.11's 3:1 — verified by calculation; the palette is Crossline's, so it is shared with another game and is not a Glowgrid-only change.
  - `[low]` `[reject]` (blind) H, R and N read only on e.code — carried: CLAUDE.md makes the e.key fallback optional.
  - `[low]` `[reject]` (blind) showHint's `if (!s) return` is unreachable in play and tests set state by name — the branch is commented as defensive and the test pattern matches test-crossline.
  - `[low]` `[defer]` (blind) `.idea/` is untracked and not in .gitignore — pre-existing editor folder from before this run, not caused by this story; fix edits .gitignore.
  - `[low]` `[reject]` (edge-case) labelled keys H, R, N do nothing on other layouts — carried: CLAUDE.md makes the e.key fallback optional.
  - `[low]` `[patch]` (edge-case) edge presses keep the lit count, so aria-live stays silent — same root cause as the verification-gap row above; same fix.
  - `[low]` `[patch]` (edge-case) replay() with too few draws gives NaN par and loops forever, hanging CI — fixed: all draws go through draw(), which asserts `replay: draws exhausted`.
  - `[low]` `[patch]` (edge-case) test LCG loses low bits past 2^53 — same root cause as the PRNG row above; same fix.
  - `[false]` `[reject]` (edge-case) spec task text says buttons "Reset"/"Hint" but page says "Reset to start"/"Show hint" — fix would edit this build's spec; the page now uses the user's own wording.
  - `[low]` `[reject]` (edge-case) cells route by element identity, not e.target.id — carried: no behaviour impact, same as Crossline.
  - `[low]` `[patch]` (edge-case) map total_tokens stale though called measured — same root cause as the map row above; same fix.

### 2026-12-06 — Review pass (follow-up 2)
- verdicts: 37 findings — high 0, medium 0, low 26, false 11, maybe-false 0
- findings:
  - `[false]` `[reject]` (blind) spec left out of the reviewed diff — carried: by design; the spec is the claims file, given to the edge-case layer only; the diff covers every code and doc file since baseline.
  - `[false]` `[reject]` (blind) spec `status: in-review` and uncommitted while HEAD says done — carried: in-flight workflow state; finalize sets done and commits.
  - `[false]` `[reject]` (blind) `## Spec Change Log` is empty — carried: the log is written only on a bad_spec loopback, and this pass has none.
  - `[false]` `[reject]` (blind) spec Tasks line says buttons "Reset" / "Hint" — carried: the fix would edit this build's spec; the page uses the user's wording "Reset to start" / "Show hint".
  - `[low]` `[reject]` (blind) win line says "move" for one press — carried: correct grammar at N=1.
  - `[false]` `[reject]` (blind) `.gitignore` adds `.idea/`, not Glowgrid — the user asked for it; it is its own commit (93a8d12), so it splits out cleanly at merge.
  - `[low]` `[patch]` (blind) codebase map test notes say the draws come from "a seeded LCG"; the test uses mulberry32 — wording only; fixed to "seeded mulberry32 generator". Same defect as the verification-gap row below.
  - `[low]` `[patch]` (blind) map navigation says "a size change means new `N`"; past 30 cells the 32-bit masks wrap silently (`1 << 36` is 16 in JS) — fixed in the map: the line names the 30-cell limit and points to the shortcut comment in `solve`. A throw above 30 cells is rejected as more than a correction.
  - `[low]` `[patch]` (blind) map gotcha says `solve()` is exact "only because" of rank 23; exactness comes from enumerating all 2^free candidates, and rank only sets their count (4) — fixed: wording in the map.
  - `[low]` `[reject]` (blind) map header says "Auto-generated by Cartographer" though hand-edited, `last_mapped` format changed, `total_tokens` stale — rerunning Cartographer is a separate job; the map already says total_tokens carries over and was not recomputed.
  - `[low]` `[patch]` (blind) map says the node suite "never ran the page in a browser" but does not record the build-time headless Chrome check that Crossline's entry records — fixed: one sentence in the Glowgrid gotcha. Same defect as the intent row below.
  - `[low]` `[patch]` (blind) README: "The mark goes on the next press" reads as "appears"; it clears — fixed to "clears".
  - `[low]` `[reject]` (blind) README browser line omits `@media (forced-colors)` and `forced-color-adjust` — older browsers ignore the unknown rule and property and still play, so the minimum version is unchanged; Crossline's line has the same omission.
  - `[low]` `[reject]` (blind) carried: hints are free and untracked — the intent sets no hint cost, and the controls say the mark is not a press.
  - `[low]` `[reject]` (blind) par has no on-page explanation — the README says what par is, and the status line shows "(par P)" in the user's own definition.
  - `[low]` `[reject]` (blind) carried: labelled H/R/N read only from `e.code`; CLAUDE.md makes the `e.key` fallback optional.
  - `[low]` `[defer]` (blind) carried: off cells about 1.33:1 contrast — already in the deferred list, not added again.
  - `[low]` `[reject]` (blind) carried: 25 Tab stops and no arrow keys; Crossline and Pairflip do not have them either.
  - `[low]` `[reject]` (blind) R and N act at once with no confirm — the same as the Reset to start and New puzzle buttons the intent asks for; no confirm was asked, and the README already says there is no undo.
  - `[low]` `[reject]` (blind) cells have no `:hover`, `:active` or `transition` — styling polish the intent does not ask for; the pointer cursor and focus ring still show the target, and no function is lost.
  - `[low]` `[reject]` (blind) carried: `showHint`'s `if (!s) return` cannot fire from play; the comment says generated boards are always solvable.
  - `[low]` `[reject]` (blind) no test checks rank 23 or the 1-in-4 solvable count — the claim is right (rank 23 gives 2^23 of 2^25 boards); the minimum-weight loop and the quiet-pattern solvability test cover the solver.
  - `[low]` `[reject]` (edge-case) carried: labelled H/R/N do nothing on Dvorak or Colemak; CLAUDE.md makes the `e.key` fallback optional.
  - `[false]` `[reject]` (edge-case) carried: spec Tasks text says "Reset" / "Hint" — the fix would edit this build's spec.
  - `[low]` `[reject]` (edge-case) carried: cells route by element identity, not `e.target.id`; no behaviour effect.
  - `[low]` `[patch]` (verification-gap) map says the test draws come from "a seeded LCG"; mulberry32 is used — fixed with the blind row above.
  - `[low]` `[patch]` (verification-gap) the test regex `/:focus-visible \{ outline/` also matches the forced-colors rule `button:focus-visible { outline-color: CanvasText; }`, so deleting the main focus ring leaves the suite green — fixed: the regex now matches `outline: 3px solid #ffcf5c`.
  - `[low]` `[reject]` (verification-gap) lit cell, hint ring and board `aspect-ratio` have no test guard, and six CSS mutants pass — a guard for each is more than a correction, and source-text regexes cannot judge looks; recorded as residual risk.
  - `[low]` `[reject]` (intent) carried: the lit look, hint ring and win look are checked only as class, aria and text; a headless Chrome check was taken at build time.
  - `[false]` `[reject]` (intent) the suite pins stricter readings (distinct picks, fewest-press hint, input lock, R/N/H, singular move); looser readings would fail them, but each is a design choice triaged earlier, not a defect.
  - `[false]` `[reject]` (intent) carried: spec Tasks text Reset / Hint — as the edge-case row above.
  - `[false]` `[reject]` (intent) carried: spec status uncommitted — as the blind row above.
  - `[false]` `[reject]` (intent) carried: reviewed diff excludes the spec, and the test header names it — as the blind row above.
  - `[low]` `[defer]` (intent) carried: off-cell contrast — already deferred.
  - `[false]` `[reject]` (intent) the spec Approach says "25 `<button>` cells in `#board`"; the markup `#board` is empty and the cells are built at load, as in Crossline — after load the 25 buttons exist. The fix would edit the spec.
  - `[low]` `[reject]` (intent) carried: the Approach says routing by `e.target.id`; cells route by identity, as in Crossline.
  - `[low]` `[patch]` (intent) the headless Chrome check lives only in the spec's Auto Run Result, not in the repo — fixed: the map now records it. Same defect as the blind row above.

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

**Review (first pass):** 22 findings. Patched 7 entries (medium 1, low 6): screen-reader status after a press, #hint disabled once solved, user-worded button labels, tie-break test, 32-bit shortcut comment, two map fixes. Deferred none. Rejected 15 (5 false, 10 low) with reasons in the triage log.

**Follow-up review:** false -- one medium and no high patched.

**Verification:** `for t in tests/test-*.mjs; do node "$t"; done` -- all 19 pass after the patches. Headless Chrome screenshot shows the grid, Moves/Par and the hint ring on the hinted cell.

**Residual risks:** the dimmed Show hint button and the forced-colors look were not viewed in a browser; `total_tokens` in the codebase map was not recomputed.

**Follow-up review pass (2026-12-06):** 24 findings — high 0, medium 0, low 20, false 4. Patched 7 rows over 4 root causes (low): status text now carries the move number so equal-count presses still announce; test PRNG replaced with mulberry32; replay() fails instead of looping when draws run out; the map wording no longer calls total_tokens measured. Deferred 2 (off-cell contrast shared with Crossline; untracked `.idea/`). Rejected 15 with reasons in the triage log, six of them carried from the first pass.

**Follow-up verification:** `for t in tests/test-*.mjs; do node "$t"; done` — all 19 pass after the patches. Patch diff read in full.

**Follow-up review recommended:** false — no high patched on this pass (patched counts: low 7).

### Follow-up pass 2 (2026-12-06)

**Summary:** Second follow-up review of the committed Glowgrid change. Nothing functional changed; the patches fix the map wording (seeded mulberry32; exactness reason; the 30-cell limit of the 32-bit masks; the build-time headless Chrome check), the README hint wording ("clears"), and a test regex that matched the forced-colors rule instead of the main focus ring.

**Review:** 37 findings — high 0, medium 0, low 26, false 11. Patched 8 rows over 5 root causes, all low. Deferred none new: the off-cell contrast row was already deferred and is carried, not added again. Rejected 27 with reasons in the triage log, 17 of them carried from earlier passes. The `.idea/` item in the deferred list is resolved by commit 93a8d12 and is left in place, since the deferred list is append-only.

**Verification:** `for t in tests/test-*.mjs; do node "$t"; done` — all 19 pass after the patches. The patch diff was read in full. One doubled sentence in the map was reworded by hand after the implementer reported, and `node tests/test-glowgrid.mjs` was re-run.

**Follow-up review recommended:** false — no high patched on this pass.

**Residual risks:** the dimmed Show hint button and the forced-colors look have still not been seen in a browser beyond the one build-time screenshot; off-cell contrast stays deferred.
