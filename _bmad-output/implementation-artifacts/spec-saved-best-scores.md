---
title: 'Saved best score in every game with a score, as a rule for new games'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_revision: '7f6bceff74126bf2846a5f4dd3843a6a8e78f08a'
review_loop_iteration: 0
followup_review_recommended: false
context: []
warnings: ['multiple-goals', 'oversized']
deferred:
  - summary: >-
      CLAUDE.md and the README new-game bullet state the `<name>-best` key with no note that Snake (`snakeHighScore`) and Twofold (`twofoldBest`) keep older keys, so an agent following the rule could rename them and wipe saved records.
    evidence: |-
      Only docs/CODEBASE_MAP.md's "Saved best" convention names the two exceptions. The fix edits agent-context files (CLAUDE.md), which this workflow defers.
    location: >-
      CLAUDE.md shared-shape list, README.md "Adding a game"
    severity: low
---

<intent-contract>

## Intent

**Problem:** Bricklash, Stackfall and Wordfall show a score but forget it, while Echopad, Gapwing, Molebop, Snake and Twofold keep a best in `localStorage`. Molebop, Echopad and Twofold also save without re-reading the store, so a second tab can overwrite a higher record (deferred in `spec-game-polish-scores-hints-start.md`). Nothing tells future games to keep a best.

**Approach:** Give the three games Gapwing's best-score pattern (read at load, re-read then save when beaten, every access in try/catch), shown on their screens and in the game-over `#status`. Add the re-read to the three older savers. Write the rule into `CLAUDE.md` and the map's Conventions so new games follow it.

## Boundaries & Constraints

**Always:** keys `bricklash-best`, `stackfall-best`, `wordfall-best`; the best lives outside `reset()`; `render()` stays read-only; blocked, missing or throwing storage gives best 0 and the in-memory best still rises; save only when the score beats the re-read best; README and `docs/CODEBASE_MAP.md` describe the new behaviour; new-game rule wording names the key form `<name>-best`, the re-read, try/catch, and showing the best at game over and in `#status`.

**Never:** no best for games without a points score (Crossline, Dropfour, Minefield, Pairflip, Rallyline: tallies, times, moves and match points are not a score here); no per-language best in Wordfall (one best for both lists); no renaming Snake's `snakeHighScore` or Twofold's `twofoldBest` keys (would drop saved records); no new shared helper file (games stay self-contained).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Load | store `'<game>-best' = '12'` | `best` 12; Bricklash serve screen, Stackfall side panel, Wordfall ready screen draw `Best: 12` | junk → 0; throwing or missing storage → 0 |
| Beat best | best 12, game ends with score 15 | store `'15'`; over screen draws `Best: 15`; over status carries the best | throwing `setItem`: best still 15 in memory |
| Below best | best 15, game ends with 9 | store unchanged; over screen `Best: 15` | — |
| Other tab | store raised to 20 after load, game ends with 15 | best 20, store stays `'20'` | stored junk after load → re-read as 0, in-memory best kept |
| Bricklash over status | score 50, best 50 | `Game Over. Score: 50. Best: 50. Press Space or click to play again.` | — |
| Stackfall over status | score 70, best 70 | `Game over. Score: 70. Best: 70. Press R to restart.` | — |
| Wordfall over status | score 7, best 7 | `Game over. Score 7, best 7, W words per minute, accuracy A%. Next language: …` | — |
| Molebop / Echopad / Twofold other tab | store raised above the in-memory best after load, then a new score between the two | stored higher value kept, in-memory best raised to it | — |

</intent-contract>

## Code Map

- `gapwing.html:54-58,84-90` -- reference: `BEST_KEY`, top-level `best` read at load, re-read + save in `die()`.
- `bricklash.html:57,63-69,144-148` -- state, `reset()`, `loseLife()` (sets `state = 'over'` on the last life: save here). Render `:246-265`: serve title 320 / hint 360; over `Game Over` 290, `Score:` 330, restart 370; status at 263-265.
- `stackfall.html:63-64,90-95` -- state, `spawn()` sets `over = true` (both lock and hold respawns end here: save here). Render: side panel lines 330/360/390 (`:213-215`), over overlay `Score:` 300, restart 335 (`:226-229`), status `:232`.
- `wordfall.html:88,110-120` -- state; `step()` sets `state = 'over'` when `!lives` (save here). Render ready `:222-229` (title 220, language 300, Enter 350), over `:230-243`, status `:244-246`.
- `molebop.html:125-134` (`end()`), `echopad.html:166-169` (`press()` round complete), `twofold.html:219-222` (`move()`) -- add Gapwing's re-read line before `if (... > best)`.
- `tests/test-gapwing.mjs:242-282` -- best-score test block to mirror (`memStorage`, other-tab, write-throws, junk-after-load, throwing/missing store).
- `tests/test-bricklash.mjs:190,334` -- over text and status asserts to update. `tests/test-stackfall.mjs:17-21` bans `localStorage` (drop that half), `:353,433` over overlay and status. `tests/test-wordfall.mjs:254-255` over texts, `:326+` status.
- `tests/test-molebop.mjs:363-383`, `tests/test-echopad.mjs:68+`, `tests/test-twofold.mjs:459-482` -- existing best blocks; add an other-tab case to each.
- `CLAUDE.md` "New games follow the shared shape" list -- add the rule bullet; list text for Bricklash/Stackfall/Wordfall stays as is.
- `docs/CODEBASE_MAP.md` -- Conventions `:512-526` (rule), tree `:111-125`, Bricklash/Stackfall/Wordfall Purpose/State/Logic/Render/Persistence/A11y rows, Molebop/Echopad/Twofold Persistence rows, test notes, tree line for this spec.
- `README.md` -- game table rows for the three games, Stackfall `:175` ("There is no high score"), Bricklash and Wordfall rule paragraphs.
- `spec-bricklash-brick-breaker.md`, `spec-stackfall-puzzle.md`, `spec-wordfall-typing-game.md` -- append a superseded entry to their Spec Change Logs (they say no persistence).

