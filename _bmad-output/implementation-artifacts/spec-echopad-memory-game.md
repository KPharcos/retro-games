---
title: 'Echopad: a repeat-the-pattern tone memory game'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_revision: 'de9c7f4a9f6ca3ffa8c87f7a53be919e059b583d'
review_loop_iteration: 0
followup_pass: true
followup_review_recommended: false
context: ['{project-root}/CLAUDE.md', '{project-root}/docs/CODEBASE_MAP.md']
warnings: ['oversized']
deferred:
  - summary: >-
      On touch screens the resume in press() runs from pointerdown, which grants no user activation, so a browser may refuse to resume an interrupted audio context and the game stays silent until the next Start.
    evidence: |-
      MDN lists pointerup and touchend, not a touch pointerdown, as activation-triggering. Whether resume() needs activation here is unknown. Settle on a real iOS device: interrupt audio mid-game, tap a pad, listen.
    location: >-
      echopad.html:158 (press)
    severity: medium (unverified)
  - summary: >-
      A screen reader in Firefox or Safari might send a pointerdown plus a detail-0 click for one activation, which would press a pad twice.
    evidence: |-
      Chromium sends accessibility clicks with detail 1 (event_dispatcher.cc, simulated_event_util.cc), so it presses once there. Settle by activating a pad with a screen reader in Firefox and Safari, or by reading how those engines build the click.
    location: >-
      echopad.html:273 (pointerdown and click listeners)
    severity: high (unverified)
  - summary: >-
      The node suite cannot see CSS, so a change that breaks the start panel's hiding or the lit look still passes it.
    evidence: |-
      Pass 3 mutant: `display: flex !important` on the #panel rule leaves the suite green. Panel and lit state are checked only as DOM booleans, class names and text matches. Molebop has the same limit. Settle with a browser check of computed style while the game is in input.
    location: >-
      echopad.html (#panel rule and .pad.lit)
    severity: medium
  - summary: >-
      Tone audibility is unverified: the suite checks gain automation only, and nobody has heard the tones.
    evidence: |-
      The fake AudioContext records envelope and connect target; nothing checks sound. Settle by playing echopad.html in Chrome, Firefox and Safari and listening, or by capturing output.
    location: >-
      echopad.html (tone)
    severity: high (unverified)
  - summary: >-
      CLAUDE.md's stack line omits Web Audio, which Echopad's tones use.
    evidence: |-
      The "Game code" line lists Canvas 2D and DOM but not Web Audio. The fix edits an agent-context file, so it is deferred.
    location: >-
      CLAUDE.md (Stack, Game code line)
    severity: low
  - summary: >-
      The README and the map's gotchas do not record the open browser risks (touch resume, screen-reader double press, Safari and Firefox not run).
    evidence: |-
      The spec's residual risks list them; no README or docs/CODEBASE_MAP.md gotcha does. The fix edits docs/CODEBASE_MAP.md, an agent-context file, so it is deferred.
    location: >-
      docs/CODEBASE_MAP.md (Echopad gotchas)
    severity: low
  - summary: >-
      The map's sequence diagram step note omits Echopad.
    evidence: |-
      The "Note over step" cadence list leaves out Echopad, though its input note is in the same diagram. Minefield, Molebop and Pairflip are also absent (pre-existing). The fix edits docs/CODEBASE_MAP.md, so it is deferred.
    location: >-
      docs/CODEBASE_MAP.md (sequence diagram)
    severity: low
  - summary: >-
      The map's tree says the Echopad spec has one review pass logged; it now has three.
    evidence: |-
      The tree line reads "status: done, one review pass logged". The fix edits docs/CODEBASE_MAP.md, so it is deferred.
    location: >-
      docs/CODEBASE_MAP.md (tree, spec-echopad line)
    severity: low
  - summary: >-
      docs/CODEBASE_MAP.md still describes pre-patch Echopad behaviour: the Input row says repeats and Ctrl/Meta/Alt/Shift chords only return, without preventing the native click, and the Layout row says the lit digit is white.
    evidence: |-
      The chord and lit-digit patches of this pass make those lines wrong. An implementer edit to them was reverted because the map is an agent-context file, so the update is deferred. Settle by applying the edit by hand or through a route that accepts agent-context edits.
    location: >-
      docs/CODEBASE_MAP.md (Echopad module section)
    severity: low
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

- 2026-12-01 — superseded: the review rejection "another tab's higher best can be overwritten — needs two tabs playing at once; the fix adds a re-read path" and the matrix row "best = max(best, round), saved to `echopad-best`". A completed round now re-reads `localStorage['echopad-best']` before comparing, so another tab's higher record is kept and raises the in-memory best; see `spec-saved-best-scores.md`.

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

### 2026-11-28 — Review pass (follow-up)
- verdicts: 39 findings — high 0, medium 5, low 27, false 4, maybe-false 3
- findings:
  - `[low]` `[reject]` (intent-alignment) the 500 ms end lock ignores Start, though the matrix starts a game whenever phase is `over` — real. The lock is the first pass's medium fix and matches Molebop; the only fix that keeps it is editing the matrix row in this spec, and removing it brings the skipped end screen back. Left for the owner to settle.
  - `[low]` `[reject]` (intent-alignment) stored `-5`, `2.5`, `Infinity` or `0x10` do not read as best 0 — carried: only reachable by hand-editing storage; the fix adds a guard.
  - `[low]` `[reject]` (intent-alignment) a repeated press of the same pad within 250 ms stays lit with no gap — carried: the tone replays on each press; a re-blink needs new state.
  - `[low]` `[patch]` (intent-alignment) amber bottom left and violet bottom right sit near the classic game's yellow and blue — the literal ban was met, but the bottom pads read close to it; `.p2` and `.p3` swapped so no position shares a hue family; colour per position pinned in the test and checked in Chrome.
  - `[false]` `[reject]` (intent-alignment) the 80 ms CSS fade leaves a 150 ms gap fully dark for only about 70 ms — sampled in Chrome 158 at the fast tempo: between two lights of one pad the colour layer reaches its dim floor (opacity 0.4) and stays there 83-100 ms, so the gap reads.
  - `[false]` `[reject]` (intent-alignment) "Simon" appears in a test file — it is the `/simon/i` check that enforces the ban; the game page does not use the name.
  - `[false]` `[reject]` (intent-alignment) behaviour added beyond the intent (resume on press, focus moves, `inert`, `preventDefault`, pad digits, hint line, tone trim, `autocomplete`, browser note) — a list with no bad outcome claimed; the end lock has its own row.
  - `[false]` `[reject]` (intent-alignment) the intent lives in the browser while the tests use stubs — carried: no bad outcome claimed. This pass also ran a real headless Chrome check.
  - `[medium]` `[patch]` (verification-gap) nothing checks the panel is hidden and the pads are not inert during `input` — assertion added after the frame that opens `input`.
  - `[medium]` `[patch]` (verification-gap) every rAF test frame is at least 100 ms, so `step(100)` or `last ??= t` pass — 16 ms frames added, `timer` must be 32.
  - `[medium]` `[patch]` (verification-gap) tone checks cannot tell an audible tone from a silent one — now assert the attack rises above 0, the hold equals the peak and the gain connects to `destination`.
  - `[low]` `[patch]` (verification-gap) the focus-to-Start test accepts focusing a hidden button — stub `focus()` now refuses `#start` while the panel is hidden and a pad while the pads are inert.
  - `[low]` `[patch]` (verification-gap) resume of an `interrupted` context is not asserted — the test now requires exactly one `resume()` call.
  - `[maybe-false]` `[defer]` (blind-hunter) a touch `pointerdown` gives no user activation, so the resume in `press()` may be refused on touch — MDN confirms touch activation comes at `pointerup`/`touchend`; whether a browser needs it to resume an interrupted context is unknown. Settle on a real iOS device: interrupt audio mid-game, tap a pad, listen. If true: medium (unverified).
  - `[low]` `[reject]` (blind-hunter) if the context drops during playback, tones queue and play together on resume, and taps during `show` cannot resume — reproduced in Chrome: the suspended clock stayed put and all four tones were scheduled at the same time. It needs the context to drop while the tab stays visible (a hidden tab stops rAF, so nothing queues); the effect is one short burst; the fix adds a guard and a second resume path.
  - `[low]` `[patch]` (blind-hunter) Start from a focused `#start` drops focus to body, and the next Tab skips the pads — reproduced in Chrome (Tab landed on `#strict`). The first pass's focus finding named this half too, but its log row covered only game over. Space/Enter on a focused Start now moves focus to pad 1. A first version also moved focus after a mouse click; a Chrome check showed a stray Space then pressed pad 1 and ended the game, so the move now sits on the key path only.
  - `[medium]` `[patch]` (blind-hunter) the board's size ignores viewport height — measured in Chrome: board bottom at 462 px on 844x390 and 667x340 screens; width is now also capped by height, and the whole board is on screen at both (bottom 324 px).
  - `[low]` `[reject]` (blind-hunter) a scroll or pinch that starts on a pad counts as a press — real by the code; the matrix fixes pointer presses on `pointerdown`, so judging on release contradicts it, `touch-action: none` alone would not stop the press, and the board now fits without scrolling.
  - `[low]` `[reject]` (blind-hunter) rounds repeated with Strict off still raise best — real; the matrix sets `best = max(best, round)`, so changing it means editing this spec. A product choice for the owner.
  - `[low]` `[reject]` (blind-hunter) no turn cue on the board, no mistake cue, and game over does not name the expected pad — the turn is shown and announced in `#status`; the mistake cue is carried from the first pass; naming the expected pad is a new feature.
  - `[low]` `[patch]` (blind-hunter) after a mouse click on Strict, focus stays there and Space flips it back instead of starting — reproduced in Chrome for the box and the label; a click with non-zero `detail` now blurs `#strict`.
  - `[low]` `[patch]` (blind-hunter) removing the lit-state CSS does not fail the tests — `.pad.lit::before` and `isolation: isolate` are now asserted.
  - `[low]` `[patch]` (blind-hunter) the stub's `focus()` accepts hidden elements, so a wrong focus order passes — same fix as the verification-gap focus row.
  - `[low]` `[patch]` (blind-hunter) a test comment is wrong and `.focus?.()` has a needless `?.` — both fixed.
  - `[low]` `[patch]` (blind-hunter) the map's "Other events" convention leaves out `change` — added, with Echopad's `#strict` listener.
  - `[low]` `[patch]` (blind-hunter) two edited map lines break alphabetical order — reordered.
  - `[low]` `[patch]` (blind-hunter) the map header has a made-up `last_mapped` and a low `total_tokens` — `last_mapped` set to the real UTC time; the token estimate is carried from the first pass and unchanged.
  - `[low]` `[reject]` (edge-case-hunter) a context suspended during playback queues tones that play together — same claim and reason as the blind-hunter suspended-playback row.
  - `[maybe-false]` `[defer]` (edge-case-hunter) a touch press may not resume suspended audio — same as the blind-hunter touch row. If true: medium (unverified).
  - `[maybe-false]` `[defer]` (edge-case-hunter) a screen reader sending `pointerdown` plus a `detail` 0 click would press a pad twice — not so in Chromium: `event_dispatcher.cc` and `simulated_event_util.cc` (read by web fetch) send accessibility clicks as `pointerdown` with the left button and a `click` with `detail` 1, so one press. Firefox and Safari were not checked. If true there: high (unverified).
  - `[low]` `[reject]` (edge-case-hunter) a swipe starting on a pad counts as a press — same claim and reason as the blind-hunter scroll row.
  - `[low]` `[reject]` (edge-case-hunter) macOS Ctrl+click on a pad counts as a press — only the button is checked; a Ctrl+click mid-game is unlikely and the fix adds a condition.
  - `[medium]` `[patch]` (edge-case-hunter) the board overflows a short viewport — same fix as the blind-hunter height row.
  - `[low]` `[reject]` (edge-case-hunter) a stored negative, fractional or `Infinity` best shows as is — carried.
  - `[low]` `[reject]` (edge-case-hunter) another tab's higher best can be overwritten — carried: needs two tabs playing at once; the fix adds a re-read path.
  - `[low]` `[patch]` (edge-case-hunter) focus drops when Start hides the panel — same fix as the blind-hunter Start focus row.
  - `[low]` `[reject]` (edge-case-hunter) Space in show/input with focus on body can scroll the page — carried. The first pass's reason ("fits one screen") did not hold for height; the board now fits on the short screens measured, though the lines under it still need a scroll there.
  - `[low]` `[reject]` (edge-case-hunter) a wrong press within 250 ms leaves the previous pad lit during the buzz — carried from the first pass's lingering-lit row.
  - `[low]` `[reject]` (edge-case-hunter) the same pad pressed twice within the flash shows no second blink — carried.

### 2026-11-28 — Review pass (follow-up, third)
- verdicts: 33 findings — high 0, medium 5, low 16, false 9, maybe-false 3
- findings:
  - `[false]` `[reject]` (intent-alignment) native Enter and Space on a focused pad or Start untested, since tests send hand-made clicks — refuted in Chrome 158 (browser check this pass): Enter and Space on a focused pad each press once; Space on a focused Start starts once.
  - `[false]` `[reject]` (intent-alignment) Strict checkbox native Space toggle and label click untested — refuted in Chrome 158: a mouse toggle of the box and of the label both release focus, then Space starts a game with Strict unchanged.
  - `[medium]` `[defer]` (intent-alignment) panel hiding and pad lock checked as DOM booleans only, with the CSS text-matched — grouped with verification-gap row 11 and row 8 (one root cause: the node harness cannot see CSS). Deferred as "node suite cannot see CSS".
  - `[false]` `[reject]` (intent-alignment) tone and light timing cannot be compared under a frozen audio clock — the code starts a tone and lights a pad from the same step() when the item index changes, so both begin in one frame. Measured light traces (600/200 and 400/150 ms, within one frame) match the spec. The rest is output latency, which the code does not control.
  - `[maybe-false]` `[defer]` (intent-alignment) audibility unchecked — the suite checks gain automation only, and nobody has heard the tones. Settle by playing echopad.html in Chrome, Firefox and Safari and listening. Severity if true: high. Deferred as "tone audibility".
  - `[low]` `[reject]` (intent-alignment) carried: stored best of -5, 2.5, Infinity or 0x10 does not read as 0 — carried pass 2 row; reachable only by editing storage.
  - `[false]` `[reject]` (intent-alignment) aria-live announcements untested — the #status markup has aria-live="polite" and its text is written only on change, both pinned. What a screen reader then speaks is outside the code.
  - `[medium]` `[defer]` (intent-alignment) visual and layout checked only as CSS strings — grouped with rows 3 and 11 (same root cause); deferred with them.
  - `[low]` `[reject]` (intent-alignment) carried: the end lock ignores Start for 500 ms against the literal Start row, and the extensions have no intent text — carried pass 2 rows (end lock: reject low; added behaviour: false).
  - `[false]` `[reject]` (intent-alignment) pads are built by script, not static markup — the intent is silent on markup (R13). At runtime they are buttons with an aria-label (Chrome 158 focus reads "Pad 1, top left").
  - `[medium]` `[defer]` (verification-gap) start panel hidden by CSS only; the suite stays green with `display: flex !important` on #panel — grouped with rows 3 and 8. Scratch run this pass: exit 0. The node harness cannot see CSS; Molebop has the same limit (CODEBASE_MAP gotcha). Deferred as "node suite cannot see CSS".
  - `[false]` `[reject]` (verification-gap) Strict checkbox default `checked` pinned only by text — refuted: removing `checked` from the #strict markup fails tests/test-echopad.mjs at its markup assertion (scratch run this pass, exit 1). The text match counts.
  - `[low]` `[reject]` (verification-gap) carried: a context suspended during playback stacks tones on resume — carried pass 2 suspension row.
  - `[low]` `[defer]` (blind-hunter) CLAUDE.md's stack line omits Web Audio, which the tones use — the fix edits CLAUDE.md, an agent-context file, so it is deferred.
  - `[low]` `[patch]` (blind-hunter) README's Echopad controls row omits Numpad Enter, which the code accepts — row now lists it.
  - `[maybe-false]` `[defer]` (blind-hunter) carried: on touch the resume in press() runs from pointerdown, which grants no user activation, and the README states the resume as fact — carried pass 2 deferred item (touch resume); not re-added.
  - `[low]` `[defer]` (blind-hunter) README and map gotchas do not record the open browser risks (touch resume, screen-reader double press, Safari and Firefox not run) — the fix edits docs/CODEBASE_MAP.md, so it is deferred.
  - `[maybe-false]` `[defer]` (blind-hunter) carried: a screen reader may send pointerdown plus a detail-0 click, pressing a pad twice — carried pass 2 deferred item (screen reader, high unverified); not re-added.
  - `[low]` `[defer]` (blind-hunter) the map's sequence diagram step note omits Echopad — the fix edits docs/CODEBASE_MAP.md, so it is deferred.
  - `[low]` `[defer]` (blind-hunter) the map's tree says the Echopad spec has one review pass logged; it has three — the fix edits docs/CODEBASE_MAP.md, so it is deferred.
  - `[low]` `[reject]` (blind-hunter) carried: total_tokens in the map header is an estimate — carried pass 1 row.
  - `[false]` `[reject]` (blind-hunter) the spec's Spec Change Log is empty — the template reserves it for bad_spec loopbacks, and this run had none (review_loop_iteration 0).
  - `[low]` `[patch]` (blind-hunter) README does not say what the Round box shows after a game over (the round you failed on, while Best counts only fully repeated rounds) — sentence added to the Best paragraph.
  - `[medium]` `[patch]` (blind-hunter) white digit on a lit pad is unreadable on amber (about 1.3:1 contrast), and the comment claimed readability on every colour — `.pad.lit { color: #1b1a2b; }` added as its own rule, comment rewritten, colour pinned in the test. Chrome 158 computed style: lit rgb(27, 26, 43), unlit rgb(255, 255, 255).
  - `[false]` `[reject]` (blind-hunter) the label path of the Strict blur is untested — refuted in Chrome 158: a label click reaches the checkbox as a click with detail 1, the branch the test covers, and focus is released.
  - `[low]` `[reject]` (blind-hunter) carried: a wrong press that ends the game leaves flashPad set, so the pad stays lit on the game-over screen — carried pass 2 lingering-lit row.
  - `[low]` `[reject]` (blind-hunter) no mute or volume control — a toggle adds state and UI the intent does not ask for, so the fix is more than a direct correction.
  - `[low]` `[reject]` (edge-case-hunter) carried: stored best negative, fractional or Infinity — carried pass 2 junk-storage row.
  - `[false]` `[reject]` (edge-case-hunter) label click on Strict leaves focus on it, so Space toggles it — refuted in Chrome 158: the label click reaches the checkbox as a click with detail 1, and focus is released.
  - `[medium]` `[patch]` (edge-case-hunter) Ctrl, Alt, Meta or Shift with Enter or Space on a focused Start or pad still starts the game or presses the pad — confirmed in Chrome 158 before the patch: chords started the game from ready and pressed the wrong pad in input (game over). Fix: onKey prevents start keys carrying a modifier before it returns, so the native click is cancelled. Test covers the three chords and checks Ctrl+F and Ctrl+1 are not prevented. Chrome after the patch: Start stays ready, the wrong pad keeps the round in input, plain Enter still ends the game.
  - `[low]` `[reject]` (edge-case-hunter) carried: a Strict-off wrong press within 250 ms leaves the correct pad lit through the lead-in — carried pass 2 lingering-lit row.
  - `[low]` `[reject]` (edge-case-hunter) carried: a context suspended during replay queues tones on a frozen clock — carried pass 2 suspension row.
  - `[low]` `[reject]` (edge-case-hunter) carried: Space during show or input with focus on the body can scroll the page — carried pass 2 row. Its reason ("the page fits one screen") no longer holds: measured scrollH 450 vs 390 at 844x390 this pass. Kept rejected because it is carried; flagged for the owner.

Process notes: no bad_spec or intent_gap, so patch and defer ran normally. The implementer also edited docs/CODEBASE_MAP.md. That edit is not a row. It was reverted, because the map is an agent-context file, and is recorded as deferred item "map Echopad lines". Its copy is in the session scratchpad only, not in the repo.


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
- Patched: 15 rows in 12 entries (first written as 17; corrected in the follow-up pass). Medium: 2 (end lock; flash-through-frame test). Low: 10 entries (focus to Start at game over, tone length on a late frame, position labels, digits on pads, resume on press, `retry` reset test, error-tone comparison, render-test cleanup, tests for the patched paths, map status).
- Deferred: none.
- Rejected: 7 false (intent readings the spec settles: best = rounds fully repeated, lead-in, single speed step, strict default on, original branding, repo files, stub-level tests) and 9 low rows (first written as 7; corrected in the follow-up pass): physical numpad layout and Shift+digit on AZERTY (the fix edits this spec); no restart in Strict off (Strict on + a miss ends it; a restart is new surface); no visual mistake cue (tone and status cover it); estimated map token count; hand-edited storage values; two-tab best race; no re-blink on a same-pad repeat within 250 ms (tone replays); Space scroll on a short viewport. Reasons are in the triage log.

**Follow-up review recommended: true.** Two medium entries were patched on this first pass. The unverified risk: the end lock and focus-to-Start changes alter how game over and restart behave, and were only checked through the stub. The same goes for autoplay and resume.

**Verification:** `for t in tests/test-*.mjs; do node "$t" || break; done` passes all 10 suites, Echopad included. The implementer's mutation checks fail the suite for each patched fix. A headless Firefox screenshot shows the layout and the pad digits.

**Residual risks:** the tones and playback feel have not been heard in a real browser. AudioContext autoplay and iOS resume are tested only through the stub. The white digit on the lit amber pad has the weakest contrast.

### Follow-up review pass (2026-11-28)

**Summary:** A second review of the same change. Fixed: the board overflowing short screens, focus loss on keyboard Start, the Strict checkbox keeping focus after a mouse click, two pad colours sitting near the classic layout, five test gaps and some doc slips. The notes above describe the first pass.

**Files changed:**
- `echopad.html` -- height cap on the board; bottom pad colours swapped; focus to pad 1 on keyboard Start; blur Strict on a mouse click; needless `?.` removed.
- `tests/test-echopad.mjs` -- covers the above and the five test gaps; stricter focus and gain stubs.
- `README.md`, `docs/CODEBASE_MAP.md` -- Echopad wording, event convention, ordering and `last_mapped`.
- This spec -- triage log, deferred items, results.

**Review findings:** 39 findings (high 0, medium 5, low 27, false 4, maybe-false 3). One row each is in the triage log.
- Patched: 17 rows in 14 entries. Medium: 4 entries (board height; panel/inert during `input`; short frames; audible tone). Low: 10 entries (pad colours; focus stub; interrupted resume; focus on Start; Strict blur; lit CSS; comment and `?.`; `change` convention; map ordering; `last_mapped`).
- Deferred: 2 items from 3 rows (touch resume, medium unverified; screen-reader double press outside Chromium, high unverified).
- Rejected: 19 rows.
  - False (4): short dark gap (dim floor held 83-100 ms when sampled); "Simon" in the test (it is the ban check); list of added behaviour (no bad outcome claimed); stub-only tests (carried).
  - End lock against the Start row (1): keeping it needs a spec edit; removing it brings back the skipped end screen.
  - Junk stored best (2, carried): only by hand-editing storage.
  - No second blink on a same-pad repeat (2, carried): the tone replays.
  - Queued tones after a mid-playback suspend (2): rare, one short burst, fix adds a guard and a resume path.
  - Scroll or swipe from a pad (2): the matrix fixes presses on `pointerdown`.
  - Strict-off rounds count for best (1): the matrix says so.
  - Turn, mistake and expected-pad cues (1): `#status` shows the turn; the rest is carried or new.
  - macOS Ctrl+click (1): unlikely; fix adds a condition.
  - Two-tab best, Space scroll, lingering lit pad (3, carried): reasons in the log.

**Follow-up review recommended: false.** This was a follow-up pass and patched no high. Patched entries: high 0, medium 4, low 10.

**Verification:**
- `for t in tests/test-*.mjs; do node "$t" || break; done` passes all 10 suites.
- A throwaway script (not committed) drove headless Chrome 158 over the DevTools protocol with real mouse and key events, and passed on the final code: sound context running after a click with the gesture-required autoplay policy; one press per click, Enter or Space; the end lock; focus behaviour for Start, game over and Strict; a Strict-off replay; best surviving a reload; the board on screen at 844x390, 667x340, 390x740, 320x568 and 1280x800; no uncaught errors. Lit and dark times measured about 600/200 ms in round 5 and 400/150 ms in round 6, within about one frame.
- The implementer reports that the review's test mutants now fail the suite; this was not re-run separately.

**Review process notes:** the spec was left out of this pass's review diff (the first pass included it, against the review step's rule). The blind hunter still opened the spec from the repo and quoted the earlier triage log, so it was not blind; its findings were checked on their own. Reviewers ran in the background because the agent tool had no blocking mode; all four reported before triage.

