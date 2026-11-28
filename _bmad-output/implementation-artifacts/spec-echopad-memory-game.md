---
title: 'Echopad: a repeat-the-pattern tone memory game'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_revision: 'de9c7f4a9f6ca3ffa8c87f7a53be919e059b583d'
review_loop_iteration: 0
followup_review_recommended: true
context: ['{project-root}/CLAUDE.md', '{project-root}/docs/CODEBASE_MAP.md']
warnings: ['oversized']
deferred: []
---

<intent-contract>

## Intent

**Problem:** The repo has no sequence-memory game: one where the game plays a growing pattern of lights and tones and the player repeats it.

**Approach:** Add `echopad.html`, an original DOM game (no canvas) in the Molebop shape: four tone pads in a 2x2 grid, a growing random sequence played back at 600 ms on / 200 ms gap, repeated by click/tap or keys 1-4. Wrong pad ends the game with an error tone. It also has a saved best round, a speed-up after round 5 and a Strict toggle. Add `tests/test-echopad.mjs` and list the game everywhere games are listed.

## Boundaries & Constraints

**Always:** one bare `<script>`; top-level `let` state; `reset()`, `step(dt)`, read-only `render()`; `onKey(e)` on `e.code`; listeners on `document` only; rAF `frame` loop with a 100 ms dt cap that renders only when what it shows changes. All timing runs through `step(dt)`, never `setTimeout`/`setInterval`. Tones come from Web Audio `OscillatorNode` + `GainNode` with a short release ramp (no click). The `AudioContext` is created or resumed inside Start (a user gesture). Every audio call sits in `try`, so a page without audio still plays silently. `localStorage` reads and writes are in `try`. Pads are `<button>`s with `aria-label`; `#status` is `aria-live="polite"`.

**Never:** the name "Simon", its round four-quadrant look or its green/red/yellow/blue layout; audio files, `<audio>`, canvas, external assets; a pause, difficulty menu, extra modes, time limit per press.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior |
|----------|--------------|---------------------------|
| Open page | load | phase `ready`; panel with Start and a how-to message; Round 0, Best from storage |
| Start | click `#start`, or Space/Enter/NumpadEnter while `ready`/`over` (no repeat, no modifiers) | new sequence of 1 random pad (`Math.floor(Math.random()*4)`); phase `show`; panel hidden; `preventDefault` on the key |
| Playback | phase `show` | 800 ms lead-in, then each item lit for ON ms with its tone, GAP ms dark; ON/GAP = 600/200 for rounds 1-5, 400/150 from round 6. When the last item goes dark, phase `input`, pos 0 |
| Same pad twice | sequence `[2,2]` | two separate lights and two tones, dark gap between |
| Locked input | pad press during `show`, `ready` or `over` | ignored: no tone, no state change |
| Correct press | pad `seq[pos]` in `input` | tone for 250 ms, pad lit 250 ms, pos+1 |
| Round complete | last correct press | best = max(best, round), saved to `echopad-best`; one random pad appended; phase `show` from the lead-in (the press flash finishes first) |
| Wrong press, Strict on (default) | any other pad | error tone (sawtooth, low, 500 ms); phase `over`; panel shows `Wrong pad! You reached round N. Best: B.` |
| Wrong press, Strict off | any other pad | error tone; same sequence replays from the lead-in, round unchanged; status `Wrong pad. Round N again: watch` |
| Strict toggle | `change` on `#strict` | `strict = checked`; read at the moment of a mistake, so it can change mid-game |
| Keys | Digit1-4, Numpad1-4 | pads 1-4 (top-left, top-right, bottom-left, bottom-right); repeats and modifier chords ignored |
| Focused pad + Enter/Space in `input` | native click with `detail` 0 | one press; pointer presses act on `pointerdown` (button 0) only, so a click after a pointerdown does not press twice |
| Space on focused `#strict` | keydown | native toggle; does not start a game |
| Storage | missing, throwing or junk value | best 0, game plays |
| No Web Audio | `AudioContext` undefined | game plays silently |

</intent-contract>

## Code Map

- `molebop.html` -- closest model: DOM buttons built in the script, `setText` change-only writes, `$` helper, panel `hidden`/board `inert`, `shown()` + `frame` render-on-change, Space/Enter start, `pointerdown` press and `click` with `detail === 0` for keyboard, guarded `localStorage` best.
- `rallyline.html` -- `#ai`/`#two` controls read through a `document` listener with `autocomplete="off"`; Space on a focused checkbox (here: leave it native).
- `tests/harness.mjs` -- `load(file, globals)`; pass `document`, `Math`, `requestAnimationFrame`, `localStorage`, `AudioContext` stubs via `globals`.
- `tests/test-molebop.mjs` -- `makeDoc()` with write counter, queued `Math.random` stub, `memStorage`: copy these patterns.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- game lists, test command, controls and map sections; Echopad goes between Bricklash and Gapwing.

## Tasks & Acceptance

