---
title: 'Gemswap: original match-three puzzle'
type: 'feature'
created: '2026-12-08'
status: 'done'
baseline_revision: '92075a7df6b897729233f9ff00332c10553bce33'
review_loop_iteration: 0
followup_review_recommended: false
followup_pass: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      docs/CODEBASE_MAP.md front matter totals are stale: total_files, the "76 tracked project files" prose, total_tokens and last_mapped were not refreshed for the three new files.
    evidence: |-
      git ls-files gives 79 after this change. The fix edits cartographer output linked from CLAUDE.md, an agent-context doc, so it is deferred; a cartographer re-map refreshes it.
    location: >-
      docs/CODEBASE_MAP.md:3
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md Gemswap gotcha is thinner than its siblings: no "Tests read ... by name" list and no note that the node suite can't see CSS or motion.
    evidence: |-
      Blind review. Sibling gotchas (Dropfour, Echopad) list the names tests read and the browser-only limits. Same agent-context doc as above, so deferred; a cartographer re-map covers it.
    location: >-
      docs/CODEBASE_MAP.md (Gemswap gotchas)
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md tree line calls the Gemswap spec "built, not yet reviewed"; it is done after two review passes.
    evidence: |-
      Follow-up review pass. The line was written before review. The map is cartographer output linked from CLAUDE.md, an agent-context doc, so it is deferred; a cartographer re-map covers it.
    location: >-
      docs/CODEBASE_MAP.md:222
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no match-three game. The user wants one in a single HTML file: 8x8 board, 6 gem colours drawn as simple shapes, no matches on the start board, swap adjacent gems by click-click or drag, a swap that makes no 3+ line animates back, clear → gravity → refill → cascades with a combo multiplier, match 4 makes a line-clear gem and match 5 a colour-bomb gem, 30 moves per level against a target score, reshuffle when no move is left, and an animation state machine (idle, swapping, clearing, falling) that ignores board input unless idle. Stretch: a hint after 5 s idle and level goals (clear N red gems).

**Approach:** Add `gemswap.html` (original name and art) in the repo's shared canvas shape — pure board rules at the top, `reset()`, `step(dt)` driving the animation phases, read-only `render()`, rAF loop — like `dropfour.html`, plus `tests/test-gemswap.mjs` on `tests/harness.mjs`, and list the game everywhere games are listed. Both stretch goals are in.

## Boundaries & Constraints

**Always:**
- One bare `<script>`, top-level `let` state, `reset()`, `step(dt)`, read-only `render()`, `onKey(e)` on `e.code` via `document.addEventListener`, a rAF `frame` loop with the 100 ms dt cap, pointer input via document `pointerdown`/`pointermove`/`pointerup`/`pointercancel` filtered to the canvas, page buttons through one document `click` listener by `e.target.id`.
- Canvas `#board` 448x448 (8x8 cells of 56 px), `role="img"` with an `aria-label`; DOM `#hud` (level, score / target, moves left, red goal) and `#status` (`aria-live="polite"`) written through a change-only `setText()`.
- 6 colours, each a different shape, so colour is never the only cue: 0 red circle, 1 orange square, 2 yellow diamond, 3 green triangle, 4 blue hexagon, 5 purple star. Line gems add stripes along their line; the colour bomb is a white disc with a dark ring.
- `phase` is one of `idle`, `swapping`, `clearing`, `falling`, `next` (level cleared, waiting), `over`. Board input (pointer, arrows, select keys) acts only in `idle`. N / New game resets at any time.
- Saved best of the total score under `localStorage['gemswap-best']`: top-level `best` read at load, re-read at game over, saved only when beaten, every access in try/catch; shown in the game-over `#status`.
- Board rules are pure functions on a 64-cell array (index `r*8+c`, row 0 on top); a cell is `null` or a gem `{c, k}` where `c` is colour 0-5 (−1 for a bomb) and `k` is `''` (plain), `'h'` (row-clearer), `'v'` (column-clearer) or `'b'` (bomb).

