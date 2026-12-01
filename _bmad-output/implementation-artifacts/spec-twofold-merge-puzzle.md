---
title: 'Twofold: original sliding-merge puzzle'
type: 'feature'
created: '2026-11-22'
status: 'done'
baseline_revision: 'baf2047e364b6c337e3454fcabdd65b0250fb4d6'
review_loop_iteration: 0
followup_review_recommended: false
followup_pass: true
context: ['{project-root}/CLAUDE.md']
warnings: ['oversized']
deferred:
  - summary: >-
      docs/CODEBASE_MAP.md drift after Twofold: the spec tree line has no status note, total_tokens and last_mapped are stale, "All three draw their score on the canvas" now reads as if Twofold were included, and the harness gotcha does not list the DOM stub surface Twofold needs (createElement, appendChild, style, hidden, disabled, remove, focus, closest on pointer targets), and the Twofold Input row omits the Enter and C continue keys and the pointer guards.
    evidence: |-
      Review pass 1 (blind-hunter). The map is cartographer output linked from CLAUDE.md, so the fix edits an agent-context doc; a cartographer re-map refreshes it.
    location: >-
      docs/CODEBASE_MAP.md
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md Twofold section: total_files should be 18 (18 tracked files, not 17), and the prev shape omits keepPlaying.
    evidence: |-
      Follow-up 2 review pass (blind-hunter, edge-case-hunter). The map is cartographer output linked from CLAUDE.md, so the fix edits an agent-context doc; a cartographer re-map refreshes it.
    location: >-
      docs/CODEBASE_MAP.md
    severity: low
  - summary: >-
      CLAUDE.md turn-based DOM note omits the rule that render() must reuse one element per tile id, or tiles jump instead of sliding.
    evidence: |-
      Follow-up 2 review pass (blind-hunter). The rule lives only in the map; CLAUDE.md is an agent-context file, so the fix is deferred.
    location: >-
      CLAUDE.md
    severity: low
---

<intent-contract>

## Intent

**Problem:** The repo has no sliding-merge number puzzle. The user wants one in a single HTML file with a DOM grid and CSS transitions: a 4x4 board, two starting tiles, arrow keys and swipe, full slides with single merges, spawn only on a changed board, win at 2048 with continue, loss when stuck, and game logic as pure, unit-testable functions. Stretch: one-step undo and a best score in localStorage.

**Approach:** Add `twofold.html` under an original name and palette (not the look of any existing game), plus `tests/test-twofold.mjs` driving it through `tests/harness.mjs`. Game rules live in pure functions that take a board and return a new one; a thin DOM layer renders state and handles input.

## Boundaries & Constraints

**Always:**
- One self-contained HTML file, vanilla JS, inline CSS, exactly one bare `<script>`. Original name "Twofold" and an original tile palette. The board is a DOM grid of absolutely positioned tile elements; moves animate with CSS `transition` on `transform`.
- Pure functions, no DOM or global state: `emptyBoard()`, `slide(board, dir)` returning `{ board, gained, moved }`, `addTile(board, rand)` returning a new board, `canMove(board)`, `hasTile(board, value)`. A board is a 4x4 array of numbers (0 = empty). Inputs are never mutated.
- `addTile` puts a 2 (90%) or 4 (10%) on a uniformly random empty cell, using the passed `rand` function.
- Game shell: top-level `let` state (`board`, `score`, `best`, `won`, `keepPlaying`, `over`, `prev`), `reset()` (empty board + two `addTile`), `move(dir)` (calls the pure functions, updates state), read-only `render()` that writes the DOM, `onKey(e)` on `e.code` via `document.addEventListener('keydown', …)`, and swipe via `pointerdown`/`pointerup` on `document`.
- Slide: every tile moves as far as it can in the direction. Equal neighbours merge once per move (a merged tile cannot merge again in that move; with three equal in a row, the pair nearest the move direction merges). The merged value is added to the score.
- A new tile spawns only if the move changed the board.
- Win: when a 2048 tile first appears, show a "You reached 2048" message with Continue; after Continue, play goes on and the message does not reappear.
- Lose: when no slide changes the board, show game over. New game restarts at any time (N key or button).
- Undo (stretch): U or a button restores the board and score from before the last move; one step only; disabled after a new game.
- Best score (stretch): `localStorage['twofoldBest']`, updated whenever score exceeds it; every access in try/catch.
- Swipe: a pointer drag of at least 30 px picks the dominant axis; shorter drags do nothing.
- Arrow keys call `preventDefault`; other keys are untouched. Key repeat moves again.
- A11y: board container `role="grid"` with an `aria-label`; an `aria-live="polite"` status line that changes only when its text changes (win, game over, undo).

