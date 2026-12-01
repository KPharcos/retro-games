---
title: 'Game polish: Gapwing best score, Minefield hint lines, Space to start in Snake and Stackfall'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_revision: 'feb68ed469020157a79d92e659a20243f5b22ea5'
review_loop_iteration: 0
followup_review_recommended: false
context: []
warnings: ['multiple-goals', 'oversized']
deferred: []
---

<intent-contract>

## Intent

**Problem:** Gapwing forgets every score, while Snake, Echopad, Molebop and Twofold keep a best in `localStorage`. Minefield's hint is one long `·`-joined line that wraps mid-phrase. Snake and Stackfall start moving the moment the page loads, before the player is ready.

**Approach:** Give Gapwing a `localStorage` best with the same read/save pattern as Molebop, shown on its ready and game-over screens and in the game-over status. Put each Minefield hint item on its own line. Add a load-time "not started" state to Snake and Stackfall that only Space leaves.

## Boundaries & Constraints

**Always:** every `localStorage` access in try/catch (blocked or missing storage leaves best at 0 and the in-memory best still updates); the key is `gapwing-best`; `render()` stays read-only; the ready screen shows on the canvas and in `#status`; README controls tables, the Gapwing/Snake/Stackfall/Minefield sections and test notes of `docs/CODEBASE_MAP.md` match the new behaviour.

**Never:** no ready screen after a restart (Snake's Space and Stackfall's R restart straight into play, as today); no change to `reset()`'s fields, so existing tests that call `reset()` keep their meaning; no live best HUD while Gapwing is flying; no best score added to other games; no other key leaves the not-started state.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Gapwing load | `localStorage['gapwing-best'] = '12'` | `best` 12; ready screen draws `Best: 12` | junk → 0; throwing or missing storage → 0 |
| Gapwing beat best | best 12, die with score 15 | stored `'15'`; over screen draws `Score: 15` and `Best: 15`; status `Game Over. Score: 15. Best: 15. Tap or press Space to restart.` | throwing `setItem`: best still 15 in memory |
| Gapwing below best | best 15, die with score 9 | store unchanged; over screen `Best: 15` | — |
| Snake load | page just loaded | snake does not move on `step()`; overlay `Press Space to start`; status `Ready. Press Space to start.` | — |
| Snake start | not started, Space | starts; next 125 ms `step` moves the head | arrows, P, T before start do nothing |
| Snake restart | over, Space | `reset()`, plays at once (no ready screen) | — |
| Stackfall load | page just loaded | piece does not fall on `step()`; overlay `Press Space to start`; status `Ready. Press Space to start.` | — |
| Stackfall start | not started, Space | starts; the piece is not hard-dropped by that press | held Space (repeat) does not start or drop; other keys ignored before start |
| Stackfall restart | over, R | `reset()`, plays at once | — |
| Minefield hint | page markup | `#hint` shows four lines: reveal, flag, chord, new game | — |

</intent-contract>

## Code Map

- `gapwing.html:49-62` -- constants and state; add `BEST_KEY` and a top-level `best` read at load (copy `molebop.html:99,105-106`).
- `gapwing.html:80` -- `die()`; save a beaten best here (copy `molebop.html:130-133`).
- `gapwing.html:163-186` -- `render()`: ready screen (title 160, hint 340), over screen (Score 290, restart hint 330), `#status` text.
- `minefield.html:85` -- `#hint` single line; split with `<br>` and drop the ` · ` separators.
- `snake.html:55-58,102-116,146-163` -- state, `step()`, `onKey()` (Space prevented, over → `reset()`), overlay and status.
- `stackfall.html:63,143-166,215-227` -- state, `step()`, `onKey()` (Space is hard drop with a repeat guard), overlay and status. Hint at line 45; Snake hint at `snake.html:44`.
- `tests/test-gapwing.mjs` -- status string at the end must gain `Best: 4.`; add best tests (pattern: `tests/test-molebop.mjs:362-383`, `memStorage` at line 53).
- `tests/test-snake.mjs`, `tests/test-stackfall.mjs` -- both drive the game right after `load()`; set `started = true` once after load (and in any extra `load()` that steps or keys) and add not-started tests.
- `tests/test-minefield.mjs` -- add a markup pin for the `<br>`-split hint.
- `README.md:85-91,93-105,151-160,162-173` -- controls tables; Gapwing gets its best line, Snake/Stackfall Space rows gain "start".
- `docs/CODEBASE_MAP.md:238-254,256+,325-340,342-357,416-446` -- module sections and test notes (Gapwing Persistence currently "None (by spec)"; Snake purpose says "No ready screen").