**Never:** sound, assets, emoji, a classic game's name or look, a level map, boosters or shop, special+special combos beyond the ones below, `setTimeout`/`setInterval` (all timing in `step(dt)`), new dependencies.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Start board | `reset()` with any `Math.random` | No 3-in-a-row anywhere, all 64 cells plain gems, at least one valid move; level 1, 30 moves, target 1000, red goal 12 | Regenerate until both hold |
| Valid swap | Idle, swap two adjacent gems that make a 3+ run | `swapping` (150 ms) → `clearing` (200 ms) → `falling` (250 ms); moves −1 | — |
| Invalid swap | Adjacent swap making no run, no bomb involved | `swapping` there and back (150 ms each), board and moves unchanged, back to `idle` | — |
| Non-adjacent pick | Gem selected, click/key a non-adjacent gem | Selection moves to the new gem; no swap | — |
| Busy input | Pointer / arrows / Space while not `idle` | Ignored (no selection change, no swap) | — |
| Cascade | Refill makes new runs | Each further clear in the same move raises the multiplier: points = 10 × cleared gems × cascade number (1, 2, 3 …) | — |
| Match 4 | Straight run of exactly 4 | All cleared except one cell, which becomes a line gem of the run's colour: `'h'` for a horizontal run, `'v'` for vertical. Cell: the swapped gem's cell if in the run, else the run's second cell | Two runs claiming one cell: the later run uses its next free cell |
| Match 5+ | Straight run of 5 or more | Same, but the kept cell becomes a bomb (`c: -1, k: 'b'`) | — |
| Line gem cleared | A line gem is in a clear set | Its whole row (`h`) or column (`v`) joins the set; chains through other specials in it | — |
| Bomb swap | Bomb swapped with a coloured gem of colour X | Always valid (no run needed); clears the bomb and every gem of colour X | — |
| Bomb + bomb | Two bombs swapped | Clears the whole board | — |
| Bomb hit | A bomb caught in a line clear | Clears every gem of the most common colour on the board (tie → lowest colour index) | — |
| Red goal | Red gems (c 0, any kind) cleared | Count toward the level goal; a gem turned into a special is not cleared | — |
| Level cleared | Settled `idle` with score ≥ target and reds ≥ goal | `phase = 'next'`; Enter/Space, a board click or `#next` starts level n+1: new board, 30 moves, target += 800 + 200n, goal = 10 + 2n, reds 0 | — |
| Out of moves | Settled with moves 0 and level not cleared | `phase = 'over'`; best re-read and saved if beaten; `#status` names score and best | Storage blocked/missing/junk → best 0 in memory, no throw |
| No moves left | Settled board with no valid swap and no bomb | Reshuffle the same gems (specials kept) to a board with no runs and a valid move; `#status` says so | After 100 shuffles fail, generate a fresh board |
| Hint | 5 s in `idle` with no board input | `findMove()`'s two cells get a pulsing ring; any board input clears it and restarts the clock | — |

</intent-contract>

## Code Map

- `dropfour.html` -- closest model: canvas board, pure rules at the top, `step(dt)` animation, `pointerdown` mapped through `getBoundingClientRect()` (canvas may be CSS-shrunk), document `click` for buttons, `setText()`, `:focus-visible`, viewport-height width cap, `frame()` with 100 ms cap. Copy its page/CSS skeleton.
- `twofold.html:192-222` -- saved-best pattern (read at load, re-read before save, try/catch); use key `gemswap-best` per CLAUDE.md, not Twofold's legacy key.
- `twofold.html:292-305` -- pointer drag pattern (`isPrimary`, `pointerId`, `pointercancel`).
- `tests/harness.mjs` -- `load(file, globals)`; pass a seeded `Math` (object with `Object.create(Math)` + `random`) and a `document`/`localStorage` stub through `globals`.
- `tests/test-dropfour.mjs:1-80` -- markup asserts and `makeDoc()` stub (ids checked against markup, recording ctx, `getBoundingClientRect`) to reuse.
- `README.md` -- game table, play links, clone list, `### <Game> controls` section, test command; all alphabetical (Gemswap after Gapwing, before Glowgrid).
- `CLAUDE.md` -- game count (twenty-two → twenty-three), game list, test list, test command, stack notes.
- `docs/CODEBASE_MAP.md` -- diagram nodes, tree, module section, test notes, gotchas, navigation, test command.

