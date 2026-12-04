---
title: 'Deepdelve: original turn-based dungeon crawler'
type: 'feature'
created: '2026-12-04'
status: 'done'
baseline_revision: 'e08fee5ab963754f0292a0dd28fc295a0c055a2e'
review_loop_iteration: 0
followup_pass: true
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      Space (or Enter) pressed while a mouse-clicked button (New run, Potion, Scroll) has focus may both run the game key and activate the button.
    evidence: |-
      Review pass 1 (blind-hunter, edge-case-hunter). onKey calls preventDefault on Space keydown, which in most browsers cancels the button's Space activation, but this was not checked in a real browser. Settle it by clicking Potion with the mouse, then pressing Space in Firefox and Chromium: one wait turn and no potion drunk means false.
    location: >-
      deepdelve.html onKey
    severity: medium (unverified)
  - summary: >-
      docs/CODEBASE_MAP.md drift after Deepdelve: total_files (58) and last_mapped are stale, the spec tree line says "in-progress, implemented, no review pass yet", and the Canvas 2D setText() convention bullet does not mention Deepdelve's #hud, #potion, #scroll and #log writes.
    evidence: |-
      Review pass 1 (blind-hunter). The map is cartographer output linked from CLAUDE.md, so the fix edits an agent-context doc; a cartographer re-map refreshes it, as for earlier games.
    location: >-
      docs/CODEBASE_MAP.md
    severity: low
  - summary: >-
      #log is a live region (role="log") whose whole text is rewritten with setText on every turn, so a screen reader may re-read the older lines each time instead of only the new one.
    evidence: |-
      Review pass 2 (edge-case-hunter, maybe-false). Replacing the text of a live region can announce the whole new text, but this depends on the browser and screen reader and was not run with one. Settle it by playing a few turns with NVDA or VoiceOver: only the newest line spoken means false. A fix would render one child element per message, or add a separate live region for the newest line.
    location: >-
      deepdelve.html render() setText('log', ...)
    severity: medium (unverified)
  - summary: >-
      The map's Boxpush-style gotcha lists the names Deepdelve's tests read, but tests/test-deepdelve.mjs also reads manhattan and monstersTurn by name.
    evidence: |-
      Review pass 2 (edge-case-hunter). Renaming either breaks the tests with no warning in docs/CODEBASE_MAP.md. The map is an agent-context doc, so a cartographer re-map picks it up with the other drift items.
    location: >-
      docs/CODEBASE_MAP.md Gotchas
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md says the #log live region announces hits, pickups and damage; that has not been checked with a screen reader, so the sentence states an unverified behaviour as fact.
    evidence: |-
      Review pass 3 (blind-hunter). The map is agent-context linked from CLAUDE.md, so the fix edits an agent-context doc; a cartographer re-map or a manual edit qualifies the sentence, as for the other map drift items.
    location: >-
      docs/CODEBASE_MAP.md Accessibility row
    severity: low

---

<intent-contract>

## Intent

**Problem:** The repo has no dungeon crawler. The user wants a tiny turn-based roguelike in one HTML file on a 60x30 tile grid: rooms + L-shaped corridors, raycast field of view (radius 8) with explored tiles dimmed, a player with HP / attack / defense who bump-attacks, monsters that chase when they see the player, potion / sword / armor items, stairs to harder floors, a 5-line message log, a death screen with the floor reached, and a seedable RNG that reproduces the dungeon. Stretch: inventory UI and a ranged scroll attack.

**Approach:** Add `deepdelve.html` (original name "Deepdelve") as a turn-based canvas game like `boxpush.html`: each player action resolves the player's turn, then the monsters' turn, then calls `render()`; no `step(dt)` or rAF loop. Floors are generated from a seed string, so the same seed gives the same floors. Both stretch goals are in: potions and scrolls are held in an inventory shown as two buttons. Add `tests/test-deepdelve.mjs` through `tests/harness.mjs`.

## Boundaries & Constraints

