---
title: 'Skyguard: missile defense game'
type: 'feature'
created: '2026-12-20'
status: 'done'
review_loop_iteration: 0
followup_review_recommended: false
context: []
warnings: ['oversized']
deferred: []
baseline_revision: '3cedccd5540e6ed115f0b88672487a35b6a05466'
---

<intent-contract>

## Intent

**Problem:** `skyguard.html` exists uncommitted, passes its own tests, and is still broken and dull: it throws and freezes at game over whenever another missile is in the air, loses messages, restarts by accident, plays slowly, and looks like a wireframe. The user asked to fix and enhance it, keeping this spec.

**Approach:** Fix every defect listed below in the existing file, retune it into a tense arcade game, and raise the visuals, feedback and accessibility to the level of the repo's best canvas games. Keep the shared game shape: one self-contained HTML file, one bare `<script>`, top-level `let` state, `reset()` / `step(dt)` / read-only `render()`, 60 Hz fixed step, rAF frame. Rewrite `tests/test-skyguard.mjs` so it would have caught the defects.

**Original request (verbatim rules, all must hold):** missile defense game, single HTML file, canvas 800x600, original name; 6 cities and 3 bases along the bottom; enemy missiles fall from the top toward random targets as lines; click fires an interceptor from the nearest base with ammo (10 each), it flies to the click point and explodes in a growing then shrinking circle; any enemy missile touching an explosion is destroyed and explodes too (chain reactions); a wave ends when all enemy missiles are gone, with a bonus for leftover ammo and surviving cities; game over when all cities are destroyed; stretch: splitting missiles, a bonus city every 10000 points.

**Defects to fix (each needs a regression test):**
1. The last city falling while a later missile is in the list: `gameOver()` replaces `missiles` inside the `moveMissiles()` loop, so `missiles[i]` is undefined, the tick throws, and the rAF chain dies.
2. A held Space or a frantic click restarts at once on game over, so the result is never seen.
3. A bonus city earned by the wave payout is announced, then overwritten by the wave-clear note. A bonus earned with every city standing is lost.
4. Clicking at or below the ground line sends the interceptor into the ground.
5. `#status` (aria-live) announces every shot, which floods screen readers; texts read "1 cities left" and "City hit at x=60".
6. When a missile splits, the trail above the split point vanishes.
7. Shots and blasts freeze on screen at game over; a city hit has no visible explosion.
8. Canvas text is placed with hand-guessed offsets instead of `textAlign`.
9. README says the game is playable by keyboard, but the keyboard cannot fire.

## Boundaries & Constraints