**Execution:**
- `echopad.html` -- create the game per the matrix -- the feature.
- `tests/test-echopad.mjs` -- assert every matrix row, markup rules, rAF wiring, dt cap, read-only `render()`, change-only writes, recorded tones (frequency, type, duration) through an `AudioContext` stub -- repo rule: each game has a self-check.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- add Echopad in alphabetical order (lists, counts, test command, play link, controls, map tree/diagram/module/test/gotcha/navigation) -- repo rule.

**Acceptance Criteria:**
- Given the page is open in a browser, when the player presses Start, then pad lights and tones play the sequence and only afterwards do clicks and keys 1-4 count.
- Given the player completes round 3 and reloads, then Best shows 3.
- Given round 6 starts, then each item is lit 400 ms with 150 ms gaps.
- Given four pads, then each plays a different tone frequency, and the error tone differs from all of them.

## Spec Change Log

## Review Triage Log

### 2026-11-28 — Review pass
- verdicts: 31 findings — high 0, medium 2, low 22, false 7, maybe-false 0
- findings:
  - `[false]` `[reject]` (intent-alignment) "best round" could mean the round reached, so "You reached round 3. Best: 2." reads oddly — the spec's Design Notes and matrix fix best as the highest round fully repeated; the end text is the matrix's own wording.
  - `[false]` `[reject]` (intent-alignment) the 800 ms lead-in adds time beyond 600/200 — each item still runs 600 on / 200 gap; the lead-in only separates the player's last press from playback.
  - `[false]` `[reject]` (intent-alignment) "speed up after round 5" could mean a gradual ramp — one step at round 6 is a full reading of "after round 5"; nothing in the intent asks for more.
  - `[false]` `[reject]` (intent-alignment) strict could default off (freeCodeCamp style) — the intent's core rule "wrong pad = game over" holds only with strict on by default, which the diff does.
  - `[false]` `[reject]` (intent-alignment) original look and the ban on the name go against "Simon-style" — "-style" asks for the mechanics; the repo builds original games only.
  - `[false]` `[reject]` (intent-alignment) test, docs and spec files go beyond "a single HTML file" — the game is one self-contained file; tests and listings are repo rules in CLAUDE.md.
  - `[false]` `[reject]` (intent-alignment) tests run in node:vm with stubs, not a browser — no bad outcome is claimed; audio and timing logic are covered through the stub, and browser feel is the spec's manual check.
  - `[low]` `[patch]` (intent-alignment) map lists the spec as `in-progress` while the spec is `in-review` — map entry set to `done, one review pass logged`.
  - `[medium]` `[patch]` (verification-gap) the press flash ending during `input` is never checked through `frame`; a mutant `shown()` passed — rAF test added that presses a non-final pad and asserts the `lit` class goes away.
  - `[low]` `[patch]` (verification-gap) `reset()` clearing `retry` is unpinned; a mutant passed — test added: Strict off miss, Strict on miss, Start, status `Round 1: watch`.
  - `[low]` `[patch]` (verification-gap) spec status mismatch in the map — same fix as the intent-alignment row.
  - `[medium]` `[patch]` (blind-hunter) no end lock: Enter on a focused pad or a quick tap can restart before the end screen is read — 500 ms lock in `over`, counted in `step()`, as in Molebop; tested.
  - `[low]` `[patch]` (blind-hunter) focus drops to body when the focused pad goes inert at game over — focus moves to `#start` on game over; tested.
  - `[low]` `[reject]` (blind-hunter) Numpad 1-4 do not follow the keypad's physical layout — the matrix maps Numpad1-4 to pads 1-4 in reading order; the fix edits this spec.
  - `[low]` `[reject]` (blind-hunter) on AZERTY, Shift+digit is ignored, so only the numpad works there — the matrix says modifier chords are ignored; the fix edits this spec.
  - `[low]` `[patch]` (blind-hunter) a late frame plays the full ON tone, outlasting the light by up to one frame — tone gets the remaining lit time; tested with a late frame.
  - `[low]` `[reject]` (blind-hunter) with Strict off a game cannot end without a reload — turning Strict on and missing once ends it; a restart control is new surface no one asked for.
  - `[low]` `[reject]` (blind-hunter) no visual cue on a mistake, and the last correct pad may stay lit up to 250 ms under the end panel — the error tone and `#status` mark the mistake; the panel covers the pads; a cue needs new state.
  - `[low]` `[patch]` (blind-hunter) pad labels are only `Pad N`, with no position — labels name the position (`Pad 1, top left`); a live play-by-play stays out of scope.
  - `[low]` `[patch]` (blind-hunter) pads show no number for the 1-4 keys — the digit is shown on each pad.
  - `[low]` `[patch]` (blind-hunter) spec status mismatch in the map — same fix as the intent-alignment row.
  - `[low]` `[reject]` (blind-hunter) map `total_tokens` is an estimate — sibling refreshes estimate too; re-running Cartographer is more than a correction for a number nobody reads.
  - `[low]` `[patch]` (blind-hunter) distinct-tones test compares against a hard-coded 110 — compares against the recorded error tone.
  - `[low]` `[patch]` (blind-hunter) dead `let n = g.w.n;` and extra `render()` calls in the render test — removed.
  - `[low]` `[patch]` (blind-hunter) no tests for focus at game over, Shift digits, lingering lit and late-frame tone length — tests added for the patched paths (focus, tone length); Shift and lingering lit are rejected above.
  - `[low]` `[patch]` (edge-case-hunter) a context suspended after Start stays silent — `press()` resumes a non-running context; tested.
  - `[low]` `[reject]` (edge-case-hunter) a stored best of `Infinity`, negative or fractional shows as is — only reachable by hand-editing storage; the fix adds a guard.
  - `[low]` `[reject]` (edge-case-hunter) another tab's higher best can be overwritten — needs two tabs playing at once; the fix adds a re-read path.
  - `[low]` `[reject]` (edge-case-hunter) pressing the same pad again within 250 ms shows no new blink — the tone replays on each press, so feedback is there; a re-blink needs new state.
  - `[low]` `[reject]` (edge-case-hunter) Space in show/input with focus on body can scroll a short viewport — the page fits one screen at the supported widths; the fix adds a branch.
  - `[low]` `[patch]` (edge-case-hunter) focus drops to body when a focused pad goes inert — same fix as the blind-hunter focus row.

