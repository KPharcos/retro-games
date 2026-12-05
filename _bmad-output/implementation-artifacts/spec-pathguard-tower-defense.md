---
title: 'Pathguard: original tower defense on a 20x12 grid'
type: 'feature'
created: '2026-12-05'
status: 'done'
baseline_revision: '4b03366c3523014673072694d2fd0f200baaa463'
review_loop_iteration: 0
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred: []
---

<intent-contract>

## Intent

**Problem:** The collection has no tower defense game. The user asked for a small one: one HTML file, canvas 20x12 tile grid, fixed left-to-right waypoint path, three tower types (fast/weak, slow/strong splash, slow-down) bought with gold and upgradable once, 10 growing waves with a boss on wave 10, kill gold, 20 lives, furthest-along targeting, a start-wave button, a 2x speed toggle and range on hover; stretch: sell for 70% and flying enemies that ignore the path.

**Approach:** Add `pathguard.html` in the shared shape (top-level `let` state, `reset()`, `step(dt)` with a fixed 60 Hz `tick()`, read-only `render()`, `onKey` on `e.code`, rAF `frame`, 100 ms dt cap) with DOM buttons wired like Dropfour (one document `click` listener that routes buttons by `e.target.id` and canvas taps by tile, so a pan or pinch that starts on the board never builds), plus `tests/test-pathguard.mjs`. Build both stretch items.

## Boundaries & Constraints

**Always:**
- Name Pathguard everywhere; own palette and shapes. Canvas `id="board" width="800" height="480"` (`TILE = 40`, `COLS = 20`, `ROWS = 12`), `role="img"` with `aria-label`; `#hud` (Gold / Lives / Wave N/10, not live) and `#status` `aria-live="polite"`, both written only on change; `#hint` lists the keys.
- Path waypoints in tile coords `[-1,2] → [4,2] → [4,8] → [9,8] → [9,3] → [14,3] → [14,9] → [20,9]`; ground enemies walk tile centres between them (length 38 tiles = 1520 px). Path tiles = every in-grid tile on a segment (37 tiles). Towers only on non-path, empty tiles.
- Towers (`range` px, `dmg`, `cd` ticks; upgraded values after `/`), one upgrade each:
  - Bolt (fast/weak): cost 50, upgrade 40; range 100/110, dmg 6/11, cd 15.
  - Cannon (slow/strong splash): cost 80, upgrade 60; range 110/120, dmg 25/45, cd 60, splash radius 45/55 around the target, hitting every enemy within it.
  - Frost (slow-down): cost 60, upgrade 40; range 90/110, dmg 2, cd 30, slows its target to ×0.5/×0.35 speed for 90 ticks (a new hit refreshes the timer and keeps the stronger factor while it lasts).
  - Hits are instant (no projectiles); a short line or ring is drawn for 6 ticks.
- Targeting: each tower whose cooldown is 0 fires at the in-range enemy (centre distance ≤ range) with the highest progress fraction (distance travelled / its route length); no target → no shot, cooldown stays 0.
- Waves `n = 1..10`, started only from the build state by `#wave` button or `N`: `4 + 2n` enemies, one every 45 ticks; hp `round(20 × 1.25^(n−1))`; ground speed 1.2 px/tick; kill gold `3 + n`. From wave 3 every third enemy (index % 3 === 2) is a flyer: hp × 0.6 (rounded), speed 1.5, flies straight from (−20, 100) to (820, 380), ignoring the path. Wave 10 adds a boss 90 ticks after the last enemy: hp 2000, speed 0.6, gold 100, ground.
- An enemy reaching its route end is removed and costs 1 of 20 lives (boss too). Lives 0 → `lost` (stops at once). The wave ends when all are spawned and none are alive → `won` after wave 10, else back to `build`.
- Start gold 120. Build/upgrade/sell work in `build` and `wave`, never in `won`/`lost`. Sell refunds `floor(0.7 × spent)` (cost plus upgrade if bought).
- Selection: `#t0`–`#t2` (or `1`–`3`) pick a tower type (again: unpick); clicking a tower selects it (shows range, enables `#up`/`#sell`); clicking an empty buildable tile with a type picked builds there if gold allows (type stays picked); otherwise status says why. `U` / `S` act on the selected tower, `Escape` clears pick and selection.
- Hover (pointer over canvas, or the keyboard cursor moved by arrows): over a tower its range circle; over a buildable tile with a type picked, a ghost range circle. `Enter`/`Space` act on the cursor tile like a click.
- `#speed` (or `F`) toggles 1x/2x: 2x runs two ticks per `TICK`. `#new` (or `R`) restarts at any time; `reset()` gives gold 120, lives 20, wave 0, state `build`, 1x, no towers/enemies.
- `aria-pressed` on the picked type button and on `#speed`; `#up`, `#sell` and `#wave` disabled when unusable; buttons show their costs.