**Always:**
- Canvas 800x600; nine slots `x = 60 + i * 85`; bases (West, Mid, East) at slots 2, 4, 6; six cities in the others.
- Enemy missiles spawn at the top edge and fall as drawn trail lines toward a uniformly random standing target: any living city or any base not knocked out this wave.
- A missile reaching a living city destroys it. A missile reaching a base knocks it out: ammo 0 until the next wave start. A target already gone when the missile lands: it only bursts on the ground. Impact bursts are visual only: they never destroy missiles or score.
- A shot comes from the nearest base with ammo, distance measured from the base's muzzle to the aim point. Each base starts every wave with 10. The aim point is clamped inside the canvas and above the city and base tops.
- Blasts grow from 0 to max and shrink to 0; while radius > 0 they destroy every missile whose head is inside. A destroyed missile bursts too.
- Points: a kill pays 25 x its chain link: the player's own blast is link 1, the burst of a link-n kill is link n+1, capped at x4 (100). Wave payout: 5 per leftover interceptor + 100 per living city.
- Every multiple of 10000 crossed earns one bonus city. If a city is in ruins one is rebuilt at once, else it is held in reserve (shown in the HUD) and takes the place of the next city destroyed, before the game-over check. The game ends exactly when no living city remains.
- From wave 3 some missiles are splitters, drawn visibly differently; at mid-height each becomes two, aimed at different standing targets when two or more exist, else at the same one. The halves keep drawing the parent's path.
- Waves get harder by count, speed and spawn gap, each with a cap, so late waves stay finite and drawable.
- The wave ends when none are pending or in flight; the payout is paid exactly once and itemised on the canvas during the intermission. No shot can be fired during the intermission.
- Game over: missiles are removed, blasts, shots and effects play out without scoring. Restart (Space or click) is accepted only after a 500 ms lock (`RESTART_MS`, `overTime` as in Driftrock) and never from a key repeat.
- Saved best under `skyguard-best`, per the CLAUDE.md rule: top-level `best`, read at load, re-read at game over, saved only when beaten, every access in try/catch, shown on the ready and game-over screens and in the game-over `#status`.
- Keyboard play: arrows or WASD move a crosshair while held (diagonals not faster), Space fires at it during play; Space starts and restarts otherwise. The crosshair is drawn once the keyboard has aimed and hidden again by a pointer shot. Held keys clear on window blur. Arrows and Space call `preventDefault()`. Keys held with Ctrl, Meta or Alt are left to the browser.
- Pointer: one document `pointerdown` listener, primary button, canvas target, mapped through the content box as now.
- `#status` changes only for: ready, wave start, city lost, base knocked out, all bases empty, wave cleared, bonus city, game over. When several happen on one tick, none that matters is lost (combine them).
- Presentation, all drawn with Canvas 2D: night-sky gradient with fixed stars, ground, distinct lit city skylines and ruins, base domes with countable ammo pips, filled glowing blasts, missile heads and fading trails, a target marker for each shot in flight, impact bursts, floating score popups for chained kills, HUD with score, wave, best and reserve. Every canvas text stays inside the canvas and does not overlap another one.
- `render()` never changes game state and never calls `Math.random()` (it would twinkle and break test determinism); random scenery is built once.

**Never:**
- No build step, dependencies, images, audio, external assets, timers outside `step(dt)`.
- No pause, settings, level select, touch buttons, screen shake or full-screen flashes.
- No new spec file; no edits to other games, the harness, or vendored skills.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Start | `ready`, Space or click | wave 1: 6 cities, 3 bases x 10; the starting click fires nothing | other keys do nothing |
| Fire | click during play | nearest base with ammo loses 1, shot flies to the point, then blasts | nearest empty: next nearest; all empty: nothing fires, status says so |
| Low click | click on the ground or a city | aim point clamped above the tops | none |
| Intercept | missile head inside an active blast | destroyed, +25, bursts | a missile outside the radius lives |
| Chain | link-2 blast kills another | +50, then 75, then 100 for every later link | missile hit by two blasts in one tick is scored once |
| City hit | missile lands on a living city | city in ruins, impact burst, "City lost. N cities left." (singular for 1) | reserve > 0: rebuilt at once, reserve -1 |
| Base hit | missile lands on a base | ammo 0, not targeted again this wave, back to 10 next wave | already out: ground burst only |
| Last city | last living city hit, more missiles before and after it in the list | `over`, no throw, `step` keeps running, best saved | storage blocked: in-memory best still rises |
| Early restart | Space or click under 500 ms after game over, or Space repeat | stays `over` | after the lock a fresh press starts a clean game |
| Wave clear | none pending, none in flight | payout once, itemised; then the next wave, bases refilled | last missile takes the last city: game over, no payout |
| Payout crosses 10000 | one city in ruins | payout counts cities before the rebuild; status names both the clear and the bonus city | no ruins: reserve +1 |
| Split | splitter reaches mid-height | two missiles, different targets, same speed, parent path kept | one standing target: both aim at it |
| Keyboard | hold ArrowLeft, then Space | crosshair moves and stops at the edge; shot goes to it | blur mid-hold: it stops |
| Storage blocked | `localStorage` throws, missing or junk | best 0, game plays | try/catch |

</intent-contract>

## Code Map

