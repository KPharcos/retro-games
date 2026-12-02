---
title: 'Lanehop: original lane-crossing game'
type: 'feature'
created: '2026-12-02'
status: 'done'
baseline_revision: '2557bcfe680953796d1d0b9bd04861e0900b8309'
review_loop_iteration: 0
followup_pass: true
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred: []
---

<intent-contract>

## Intent

**Problem:** The collection has no lane-crossing game. The user asked for one: a single canvas HTML file with an original simple-shape character, 13 rows (start, 5 road lanes, safe middle row, 5 river lanes, goal row with 5 slots), one-tile hops on the arrow keys, cars that kill, logs that carry, water that kills, per-lane speed and direction, a 60 s timer per life, 3 lives, levels that speed the lanes up once all 5 slots are filled, +10 per new furthest row and +50 per slot. Stretch: turtles that dive periodically.

**Approach:** Add `lanehop.html` in the shared game shape (top-level `let` state, `reset()`, `step(dt)` with a fixed 60 Hz `tick()`, read-only `render()`, `onKey` on `e.code`, rAF `frame`), the saved best from the `CLAUDE.md` rule, and `tests/test-lanehop.mjs`. Include the diving turtles.

## Boundaries & Constraints

**Always:**
- Name Lanehop everywhere; own palette; the player is a coral circle with two eye dots (no frog). Canvas `width="624" height="672"` (13 columns × 13 rows of `TILE=48`, plus a 48 px HUD band at the bottom), `role="img"` with `aria-label`, `#status` `aria-live="polite"` written only on change, `#hint` listing the keys.
- Units are px and ticks (`TICK = 1000/60`). Rows are numbered from the top: 0 goal, 1-5 river, 6 safe, 7-11 road, 12 start. Columns 0-12; goal slots at columns `[0, 3, 6, 9, 12]`, the rest of row 0 is hedge.
- Player: `x` (left edge, px, float) and `row` (integer). Spawn at column 6 of row 12. A non-repeat ArrowUp/Down/Left/Right hops one tile at once while alive and playing: up/down change `row` (down from row 12 ignored); left/right change `x` by `TILE`, clamped to `[0, W − TILE]`. Landing on a row outside the river snaps `x` to the nearest column (`round(x / TILE) * TILE`). Repeats and other keys do nothing; `preventDefault` on arrows and Space.
- Lanes (`base` px/tick at level 1, sign = direction, `len` in tiles, `n` objects evenly spaced on a loop `P = W + len·TILE`; object `i`'s left edge is `mod(off + i·P/n, P) − len·TILE`; `off` starts 0 and moves by the lane speed each tick):
  - river: row 1 log `+1.0, len 3, n 3`; row 2 turtles `−1.2, len 2, n 4`; row 3 log `+0.8, len 5, n 2`; row 4 turtles `−1.0, len 3, n 3`; row 5 log `+1.4, len 4, n 3`.
  - road: row 7 truck `−1.2, len 2, n 3`; row 8 car `+2.0, len 1, n 2`; row 9 truck `−0.8, len 2, n 2`; row 10 car `+1.4, len 1, n 3`; row 11 car `−1.0, len 1, n 3`.
  - lane speed = `base × (1 + 0.2 × (level − 1))`, clamped to ±40 px per tick.
- Diving: in each turtle lane object 0 dives on a 240-tick cycle counted by a global tick counter `clock` (`clock % 240`): 0-149 up, 150-179 up but drawn as warning, 180-239 under. Under turtles hold nothing. Other turtle groups never dive.
- Each tick, in order: `clock++`; on a river row find the object whose span holds the player centre (`x + TILE/2`) and is not under; move every lane; carry a supported player by that lane's speed, else the player drowns; a carried centre outside `[0, W]` dies; on a road row any car span overlapping the player span `[x + 6, x + TILE − 6]` (strict overlap) kills; then the timer counts down and at 0 kills.
- Goal: a hop into row 0 at a free slot column (by snapped column) fills it, scores +10 (new row) +50, and sends the player back to the start with a fresh timer and furthest row; a hedge column or a filled slot kills. Filling the 5th slot: `level++`, all slots empty.
- Score: +10 each time a hop reaches and survives a row nearer the goal than this crossing's furthest; furthest resets to 12 at every return to the start (death or goal).
- Timer: `TIME = 3600` ticks (60 s), reset at every return to the start; the HUD shows a bar and whole seconds left (`ceil(time / 60)`).
- Death (car, water, carried off, hedge/filled slot, timer): `lives--`; at 0 the game is over at once; otherwise the player is gone for `DEAD_T = 60` ticks while lanes keep moving (the death spot is drawn as a cross), then back at the start. Input is ignored while gone.
- Saved best per `CLAUDE.md`: key `lanehop-best`, top-level `best` outside `reset()`, read at load, re-read at game over and saved only when beaten, every access in try/catch; `Best: N` on the ready and game-over screens and in the game-over `#status`.
- States `ready` → `playing` → `over`. Space starts from ready; from over Space starts a new game only after 500 ms.

**Never:** no recreation of a specific existing game's name, character, art, sounds or layout (no frog, no "frogger" text); no audio, touch controls, pause, extra lives, time bonus or other creatures; no `setInterval`/`setTimeout`; no images or external resources.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Load | page opens | ready screen: `Lanehop`, `Press Space to start`, `Best: N`; nothing moves | — |
| Start | ready, Space | playing, level 1, score 0, lives 3, player col 6 row 12, time 3600 | repeat Space ignored |
| Hop | ArrowUp from row 12 | row 11, score 10; ArrowDown back, then up again: no score | down at row 12, repeat key, left at x 0: no move |
| Car | car span overlaps player span on row 9 | dies: lives 2, gone 60 ticks, then col 6 row 12, time 3600 | spans that only touch: alive |
| Log | player on row 1 log moving +1.0 | x grows 1 px per tick | — |
| Water | player on a river row with no object under its centre | dies | — |
| Carried off | log carries centre past x 624 | dies | — |
| Dive | player on turtle group 0 of row 2 at `clock % 240` = 179 | next tick (180) drowns; group 1 holds | 150-179 still holds |
| Goal | hop into row 0 at col 3 | slot 3 filled, +60, back at start, time 3600 | col 2 (hedge) or a filled slot: dies |
| Level | 5th slot filled | level 2, slots empty, lane speeds ×1.2 | — |
| Timer | time runs to 0 | dies | — |
| Game over | last life lost, score 150, best 100 | over; store `'150'`; `Best: 150`; status `Game over. Score: 150. Best: 150. Press Space to play again.` | throwing/missing storage: best 0 at load, in-memory best still rises; store raised by another tab kept |
| Restart | over, Space before / after 500 ms | ignored / new game | — |

</intent-contract>

## Code Map

- `driftrock.html:48-353` -- closest template: constants block, `reset()`, fixed-step `tick()`/`step(dt)` accumulator stopping at game over, `killShip()` saved-best pattern, `press()` ready/over/500 ms gate, `setText()`, `render()` HUD and ready/over text, `frame` with the 100 ms cap. Copy its shape; no held keys or `onblur` needed (hops are per press).
- `driftrock.html:1-46` -- page skeleton (style block with `box-sizing: border-box` canvas, `#game-container`, `#status`, `#hint`, one bare `<script>`).
- `tests/harness.mjs` -- `load(file, globals)` returns `run`, `key`, `listeners`, `texts`; pass `localStorage` and a custom `document` via `globals`.
- `tests/test-driftrock.mjs:1-60` -- test scaffolding to mirror: markup asserts, `game()` stub asserting ids, `memStorage`, `json()`, `ticks()`, saved-best block.
- `CLAUDE.md` -- game list (fourteen → fifteen, Lanehop between Gapwing and Minefield), test command, saved-best list unaffected except Lanehop joins the games that keep one.
- `README.md` -- game table, play links, open-locally list, `### Lanehop controls` section between Gapwing and Minefield, test command.
- `docs/CODEBASE_MAP.md` -- diagram nodes, tree, module section, test notes, step/keydown sequence notes, saved-best list, gotchas, navigation, spec tree line; all alphabetical.
- `.github/workflows/test.yml` -- globs `tests/test-*.mjs`; no change.

## Tasks & Acceptance

**Execution:**
- `lanehop.html` -- the game per the Boundaries and matrix.
- `tests/test-lanehop.mjs` -- one test per matrix row, plus markup (one bare script, canvas size/role, aria-live status, hint, no timers/audio/images/"frog"), lane positions from `off`, per-level speed, read-only `render()`, change-only `#status` and the 100 ms dt cap.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- add Lanehop everywhere games are listed, in alphabetical order.

**Acceptance Criteria:**
- Given the full test command from `CLAUDE.md` (with the new suite), when it runs, then all fifteen suites pass.
- Given `lanehop.html` opened in a browser, when a game is played to game over, then no console error appears and the board shows goal hedge with 5 slots, 5 river lanes, the safe row, 5 road lanes and the start row.

## Design Notes

The goal-row hop resolves inside `hop()` (fill or die at once); everything else is judged in `tick()`. "60 s timer per life" is read as one timer per crossing attempt: it restarts with every new life and after each filled slot, because a goal costs no life and five crossings in one minute would not be playable at later levels.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: every suite passes, including `tests/test-lanehop.mjs`.

## Spec Change Log

### 2026-12-02 — User decision: fatal goal hop and speed cap
- Trigger: after merge, the open rules choices from review pass 3 (fatal row-0 hop scoring +10; no level cap, so past about level 207 the fastest car could step over the player).
- Decision: asked the user. Answers: a fatal hop into a hedge or a filled slot scores nothing; lane speed is clamped at 40 px per tick (under the 84 px hit window), with no level cap; the timer stays per crossing.
- Amended, inside the intent-contract: the score rule ("reaches and survives") and the lane-speed line (the clamp).
- Known-bad state avoided: points for a death; a car tunnelling through the player at very high levels.
- KEEP: the per-crossing timer; the level formula below the clamp.

## Review Triage Log

### 2026-12-02 — Review pass
- verdicts: 29 findings — high 0, medium 1, low 23, false 5, maybe-false 0
- findings:
  - `[medium]` `[patch]` Intent: cars kill before the drawn shapes touch (vehicles drawn 4 px inside their span, player disc 8 px inside the tile, hit span 6 px inside) — vehicles now drawn over their full span and the disc radius is `TILE/2 − CAR_PAD` (18), so drawn edges equal hit edges; hit rules unchanged; draw-size tests added.
  - `[low]` `[reject]` Intent: river support uses the object's full span while turtle discs are drawn 6 px inside it — the error forgives the player (survives 6 px over drawn water), never kills unfairly; aligning it changes the contract's support rule.
  - `[low]` `[patch]` Intent: dive warning and hidden turtles are only drawn, never tested — grouped with the verification-gap dive row; canvas stub now records calls with colours; warning from tick 150 (not 149), group 0 hidden 180-239 asserted.
  - `[false]` `[reject]` Intent: "lanes faster" only checked numerically — per-level speed is asserted on every lane; whether a player notices is not a defect.
  - `[false]` `[reject]` Intent: the 60 s timer counts ticks, and the 100 ms cap pauses it in a background tab — the project's timing model; every fixed-step game here does the same on purpose.
  - `[false]` `[reject]` Intent: the timer resets after a filled slot, against a literal "per life" — the intent says "Frogger-style", and in that genre each new hopper (after a death or a filled home) starts a fresh timer; the literal reading would give five crossings one minute. Raised in the run summary.
  - `[false]` `[reject]` Intent: real browser key handling not exercised — the project's test surface; the implementer drove the page in headless Chrome to game over with no console errors.
  - `[low]` `[patch]` Edge: Alt/Ctrl/Meta + Arrow is `preventDefault`-ed and hops (blocks Alt+Left Back) — `onKey` returns first on a modifier, as Dropfour/Minefield/Pairflip do; test added.
  - `[low]` `[reject]` Edge: two hops between ticks skip the middle row's car or water check — needs two keydowns inside one frame (a janky frame); the fix adds an input queue.
  - `[low]` `[reject]` Edge: `Infinity` or negative stored best — carried from Driftrock: needs a hand-edited store; shared saved-best pattern.
  - `[low]` `[patch]` Verification gap: snap could be `Math.floor` with tests green — x 270 hops added (fills slot 2; lands at 288 on row 6).
  - `[low]` `[patch]` Verification gap: lanes moving while the player is gone unpinned — `offs[8]` and `clock` asserted over 30 gone ticks.
  - `[low]` `[patch]` Verification gap: support-before-move order unpinned — trailing-edge case (centre on log 1's left edge) asserts alive and x 89.
  - `[low]` `[patch]` Verification gap: dive warning/hidden turtles unobserved — same root cause as the Intent dive row; fixed with it.
  - `[low]` `[patch]` Verification gap (other): map lists the spec as in-progress — tree line now "status: done, one review pass logged, no deferred items".
  - `[low]` `[reject]` Verification gap (other): map header still counts 52 files — carried: the header describes the scanner snapshot at `last_mapped`, as earlier passes logged.
  - `[false]` `[reject]` Blind: spec missing from the diff — by workflow design the spec goes to the edge-case layer only.
  - `[low]` `[patch]` Blind: spec status in the map — same as the verification-gap (other) row; fixed with it.
  - `[low]` `[reject]` Blind: map totals stale — same as the 52-files row, carried.
  - `[low]` `[patch]` Blind: modifier keys not filtered — same root cause as the Edge modifier row; fixed with it.
  - `[low]` `[patch]` Blind: render rules untested (warn colour, hidden group, windscreen, filled-slot hopper, death cross) — recording stub added; warn, hidden, full-span car, filled-slot hopper and the death cross asserted.
  - `[low]` `[patch]` Blind: HUD text unasserted — `Score`, `Lives`, `Level` asserted after a hop, a death and a level-up.
  - `[low]` `[patch]` Blind: tick order and span edges unpinned — same as the verification-gap ordering row; fixed with it.
  - `[low]` `[patch]` Blind: row-0 death path untested end to end — hedge-death respawn after 60 ticks and a last-life hedge death (game over from `hop()`, best saved) asserted.
  - `[low]` `[patch]` Blind: wiring untested — `keydown` the only listener and `frame` re-queuing through a recording rAF asserted.
  - `[low]` `[reject]` Blind: level-up has no extra feedback and slot fills are not announced — the HUD and `#status` show the new level; the intent asks for no more.
  - `[low]` `[reject]` Blind: no touch input or keyboard notice — the intent names arrow keys; same as the other keyboard-only games; README says keyboard only.
  - `[low]` `[reject]` Blind: speed never capped — level 10 is ×2.8 (fastest lane 5.6 px/tick, still well under the 36 px hit span per tick); reaching it is rare; the intent asks only "lanes faster".
  - `[low]` `[patch]` Blind: death cross clipped at the edge after a carry-off — centre clamped to `[14, W − 14]`; test added.

### 2026-12-02 — Review pass (follow-up)
- verdicts: 27 findings — high 0, medium 0, low 23, false 4, maybe-false 0
- findings:
  - `[low]` `[carried]` `[reject]` Blind: map header still says 52 tracked files — carried: the header describes the scanner snapshot at `last_mapped`, as the first pass logged.
  - `[low]` `[patch]` Blind: the map's spec tree line will say "one review pass" after this pass — now "two review passes logged"; the spec's own status stays `in-review` only while a pass runs.
  - `[low]` `[reject]` Blind: the dive warning is colour-only (`#d9c35b` against `#3fa37a`) — the warning is an extra cue the intent never asked for, the dive is periodic and predictable, and the fix adds a shape or blink drawing path.
  - `[low]` `[reject]` Blind: no rules text on the page, only keys in `#hint` — every game here shows keys only and keeps the rules in the README; the intent asks for no more.
  - `[low]` `[reject]` Blind: `#status` says "Press Space to play again" during the 500 ms lock — the shared Driftrock and Gapwing wording; a screen reader needs longer than 500 ms to read the score sentence first; fixing it adds a state-dependent string to every game.
  - `[low]` `[reject]` Blind: no pause on blur and no touch input — the intent's Never line excludes pause and touch controls; README says so; the first pass logged the touch row.
  - `[low]` `[patch]` Blind: tests never hop into columns 0 and 9, a carried x −24, the time bar or per-row vehicle colours — columns 0 and 9 and the bar are now asserted (with the verification-gap rows below); per-row vehicle colours stay unasserted, one fill per row from a literal table.
  - `[low]` `[reject]` Blind: `VEHICLE` colours keyed by literal rows and HUD x positions are magic numbers — the rows are fixed by the contract, a reorder is not planned, and no caller can diverge.
  - `[low]` `[patch]` Blind: the map never says speed has no ceiling — gotcha now names the uncapped `×(1 + 0.2·(level − 1))`.
  - `[low]` `[patch]` Blind: the map gotcha omits what was not checked — added: per-crossing timer, browser runs, Firefox and Safari, the real rAF loop, no difficulty playtest.
  - `[low]` `[patch]` Blind: README controls omit that a held key does not repeat and that there is no WASD — one clause added.
  - `[false]` `[reject]` Blind: both turtle lanes dive on one shared phase — the contract fixes one global `clock % 240` for object 0 of every turtle lane, and the README wording ("one group in each turtle lane dives every 4 seconds") is accurate.
  - `[low]` `[carried]` `[reject]` Edge: two hops between ticks skip the middle row's check — carried from the first pass; needs two keydowns inside one frame, and the fix adds an input queue.
  - `[low]` `[patch]` Edge: a keydown with code `constructor` or `toString` throws `TypeError` in `onKey` (`HOPS[code]` finds an inherited member; confirmed by probe) — `Object.hasOwn(HOPS, code)`; test added. No real keyboard emits such a code; the fix is one word.
  - `[low]` `[carried]` `[reject]` Edge: `Infinity` or negative stored best — carried from the first pass: needs a hand-edited store; shared saved-best pattern.
  - `[false]` `[carried]` `[reject]` Edge: a life is not capped at 60 s because `spawn()` resets `time` after a filled slot — carried: the intent-contract says the timer resets at every return to the start; the choice was raised in the run summary.
  - `[low]` `[patch]` Verification gap: `frame()` could drop `render()` with every test green — the Wiring block now asserts `#status` is written after `q[0](0)`.
  - `[low]` `[patch]` Verification gap: the right edge of log support is unpinned (`c <= l + len` → `<`) — case `x 232, offs[1] 0` added, alive at x 233.
  - `[low]` `[patch]` Verification gap: the left carried-off bound is unpinned (`< 0` → `<= 0`) — case with the centre exactly 0 added (alive), and dead on the next tick.
  - `[low]` `[patch]` Verification gap: the leading-side touch of a vehicle is unpinned (`l < …` → `<=`) — case `row 11, x 288, offs[11] 379` added, alive.
  - `[low]` `[patch]` Verification gap: the HUD bar width and its red threshold, and the windscreen side, are unasserted — bar at 1800 and 600, windscreens on the leading end of a right-moving and a left-moving car asserted.
  - `[low]` `[patch]` Verification gap (other): a test comment says "touch on the other side" over an overlap and a 0.8 px gap — comment rewritten to say what the asserts do.
  - `[low]` `[patch]` Verification gap (other): the map's spec status line disagrees with the spec while a pass runs — same root cause as the Blind map line row; fixed with it.
  - `[false]` `[carried]` `[reject]` Intent: the tests exercise stubs, not a real browser, canvas, key defaults or rAF clock — carried: the project's test surface; a headless Chrome smoke run after the review patches loaded both the ready and a playing screen with no page error and showed vehicles, windscreens, filled slots and hidden diving turtles correctly.
  - `[low]` `[carried]` `[reject]` Intent: the support span is the full object while logs are drawn 2 px inside it and turtle discs 6 px inside — carried: the error forgives the player, and the contract pins the support rule.
  - `[low]` `[carried]` `[reject]` Intent: the map header and the docs count 52 files — carried, as the first Blind row.
  - `[false]` `[reject]` Intent: the browser check predates the drawing patch — the smoke run above covered the patched drawing; the real rAF loop and other browsers stay listed as residual risks.

### 2026-12-02 — Review pass (follow-up, pass 3)
- verdicts: 39 findings — high 0, medium 0, low 29, false 10, maybe-false 0
- findings:
  - `[low]` `[patch]` Blind: `Object.hasOwn` needs a browser from about 2021–22 and throws on every non-Space key in an older one — `Object.prototype.hasOwnProperty.call(HOPS, code)`; the browser-floor note is then unnecessary. Group: Edge hasOwn row, Verification-gap "no browser-floor note" row, intent note hasOwn row (one fix).
  - `[low]` `[reject]` Blind: map header and body say 52 tracked files; 55 at HEAD — carried: the header describes the scanner snapshot at `last_mapped`, as earlier passes logged. Group: Verification-gap 52-files row and intent note 52-files row share the verdict.
  - `[low]` `[patch]` Blind: map spec tree line disagrees with the spec while the pass runs — updated at finalize to "three review passes logged". Group: intent note on spec status.
  - `[low]` `[patch]` Blind: `H = BOARD + TILE` is never read — removed, and dropped from the map's constants row.
  - `[low]` `[patch]` Blind: known limits lack the repo's `shortcut:` comment (Driftrock precedent) — one-line comments added at `speed()` (no level cap), `under()` (shared clock) and the river support check in `tick()` (logs and turtle discs drawn inset). Comments only; no behaviour change.
  - `[low]` `[patch]` Blind: the map says late levels "outrun any player" while the same bullet says there was no difficulty playtest — softened to "may be hard to cross (no difficulty playtest)".
  - `[low]` `[patch]` Blind: test label `'group 1 dived'` sits on an assert that group 1 holds — label changed to `'group 1 holds'`.
  - `[low]` `[patch]` Blind: the map's "Tests read … by name" list omits names the test file reads — list rewritten from a grep of the file.
  - `[low]` `[reject]` Blind: two arrow keydowns before one tick skip the middle row's car or water check — carried: same claim as the first-pass and follow-up Edge rows; needs two keydowns inside one frame, and the fix adds an input queue. Residual risk: a long main-thread stall can make it reachable.
  - `[low]` `[reject]` Blind: turtle discs are drawn 6 px inside their support span, so a centre just past a group's end drowns while the disc visibly overlaps — carried: same support-span versus drawn-inset mismatch as the follow-up Intent row, seen from the other side (that row said the centre survives over water). The contract pins support to the object span; a change is a rules decision for the user.
  - `[low]` `[reject]` Blind: a stored best of `Infinity` or a negative number shows as the best — carried: same as the first-pass and follow-up Edge stored-best rows; needs a hand-edited store.
  - `[low]` `[patch]` Blind: the map's status text omits `1 life.` at one life — added to the map's Render row.
  - `[low]` `[reject]` Blind: score and time are not in `#status` during play — carried: same as the follow-up Blind row on slot fills not being announced; the HUD is canvas-only by design and `#status` announces level and lives.
  - `[low]` `[reject]` Blind: the page hint shows on phones where nothing can be played — carried: same as the follow-up Blind touch row; the contract bans touch controls and the README says keyboard only.
  - `[low]` `[patch]` Edge: `Object.hasOwn` throws in browsers older than Chrome 93 / Safari 15.4 — same fix as the Blind hasOwn row.
  - `[low]` `[reject]` Edge: a stored best of `Infinity` or a negative number — carried: same as the Blind stored-best row.
  - `[low]` `[reject]` Edge: no level cap; at about level 207 the car lane moves over 84 px per tick and can jump a hit window — carried: same uncapped-speed claim as the follow-up Blind speed row, rejected as reached rarely. The new `shortcut:` comment at `speed()` names the point to upgrade.
  - `[low]` `[reject]` Edge: two hops before one tick — carried: same claim as the Blind two-hops row.
  - `[false]` `[reject]` Edge: a life is not capped at 60 s because a filled slot resets the clock — carried: same as the follow-up Edge row; the contract says the timer resets at every return to the start. See the intent note below on the "Frogger-style" rationale.
  - `[low]` `[patch]` Edge: a fatal hop into row 0 (hedge or filled slot) scores nothing, though the Boundaries rule "+10 each time a hop reaches a row nearer the goal than this crossing's furthest" covers it — `score += 10` before `die()`. Hedge, filled-slot and last-life expectations moved to 10 and 40. The matrix's hedge row says only "dies", so it does not conflict; the intent-contract is untouched.
  - `[low]` `[patch]` Verification gap: log bodies, goal pits and the river band are never asserted (their colour or removal passes the suite) — three `rect()` asserts added, each checked against the code.
  - `[low]` `[patch]` Verification gap (other): no browser-floor note for Lanehop — same fix as the Blind hasOwn row; no note is needed after the change.
  - `[false]` `[reject]` Verification gap (other): `#status` reads "Press Space to play again" during the 500 ms lock — carried: same as the first-pass row; the wording is shared with Driftrock and Gapwing.
  - `[low]` `[reject]` Verification gap (other): map says 52 tracked files — carried: same as the Blind 52-files row.
  - `[false]` `[reject]` Intent: pixel-level claims (eye dots, HUD and overlay placement) are not asserted — carried: the canvas stub records calls, not pixels, which is the project's test surface. The log, band and pit fills are covered by the verification-gap patch.
  - `[low]` `[reject]` Intent: visible versus hit (logs drawn 2 px and turtle discs 6 px inside the support span) — carried: same row as the Blind turtle-inset row.
  - `[false]` `[reject]` Intent: real key defaults and real key repeat are not exercised — carried: the project's test surface.
  - `[false]` `[reject]` Intent: the 500 ms restart gate counts game time, not wall-clock time — in a visible tab game time is wall time, and a hidden tab cannot skip the screen.
  - `[false]` `[reject]` Intent: cross-tab storage is simulated — carried: the project's test surface; the stub covers the read-at-load and re-read-at-game-over rules.
  - `[false]` `[reject]` Intent: CSS is checked as text only — carried: the project's test surface; layout is listed as a residual risk.
  - `[false]` `[reject]` Intent: browser evidence sits outside the repo; Firefox and Safari were not run — carried: the project's test surface; the residual risk is in the Auto Run Result.
  - `[low]` `[patch]` Intent (note): the spec's status and the map's tree line disagree while a pass runs — same as the Blind status row; updated at finalize.
  - `[low]` `[reject]` Intent (note): the map header counts 52 files — carried, as the Blind row.
  - `[low]` `[reject]` Intent (note): the first-pass timer rationale cited "Frogger-style", a phrase from the original request, not from the contract — rejected because the fix edits the spec log, which a finding may not do. The per-crossing reading rests on the contract's "reset at every return to the start" line and is flagged to the user.
  - `[low]` `[patch]` Intent (note): the `Object.hasOwn` browser floor — same fix as the Blind hasOwn row.
  - `[low]` `[reject]` Intent (reading): a snapped x past the board is clamped to column 12 (x 600 fills slot 4) instead of dying — a defensible reading that keeps the player on the board; the death alternative is a rules choice already flagged in the first run's summary.
  - `[false]` `[reject]` Intent (reading): Alt, Ctrl and Meta chords neither hop nor get prevented — the literal wording would hop on a chord; the guard is the first review's patch and stays. No bad outcome in the current code.
  - `[false]` `[reject]` Intent (reading): lanes freeze at game over — the matrix is silent and no rule depends on it; no bad outcome follows.
  - `[low]` `[reject]` Intent (reading): the warning is colour only (`#d9c35b` against `#3fa37a`) — the contract asks for a warning drawn, not a second cue; a shape or blink cue is new drawing code; the README describes the dive.
- The intent audit's reading list is descriptive. Its readings on the timer, the hedge score and the edges are covered by rows above; its reading on the prescribed grid and its stretch-goal reading are not divergences.

## Auto Run Result

Status: done

**Summary:** Added Lanehop, an original lane-crossing game (`lanehop.html`, 624x672 canvas, 60 Hz fixed step): 13 rows (start, 5 road lanes, safe row, 5 river lanes with logs and diving turtles, goal hedge with 5 slots), one-tile arrow hops, per-lane speed and direction, 60 s timer per crossing, 3 lives, levels that speed lanes ×(1 + 0.2·(level − 1)), +10 per new furthest row, +50 per slot, saved best under `lanehop-best`.

**Files:**
- `lanehop.html` — the game.
- `tests/test-lanehop.mjs` — matrix rows, lane maths, drawing, HUD, wiring and saved best.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` — Lanehop listed between Gapwing and Minefield; controls section; map module, tests, gotcha and navigation.

**Review:** one pass, 29 findings. Patched 1 medium and 15 low rows (11 fixes); none deferred; 8 low and 5 false rejected with reasons in the triage log.

**Follow-up review recommended:** false — patched entries: high 0, medium 1, low 10 entries; one medium (drawing only, hit rules unchanged, asserted).

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 15 suites pass after the patches. The implementer played to game over in headless Chrome before the patches (no console errors); not re-run after the drawing patch.

**Residual risks:** timer resets after each filled slot (read "per life" as per crossing — say if a literal per-life clock is wanted); no playtest of difficulty or later-level speed; the real rAF loop not watched in a browser; Firefox/Safari not run.

### Follow-up pass (2026-12-02)

**Review:** second pass, 27 findings: patched 13 rows (9 fixes: `onKey` own-key check, 7 test groups, README clause, map notes), deferred none, rejected 14 with reasons in the triage log (4 carried from the first pass, 4 false). Follow-up review recommended: false (no `high` patched).

**Verification:** all 15 suites pass after the patches. A headless Chrome smoke run (ready and playing screens) loaded with no page error and drew the board, vehicles with windscreens, filled slots and hidden diving turtles correctly.

**Residual risks:** `Object.hasOwn` needs a browser from about 2022; the real rAF loop, Firefox and Safari were not run; no difficulty playtest; the timer is per crossing, not per life.

### Follow-up pass 3 (2026-12-02)

**Review:** third follow-up pass, 39 findings (29 low, 10 false; none high or medium). Patched 14 rows: the `Object.hasOwn` browser floor (one fix for four rows), a fatal row-0 hop now scoring the new row (+10), the unused `H`, three `shortcut:` comments, three scenery asserts, a test label, and map wording. Rejected 25 with reasons; carried rows keep their earlier verdicts. Follow-up review recommended: false (no high patched).

**Verification:** all 15 suites pass after the patches. The patch diff was checked by hand; test expectations changed only where the score rule covers them.

**Residual risks, for the user:**
- A fatal hop into a hedge or a filled slot now scores 10 for the new row (Boundaries score rule). Say so if you want no points on a fatal hop.
- A turtle or log centre just past its drawn edge drowns while the disc visibly overlaps (carried, rejected). Two keypresses inside one frame can skip a lane during a long stall (carried, rejected).
- Levels around 200 and up can outrun the hit window (carried, rejected).
- The per-crossing timer is still a choice. The first triage cited "Frogger-style", which came from the original request, not from the contract.
- Not run: the real rAF loop, Firefox, Safari, a difficulty playtest.