## Tasks & Acceptance

**Execution:**
- `bricklash.html` -- `BEST_KEY`, `best`; save in `loseLife()`; `Best: N` on the serve screen (below the hint) and the over screen (between score and restart); best in the over status.
- `stackfall.html` -- same; save when `spawn()` sets `over`; `Best: N` panel line under Level and on the over overlay; best in the over status.
- `wordfall.html` -- same; save where lives hit 0; `Best: N` on the ready and over screens; `best B` in the over status.
- `molebop.html`, `echopad.html`, `twofold.html` -- re-read the store before comparing.
- `tests/test-bricklash.mjs`, `tests/test-stackfall.mjs`, `tests/test-wordfall.mjs` -- cover every matrix row; update changed strings.
- `tests/test-molebop.mjs`, `tests/test-echopad.mjs`, `tests/test-twofold.mjs` -- other-tab case.
- `CLAUDE.md`, `docs/CODEBASE_MAP.md`, `README.md`, three old specs -- rule and docs as listed in the Code Map.

**Acceptance Criteria:**
- Given the full test command from `CLAUDE.md`, when it runs, then all thirteen suites pass.
- Given Bricklash, Stackfall or Wordfall opened in a browser, when a game ends and the page reloads, then the best from that game shows with no console error.
- Given `CLAUDE.md`, when a new game with a score is specced, then its shared-shape list requires a saved best.

## Design Notes

Same code in each game (copy, no shared file):

```js
const BEST_KEY = 'stackfall-best';
let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
// at game end:
try { best = Math.max(best, Number(localStorage.getItem(BEST_KEY)) || 0); } catch {}
if (score > best) { best = score; try { localStorage.setItem(BEST_KEY, String(best)); } catch {} }
```

"Score" means a points counter the game shows as Score/round; time, moves, win tallies and match points don't count, so the five games without one stay unchanged.

## Verification

**Commands:**
- `for f in tests/test-*.mjs; do node "$f" || exit 1; done` -- expected: every suite prints its pass line.

## Spec Change Log

## Review Triage Log