## Tasks & Acceptance

**Execution:**
- `gapwing.html` -- add `BEST_KEY = 'gapwing-best'`, load `best`, save in `die()` when beaten; draw `Best: N` on ready and over screens (shift the restart hint down); add `Best: N.` to the over status -- persistence like the other games.
- `minefield.html` -- split `#hint` into four `<br>`-separated lines -- readable hint.
- `snake.html` -- top-level `let started = false` (not touched by `reset()`); `step()` returns while not started; `onKey` turns Space into a start while not started and ignores other keys; ready overlay and status; hint `Space: start / restart after game over` -- Space to start.
- `stackfall.html` -- same `started` flag; non-repeat Space starts without dropping; ready overlay over the board and status; hint `Space: start / hard drop` -- Space to start.
- `tests/test-gapwing.mjs`, `tests/test-snake.mjs`, `tests/test-stackfall.mjs`, `tests/test-minefield.mjs` -- cover every matrix row -- regression guard.
- `README.md`, `docs/CODEBASE_MAP.md` -- update the controls, module sections and test notes listed in the Code Map -- docs stay accurate.

**Acceptance Criteria:**
- Given any of the four games is opened in a browser, when the page loads, then no console error appears and the hint and canvas text match the matrix.
- Given the full test command from `CLAUDE.md`, when it runs, then all thirteen suites pass.

## Design Notes

`started` lives outside `reset()` on purpose: restart keys are already an explicit "start", and the many tests that call `reset()` then `step()` keep working once each loaded instance sets `started = true`.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: every suite prints its pass line.

## Spec Change Log

## Review Triage Log