## Tasks & Acceptance

**Execution:**
- `gemswap.html` -- build the game: pure rules (`makeBoard()`, `findRuns(board)`, `findMove(board)`, `clearSet(board, cells)` expanding specials, `shuffle`), shell state and phases, input (click-click, drag ≥ half a cell, keyboard: arrows move a cursor; Space/Enter selects (or deselects) the gem under it; with a gem selected an arrow swaps it with that neighbour; N new game), rendering of shapes, specials, selection, cursor, hint ring, swap/clear/fall animation -- the game itself.
- `tests/test-gemswap.mjs` -- assert markup, every I/O matrix row, phase gating, timings, scoring with multiplier, specials, reshuffle, best storage cases, read-only `render()` -- repo convention: rules pinned by a node self-check.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- add Gemswap in alphabetical place in every list and the test commands; add a Gemswap controls section -- CLAUDE.md requires it.

**Acceptance Criteria:**
- Given the page loads, when nothing is pressed, then the board shows 64 shapes, `#hud` reads level 1, score 0 / 1000, 30 moves, red 0 / 12, and `#status` explains the controls.
- Given a gem is selected, when the player drags or clicks onto an adjacent gem, then the two swap with a visible slide and the result follows the matrix.
- Given any `tests/test-*.mjs`, when run with node, then all pass.

## Design Notes

