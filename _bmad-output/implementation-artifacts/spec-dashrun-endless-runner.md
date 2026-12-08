---
title: 'Dashrun: original endless runner'
type: 'feature'
created: '2026-12-08'
status: 'done'
baseline_revision: '1992498b9bd947b51bbace9a7b44486c1a818258'
review_loop_iteration: 0
followup_review_recommended: false
followup_pass: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      docs/CODEBASE_MAP.md front matter totals are stale: total_files 73, "73 tracked project files", last_mapped and total_tokens not refreshed for the three new files.
    evidence: |-
      git ls-files gives 76 after this change. The fix edits cartographer output linked from CLAUDE.md, an agent-context doc, so it is deferred; a cartographer re-map refreshes it.
    location: >-
      docs/CODEBASE_MAP.md:3
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md tree line gives the Dashrun spec as "status: in-progress, no review pass yet"; it is done after one review pass.
    evidence: |-
      The map line was written before review. Same agent-context doc as above, so deferred with it.
    location: >-
      docs/CODEBASE_MAP.md
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md Dashrun section is imprecise and behind: spawn() draws read "height (blocks only)" though flyers draw no width either, and it lacks the double-jump countdown, pickup outlines and two-line #status.
    evidence: |-
      Follow-up review pass. dashrun.html spawn() skips both the width and height draws for a flyer. The map is cartographer output linked from CLAUDE.md, so the fix edits an agent-context doc; a cartographer re-map covers it.
    location: >-
      docs/CODEBASE_MAP.md:303
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no endless runner. The user wants one in a single HTML file on an 800x300 canvas: a simple-shape character runs in place while ground and obstacles scroll left; jump (variable height) over low blocks, duck under flyers; speed rises slowly; score is distance; fair shrunk hitboxes; day/night swap every 500 points; stretch: double-jump power-up and coins.

**Approach:** Add `dashrun.html` (original name and art) in the repo's shared canvas shape on a fixed 60 Hz step, like `gapwing.html`, plus `tests/test-dashrun.mjs` on `tests/harness.mjs`, and list it in the docs. Both stretch goals are in.

## Boundaries & Constraints

**Always:**
- One file, canvas `800x300`, exactly one bare `<script>`, top-level `let` state, `reset()`, `step(dt)` (ms), read-only `render()`, rAF `frame` with dt capped at 100 ms, `FRAME = 1000/60`.
- Units per frame. Ground top `GROUND = 250`; runner left `RUN_X = 80`; `y` = runner feet (on ground when `y === GROUND`). Standing box 30x44, ducked 40x24 (ducked only while Down held and on the ground).
- Physics: `GRAVITY = 0.8`, jump sets `vy = JUMP_VY = -12` (only on ground, or once in the air while the power-up runs). Releasing jump cuts: `vy = max(vy, JUMP_CUT = -5)`. Landing sets `y = GROUND, vy = 0` and clears the air-jump flag.
- Speed starts `SPEED0 = 6`, `+ACCEL = 0.001` per frame, capped `SPEED_MAX = 13`. `dist += speed` per frame. `score = floor(dist / 25) + bonus`.
- Obstacles spawn at `x = W` when `gapLeft` (decremented by speed each frame, starts 400) reaches ≤ 0. Kind: flyer if `random < 0.3`, else low block (width one of 20/30/44, height 30–46 on the ground). Flyer 40x20, bottom at `GROUND - 30` (standing hits, ducking clears). New `gapLeft = width + speed * MIN_GAP_FRAMES (36) + random * GAP_RAND (360)`: the minimum gap grows with speed.
- Collision: AABB overlap with both boxes inset `HIT_INSET = 4` on every side → state `over`.
- Items, rolled at each obstacle spawn: `r < 0.06` wing power-up, `r < 0.4` coin, else none; placed midway in the new gap, low (centre `GROUND - 16`) or high (`GROUND - 80`). Item box 16x16 vs the full runner box. Coin: `bonus += 50`. Wing: `dbl = DBL_FRAMES (600)` frames of double jump, air jump re-armed.
- Day/night: `night = floor(score / 500) % 2 === 1`; render swaps the whole palette on it.
- States `ready` → `playing` → `over`. Ready: nothing moves. Space/ArrowUp keydown (no repeat) or left `pointerdown` jumps (and starts from ready); keyup of Space/ArrowUp or `pointerup` releases. ArrowDown keydown/keyup sets duck. `preventDefault` on those three keys only. In `over`, presses before `RESTART_MS = 500` are ignored; after, `reset()` and start running with a jump.
- Saved best per CLAUDE.md: `dashrun-best`, read at load, re-read at death, saved only when beaten, try/catch everywhere, shown on the game-over screen and the game-over `#status`.
- Art from canvas shapes only: original character (round head, body, scarf, swinging legs), crates, rotor drones, coins, a wing diamond, parallax hills/clouds, sun or moon.