**Always:**
- One self-contained HTML file, vanilla JS, inline CSS, exactly one bare `<script>`; top-level `let` state; `reset()` starts a new run from the seed in `#seed`; `onKey(e)` via `document.addEventListener('keydown', …)`; one document `click` listener for the buttons (ids `newrun`, `potion`, `scroll`); a read-only `render()`.
- Map `W=60` x `H=30` tiles, cells indexed `y*W+x`, every border cell a wall. Canvas `960x480`, 16 px cells, glyphs drawn with `fillText` in a monospace font: `#` wall, `.` floor, `@` player, `>` stairs, `!` potion, `/` sword, `[` armor, `?` scroll, monsters by letter.
- RNG: `mulberry32` over a 32-bit FNV-1a hash of a string. Floor `f` of seed `s` is generated only from `rng(hash(s + '#' + f))`, and combat has no randomness, so the same seed plus the same keys always replays the same run. R and `#newrun` roll a fresh random 6-digit seed (the only `Math.random` use) and write it into `#seed` and `#hud`; Enter in `#seed`, and the load, use the seed typed there, or roll one if it is blank.
- Generation `gen(seed, floor)` (pure; returns `{ map, rooms, start, stairs, monsters, items }`): rooms of width 5–11 and height 4–7 placed at random, rejected if they overlap or touch an existing room (1-tile gap) or the border; up to 10 rooms, at least 60 tries, and it keeps trying until it has 2 rooms. Each room after the first joins the previous room's centre with an L-shaped tunnel, horizontal-first or vertical-first by a coin flip. Player starts at room 0's centre, stairs at the last room's centre.
- Monsters: `3 + floor` per floor (cap 12), never in room 0, on distinct free floor cells. Types `rat r` (hp 4, atk 2, def 0), `goblin g` (8, 3, 1), `orc o` (14, 5, 2), `troll T` (24, 7, 3). With `top = min(3, floor(floor / 2))`, each monster's type is `top` or `max(0, top - 1)` by coin flip; it gets `+ (floor - 1)` hp and `+ floor((floor - 1) / 3)` atk.
- Items per floor, on distinct free floor cells away from start, stairs and monsters: one potion always, a second potion, a scroll, a sword and an armor each with chance 0.5 / 0.5 / 0.3 / 0.3.
- Player starts each run at hp 25 / max 25, atk 5, def 1, 0 potions, 0 scrolls, floor 1; stats and inventory carry to the next floor.
- FOV `fov(map, from)`: a cell within Euclidean distance 8 is visible when the straight line (Bresenham) from the player to it crosses no wall before reaching it; walls themselves can be visible. Visible cells are added to the floor's `seen` set. Recomputed after every player move and on each new floor.
- Turn: arrows move 4-way; moving into a wall does nothing and takes no turn; into a monster attacks it; onto a free cell moves there. Damage is `max(1, atk - def)`. Walking onto an item picks it up: sword `+2 atk`, armor `+1 def` at once; potion and scroll go to the inventory. Walking onto the stairs goes to floor+1 at once (no monster turn). Space or Period waits a turn.
- Potion (Q or `#potion`): heals 10, capped at max hp, uses a turn; at full hp it does nothing and logs why. Scroll (F or `#scroll`): hits the nearest visible monster (Euclidean, ties by list order) for 10 damage, uses a turn; with no visible monster it is kept and logs why.
- Monster turn: each live monster on a visible cell (the player sees it, so it sees the player) attacks if orthogonally adjacent, otherwise steps to the free neighbour (not wall, monster or player) that most lowers Manhattan distance, only if it lowers it. Unseen monsters stay put.
- Log: every hit, kill, pickup, item use, floor change and death adds a line; `#log` shows the last 5, newest last.
- Death: hp ≤ 0 ends the run; game keys except R do nothing; the canvas shows a death banner and `#status` says `You died on floor N.` plus how to start again. At any time (alive or dead), R and `#newrun` start a new run from a freshly rolled seed; Enter in `#seed` starts a new run from the seed typed there (rolled if blank).
- `#hud` shows floor, hp/max, atk, def and seed; `#potion` / `#scroll` show their counts and are `disabled` when the count is 0 or the player is dead.
- Keys typed into `#seed` don't move the player. Ctrl/Alt/Meta combos are ignored. `preventDefault` only on arrows and Space. Letter keys also accept `e.key` (`q`, `f`, `r`) like Boxpush.
- No points score, so no saved best (like Crossline, Minefield).

**Never:** a frame loop, timers or animation; audio, images or external assets; mouse/touch movement on the map; diagonal moves; XP or levelling; saved games or a saved best; a victory floor; the name, glyphs-as-branding or levels of any existing roguelike.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Same seed | `gen('abc', 3)` twice; and two runs fed the same keys | identical maps, rooms, spawns; identical run state | No error expected |
| Different seed | `gen('abc', 1)` vs `gen('abd', 1)` | maps differ | No error expected |
| Connected | many seeds × floors 1–8 | every floor cell, the stairs, every monster and item reachable from start; border all wall | No error expected |
| Wall bump | arrow into wall | no move, no monster turn, no log | No error expected |
| Attack | arrow into monster | monster hp −max(1, atk−def); kill removes it and logs | No error expected |
| Chase | visible monster 3 tiles away, player waits | monster 1 tile closer; unseen monster doesn't move | No error expected |
| Monster hit | adjacent visible monster | player hp −max(1, m.atk−def) | No error expected |
| FOV | wall between player and cell; cell at distance > 8 | not visible; visible cells added to `seen`, which persists | No error expected |
| Items | step on sword / armor / potion / scroll | atk+2 / def+1 / potions+1 / scrolls+1, item removed, logged | No error expected |
| Potion | Q with potion, hp < max; Q at full hp | heal 10 capped, count−1; full hp: count kept, no turn | No error expected |
| Scroll | F with visible monster; F with none | nearest visible monster −10; none: kept, no turn | No error expected |
| Stairs | step on `>` | floor+1, new map from seed, stats kept, log line | No error expected |
| Death | hp reaches 0 | banner, `#status` "You died on floor N.", arrows/Q/F ignored, R starts new run | No error expected |
| Log | 7 messages | `#log` shows last 5, newest last | No error expected |
| Seed field | typing in `#seed`; Enter there; blank seed | no move; new run with that seed; random 6-digit seed shown | No error expected |

</intent-contract>

## Code Map

