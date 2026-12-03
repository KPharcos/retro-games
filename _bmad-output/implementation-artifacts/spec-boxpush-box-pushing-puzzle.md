---
title: 'Boxpush: original box-pushing puzzle'
type: 'feature'
created: '2026-12-03'
status: 'done'
baseline_revision: '8c8bbe5755cad2f9b507709a677812a87c53f1f1'
review_loop_iteration: 0
followup_review_recommended: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      docs/CODEBASE_MAP.md drift after Boxpush: total_files (55, now 58), total_tokens and last_mapped are stale; the spec tree line still says "status: in-progress, first implementation, no review pass yet"; and the Canvas 2D convention bullet says the canvas games "use setText() only for #status", which is false for Boxpush's #hud and level buttons.
    evidence: |-
      Review pass 1 (blind-hunter, verification-gap). The map is cartographer output linked from CLAUDE.md, so the fix edits an agent-context doc; a cartographer re-map refreshes it, as for earlier games.
    location: >-
      docs/CODEBASE_MAP.md
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no box-pushing puzzle. The user wants one in a single HTML file: levels written as text arrays in the standard symbols (`#` wall, `@` player, `$` box, `.` goal, `*` box on goal, `+` player on goal), 5 small original levels of rising difficulty, arrow-key moves that push one box (never pull, never two), a win when every box is on a goal, move and push counters, undo (Z) with full history, restart (R), level select. Stretch: solved levels and best move counts saved in `localStorage`.

**Approach:** Add `boxpush.html` (original name "Boxpush", own palette and levels) as a turn-based canvas game: actions update state and call `render()` directly, no rAF loop. Add `tests/test-boxpush.mjs` through `tests/harness.mjs`, with a BFS solver that proves every level solvable and rising in optimal move count.

## Boundaries & Constraints

**Always:**
- One self-contained HTML file, vanilla JS, inline CSS, exactly one bare `<script>`; top-level `let` state; `reset()` (reloads the current level); `onKey(e)` on `e.code` via `document.addEventListener('keydown', …)`; one document `click` listener for the buttons (ids `undo`, `restart`, `lv1`..`lv5`).
- `LEVELS` is an array of 5 string arrays in the standard symbols; space is floor; rows may be ragged. `parse(rows)` is pure and returns `{ w, h, walls, goals, boxes, player }` (cells as `y*w+x` indexes) and throws unless there is exactly one player and as many boxes as goals (at least one).
- Move rule: the target cell is a wall → nothing happens (no move counted). The target holds a box → it moves only if the cell beyond is neither wall nor box; player and box both step, moves+1, pushes+1. Otherwise the player steps, moves+1.
- Every counted move pushes a snapshot `{ player, boxes, pushes }` on `history`; `moves` is `history.length`. Z pops one snapshot (any depth, back to the start); undo at the start does nothing. R reloads the level and clears history.
- Solved: every box on a goal. Then arrows are ignored; Z, R and level select still work. The status line says the level, moves and pushes and whether the record improved.
- Level select: buttons Level 1-5 and keys Digit1-5 / Numpad1-5 load that level; the current level button is marked by class. HUD text shows `Level n/5`, moves, pushes, best for this level.
- Saved records: `localStorage['boxpush-best']` holds a JSON array of 5 entries, each a positive integer (best moves) or `null` (unsolved). A top-level `best` outside `reset()`, read at load; on solve, re-read and merged (lower of each pair, another tab may have solved more), and written only when this solve beats the level's record. Every access in try/catch; blocked, missing or junk storage gives all `null`; junk entries read as `null`. Solved levels show their best on their button.
- Arrow keys call `preventDefault`. Keys with Ctrl/Alt/Meta are ignored (Ctrl+R must still reload the page). Arrows and Z repeat while held; R and digits ignore repeat.
- A11y: canvas `role="img"` with an `aria-label`; `#status` `aria-live="polite"`, written only when its text changes.

**Never:** The name, levels, art or look of any existing box-pushing game; pulling; pushing two boxes; touch/swipe controls; sound; external assets; dependencies; a rAF loop or timers; editing `tests/harness.mjs` or other games.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Parse | `['#####','#@$.#','#####']`, `+` and `*` rows | player, box and goal indexes; `*` is box+goal, `+` player+goal | 0 or 2 players, boxes≠goals → throws |
| Walk | floor ahead | player steps, moves+1, pushes same | none |
| Wall | wall ahead | nothing changes, no history entry | none |
| Push | box ahead, floor/goal beyond | box and player step, moves+1, pushes+1 | none |
| Blocked push | box ahead, wall or box beyond | nothing changes | none |
| Undo | Z after n moves, n times | back to start position, counts 0; extra Z does nothing | none |
| Restart | R mid-level | level reloaded, counts 0, history empty | none |
| Solve | last box onto goal | solved; arrows ignored; record saved if better | storage throws: in-memory best still updated |
| Records | stored better / worse / junk / other-tab entries | worse solve doesn't write; merge keeps lower; junk → null | try/catch |
| Level select | Digit3 / click `lv3` | level 3 loaded, counts 0 | Digit6, repeat, Ctrl+digit ignored |
| Levels | all 5 | parse ok; BFS-solvable; optimal moves strictly rising | none |