**Never:** another game's name, sprites, colours or look (no dinosaur, cactus or pterodactyl); dependencies, assets, audio, `setInterval`; editing `tests/harness.mjs` or other games.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Ready | `step(1000)` | nothing moves, dist 0 | none |
| Start | ready, Space / ArrowUp / pointerdown(0) | `playing`, `vy = -12` | right button ignored |
| Repeat | held Space (`repeat`) | no jump | none |
| Air | in the air, no power-up, press | `vy` unchanged | none |
| Cut | rising `vy = -10`, release | `vy = -5`; `vy = -3` stays | none |
| Height | hold vs tap | held peak 90 px > tapped peak | none |
| Gravity/land | one tick; feet reach ground | `vy += 0.8, y += vy`; clamp, `vy 0` | none |
| Duck | Down held on ground / in air | box 40x24 / 30x44 | keyup restores |
| Speed | ticks | +0.001 each, capped 13 | none |
| Score | dist 2500, bonus 50 | score 150 | none |
| Spawn | gapLeft ≤ 0, random stubbed | obstacle at x 800; gapLeft per formula, larger at higher speed | none |
| Hit | boxes overlap by > 8 px | `over`, best saved | none |
| Near miss | overlap ≤ 8 px | still `playing` | none |
| Flyer | standing / ducked under it | over / playing | none |
| Coin / wing | runner box overlaps item | bonus +50 / dbl 600, item removed | none |
| Double jump | dbl > 0, airborne, press twice | one air jump only, re-armed on landing | none |
| Night | score 499 / 500 / 1000 | day / night / day | none |
| Restart | over <500 ms / ≥500 ms, press | ignored / reset, playing, jumping | none |
| Storage | blocked, junk, higher in another tab | best 0 / 0 / re-read value kept | try/catch |
| Keys | Space, ArrowUp, ArrowDown / others | prevented / untouched | none |

</intent-contract>

## Code Map

- `gapwing.html` -- closest template: constants, `reset`/`tick`/`step`, `die()` best re-read and save, `layer()` parallax, `setText` + aria-live `#status`, `frame` cap, `pointerdown` with `e.button === 0`, `min-height: 100vh` body.
- `tests/harness.mjs` -- `load(file, globals)`, `run(code)`, `key(code, repeat)` (keydown only; call `listeners.keyup({...})` directly), `listeners[type]` last listener per type, `texts` from `fillText`. Do not edit.
- `tests/test-gapwing.mjs` -- style for the test: `memStorage`, stub `Math` via `Object.create(Math)`, canvas-size regex, rAF wiring, render state snapshot.
- `README.md` (table row, play links, clone list, controls section, test command), `CLAUDE.md` (count twenty-two, game list, test list and command), `docs/CODEBASE_MAP.md` (count, diagram nodes, tree, module section, test note, saved-best list, navigation, test command) -- add Dashrun in alphabetical place: after Crossline, before Deepdelve.

## Tasks & Acceptance

**Execution:**
- `dashrun.html` -- create the game per the intent contract -- the feature.
- `tests/test-dashrun.mjs` -- assert every I/O row via the harness -- repo convention.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- add Dashrun alphabetically -- keep docs true.

**Acceptance Criteria:**
- Given the page opens, when nothing is pressed, then the title, a "Space / Up to jump, Down to duck" hint and the best are drawn and `#status` says ready.
- Given `playing`, when `render()` runs, then score and best are drawn and state is unchanged.
- Given `over`, when rendered, then "Game Over", score and best are drawn, and the restart hint appears only from 500 ms.

## Spec Change Log

## Review Triage Log