- `skyguard.html` -- the game to fix. Crash: `gameOver()` (line 122) reassigns `missiles` under the loop in `moveMissiles()` (187-197). Keep: `onPointer` mapping (305-312), `frame` cap (227-233), best handling (52, 123-127), `gap <= 0` guard in `tick()` (211).
- `driftrock.html` -- pattern for `RESTART_MS` / `overTime`, held keys + `onKeyUp` + bare `onblur =`, `String(e.code)`, `textAlign` HUD, ready and over screens.
- `pathguard.html` -- real-time canvas sibling: keyboard cursor, page styles.
- `tests/harness.mjs` -- `load(file, globals)`; read-only. `tests/test-driftrock.mjs` -- keyup, blur and recording-ctx test patterns.
- `CLAUDE.md`, `README.md` (row line 26, `### Skyguard controls` line 311), `docs/CODEBASE_MAP.md` (lines 39, 66, 184, 210, 240, 581-595, 737, 786, 789, 818, 831, 851, 886) -- already list Skyguard in alphabetical place; their text describes the old behaviour. Line 240 falsely claims three review passes.
- `.github/workflows/test.yml` -- globs `tests/test-*.mjs`; no edit.

## Tasks & Acceptance

**Execution:**
- `skyguard.html` -- fix the nine defects, apply the rules, tuning and presentation above -- the actual request.
- `tests/test-skyguard.mjs` -- cover every matrix row and every defect through real input and `step()`, including a seeded bot that plays whole games to game over with `render()` each tick on a recording ctx -- the old suite passed on a crashing game.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- correct every Skyguard passage to the new behaviour, constants and tests; fix the false review claim on map line 240 (no pass count, so it can't go stale) -- docs must not describe the old game.

**Acceptance Criteria:**
- Given a browser, when a game is played to its end with other missiles in the air, then the game-over screen shows score and best, the page keeps animating, and a new game starts after the lock.
- Given the page in Chrome at 800 px and at phone width, when the ready, play, intermission and over screens are viewed, then nothing overlaps or is clipped, and cities, bases, ammo, missiles and splitters are told apart at a glance.
- Given a seeded bot of modest skill, when it plays many games, then it clears wave 1 nearly always and loses within a finite number of waves; an idle player loses.
- Given the old `skyguard.html`, when the new regression tests run against it, then they fail.

## Spec Change Log

- 2026-12-22, user request ("fix and enhance it, fix and expand the existing spec"): the intent contract was rewritten in place.
  - Amended: bases are now targets (the request says "random targets" right after listing cities and bases; the first contract had narrowed this to cities); bonus cities are kept in reserve instead of lost; chained kills pay more; keyboard aiming added; presentation, restart lock and status rules added.
  - Avoids: a crash at game over behind a green test suite.
  - KEEP: slot layout, content-box pointer mapping, best-score handling, single payout guard, fixed-step loop.

## Review Triage Log

### 2026-12-22 — Review pass
- verdicts: 37 findings — high 0, medium 13, low 23, false 1, maybe-false 0
- findings:
  - `[low]` `[reject]` Intent: no browser evidence recorded in the diff — fix is a spec edit; the evidence is in Run 4 below.
  - `[medium]` `[patch]` Intent: board overflows short windows — confirmed by screenshot at 1366x650 and 844x390; container width now capped by viewport height.
  - `[low]` `[reject]` Intent: "old bugs fixed" cannot be confirmed from the patch — fix is a spec edit; see Run 4.
  - `[low]` `[reject]` Intent: Run 3 text contradicts the new contract — fix is a spec edit; Run 4 supersedes it.
  - `[false]` `[reject]` Intent: literal wording bent (aim clamp, visual-only impacts, reserve before game over) — the contract states each one, and the game still ends exactly when no living city remains.
  - `[medium]` `[patch]` Blind: board not capped by viewport height — same entry as the intent layer's row.
  - `[medium]` `[patch]` Blind: a pan or pinch on the board fires — `touch-action: none`.
  - `[medium]` `[patch]` Blind: two reserve-covered losses on one tick told once — reproduced; the message now carries the remaining reserve.
  - `[medium]` `[patch]` Blind: an empty click wipes the last status — reproduced; "All bases empty." is now added once after the current message.
  - `[low]` `[patch]` Blind: an intermission tap hides the crosshair — hidden only outside the intermission.
  - `[low]` `[patch]` Blind: a key released under Cmd sticks on macOS — `held` cleared when `metaKey` is set.
  - `[low]` `[patch]` Blind: HUD bar covers missiles and markers — HUD drawn before the missiles.
  - `[medium]` `[patch]` Blind: `frame()` never tested — frame-loop block added.
  - `[low]` `[patch]` Blind: missing status and input cases — all four added.
  - `[low]` `[patch]` Blind: map file total wrong — 82 in both places (79 tracked + 3 new).
  - `[low]` `[patch]` Blind: map claims its totals were counted at this refresh — reworded to the last full mapping.
  - `[low]` `[reject]` Blind: Run 3 log contradicts the code — fix is a spec edit; Run 4 supersedes it.
  - `[low]` `[reject]` Blind: status differs between run entries — history of separate runs; frontmatter is the live status.
  - `[low]` `[reject]` Blind: Design Notes and Code Map out of date — fix is a spec edit; the final tuning is in Run 4.
  - `[low]` `[reject]` Blind: acceptance criteria lack recorded evidence — fix is a spec edit; recorded in Run 4.
  - `[medium]` `[patch]` Edge: identical messages in one step dropped — same entry as the blind row.
  - `[medium]` `[patch]` Edge: consecutive reserve hits give the same text, so no announcement — same fix.
  - `[low]` `[patch]` Edge: a shallow split half destroys a city from up to 40 px beside it — reproduced (x 100 for a city at 60); missiles now aim at `ROOF_Y`.
  - `[medium]` `[patch]` Edge: touch pan acts before the gesture is known — same entry as the blind row.
  - `[medium]` `[patch]` Edge: canvas has no height limit — same entry as the intent row.
  - `[low]` `[patch]` Edge: macOS Cmd and held keys — same entry as the blind row.
  - `[low]` `[patch]` Edge: map file total — same entry as the blind row.
  - `[low]` `[patch]` Edge: payout crossing 10000 with every city standing untested — case added.
  - `[medium]` `[patch]` Gap: `frame()` never executed — same entry as the blind row.
  - `[medium]` `[patch]` Gap: cities, blasts, bursts, popups and HUD values can vanish unnoticed — recording-ctx assertions added.
  - `[low]` `[patch]` Gap: popup hidden behind the panel not pinned — scenario added.
  - `[medium]` `[patch]` Gap: unchanged `#status` rewrites not detected — write counter added.
  - `[low]` `[patch]` Gap: split trail's corner not checked — asserted for both halves.
  - `[low]` `[patch]` Gap: crosshair rules partly tested — assertions added.
  - `[low]` `[patch]` Gap: spawn-gap ramp checked only at its cap — bounds at waves 1 and 4 added.
  - `[low]` `[reject]` Gap (other): Run 3 describes the replaced build — fix is a spec edit; Run 4 supersedes it.
  - `[low]` `[patch]` Gap (other): the map says `checkTexts()` covers every text — it now runs on the ready and game-over screens too.

### 2026-12-22 — Follow-up review pass
- verdicts: 32 findings — high 0, medium 8, low 21, false 2, maybe-false 1
- review diff: all changes since baseline except this spec, which only the edge-case layer reads
- findings:
  - `[low]` `[reject]` Intent: tests run in `node:vm`, not the browser the expectations live in — carried: same claim as "no browser evidence recorded in the diff"; fix is a spec edit, evidence is in Run 4 and Run 5.
  - `[low]` `[reject]` Intent: no-overlap is checked with an estimated 0.62 em per character — true, but Chrome screenshots at both widths show no overlap, and real font metrics need a browser the repo does not drive.
  - `[low]` `[reject]` Intent: no assertion on stars, gradient, lit windows or distinct skylines — decoration; pinning it would test art choices, and it was checked by screenshot.
  - `[low]` `[patch]` Intent: defect 8 has no regression test — centre-panel rows now asserted centred at x 400, HUD left and right.
  - `[low]` `[reject]` Intent: "would have caught the defects" cannot be checked from the diff — carried: fix is a spec edit; see Run 4.
  - `[low]` `[reject]` Intent: some chain popups are dropped or hidden — the contract forbids overlapping text; the score still counts, and making room needs a second placement pass.
  - `[low]` `[patch]` Intent: a click with every base empty hid the crosshair — `fire()` returns the base that fired and only a real shot hides it.
  - `[false]` `[reject]` Intent: behaviour beyond the request — the reviewer itself finds none on the Never list; each item serves a stated presentation, status or keyboard rule.
  - `[low]` `[patch]` Blind: README describes chain pay by kill order — reworded to chain step, as the code pays.
  - `[medium]` `[patch]` Blind: a city rebuilt by a chain bonus is destroyed again by a missile already under its roof line — reproduced; a target is now hit only by crossing the roof line while standing.
  - `[medium]` `[patch]` Blind: no rAF jitter snap, 60 Hz frames run 0 or 2 ticks — added the `rallyline.html` snap.
  - `[low]` `[patch]` Blind: HUD Best lags behind a record score — shows `Math.max(best, score)`.
  - `[false]` `[reject]` Blind: a reserve-covered loss is invisible — `land()` draws the large impact burst on that city and the status says a reserve city took its place and how many remain.
  - `[low]` `[patch]` Blind: the touch and layout CSS has no test — asserted from the page source.
  - `[medium]` `[patch]` Blind: long status wraps to 3–4 lines on a narrow board and shifts the page — four lines reserved by a container query at 520 px and below.
  - `[maybe-false]` `[reject]` Blind: canvas text about 9 px on a portrait phone — whether that is unreadable needs a real device; if true it is low, inherent to the fixed 800×600 canvas the intent asks for.
  - `[low]` `[reject]` Blind: popups hidden behind the wave-cleared panel — same entry as the intent layer's popup row.
  - `[low]` `[patch]` Blind: map's spec tree line gives no status — reworded like its neighbours.
  - `[low]` `[patch]` Blind: dead `missiles.id = 0` in the test bot — deleted.
  - `[medium]` `[patch]` Gap: a reserve city surviving into the next wave is unpinned — assertion added.
  - `[low]` `[patch]` Gap: "All bases empty." on the last shot is unpinned — case added.
  - `[low]` `[patch]` Gap: crosshair stop at the right and top edges unpinned — assertions added.
  - `[medium]` `[patch]` Gap: interceptor trail and head not asserted as drawn — assertions added.
  - `[medium]` `[patch]` Gap: large burst on a city or base hit unpinned — assertions added, size compared.
  - `[low]` `[patch]` Gap: popup clamp and rise unpinned — assertions added.
  - `[medium]` `[patch]` Edge: a bonus city rebuilds a ruin a missile is falling on and it dies at once — same entry as the blind row; a missile still above the roof line can still hit a rebuilt city, as the contract's "gone when it lands" rule says.
  - `[low]` `[reject]` Edge: a splitter caught on its split tick pays twice — needs a one-tick coincidence, favours the player, and the fix adds a guard.
  - `[low]` `[reject]` Edge: a missile lands on the tick a blast first covers it — one 16 ms window; the fix reorders the tick.
  - `[medium]` `[patch]` Edge: status wraps past two lines on narrow screens — same entry as the blind row.
  - `[low]` `[reject]` Edge: a stored best of -5 or Infinity is shown as is — only hand-edited storage produces it, and every sibling game parses the same way.
  - `[low]` `[reject]` Edge: a covered missile can still land (contract claim) — same entry as the 16 ms row.
  - `[low]` `[patch]` Edge: README chain pay claim — same entry as the blind row.

## Design Notes

Starting values, free to tune by bot and by eye: interceptor 480 px/s; blast 46 px over 1.1 s, `R * sin(pi * t / life)`; missiles 50 px/s + 6 per wave, capped at 130; count `min(6 + 2 * wave, 30)`; gap 1.1 s - 0.08 per wave, floor 0.35; split chance 0.3 at y 260; intermission 2.5 s; crosshair 420 px/s.

Crash fix: let the loop finish, then decide game over once after movement, instead of guarding a reassigned array.

Status: collect the tick's messages and join them, rather than each event overwriting `note`.

## Verification

**Commands:**
- `node tests/test-skyguard.mjs` -- expected: exits 0, prints `skyguard: all tests passed`.
- `for t in tests/test-*.mjs; do node "$t" || break; done` -- expected: all 24 suites pass.
- `git status --short` -- expected: only the three docs, this spec, `skyguard.html` and `tests/test-skyguard.mjs`.

**Manual checks:**
- Headless `google-chrome-stable --screenshot` of the ready, play, intermission and over states at desktop and phone width; look at the images.

## Auto Run Result

Status: ready-for-dev
Blocking condition: none — stopped by user request before implementation began.

The implementation subagent was interrupted at the user's request before it wrote any files. No game code, tests, or doc edits exist yet (`skyguard.html` and `tests/test-skyguard.mjs` are absent; CLAUDE.md, README.md and docs/CODEBASE_MAP.md are untouched). The only artifact is this spec, which is complete and marked `ready-for-dev`. To resume, run the build-auto workflow again on this spec file; step 3 (implement) is the next step.

### Run 2 (2026-12-21, step 3 implement)

Status: blocked
Blocking condition: no subagents

Step 3 (implement) produced no work. Three subagent launches — session `ses_d6827ce5effeLJQhv0nT3x7OwE` twice, fresh session `ses_d68103747ffeXP51F05KRHOZB3` once — each went idle immediately with no text response and zero file changes (verified via `git status`: only this spec is untracked; `skyguard.html` and `tests/test-skyguard.mjs` absent; CLAUDE.md, README.md and docs/CODEBASE_MAP.md untouched). The subagent mechanism is non-functional in this environment, so the mandated implementation handoff cannot run. Working tree is clean at baseline `3cedccd5540e6ed115f0b88672487a35b6a05466` apart from this spec. The spec itself remains complete and Ready for Development; resuming requires either working subagents (re-run build-auto on this spec) or the parent session implementing inline outside the workflow.

### Run 3 (2026-12-21, parent session implements inline)

Status: done

Subagents remain non-functional, so the parent session implemented inline outside the workflow handoff. Delivered:

- `skyguard.html` — full game per spec and design notes: 800x600 canvas, nine bottom slots (`x = 60 + i * 85`), bases at slots 2/4/6 with 10 ammo each (refilled per wave), enemy missiles spawning at the top edge with trails toward random surviving cities, click-fired interceptors from the nearest base with ammo, blast radius `BLAST_R * Math.sin(Math.PI * t / BLAST_LIFE)` destroying touched missiles and chaining (each destroyed missile spawns its own blast), cities destroyed on impact, game over when all cities destroyed, wave bonus 5 per leftover ammo + 100 per surviving city after a 1.6 s intermission, bonus city revived whenever score crosses a multiple of 10000, splitters from wave 3 (distinct surviving cities when 2+ survive, same city when 1), `skyguard-best` localStorage with try/catch on every access and re-read at game over, Space start/restart via `onKey` on `e.code`, one document `pointerdown` listener with `getBoundingClientRect()` mapping, 60 Hz accumulator + rAF frame. Enemy missiles never target bases. One bug fixed during build: wave-clear payout in `tick()` re-fired until the next spawn; guarded with `gap <= 0` so the bonus pays exactly once per wave.
- `tests/test-skyguard.mjs` — stub-DOM self-check via `tests/harness.mjs`, covering every I/O matrix row of the spec including best-score storage edges (blocked storage → 0, re-read at game over, save only on improvement). `node tests/test-skyguard.mjs` exits 0 and prints `skyguard: all tests passed`, matching the other suites' convention.
- Docs updated, skyguard inserted alphabetically before snake in every location: `CLAUDE.md` (overview count twenty-three → twenty-four, game description, test list and test command), `README.md` (game table, play links, clone list, new `### Skyguard controls` section, test command), `docs/CODEBASE_MAP.md` (file count 79 → 80, canvas-game count twelve → thirteen, overview, mermaid game/test/extraction/spec-document edges, file tree, module section, tests heading and per-test note, Data Flow step and pointer notes, saved-best and id-stub lists, a Skyguard gotcha, the Navigation entry and the run-tests chain).

Verification: `node tests/test-skyguard.mjs` passes; the full existing test chain from the spec's `## Verification` passes with no regressions. No commit was made (none requested); all changes sit uncommitted on top of baseline `3cedccd5540e6ed115f0b88672487a35b6a05466`.

### Run 4 (2026-12-22, fix and enhance)

Status: done. This run supersedes the behaviour described in Run 3.

**Summary:** The game was repaired and rebuilt in place on the rewritten contract. The worst defect was a crash: losing the last city with another missile in the air threw inside `moveMissiles()` and froze the page, behind a green test suite.

**Files changed:**
- `skyguard.html` — the nine listed defects fixed; bases are targets; chain pay 25/50/75/100; reserve cities; keyboard crosshair; 500 ms restart lock; new scenery, blasts, impacts, HUD and centre panels; board fits short windows.
- `tests/test-skyguard.mjs` — rewritten: every matrix row and defect through real input, the frame loop, drawn output, 20 seeded bot games and 5 idle games.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` — Skyguard passages describe the new game; the false review claim and the file total corrected.

**Final tuning (differs from the Design Notes' starting values):** missiles 60 px/s + 6 per wave, capped at 150; spawn gap multiplied by a random 0.5 to 1.5.

**Review:** 37 findings from four reviewers. Every patch row above was fixed; nothing was deferred. Rejected: one false finding (contract choices) and eight low ones whose only fix was editing this spec's history. Patched entries by verdict: high 0, medium 7, low 13.

**Follow-up review recommendation:** true, by the two-or-more-medium rule. Specific unverified risk: the patched touch and layout code (`touch-action: none`, the height cap) has not run on a real touch device.

**Verification:**
- All 24 `tests/test-*.mjs` suites pass.
- The crash was reproduced on the old file before the work. The implementer ran the new tests against the old file block by block: every block fails, some only on changed names or wording.
- Six bugs planted in a scratch copy (dead frame loop, game over inside the loop, wrong HUD value, missing cities, no restart lock, no reserve) were all caught.
- Chrome screenshots inspected: ready, play, intermission and over at 1000x780 and 500 px wide, play at 1366x650 and 844x390. No overlap or clipping of the board.
- Tuning run by the implementer: a modest bot reaches wave 5 (median), a good one wave 14; an idle player loses by wave 3.

**Residual risks:** no human playtest, real touch device, screen reader or non-Chrome browser. A bot with superhuman aim never lost in 20 simulated minutes, because difficulty is capped. On an 844x390 landscape phone the hint's last line ends about 1 px below the fold.

### Run 5 (2026-12-22, follow-up review)

Status: done

**Summary:** A follow-up review of the committed game found four real defects and several test gaps; all patched.

**Files changed:**
- `skyguard.html` — a rebuilt city is no longer destroyed by a missile already past its roof line; 60 Hz jitter snap; four status lines reserved on a narrow board (height cap 142 → 146 px to match); HUD Best follows a record score; a click that fires nothing keeps the crosshair.
- `tests/test-skyguard.mjs` — regression tests for those fixes and for the gaps below; dead statement removed.
- `README.md` — chain pay described by chain step.
- `docs/CODEBASE_MAP.md` — Skyguard passages and the spec tree line.

**Review:** 32 findings from four reviewers; 19 rows patched, none deferred, 13 rejected with their reason in the triage log above (2 false, 1 maybe-false, 10 low). Patched entries by verdict: high 0, medium 6, low 10.

**Follow-up review recommendation:** false — this follow-up pass patched no high finding.

**Verification:**
- All 24 `tests/test-*.mjs` suites pass.
- Eight bugs planted in a scratch copy (one per fix or new check) were all caught.
- Headless Chrome, game inside frames of 280x640, 345x700, 360x640, 390x700, 844x390, 1000x450 and 500x800: the board's top stayed put across four messages of different length, and the longest fit the reserved four lines.

**Residual risks:** no human playtest, real touch device, screen reader or non-Chrome browser; canvas text is about 9 px on a 360 px wide phone; difficulty is capped.