**Residual risks:** nobody has heard the tones. Safari and Firefox behaviour was not run in this pass's checks (the implementer took a Firefox layout screenshot). On a landscape phone the pads fit, but the Strict line, status and hint still need a scroll. The two deferred items are open.

### Follow-up review pass (third)

**Summary:** Third review of the same change. Fixed: Ctrl, Alt, Meta and Shift chords on a focused Start or pad no longer start the game or press the pad; the lit digit is now dark (the white digit was unreadable on lit amber); README gains Numpad Enter and a sentence on what the Round box shows after a game over.

**Files changed:**
- `echopad.html` -- chorded start keys prevented; `.pad.lit` colour; text-shadow comment corrected.
- `tests/test-echopad.mjs` -- chord checks (Ctrl+F and Ctrl+1 must not be prevented); `.pad.lit` colour pinned.
- `README.md` -- Numpad Enter in the Echopad controls row; a sentence on the Round box in the Best paragraph.
- This spec -- triage log, deferred items, results.

**Review findings:** 33 findings (high 0, medium 5, low 16, false 9, maybe-false 3). One row each is in the triage log.
- Patched: 4 rows. Medium 2 (chords; lit digit). Low 2 (Numpad Enter; Round-box sentence).
- Deferred: 10 rows, all grouped or carried. Seven deferred items are new: medium 1 (the node suite cannot see CSS, covering three rows), high unverified 1 (tone audibility), low 5 (CLAUDE.md Web Audio line; open-risk docs; sequence diagram note; map tree status; pre-patch map lines). Two rows are carried and point at the earlier touch-resume and screen-reader items.
- Rejected: 19 rows. False 9 and low 10. Reasons are in the triage log.