### 2026-12-08 — Review pass
- verdicts: 32 findings — high 0, medium 1, low 23, false 8, maybe-false 0
- findings:
  - `[medium]` `[patch]` render() palette swap and scarf colour untested; forcing `p = DAY` passes (verification-gap) — added a recording ctx stub: sky `#ffe9c7` by day, `#1b2340` at 500, day at 1000; scarf WING while `dbl > 0`, SCARF otherwise. Mutants fail.
  - `[low]` `[patch]` Held Down surviving a restart is not pinned (verification-gap) — added hold Down, die, restart, land → 40x24 box; blur then clears it.
  - `[low]` `[reject]` Spec matrix says held peak 90 px, test asserts 84 (verification-gap) — real: 90 is the continuous v²/2g, while the contract's own gravity-then-move tick gives 84; the code follows the Always rules and "held beats tapped" holds. Only fix edits this build's spec.
  - `[low]` `[defer]` Map tree gives the spec as in-progress (verification-gap) — agent-context doc; deferred.
  - `[low]` `[patch]` pointerup releases for any button (verification-gap) — same root as the edge and blind pointerup rows; `pointerup` now filters `e.button === 0`, test asserts a right-button release leaves vy -10.
  - `[low]` `[patch]` Colour swap only checked through `isNight()` (intent-alignment) — same root as the palette row; patched there.
  - `[low]` `[patch]` README says hit boxes are "4 px smaller than the drawings" though the inset is from the logical boxes (intent-alignment) — README now says hit boxes are shrunk 4 px on every side.
  - `[low]` `[reject]` Gap survivability is not tested, only the formula (intent-alignment) — by hand: a full jump is 30 frames in the air against a 36-frame minimum gap, and the implementer's bot ran 10 min at full speed with no deaths; a fairness simulation test is more than a direct correction.
  - `[false]` `[reject]` Flyers can be jumped, and touch players cannot duck (intent-alignment) — the intent labels the counters but forbids neither; it names only keys for ducking. README states mouse and touch only jump.
  - `[false]` `[reject]` Score adds a coin bonus, not pure distance (intent-alignment) — distance stays the base; the intent asks for coin pickups and gives them no other reward; documented in spec and README.
  - `[false]` `[reject]` Speed is capped at 13 (intent-alignment) — "increases slowly over time" does not forbid a cap, and the cap keeps the 36-frame minimum gap clearable.
  - `[false]` `[reject]` Spec file not in the diff (intent-alignment) — excluded on purpose; the spec is the edge layer's claims file.
  - `[false]` `[reject]` Runner art and ground scroll untested (intent-alignment) — rendering is not assertable through the no-op ctx beyond colours now checked; no defect named.
  - `[low]` `[patch]` Down released while unfocused leaves `duck` stuck (edge-case-hunter) — added `onblur = () => { duck = false; }` like Bricklash/Driftrock/Rallyline; test calls it.
  - `[low]` `[reject]` Touch ending in pointercancel never cuts the jump (edge-case-hunter) — `touch-action: manipulation` on a page with no scroll makes cancel rare, and a missed cut only gives a full jump; adds a listener.
  - `[low]` `[patch]` Non-primary pointer release cuts the jump (edge-case-hunter) — same root and fix as the verification-gap pointerup row.
  - `[low]` `[reject]` Space and ArrowUp both held, releasing one cuts the jump (edge-case-hunter) — unlikely chord; fix adds held-key tracking.
  - `[low]` `[reject]` Ctrl/Alt/Meta + Space/arrows jumps and is prevented (edge-case-hunter) — same call as Gapwing's triage: negligible on a game page, fix adds a branch.
  - `[low]` `[reject]` Stored best "Infinity" or negative shows as is (edge-case-hunter) — needs hand-edited storage; Gapwing reads the same way; fix adds a branch.
  - `[low]` `[defer]` Map front matter totals stale (edge-case-hunter) — agent-context doc; deferred.
  - `[low]` `[patch]` duck sticks after focus loss (blind-hunter) — same root and fix as the edge blur row.
  - `[low]` `[reject]` Modifier keys not ignored (blind-hunter) — same as the edge modifier row.
  - `[low]` `[patch]` Canvas content-box overflows narrow screens by 4 px (blind-hunter) — `box-sizing: border-box` on the canvas.
  - `[low]` `[patch]` pointerup releases on any button (blind-hunter) — same root and fix as the verification-gap pointerup row.
  - `[low]` `[patch]` Test does not check looked-up ids against the markup (blind-hunter) — the `#status` stub asserts `id="<id>"` is in the page; map gotcha updated.
  - `[low]` `[patch]` README lacks the browser-floor line (blind-hunter) — added "about 2020 or later (optional catch binding, Pointer Events, spread arguments)".
  - `[low]` `[patch]` Table says touch while ducking is keyboard-only (blind-hunter) — table now says "(keyboard; mouse and touch can only jump)".
  - `[low]` `[reject]` Low coins are collected just by running (blind-hunter) — a design choice: low coins reward staying on the ground, high coins need a jump; changing the height edits this build's spec.
  - `[false]` `[reject]` Spec missing from the diff (blind-hunter) — excluded by design, as above.
  - `[low]` `[defer]` Map front matter not refreshed (blind-hunter) — same as the edge map row; deferred.
  - `[false]` `[reject]` No pause on tab hide (blind-hunter) — the 100 ms dt cap is the repo's chosen mitigation (Gapwing, Snake); at most about 6 ticks run; no pause was asked for.
  - `[false]` `[reject]` devicePixelRatio ignored (blind-hunter) — cosmetic and the same as every canvas game here; nothing asked for it.
  - `[low]` `[patch]` Runner eye uses the drone rotor colour (blind-hunter) — DAY and NIGHT got their own `eye` key.