- `boxpush.html` -- closest model: turn-based canvas game, no `step`/rAF, `onKey` with `e.code` plus `e.key` letter fallback (`boxpush.html:150-163`), one document `click` listener (`:226-235`), `setText()` that skips unchanged values (`:171`), forced-colours and `:focus-visible` CSS (`:27-32`), `#status` with `aria-live` and reserved height (`:42`).
- `tests/harness.mjs` -- `load(file, globals)` runs the single bare script in `node:vm`; pass a `document` stub through `globals`; read state with `run('expr')` (top-level `let` isn't on the vm global); arrays cross the boundary better as `JSON.stringify`.
- `tests/test-boxpush.mjs:1-70` -- pattern to copy: markup asserts on the HTML source, banned strings (`requestAnimationFrame`, `setTimeout`, `setInterval`, `src=`, `href=`, audio, emoji), a `makeDoc()` stub that asserts every looked-up id exists in the markup and records canvas calls, `key(code, o)` helper giving `e.key`.
- `CLAUDE.md` -- game count (sixteen → seventeen), the alphabetical game list, the test-file list and test command, "games without a points score" list, the turn-based-canvas sentence (add Deepdelve beside Boxpush). Alphabetical place: after Crossline, before Driftrock.
- `README.md` -- game table (row after Crossline), play links line 26, clone list line 28, a `### Deepdelve controls` section after Crossline's, test command line 248, the turn-based note at line 264.
- `docs/CODEBASE_MAP.md` -- system overview count/sentence (line 15), diagram nodes (~line 20, 39), directory tree (~125, 143, 163), a `### deepdelve.html` module section after crossline's (~246), tests section heading list and a test-deepdelve paragraph (~471-485), conventions (~601-607), gotchas, navigation, test command (~663).
- `.github/workflows/test.yml` -- globs `tests/test-*.mjs`; no change needed.

## Tasks & Acceptance

**Execution:**
- `deepdelve.html` -- create the game per the contract: markup (`h1`, `#seed` input with a label, `#newrun`, `#hud`, `canvas#board` 960x480 with `role="img"` and an `aria-label`, `#potion`, `#scroll`, `#log`, `#status` `aria-live="polite"`, `#hint`), pure helpers `hash`, `mulberry32`, `gen`, `fov`, then the shell (`reset`, `act`/move, `monstersTurn`, `log`, `onKey`, `render`) -- the game.
- `tests/test-deepdelve.mjs` -- markup and banned-string checks; one test per I/O matrix row; a sweep over 200 seeds × floors 1–8 for size, border walls, ≥2 rooms, connectivity, distinct spawns off start/stairs, monster count and type tiers; recorded `fillText` glyphs for visible `@` and the death banner -- proves the rules.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- add Deepdelve in alphabetical order everywhere games are listed (see Code Map), with a controls section and a module section -- keep the listings complete.

**Acceptance Criteria:**
- Given the page opens with a blank seed, when it loads, then a 6-digit seed shows in `#seed` and `#hud`, `@` is drawn at room 0's centre, and only cells in its FOV and none outside it are drawn bright.
- Given a cell seen earlier and now out of view, when the canvas is drawn, then it is drawn dim and no monster is drawn on it.
- Given floor N, when the player dies, then the canvas shows a death banner and `#status` reads `You died on floor N.` with how to restart.
- Given the full suite, when `for f in tests/test-*.mjs; do node "$f" || exit 1; done` runs, then all 17 suites pass.

## Spec Change Log

- User decisions after review pass 3 (not review findings; the contract above was amended to match):
  - **Fresh dungeon on new run:** R and `#newrun` now roll a new seed. Previously they replayed the seed in the field. Enter in `#seed` still starts from the typed seed.
  - **Balance, "both, mild":** hero starts at 25 hp (was 20) and 5 atk (was 4); goblin atk 3 (was 4), orc atk 5 (was 6), troll atk 7 (was 8). Hp, defense, per-floor growth, items and generation are unchanged.
  - **Basis:** a naive bot over 200 seeds (fights blockers, drinks at 40% hp, reads a scroll at 60% hp, walks to items, then to the stairs). Median death floor 4 → 6, p10 4 → 4, p90 6 → 7; died on floor 2 or less 1% → 0%. This is a rough measure, not a playtest.
  - **Known gap:** a floor-6 troll (29 hp, 8 atk, 3 def) still kills a stock hero (25 hp, 5 atk, 1 def) in about 4 hits, and the hero needs about 15. The bot's median death is on floor 6; which monster ends those runs was not measured.


## Review Triage Log

### 2026-12-04 — Review pass
- verdicts: 28 findings — high 0, medium 7, low 17, false 2, maybe-false 2
- findings:
  - `[medium]` `[patch]` (blind) Enter in `#seed` leaves focus in the input, so game keys are swallowed after starting a seeded run — fixed: `e.target.blur?.()` after the reset; test checks blur is called and the next arrow moves.
  - `[maybe-false]` `[defer]` (blind) Space on a mouse-focused button may wait a turn and also click it — keydown preventDefault usually cancels Space activation; needs a real-browser check (deferred, medium unverified).
  - `[low]` `[reject]` (blind) R / New run reuse the seed in the field, so a fresh random dungeon needs the field cleared — the contract explicitly makes R, New run and Enter start from the `#seed` value; changing it means editing this build's spec. Left to the user.
  - `[low]` `[patch]` (blind) nothing pins what a given seed builds — fixed: golden `rooms`, `start`, `stairs`, monster and item cells for `gen('abc', 1)`.
  - `[low]` `[patch]` (blind) sweep stops at floor 8, so the 12-monster cap is unchecked; `take()` has no empty guard — fixed the test (floors 9 and 15 give 12 monsters with scaled stats); the empty `take()` case is unreachable with the room sizes (see the edge-case row), so no guard.
  - `[medium]` `[reject]` (blind) difficulty likely walls around floor 3–4 (floor-4 orc 17 hp / 7 atk vs hero 20 hp / 4 atk, no regen) — real balance risk, but every number is fixed in the contract, so the fix edits this build's spec. Left to the user as residual risk.
  - `[low]` `[defer]` (blind) codebase map header (`total_files: 58`, `last_mapped`) is stale — agent-context doc; deferred to a cartographer refresh.
  - `[low]` `[defer]` (blind) codebase map `setText()` convention sentence omits Deepdelve's DOM writes — agent-context doc; deferred with the map drift.
  - `[medium]` `[patch]` (blind) `#log` is silent for screen readers, so hits and HP loss go unannounced — fixed: `role="log" aria-live="polite"` on `#log`, markup test updated.
  - `[low]` `[reject]` (blind) no movement on phones while the README row says "mouse / touch for the buttons" — same wording as Boxpush's row and true (only the buttons take touch); the contract forbids pointer movement.
  - `[low]` `[reject]` (blind) Bresenham FOV sees through diagonal-only wall cracks — rare (tunnel/room corner meetings) and standard for simple raycasting; the fix adds a branch to the FOV loop.
  - `[low]` `[patch]` (blind) monster-turn edge cases untested (early death exit, monster over an item) — fixed with the verification-gap rows below (two-goblin death, glyph checks).
  - `[low]` `[defer]` (blind) spec unreviewed and the map's spec tree line says "no review pass yet" — this pass is the review; the stale map line is deferred with the map drift.
  - `[low]` `[reject]` (blind) Q / F with nothing to use log a line each press and can flood the log — rare (buttons are disabled at 0, only held keys trigger it), and the "logs why" lines are contracted.
  - `[low]` `[reject]` (edge) FOV leaks through diagonal wall corners — same as the blind row; rejected for the same reason.
  - `[medium]` `[patch]` (edge) Enter in Seed leaves focus in the input — grouped with the blind focus row; same fix.
  - `[low]` `[reject]` (edge) Enter confirming an IME composition in Seed starts a run — seeds are short ASCII in practice; adding an `isComposing` guard for a case nobody is likely to meet.
  - `[maybe-false]` `[defer]` (edge) Space on a focused button double-acts — grouped with the blind row; deferred.
  - `[false]` `[reject]` (edge) `take()` with no matching cell splices the wrong cell — rooms are at least 5x4 and at most 12 monsters plus 5 items, so room 0's exclusion always leaves free cells; the reviewer also noted it is unreachable.
  - `[medium]` `[patch]` (verification-gap) the stairs "no monster turn" test cannot see a monster turn — fixed: seed `s11` floor 2 has a monster in view of start; after descending the monsters equal `gen` and hp is unchanged; the named mutation fails it.
  - `[low]` `[patch]` (verification-gap) the `if (dead()) return` exit in `monstersTurn` is untested — fixed: `#g@g#` at hp 3 logs exactly one hit and one death line.
  - `[medium]` `[patch]` (verification-gap) no test checks `>`, item or monster glyphs are drawn — fixed: lit `>`, `[` and `r` drawn at their cells in their `COL` colours; deleting each render line fails.
  - `[low]` `[patch]` (verification-gap) the 12-monster cap is never reached — fixed with the blind sweep row (floors 9 and 15).
  - `[low]` `[patch]` (verification-gap) the HUD `Math.max(0, hp)` floor is untested — fixed: overkill death from hp 1 still shows `HP 0/20`.
  - `[medium]` `[patch]` (intent) seed-field focus flow after Enter — grouped with the blind focus row; same fix.
  - `[low]` `[reject]` (intent) greedy chase stalls on generated maps are untested — the intent allows greedy steps, and the contract defines the step rule that is tested.
  - `[false]` `[reject]` (intent) the inventory UI may mean a richer panel — the stretch asks for an inventory UI and one exists (Potion and Scroll buttons with counts, disabled at 0); sword and armor are applied on pickup per the contract.
  - `[low]` `[reject]` (intent) rendering is checked only through recorded canvas calls, not pixels — same as every canvas game here; the repo has no browser tests.

### 2026-12-04 — Review pass (follow-up pass 2)
- verdicts: 37 findings — high 0, medium 4, low 30, false 1, maybe-false 2
- findings:
  - `[maybe-false]` `[defer]` carried: (blind) Space on a focused New run button may also activate it (Firefox may fire the click on keyup) — same claim as pass 1's Space-on-a-focused-button row; still needs a real-browser check.
  - `[medium]` `[reject]` carried: (blind) difficulty cliff, now measured with two bots (median death on floor 4) — pass 1 rejected the same claim: every number is in the contract, so a fix edits this build's spec. Left to the user.
  - `[low]` `[reject]` carried: (blind) New run replays the same dungeon because the seed stays in `#seed` — the contract says R, New run and Enter start from the `#seed` value.
  - `[low]` `[reject]` (blind) the same-keys replay test's 400 random keys never fight, pick up or descend — `Math.random` is pinned to one use by a source assertion, `gen` by the golden seed, and combat is pure arithmetic tested row by row; a pathing bot in the test is more than a direct correction.
  - `[low]` `[reject]` (blind) NumLock-off numpad arrows do nothing and `DIRS` doubles as the monster step order — Boxpush looks keys up by `e.code` the same way and CLAUDE.md puts `onKey` on `e.code`; aliases would need `DIRS` split in two.
  - `[low]` `[reject]` (blind) lit floor and remembered floor colours are close (1.5:1) — cosmetic; the lit/dim split is by colour and the pass 1 screenshot read fine; no stated contrast requirement for floor dots.
  - `[low]` `[reject]` carried: (blind) phones are unplayable and the README says "touch for the buttons" — same as the pass 1 row; the wording matches Boxpush's and is true, and the contract forbids pointer movement.
  - `[low]` `[reject]` (blind) duplicate announcements on death and descent from `#log` and `#status`, and a static canvas `aria-label` — a repeated line on two events is not a defect worth a second live-region design; the map is canvas-only in every canvas game here.
  - `[low]` `[defer]` carried: (blind) stale map header, spec-tree line and `setText()` sentence — pass 1 deferred the same claims; the fix edits an agent-context doc.
  - `[low]` `[reject]` (blind) no in-game legend or monster HP — not in the intent; a feature addition.
  - `[low]` `[reject]` (blind) no saved deepest floor — the contract's Never list excludes a saved best.
  - `[low]` `[reject]` (blind) `isKey` accepts `e.code` or `e.key`, so a Dvorak `p` (code `KeyR`) restarts the run — the contract says letter keys accept `e.key` like Boxpush, which has the same trade-off; the fix edits this build's spec.
  - `[low]` `[reject]` (blind) the `Math.random` count assertion is brittle, and no tests for Shift R, other click targets or a button target — the count enforces the contract's "only `Math.random` use"; the other cases are already handled by existing branches.
  - `[low]` `[reject]` (blind) no `?seed=` sharing — a feature addition.
  - `[low]` `[patch]` (edge) a held Q or F repeats and spends every potion or scroll, each repeat giving monsters a turn — fixed: `else if (e.repeat) return;` before the Q and F branches; the test checks held F and Q change nothing, a held arrow still moves, and fresh presses work.
  - `[low]` `[reject]` (edge) Dvorak `p` restarts via `KeyR` — same as the blind row; contract.
  - `[low]` `[reject]` (edge) NumLock-off numpad arrows are not handled — same as the blind row; Boxpush convention.
  - `[maybe-false]` `[defer]` (edge) rewriting `#log`'s text each turn may make screen readers re-read old lines — depends on the screen reader; settle by playing with NVDA or VoiceOver (deferred, medium unverified).
  - `[low]` `[defer]` carried: (edge) the map's spec-tree line still says in-progress, no review pass — same claim as the pass 1 map-drift row.
  - `[low]` `[defer]` carried: (edge) the map's `setText()` sentence omits Deepdelve — same claim as the pass 1 map-drift row.
  - `[low]` `[defer]` (edge) the map's gotcha omits `manhattan` and `monstersTurn` from the names the tests read — agent-context doc; deferred with the map drift.
  - `[false]` `[reject]` (edge) wall bumps, empty-item keys and stairs skip the monster turn, against the Approach — the contract states each of these takes no monster turn; the Approach sentence is a summary of the normal case.
  - `[low]` `[reject]` (edge) the player's Bresenham line and a monster's own line can differ (about 1.3% of pairs) — the contract defines monster sight as the player's FOV; the fix edits this build's spec.
  - `[medium]` `[patch]` (verification-gap) no test follows a plain step onto a free cell with a monster turn (mutant survives) — fixed: `#@...g...#`, ArrowRight, the goblin ends one tile closer.
  - `[low]` `[patch]` (verification-gap) a monster stepping into a wall is not caught (mutant survives) — fixed: the goblin at `#.g.#` under a wall ends on `2*W+1`.
  - `[low]` `[patch]` (verification-gap) reading a scroll is not shown to use a turn (mutant survives) — fixed: after F the troll and orc each step closer.
  - `[low]` `[patch]` (verification-gap) the scroll's nearest rule is Euclidean but nothing tells it from Manhattan (mutant survives) — fixed: a monster at (+2,+2) is hit rather than one at (+3,0).
  - `[medium]` `[patch]` (verification-gap) the New run button while dead is untested (mutant survives) — fixed: click `newrun` at hp -1, floor 3 gives floor 1, hp 20; the misleading "alive or dead" comment now says "while alive".
  - `[low]` `[patch]` (verification-gap) Enter in `#seed` while dead is untested (mutant survives) — fixed: a dead hero, seed `fresh`, Enter starts a new run on that seed.
  - `[low]` `[patch]` (verification-gap) the `e.key === '.'` wait fallback is never exercised alone — filed as defer, but the fix is one assertion on a change this story made; fixed: `{ code: 'Slash', key: '.' }` waits.
  - `[low]` `[reject]` carried: (intent) the intent's expectations live in a real browser (focus, default actions, pixels, announcements) but the tests use stubs — same claim as the pass 1 canvas-calls row; the repo has no browser tests.
  - `[low]` `[reject]` (intent) the golden seed pins an RNG draw order the intent leaves open — deliberate, from pass 1: the README promises a shared seed replays a dungeon.
  - `[low]` `[reject]` (intent) tests click disabled buttons through the stub, which a browser would never dispatch — the handler's own `dead()` guard is what is tested; harmless.
  - `[low]` `[reject]` (intent) items may land in room 0 or next to the start — the contract says distinct cells away from start, stairs and monsters, and the sweep checks exactly that.
  - `[low]` `[defer]` carried: (intent) docs inside the diff are stale (spec-tree line, header counts) — same as the map-drift rows.
  - `[low]` `[reject]` (intent) a killing player blow is one merged log line while a monster's lethal hit is two — each event adds the lines the contract lists; no wrong output.
  - `[medium]` `[reject]` carried: (intent) balance has no test or play session, and the fixed numbers likely wall around floor 3–4 — same as the difficulty row above.

### 2026-12-04 — Review pass (follow-up pass 3)
- verdicts: 63 findings — high 0, medium 6, low 47, false 6, maybe-false 4
- note: duplicate findings from different layers keep their own rows and share the route of their group partner (rows 31/56, 32/49, 33/50, 24/35/48/55, 37/63, 47/57, 51/52).
- findings:
  - `[low]` `[patch]` (blind) README FOV "up to 8 tiles in straight lines" overstates diagonal reach — sight is a radius-8 circle; the blind's probe saw (+5,+5) at 7.07 and not (+6,+6) at 8.49 — fixed: clause reworded to "every tile within a radius of 8 that has a clear line of sight".
  - `[low]` `[reject]` (blind) carried: touch wording and no limits line for the buttons — pass 2 row: the wording matches Boxpush's and is true (only the buttons take touch), and the contract forbids pointer movement on the map.
  - `[false]` `[reject]` (blind) Deepdelve's README Play link 404s until merge — the link follows the Pages pattern of every game and resolves once main deploys; the change itself is not wrong.
  - `[low]` `[reject]` (blind) held Q and F being ignored is not in the README — a documentation detail; each control row is correct for a press.
  - `[low]` `[reject]` (blind) New run drops the current run with no confirm, and the README doesn't say the run is lost — the contract says R, New run and Enter start a new run at any time and specifies no confirm; the README row says it starts a new run.
  - `[low]` `[reject]` (blind) carried: Dvorak 'p' (code KeyR) restarts the run — pass 2 row: the contract says letter keys accept e.key like Boxpush, which has the same trade-off.
  - `[low]` `[reject]` (blind) README gives no caveat that a generator or balance change alters old seeds — the golden-seed test and the spec's residual risks already record it; a README caveat is not a defect fix.
  - `[false]` `[reject]` (blind) spec `status: in-review` and `review_loop_iteration: 0` while two passes are logged — status is this run's own state, set to done at finalize; review_loop_iteration counts bad_spec loopbacks, and none has happened.
  - `[low]` `[reject]` (blind) spec deferred item 1 says Space or Enter may double-act — Enter is not a game key on a focused button (onKey handles Enter only inside #seed), so the claim overstates; the fix edits this build's spec, so it is rejected and noted in residual risks.
  - `[low]` `[reject]` (blind) spec says R, New run and Enter restart "at any time", but R typed in #seed is text — the fix would edit the spec; the code follows the contract's rule that keys typed in #seed are text (see row 54).
  - `[low]` `[reject]` (blind) carried: spec says items only away from start, but items can land in room 0 — pass 2 row.
  - `[low]` `[reject]` (blind) spec Code Map line references point at Boxpush lines — planning-time pointers; the fix edits the spec.
  - `[false]` `[reject]` (blind) spec Spec Change Log is empty although behaviour changed — the log records bad_spec loopbacks only, and none happened; the later changes were code and test patches.
  - `[low]` `[reject]` (blind) Auto Run counts in passes 1–2 don't match the triage rows — record arithmetic; the fix edits the spec; this pass's counts are in its Auto Run Result, and the earlier summary counts are left as written and noted in residual risks.
  - `[false]` `[reject]` (blind) follow-up rule flips between passes — pass 2 was a follow-up pass, so the workflow rule applies: true only if a high is patched; pass 2 patched no high, so false was correct.
  - `[low]` `[reject]` (blind) browser checks are marked Optional though they are the only check for the seed blur, the live log and Space — the fix edits the spec's verification text; the checks stay listed as residual risk.
  - `[medium]` `[reject]` (blind) carried: the difficulty cliff, now with troll numbers — pass 2 row: every number is in the contract, so a fix edits this build's spec; left to the user.
  - `[low]` `[reject]` (blind) "two naive bots died at a median of floor 4" cannot be re-run from the repo — the bot scripts were in scratch, not the repo; the fix edits the spec; noted in residual risks.
  - `[low]` `[reject]` (blind) carried: spec's "line of sight is symmetric enough" has no figure — pass 2 row: monster sight uses the player's FOV by contract; the asymmetry is about 1.3% of pairs.
  - `[low]` `[reject]` (blind) I/O matrix lacks no-potion and no-scroll rows — the matrix is the contract, so the fix edits it; the behaviour (log, no turn) is in the tests.
  - `[low]` `[patch]` (blind) `maxlength="24"` silently truncates a longer typed seed, which then builds a different dungeon — fixed: attribute removed; no test expected it.
  - `[low]` `[patch]` (blind) canvas aria-label reads "lowercase and capital letters monsters" and omits the item glyphs — fixed: "are" added and `! potion, ? scroll, / sword, [ armor` listed.
  - `[low]` `[reject]` (blind) monsters can step onto the stairs and hide the `>` — the contract's monster step excludes only walls, monsters and the player, so stairs are a free neighbour; changing it edits the contract.
  - `[low]` `[reject]` (blind) wait keys repeat while held, unlike Q and F — a held wait is like a held arrow walking; only item keys spend resources, and Q and F are guarded (pass 2); see row 24.
  - `[low]` `[defer]` (blind) carried: map header says 58 tracked files and last mapped 2026-12-03 — map drift in an agent-context doc.
  - `[low]` `[defer]` (blind) carried: map tree says the spec is in-progress with no review pass — map drift.
  - `[low]` `[defer]` (blind) the map's Accessibility row states that hits, pickups and damage are announced — not checked with a screen reader; new deferred item.
  - `[low]` `[defer]` (blind) carried: map setText() convention sentence omits Deepdelve's DOM writes — map drift.
  - `[low]` `[defer]` (blind) carried: map gotcha omits the test-read names manhattan and monstersTurn — map drift.
  - `[low]` `[reject]` (blind) carried: map gotcha should note devicePixelRatio blur on HiDPI — pass 2 row: the fixed 960x480 backing store is part of the layout row, judged not a defect.
  - `[low]` `[patch]` (blind) test comment "troll listed first" is wrong — setup lists the orc first; fixed: comment says the orc is listed first; assertion unchanged.
  - `[low]` `[patch]` (blind) test comment "floor 3 is the same whatever happened on floors 1-2" overstates — the test enters floor 3 on a fresh game; fixed: comment says what is checked; assertion unchanged.
  - `[low]` `[patch]` (blind) the "damage is at least 1" block expects hp 13 only because hp 14 carries over from the attack block — fixed: `hero.hp = 14` set in that block.
  - `[low]` `[patch]` (edge) NumLock-off numpad arrows (code Numpad8, key ArrowUp) do nothing and aren't prevented, because onKey looks up DIRS by e.code only — fixed: `DIRS[e.code] || DIRS[e.key]`, with a test that the numpad arrow moves the hero and is prevented. Boxpush has the same gap; it is outside this story.
  - `[low]` `[reject]` (edge) held Space or Period spend a monster turn on each repeat — same claim as row 24; design.
  - `[maybe-false]` `[defer]` (edge) carried: Space on a focused button may both wait and activate the button — pass 1 row; needs a browser check.
  - `[maybe-false]` `[defer]` (edge) carried: rewriting #log's whole text in a live region may re-announce older lines — pass 2 row; needs a screen reader check.
  - `[false]` `[reject]` (edge) carried: the Approach says every action gives monsters a turn, but wall bumps, full-HP potions, empty Q/F and stairs take none — the I/O matrix states those exceptions and governs; pass 2 row.
  - `[medium]` `[patch]` (verification-gap) arrows Up, Down and Left never moved the hero onto open floor in the tests, so a flipped ArrowDown vector passed — fixed: one open-floor step per arrow from a 3x3 room's centre, asserting -W, +W, -1 and +1. Pre-verified by the layer.
  - `[low]` `[patch]` (verification-gap) TYPES stats are not pinned, so a rat, orc or troll stat change passed — fixed: literal table assertion.
  - `[low]` `[patch]` (verification-gap) a monster left at exactly 0 hp is untested — fixed: a rat (4 hp) killed by 4 damage leaves no monsters; the log line is asserted.
  - `[low]` `[reject]` (verification-gap) the setText write-on-change guard is untested — the guard is in place and correct; a write counter in the stub is more than a direct correction; the claim rests only on a map sentence.
  - `[medium]` `[patch]` (verification-gap) cells first revealed during a walk are never checked as remembered — fixed: a cell first seen mid-walk is in seen, out of view and drawn dim; a remembered wall is drawn dim.
  - `[medium]` `[patch]` (verification-gap) a pickup step gets no monster turn in the tests — fixed: stepping onto a sword with a goblin three tiles along the row moves the goblin one tile closer.
  - `[low]` `[patch]` (verification-gap) the F key's e.key fallback is untested — fixed: KeyA with key `f` reads a scroll, mirroring the Q test.
  - `[medium]` `[patch]` (verification-gap) rendered walls are never asserted — fixed: a lit wall is drawn as `#` in COL['#']; a remembered wall is drawn in COL.dim.
  - `[low]` `[reject]` (verification-gap) item and tier rates are pinned only by the golden seed — a rate check needs a counting loop with tolerance, and the drift is balance-only; the golden pin already catches draw-order changes.
  - `[low]` `[reject]` (verification-gap) held Space and Period repeat turns — same claim as row 24; design.
  - `[low]` `[patch]` (verification-gap) the floor-3 comment overstates what the test checks — fixed: same as row 32.
  - `[low]` `[patch]` (verification-gap) the hp 13 expectation depends on the attack block's state — fixed: same as row 33.
  - `[low]` `[reject]` (verification-gap) carried: the replay test never reaches combat, pickup or stairs — pass 2 row: a pathing bot is more than a direct correction; combat determinism rests on the Math.random count and the pure arithmetic.
  - `[low]` `[reject]` (intent) carried: the replay row's 400 keys never reach combat — same as row 51.
  - `[low]` `[reject]` (intent) carried: items may land in room 0 — pass 2 row; the contract's "away from start" rule is met by the start cell rule and the sweep.
  - `[low]` `[reject]` (intent) R typed in the Seed field does nothing; the other reading would restart the run mid-typing, so a seed containing r could not be typed — the contract's "keys typed into #seed don't move the player" and the need to type seeds select the text reading; not an intent gap.
  - `[low]` `[reject]` (intent) held Space and Period repeat — same claim as row 24; design.
  - `[low]` `[patch]` (intent) the scroll-tie test's comment names the troll first — same defect as row 31; the orc is listed first.
  - `[low]` `[reject]` (intent) item chances are not asserted directly — same claim as row 47.
  - `[medium]` `[reject]` (intent) carried: balance — no play test and numbers are fixed; pass 2 row.
  - `[false]` `[reject]` (intent) focus stays in #seed after Enter, so game keys stay swallowed — blur() removes focus from the field in every browser, and the next keydown targets the page; the test checks the call, and the DOM behaviour is standard.
  - `[maybe-false]` `[defer]` (intent) carried: Space on a focused button — pass 1 row.
  - `[low]` `[reject]` (intent) carried: disabled buttons are clicked through the stub — pass 2 row; the handler's dead() guard is what is tested.
  - `[low]` `[reject]` (intent) carried: the death banner and dimming are checked as recorded canvas calls, not pixels — pass 1 row; the repo has no browser tests.
  - `[maybe-false]` `[defer]` (intent) carried: #log live-region re-reads — same as row 37.

## Design Notes

Seeding per floor (not one stream for the whole run) keeps floor 3 identical no matter how many turns floors 1–2 took; deterministic damage means the seed plus the key sequence fully replays a run, and tests need no RNG stubs. Monster vision reuses the player's FOV (line of sight is symmetric enough on this grid), so no per-monster ray casting.

```js
function mulberry32(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }
```

## Verification

**Commands:**
- `node tests/test-deepdelve.mjs` -- expected: exits 0.
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: all 17 suites pass.

**Manual checks (if no CLI):**
- Optional: open `deepdelve.html` in a headless browser screenshot and check the map, dim explored tiles, HUD and log render legibly.

## Auto Run Result

- **Summary:** Built Deepdelve as `deepdelve.html`: a turn-based canvas dungeon crawler on a 60x30 map (960x480, 16 px glyphs). Each floor is generated from `seed + '#' + floor` (mulberry32 over FNV-1a), with up to 10 non-touching rooms joined by L-shaped tunnels. Field of view is Bresenham line of sight to radius 8, and remembered tiles are drawn dim. Combat is bump-to-attack with fixed `max(1, atk - def)` damage, so a seed plus the same keys replays the run. Monsters chase with a greedy 4-way step while in view. The game has potions and scrolls in an inventory (Q / F or the buttons), with the scroll hitting the nearest visible monster for 10. Swords and armor apply on pickup. Stairs lead to floors with more and tougher monsters. It also has a 5-line log, a death banner with the floor reached, and a seed field.
- **Files changed (whole change):**
  - `deepdelve.html` -- the game. Review pass: blur `#seed` after Enter; `#log` is `role="log" aria-live="polite"`.
  - `tests/test-deepdelve.mjs` -- markup, every I/O matrix row, a 200-seed x 8-floor generation sweep, whole-run replay and drawn glyphs. Review pass: golden seed, 12-monster cap, stairs without a monster turn, two-monster death, lit glyphs, overkill HUD and seed blur.
  - `README.md` -- game table, play links, clone list, controls section, test command and turn-based note.
  - `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- game count, lists, test command, turn-based canvas note and Deepdelve module section.
  - `_bmad-output/implementation-artifacts/spec-deepdelve-roguelike.md` -- this spec.
- **Review findings, pass 1:** 28 findings: 0 high, 7 medium, 17 low, 2 false, 2 maybe-false.
  - Patched: 8 entries (4 medium: seed focus, live log, stairs test, glyph test; 4 low: golden seed, monster cap, death-loop exit, HUD floor).
  - Deferred: 2 (Space on a focused button, medium unverified; codebase map drift, low).
  - Rejected: 12, with reasons in the triage log. Two of them are decisions for the user, because fixing them means changing the contract: R and New run reuse the seed in the field, and the difficulty likely walls around floor 3–4.
- **Follow-up review recommended:** true. Two or more mediums were patched on a first pass. The specific unverified risk is that the patched seed-field blur, the live `#log` announcements and Space on a focused button have never been run in a real browser.
- **Verification:**
  - `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 17 suites pass after the patches (run by me).
  - The implementer took one headless Firefox screenshot of the opening screen. Nobody played the game end to end in a browser.
- **Residual risks:** balance has not been tested by play. The golden-seed checks lock in the current generation, so any intended generation change must update them. The working tree has an untracked `.idea/` from before the run, which was left alone.

### Follow-up pass 2 (2026-12-04)

- **Review findings:** 37 findings: 0 high, 4 medium, 30 low, 1 false, 2 maybe-false.
  - Patched: 8 entries (2 medium: the free-cell step followed by a monster turn, New run while dead; 6 low). The only game change is one line: `deepdelve.html` ignores a held Q or F (`e.repeat`). The other seven are test additions in `tests/test-deepdelve.mjs`, each shown to fail on the mutant named in the review (monster turn after a step, monster stepping into a wall, scroll using a turn, Euclidean nearest, New run while dead, Enter in `#seed` while dead, the `.` wait fallback).
  - Deferred: 2 new items (live-region rewrite of `#log`, medium unverified; map gotcha names, low). Four rows are carried deferrals from pass 1 (Space on a focused button, map drift).
  - Rejected: the rest, with reasons in the triage log. Rows carried from pass 1 keep their verdicts. The two decisions left to the user are unchanged: New run reuses the seed in the field, and the difficulty likely walls around floor 3–4 (two naive bots died at a median of floor 4).
- **Follow-up review recommended:** false. This pass patched no high, so the work has converged.
- **Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 17 suites pass after the patches (run by me).
- **Residual risks:** the seed-field blur, the live `#log` region and Space on a focused button have never been run in a real browser or with a screen reader; balance has not been tested by play.

### Follow-up pass 3 (2026-12-04)

- **Summary:** Pass 3 fixed one real defect (NumLock-off numpad arrows did nothing), stopped `#seed` from silently truncating long seeds, fixed the canvas label's grammar and item glyphs, and closed the test gaps the reviewers found by mutation: each arrow on open floor, the stat table, a kill at exactly 0 hp, cells first revealed during a walk, a pickup's monster turn, the F key on other layouts, and walls in the render. Two test comments were wrong or overstated; they now say what the tests check.
- **Files changed (whole change since baseline):**
  - `deepdelve.html` -- numpad arrow fallback in `onKey`; `maxlength` removed from `#seed`; canvas `aria-label` corrected.
  - `tests/test-deepdelve.mjs` -- the new checks above; two comments corrected; one hp setup made explicit.
  - `README.md` -- the FOV sentence now names a radius-8 circle with a clear line of sight.
  - `_bmad-output/implementation-artifacts/spec-deepdelve-roguelike.md` -- this spec.
- **Review findings, pass 3:** 63 rows: 0 high, 6 medium, 47 low, 6 false, 4 maybe-false.
  - Patched: 17 rows in 14 fixes (three pairs of duplicate findings share a fix).
  - Deferred: 9 rows, one new (the map's Accessibility row) and eight carried from earlier passes; no carried item was re-deferred.
  - Rejected: 37 rows, with reasons in the triage log. Two calls are mine and easy to reverse: held wait keys repeat, as held arrows do (rows 24, 35, 48, 55); and R typed into the Seed field is text, not a restart (row 54).
- **Follow-up review recommended:** false. On a follow-up pass the workflow recommends another review only when a high is patched, and this pass patched none.
- **Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 17 suites pass after the patches (run by me). No browser or screen-reader check was run.
- **Residual risks:**
  - Still unverified in a real browser or with a screen reader: focus after Enter in the Seed field, Space on a focused button, live-log announcements, and the numpad fallback on real hardware.
  - Balance has not been tested by play. The difficulty cliff is the contract's own numbers.
  - Record slips left as written, because a spec edit is not a patch here: deferred item 1 says Enter may double-act, but only Space does (row 9); the bot figures can't be re-run from the repo (row 18); the pass 1 summary counts don't match its triage rows (row 14).
  - Boxpush has the same numpad-arrow gap. It is a separate game and was not changed.

### After pass 3: changes on the user's answers (2026-12-04)

- **Not a review pass.** These two changes came from the user's answers to questions after the review finished. They were not run through review, and they are recorded in the Spec Change Log.
- **Fresh seed on new run:** R and `#newrun` roll a new 6-digit seed and write it into `#seed`. Enter in `#seed` starts from the typed seed, or rolls if blank. Files: `deepdelve.html` (`roll()`, `reset(fresh)`), `tests/test-deepdelve.mjs`, `README.md` (two rows), `docs/CODEBASE_MAP.md` (Deepdelve sections).
- **Balance, "both, mild":** hero 25 hp / 5 atk / 1 def (was 20 / 4 / 1); goblin atk 3, orc atk 5, troll atk 7 (were 4, 6, 8). Hp, defence, per-floor growth, items and `gen` unchanged. Tests re-derived by hand from these numbers, and the README start line changed to match.
- **Basis:** a naive bot over 200 seeds, run from a scratch script outside the repo. Median death floor 4 → 6, p10 4 → 4, p90 6 → 7, no early deaths. This is a rough measure, not a playtest.
- **Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- all 17 suites pass after these changes (run by me).
- **Still open:** the floor-6 troll remains a hard fight for a stock hero; no one has played the new balance.
