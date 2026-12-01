---
title: 'Driftrock: original line-art space rocks shooter'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_revision: '0194b75ad8d9998350444be6e6448a7a1e812ea7'
review_loop_iteration: 0
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred: []
---

<intent-contract>

## Intent

**Problem:** The collection has no ship-and-rocks shooter. The user asked for one: a single 800x600 canvas HTML file with its own name and line-art look, inertia ship, wrapping screen, splitting rocks, lives with a blinking respawn, growing waves, plus hyperspace and a shooting saucer as stretch goals.

**Approach:** Add `driftrock.html` in the shared game shape (top-level `let` state, `reset()`, `step(dt)` with a fixed 60 Hz `tick()`, read-only `render()`, `onKey` on `e.code`, rAF `frame`) with held keys like Bricklash, the saved best from the `CLAUDE.md` rule, and `tests/test-driftrock.mjs`. Include both stretch items.

## Boundaries & Constraints

**Always:**
- Name Driftrock everywhere; own palette; everything drawn with `stroke` lines on a dark background (no fills except the background and HUD text).
- Canvas `width="800" height="600"`, `role="img"` with `aria-label`, `#status` `aria-live="polite"` written only on change, `#hint` listing the keys.
- Units are px and ticks (`TICK = 1000/60`). Constants: ship `SHIP_R=12`, `ROT=0.075` rad/tick, `THRUST=0.12` px/tick², `FRICTION=0.99` per tick (applied every tick), `MAX_V=7`; bullets `BULLET_V=8` (plus ship velocity), `BULLET_LIFE=55` ticks, `MAX_BULLETS=4`; rock radii `[40, 20, 10]` (large/medium/small), scores `[20, 50, 100]`; `LIVES=3`, `RESPAWN=60` ticks, `INVULN=120` ticks (2 s), blink: ship hidden on ticks where `floor(invuln / 6)` is odd.
- Wrap on all four edges for ship, bullets, rocks and saucer bullets: an object whose centre passes an edge by its radius reappears that far past the opposite edge.
- Collision is circle vs circle (`dx²+dy² < (r1+r2)²`) on unwrapped positions.
- Shooting: a non-repeat Space press fires one bullet from the nose when fewer than 4 player bullets are alive.
- Rocks: wave `n` starts with `3 + n` large rocks (wave 1 = 4), each placed on a random edge point at least 150 px from the ship, random direction, speed large 0.5-1.5, medium 1-2, small 1.5-2.5 px/tick, a stored jagged outline (10 points, radius × 0.75-1.0). A hit removes the bullet and the rock, scores it, and a large or medium rock leaves 2 rocks of the next size at its position with new random directions. A small rock leaves nothing.
- When no rocks are left, the next wave spawns 120 ticks later (the saucer does not block it).
- Ship hit (rock, saucer, saucer bullet) while not invulnerable: ship gone, `lives--`; at 0 the game is over; otherwise after `RESPAWN` ticks the ship returns at the centre, velocity 0, nose up, `invuln = INVULN`. Rocks keep moving meanwhile. An invulnerable ship passes through everything without effect.
- Hyperspace: non-repeat ShiftLeft/ShiftRight while the ship is alive moves it to a uniform random point with velocity 0; 60-tick cooldown; no extra risk and no invulnerability.
- Saucer: from wave 2, one at a time, first 900 ticks into a wave and again 900 ticks after the last one left or died. Radius 15, enters at a random y from the left or right edge (not wrapped horizontally, wraps vertically), moves 2 px/tick across, picks a new vy from {-1, 0, 1} every 60 ticks, leaves past the far edge. Every 90 ticks while the ship is alive it fires one bullet at the ship's position ± up to 0.25 rad, speed 5, life 90 ticks. Player bullets destroy it for 200 points; ship contact kills the ship and removes the saucer (no score). Saucer and its bullets ignore rocks.
- Saved best per `CLAUDE.md`: key `driftrock-best`, top-level `best` outside `reset()`, read at load, re-read at game over and saved only when beaten, every access in try/catch; `Best: N` on the ready and game-over screens and in the game-over `#status`.
- Held keys (`ArrowLeft`/`KeyA`, `ArrowRight`/`KeyD`, `ArrowUp`/`KeyW`) tracked on keydown/keyup and cleared by a bare top-level `onblur`, as in Bricklash; `preventDefault` on arrows and Space.
- States `ready` → `playing` → `over`. Space starts from ready; from over Space starts a new game only after 500 ms (so a held fire key can't skip the screen).

**Never:** no recreation of a specific existing game's name, art, sounds or layout; no audio, touch controls, pause or extra lives; no `setInterval`/`setTimeout`; no images or external resources; no fills for ship, rocks, bullets or saucer.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Load | page opens | ready screen: `Driftrock`, `Press Space to start`, `Best: N`; nothing moves | — |
| Start | ready, Space | playing, wave 1, 4 large rocks, score 0, lives 3 | repeat Space ignored |
| Rotate / thrust | Left held 10 ticks; Up held | angle −0.75 rad; velocity grows along the nose, capped at 7, decays ×0.99 per tick after release | keyup or window blur stops it |
| Fire | Space ×5 quickly | 4 bullets alive, 5th ignored; one expires after 55 ticks, then a new press fires | held Space fires once |
| Wrap | ship (r 12) moves from x 811 to 813 | x becomes −11 (`x > W + r` → `x −= W + 2r`; mirror for the other edges) | same rule for bullets, rocks, saucer bullets |
| Split | bullet hits large rock | +20, two medium rocks at its position; medium +50 → two small; small +100 → none | — |
| Wave | last rock destroyed in wave 1 | 120 ticks later wave 2 with 5 large rocks | — |
| Death | rock touches ship, lives 3 | lives 2, ship gone 60 ticks, then centre, v 0, invulnerable 120 ticks and blinking | rock contact during invuln does nothing |
| Game over | last life lost, score 150, best 100 | over; store `'150'`; `Best: 150` on screen; status `Game over. Score: 150. Best: 150. Press Space to play again.` | throwing/missing storage: best 0 at load, in-memory best still rises; store raised by another tab is kept |
| Restart | over, Space before / after 500 ms | ignored / new game | — |
| Hyperspace | Shift | ship at a random point, v 0; again within 60 ticks ignored | ignored while the ship is gone |
| Saucer | wave 2, 900 ticks in | saucer enters from a side, fires every 90 ticks toward the ship; shot down +200; leaves past the far edge | none in wave 1 |

</intent-contract>

## Code Map

- `bricklash.html:50-70,177-200,286` -- fixed-step `tick()`/`step(dt)` accumulator, held-key booleans, `onKey`/`onKeyUp`, bare `onblur`, `keyup` listener: copy this input and loop shape.
- `gapwing.html:54-58,84-90,177-200` -- saved-best pattern (`BEST_KEY`, load, re-read in `die()`), ready/over screen text and `#status` wording, `RESTART_MS` gate on restart.
- `gapwing.html:1-50` -- page skeleton (style block, `#game-container`, `#status`, `#hint`, one bare `<script>`).
- `tests/harness.mjs` -- `load(file, globals)` with `run`, `key`, `listeners`, `texts`; pass `localStorage` and a stubbed `Math` (`Object.create(Math)` with `random` overridden) via `globals`. `key(code, repeat)` sends keydown only; send keyup through `listeners.keyup`.
- `tests/test-gapwing.mjs:242-282`, `tests/test-bricklash.mjs` best block -- saved-best test block to mirror.
- `CLAUDE.md` -- game list (thirteen → fourteen, Driftrock between Crossline and Dropfour), stack line for canvas games, test command.
- `README.md` -- game table, play links, open-locally list, a `### Driftrock controls` section between Crossline and Dropfour, test command.
- `docs/CODEBASE_MAP.md` -- diagram nodes, tree, module section, test notes, gotchas, navigation, "Saved best" convention list, spec tree line; all alphabetical.
- `.github/workflows/test.yml` -- runs every `tests/test-*.mjs`; no change needed.

## Tasks & Acceptance

**Execution:**
- `driftrock.html` -- the game per the Boundaries and matrix.
- `tests/test-driftrock.mjs` -- one test per matrix row, plus page markup (one bare script, canvas size/role, aria-live status, no `setInterval`/`setTimeout`/audio/images, no `fill(` other than background and text), read-only `render()` and the 100 ms dt cap.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- add Driftrock everywhere games are listed, in alphabetical order.

**Acceptance Criteria:**
- Given the full test command from `CLAUDE.md` (with the new suite), when it runs, then all fourteen suites pass.
- Given `driftrock.html` opened in a browser, when a game is played to game over, then no console error appears and every object is line art.

## Design Notes

Rocks hold `{x, y, vx, vy, size, pts}` (`size` 0/1/2 indexes radii and scores; `pts` the outline offsets). Ship angle 0 points up (nose at `x + sin(a)·r`, `y − cos(a)·r`), so Left lowers the angle. Bullets carry `{x, y, vx, vy, life}`; saucer bullets live in their own array so the 4-bullet cap counts only the player's.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: every suite prints its pass line, including `tests/test-driftrock.mjs`.

## Spec Change Log

## Review Triage Log

### 2026-12-01 — Review pass
- verdicts: 38 findings — high 0, medium 0, low 24, false 14, maybe-false 0
- findings:
  - `[low]` `[patch]` Verification gap: `clear = 0` in `startWave` untested (every wave test reset it by hand; removing it stalls the game after wave 2) — test now clears wave 1 and wave 2 through `tick()` and sees wave 3.
  - `[low]` `[patch]` Verification gap: `saucerT` reset in `startWave` untested — same test runs wave 2 down to 399, clears it, and sees the wave-3 saucer only on tick 900.
  - `[low]` `[patch]` Verification gap: `step()` stopping its batch at game over untested — `step(100)` death case asserts the rock moved one tick.
  - `[low]` `[patch]` Verification gap: KeyD / KeyW keyup never asserted — keyups for KeyD, ArrowRight and KeyW now asserted.
  - `[low]` `[patch]` Verification gap: in-play HUD (score, wave, life outlines, flame) unchecked — HUD asserts added.
  - `[false]` `[reject]` Verification gap (other): `=== WAVE_GAP` could never fire if `clear` starts above 120 — `clear` is only set to 0 (`reset`, `startWave`) and incremented once per empty tick, so it cannot pass 120 without hitting it.
  - `[false]` `[reject]` Intent: CSS `max-height: 80vh` shows the canvas below 800x600 on short windows — every canvas game here scales the same way; the canvas is 800x600.
  - `[false]` `[reject]` Intent: `MAX_V` cap is not in the intent — "slight friction" leaves top speed open; the cap keeps wrapped flight readable; no bad outcome.
  - `[false]` `[reject]` Intent: wrap is not seamless — "screen wraps on all edges" is met; radius-margin wrap is a defensible reading.
  - `[low]` `[reject]` Intent: hit circles larger than drawn outlines (rocks drawn at 0.75-1.0 of the hit radius, ship hit circle 12 vs a narrow dart) — real but felt only on near misses (typical gap 5-10 px); the intent asks for circle collision and the numbers are pinned in the intent contract; tuning is listed as residual risk for the user.
  - `[false]` `[reject]` Intent: 2 s blink depends on the 60 Hz step — game time is the fixed step; that is the project's timing model.
  - `[false]` `[reject]` Intent: line-art check only via the canvas call log — that is the test surface; the implementer also checked screenshots in headless Chrome.
  - `[false]` `[reject]` Intent: real key events only stubbed — project's established test surface.
  - `[false]` `[reject]` Intent: saucer only from wave 2 — the intent sets no timing; wave 1 is a warm-up.
  - `[false]` `[reject]` Intent: ready screen, restart lock, saved best, wave gap and respawn wait go beyond the intent — repo conventions (`CLAUDE.md` shape and saved-best rule); none harms play.
  - `[false]` `[reject]` Intent: spec not in the diff — by workflow design the spec goes only to the edge-case layer.
  - `[low]` `[reject]` Edge: holding ArrowLeft and KeyA, releasing one stops the turn — needs two keys for one action at once; fix replaces the booleans with a key Set.
  - `[low]` `[reject]` Edge: rock spawn distance ignores wrap, so a rock can appear across the edge from a ship parked at a side — the rock still has to cross its own radius before wrapping (about a second at 0.5-1.5 px/tick); fix needs a retry loop since mirroring no longer guarantees distance on a torus.
  - `[low]` `[reject]` Edge: saucer can spawn on a ship parked at the side edge at its height — needs the ship at the edge and a matching random y; fix adds a retry.
  - `[low]` `[reject]` Edge: hyperspace can land in a rock — intended risk of a random jump; README says it doesn't protect you.
  - `[low]` `[reject]` Edge: negative/`Infinity` stored best — carried — shared pattern across all saved-best games; needs a hand-edited store.
  - `[low]` `[patch]` Edge: `hyperCD` kept across a death — `spawnShip()` now zeroes it; test added.
  - `[low]` `[reject]` Edge: a bullet's last position never collides — one tick (8 px) of range at the end of 55; invisible in play.
  - `[false]` `[reject]` Edge: two bullets in one tick can break a rock and one of its children — two shots landing two hits is the expected outcome.
  - `[low]` `[reject]` Edge (claim): a wave change restarts the saucer countdown — follows the spec's "first 900 ticks into a wave"; only delays a saucer.
  - `[false]` `[reject]` Blind: `#status` says "Press Space to play again" before the 500 ms gate — a screen reader needs longer than 500 ms to read the score sentence before the prompt; Gapwing does the same.
  - `[low]` `[reject]` Blind: hitboxes larger than drawn shapes — same as the Intent row; same reason.
  - `[low]` `[reject]` Blind: Ctrl/Meta/Alt + A/D/W not filtered (macOS drops keyup under Cmd) — needs a Cmd shortcut mid-game; Bricklash and Rallyline behave the same; pressing the key again clears it.
  - `[low]` `[reject]` Blind: Shift opens Windows Sticky Keys after five quick presses — the user asked for Shift; the 60-tick cooldown makes five presses in a row useless.
  - `[low]` `[reject]` Blind: no pause and the game runs on window blur — the same in Bricklash, Gapwing and Rallyline; a pause needs a new state.
  - `[false]` `[reject]` Blind: respawn at the centre can be fatal — the ship is steerable through 2 s of invulnerability, and a rock moving at least 0.5 px/tick has left the centre circle (52 px) or the ship has moved by then.
  - `[low]` `[reject]` Blind: saucer can stop appearing if every wave is cleared within 15 s, and nothing but rock count ramps — later waves have 5+ large rocks (35+ hits), so sub-15 s clears are rare; ramping is not asked.
  - `[low]` `[reject]` Blind: map header totals stale — carried — they describe the scanner snapshot at `last_mapped`.
  - `[false]` `[reject]` Blind: spec missing from the diff, and its tree note lacks a status — by design; the note matches the two newest spec entries' form.
  - `[low]` `[patch]` Blind: dt-cap test hinges on float rounding — now starts with `acc = 10` and asserts a 6-tick, non-boundary result and the leftover `acc`.
  - `[low]` `[patch]` Blind: wave-1 start test put all rocks on one point; keyups missing — varied random values with distinct points asserted; keyups as in the gap row above.
  - `[low]` `[patch]` Blind: high-DPI blur undocumented — gotcha clause added.
  - `[low]` `[reject]` Blind: no README browser-version line and no "keyboard needed" note for phones — Gapwing uses the same syntax with no line; Snake, Stackfall and Wordfall are keyboard-only without a note.

## Auto Run Result

Status: done

**Summary:** New game `driftrock.html`: original line-art ship-and-rocks shooter on an 800x600 canvas. Ship rotates, thrusts with inertia and per-tick friction (top speed 7), fires up to 4 bullets; everything wraps; rocks split large → 2 medium → 2 small for 20/50/100; circle collision; 3 lives with a 1 s wait and 2 s blinking invulnerability; wave n has 3 + n large rocks, the next one 2 s after a clear. Stretch goals built: Shift hyperspace (random spot, 1 s cooldown) and a saucer from wave 2 that fires at the ship (200 points). Saved best in `localStorage['driftrock-best']` per the new rule.

**Files changed:**
- `driftrock.html` — the game.
- `tests/test-driftrock.mjs` — matrix rows plus markup, render, timing, HUD and saved-best tests.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` — Driftrock listed in alphabetical order; controls section; module section, tests, gotchas.

**Review findings:** 38 findings. Patched: 8 entries (all low: wave-clear chain, saucer timer per wave, batch stop at game over, keyups and varied start rocks, HUD, hyperspace cooldown on respawn, dt-cap test, high-DPI note). Deferred: none. Rejected: 15 low and 14 false, each with its reason above.

**Follow-up review recommended:** false — patched high 0, medium 0, low 8.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 14 suites pass after the patches. The implementer mutated the game at each reviewed spot (9 mutants) plus 15 earlier ones; all fail the suite. Headless Chrome run (implementer): ready screen, play, saucer in wave 2, game over with best saved, zero console errors.

**Residual risks:**
- Hit circles are larger than the drawn shapes (rocks drawn at 0.75-1.0 of their radius, ship circle 12 around a narrow dart): near misses of about 5-10 px count as hits.
- Restart after game over not seen in a real browser (Node tests cover it); feel of thrust/friction not playtested by a human.
- No pause; the game keeps running when the window loses focus.