### 2026-12-08 — Review pass (follow-up)
- verdicts: 39 findings — high 0, medium 5, low 29, false 5, maybe-false 0
- findings:
  - `[low]` `[reject]` carried — matrix says held peak 90 px, game gives 84 (intent-alignment). Headless Chrome also measured 84; only fix edits this build's spec.
  - `[false]` `[reject]` Pickup, scarf and overlay colours do not change day to night (intent-alignment) — screenshots show scene, obstacles, runner and text all swap; the constant colours mark pickups and the wing state, no harm.
  - `[false]` `[reject]` `pointerup` releases only for button 0 (intent-alignment) — left mouse, touch and pen all lift with button 0 (real mouse and touch jumps ran), so only buttons that never jump are excluded.
  - `[false]` `[reject]` carried — shapes, motion and parallax not asserted (intent-alignment). The concrete gap is the verification-gap drawing row below, patched there.
  - `[false]` `[reject]` Originality of the look is not testable (intent-alignment) — checked by eye on screenshots: scarf runner, crates, rotor drone; nothing from another runner.
  - `[low]` `[patch]` One-script and no setInterval/audio/asset rules not pinned (intent-alignment) — added source asserts.
  - `[low]` `[reject]` Jump fairness tested only by formulas (intent-alignment) — feel needs a human player; not a direct correction.
  - `[low]` `[reject]` Input tested only with fake events (intent-alignment) — this pass ran real keyboard, mouse and touch events in headless Chrome: all jump, duck works, no console errors; a repo test for it needs a browser dependency.
  - `[medium]` `[reject]` Release before the first tick peaks 13.2 px, clearing no crate (intent-alignment) — reproduced; follows the spec rule `vy = max(vy, -5)` on release, so any minimum hop edits the spec. Left to the user.
  - `[false]` `[reject]` carried — no touch duck (intent-alignment).
  - `[low]` `[reject]` carried — no `pointercancel` handler (intent-alignment).
  - `[low]` `[defer]` carried — CODEBASE_MAP says 73 files (intent-alignment).
  - `[low]` `[patch]` frame() calling render() unchecked (verification-gap) — frame(0) after reset must draw the title.
  - `[low]` `[patch]` dt test cannot tell elapsed time from raw timestamp (verification-gap) — a 17 ms follow-on frame must run exactly one tick.
  - `[medium]` `[patch]` Drawing of obstacles, items, ground scroll and runner pose unchecked (verification-gap) — recording ctx asserts their positions.
  - `[low]` `[patch]` Pickups using the full runner box unchecked (verification-gap) — 1 px overlap must pick up.
  - `[low]` `[patch]` Rear-edge near miss unchecked (verification-gap) — 8 px stays playing, 9 px ends the run.
  - `[medium]` `[reject]` Instant tap clears no crate (edge-case-hunter) — same root as the intent-alignment row; spec rule, left to the user.
  - `[low]` `[reject]` One jump input released while another is held cuts the jump (edge-case-hunter) — key chord carried. Second finger: reproduced (vy -> -5); the first pass logged it as patched but the button filter does not cover it. Unlikely in play; a correct fix tracks which input owns the jump.
  - `[low]` `[reject]` carried — pointercancel (edge-case-hunter).
  - `[low]` `[reject]` carried — Ctrl/Alt/Meta chords (edge-case-hunter).
  - `[low]` `[reject]` carried — stored Infinity or negative best (edge-case-hunter).
  - `[low]` `[reject]` carried — test asserts 84, matrix says 90 (edge-case-hunter).
  - `[low]` `[defer]` carried — map says the spec is in-progress (edge-case-hunter).
  - `[medium]` `[reject]` Instant tap clears no crate (blind-hunter) — same root; left to the user.
  - `[low]` `[reject]` No jump buffer: a press just before landing is dropped (blind-hunter) — follows the spec's jump-only-on-ground rule; buffering is a mechanic nobody asked for.
  - `[low]` `[reject]` Any release cuts any jump, e.g. two thumbs with the wing or Space plus click (blind-hunter) — same root as the edge-case held-input row; needs per-input tracking.
  - `[low]` `[reject]` carried — pointercancel (blind-hunter).
  - `[low]` `[patch]` Coin and wing faint by day, contrast 1.06-1.63 (blind-hunter) — 2 px dark outline on both; confirmed by screenshot.
  - `[low]` `[patch]` Double-jump state shown only by scarf colour (blind-hunter) — HUD draws `Double jump Ns` while `dbl > 0`.
  - `[medium]` `[patch]` Drawing of game objects untested (blind-hunter) — same root and fix as the verification-gap drawing row.
  - `[low]` `[patch]` Culling edge not pinned (blind-hunter) — partly off-screen obstacle and item must survive a tick.
  - `[low]` `[reject]` On a 360 px screen the canvas HUD text is about 9 px (blind-hunter) — the intent fixes the 800x300 canvas and the game is keyboard-first; a fix needs responsive layout.
  - `[low]` `[reject]` Ready-screen canvas text names keys only (blind-hunter) — the status and hint lines right below name tap; the acceptance criterion pins the canvas string.
  - `[low]` `[patch]` Game-over status wraps on narrow screens and moves the canvas (blind-hunter) — measured 8 px jump in headless Chrome; `#status` now reserves two lines, no jump.
  - `[low]` `[reject]` carried — modifier chords (blind-hunter).
  - `[low]` `[defer]` carried — map status line and file count stale (blind-hunter).
  - `[low]` `[defer]` Map says height is "(blocks only)" but flyers draw no width either (blind-hunter) — agent-context doc; added to `deferred`.
  - `[low]` `[patch]` README says hit boxes are shrunk, but pickups use full boxes (blind-hunter) — reworded.

