---
title: 'Deepdelve: original turn-based dungeon crawler'
type: 'feature'
created: '2026-12-04'
status: 'done'
baseline_revision: 'e08fee5ab963754f0292a0dd28fc295a0c055a2e'
review_loop_iteration: 0
followup_review_recommended: true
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
---

<intent-contract>

## Intent

**Problem:** The repo has no dungeon crawler. The user wants a tiny turn-based roguelike in one HTML file on a 60x30 tile grid: rooms + L-shaped corridors, raycast field of view (radius 8) with explored tiles dimmed, a player with HP / attack / defense who bump-attacks, monsters that chase when they see the player, potion / sword / armor items, stairs to harder floors, a 5-line message log, a death screen with the floor reached, and a seedable RNG that reproduces the dungeon. Stretch: inventory UI and a ranged scroll attack.

**Approach:** Add `deepdelve.html` (original name "Deepdelve") as a turn-based canvas game like `boxpush.html`: each player action resolves the player's turn, then the monsters' turn, then calls `render()`; no `step(dt)` or rAF loop. Floors are generated from a seed string, so the same seed gives the same floors. Both stretch goals are in: potions and scrolls are held in an inventory shown as two buttons. Add `tests/test-deepdelve.mjs` through `tests/harness.mjs`.

## Boundaries & Constraints

**Always:**
- One self-contained HTML file, vanilla JS, inline CSS, exactly one bare `<script>`; top-level `let` state; `reset()` starts a new run from the seed in `#seed`; `onKey(e)` via `document.addEventListener('keydown', …)`; one document `click` listener for the buttons (ids `newrun`, `potion`, `scroll`); a read-only `render()`.
- Map `W=60` x `H=30` tiles, cells indexed `y*W+x`, every border cell a wall. Canvas `960x480`, 16 px cells, glyphs drawn with `fillText` in a monospace font: `#` wall, `.` floor, `@` player, `>` stairs, `!` potion, `/` sword, `[` armor, `?` scroll, monsters by letter.
- RNG: `mulberry32` over a 32-bit FNV-1a hash of a string. Floor `f` of seed `s` is generated only from `rng(hash(s + '#' + f))`, and combat has no randomness, so the same seed plus the same keys always replays the same run. A blank `#seed` gets a random 6-digit seed (the only `Math.random` use), which is written back into `#seed` and shown in `#hud`.
- Generation `gen(seed, floor)` (pure; returns `{ map, rooms, start, stairs, monsters, items }`): rooms of width 5–11 and height 4–7 placed at random, rejected if they overlap or touch an existing room (1-tile gap) or the border; up to 10 rooms, at least 60 tries, and it keeps trying until it has 2 rooms. Each room after the first joins the previous room's centre with an L-shaped tunnel, horizontal-first or vertical-first by a coin flip. Player starts at room 0's centre, stairs at the last room's centre.
- Monsters: `3 + floor` per floor (cap 12), never in room 0, on distinct free floor cells. Types `rat r` (hp 4, atk 2, def 0), `goblin g` (8, 4, 1), `orc o` (14, 6, 2), `troll T` (24, 8, 3). With `top = min(3, floor(floor / 2))`, each monster's type is `top` or `max(0, top - 1)` by coin flip; it gets `+ (floor - 1)` hp and `+ floor((floor - 1) / 3)` atk.
- Items per floor, on distinct free floor cells away from start, stairs and monsters: one potion always, a second potion, a scroll, a sword and an armor each with chance 0.5 / 0.5 / 0.3 / 0.3.
- Player starts each run at hp 20 / max 20, atk 4, def 1, 0 potions, 0 scrolls, floor 1; stats and inventory carry to the next floor.
- FOV `fov(map, from)`: a cell within Euclidean distance 8 is visible when the straight line (Bresenham) from the player to it crosses no wall before reaching it; walls themselves can be visible. Visible cells are added to the floor's `seen` set. Recomputed after every player move and on each new floor.
- Turn: arrows move 4-way; moving into a wall does nothing and takes no turn; into a monster attacks it; onto a free cell moves there. Damage is `max(1, atk - def)`. Walking onto an item picks it up: sword `+2 atk`, armor `+1 def` at once; potion and scroll go to the inventory. Walking onto the stairs goes to floor+1 at once (no monster turn). Space or Period waits a turn.
- Potion (Q or `#potion`): heals 10, capped at max hp, uses a turn; at full hp it does nothing and logs why. Scroll (F or `#scroll`): hits the nearest visible monster (Euclidean, ties by list order) for 10 damage, uses a turn; with no visible monster it is kept and logs why.
- Monster turn: each live monster on a visible cell (the player sees it, so it sees the player) attacks if orthogonally adjacent, otherwise steps to the free neighbour (not wall, monster or player) that most lowers Manhattan distance, only if it lowers it. Unseen monsters stay put.
- Log: every hit, kill, pickup, item use, floor change and death adds a line; `#log` shows the last 5, newest last.
- Death: hp ≤ 0 ends the run; game keys except R do nothing; the canvas shows a death banner and `#status` says `You died on floor N.` plus how to start again. At any time (alive or dead), R, `#newrun`, or Enter in `#seed` start a new run from the `#seed` value.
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