**Never:**
- The name "2048", its exact tile palette or its layout; external assets; dependencies; `setInterval`; sound; canvas.
- Editing `tests/harness.mjs` or the other games.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Start | `reset()` | exactly two tiles, each 2 or 4, score 0 | none |
| Spawn value | `addTile` with rand < 0.9 / ≥ 0.9 for the value draw | 2 / 4 | full board: board unchanged |
| Slide | `[2,0,0,2]` left | `[4,0,0,0]`, gained 4, moved | none |
| No double merge | `[2,2,4,0]` left | `[4,4,0,0]`, gained 4 | none |
| Three equal | `[2,2,2,0]` left / right | `[4,2,0,0]` / `[0,0,2,4]` | none |
| Four equal | `[2,2,2,2]` left | `[4,4,0,0]`, gained 8 | none |
| Purity | any `slide` / `addTile` | input board unchanged | none |
| No change | slide that moves nothing | `moved` false, no spawn, score unchanged | none |
| Spawn on change | slide that moves | exactly one new tile | none |
| Win | move creates 2048 | won, message shown, Continue keeps playing | message not shown again |
| Lose | full board, no equal neighbours | over, game over shown | moves ignored until new game |
| Undo | U after a move | board and score restored; second U does nothing | none before any move |
| Best | score beats best | best updated and saved | storage errors swallowed |
| Swipe | drag ≥ 30 px | move in dominant direction | shorter drag ignored |
| Keys | Arrow keys | move + `preventDefault` | other keys untouched |

</intent-contract>

## Code Map

- `snake.html` -- nearest template for the shell: top-level `let` state, `reset()`, `onKey` with `Object.hasOwn` lookups and `String(e.code)` guards, `setText` for an `aria-live` `#status`, `localStorage` high score in try/catch, `min-height: 100vh` body.
- `gapwing.html` -- `pointerdown` on `document` with `e.button === 0` (pattern for swipe start).
- `tests/harness.mjs` -- `load(file, globals)`; `run(code)` reaches top-level functions and `let`s; default `getElementById` returns `{getContext, textContent}` only, so DOM rendering needs a `document` stub passed in `globals` (with `createElement`, `appendChild`, `style`, `classList` as used). Pass `Math` as `Object.assign(Object.create(Math), { random })` if needed.
- `tests/test-snake.mjs`, `tests/test-stackfall.mjs` -- style references, including persistent-element `document` stubs and storage stubs (`memStorage`).
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- list games and the test command; add Twofold and note it is DOM-based (no canvas, no rAF loop).

## Tasks & Acceptance