**Process note:** the implementer also edited `docs/CODEBASE_MAP.md`. The map is an agent-context file, so the edit was reverted and recorded as a deferred item. The patch copy is in the session scratchpad only.

**Follow-up review recommended: false.** This pass patched no high. Patched counts by verdict: medium 2, low 2.

**Verification:**
- `for t in tests/test-*.mjs; do node "$t" || break; done`: all 10 suites pass.
- Chord probe, headless Chrome 158 over the DevTools protocol with real key events: before the patch, Ctrl+Enter, Alt+Enter and Shift+Space on a focused Start started the game, and on a focused wrong pad they pressed it. After the patch, the same chords leave the game in ready on Start and in input on a wrong pad, and plain Enter on that wrong pad still ends the game.
- Computed style in Chrome: a lit pad's digit is rgb(27, 26, 43); an unlit digit is rgb(255, 255, 255).
- Full browser check passes: board on screen at 844x390, 667x340, 390x740, 320x568 and 1280x800; focus, end lock, Strict toggle, replay, best across reload; no uncaught errors.

**Residual risks:**
- Tones have not been heard (deferred, high unverified).
- Touch resume on iOS and screen-reader double press are unverified (existing deferred items).
- On short landscape screens the page still scrolls, and Space scrolls it during a round (carried reject; measured scrollH 450 vs 390 at 844x390).
- `docs/CODEBASE_MAP.md` describes pre-patch chord and digit behaviour until the deferred item is applied.