**Never:** no recreation of a specific existing game's name, map, art or sounds; no saved best (no points score; outcome is won/lost, like Rallyline); no audio, images, `setInterval`/`setTimeout`, external resources; no projectiles, tower rotation, wave-clear bonus or extra tower types.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Load | page opens | build state, gold 120, lives 20, wave 0, no enemies move | — |
| Build | Bolt picked, click tile (0,0) | tower there, gold 70 | path tile / occupied tile / gold < cost: nothing built, status explains |
| Upgrade | select Bolt, `U`, gold ≥ 40 | level 1, gold −40, range 110 | second `U` or gold short: nothing |
| Sell | upgraded Bolt (spent 90) | removed, gold +63 | nothing selected: ignored |
| Wave start | build, wave 2, `N` | wave 3, 10 enemies spawn 45 ticks apart, indices 2/5/8 fly | during a wave: ignored |
| Targeting | two enemies in range, progress 0.4 and 0.6 | shot hits the 0.6 one | out of range: no shot |
| Splash | Cannon hits target with another enemy 40 px away | both take 25 | enemy 50 px away: untouched (lvl 0) |
| Slow | Frost hits an enemy | speed ×0.5 for 90 ticks, then normal | — |
| Kill / leak | enemy hp ≤ 0 / reaches end | gold +(3 + n) / lives −1 | lives 0 → lost, status says so |
| Boss | wave 10 | 24 enemies then boss (hp 2000); clearing all → won | — |
| Speed | 2x on, one `TICK` of dt | two ticks run | — |

</intent-contract>

## Code Map

- `dropfour.html:1-66` -- page skeleton with a `.buttons` row, focus-visible outline, forced-colors rule, canvas CSS, `#status`, `#hint`; copy and recolour.
- `dropfour.html:283-305` -- `frame` with the 100 ms cap, `pointerdown` on the canvas with `getBoundingClientRect` scaling, document `click` by `e.target?.id`: same wiring here plus a `pointermove` hover (target not canvas → hover cleared).
- `bricklash.html:185-189` -- fixed-step `step(dt)` accumulator to copy (stop when `won`/`lost`).
- `tests/test-dropfour.mjs:1-120` -- page markup asserts and the `makeDoc()` stub (persistent elements per id, canvas call log); reuse that shape through `load()`'s `globals`.
- `tests/harness.mjs` -- `load(file, globals)` returning `run`, `key`, `listeners`.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- add Pathguard between Pairflip and Rallyline everywhere games are listed (count seventeen → eighteen, test command, controls section, map sections).
- `.github/workflows/test.yml` -- runs every `tests/test-*.mjs`; no change.

## Tasks & Acceptance

**Execution:**
- `pathguard.html` -- the game per Boundaries and matrix.
- `tests/test-pathguard.mjs` -- one test per matrix row, plus markup (one bare script, canvas size/role, aria-live status, no banned APIs), path tile count, hover range draw, button disabled/pressed states, `render()` read-only, the dt cap.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- list Pathguard in alphabetical order.

**Acceptance Criteria:**
- Given the full test command from `CLAUDE.md` (with the new suite), when it runs, then all eighteen suites pass.
- Given `pathguard.html` in a browser, when towers are built and waves played, then no console error appears and range circles show on hover.

## Design Notes

Enemy `{dist, len, fly, hp, max, speed, slowT, slowF, gold}`; position comes from `dist` along the path polyline (ground) or the straight line (flyer); progress = `dist / len`. Tower `{c, r, t, lvl, cd, spent}`. Store per-type stats as `[base, upgraded]` pairs so `lvl` indexes them.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: every suite passes, including `tests/test-pathguard.mjs`.

## Spec Change Log

## Review Triage Log