### 2026-12-01 — Review pass
- verdicts: 26 findings — high 0, medium 3, low 16, false 7, maybe-false 0
- findings:
  - `[low]` `[patch]` Blind: Gapwing over-status test uses score = best, so a swapped score/best would pass — added a below-best status assert (best 15, score 9).
  - `[low]` `[reject]` Blind: a tie with the best is untested — `score > best` leaves the store alone on a tie either way; no user-visible defect, and an extra test pins nothing new.
  - `[medium]` `[patch]` Blind: Gapwing `die()` overwrites a higher best saved by another tab — `die()` now re-reads storage first like Snake's `end()`; test raises the store to 20 after load and keeps it.
  - `[low]` `[reject]` Blind: `Number(...) || 0` accepts `Infinity`/negative/fractional stored values — needs a hand-edited store; Snake, Echopad, Molebop and Twofold use the same read; fix adds guards.
  - `[low]` `[patch]` Blind: README game table Gapwing row doesn't mention the saved best — row updated.
  - `[low]` `[patch]` Blind: CODEBASE_MAP tree lines for gapwing/snake/stackfall stale — updated.
  - `[low]` `[patch]` Blind: the "nothing until `started`" gotcha sits only in the Snake bullet — added to the Stackfall bullet.
  - `[low]` `[patch]` Blind: Snake starts on a repeat Space, Stackfall doesn't — Snake now checks `!e.repeat`; test added.
  - `[low]` `[patch]` Blind: preventDefault before the start untested; map Input rows omit "before the start" — counted-preventDefault tests on fresh loads in both games; rows updated.
  - `[low]` `[patch]` Blind: README doesn't say which keys wait for the start — one clause each for Snake and Stackfall.
  - `[low]` `[patch]` Blind: Snake hint "Space: start / restart after game over" ambiguous — now "Space: start, or restart after game over".
  - `[false]` `[reject]` Blind: Gapwing shows "Best: 0" on a first visit — Molebop, Echopad and Twofold show Best 0 too; that is the shared convention.
  - `[false]` `[reject]` Blind: diff leaves out the spec file — by workflow design the spec goes only to the edge-case layer.
  - `[low]` `[reject]` Edge: stored `Infinity`/negative best — same as the Blind finding above; same reason.
  - `[medium]` `[patch]` Edge: cross-tab best overwrite — same root cause as the Blind finding; same fix.
  - `[low]` `[patch]` Edge: Snake repeat Space starts the run — same fix as the Blind finding.
  - `[low]` `[patch]` Edge: Stackfall first-frame guard test runs on an unstarted instance — instance now sets `started = true` before `frame(1000)`.
  - `[low]` `[patch]` Verification gap: first-frame guard test no longer tests anything — same fix as the Edge finding.
  - `[low]` `[patch]` Verification gap: preventDefault before the start untested — same fix as the Blind finding.
  - `[false]` `[reject]` Intent: best not shown while flying, unlike Molebop's box and Snake's live High — Gapwing has no DOM HUD and its in-flight HUD is one centred score by design; the best is shown where runs start and end, and the storage behaviour matches the others. No bad outcome.
  - `[medium]` `[patch]` Intent: no cross-tab re-read (Snake's handling) — same root cause as the Blind finding; same fix.
  - `[false]` `[reject]` Intent: in-flight score not labelled like other games — the score readout is untouched by this change and not part of score management.
  - `[low]` `[reject]` Intent: Minefield's third hint line can still wrap within itself on a narrow phone — items now break only between each other, as asked; wrapping inside one long item is normal text flow, and preventing it needs new CSS.
  - `[false]` `[reject]` Intent: restart could show the ready screen again — the restart is already an explicit key press (Space in Snake), so "press Space to start" holds; no bad outcome.
  - `[false]` `[reject]` Intent: arrows/P/T ignored before start is a spec choice — consistent with "press Space to start"; no bad outcome.
  - `[false]` `[reject]` Intent: tests exercise vm stubs, not a real browser — that is the project's established test surface; real-browser check listed as residual risk.

## Auto Run Result

Status: done

**Summary:** Gapwing now keeps a best score in `localStorage['gapwing-best']` (read at load, re-read and saved in `die()` when beaten), shown on the ready and game-over screens and in the game-over status. Minefield's hint is four `<br>`-separated lines. Snake and Stackfall wait on a "Press Space to start" overlay at page load; only a fresh Space starts (Stackfall's starting press does not hard-drop); restarts play at once.

**Files changed:**
- `gapwing.html` — best score load/save/display.
- `minefield.html` — hint split into four lines.
- `snake.html` — `started` flag, ready overlay/status, hint wording.
- `stackfall.html` — `started` flag, ready overlay/status, hint wording.
- `tests/test-gapwing.mjs`, `tests/test-minefield.mjs`, `tests/test-snake.mjs`, `tests/test-stackfall.mjs` — matrix coverage plus review-pass tests.
- `README.md`, `docs/CODEBASE_MAP.md` — controls, module sections, tree, gotchas, test notes.

**Review findings:** 26 findings. Patched: 9 entries (1 medium: cross-tab best overwrite; 8 low: status assert, README row, map tree, Stackfall gotcha, Snake repeat Space, preventDefault-before-start tests, README key notes, Snake hint, first-frame test). Deferred: none. Rejected: tie test (low, no defect), non-finite stored best ×2 (low, hand-edited store, shared pattern), Minefield in-item wrap (low, normal flow), and 7 false (Best 0 convention, spec excluded from diff by design, no in-flight best, in-flight label, restart ready screen, keys ignored before start, vm test surface).

**Follow-up review recommended:** false — first pass patched 0 high and 1 medium.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 13 suites pass after the patches.

**Residual risks:** not opened in a real browser; canvas text positions (Gapwing `Best` at y 325/380, Snake/Stackfall 26px overlay text) unchecked visually.