## Design Notes

Playback is computed from one timer, not queued events, so `step(dt)` stays testable: `t = timer - LEAD; k = floor(t / (ON+GAP))`; lit is `seq[k]` while `t - k*(ON+GAP) < ON`; a tone fires once when `k` passes `played`. Input opens at `t >= n*(ON+GAP) - GAP`. The 100 ms dt cap is below every ON and GAP, so no item can be skipped.

"Best round" is the highest round fully repeated, so a game over on round N can raise best to at most N-1.

Pad tones: 1 → 330 Hz, 2 → 392 Hz, 3 → 494 Hz, 4 → 587 Hz (sine); error 110 Hz sawtooth. Pads are rounded squares in coral, teal, amber and violet.

## Verification

**Commands:**
- `for t in tests/test-*.mjs; do node "$t" || break; done` -- expected: every suite prints its `all … tests passed` line, Echopad included.

**Manual checks (if no CLI):**
- Open `echopad.html`: the tones play from the first Start, input stays locked during playback, and Strict off replays after a mistake.

## Auto Run Result

**Summary:** Added Echopad, an original repeat-the-pattern tone memory game: four Web Audio tone pads in a 2x2 DOM grid, a growing random sequence (800 ms lead-in, then 600/200 ms per item, 400/150 from round 6), click/tap or keys 1-4 to repeat, error tone and game over on a wrong pad (Strict on, default) or a replay (Strict off), and a saved best round.

**Files changed:**
- `echopad.html` -- the game.
- `tests/test-echopad.mjs` -- node:vm self-check of every matrix row plus the review fixes, with DOM, `Math.random`, `localStorage` and `AudioContext` stubs.
- `CLAUDE.md`, `README.md`, `docs/CODEBASE_MAP.md` -- Echopad listed in alphabetical order (lists, counts, test command, play link, controls, map sections).
- `_bmad-output/implementation-artifacts/spec-echopad-memory-game.md` -- this spec.

**Review findings:** 31 findings (high 0, medium 2, low 22, false 7).
- Patched: 17 rows in 12 entries. Medium: 2 (end lock; flash-through-frame test). Low: 10 entries (focus to Start at game over, tone length on a late frame, position labels, digits on pads, resume on press, `retry` reset test, error-tone comparison, render-test cleanup, tests for the patched paths, map status).
- Deferred: none.
- Rejected: 7 false (intent readings the spec settles: best = rounds fully repeated, lead-in, single speed step, strict default on, original branding, repo files, stub-level tests) and 7 low: physical numpad layout and Shift+digit on AZERTY (the fix edits this spec); no restart in Strict off (Strict on + a miss ends it; a restart is new surface); no visual mistake cue (tone and status cover it); estimated map token count; hand-edited storage values; two-tab best race; no re-blink on a same-pad repeat within 250 ms (tone replays); Space scroll on a short viewport. Reasons are in the triage log.

**Follow-up review recommended: true.** Two medium entries were patched on this first pass. The unverified risk: the end lock and focus-to-Start changes alter how game over and restart behave, and were only checked through the stub. The same goes for autoplay and resume.

**Verification:** `for t in tests/test-*.mjs; do node "$t" || break; done` passes all 10 suites, Echopad included. The implementer's mutation checks fail the suite for each patched fix. A headless Firefox screenshot shows the layout and the pad digits.

**Residual risks:** the tones and playback feel have not been heard in a real browser. AudioContext autoplay and iOS resume are tested only through the stub. The white digit on the lit amber pad has the weakest contrast.