### 2026-12-05 — Review pass
- verdicts: 29 findings — high 0, medium 1, low 23, false 5, maybe-false 0
- findings:
  - `[false]` `[reject]` Intent: targeting uses route fraction, not raw distance — flyers are off the path, so "furthest along the path" needs a shared measure; the contract pins `dist / len`; no bad outcome.
  - `[false]` `[reject]` Intent: a leaked boss costs 1 life and the game is still won — the intent says an enemy reaching the end costs 1 of 20 lives, with no boss exception.
  - `[low]` `[reject]` Intent: tests exercise state in `node:vm`, not a browser; tap mapping up to 2 px off — the project's test surface; the implementer ran headless Chrome with clicks, hover and a full ten-wave run.
  - `[low]` `[patch]` Intent: winnability and difficulty untested — the implementer's scripted run won all ten waves; map gotcha now says no human playtest and balance may be easy (grouped with Blind row 12).
  - `[false]` `[reject]` Intent: a wave-3 flyer has less hp than a wave-2 ground enemy — each kind's hp still grows every wave; the intent asks for growth per wave, which holds.
  - `[low]` `[patch]` Edge: F / `#speed` after game over overwrites the end status — `toggleSpeed()` leaves `note` when `over()`; `endKept()` test.
  - `[low]` `[patch]` Edge: 1-3, tower buttons, Escape after game over overwrite the end status — same guard in `choose()` and Escape; same test.
  - `[low]` `[patch]` Edge: empty tile click after game over says "Pick a tower first" — `clickTile` checks `over()` first; same test.
  - `[low]` `[patch]` Edge: tower cooldowns freeze between waves, a Cannon can idle 60 ticks at wave start — `startWave()` zeroes every `cd`; test added.
  - `[low]` `[reject]` Edge: pointer moving off the canvas erases the keyboard cursor — needs mouse and keyboard mixed; keeping hover off-canvas would leave a stale range ring for mouse users, so the fix needs a source flag.
  - `[low]` `[patch]` Verification gap: kill-pays-once unpinned — two-Bolt and Cannon+Bolt same-tick kill tests added.
  - `[low]` `[patch]` Verification gap: pointerdown target/button guard untested — `#sell`-target and button-2 tests added.
  - `[low]` `[patch]` Verification gap: lost-state U/S test never reached the `over()` guard — `sel` now set after the tap.
  - `[low]` `[patch]` Verification gap: game-over canvas overlay unchecked — stub records `fillText`; won/lost overlay asserts.
  - `[medium]` `[patch]` Blind: a disabled focused button handed focus to `#new`, so Space/Enter for the tile cursor could restart the run — `setDisabled` now blurs; focus test updated.
  - `[low]` `[reject]` Blind: after a mouse click on a button, Enter/Space press that button instead of acting on the cursor — needs mouse and keyboard mixed; standard button behaviour; fix adds a branch.
  - `[low]` `[reject]` Blind: any mouse move drops the keyboard cursor — same as Edge row 5.
  - `[low]` `[patch]` Blind: README "clearing it wins" implies the boss must die — reworded: a leaked boss costs one life; finishing wave 10 with lives left wins.
  - `[false]` `[reject]` Blind: a weak Frost keeps an upgraded slow alive — the contract states it (refresh keeps the stronger factor); only helps the player; no bad outcome.
  - `[false]` `[reject]` Blind: boss identified by `max === BOSS_HP` — normal hp tops out at 149 and flyers lower, so no other enemy can reach 2000.
  - `[low]` `[patch]` Blind: README lacks the browser-support line — added.
  - `[low]` `[reject]` Blind: map header totals stale — they describe the scanner snapshot at `last_mapped`, as earlier specs logged.
  - `[low]` `[patch]` Blind: map tree note says in-progress — now "status: done, one review pass".
  - `[low]` `[patch]` Blind: kill-pays-once untested — same as Verification gap row 1 (grouped).
  - `[low]` `[patch]` Blind: other input paths untested — pointerdown part grouped with Verification gap row 2; Numpad, repeat Enter, Enter without cursor, won-state refusals and `#up`/`#sell` focus are rejected: single-line branches beside tested ones.
  - `[low]` `[patch]` Blind: difficulty unverified and undocumented — grouped with Intent row 4.
  - `[low]` `[patch]` Blind: end-state empty click message — grouped with Edge row 3.
  - `[low]` `[reject]` Blind: `tileOf` includes the 2 px border — up to 2 px of a 40 px tile at its edge; same pattern as Dropfour; the fix changes the shared tap stub.
  - `[low]` `[patch]` Blind: dead `foe(...) &&` in the test `pos()` helper — removed.

