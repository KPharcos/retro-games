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
- Collision is circle vs circle (`dx²+dy² < (r1+r2)²`) on wrapped positions: each axis offset is the shorter way across the screen, so objects touching across an edge collide.
- Shooting: a non-repeat Space press fires one bullet from the nose when fewer than 4 player bullets are alive.
- Rocks: wave `n` starts with `3 + n` large rocks (wave 1 = 4), each placed on a random edge point at least 150 px from the ship (measured the shorter way across the screen; a point too close is replaced by the top or bottom edge point 400 px across), random direction, speed large 0.5-1.5, medium 1-2, small 1.5-2.5 px/tick, a stored jagged outline (10 points, radius × 0.75-1.0). A hit removes the bullet and the rock, scores it, and a large or medium rock leaves 2 rocks of the next size at its position with new random directions. A small rock leaves nothing.
- When no rocks are left, the next wave spawns 120 ticks later (the saucer does not block it).
- Ship hit (rock, saucer, saucer bullet) while not invulnerable: ship gone, `lives--`; at 0 the game is over; otherwise after `RESPAWN` ticks, once no rock, saucer or saucer shot touches the centre, the ship returns at the centre, velocity 0, nose up, `invuln = INVULN`. Rocks keep moving meanwhile. An invulnerable ship passes through everything without effect.
- Hyperspace: non-repeat ShiftLeft/ShiftRight while the ship is alive moves it to a uniform random point with velocity 0; 60-tick cooldown; no extra risk and no invulnerability.
- Saucer: from wave 2, one at a time, first 900 ticks into a wave and again 900 ticks after the last one left or died. Radius 15, enters at a random y from the left or right edge (not wrapped horizontally, wraps vertically; if a live ship sits across the seam at that height, the y shifts by half the screen), moves 2 px/tick across, picks a new vy from {-1, 0, 1} every 60 ticks, leaves past the far edge. Every 90 ticks while the ship is alive it fires one bullet at the ship's position (the shorter way across an edge) ± up to 0.25 rad, speed 5, life 90 ticks. Player bullets destroy it for 200 points; ship contact kills the ship and removes the saucer (no score). Saucer and its bullets ignore rocks.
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
| Death | rock touches ship, lives 3 | lives 2, ship gone 60 ticks, then back at centre once nothing touches it there, v 0, invulnerable 120 ticks and blinking | rock contact during invuln does nothing |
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

### 2026-12-01 — User decision: wrap seam and respawn
- Trigger: review pass 3 (rows marked reject as contract choices in the follow-up 2 entry above). A ship and a rock overlapping across an edge did not collide; the saucer aimed the long way across an edge; the respawn at the centre could kill the ship when invulnerability ended on top of a rock.
- Decision: asked the user. Answers: wrap-aware collision and saucer aim; respawn waits until nothing touches the centre.
- Amended, inside the intent-contract: collision on wrapped positions; rock spawn distance measured the shorter way, with the top or bottom edge fallback; the saucer aims the shorter way; the saucer's entry height shifts past a parked ship across the seam; respawn waits for a clear centre; Death row.
- Known-bad state avoided: a rock or saucer spawning a few px across the seam from the ship and killing it on the spawn tick; the ship returning into a rock.
- KEEP: the shortest-offset helper; the swept player-shot test; the countdown (the ship returns on tick 60 when the centre is clear); the 400 px fallback, which is always far enough.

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