### 2026-12-01 — Review pass
- verdicts: 26 findings — high 0, medium 0, low 20, false 6, maybe-false 0
- findings:
  - `[low]` `[patch]` Verification gap (other): map "Saved best" convention claims every scored game re-reads at game end and shows the best in the over `#status`, but Echopad/Twofold save mid-game and Snake/Twofold status carry no best — convention reworded for new games, exceptions named.
  - `[false]` `[reject]` Intent: the points-only scope line is chosen, not given — the intent says "score"; Minefield and Pairflip show time and moves, Crossline a tally, Rallyline match points to a fixed 7 where a best is always 7. Before this run the user was offered score vs fastest-time games and answered "if there is a score".
  - `[false]` `[reject]` Intent: the rule carries the narrow reading forward to future games — same reading as above; the rule names the excluded games, so it is unambiguous.
  - `[false]` `[reject]` Intent: tests run in the vm harness, not a real browser — that is the project's test surface; the browser check is listed as residual risk (no Chromium on this machine).
  - `[false]` `[reject]` Intent: the rule is prose no test enforces — the intent asks for a rule, not a check; CLAUDE.md is loaded into every agent session here.
  - `[false]` `[reject]` Intent: re-read in three existing games goes beyond the intent — "save the best one" includes not losing it to another tab; tested, no bad outcome.
  - `[low]` `[reject]` Edge: negative, fractional or `Infinity` stored best — carried — needs a hand-edited store; all seven games share the read; the fix adds guards.
  - `[low]` `[reject]` Edge: two tabs ending in the same instant can still race between get and set — no localStorage fix closes it; the window is sub-millisecond.
  - `[low]` `[patch]` Edge: Stackfall panel `Best` falls below the live Score mid-game — panel draws `Math.max(best, score)` (Snake's live High pattern); test added.
  - `[low]` `[reject]` Edge: pre-game screens show a stale best after another tab raises it — carried — display only; save re-reads; fix adds a `storage` listener.
  - `[low]` `[reject]` Edge: Echopad strict game-over text can show a best below another tab's — display only, needs two tabs mid-game; fix adds another re-read path.
  - `[low]` `[patch]` Edge (claim): rule says re-read at game end, Echopad re-reads on round completion — same root cause as the convention finding; same fix.
  - `[low]` `[patch]` Edge (claim): map says Twofold re-reads on every scoring move — reworded to every move that changes the board.
  - `[false]` `[reject]` Blind: new spec missing from the diff — by workflow design the spec goes only to the edge-case layer.
  - `[low]` `[patch]` Blind: Echopad, Molebop, Twofold specs not marked superseded (Echopad logs the re-read as rejected) — superseded entries appended, quoting the old text.
  - `[low]` `[patch]` Blind: rule broken by Snake and Twofold status — same root cause as the convention finding; same fix.
  - `[low]` `[defer]` Blind: CLAUDE.md and README don't name the Snake/Twofold key exceptions — fix edits CLAUDE.md, an agent-context file; deferred.
  - `[low]` `[reject]` Blind: "points score" wrongly excludes Rallyline — Rallyline is first to 7, so a best would always be 7; CLAUDE.md names it among the games that keep none, so no reader is misled.
  - `[low]` `[patch]` Blind: rule says re-read at game end, Echopad and Twofold don't — same root cause as the convention finding; same fix.
  - `[low]` `[patch]` Blind: Twofold Persistence wording wrong — same as the Edge claim; same fix.
  - `[low]` `[reject]` Blind: Stackfall top-out via `lock()` or `hold()` untested — both reach game over only through `spawn()`, where the save is and which the tests drive; extra tests pin nothing new.
  - `[low]` `[reject]` Blind: Bricklash non-final life loss and between-lives serve best untested — `loseLife()` returns before the save when lives remain, and the serve branch draws Best regardless of lives; visible by reading.
  - `[low]` `[reject]` Blind: no guard on the number read from storage — same as the Edge finding; same reason.
  - `[low]` `[reject]` Blind: best-score test block copied into three files — each test file is self-contained by project convention (Gapwing, Molebop, Twofold each have their own `memStorage`); a shared suite is a refactor nobody asked for.
  - `[low]` `[patch]` Blind: two parentheticals in a row in three map Persistence rows — "(in …)" moved next to the re-read clause.
  - `[low]` `[reject]` Blind: line numbers in old-spec change-log entries go stale — change-log entries are snapshots tied to a revision; the new Echopad/Molebop/Twofold entries quote text instead.

## Auto Run Result

Status: done

**Summary:** Bricklash, Stackfall and Wordfall now keep a best score in `localStorage` (`bricklash-best`, `stackfall-best`, `wordfall-best`): read at load, re-read at game end, saved only when beaten, every access in try/catch. Shown on the Bricklash serve and over screens, the Stackfall side panel (live) and over overlay, the Wordfall ready and over screens, and in each game-over `#status`. Echopad, Molebop and Twofold re-read the store before saving, so another tab's higher record survives (closes the item deferred in `spec-game-polish-scores-hints-start.md`). The rule for new games is in `CLAUDE.md`, the README "Adding a game" list and the map's Conventions.

**Files changed:**
- `bricklash.html`, `stackfall.html`, `wordfall.html` — best load/save/display.
- `echopad.html`, `molebop.html`, `twofold.html` — re-read before save.
- `tests/test-bricklash.mjs`, `tests/test-stackfall.mjs`, `tests/test-wordfall.mjs` — best-score blocks, updated over strings.
- `tests/test-echopad.mjs`, `tests/test-molebop.mjs`, `tests/test-twofold.mjs` — other-tab case.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` — rule and docs.
- six older game specs — superseded change-log entries.

**Review findings:** 26 findings. Patched: 5 entries (all low: map convention wording ×4 rows, Stackfall live panel best, Twofold persistence wording ×2 rows, map parentheticals, superseded entries in three specs). Deferred: 1 (key exceptions not named in CLAUDE.md/README). Rejected: 10 low and 6 false, each with its reason above.

**Follow-up review recommended:** false — patched high 0, medium 0, low 5.

**Verification:** `for f in tests/test-*.mjs; do node "$f" || exit 1; done` — all 13 suites pass after the patches. The implementer reports the new tests fail on all six games with the game changes stashed.

**Residual risks:**
- Not opened in a real browser (no Chromium here): new canvas text positions (Bricklash Best y 400/365, Stackfall panel y 420 and overlay 335/375, Wordfall 400 and 365/410/445) unchecked visually.
- Stored `Infinity`/negative values are not guarded (shared pre-existing read).