Resolving a move (inside `step` when `clearing` ends): `runs = findRuns(board)`; place specials; `set = clearSet(board, cells)`; add `10 × set.size × cascade` to score and count reds; null the set; gravity per column (gems keep order, record each moved gem's start row for the fall animation); refill nulls from the top with random plain gems starting above the board; `phase = 'falling'`. When falling ends: runs again → `cascade++`, `clearing`; else end-of-move checks in order: level cleared → `next`; moves 0 → `over`; no move → reshuffle; then `idle`.

`findMove` scans cells row-major, trying the right then the down neighbour; a pair is valid if either is a bomb or the swapped board has a run. Its first hit is the hint.

## Verification

**Commands:**
- `node tests/test-gemswap.mjs` -- expected: exit 0
- `for t in tests/test-*.mjs; do node "$t" || exit 1; done` -- expected: exit 0

**Manual checks (if no CLI):**
- Open `gemswap.html` in a browser (headless Chrome if available): board fits, shapes readable, swap slide, bounce-back, fall and cascades look right.

## Spec Change Log

## Review Triage Log

### 2026-12-08 — Review pass
- verdicts: 24 findings — high 1, medium 6, low 15, false 2, maybe-false 0
- findings:
  - `[low]` `[reject]` (intent) Swap slide, swap-back, clear shrink and fall are only checked as state, never seen in motion — static headless Chrome screenshots were taken; motion needs a person in a browser, recorded as a residual risk.
  - `[false]` `[reject]` (intent) A press on a gem next to the selected one swaps instead of starting a drag — that is the click-click rule the intent asks for; a drag from the selected gem or from an unselected gem still works.
  - `[low]` `[patch]` (intent) `frame()` loop not run by tests — grouped with the verification-gap frame-loop row; frame-loop block added.
  - `[low]` `[reject]` (intent) Difficulty and feasibility never playtested — needs a human playtest, not code; recorded as a residual risk (a 3,000-swap bot cleared 77 levels and lost 21).
  - `[false]` `[reject]` (intent) Tests lock in spec readings (straight runs only, red goal AND score, N mid-swap, bomb swaps valid) — the intent leaves each open; the spec chose a defensible reading and the tests pin the spec.
  - `[low]` `[patch]` (verification-gap) `#new` click never exercised — added a mid-swap `click('new')` reset test.
  - `[low]` `[patch]` (verification-gap) `frame()` dt cap, render and re-queue unpinned — added a Dropfour-style frame-loop block (16 then 116 ms, one re-queue per frame, HUD from the loop).
  - `[low]` `[patch]` (verification-gap) Horizontal hint text "to its right" untested — added a bomb-at-0 hint asserting the right-hand text.
  - `[medium]` `[patch]` (verification-gap) `#status` stale after a hint, failed swap or combo — `trySwap` sets `note = ''` on a valid swap; test added.
  - `[medium]` `[patch]` (edge-case) Kept cell of a 4/5 run already holding a line gem is overwritten without firing — `resolve` skips special cells like taken ones; tests, README and map updated.
  - `[medium]` `[patch]` (edge-case) Stale `#status` — same root cause and fix as the verification-gap row.
  - `[low]` `[patch]` (edge-case) Live pointer drag survives a keyboard swap and can later swap a stale cell — `trySwap` clears `drag`; test added.
  - `[low]` `[reject]` (edge-case) Lost `pointerup` (alt-tab mid-press) lets a hover swap — needs a missed pointerup plus a hover of half a cell; the fix is an extra `buttons` guard, not a direct correction.
  - `[high]` `[patch]` (blind) Focus trap: a hidden focused `#next` moved focus to `#new` and a mouse-clicked button kept focus, so the next Space clicked New game and wiped the run — hidden `#next` is blurred, and a mouse click (`detail > 0`) blurs `#new`/`#next`; tests added.
  - `[medium]` `[patch]` (blind) Stale `#status` — same root cause and fix as the verification-gap row.
  - `[medium]` `[patch]` (blind) A special that completes a 4/5 run is destroyed without firing — same root cause and fix as the edge-case row.
  - `[low]` `[defer]` (blind) `docs/CODEBASE_MAP.md` header totals stale — agent-context doc; deferred.
  - `[low]` `[defer]` (blind) Gemswap map gotcha thinner than siblings — agent-context doc; deferred.
  - `[low]` `[reject]` (blind) Spec lacks a Spec Change Log and matrix rows for added behaviour — fix edits this build's spec.
  - `[medium]` `[patch]` (blind) Screen readers can't follow the cursor or the selection — arrow moves and key select/deselect now write row, column and gem name to `#status`; tests added.
  - `[low]` `[reject]` (blind) `cellAt` uses the border box (up to 2 px off) and the canvas ignores `devicePixelRatio` — 2 px of a 56 px cell is negligible; same accepted limit as the other canvas games.
  - `[low]` `[patch]` (blind) `makeBoard` hard-codes the colour list — derived from `COLOURS`.
  - `[low]` `[reject]` (blind) Test gaps: no shell-level 5-run bomb, cascade bomb hit, `forced-colors`, or `setItem`-only throw — the pure rules cover the first two, storage access is all in try/catch; adding tests for unlikely paths was not worth it.
  - `[low]` `[reject]` (blind) Cumulative target lets a big surplus pre-meet the next score goal — the spec chose a cumulative target; the red goal still has to be met; difficulty is a residual risk.

### 2026-12-08 — Review pass (follow-up)
- verdicts: 45 findings — high 0, medium 4, low 36, false 5, maybe-false 0
- findings:
  - `[low]` `[patch]` (edge-case) Ctrl/Meta/Alt with arrows, Space or Enter was `preventDefault`ed, blocking Back — `onKey` returns on modifiers first; tests added; Alt+Right and Ctrl+Right not prevented in Chrome.
  - `[medium]` `[patch]` (edge-case) A button holding keyboard focus lets arrows move the board cursor, then Space/Enter clicks New game and wipes the run — an arrow that acts on the board now blurs the button; test added; checked in Chrome. Medium, not high: the button shows a focus ring and activating a focused button is standard.
  - `[low]` `[reject]` (edge-case) Lost `pointerup` lets a hover swap — carried: needs a missed pointerup plus a hover of half a cell; the fix is an extra `buttons` guard.
  - `[low]` `[reject]` (edge-case) Space deselects a gem the pointer still holds, then a move swaps it — needs a held button and Space on the same gem; the fix adds a guard.
  - `[false]` `[reject]` (edge-case) A press next to the selected gem swaps at once, ignoring the drag direction — carried: that is the click-click rule the intent asks for (a drag does not start from a neighbour of the selection).
  - `[low]` `[patch]` (edge-case) Board input left "Hint: …" or an old failure note in `#status`, so a repeat was not announced — `touch()` clears the note; test added; checked in Chrome.
  - `[low]` `[reject]` (edge-case) A score surplus can meet the next target at the start — carried: the spec chose a cumulative target; the red goal still has to be met.
  - `[low]` `[reject]` (edge-case) A tap landing as the level clears skips the banner — nothing is lost (new board, full moves, level note in `#status`); a lock needs new timer state.
  - `[false]` `[reject]` (intent) The "key a non-adjacent gem" half of that matrix row cannot happen — with a gem selected, arrows swap, as the spec's Tasks say, so no keyboard input is lost.
  - `[low]` `[reject]` (intent) The kept cell differs from the matrix text when the preferred cell is already special — that is the last pass's medium fix; the literal text would delete a special unfired, and the only other fix is a spec edit.
  - `[low]` `[reject]` (intent) The red goal stays 12 from level 1 to 2 — matches the matrix (goal = 10 + 2n, n the cleared level); changing it is a spec edit.
  - `[false]` `[reject]` (intent) Drag from a neighbour of the selected gem swaps with the selection — carried: the click-click rule, as above.
  - `[low]` `[reject]` (intent) Stored `Infinity`, `-5` or `1.5` load as the best — only tampered storage; same one-line read as the other games; validating adds a guard.
  - `[low]` `[patch]` (intent) Hint text stays after a tap, and a hint that appears while the selected gem is held survives the release — `touch()` clears the note and the deselecting `pointerup` calls it; tests added.
  - `[medium]` `[patch]` (intent) A focused button takes Space/Enter after keyboard use — same fix as the focus row.
  - `[low]` `[patch]` (intent) Drawing breakages pass the tests — drawing cases added; the motion part is carried below.
  - `[false]` `[reject]` (intent) The map says every matrix row is covered but the keyboard half is not — every behaviour that can happen is tested.
  - `[low]` `[defer]` (intent) `docs/CODEBASE_MAP.md` totals stale — carried: already a deferred item.
  - `[low]` `[patch]` (verification-gap) Level clear on reds alone not pinned — case added.
  - `[low]` `[patch]` (verification-gap) Coloured gem picked first, bomb second, untested — case added.
  - `[low]` `[patch]` (verification-gap) Bomb swap with line gems on the board not pinned — exact-set case added.
  - `[low]` `[patch]` (verification-gap) Specials in cascade steps not pinned — case added.
  - `[low]` `[patch]` (verification-gap) Red special gems counting toward the goal not pinned — case added.
  - `[low]` `[patch]` (verification-gap) Drag tested only downward — left, right and up added.
  - `[low]` `[patch]` (verification-gap) Second-finger rejection not pinned — case added.
  - `[low]` `[patch]` (verification-gap) Focused button keeping native Space/Enter not pinned — `preventDefault` count added.
  - `[low]` `[patch]` (verification-gap) Held or modified N not pinned — cases added.
  - `[low]` `[patch]` (verification-gap) Reset with a live selection or hint not pinned — case added.
  - `[low]` `[patch]` (verification-gap) "Regenerate until a move exists" never exercised — `makeBoard` and `shuffle` cases added.
  - `[low]` `[patch]` (verification-gap) Shapes, stripes, bomb, boxes and banner drawing unchecked — drawing cases added.
  - `[low]` `[reject]` (verification-gap) Swap, clear and fall motion unchecked — carried: motion needs a person in a browser (frozen mid-phase frames were checked in Chrome this pass).
  - `[low]` `[defer]` (verification-gap) Map calls the spec "built, not yet reviewed" — new deferred item.
  - `[medium]` `[patch]` (blind) A focused New game button wipes the run — same fix as the focus row.
  - `[low]` `[patch]` (blind) Browser shortcuts swallowed — same fix as the modifier row.
  - `[low]` `[patch]` (blind) Old hint text stays and the next hint is silent — same fix as the status-note row.
  - `[medium]` `[patch]` (blind) A successful move announced nothing to a screen reader — `settle()` writes score, moves left, red count and any combo to `#status`; tests added.
  - `[false]` `[reject]` (blind) The level 1 goal is never told — `#hud` shows "Score 0 / 1000 · 30 moves · Red 0 / 12" from load and at game over.
  - `[low]` `[patch]` (blind) Game over named only the N key — status and banner now say N or New game.
  - `[low]` `[reject]` (blind) Stray input skips the level-cleared screen — same reason as the banner-tap row.
  - `[low]` `[patch]` (blind) `#hud` wraps on 360-390 px phones and moves the board 10 px — confirmed in Chrome; two lines reserved, height cap 210px; re-measured, no move.
  - `[low]` `[patch]` (blind) White stripes 1.59:1 on yellow — confirmed; stripes use the dark edge colour (4.9:1 or more on all six).
  - `[low]` `[patch]` (blind) Bomb with a crossing line gem untested — covered by the exact-set case.
  - `[low]` `[patch]` (blind) Selected-gem drag, `isPrimary` and moves-0-before-reshuffle unpinned — cases added.
  - `[low]` `[patch]` (blind) Drawing untested — covered by the drawing cases; motion part carried.
  - `[low]` `[defer]` (blind) Map says the spec is unreviewed — same deferred item.

## Auto Run Result

- **Summary:** Gemswap is built and has had two review passes: an original match-three game on an 8x8 canvas with six coloured shapes, click-click / drag / keyboard swaps, swap-back on no match, cascades scored 10 x gems x cascade number, line gems (4) and colour bombs (5+), 30-move levels with a cumulative target and a red-gem goal, reshuffle, a 5 s hint and a saved best under `gemswap-best`.
- **Files changed in the follow-up pass:**
  - `gemswap.html` -- modifier chords left to the browser; an arrow blurs a focused button; board input clears the old note; each settled move is announced; game-over text names New game; two-line `#hud`; dark line-gem stripes.
  - `tests/test-gemswap.mjs` -- cases for the fixes and for the unpinned rules, input paths and drawing.
  - `README.md`, `docs/CODEBASE_MAP.md` -- wording for the changes above.
  - `_bmad-output/implementation-artifacts/spec-gemswap-match-three.md` -- this record.
- **Review findings, follow-up pass:** 45 — high 0, medium 4, low 36, false 5.
  - Patched: 28 rows, 19 entries (2 medium, 17 low).
  - Deferred: 3 rows (one new item for the map's spec status line; the totals row was already deferred).
  - Rejected: 14 rows:
    - Lost `pointerup` hover swap (carried): the fix is an extra guard.
    - Space on a gem the pointer holds: contrived; extra guard.
    - A press next to the selection swaps (2 rows, carried): the click-click rule.
    - Score surplus meets the next target (carried): the spec's cumulative target.
    - A tap skips the level banner (2 rows): nothing is lost; needs timer state.
    - Keyboard half of the non-adjacent row: it cannot happen.
    - Kept cell vs matrix text: the literal text would delete a special unfired.
    - Flat red goal at level 2: matches the matrix.
    - Tampered best values: needs a guard.
    - Map's "every row covered": true for every behaviour that can happen.
    - Motion unchecked (carried): needs a person in a browser.
    - Goal "never told": `#hud` shows it.
- **First pass:** 24 findings; 1 high, 3 medium and 5 low entries patched, 2 low deferred, 8 rows rejected. Details in the triage log.
- **Follow-up review recommended:** false. No high was found or patched in this pass.
- **Verification:**
  - `node tests/test-gemswap.mjs` and every `tests/test-*.mjs` (23 suites) pass after the patches. The implementer broke five of the fixes on purpose and each break failed the suite.
  - Headless Chrome 158 with real mouse and key events: focus after New game and Next level (mouse and keyboard), arrow-then-Space with a focused button, modifier chords, click-click, drag, hint dismissal, frozen mid-swap / clear / fall / swap-back frames, stripes, and board position at 360x740, 390x844, 844x390 and 320x568. No page exceptions. Headless Chrome there slows rAF to about 1 per second after a few seconds on any canvas page (a bare static canvas and three other games too), so the script called `render()` itself.
- **Residual risks:**
  - Nobody has watched the animations in motion or playtested the difficulty.
  - Firefox, Safari, a screen reader and a real touch device were not run.
  - Two rules a player might read differently: a new special moves one cell over when its cell already holds a special (the old one fires; the matrix names the swapped cell), and the red goal is 12 on both level 1 and level 2.
  - The map's totals, spec status line and Gemswap gotcha are stale (deferred).