## Design Notes

Restart goes straight into a run (reset then jump) rather than back to ready: a runner's restart is one press. Duck has no in-air effect (no fast-fall), since the intent does not ask for one.

## Verification

**Commands:**
- `node tests/test-dashrun.mjs && for f in tests/test-*.mjs; do node $f || exit 1; done` -- expected: exit 0.

**Manual checks (if no CLI):**
- Open `dashrun.html` in a browser: hold vs tap jump heights differ, duck clears drones, night swaps at 500.

## Auto Run Result

- **Summary:** Dashrun is built and has had two review passes. The follow-up pass changed no game rules: it added an outline to coins and wings, a double-jump countdown, a two-line status area, README wording and stronger tests.
- **Files changed in the follow-up pass:**
  - `dashrun.html` -- pickup outline, `Double jump Ns` HUD label, `#status` min-height 40px.
  - `tests/test-dashrun.mjs` -- frame loop, elapsed dt, drawing positions, pickup box, rear edge, culling, source invariants, countdown.
  - `README.md` -- which hit boxes are shrunk; the countdown.
- **Review findings, follow-up:** 39 — high 0, medium 5, low 29, false 5.
  - Patched: 12 rows, 11 entries (1 medium, 10 low).
  - Deferred: 4 rows; one new item (map's Dashrun section), the rest carried.
  - Rejected: 23 rows. Instant tap (3 rows, medium): spec rule, user's call. Held-input cuts (2): needs per-input tracking. pointercancel (3), modifier chords (2), 84 vs 90 px (2), bad stored best (1): carried from pass 1. No jump buffer (1): not asked for. Small HUD on phones (1) and keys-only ready text (1): canvas size and text are fixed by the intent and spec. Fairness and fake-event test surface (2): needs a human or a browser dependency. False (5): constant accent colours, button-0 release, untested pixels, originality, no touch duck.
- **Follow-up review recommended:** false. No high was patched.
- **Verification:** every `tests/test-*.mjs` passes. Six mutants spot-checked (no render in frame, raw timestamp dt, no obstacle draw, early cull, inset pickups, no countdown) all fail the suite; the implementer reported 16 of 17, the survivor being equivalent. Headless Chrome: keyboard, mouse and touch jump, duck box 40x24, no page scroll, no console errors, day/night and countdown seen in screenshots, canvas no longer moves at 360 px.
- **Open design question for the user:** a press released within one 60 Hz tick peaks at 13.2 px and clears no crate (one tick 24.4, two 34.8, three 44.4). Normal presses are longer, but touchpad tap-to-click may not be. A minimum hop would change the spec's cut rule.
- **Residual risks:**
  - A second finger or second jump key released while the first is held cuts the jump. Pass 1 recorded the second-finger case as patched; only the extra-button case was.
  - No person has played it: feel and difficulty are unjudged. Firefox and a real phone were not tried.
  - Touch and mouse cannot duck.