### 2026-12-05 — Review pass (follow-up)
- verdicts: 35 findings — high 0, medium 0, low 30, false 5, maybe-false 0
- findings:
  - `[low]` `[reject]` Blind: `tileOf` includes the canvas border, so edge taps can land 2 px off — carried: up to 2 px of a 40 px tile at its edge; same pattern as Dropfour; the fix changes the shared tap stub.
  - `[low]` `[patch]` Blind: the canvas `aria-label` says the status line names each event, but kills and leaks never write it — label now ends "names each wave and each action".
  - `[low]` `[patch]` Blind: the "pointer over a button clears hover" test passes `target: undefined` (`#new` never created) — test now uses a real `#new` element and checks hover was set first.
  - `[low]` `[patch]` Blind: gaps in tests for documented input (cursor clamp right/bottom, Numpad keys, building mid-wave) — tests added (grouped with the Verification gap wiring row).
  - `[low]` `[patch]` Blind: README never says building, upgrading and selling also work during a wave — one sentence added.
  - `[low]` `[reject]` Blind: balance unverified, no test guards it — carried: the intent sets no balance; a retune changes the pinned contract; the map and README already say it is not playtested.
  - `[false]` `[reject]` Blind: the boss is recognised by `max === BOSS_HP` — carried: normal hp tops out at 149 and flyers are lower, so nothing else can reach 2000.
  - `[low]` `[reject]` Blind: the game does not show flyers coming or tower numbers — the intent asks for neither; the README and hint cover the controls; the fix adds UI.
  - `[false]` `[reject]` Blind: ranking by route fraction is inconsistent across enemy types — carried: the contract pins the highest progress fraction; one rule for ground and flyers.
  - `[low]` `[reject]` Blind: R and New game wipe a run with no confirm — the contract says `#new` / `R` restart at any time; a confirm changes it.
  - `[low]` `[reject]` Blind: after a mouse click on a button, Enter/Space press that button — carried: needs mouse and keyboard mixed; standard button behaviour; the fix adds a branch.
  - `[low]` `[reject]` Blind: touch tiles are about 17 px on a phone, builds fire on `pointerdown`, hover lingers after a touch — the intent asks for click-to-build; a lingering ring after a tap shows the tower just placed; a second-finger build is patched separately (Edge row 2).
  - `[low]` `[reject]` Blind: map header totals are stale, and the tree says the spec is done while the spec reads in-review — carried: the header describes the scanner snapshot at `last_mapped`; the in-review status is this pass's transient state.
  - `[low]` `[patch]` Blind: the map's list of names the tests read is incomplete — list completed from the test file (grouped with Edge rows 6).
  - `[low]` `[reject]` Blind: small smells and silent no-ops (unreachable `wave >= WAVES` guard, side effect in the cooldown condition, no status on a key that does nothing) — no bad outcome named; fixes add branches.
  - `[low]` `[reject]` Blind: keys are `e.code` only, so letter keys are physical on Dvorak — repo convention (Driftrock, Bricklash, Rallyline do the same); the digits and arrows work on any layout.
  - `[low]` `[reject]` Edge: after a mouse click on a button, arrows then Enter/Space activate that button (New game wipes the run) — carried (same claim as the Blind row above).
  - `[low]` `[patch]` Edge: a second finger or pen contact on the canvas builds or selects on a tile the player did not mean (pinch) — `pointerdown` now ignores `isPrimary === false`; tests for both cases.
  - `[low]` `[reject]` Edge: the range ring and cursor stay drawn after the pointer leaves the window — cosmetic; clears on the next move; the fix adds a listener.
  - `[low]` `[patch]` Edge: `pointermove` test target is undefined — same root cause as the Blind row 3 (grouped).
  - `[low]` `[patch]` Edge (claim): the map says a pointer off the canvas clears hover, but the test passed no target — same root cause (grouped); now tests a real element.
  - `[low]` `[patch]` Edge (claim): the map's by-name list omits names the test reads — same root cause as the Blind map row (grouped).
  - `[low]` `[reject]` Edge (claim): the map's file total says 61, the repo now has 64 — carried (header is the scanner snapshot).
  - `[low]` `[patch]` Verification gap: the splash `e.hp > 0` guard unpinned (the kill-pays-once test always fires the Cannon first) — Bolt-first, Cannon-second case added; gold rises once; mutant fails.
  - `[low]` `[patch]` Verification gap: the `return` after `lost` unpinned (last enemy takes the last life reads won or build) — wave 4 and wave 10 cases added; mutant fails.
  - `[low]` `[patch]` Verification gap: `#up`, `#sell`, `#t2` clicks, Digit3, NumpadEnter and Numpad1 never exercised — tests added with gold and tower checks.
  - `[low]` `[patch]` Verification gap: key-repeat guards unpinned except for the arrows — repeat no-op tests for F, 1, R, N, Enter and Space.
  - `[low]` `[patch]` Verification gap: render of the selected tower's range ring and the hidden shot lines after game over unchecked (filed as defer; routed patch because each is a two-line test) — tests added.
  - `[low]` `[patch]` Verification gap: `tileOf` clamp untested — filed as defer; routed patch: pointermove past both edges asserted.
  - `[low]` `[reject]` Intent: tests act on stubbed state, not a real browser or a full ten-wave game — carried: the project's test surface; the implementer ran headless Chrome with a scripted full run.
  - `[low]` `[reject]` Intent: Enter/Space yield to a focused button while the contract says they act on the cursor tile — carried: a focused button must keep its own Enter/Space; same as the Blind focus row.
  - `[false]` `[reject]` Intent: `CLAUDE.md` gained a convention sentence the intent did not ask for — the sentence records the Dropfour wiring (verified) and the shared-shape rule asks game listings and conventions to stay current.
  - `[false]` `[reject]` Intent: the tests cite a spec that is not in the diff — carried: by workflow design the spec goes only to the edge-case layer.
  - `[low]` `[reject]` Intent: simple greedy build bots win all ten waves with about 440-460 gold unspent — carried: the intent sets no balance; a retune changes the pinned numbers; listed as a residual risk.
  - `[false]` `[reject]` Intent: unspecified choices (tick order, cooldown reset per wave, flyer hp rounding, ghost ring at level 0, HUD wave counts waves started) — each matches the contract or the intent is silent; no bad outcome.

