// Self-check for dropfour.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-dropfour-four-in-a-row.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../dropfour.html', import.meta.url), 'utf8');

// ---- Page: one bare <script>, canvas 448x440, the controls; no workers, intervals, audio, assets, storage or emoji ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['Worker', 'setInterval', '<audio', 'Audio(', 'AudioContext', 'src=', 'href=', '@import', 'url(', 'localStorage', 'Math.random']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.ok(!/connect/i.test(html), 'product name in page');
assert.match(html, /<title>Dropfour<\/title>/);
assert.match(html, /<canvas id="board" width="448" height="440" role="img" aria-label="[^"]+"><\/canvas>/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /<button id="new">New game<\/button>/);
assert.match(html, /<button id="undo" disabled>Undo<\/button>/);
assert.match(html, /<select id="depth" autocomplete="off">\s*<option value="2">[^<]+<\/option>\s*<option value="5" selected>[^<]+<\/option>\s*<option value="7">[^<]+<\/option>\s*<\/select>/);
// option labels must not start with a digit, N or U: type-ahead on a focused select would change it on a game key
for (const [, label] of html.matchAll(/<option value="\d"[^>]*>([^<]+)</g)) assert.ok(!/^[\dNnUu]/.test(label), label);
assert.match(html, /:focus-visible \{ outline/);
// layout the stub DOM can't see: the width is capped by the viewport height (whole board on screen on a landscape phone),
// and #status / the move list reserve their lines so the centred page doesn't move mid-game
assert.match(html, /#game-container \{ width: min\(452px, 96vw, max\(220px, calc\(100vh - 130px\)\)\);/);
assert.match(html, /#status \{ min-height: 40px; line-height: 20px;/);
assert.match(html, /\.history \{ min-height: 64px; line-height: 16px;/);
// the dvh width (where supported) comes after the vh one, so older browsers keep the vh width
assert.match(html, /calc\(100vh - 130px\)\)\); width: min\(452px, 96vw, max\(220px, calc\(100dvh - 130px\)\)\);/);
// a select under 16px makes iOS Safari zoom the page on focus
assert.match(html, /^\s*select \{ font-size: 16px;/m);

// ---- Stubs ----
// one persistent element per id (every id must exist in the markup); the canvas context records draws
function makeDoc() {
  // calls: every call with its args; texts: fillText strings; draws: other call names; arcs: arc args;
  // fills / strokes: { style, arc } per fill / stroke (the style then, the last arc)
  const els = {}, listeners = {}, writes = {}, texts = [], draws = [], arcs = [], fills = [], strokes = [], calls = [], focused = { el: null }, pen = {};
  const ctx = new Proxy({}, {
    get: (_, k) => (...a) => {
      calls.push([k, ...a]);
      if (k === 'fillText') texts.push(a[0]);
      else draws.push(k);
      if (k === 'arc') arcs.push(a);
      if (k === 'fill') fills.push({ style: pen.fillStyle, arc: arcs.at(-1) });
      if (k === 'stroke') strokes.push({ style: pen.strokeStyle, arc: arcs.at(-1) });
    },
    set: (_, k, v) => { pen[k] = v; return true; },
  });
  const node = (id) => {
    let text = '';
    writes[id] = 0;
    return {
      id,
      disabled: new RegExp(`id="${id}" disabled`).test(html),
      value: id === 'depth' ? html.match(/<option value="(\d)" selected>/)[1] : '',
      get textContent() { return text; },
      set textContent(v) { text = String(v); writes[id]++; },
      focus() { focused.el = this; },
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 10, top: 5, width: 224, height: 220 }), // CSS-shrunk to half size
    };
  };
  const document = {
    getElementById: (id) => {
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      return (els[id] ??= node(id));
    },
    get activeElement() { return focused.el; },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  return { document, els, listeners, writes, texts, draws, arcs, fills, strokes, calls, focused };
}

let randomCalls = 0;
const stubMath = Object.assign(Object.create(Math), { random: () => { randomCalls++; return 0; } }); // spread would be empty: Math's props are non-enumerable

function game() {
  const d = makeDoc();
  const timers = new Map(), delays = [], frames = [];
  let nextId = 1;
  const g = load('../dropfour.html', {
    document: d.document,
    Math: stubMath,
    setTimeout: (fn, ms) => { timers.set(nextId, fn); delays.push(ms); return nextId++; },
    clearTimeout: (id) => { timers.delete(id); },
    requestAnimationFrame: (fn) => { frames.push(fn); },
  });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`)); // arrays cross the vm boundary badly
  let prevented = 0;
  const key = (code, o = {}) => d.listeners.keydown({ code, repeat: false, preventDefault: () => prevented++, ...o });
  const click = (id) => d.listeners.click({ target: d.document.getElementById(id) });
  const tap = (x, o = {}) => d.listeners.pointerdown({ target: d.els.board, button: 0, clientX: x, ...o });
  const fire = () => { const fns = [...timers.values()]; timers.clear(); fns.forEach(fn => fn()); return fns.length; };
  const land = () => { let ms = 0; while (g.run('falling') && ms < 2000) { g.run('step(10)'); ms += 10; } return ms; };
  const status = () => { g.run('render()'); return d.els.status.textContent; };
  const history = () => { g.run('render()'); return d.els.history.textContent; };
  const set = (moves) => g.run(`moves = ${JSON.stringify(moves)}; board = replay(moves); note = 'set'`);
  return { ...g, ...d, prevented: () => prevented, timers, delays, frames, json, key, click, tap, fire, land, status, history, set };
}

// ---- Pure rules ----
let g = game();
const dropRow = g.run('dropRow'), winLine = g.run('winLine'), isFull = g.run('isFull');
const evaluate = g.run('evaluate'), bestMove = g.run('bestMove'), vmReplay = g.run('replay');
const replay = (moves) => [...vmReplay(moves)]; // host array, so deepEqual compares by value
const empty = () => Array(42).fill(0);
const at = (cells, who = 1, b = empty()) => { for (const [r, c] of cells) b[r * 7 + c] = who; return b; };
const sorted = (line) => [...line].sort((a, b) => a - b);

assert.equal(g.run('WINDOWS.length'), 69);

// dropRow: lowest empty row, -1 on a full column
assert.equal(dropRow(empty(), 0), 5);
assert.equal(dropRow(at([[5, 2], [4, 2]]), 2), 3);
const fullCol = at([0, 1, 2, 3, 4, 5].map(r => [r, 6]));
assert.equal(dropRow(fullCol, 6), -1);
assert.equal(dropRow(fullCol, 5), 5);
// isFull
assert.equal(isFull(empty()), false);
assert.equal(isFull(Array(42).fill(1)), true);
assert.equal(isFull([...Array(41).fill(2), 0]), false);

// winLine: all four directions at edge positions
assert.deepEqual(sorted(winLine(at([[0, 3], [0, 4], [0, 5], [0, 6]]))), [3, 4, 5, 6], 'across, top right');
assert.deepEqual(sorted(winLine(at([[5, 0], [5, 1], [5, 2], [5, 3]], 2))), [35, 36, 37, 38], 'across, bottom left');
assert.deepEqual(sorted(winLine(at([[2, 6], [3, 6], [4, 6], [5, 6]]))), [20, 27, 34, 41], 'down, right edge');
assert.deepEqual(sorted(winLine(at([[0, 0], [1, 0], [2, 0], [3, 0]], 2))), [0, 7, 14, 21], 'down, top left');
assert.deepEqual(sorted(winLine(at([[2, 3], [3, 4], [4, 5], [5, 6]]))), [17, 25, 33, 41], 'diagonal \\ to the bottom right corner');
assert.deepEqual(sorted(winLine(at([[0, 0], [1, 1], [2, 2], [3, 3]], 2))), [0, 8, 16, 24], 'diagonal \\ from the top left corner');
assert.deepEqual(sorted(winLine(at([[0, 3], [1, 2], [2, 1], [3, 0]]))), [3, 9, 15, 21], 'diagonal / to the left edge');
assert.deepEqual(sorted(winLine(at([[5, 0], [4, 1], [3, 2], [2, 3]], 2))), [17, 23, 29, 35], 'diagonal / from the bottom left corner');
// no line: row wrap (c=4..6 of row r and c=0 of row r+1 are consecutive indices), three in a row, a mixed four
for (const r of [0, 2, 4]) assert.equal(winLine(at([[r, 4], [r, 5], [r, 6], [r + 1, 0]])), null, `row wrap at row ${r}`);
assert.equal(winLine(at([[1, 1], [3, 3], [4, 4]], 1, at([[2, 2]], 2))), null, 'mixed diagonal');
assert.equal(winLine(at([[5, 0], [5, 1], [5, 2]])), null, 'three');
assert.equal(winLine(empty()), null);

// A whole game with no line ever, ending on a full board: a draw (the computer plays the 42nd disc)
const DRAW = [6, 4, 0, 1, 5, 5, 5, 5, 2, 0, 1, 4, 4, 3, 4, 1, 2, 0, 6, 6, 0, 2, 2, 5, 6, 0, 1, 0, 5, 2, 3, 6, 2, 6, 4, 4, 3, 3, 1, 3, 3, 1];
for (let n = 0; n <= 42; n++) assert.equal(winLine(replay(DRAW.slice(0, n))), null, `draw game, move ${n}`);
const drawn = replay(DRAW);
assert.equal(isFull(drawn), true);

// evaluate: +5 / +2 / -4 per window with no disc of the other side, +3 per own centre disc
assert.equal(evaluate(empty()), 0);
assert.equal(evaluate(at([[5, 3]], 2)), 3, 'one centre disc');
assert.equal(evaluate(at([[5, 0], [5, 1]], 2)), 2, 'two own + two empty');
assert.equal(evaluate(at([[5, 0], [5, 1], [5, 2]], 2)), 5 + 2, 'three own: +5, and its 2-own neighbour window +2');
assert.equal(evaluate(at([[5, 0], [5, 1], [5, 2]])), -4, 'three opponent + one empty; two opponent scores nothing');
assert.equal(evaluate(at([[5, 3]], 1, at([[5, 0], [5, 1], [5, 2]], 2))), 0, 'windows holding both sides score nothing; a human centre disc scores nothing');
assert.equal(evaluate(at([[2, 3], [3, 3], [4, 3]], 2)), 5 + 5 + 2 + 3 * 3, 'vertical three in the centre: two 3-own windows, one 2-own, 3 centre discs');

// bestMove: immediate win, block, tie order, faster win, slower loss, -1 when over
// the computer has three in column 1 and can win now
const winNow = at([[5, 0], [4, 0], [3, 0]], 2, at([[5, 2], [5, 4], [5, 6]]));
for (const d of [2, 5, 7]) assert.equal(bestMove(winNow, d), 0, `win now at depth ${d}`);
// wins now in columns 1 and 7; column 4 (first in search order) blocks the human's bottom row and still wins a move later.
// The depth bonus makes the immediate wins score higher, and between them the tie keeps column 1, earlier in [3,2,4,1,5,0,6]
const twoWins = at([[5, 0], [4, 0], [3, 0], [5, 6], [4, 6], [3, 6]], 2, at([[5, 1], [5, 2], [5, 4], [5, 5], [4, 5], [4, 4]]));
assert.equal(bestMove(twoWins, 5), 0, 'faster win, then the earlier column on a tie');
// block: the human threatens to win in column 7 (down) and, in the second board, column 5 (across); the computer cannot win now
const threat = at([[5, 6], [4, 6], [3, 6]], 1, at([[5, 0], [5, 1]], 2));
for (const d of [2, 5, 7]) assert.equal(bestMove(threat, d), 6, `block at depth ${d}`);
const rowThreat = at([[5, 1], [5, 2], [5, 3]], 1, at([[5, 0], [4, 3]], 2));
assert.equal(bestMove(rowThreat, 5), 4, 'block a row');
// slower loss: every move loses within 5 plies; column 7 loses on the human's second move, every other column on its first
const slow = replay([3, 6, 6, 2, 3, 2, 5, 0, 5, 5, 3, 5, 6, 3, 4, 6, 1, 4, 2, 2, 3, 3, 4, 0, 5, 6, 4]);
assert.equal(bestMove(slow, 5), 6, 'takes the move that loses latest');
// over: a complete line, or a full board
assert.equal(bestMove(at([[5, 0], [5, 1], [5, 2], [5, 3]]), 5), -1);
assert.equal(bestMove(at([[5, 0], [4, 0], [3, 0], [2, 0]], 2), 5), -1);
assert.equal(bestMove(drawn, 5), -1);
// near-full boards where the full-board draw (checked after a line, before the depth cutoff) decides the pick
assert.equal(bestMove(replay([5, 0, 3, 1, 2, 5, 0, 1, 0, 3, 6, 3, 5, 3, 2, 4, 0, 6, 6, 6, 6, 5, 6, 5, 2, 0, 0, 1, 4, 2, 3, 4, 5, 3, 1, 1, 4, 4, 4]), 5), 2);
assert.equal(bestMove(replay([0, 0, 1, 1, 1, 4, 2, 3, 4, 1, 0, 1, 3, 4, 5, 6, 1, 6, 4, 4, 6, 3, 0, 5, 6, 0, 2, 5, 0, 5, 2, 2, 5, 5, 2, 6, 3, 2, 6]), 5), 4);
// the depth is used as given: one position, a different pick at each difficulty
assert.deepEqual([2, 5, 7].map(d => bestMove(replay([1, 0, 1, 1, 1, 2, 5]), d)), [3, 0, 2]);
// a single empty cell: the only column
assert.equal(bestMove(replay(DRAW.slice(0, 41)), 5), DRAW[41]);

// Purity: inputs untouched, no Math.random draws
for (const b of [empty(), winNow, threat, slow, drawn, replay(DRAW.slice(0, 20))]) {
  const copy = [...b], r0 = randomCalls;
  dropRow(b, 3); winLine(b); isFull(b); evaluate(b); bestMove(b, 5);
  assert.deepEqual([...b], copy, 'input mutated');
  assert.equal(randomCalls, r0, 'pure rules drew Math.random');
}

// Depth 7 stays under 2 s: empty board and a mid-game position
for (const b of [empty(), replay([3, 3, 2, 4, 4, 2, 5, 1, 1, 5, 6, 0])]) {
  const t0 = performance.now();
  bestMove(b, 7);
  const ms = performance.now() - t0;
  assert.ok(ms < 2000, `depth 7 took ${ms.toFixed(0)} ms`);
}

// Pruning never changes the pick: an unpruned reference minimax (same scores, order and tie rule) on seeded positions
const ORDER = [3, 2, 4, 1, 5, 0, 6];
const refValue = (b, depth, turn) => {
  const line = winLine(b);
  if (line) return b[line[0]] === 2 ? 1e6 + depth : -1e6 - depth;
  if (isFull(b)) return 0;
  if (depth === 0) return evaluate(b);
  const vals = [];
  for (const c of ORDER) { const r = dropRow(b, c); if (r < 0) continue; const n = [...b]; n[r * 7 + c] = turn; vals.push(refValue(n, depth - 1, 3 - turn)); }
  return turn === 2 ? Math.max(...vals) : Math.min(...vals);
};
const refBest = (b, depth) => {
  let best = -1, bv = -Infinity;
  for (const c of ORDER) { const r = dropRow(b, c); if (r < 0) continue; const n = [...b]; n[r * 7 + c] = 2; const v = refValue(n, depth - 1, 1); if (v > bv) { bv = v; best = c; } }
  return best;
};
let seed = 11;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
let checked = 0;
while (checked < 150) {
  const mv = [];
  const plies = 1 + 2 * rnd(12); // odd: the computer to move
  let b = empty();
  for (let i = 0; i < plies && !winLine(b); i++) {
    const open = ORDER.filter(c => dropRow(b, c) >= 0);
    mv.push(open[rnd(open.length)]);
    b = replay(mv);
  }
  if (winLine(b) || mv.length % 2 === 0) continue;
  assert.equal(bestMove(b, 4), refBest(b, 4), `pick at ${mv.join('')}`);
  checked++;
}
// depth 5 on fewer positions, mostly late game (25-39 plies) with at least one full column
let late = 0, early = 0;
while (late < 20 || early < 5) {
  const lateGame = late < 20;
  const plies = lateGame ? 25 + 2 * rnd(8) : 1 + 2 * rnd(8);
  const mv = [];
  let b = empty();
  for (let i = 0; i < plies && !winLine(b); i++) {
    const open = ORDER.filter(c => dropRow(b, c) >= 0);
    mv.push(open[rnd(open.length)]);
    b = replay(mv);
  }
  if (winLine(b) || mv.length % 2 === 0 || (lateGame && !ORDER.some(c => dropRow(b, c) < 0))) continue;
  assert.equal(bestMove(b, 5), refBest(b, 5), `depth 5 pick at ${mv.join('')}`);
  if (lateGame) late++; else early++;
}

// The alpha-beta cutoff prunes: depth 7 from the empty board visits far fewer than the ~960,000 unpruned nodes
g.run('var searchCalls = 0; const realSearch = search; search = (...a) => (searchCalls++, realSearch(...a))');
g.run('bestMove(Array(42).fill(0), 7)');
assert.ok(g.run('searchCalls') < 50000, `search ran ${g.run('searchCalls')} times`);

// ---- Acceptance: page opens on an empty board, depth 5, Undo disabled, the opening status ----
g = game();
assert.equal(g.frames.length, 1, 'rAF queued at load');
g.frames.shift()(0);
assert.deepEqual(g.json('board'), empty());
assert.equal(g.run('depth'), 5);
assert.equal(g.document.getElementById('depth').value, '5');
assert.equal(g.els.undo.disabled, true);
assert.equal(g.els.status.textContent, 'Your move. Press 1-7 or click a column.');
assert.equal(g.els.history.textContent, 'none');
assert.equal(g.frames.length, 1, 'frame re-queued');
for (let c = 1; c <= 7; c++) assert.ok(g.texts.includes(String(c)), `column number ${c}`);
assert.ok(!g.texts.includes('Computer is thinking...'));

// where things are drawn: cell i at ((i%7)*64+32, 56+floor(i/7)*64+32) radius 26, label c at x (c-1)*64+32,
// and the number band cleared with fillRect(0, 0, 448, 56) before any text
g.calls.length = 0; g.arcs.length = 0;
g.run('render()');
assert.equal(g.arcs.length, 42);
g.arcs.forEach((a, i) => assert.deepEqual(a.slice(0, 3), [(i % 7) * 64 + 32, 56 + Math.floor(i / 7) * 64 + 32, 26], `cell ${i}`));
for (let c = 1; c <= 7; c++) assert.equal(g.calls.find(([k, t]) => k === 'fillText' && t === String(c))[2], (c - 1) * 64 + 32, `label ${c}`);
const bandClear = () => {
  const clear = g.calls.findIndex(([k, ...a]) => k === 'fillRect' && a.join() === '0,0,448,56');
  assert.ok(clear >= 0 && clear < g.calls.findIndex(([k]) => k === 'fillText'), 'band cleared before text');
};
bandClear();

// render() is read-only, and writes #status / #history only on change
const state = () => g.run('JSON.stringify([board, moves, falling, note, timer, depth])');
const readOnly = () => { const before = state(); g.run('render()'); assert.equal(state(), before, 'render changed state'); };
readOnly();
const w0 = { ...g.writes };
g.run('render(); render()');
assert.deepEqual([g.writes.status, g.writes.history], [w0.status, w0.history], 'idle render rewrote');

// ---- Human drop: Digit4 falls into column 4 and lands on the bottom row in under 0.5 s ----
g.key('Digit4');
assert.deepEqual(g.json('falling'), { col: 3, row: 5, who: 1, t: 0 });
readOnly();
// the falling disc: the fill after the 42 cells, light, in column 4, moving down, never past the bottom row (y 56 + 5*64 + 32)
const fallY = (style = '#f1ece0', x = 3 * 64 + 32) => { g.fills.length = 0; g.run('render()'); assert.equal(g.fills.length, 43, 'cells + falling disc'); const f = g.fills[42]; assert.deepEqual([f.style, f.arc[0]], [style, x]); return f.arc[1]; };
const y0 = fallY();
g.run('step(100)');
const y1 = fallY();
g.run('step(100)');
const y2 = fallY();
assert.ok(y0 < y1 && y1 < y2 && y2 < 408, `fall ${y0} ${y1} ${y2}`);
const tFall = g.run('falling.t');
g.run('falling.t = 5000');
assert.equal(fallY(), 408, 'drawn at the target row, not below');
g.run(`falling.t = ${tFall}`);
// busy while falling: other columns, clicks, Undo and the computer timer are all held off
g.key('Digit1'); g.tap(20);
g.click('undo');
assert.deepEqual([g.json('falling').col, g.timers.size], [3, 0]);
g.run('step(240)'); // 200 ms already stepped above
assert.ok(g.run('falling'), 'still falling at 440 ms');
g.run('step(10)');
assert.equal(g.run('falling'), null, 'landed by 450 ms');
assert.equal(g.json('board')[38], 1);
assert.deepEqual(g.json('moves'), [3]);
// then the thinking status and exactly one computer timer
assert.equal(g.status(), 'You played column 4. Computer is thinking...');
assert.equal(g.timers.size, 1);
assert.equal(g.delays[0], 250, 'THINK_MS');
assert.equal(g.els.undo.disabled, false, 'Undo enabled with one move, while the computer thinks');
g.texts.length = 0;
g.run('render()');
assert.ok(g.texts.includes('Computer is thinking...'), 'thinking text on the canvas');
readOnly();
// busy while thinking: keys, clicks and pointer taps do nothing
g.key('Digit1'); g.key('Numpad2'); g.tap(20);
assert.deepEqual([g.run('falling'), g.timers.size, g.json('moves')], [null, 1, [3]]);

// ---- Computer reply: the timer fires, bestMove's disc falls, the status names its column ----
const expected = bestMove(g.json('board'), 5);
assert.equal(g.fire(), 1);
const thinkingDrawn = () => { g.texts.length = 0; g.calls.length = 0; g.run('render()'); bandClear(); return g.texts.includes('Computer is thinking...'); };
assert.equal(thinkingDrawn(), false, 'no thinking text once the computer disc falls');
assert.deepEqual(g.json('falling'), { col: expected, row: expected === 3 ? 4 : 5, who: 2, t: 0 });
// the computer's falling disc: teal, in its column, moving down, still in the air after 200 ms, never past its row (at most y 408)
const cY = [fallY('#238a7e', expected * 64 + 32)];
for (const _ of [1, 2]) { g.run('step(100)'); cY.push(fallY('#238a7e', expected * 64 + 32)); }
assert.ok(g.run('falling'), 'computer disc still falling at 200 ms');
assert.ok(cY[0] < cY[1] && cY[1] < cY[2] && cY[2] <= 56 + g.run('falling.row') * 64 + 32 && cY[2] <= 408, `computer fall ${cY}`);
g.key('Digit1');
assert.equal(g.json('falling').who, 2, 'input ignored while the computer disc falls');
g.click('undo');
assert.equal(g.json('falling').who, 2, 'undo ignored while a disc falls');
g.land();
assert.equal(g.status(), `Computer played column ${expected + 1}. Your move.`);
assert.equal(thinkingDrawn(), false, 'no thinking text after the computer disc lands');
assert.deepEqual(g.json('moves'), [3, expected]);
assert.equal(g.history(), `1. 4 ${expected + 1}`);
assert.equal(g.els.undo.disabled, false);
// cells are filled in index order: the human cell light, the computer cell teal
g.fills.length = 0;
g.run('render()');
assert.equal(g.fills[38].style, '#f1ece0', 'human disc');
assert.equal(g.fills[(expected === 3 ? 4 : 5) * 7 + expected].style, '#238a7e', 'computer disc');
assert.equal(g.fills[0].style, '#0d1015', 'empty hole');

// ---- Full column: no disc, the status says so ----
g.set([0, 0, 0, 0, 0, 0]);
g.key('Digit1');
assert.equal(g.run('falling'), null);
assert.equal(g.status(), 'Column 1 is full.');
g.run("note = 'set'");
g.tap(10 + 5); // left edge of the half-size canvas: column 1
assert.equal(g.run('falling'), null);
assert.equal(g.status(), 'Column 1 is full.', 'a tap on a full column says so too');

// ---- Pointer: column from getBoundingClientRect; other buttons and targets ignored ----
g.click('new');
g.tap(10 + 224 * 2.5 / 7, { button: 2 });
assert.equal(g.run('falling'), null, 'right button');
g.listeners.pointerdown({ target: g.els.status, button: 0, clientX: 100 });
assert.equal(g.run('falling'), null, 'not on the canvas');
for (const [x, col] of [[10, 0], [10 + 224 * 2.5 / 7, 2], [10 + 223.9, 6], [0, 0], [400, 6]]) {
  g.click('new');
  g.tap(x);
  assert.equal(g.json('falling').col, col, `x ${x}`);
}

// ---- Human win: game over, no timer, input ignored, ring + centre mark on the four ----
g.click('new');
g.set([0, 0, 1, 1, 2, 2]); // human 1-3 across the bottom, computer on top of each
g.key('Digit4');
g.land();
assert.equal(g.status(), 'You win!');
assert.equal(g.timers.size, 0, 'no computer move after a win');
assert.deepEqual(sorted(winLine(g.json('board'))), [35, 36, 37, 38]);
g.draws.length = 0;
g.run('render()');
assert.equal(g.draws.filter(k => k === 'stroke').length, 4, 'one ring per winning disc');
const markFills = () => { g.fills.length = 0; g.run('render()'); return g.fills.filter(f => f.arc[2] === 7).length; };
assert.equal(markFills(), 4, 'one centre mark per winning disc');
assert.equal(g.fills.length, 42 + 4);
const winCentres = [[32, 408], [96, 408], [160, 408], [224, 408]];
g.strokes.length = 0; g.fills.length = 0;
g.run('render()');
assert.deepEqual(g.strokes.map(st => [st.style, ...st.arc.slice(0, 3)]), winCentres.map(([x, y]) => ['#ff9f1c', x, y, 29]), 'rings');
assert.deepEqual(g.fills.filter(f => f.arc[2] === 7).map(f => [f.style, ...f.arc.slice(0, 2)]), winCentres.map(([x, y]) => ['#0d1015', x, y]), 'centre marks');
g.key('Digit5'); g.tap(200);
assert.equal(g.run('falling'), null, 'input ignored after the game ends');
readOnly();
// undo after a human win: only the winning disc goes, the human is to move again
g.click('undo');
assert.deepEqual(g.json('moves'), [0, 0, 1, 1, 2, 2]);
assert.deepEqual(g.json('board'), replay([0, 0, 1, 1, 2, 2]));
assert.equal(g.status(), 'Move undone. 6 moves on the board. Your move.');
g.draws.length = 0;
g.run('render()');
assert.equal(g.draws.filter(k => k === 'stroke').length, 0, 'no rings without a line');
assert.equal(markFills(), 0, 'no centre marks without a line');

// ---- Computer win: it takes the immediate win; undo removes the pair ----
g.click('new');
g.set([0, 6, 1, 6, 0, 6]); // computer three in column 7, human to move
g.key('Digit3');
g.land();
g.fire();
assert.equal(g.json('falling').col, 6);
g.land();
assert.equal(g.status(), 'Computer played column 7. Computer wins.');
// the computer's four get the same rings and centre marks
const cpuCentres = [...winLine(g.json('board'))].map(i => [(i % 7) * 64 + 32, 56 + Math.floor(i / 7) * 64 + 32]);
g.strokes.length = 0; g.fills.length = 0;
g.run('render()');
assert.deepEqual(g.strokes.map(st => [st.style, ...st.arc.slice(0, 2)]), cpuCentres.map(([x, y]) => ['#ff9f1c', x, y]), 'computer win rings');
assert.deepEqual(g.fills.filter(f => f.arc[2] === 7).map(f => [f.style, ...f.arc.slice(0, 2)]), cpuCentres.map(([x, y]) => ['#0d1015', x, y]), 'computer win centre marks');
assert.equal(g.timers.size, 0);
g.key('Digit1');
assert.equal(g.run('falling'), null);
g.key('KeyU');
assert.deepEqual(g.json('moves'), [0, 6, 1, 6, 0, 6], 'undo pops the computer win and the human move');
assert.equal(g.run('falling'), null);

// ---- Draw: the 42nd disc lands with no line ----
g.click('new');
g.set(DRAW.slice(0, 40));
g.key(`Digit${DRAW[40] + 1}`);
g.land();
assert.equal(g.status(), `You played column ${DRAW[40] + 1}. Computer is thinking...`);
g.fire();
assert.equal(g.json('falling').col, DRAW[41]);
g.land();
assert.equal(g.status(), `Computer played column ${DRAW[41] + 1}. Draw.`);
assert.ok(g.status().endsWith('Draw.'));
for (let c = 1; c <= 7; c++) g.key(`Digit${c}`);
assert.equal(g.run('falling'), null, 'input ignored after a draw');
assert.equal(g.status(), `Computer played column ${DRAW[41] + 1}. Draw.`, 'still the draw after the keys');
g.key('KeyU');
assert.deepEqual(g.json('moves'), DRAW.slice(0, 40), 'undo after a draw pops the pair');

// ---- A computer win with the 42nd disc is a win, not a draw ----
const W42 = [0, 4, 6, 6, 0, 6, 2, 2, 3, 5, 6, 1, 1, 0, 4, 3, 0, 3, 2, 2, 0, 0, 1, 1, 4, 3, 6, 2, 3, 5, 6, 5, 4, 4, 4, 2, 5, 5, 1, 5, 1, 3];
g.click('new');
g.set(W42.slice(0, 40));
g.key(`Digit${W42[40] + 1}`);
g.land(); g.fire(); g.land();
assert.equal(g.status(), 'Computer played column 4. Computer wins.');

// ---- Undo: after a pair, while thinking, ignored with no moves ----
g.click('new');
g.key('Digit4'); g.land(); g.fire(); g.land();
g.key('Digit3'); g.land();
assert.equal(g.timers.size, 1);
const beforeThink = g.json('moves').slice(0, 2);
g.document.getElementById('undo').focus();
g.click('undo'); // while thinking: the human move goes, the timer is cleared
assert.equal(g.timers.size, 0, 'pending computer timer cleared');
assert.equal(g.status(), 'Move undone. 2 moves on the board. Your move.');
assert.equal(g.focused.el, g.els.undo, 'an undo that leaves moves keeps focus');
assert.equal(g.run('timer'), null);
assert.deepEqual(g.json('moves'), beforeThink);
assert.deepEqual(g.json('board'), replay(beforeThink));
assert.equal(g.history(), `1. 4 ${beforeThink[1] + 1}`);
g.click('undo'); // after a pair: back to the empty board, Undo disabled, focus moved to New game
assert.deepEqual([g.json('moves'), g.json('board')], [[], empty()]);
assert.equal(g.status(), 'Move undone. 0 moves on the board. Your move.', 'a second undo in a row is announced too');
assert.equal(g.history(), 'none');
assert.equal(g.els.undo.disabled, true);
assert.equal(g.focused.el, g.els.new, 'focus leaves the disabled Undo');
const s0 = state();
g.key('KeyU');
assert.equal(state(), s0, 'undo with no moves is ignored');
// KeyU to empty, and KeyN, with focus on Undo: focus moves to New game when Undo turns disabled
for (const code of ['KeyU', 'KeyN']) {
  g.set([3, 2]);
  g.run('render()');
  assert.equal(g.els.undo.disabled, false);
  g.els.undo.focus();
  g.key(code);
  g.run('render()');
  assert.deepEqual([g.els.undo.disabled, g.focused.el === g.els.new], [true, true], code);
}
// focus elsewhere is left alone
g.set([3, 2]);
g.run('render()');
g.focused.el = null;
g.key('KeyU');
g.run('render()');
assert.equal(g.focused.el, null, 'focus not on Undo: untouched');

// ---- History: numbered pairs, human first, kept in step with undo ----
g.set([3, 2, 4, 4, 1]);
assert.equal(g.history(), '1. 4 3, 2. 5 5, 3. 2');
g.key('KeyU');
assert.equal(g.history(), '1. 4 3, 2. 5 5');

// ---- New game mid-think: board clears, the pending move never lands ----
g.click('new');
g.key('Digit4'); g.land();
assert.equal(g.timers.size, 1);
g.click('new');
assert.equal(g.timers.size, 0, 'New game clears the timer');
assert.equal(g.fire(), 0);
g.run('step(1000)');
assert.deepEqual([g.json('board'), g.json('moves'), g.run('falling'), g.status()], [empty(), [], null, 'Your move. Press 1-7 or click a column.']);
// KeyN too, also mid-fall
g.key('Digit4'); g.land();
g.key('KeyN');
assert.deepEqual([g.timers.size, g.json('moves')], [0, []]);
g.key('Digit4'); g.run('step(100)');
g.key('KeyN');
assert.equal(g.run('falling'), null, 'New game drops a falling disc');

// ---- Difficulty: a change to 7 mid-game (while thinking) is used by the next computer move; no new game ----
g.run('var depthsSeen = []; const realBest = bestMove; bestMove = (b, d) => (depthsSeen.push(d), realBest(b, d))');
g.click('new');
g.key('Digit4'); g.land(); g.fire(); g.land();
g.key('Digit4'); g.land();
const movesMid = g.json('moves');
g.document.getElementById('depth').value = '7';
g.listeners.change({ target: g.document.getElementById('depth') });
assert.equal(g.run('depth'), 7);
assert.deepEqual(g.json('moves'), movesMid, 'difficulty change keeps the game');
assert.equal(g.timers.size, 1, 'difficulty change keeps the pending move');
g.fire(); g.land();
assert.deepEqual(g.json('depthsSeen'), [5, 7]);
g.key('KeyN');
assert.equal(g.run('depth'), 7, 'New game keeps the difficulty');
g.listeners.change({ target: g.els.status }); // other change targets are ignored
assert.equal(g.run('depth'), 7);
g.document.getElementById('depth').value = '2';
g.listeners.change({ target: g.document.getElementById('depth') });
g.key('Digit1'); g.land(); g.fire(); g.land();
assert.deepEqual(g.json('depthsSeen'), [5, 7, 2]);

// ---- Keys: Numpad, repeat and modifiers ignored, unknown keys ignored ----
g.click('new');
for (const o of [{ repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
  g.key('Digit2', o);
  assert.equal(g.run('falling'), null, `Digit2 ${JSON.stringify(o)}`);
}
// a held Space / Enter is swallowed so it can't click a focused Undo again and again; a fresh one is left alone
for (const code of ['Space', 'Enter', 'NumpadEnter']) {
  const p = g.prevented();
  g.key(code, { repeat: true });
  assert.equal(g.prevented(), p + 1, `held ${code}`);
}
const p0 = g.prevented();
g.key('Enter'); g.key('Space'); g.key('Digit3', { repeat: true }); g.key('Tab', { repeat: true });
g.run('falling = null');
assert.equal(g.prevented(), p0, 'preventDefault beyond held Space / Enter');
for (const code of ['Digit8', 'Digit0', 'Numpad8', 'KeyA', 'Space', undefined]) { g.key(code); assert.equal(g.run('falling'), null, String(code)); }
g.key('Numpad7');
assert.equal(g.json('falling').col, 6);
g.land(); g.fire(); g.land();
const movesK = g.json('moves');
for (const o of [{ repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
  g.key('KeyU', o); g.key('KeyN', o);
  assert.deepEqual(g.json('moves'), movesK, `KeyU/KeyN ${JSON.stringify(o)}`);
}
g.key('KeyN');
assert.deepEqual(g.json('moves'), []);

// ---- Frame loop: step(min(dt, 100)) then render, re-queued ----
g = game();
g.frames.shift()(1000);
g.key('Digit1');
g.frames.shift()(1016);
assert.equal(g.json('falling').t, 16);
g.frames.shift()(5000);
assert.equal(g.json('falling').t, 116, 'dt capped at 100 ms');
assert.equal(g.frames.length, 1);
let n = 0;
while (g.run('falling') && n++ < 100) g.frames.shift()(5000 + n * 16);
assert.equal(g.els.status.textContent, 'You played column 1. Computer is thinking...', 'frame rendered the landing');
// #status written only on change across many frames
const ws = g.writes.status;
for (let i = 0; i < 10; i++) g.frames.shift()(7000 + i * 16);
assert.equal(g.writes.status, ws, 'aria-live status rewritten with the same text');

// No Math.random anywhere in play
assert.equal(randomCalls, 0, 'Math.random drawn');

console.log('all dropfour tests passed');