</intent-contract>

## Code Map

- `dropfour.html` -- nearest shell: canvas + DOM buttons, `$`/`setText` helpers (change-only writes), `onKey` with repeat/modifier guards, document `click` listener by `e.target?.id`, focus moved off a control before it hides.
- `twofold.html:192-222` -- saved-best pattern: read at load in try/catch, re-read before compare, write only when beaten.
- `tests/harness.mjs` -- `load(file, globals)`; default `getElementById` gives `{getContext, textContent}`; tests pass a `document` stub with persistent elements and a `localStorage` stub through `globals`.
- `tests/test-dropfour.mjs:1-80` -- page-markup asserts and the `makeDoc()` stub pattern.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- game lists, play links, controls, test command; insert Boxpush first alphabetically (before Bricklash).

## Tasks & Acceptance

**Execution:**
- `boxpush.html` -- create the game per the intent contract -- the feature.
- `tests/test-boxpush.mjs` -- every I/O matrix row, plus a BFS solver over each level -- repo convention, proves the levels.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- add Boxpush in alphabetical place (tables, links, controls, test command, map nodes/tree/module/test notes/navigation) -- keep docs true.

**Acceptance Criteria:**
- Given the page opens, when nothing is pressed, then level 1 is drawn with the HUD showing `Level 1/5`, 0 moves and 0 pushes, and the five level buttons.
- Given a level is solved with a new record, when the page is reloaded, then that level's button shows its best moves.

## Review Triage Log

### 2026-12-03 — Review pass
- verdicts: 31 findings — high 0, medium 2, low 26, false 3, maybe-false 0
- findings:
  - `[medium]` `[patch]` Undo is bound to code KeyZ, so on QWERTZ (German, Hungarian) the key labelled Z does nothing (intent) — patched: undo also on `e.key` z/Z; test with `{code:'KeyY', key:'z'}`; README row notes it.
  - `[low]` `[reject]` Difficulty is measured as BFS optimal moves; levels 4 and 5 differ by 2 moves (intent) — level 5 needs 15 pushes vs 8 and four boxes in a tighter room; difficulty a human feels can't be tested here.
  - `[low]` `[reject]` Originality of layouts is checked only by a banned word (intent) — the five layouts were designed for this build; no test can prove originality.
  - `[false]` `[reject]` "Solved levels" is derived from the moves record and pushes are not saved (intent) — a non-null record is a solved level, shown on its button; the intent asks for best move counts, not pushes.
  - `[low]` `[reject]` No auto-advance to the next level after a solve (intent) — not asked; level select and keys 1-5 cover it.
  - `[low]` `[reject]` Restart and level switch can't be undone (intent) — the intent asks for undo of moves; history per level load is the usual reading.
  - `[low]` `[patch]` The player disc hides a goal it stands on; the "seen under a box" comment is false (intent) — patched: goal rings drawn after the player, before boxes; comment fixed. Grouped with the blind row.
  - `[low]` `[reject]` The two-box blocked-push test sets state directly (intent) — the page's own move rule is exercised; the setup is only a starting position.
  - `[low]` `[patch]` README says CSS animates Boxpush (intent) — patched: the sentence gives CSS slides to Twofold only. Grouped with the verification, edge and blind README rows.
  - `[low]` `[patch]` `floor` / `reach()` never asserted (verification) — patched: level 1's floor set asserted exactly, outside corner 24 excluded.
  - `[low]` `[patch]` README CSS animation sentence (verification) — grouped; patched above.
  - `[low]` `[defer]` Map tree gives the spec status as in-progress (verification) — map is agent-context; deferred with the map drift item.
  - `[low]` `[patch]` Ctrl+R test step runs at the level start, so it can't detect a handled Ctrl+R (verification) — patched: one move first, then Ctrl+R must leave moves at 1.
  - `[medium]` `[patch]` NumLock off: numpad 2/4/6/8 send code NumpadN with arrow keys, so steering jumps level and wipes progress (edge) — patched: a level is picked only when `e.key` is the digit; test added.
  - `[false]` `[reject]` A focused button re-clicks on Space/Enter (edge) — that is the button's intended keyboard activation; arrows and Z don't activate buttons.
  - `[false]` `[reject]` A level that starts solved never runs win() (edge) — no shipped level starts solved; the test proves every level's optimal solution is longer than 0 moves.
  - `[low]` `[patch]` A level larger than 9x8 would be clipped (edge) — patched: per-level fit assert at 48 px cells in the test.
  - `[low]` `[patch]` A ragged row with no closing wall lets the player walk off the drawn board (edge) — patched: per-level test that no reachable cell lies on the grid edge and every box and goal is reachable.
  - `[low]` `[reject]` Digit and button regexes hard-code 5 levels (edge) — the intent fixes 5 levels; changing the count would edit the markup anyway.
  - `[low]` `[patch]` README CSS animation sentence (edge) — grouped; patched above.
  - `[low]` `[patch]` README CSS animation sentence (blind-hunter) — grouped; patched above.
  - `[low]` `[patch]` README Undo row implies the button repeats while held (blind-hunter) — patched: only the Z key repeats.
  - `[low]` `[defer]` Map total_files, total_tokens and last_mapped stale (blind-hunter) — map is agent-context; deferred.
  - `[low]` `[defer]` Map spec status in-progress (blind-hunter) — grouped with the verification row; deferred.
  - `[low]` `[defer]` Map Canvas 2D bullet says setText only for #status (blind-hunter) — deferred with the map drift item.
  - `[low]` `[patch]` Player hides a goal (blind-hunter) — grouped with the intent row; patched there.
  - `[low]` `[reject]` Current level marked by class only, no aria-pressed; canvas label static (blind-hunter) — the HUD text names the level; a canvas board isn't playable without sight in any canvas game here.
  - `[low]` `[patch]` parse() accepts unknown characters; no fit or reachability check (blind-hunter) — patched: parse throws outside `#@$.*+ `; fit and reach asserts grouped with the edge rows.
  - `[low]` `[patch]` Push counts never checked independently (blind-hunter) — patched: the solver counts its pushes and the page's count after each replay must match.
  - `[low]` `[patch]` No assert that render() leaves state unchanged (blind-hunter) — patched: snapshot before and after a mid-level render().
  - `[low]` `[reject]` The prevented-call total (now 14) is a running count (blind-hunter) — a change above it fails loudly, never silently; style only.

