# retro-games

## Codebase Overview

Standalone retro browser games, one self-contained HTML file each. Currently seventeen: `boxpush.html` (an original box-pushing puzzle, turn-based canvas with five levels, full undo and saved per-level move records), `bricklash.html` (an original brick-breaker on a 120 Hz fixed step), `crossline.html` (an original noughts-and-crosses game against a minimax computer, turn-based DOM), `deepdelve.html` (an original turn-based dungeon crawler on a 60x30 canvas map, with seeded floors, line-of-sight field of view, bump combat, items and stairs), `driftrock.html` (an original line-art ship-and-rocks shooter on a 60 Hz fixed step, with hyperspace and a saucer), `dropfour.html` (an original four-in-a-row game against an alpha-beta computer on a 7x6 canvas board, with a rAF disc fall, undo and three difficulties), `echopad.html` (an original repeat-the-pattern tone memory game, DOM-based with a rAF clock and Web Audio tones), `gapwing.html` (an original one-button flyer), `lanehop.html` (an original lane-crossing game on a 60 Hz fixed step, with logs, diving turtles, goal slots and levels), `minefield.html` (a mine-sweeping puzzle, DOM-based with a rAF timer), `molebop.html` (an original whack-the-mole game, DOM-based with a rAF clock), `pairflip.html` (an original memory pairs game, DOM-based with a rAF clock), `rallyline.html` (an original paddle-and-ball duel on a 60 Hz fixed step), `snake.html` (classic grid snake), `stackfall.html` (an original falling-blocks puzzle), `twofold.html` (an original sliding-merge number puzzle, DOM-based) and `wordfall.html` (an original falling-words typing game with English and Hungarian word lists). `tests/harness.mjs` runs a game's inline script in `node:vm` with a stub DOM, and `tests/test-boxpush.mjs` / `test-bricklash.mjs` / `test-crossline.mjs` / `test-deepdelve.mjs` / `test-driftrock.mjs` / `test-dropfour.mjs` / `test-echopad.mjs` / `test-gapwing.mjs` / `test-lanehop.mjs` / `test-minefield.mjs` / `test-molebop.mjs` / `test-pairflip.mjs` / `test-rallyline.mjs` / `test-snake.mjs` / `test-stackfall.mjs` / `test-twofold.mjs` / `test-wordfall.mjs` assert the rules. Specs from BMAD workflows live in `_bmad-output/implementation-artifacts/`.

**Stack**:
- Game code: vanilla JS, Canvas 2D (Boxpush and Deepdelve: canvas, turn-based; Crossline: DOM grid of buttons, turn-based; Echopad: DOM grid of buttons with Web Audio tones; Minefield, Molebop and Pairflip: DOM grid of buttons; Twofold: DOM + CSS transitions), inline CSS.
- No build and no dependencies. Node is used only for tests: `node tests/test-boxpush.mjs && node tests/test-bricklash.mjs && node tests/test-crossline.mjs && node tests/test-deepdelve.mjs && node tests/test-driftrock.mjs && node tests/test-dropfour.mjs && node tests/test-echopad.mjs && node tests/test-gapwing.mjs && node tests/test-lanehop.mjs && node tests/test-minefield.mjs && node tests/test-molebop.mjs && node tests/test-pairflip.mjs && node tests/test-rallyline.mjs && node tests/test-snake.mjs && node tests/test-stackfall.mjs && node tests/test-twofold.mjs && node tests/test-wordfall.mjs`.
- CI: `.github/workflows/test.yml` runs every `tests/test-*.mjs` on Node 24 for pushes to `main` and pull requests.
- Agent tooling: BMAD v6.12.4 with the core, bmm, gds, cis, tea, bmb and bmad-loop modules.

**Structure**:
- Games are at the root; the harness and the tests are in `tests/`.
- BMAD config and scripts are in `_bmad/`.
- The vendored skills in `.agents/`, `.claude/` and `.qwen/` are identical copies. Don't hand-edit them; customize through `_bmad/custom/`.

New games follow the shared shape:
- exactly one bare `<script>`;
- top-level `let` state;
- `reset()`, `step(dt)` and a read-only `render()`;
- `onKey(e)` on `e.code` via `document.addEventListener` (a typing game reads typed letters from `e.key`, as Wordfall does, and keeps control keys on `e.code`; a game may also accept `e.key` for a key named by its letter, as Boxpush does for Z and R, so the labelled key works on other layouts);
- pointer input, if any, via `document.addEventListener('pointerdown', …)`; a game whose cells are buttons may use one document `click` listener instead (Crossline, Pairflip), which also carries keyboard Enter/Space;
- a rAF `frame` loop;
- if it has a points score, a saved best: `localStorage` key `<name>-best`, a top-level `best` outside `reset()` read at load, re-read at game end (another tab may have raised it) and saved only when the score beats it, every storage access in try/catch (blocked or missing storage gives 0), and the best shown on the game-over screen and in the game-over `#status` (games without a points score, such as Crossline, Deepdelve, Dropfour, Minefield, Pairflip and Rallyline, keep none; Boxpush keeps a fewest-moves record per level instead, a JSON array under `boxpush-best`);
- a `tests/test-<name>.mjs` that uses `load()` from `tests/harness.mjs`.

Keep games in alphabetical order by name wherever they are listed: the lists and test command in this file, the README (game table, play links, controls sections, test command) and `docs/CODEBASE_MAP.md` (diagram nodes, tree, module sections, test notes, gotchas, navigation). Insert a new game in its alphabetical place, never at the end.

A turn-based DOM game (like `crossline.html` or `twofold.html`) may skip the canvas, `step(dt)` and the rAF loop: its actions update state and call `render()` directly. If CSS animates its moves (Twofold), `render()` must reuse one element per tile id across moves, or tiles jump instead of sliding. Its tests pass a `document` stub with `createElement`/`appendChild` through `load()`'s `globals`. A turn-based canvas game (like `boxpush.html` or `deepdelve.html`) keeps the canvas but likewise skips `step(dt)` and the rAF loop. A DOM game that needs a clock (like `echopad.html`, `minefield.html`, `molebop.html` or `pairflip.html`) keeps `step(dt)` and the rAF loop for it, and renders from the loop only when what it shows changes. A canvas game that waits on a timer outside `step(dt)` (Dropfour's `setTimeout` before the computer's move) must clear it in `reset()` and in any undo, so a stale move can't land.

For detailed architecture, see [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).