### 2026-12-01 — Review pass
- verdicts: 42 findings — high 0, medium 5, low 28, false 9, maybe-false 0
- findings:
  - `[low]` `[patch]` Blind: the background-order assert only checked that the first canvas call was a property set — now `fillRect` must come before the first `stroke`.
  - `[medium]` `[patch]` Blind: `strokes >= 9` passed with rocks or shots not drawn (the frame makes 11) — each object is now asserted at its own spot.
  - `[low]` `[patch]` Blind: held keys cleared by `reset()`, blur keeping Right and a ship on the ready screen all passed — tests added for each.
  - `[low]` `[reject]` Blind: releasing one of two keys bound to one action stops it — carried — needs both keys held at once; the fix replaces the booleans with a key set.
  - `[low]` `[reject]` Blind: Alt/Cmd+Arrow gets `preventDefault` (can block Back) and any Shift chord jumps — verified in `onKey`, the same `preventDefault` line as Bricklash; needs a browser shortcut mid-game, Shift is the hyperspace key the user asked for, and the fix adds a guard.
  - `[low]` `[patch]` Blind: the shot streak was 0.6 × total velocity, down to 0.6 px against the drift — now a fixed 4.8 px along the velocity.
  - `[low]` `[reject]` Blind: saucer hit circle larger than its drawing — carried — hit circles larger than drawn shapes, felt only on near misses, radii pinned in the intent contract. The originality redraw below happens to narrow the saucer gap from 10 px below to 4 px above and below.
  - `[low]` `[patch]` Blind: map gotcha says nothing about hit circles larger than drawings — sentence added.
  - `[low]` `[patch]` Blind: map Logic row had the wrong tick order — verified (`sBullets` move after the saucer); corrected.
  - `[low]` `[patch]` Blind: README saucer timer left out ramming — verified in the ship-saucer branch; added.
  - `[low]` `[reject]` Edge: the 150 px spawn gap ignores wrap — carried — the rock still has to travel its own radius to cross the edge (the reviewer's 41-tick probe fits this); the fix needs a retry loop.
  - `[low]` `[reject]` Edge: saucer can spawn on a ship at the side edge — carried — needs the ship at the edge and a matching random y; the fix adds a retry.
  - `[low]` `[reject]` Edge: two keys for one action — carried — same reason as the Blind row.
  - `[low]` `[reject]` Edge: Ctrl/Meta/Alt not filtered — carried for steering and stuck keys; the Back-blocking part is the Blind chord row above, same reason.
  - `[low]` `[reject]` Edge: a grazing fast shot can pass through a small rock — verified: relative step up to 17.5 px against a 24 px hit diameter, so only off-centre shots; the contract specifies per-tick circle overlap, and a swept test adds math.
  - `[false]` `[reject]` Edge: two bullets in one tick break a rock and its child — carried — two shots landing two hits is the expected outcome.
  - `[low]` `[reject]` Edge: negative or `Infinity` stored best — carried — needs a hand-edited store; shared by the saved-best games.
  - `[medium]` `[patch]` Verification gap: shot direction tested only nose up (`s = 0` in `fire()` passed) — heading π/2 assert added.
  - `[low]` `[patch]` Verification gap: saucer aim tested only horizontally — straight-down aim assert added.
  - `[medium]` `[patch]` Verification gap: rocks and shots could vanish or draw at (0,0) with tests green — same root cause as the loose-frame Blind rows; position and text-colour asserts added.
  - `[low]` `[patch]` Verification gap: drawn ship heading and no ship on the ready screen unchecked — asserts added.
  - `[medium]` `[patch]` Verification gap: ship-rock, ship-saucer and both shot hit radii not pinned — boundary asserts at the radius sum and 0.1 inside.
  - `[low]` `[patch]` Verification gap: removing the wrong rock or saucer shot passed — asserts on which object survives.
  - `[low]` `[patch]` Verification gap: blur releasing Right unchecked — assert added.
  - `[low]` `[patch]` Verification gap: held keys surviving a restart unchecked — death-restart-keyup assert added.
  - `[low]` `[patch]` Verification gap: restart clearing saucer shots unchecked — assert added.
  - `[low]` `[patch]` Verification gap (other): map overstates wrap test coverage — sentence now says what is tested.
  - `[false]` `[reject]` Intent: mirrored spawn points are not uniform — every spawn is still a random edge point at least 150 px away; the contract asks no uniformity.
  - `[low]` `[reject]` Intent: 150 px measured without wrap — carried — as the Edge row.
  - `[low]` `[reject]` Intent: a new wave restarts the saucer countdown — carried — follows "first 900 ticks into a wave"; only delays a saucer.
  - `[false]` `[reject]` Intent: the saucer fire timer runs while the ship is gone — no shot is fired at a missing ship, and a shot just after respawn meets the 2 s invulnerability.
  - `[false]` `[reject]` Intent: no invulnerability at game start — the contract gives it after a respawn, and wave 1 rocks start at least 150 px away.
  - `[low]` `[reject]` Intent: two keys per action — carried — same reason as the Blind row.
  - `[false]` `[reject]` Intent: the 500 ms restart gate counts step time — in a visible tab that is 500 ms, and a paused hidden tab cannot skip the screen.
  - `[false]` `[reject]` Intent: choices the intent does not name (bullet radius, starting saucer `vy`, rock survives ramming, cooldown reset on respawn) — no bad outcome from any.
  - `[false]` `[reject]` Intent: a saucer shot moves in its creation tick — a 5 px first position is not visible to a player; the map records it.
  - `[false]` `[reject]` Intent: tests run on vm stubs — carried — the project's test surface; a real-browser check was run in this pass too.
  - `[low]` `[reject]` Intent: drawn shapes differ from hit circles — carried.
  - `[low]` `[reject]` Intent: no test of collision across the seam — the code follows the contract (reviewer probe); only a deliberate change to wrapped distance would alter it, and the fix is a new test.
  - `[low]` `[patch]` Intent: wrap coverage thinner than the map says — same root cause as the Verification gap (other) row.
  - `[false]` `[reject]` Intent: no assert that touch, pause and extra lives are absent — none exist (only keydown and keyup are registered).
  - `[medium]` `[patch]` Intent: the saucer silhouette (hex hull, midline, dome) and the HUD (score with one ship icon per life under it) copy the 1979 arcade original, against "Original name and visuals" and the contract's Never line — saucer redrawn as a diamond with a centre ring; HUD is now `Score N`, `Lives N`, `Wave N` on one row. Patched rather than looped back as bad_spec: the contract already forbids it and the whole fix is a few drawing lines.

### 2026-12-01 — Review pass (follow-up 2)
- verdicts: 34 findings — high 0, medium 5, low 26, false 3, maybe-false 0
- findings:
  - `[low]` `[patch]` Blind: README says the ship slows only "when you let go" — friction applies every tick, thrust included; README reworded to "every tick, thrusting or not".
  - `[low]` `[patch]` Blind: README omits that saucer shots fly through rocks and that the player's shots fly through saucer shots — one sentence added.
  - `[low]` `[reject]` Blind: map says "48 tracked project files" is stale — carried: the header describes the scanner snapshot at `last_mapped`, as the earlier pass logged.
  - `[low]` `[patch]` Blind: map Driftrock section has no Accessibility or Layout rows — both added in the style of Gapwing and Snake.
  - `[medium]` `[reject]` Blind: a ship and a rock overlapping across an edge do not collide (raw positions) — verified by probe (ship at x -10, rock at x 815: alive after a tick). Rejected: the contract says "Collision is circle vs circle … on unwrapped positions", so the code does what the intent states. The wrap-aware choice is the user's — raised in the summary.
  - `[medium]` `[reject]` Blind: the saucer aims the long way across an edge — verified (saucer at x 10, ship at x 790: shot vx +4.93). Rejected on the same contract line (aim at "the ship's position", raw). Grouped with Edge row 17; raised with item 5.
  - `[medium]` `[patch]` Blind: a player shot moving 15 px/tick can pass through a small rock or the saucer between tick ends — verified by probe (rock at (22,11): missed on tick 1, must hit on tick 2). Fixed: `swept()` tests the shot's path for the tick, with a shortcut comment; tunnelling tests added for rock and saucer.
  - `[false]` `[reject]` Blind: the spawn guard measures from the dead ship's position — refuted: edge spawn points are never less than 300 px from the respawn centre (400,300), so no spawn can fall inside the 150 px band.
  - `[low]` `[reject]` Blind: A/D/W bind physical `e.code`, so on AZERTY the keys printed A and W do nothing — repo convention (every game uses `e.code`); arrow keys work on any layout; left as is.
  - `[low]` `[patch]` Blind: the canvas border adds 4 px past its container on narrow screens — `box-sizing: border-box` added, as Bricklash does.
  - `[low]` `[reject]` Blind: no devicePixelRatio handling, so 1.5 px lines blur on HiDPI — the fix is backing-store scaling, a new code path for a cosmetic blur; recorded as a limit with a shortcut comment (row below).
  - `[low]` `[patch]` Blind: known limits have no `shortcut:` comment — comments added at the wrap collision, the saucer aim, the hit circles and devicePixelRatio; behaviour unchanged.
  - `[low]` `[patch]` Blind: hit tests use stationary pairs only — fast-shot tunnelling tests added (rock and saucer). The moving-target half is rejected: rocks move at most 2.5 px/tick, and the sweep's approximation is documented in its shortcut comment.
  - `[low]` `[reject]` Blind: no test for landing on a rock after hyperspace — the README says hyperspace does not protect you on landing; the landing rock goes through the normal collision path that the ring tests cover.
  - `[low]` `[reject]` Edge: two keys mapped to one action (ArrowLeft and KeyA) — releasing one stops the turn — carried from the earlier pass: needs both keys held at once; the fix replaces the booleans with a key set.
  - `[medium]` `[reject]` Edge: invulnerability can end while a rock still overlaps the centre-respawned ship, so the ship dies on expiry — real. Rejected: the spec fixes the respawn (back at the centre after RESPAWN ticks, invulnerable for INVULN). The fix (wait for a clear centre) changes that contract, so it cannot be a patch. The player can steer during the 2 s. Raised in the summary.
  - `[medium]` `[reject]` Edge: the saucer aims by raw delta — same root cause as Blind row 6 (grouped); rejected on the same contract line.
  - `[low]` `[reject]` Edge: a rock or saucer whose centre is past an edge still hits while most of it is off-screen — the spec's wrap rule keeps an object live until its centre passes the edge by its radius, so the partly visible part is what it hits; the hit circle exceeds the drawing (recorded limit).
  - `[low]` `[patch]` Verification gap: score and lives are not checked across a wave change — wave block sets `lives = 2` before the kill and asserts `[2, 100, 2]` once wave 2 starts.
  - `[low]` `[patch]` Verification gap: the four-shot cap could count saucer shots with no failing test — fire block now presses Space four times with two saucer shots alive and expects four player shots.
  - `[low]` `[reject]` Verification gap: no test for collision across the wrap seam — pinning the contract's unwrapped rule is a contract decision; raised with row 5.
  - `[low]` `[patch]` Verification gap (other): README says friction applies "when you let go" — same defect as Blind row 1 (grouped); fixed with it.
  - `[low]` `[reject]` Intent: collision on unwrapped positions is not pinned by a test — the contract's rule, not a defect; same as the row above.
  - `[low]` `[reject]` Intent: a wave that starts while the ship is gone measures spawn distance from the dead ship — the same refutation as Blind row 8 (edge spawns are at least 300 px from the centre).
  - `[low]` `[reject]` Intent: a split child hit by a later shot in the same tick is order-dependent — two shots landing on one spot in one tick is rare, and the fix restructures the split loop.
  - `[low]` `[reject]` Intent: the one-saucer-at-a-time rule is not pinned by a test — the `if (saucer) … else if (…)` structure enforces it; a test adds nothing.
  - `[low]` `[reject]` Intent: a rock and a saucer touching the ship on the same tick — the saucer survives that tick. One death per tick is deliberate, and the fix adds a branch for a rare one-tick case.
  - `[low]` `[reject]` Intent: "no extra risk" on hyperspace could be read as landing safe for one tick — carried from the earlier pass: the contract gives no special rule, so normal collision applies from the next tick.
  - `[low]` `[reject]` Intent: player shots in flight when the ship dies are not pinned — the contract is silent; they keep flying as the world does, with no bad outcome.
  - `[low]` `[reject]` Intent: a staggered expiry of player shots is not shown separately from the all-at-once case — same code path per shot; the life count is tested.
  - `[low]` `[reject]` Intent: devicePixelRatio, rock rotation and visuals are checked only through canvas call logs — the project's test surface; the DPR limit is recorded (Blind row 11), and the look was checked in a headless Chrome pass.
  - `[false]` `[reject]` Intent: the spec file is not in the review diff — by design; the spec goes to the edge-case layer only.
  - `[false]` `[reject]` Intent: README, CLAUDE.md and the map changed though outside the Approach list — refuted: CLAUDE.md requires game listings and the saved-best rule to be kept in those docs.
  - `[low]` `[reject]` Intent: the map's "48 tracked project files" count — same as Blind row 3, carried.


- Note (after the user decision): rows 5, 6, 16, 17, 21 and 23 above are superseded by the Spec Change Log entry dated 2026-12-01.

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

### Follow-up review pass — 2026-12-01

Status: done

**Summary:** Fresh four-layer review of Driftrock. One finding changed what the player sees: the first build's saucer and lives HUD copied the look of the 1979 arcade original, which the intent forbids. The saucer is now a diamond with a centre ring, and the top row reads `Score N` / `Lives N` / `Wave N` with no ship icons. Shot streaks have a fixed length. The rest closes test and doc gaps.

**Files changed in this pass:**
- `driftrock.html` — saucer shape, HUD, fixed 4.8 px shot streak.
- `tests/test-driftrock.mjs` — heading, aim, hit radii, drawn positions, removed object, blur, held keys, restart and HUD asserts.
- `README.md` — ramming also restarts the saucer timer.
- `docs/CODEBASE_MAP.md` — render row, tick order, test paragraph, hit-circle gotcha.

**Review findings:** 42 findings. Patched: 13 entries (19 rows; medium 4: saucer/HUD originality, loose full-frame draw test, shot-direction test, hit-radius tests; low 9: shot streak, saucer-aim test, removed-object test, input and visibility tests, restart test, three map fixes, README timer). Deferred: none. Rejected: 23 rows (14 low, 9 false), each with its reason in the triage log above.

**Follow-up review recommended:** false — follow-up pass patched high 0, medium 4, low 9.

**Verification:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 14 suites pass after the patches.
- 12 mutations on a scratch copy (shot heading, saucer aim, ship-rock radius, wrong rock or shot removed, blur, held keys, restart, ready-screen ship, drawn heading, rocks not drawn, old streak) all fail `tests/test-driftrock.mjs`; the unmutated copy passes.
- Headless Chrome with real key events (focus emulation on; without it the tab is hidden and frames stop): ready, Space starts wave 1 with 4 rocks, a held ArrowLeft turns and keyup stops it, game over saves best 120 to storage, an immediate Space is ignored, a later Space restarts with score 0, 3 lives and best 120; no console errors. This closes the earlier "restart not seen in a browser" risk.
- Screenshots viewed: a staged playing frame (objects placed by script, `step` stubbed) and the game-over screen.

**Residual risks:**
- Hit circles are larger than the drawn shapes (rocks, ship, saucer).
- Modifier chords are not filtered: Alt/Cmd+Arrow gets `preventDefault`, which may block the browser's Back shortcut (not tried in a browser).
- No pause; feel of thrust and drift not playtested by a human; Firefox and Safari not run.
- Whether the new art is distinct enough from the original is a judgement; the ship and rock outlines were kept.

### Follow-up review pass 2 — 2026-12-01

Status: done

**Summary:** Second follow-up review of Driftrock. The fixes are narrow: player shots now test their whole path each tick, so fast shots no longer pass through small rocks or the saucer; the canvas border counts inside its box; the known limits carry `shortcut:` comments; the docs and tests catch up. Two real gameplay problems (wrap seam, respawn overlap) were first rejected because the contract fixes them; the user then chose to change both (see the Spec Change Log).

**Files changed in this pass:**
- `driftrock.html` — `swept()` for player shots against rocks and the saucer; `box-sizing: border-box` on the canvas; four shortcut comments (no behaviour change).
- `tests/test-driftrock.mjs` — fast-shot tests for a rock and the saucer; wave test asserts score and lives carry over; fire test shows saucer shots do not count toward the cap; source check for the canvas `box-sizing`.
- `README.md` — friction wording; saucer and player shots pass through each other.
- `docs/CODEBASE_MAP.md` — Accessibility and Layout rows for Driftrock; Logic row sweeps player shots; gotcha on raw-position collision; test paragraph.

**Review findings:** 34 findings. Patched: 10 rows (medium 1, low 9): fast-shot tunnelling, README friction wording, map rows, shortcut comments, canvas border, three tests. Deferred: none. Rejected: 24 rows (medium 4, low 17, false 3), each with its reason in the triage log above.

**User decisions applied after the review:**
- Wrap-aware collision and saucer aim (the contract had said unwrapped). Rock spawn distance and the saucer's entry height use the same measure; an edge point too close across a corner is replaced by the far top or bottom edge point.
- Respawn waits until nothing touches the centre (the contract had said back on schedule).
Both changes came after the four reviewers ran. They are covered by the new tests (seven mutations caught) and a headless Chrome play run, not by a fresh review pass.

**Follow-up review recommended:** false — this pass patched high 0, medium 1, low 9; the open questions are contract choices, not defects in the patch.

**Verification:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 14 suites pass.
- Six mutations on a scratch copy (end-point-only hit, saucer end-point hit, no clamp at either end of the path, saucer shots counted against the cap, `box-sizing` removed) each fail `tests/test-driftrock.mjs`; the unmutated copy passes.
- Headless Chrome with real key events (focus emulation on): start, a held ArrowLeft turns and keyup stops it, game over saves best 120, an immediate Space is ignored, a later Space restarts; 0 console errors.

**Residual risks:**
- Wrap-aware collision and respawn wait are new since the review; a fresh review of those two changes is advisable.
- Hit circles are larger than the drawn shapes; the sweep treats rocks and the saucer as still within a tick.
- Alt/Cmd+Arrow gets `preventDefault` and may block browser Back (not tried in a browser).
- No pause; no human playtest of the feel; Firefox and Safari not run.