## Auto Run Result

- **Summary:** Built Boxpush as `boxpush.html`: a turn-based canvas box-pushing puzzle with five original BFS-checked levels (optimal 6/16/23/41/43 moves, 1-4 boxes), arrow moves that push one box and never pull, moves and pushes in the HUD, Z undo over the full history, R restart, level buttons and keys 1-5, and a fewest-moves record per level in `localStorage['boxpush-best']` shown on the level buttons.
- **Files changed:**
  - `boxpush.html` -- the game.
  - `tests/test-boxpush.mjs` -- every I/O matrix row, a BFS solver proving each level and replaying it through the page's keys, level sanity (fit, enclosure, reach), records with a storage stub.
  - `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- Boxpush listed first alphabetically, controls, test command, turn-based canvas note.
- **Review findings:** 31: 0 high, 2 medium, 26 low, 3 false.
  - Patched: 18 rows in 10 fixes (2 medium: QWERTZ Z, NumLock-off numpad; 8 low).
  - Deferred: 4 rows in one map-drift item.
  - Rejected: 9 rows (6 low, 3 false); reasons in the triage log.
- **Follow-up review recommended:** true. Two medium entries were patched; both key fixes (QWERTZ Z, NumLock-off numpad) are verified only with synthetic events, not on real keyboards.
- **Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 16 suites pass after the patches. The implementer saw levels 1 and 5 in headless Firefox screenshots; no hand play.
- **Residual risks:** Not played by hand; drawing checked only in screenshots. Keyboard only, no touch. On QWERTZ the key labelled Y also undoes (it sends KeyZ). Map header counts stale (deferred). The README Play link is dead until merge and GitHub Pages rebuild.

## Design Notes

Five original levels, already checked with a BFS solver; use them verbatim. Optimal (moves/pushes/boxes): 6/3/1, 16/4/2, 23/8/3, 41/8/4, 43/15/4; the level-5 BFS explores ~110k states (~130 ms in Node).

```js
['######','#@   #','# $  #','###  #','  #. #','  ####']
['#######','#  .  #','# $@$ #','#  .  #','#######']
['########','#.   . #','# #$$# #','#  @   #','## $  .#',' #######']
[' #######','##  .  #','# $#$# #','#. @ $.#','# $ #  #','## .  ##',' ######']
['  ####','###  ####','#  $ $  #','# #. .# #','#. $@$  #','### #.###','  #   #','  #####']
```

History stores full snapshots (boxes are ≤ 4 cells), which keeps undo trivially correct.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: every suite prints its pass line, exit 0.

**Manual checks (if no CLI):**
- Open `boxpush.html`: walk, push, try a pull and a double push, undo to start, restart, solve, switch levels, reload and see records.