**Execution:**
- `twofold.html` -- create the game per the intent contract -- the feature.
- `tests/test-twofold.mjs` -- assert every I/O matrix row; test the pure functions directly through `run()` -- repo convention, guards the rules.
- `README.md`, `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- add the game, controls and `node tests/test-twofold.mjs` to the test command; in CLAUDE.md note that DOM games may skip the canvas/rAF parts of the shared shape -- keep docs true.

**Acceptance Criteria:**
- Given the page opens, when nothing is pressed, then a 4x4 board with two tiles, the score and the best score are shown.
- Given a tile moves, when the DOM updates, then the tile element keeps its identity so the CSS transition animates its slide.

## Spec Change Log

- 2026-12-01 — superseded: "Best score (stretch): `localStorage['twofoldBest']`, updated whenever score exceeds it; every access in try/catch." Every move that changes the board now re-reads `localStorage['twofoldBest']` before comparing, so another tab's higher record is kept and raises the in-memory best; the key is unchanged; see `spec-saved-best-scores.md`.

## Review Triage Log

### 2026-11-22 — Review pass
- verdicts: 27 findings — high 0, medium 6, low 19, false 2, maybe-false 0
- findings:
  - `[false]` `[reject]` The intent says "Build 2048" but the game is named Twofold with its own palette (intent) — deliberate: repo rule against recreating a specific game's name or look; mechanics and the 2048 goal are kept.
  - `[false]` `[reject]` Delivery goes beyond one file: tests, README, CLAUDE.md and the map are edited (intent) — repo conventions for every game; no defect.
  - `[low]` `[reject]` No merge pop, and the surviving tile shows its new value at slide start (intent) — cosmetic; slides, ghosts and spawn animations are in place.
  - `[low]` `[reject]` Pure functions are testable only by loading the whole page script, not imported alone (intent) — the single-file constraint rules out a module; they are pure and tested directly through run().
  - `[medium]` `[patch]` No pointercancel, so a gesture the browser takes over leaves a stale swipe start (intent) — grouped with the swipe rows below; patched there.
  - `[medium]` `[patch]` touch-action covers only the board, so swipes starting elsewhere behave differently (intent) — grouped with the swipe rows; patched: swipes now start only inside the board.
  - `[low]` `[reject]` Tests exercise only a stub DOM, not visible motion or a real touch screen (intent) — repo has no browser harness; residual risk.
  - `[low]` `[reject]` Best score is tested against a stub, not real localStorage (intent) — same stub approach as Snake; residual risk.
  - `[low]` `[reject]` Button clicks are handled by a document listener checking target ids because the harness stubs have no addEventListener (intent) — documented harness constraint; behaviour is correct.
  - `[medium]` `[patch]` Stale swipe start: no pointercancel, and pointerup doesn't match pointerId or button (blind-hunter) — patched: start recorded per pointer id for primary button-0 pointers inside the board; pointerup ignores other ids; pointercancel clears it. Tests added.
  - `[medium]` `[patch]` Swipe not limited to the board; a 30 px drag anywhere moves tiles (blind-hunter) — patched: the start must be inside .wrap and not on a button. Tests added.
  - `[low]` `[reject]` Ctrl, Alt or Meta chords trigger moves, new game or undo (blind-hunter) — same call as the other three games.
  - `[low]` `[reject]` New game can't be undone and has no confirm (blind-hunter) — the intent asks for undo of the last move only; a confirm is beyond it.
  - `[low]` `[patch]` Win screen is keyboard-hostile: no Continue key and no focus (blind-hunter) — patched: Enter or C continue, focus moves to Continue; hint and README list it.
  - `[low]` `[reject]` role="grid" without row and gridcell children, so screen readers can't read the board (blind-hunter) — the spec's intent contract requires role="grid"; the fix would edit this build's spec. Residual risk noted.
  - `[low]` `[defer]` Spec untracked and map frontmatter stale (blind-hunter) — the spec is committed at finalize; the map drift is deferred.
  - `[low]` `[reject]` Stored best accepts Infinity, negatives or fractions (blind-hunter) — only by hand-editing storage; same call as Snake.
  - `[low]` `[patch]` A move that both wins and ends the game is untested (blind-hunter) — patched: win message first, game over after Continue, undo restores the board before the move.
  - `[low]` `[patch]` Swipe edge cases are untested (blind-hunter) — patched with the swipe fix: second pointer, pointercancel, other id, drag on a button, drag outside the board.
  - `[low]` `[patch]` Game-over text points touch players to a key and the overlay shows no score (blind-hunter) — patched: overlay and status show the score and name the Undo and New game buttons.
  - `[low]` `[defer]` Map line "All three draw their score on the canvas" and the harness gotcha are now misleading (blind-hunter) — fix edits CODEBASE_MAP; deferred with the map drift.
  - `[low]` `[patch]` reset() clearing keepPlaying, undone and ghosts is unpinned, because setBoard() clears them too (verification) — patched: New game after Continue and after Undo, without setBoard, checks all three.
  - `[low]` `[patch]` move() clearing the undo status is unpinned (verification) — patched: status is empty after a move that follows an undo.
  - `[medium]` `[patch]` A second touch overwrites the swipe start, so a lift can move the wrong way (edge) — grouped with the blind-hunter swipe row; patched there.
  - `[medium]` `[patch]` A drag that starts on Undo or New game moves the board and then the click also fires (edge) — grouped with the swipe rows; patched: swipes can't start on a button.
  - `[low]` `[reject]` Ctrl, Alt or Meta chords act as game keys (edge) — same as the blind-hunter row.
  - `[low]` `[reject]` Stored best of Infinity, negative or fractional (edge) — same as the blind-hunter row.

### 2026-11-22 — Review pass (follow-up)
- verdicts: 32 findings — high 0, medium 2, low 27, false 3, maybe-false 0
- findings:
  - `[medium]` `[patch]` Undo after Continue leaves keepPlaying true, so re-reaching 2048 shows no message (blind-hunter) — patched: prev stores keepPlaying and undo restores it; a test covers win, Continue, Undo, re-merge. Grouped with the edge row.
  - `[low]` `[reject]` carried — role="grid" has no row or gridcell children (blind-hunter). Same as the pass-1 row; the spec requires role="grid".
  - `[low]` `[patch]` White text on the 16 tile is 2.90:1 (blind-hunter) — patched: dark text #1d1b2e, 5.8:1; the background is unchanged.
  - `[low]` `[defer]` carried — map total_files, total_tokens and last_mapped are stale (blind-hunter). Already in `deferred`.
  - `[low]` `[defer]` carried — map prose drift: spec tree line, "All three", harness gotcha (blind-hunter). Already in `deferred`.
  - `[low]` `[defer]` Map Input row omits Enter and C and the pointer guards (blind-hunter) — map fix; folded into the existing `deferred` item.
  - `[low]` `[patch]` A rejected pointerdown leaves a stale swipe start (blind-hunter) — patched: any primary press that cannot start a swipe clears it; tests added. Grouped with the edge row.
  - `[low]` `[reject]` Undo re-rolls the spawn, so repeated undo can fish for a good tile, and best can include an undone score (blind-hunter) — the spec defines undo as restoring board and score only; replaying the spawn adds rules; best is meant to be the highest score reached.
  - `[low]` `[reject]` carried — New game gives no confirm and can't be undone (blind-hunter). Same as the pass-1 row.
  - `[low]` `[reject]` carried — modified arrow keys are swallowed (blind-hunter). Same as the pass-1 row; same call as the other games.
  - `[low]` `[patch]` No browser baseline is stated (blind-hunter) — patched: README says a browser from about 2022 or later is needed.
  - `[medium]` `[patch]` Win, Continue, Undo leaves keepPlaying true (edge) — grouped with the blind-hunter row; patched there.
  - `[low]` `[reject]` carried — Ctrl, Meta or Alt chords act as game keys (edge). Same as the blind-hunter row.
  - `[low]` `[reject]` Best is compared with the in-memory value, so a second tab can overwrite a higher saved best (edge) — the intent's row is "score beats best" with best as loaded; needs two tabs; unlike Snake, the intent does not say "stored high".
  - `[low]` `[reject]` carried — stored best accepts Infinity, negatives or fractions (edge). Same as the pass-1 row.
  - `[low]` `[patch]` A rejected pointerdown leaves an older swipeFrom (edge) — grouped with the blind-hunter row; patched there.
  - `[low]` `[patch]` No tests for Continue then Undo or for a stale swipe start (edge) — patched with the two fixes above; the modifier-key part is rejected above.
  - `[low]` `[defer]` carried — map total_files says 17 but git tracks 18 (edge). Already in `deferred`.
  - `[low]` `[defer]` carried — map total_tokens and last_mapped are stale (edge). Already in `deferred`.
  - `[low]` `[defer]` carried — map Input row omits Enter and C (edge). Already in `deferred`.
  - `[low]` `[patch]` Tile row and column are mapped to a CSS transform and asserted only at (0,0), so a row/column swap passes (verification) — patched: exact transforms at (1,3) and (2,2).
  - `[low]` `[patch]` nextId never being reset after New game is unpinned (verification) — patched: new tiles must be elements not in the old set.
  - `[low]` `[reject]` carried — tests drive a stub DOM, not a real browser; motion, touch, real localStorage and aria are not exercised (intent). Same as the pass-1 rows.
  - `[low]` `[reject]` Pure functions are reachable only after the page script loads under a DOM stub with createElement (intent) — consequence of the single-file DOM design; documented in CLAUDE.md; the functions are pure and tested directly through run().
  - `[low]` `[reject]` Swipe tests need hand-built events with isPrimary, button and a target.closest (intent) — real PointerEvents carry these fields; the gating came from review.
  - `[low]` `[patch]` The swipe threshold was read as the dominant-axis component, so a 25 by 25 drag (about 35 px) was ignored (intent) — the intent says "a drag of at least 30 px"; patched: the drag's length counts, the larger component picks the axis, a tie goes vertical; tests updated.
  - `[false]` `[reject]` addTile draws the cell first and the value second (intent) — matches the matrix, which fixes only the value draw; no defect.
  - `[false]` `[reject]` reset() does not render while move() renders and focuses (intent) — allowed by the spec; render() itself stays read-only.
  - `[false]` `[reject]` Extras: docs edits, and a test that bans rAF, href and src in the HTML (intent) — repo conventions and the spec's Never list; no defect.
  - `[low]` `[reject]` Whether the arrangement resembles 2048's layout (intent) — the 4x4 grid is required; name, palette and header differ; nothing copied.
  - `[low]` `[reject]` carried — transitions, tile geometry, the hidden overlay, touch-action and real events are not exercised (intent). Same as the pass-1 rows.
  - `[low]` `[defer]` carried — CODEBASE_MAP is hand-edited though headed as generated (intent). Already in `deferred`.

### 2026-11-22 — Review pass (follow-up 2)
- verdicts: 46 findings — high 0, medium 0, low 44, false 2, maybe-false 0
- findings:
  - `[low]` `[reject]` carried — name Twofold, not 2048 (intent). Same as the pass-1 name row: the repo rule against recreating a specific game's name or look; the mechanics and the 2048 goal are kept.
  - `[low]` `[reject]` Touch swipe uses pointer events, not touch events (intent) — pointer events cover touch in every browser that runs the page; the spec names pointerdown and pointerup.
  - `[low]` `[reject]` carried — visible sliding is checked by regex and stub, not in a browser (intent). Same as the pass-1 rows.
  - `[low]` `[reject]` carried — persistence is checked with a stub store, not real localStorage (intent). Same as the pass-1 Best row.
  - `[low]` `[reject]` Turn logic (spawn gate, undo snapshot, win and over latches) lives in move() and undo(), not in pure units (intent) — the spec defines move() as the shell that calls the pure functions; the rules are pure and tested directly.
  - `[low]` `[reject]` slide returns an object and track adds moves for animation (intent) — the spec fixes slide's return shape; track is a helper with the same rules.
  - `[low]` `[patch]` carried — swipe starts only on the board, not anywhere (intent). Already applied in the earlier follow-up; no new change.
  - `[low]` `[patch]` Undo past Continue re-arms the 2048 message, while the README says it doesn't show again (intent) — same defect as the blind and edge README rows; patched there.
  - `[low]` `[reject]` carried — CLAUDE.md relaxes the shared shape for DOM games (intent). Repo convention for turn-based DOM games, added on purpose.
  - `[false]` `[reject]` carried — spec file not in the reviewed diff (intent). Same as the earlier rows; the spec is the claims file by design.
  - `[false]` `[reject]` carried — spec excluded from the reviewed diff, and its status flip is uncommitted (blind-hunter). The spec is the claims file by design; the flip is the workflow's own step.
  - `[low]` `[defer]` total_files says 17 but 18 files are tracked (blind-hunter) — new detail, folded into the Twofold map deferred item.
  - `[low]` `[defer]` carried — total_tokens and last_mapped are stale (blind-hunter). Already in `deferred`.
  - `[low]` `[defer]` carried — the Twofold spec tree entry has no status tag (blind-hunter). Already in `deferred`.
  - `[low]` `[defer]` The map prev shape omits keepPlaying (blind-hunter) — map fix; added to the new Twofold map deferred item.
  - `[low]` `[defer]` carried — the map Input row omits Enter and C (blind-hunter). Already in `deferred`.
  - `[low]` `[patch]` README "doesn't show again" is false (blind-hunter) — same defect as the intent and edge rows; patched: the README describes the re-arm after undo.
  - `[low]` `[reject]` carried — New game cannot be undone and has no confirm (blind-hunter). Same as the pass-1 row.
  - `[low]` `[patch]` README says the best is kept, but not that the current run is lost on reload (blind-hunter) — patched: one sentence added.
  - `[low]` `[defer]` The CLAUDE.md turn-based note omits the one-element-per-tile-id rule (blind-hunter) — CLAUDE.md is agent-context; new deferred item.
  - `[low]` `[reject]` carried — role="grid" with plain divs and no row or gridcell children (blind-hunter). Same as the pass-1 row; the spec requires role="grid".
  - `[low]` `[patch]` Focus is lost after Continue, and the click path skipped the win guard (blind-hunter) — grouped with the edge focus rows; patched.
  - `[low]` `[reject]` carried — modifier keys reach game handlers (blind-hunter). Same as the other three games.
  - `[low]` `[reject]` carried — the stored best accepts Infinity, negatives or fractions (blind-hunter). Same as the pass-1 row.
  - `[low]` `[reject]` slide() duplicates track() minus moves (blind-hunter) — the spec lists slide as a pure function, and canMove uses it.
  - `[low]` `[patch]` No seeded or property check of slide and canMove invariants (blind-hunter) — patched: a 400-board seeded loop checks tile sum, moved and canMove.
  - `[low]` `[reject]` Markup checks are substring-only, so tag balance is unchecked (blind-hunter) — presence checks by design; a validator is outside this repo.
  - `[low]` `[reject]` prefers-reduced-motion is never asserted (blind-hunter) — CSS is not testable in this harness; the repo says so.
  - `[low]` `[reject]` carried — Ctrl, Alt or Meta with arrow, N, U, C or Enter act as game keys (edge). Same as the blind row.
  - `[low]` `[patch]` The Continue click path has no guard, so keepPlaying can be set without a win (edge) — grouped with the blind focus row; patched.
  - `[low]` `[reject]` carried — the stored best accepts Infinity, negative or fractional values (edge). Same as the pass-1 row.
  - `[low]` `[patch]` Focus drops to body when Continue or Undo is hidden or disabled (edge) — grouped with the blind focus row; patched: focus moves to New game.
  - `[low]` `[patch]` Numpad Enter does not continue (edge) — patched: NumpadEnter accepted.
  - `[low]` `[patch]` A pending drag can move the board on release after a key acts (edge) — patched: any handled key clears the pending swipe first.
  - `[low]` `[patch]` README "doesn't show again" (edge) — grouped with the README row above; patched there.
  - `[low]` `[defer]` carried — the map prev shape omits keepPlaying (edge). Same as the blind row above.
  - `[low]` `[defer]` carried — the map Input row omits Enter and C (edge). Same as the blind row above.
  - `[low]` `[defer]` carried — map total_files should be 18 (edge). Same as the blind row above.
  - `[low]` `[patch]` canMove is never checked per direction, so dropping a DIRS entry passes (verification) — patched: four boards, each with one legal slide, assert canMove true.
  - `[low]` `[patch]` ArrowUp's direction is never asserted (verification) — patched: a 2 at row 3 ends at row 0 after ArrowUp.
  - `[low]` `[patch]` The ghost tile's text is not asserted (verification) — patched: the sliding merged-away tile shows 4.
  - `[low]` `[patch]` The focus stub accepts hidden elements, so the focus assert cannot see a regression (verification) — patched: the stub rejects hidden focus; the render fix checked against it.
  - `[low]` `[patch]` A pointercancel from another pointer id is not checked, so it can cancel the real swipe (verification) — patched: id 7 cancel leaves the swipe working.
  - `[low]` `[patch]` A stray pointerup after a finished swipe is not checked (verification) — patched: the stray pointerup does not move the board.
  - `[low]` `[reject]` carried — modifier keys reach game handlers (verification, other findings). Same as the blind row.
  - `[low]` `[patch]` The spec's Auto Run Result said every fix was broken and caught, but the cancel and stray-pointerup mutants survived (verification) — both now have tests; the run result below is corrected.

## Auto Run Result

- **Summary:** Built Twofold as `twofold.html`: pure board functions, a DOM grid whose tiles keep their elements so CSS transitions animate, arrow keys and swipe, win at 2048 with Continue, game over, one-step undo and a saved best score. Two follow-up passes fixed undo after Continue, stale and cancelled swipes, keyboard focus after Continue or Undo hides, the swipe length rule, the tile-16 contrast, and added tests that catch each of those bugs.
- **Files changed (whole change):**
  - `twofold.html` -- the game. Latest pass: Continue keys (Enter, NumpadEnter, C) with one guard for keys and click, focus moved off a hidden control, pending swipe cleared by any handled key.
  - `tests/test-twofold.mjs` -- pure functions through `run()`, every I/O matrix row, tile identity and positions, canMove per direction, a seeded invariant loop, swipe edge cases, reset and undo state, focus rules, status text.
  - `README.md` -- games table, controls, browser baseline, the win message and undo wording, and the note that the current run is not saved.
  - `CLAUDE.md`, `docs/CODEBASE_MAP.md` -- game list, test command, DOM-game note, Twofold section.
- **Review findings, follow-up 2:** 46 findings: 0 high, 0 medium, 44 low, 2 false.
  - Patched: 18 rows in 10 fixes (the implementer's ten items, grouped by defect).
  - Deferred: 9 rows (map drift, and one CLAUDE.md note) in the deferred list.
  - Rejected: 17 low and 2 false. Reasons are in the triage log.
- **Follow-up review recommended:** false. No high or medium was patched.
- **Verification:**
  - All four suites pass.
  - The implementer broke each fix on purpose and each break failed the suite (17 of 17).
  - I re-ran five of those breaks (no focus fix, no click guard, no pending-swipe clear, no NumpadEnter, Continue keys not prevented); each is caught.
  - The cancel-id and stray-pointerup mutants that survived the previous round are now caught.
- **Residual risks:**
  - Focus and keypress behaviour checked only in headless Chrome; not in Firefox or Safari; real touch not tried.
  - `role="grid"` has no row or cell children, as the spec asks.
  - Modifier keys are not filtered (Ctrl+N, Ctrl+U act).
  - Undo re-rolls the next spawn.
  - A browser from about 2022 or later is needed.
  - The README Play link stays dead until merge and GitHub Pages rebuild.

## Design Notes

The shared shape's `step(dt)`/rAF loop is dropped on purpose: Twofold is turn-based and CSS animates the motion, so `move()` updates state and calls `render()` directly. Tiles keep a stable id across a move (tracked in the shell, not the pure board) so the same element slides. Merges: process each line toward the move direction, compress zeros, then merge adjacent equals left to right with a skip after each merge.

## Verification

**Commands:**
- `node tests/test-gapwing.mjs && node tests/test-snake.mjs && node tests/test-stackfall.mjs && node tests/test-twofold.mjs` -- expected: all four print their pass line, exit 0.

**Manual checks (if no CLI):**
- Open `twofold.html`: slide with arrows and swipe, see tiles animate, merge, win and continue, lose, undo, reload and see best kept.