### 2026-12-05 — Review pass (follow-up 2)
- verdicts: 38 findings — high 0, medium 6, low 25, false 7, maybe-false 0
- findings:
  - `[low]` `[patch]` Blind: the docs say a pinch doesn't build, but `isPrimary === false` drops only the second finger; the first finger's press builds — Input row reworded to say a pinch or pan that starts on the board can build.
  - `[medium]` `[reject]` Blind (grouped with Edge: touch pan builds): a press that starts a touch pan or pinch on the board builds on `pointerdown`. The fix (build on `click`) contradicts the intent's Approach, which names canvas `pointerdown`; build-auto may not edit the contract, so the trade-off goes to the user as a decision (press-to-build or tap-to-build). Edge's guard (ignore all touch) would disable touch building, so it is refused.
  - `[medium]` `[patch]` Blind (grouped with Edge and Intent: focus trap): a mouse-clicked button keeps focus, so the next Enter/Space presses it, not the tile cursor. Fix: `click` listener blurs a BUTTON target when `e.detail` is non-zero; keyboard clicks (detail 0) keep focus, so keyboard operation of buttons still works. Test: detail-1 click on `#t0` then Enter builds; detail-0 click keeps focus. Reverses the earlier rejection: three layers now agree and the fix is one guarded line.
  - `[medium]` `[patch]` Blind: `tileOf` maps against the border box, so tiles near the left and top edges are misread by up to 2 px (about 11% of a 17.8 px phone tile). The earlier reject assessed desktop scale only. Fix: map from the content box (`clientLeft`/`clientTop`, `clientWidth`/`clientHeight`), clamps kept; test stub gets a 2 px border and edge taps are asserted.
  - `[low]` `[patch]` Blind: `COL.edge` is never read. Deleted.
  - `[false]` `[reject]` Blind: `drawFoe` tests `e.max === BOSS_HP`. Refuted at current constants: wave-10 ground hp is 149 and flyers are lower, so no normal enemy can show as the boss; the flag would only matter after a future constant change.
  - `[false]` `[reject]` Blind: `hit()` relies on callers skipping dead enemies. Refuted: both `fire()` loops skip dead enemies before calling `hit()` (target `hp <= 0` continue, splash `hp > 0`), and the kill-once tests pin it.
  - `[low]` `[patch]` Blind: `#up` reads plain "Upgrade" on an upgraded selected tower. Now "Upgraded" for lvl 1; nothing selected keeps "Upgrade"; test updated.
  - `[low]` `[patch]` Blind: the map says `render()` only reads state, but it writes the DOM on change and can blur a disabled button. Render row reworded. Code unchanged: Dropfour's render does the same change-only focus hand-off.
  - `[low]` `[reject]` Blind: the cursor is invisible to screen readers. The contract names no announcement for the keyboard cursor; the fix adds a new status line on every arrow press, a behaviour choice for the user. Residual risk: builds announce gold, not the tile.
  - `[low]` `[reject]` Blind: no pause, and `#new` / `R` wipe a run at once. The contract says restart at any time and specifies no pause; Bricklash, Gapwing and Rallyline share the blur behaviour; a pause or confirm adds a state.
  - `[low]` `[reject]` Blind: the totals line says 61 files, git says 64. Header is the scanner snapshot; carried from earlier passes.
  - `[low]` `[patch]` Blind: tree note said "one review pass". Reworded to "review passes logged in the spec" (no count, so it won't go stale).
  - `[low]` `[patch]` Blind: the map said Cannon splash at 40 and 50 px for both levels; the code radius is 45 at level 0 and 55 at level 1. Test paragraph clause rewritten to match.
  - `[low]` `[reject]` Blind: first arrow press places the cursor and Numpad keys are undocumented. The map Input row documents the 0,0 start; Numpad aliases are extras; keyboard users press arrows first; no bad outcome in play.
  - `[low]` `[reject]` Blind: type buttons show cost only, not range or damage. New UI; the contract requires cost on the buttons, which it has.
  - `[low]` `[reject]` Blind: balance is unverified and nothing guards it. The contract sets no balance target; a pinned target is a new decision; carried.
  - `[low]` `[reject]` Blind: the test note in the map is too long and will drift. Style only, no defect; the wrong figure it carried was fixed under the Cannon row.
  - `[false]` `[reject]` Blind: the review diff lacks the spec. By design: the spec goes only to the edge-case layer. Refuted as a defect.
  - `[false]` `[reject]` Blind: committed spec says done, working tree says in-review. This pass's transient status; finalize sets done.
  - `[low]` `[patch]` Edge (same root as the Blind focus-trap row): Enter/Space after a mouse click. Covered by the focus-trap patch above.
  - `[low]` `[reject]` Edge: held Enter on a keyboard-focused button repeats its click. Native button behaviour; keyboard-focused buttons must keep Enter for keyboard use. The suggested guard only stops repeats; the first press has the same effect.
  - `[low]` `[patch]` Edge: after game over, the build ghost ring is still drawn, though clicks cannot build. Fix: `!over()` on the ghost branch only (tower and selection rings stay). Test: no ghost arc after a loss with a type picked and the cursor on a free tile.
  - `[medium]` `[reject]` Edge (same root as the Blind touch-pan row): a touch pan starting on the board can build. Same decision as above for the user. Edge's guard would disable touch building entirely, so it is refused.
  - `[low]` `[patch]` Verification gap: a second upgrade on a lvl-1 tower with gold to spare is never asserted. Test added: gold, spent and lvl unchanged by `U` and `#up`.
  - `[low]` `[patch]` Verification gap: two leaks in one tick are never checked as two lives. Test added: 20 lives → 18.
  - `[low]` `[patch]` Verification gap: a tower in range of the route end can't be shown to skip an enemy that leaks on that tick. Test added: gold unchanged and lives −1 (pins the documented removal-before-fire order).
  - `[low]` `[patch]` Verification gap: upgraded Bolt damage (11) and upgraded Frost range (110) never exercised. Tests added: hp 50 → 39; slows at 105 px, not at 115 px.
  - `[low]` `[patch]` Verification gap: Cannon (60) and Frost (30) cooldowns never asserted. Tests added with a speed-0 target kept in range.
  - `[low]` `[patch]` Verification gap: Cannon and Frost upgrade costs (60 and 40) never asserted. Tests added: gold charged and `Upgrade 60` / `Upgrade 40` labels.
  - `[low]` `[patch]` Verification gap: `reset()` keeping `hover` is documented but untested. Test added: hover still set after `R`.
  - `[low]` `[patch]` Intent (b): the 6-tick shot line and ring have no expiry test. Test added: `fx` present after the shot, gone after the sixth tick.
  - `[medium]` `[patch]` Intent (a) (same root as the Blind focus-trap row): the contract says Enter/Space act on the cursor tile, but a focused button takes them. Fix as above: only mouse-clicked buttons lose focus; keyboard-focused buttons keep Enter/Space, which keyboard use requires.
  - `[low]` `[reject]` Intent (c): rule rows are tested through `fire()` and `tick()` rather than a full play. The tick-order half is covered by the leak-tick patch; ties are not in the contract.
  - `[low]` `[reject]` Intent (d): "status explains" on a clicked occupied tile says "Bolt selected." The contract's selection bullet governs clicking a tower, and the status names what happened.
  - `[false]` `[reject]` Intent (e): the literal "canvas pointerdown" is wired as a document listener filtered by target. Same wiring Dropfour uses, and the contract names Dropfour as the model; behaviour is equivalent.
  - `[false]` `[reject]` Intent (f): Upgrade and Sell costs show only with a tower selected. Costs are shown wherever they have a meaning; the contract's cost display is met.
  - `[false]` `[reject]` Intent (g): focus, aria-live, CSS, pixels and real rAF are not covered by node tests. By design: the project's test surface; the headless Chrome run is recorded in the map, not in the suite.

## Auto Run Result

Status: done

**Summary:** New game `pathguard.html`: an original tower defense on an 800x480 canvas (20x12 tiles of 40 px). Enemies walk a fixed waypoint path left to right; towers go only on free non-path tiles. Bolt (fast/weak), Cannon (slow, splash) and Frost (slows) cost gold and upgrade once. Ten waves of `4 + 2n` enemies with hp `20 × 1.25^(n−1)`, flyers on a straight line from wave 3, a 2000 hp boss at the end of wave 10. Kills pay `3 + n` gold, a leak costs 1 of 20 lives. Towers hit the in-range enemy furthest along its route. Start wave, 2x speed and New game buttons (plus keys), range on hover and a ghost range when placing, keyboard tile cursor. Stretch built: sell for 70% of what was spent, flyers that ignore the path. No saved best (no points score).

**Files changed:**
- `pathguard.html` — the game.
- `tests/test-pathguard.mjs` — matrix rows, markup, path, hover, buttons, focus, end screen, read-only render, dt cap.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` — Pathguard listed between Pairflip and Rallyline; controls section; map module section, tests, gotcha.

**Review findings:** 29 findings. Patched: 1 medium (focus hand-off to New game) and 9 low entries (end status kept after game over, cooldown reset per wave, four test gaps, README boss wording and browser line, map status note and difficulty gotcha, test helper). Deferred: none. Rejected: 9 low (state-level tests, mixed mouse/keyboard cursor and button focus, border offset, map header totals, minor untested key paths) and 5 false, each with its reason above.

**Follow-up review recommended:** false — patched high 0, medium 1, low 9.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 18 suites pass after the patches. Implementer: headless Chrome run before the review (clicks, hover rings, 2x pacing, scripted ten-wave win, no console errors); the review's verification-gap layer ran 17 mutants, and its four surviving gaps now have tests.

**Residual risks:**
- Balance not playtested by a human; a scripted run with upgraded towers won with no lives lost, so it may be easy.
- Patched code (blur on disable, end-status guard, cooldown reset) not re-run in a browser.
- Mixed mouse + keyboard: a mouse move off the canvas drops the keyboard cursor, and a mouse-clicked button keeps Enter/Space.
- Taps within 2 px of a tile edge can land on the neighbour (canvas border).

### Follow-up review pass — 2026-12-05

Status: done

**Summary:** Fresh four-layer review of Pathguard on the committed game. No high or medium finding. The one behaviour fix: a second finger (a pinch) on the canvas no longer builds or selects, because `pointerdown` now ignores non-primary pointers. The canvas label no longer says the status line names every event. The rest closes test and doc gaps: Bolt-first splash, the `return` after a loss on a wave's last enemy, Upgrade / Sell / Frost clicks, Numpad keys, key repeats, building mid-wave, both clamps and two render checks.

**Files changed in this pass:**
- `pathguard.html` — `isPrimary` guard on `pointerdown`; `aria-label` wording.
- `tests/test-pathguard.mjs` — second-finger, splash order, last-life loss, wiring, Numpad, repeat, mid-wave, clamp and render tests; hover-clear test uses a real element.
- `README.md` — building, upgrading and selling also work during a wave.
- `docs/CODEBASE_MAP.md` — names the tests read, the `isPrimary` guard, the new tests.

**Review findings:** 35 findings. Patched: 10 entries (all low): second finger, aria-label, hover-test target, test gaps for input and clamps, README line, map list, splash order, loss `return`, key repeats, render checks. Deferred: none. Rejected: 14 low and 5 false rows (several carried from the first pass), each with its reason above.

**Follow-up review recommended:** false — this pass patched high 0, medium 0, low 10.

**Verification:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 18 suites pass after the patches.
- The implementer removed, one at a time, the `isPrimary` guard, the splash `e.hp > 0` check, the `return` after `lost`, the `!over()` on the shot lines and `!e.repeat` on Enter/Space; the suite failed each time and passed after restoring.
- The verification-gap reviewer ran its own mutants on a scratch copy; the survivors it reported now have tests.

**Residual risks:**
- Balance not playtested by a human; simple build strategies in a reviewer's simulation won all ten waves with about 440 gold unspent, so it is likely easy.
- Mixed mouse and keyboard: after a mouse click on a button, Enter/Space press that button; a mouse move off the canvas drops the keyboard cursor.
- Taps within 2 px of a tile edge can land on the neighbour (canvas border); phone tiles are about 17 px.
- No browser run after either review's patches; Firefox and Safari not run.

### Follow-up review pass 2 — 2026-12-05

Status: done

**Summary:** Third review of Pathguard (second follow-up). No high finding. Medium: a mouse-clicked button kept focus and took the next Enter/Space (fixed: mouse clicks blur the button, keyboard clicks keep focus), and the tile mapping was off by up to 2 px at the left and top edges of the board, which matters on phones (fixed: map from the content box). The touch pan/pinch build is a contract decision, not patched: the intent's Approach names canvas `pointerdown`, and changing that needs a contract edit. The rest closes test gaps (upgrade rules, leaks, cooldowns, upgraded stats, `fx` expiry, hover across reset) and fixes three doc errors (pinch, Cannon splash radius, render).

**Files changed in this pass:**
- `pathguard.html` — mouse-click blur on buttons; content-box `tileOf`; `#up` label "Upgraded"; no build ghost after game over; unused `COL.edge` removed.
- `tests/test-pathguard.mjs` — stub gets a 2 px canvas border; tests for each patched row and the new edge-tap and click-focus cases.
- `docs/CODEBASE_MAP.md` — Input row (pinch/pan can build), Render row, tree note, Cannon splash clause, a gotcha on integer client sizes.

**Review findings:** 38 findings. Patched: 19 rows in 17 entries (medium 2 entries, low 15 entries; the focus-trap entry covers 3 rows). Listed: focus trap (3 rows), tile border, pinch doc, dead colour, upgraded label, render doc, ghost after game over, tree note, Cannon note, and the 7 test-gap groups plus the `fx` expiry. Deferred: none. Rejected: 19 rows — 2 medium (both the touch pan/pinch build, a contract decision, see below), 7 false, 10 low, each with its reason in the triage log above.

**User decision (applied after the review):** the user chose tap to build. Canvas building moved from `pointerdown` to a `click` on the canvas, primary button only, so a touch pan or pinch that starts on the board fires no click and cannot build. The Approach line in the intent contract was amended to match (the user authorised that edit). This change came after the four review layers ran; it is covered by the test changes and the suite below, not by a fresh review. The shared-shape rule in `CLAUDE.md` still names `pointerdown`; Pathguard is now an exception to it, which the user has not yet decided on.

**Follow-up review recommended:** false — this pass patched high 0 (medium 2 entries, which do not trigger a further pass on their own).

**Verification:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 18 suites pass after the patches.
- The implementer ran 15 mutants, one per patched change (blur on/off, border-box mapping, ghost guard, label, leak-before-fire order, cooldown off by one, `FX_T`, Frost range, Bolt damage, both upgrade costs, reset clearing hover, second upgrade allowed, one life per tick); the suite failed each one and passed on the restored game file.
- Not run this pass: a headless browser after these patches; Firefox and Safari.

**Residual risks:**
- Touch: tap-to-build now; the change is not re-reviewed and was not run on a touch device.
- Phone tile mapping now uses the content box, but a fractional CSS width can still put an edge up to about half a pixel off (recorded in the map).
- Screen-reader players get no announcement when the keyboard cursor moves, and a build announces gold, not the tile.
- No pause: the game keeps running when the window loses focus.
- Balance not playtested by a human; a scripted run won all ten waves with upgraded towers and no lives lost.
