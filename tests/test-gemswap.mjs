// Self-check for gemswap.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-gemswap-match-three.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../gemswap.html', import.meta.url), 'utf8');

// ---- Page: one bare <script>, canvas 448x448, the controls; no timers, audio, assets or emoji ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['setTimeout', 'setInterval', '<audio', 'Audio(', 'AudioContext', 'src=', 'href=', '@import', 'url(']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.ok(!/bejewel|candy|crush/i.test(html), 'classic game name in page');
assert.match(html, /<title>Gemswap<\/title>/);
assert.match(html, /<canvas id="board" width="448" height="448" role="img" aria-label="[^"]+"><\/canvas>/);
assert.match(html, /<div id="hud"><\/div>/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /<button id="new">New game<\/button>/);
assert.match(html, /<button id="next" hidden>Next level<\/button>/);
assert.match(html, /:focus-visible \{ outline/);
assert.match(html, /#game-container \{ width: min\(452px, 96vw, max\(220px, calc\(100vh - 210px\)\)\); width: min\(452px, 96vw, max\(220px, calc\(100dvh - 210px\)\)\);/);
assert.match(html, /#hud \{ min-height: 40px; line-height: 20px;/); // two lines kept, so a wrap on a narrow phone doesn't move the board
assert.match(html, /\n        canvas \{[^}]*touch-action: none;[^}]*\}/); // in the canvas rule: a touch drag swaps gems instead of scrolling the page

// ---- Stubs ----
// one persistent element per id (every id must exist in the markup); the canvas context records calls
function makeDoc() {
  const els = {}, listeners = {}, writes = {}, calls = [], focused = { el: null }, pen = {};
  const ctx = new Proxy({}, {
    get: (_, k) => (...a) => { calls.push([k, { ...pen }, ...a]); },
    set: (_, k, v) => { pen[k] = v; return true; },
  });
  const node = (id) => {
    let text = '';
    writes[id] = 0;
    return {
      id,
      tagName: html.includes(`<button id="${id}"`) ? 'BUTTON' : 'DIV',
      hidden: new RegExp(`id="${id}" hidden`).test(html),
      get textContent() { return text; },
      set textContent(v) { text = String(v); writes[id]++; },
      focus() { focused.el = this; },
      blur() { if (focused.el === this) focused.el = null; },
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 10, top: 5, width: 224, height: 224 }), // CSS-shrunk to half size: 28 px cells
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
  return { document, els, listeners, writes, calls, focused };
}

// Math.random: queued values first (to pick refill colours), then a seeded LCG
let queue = [], seed = 1;
const lcg = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const stubMath = Object.assign(Object.create(Math), { random: () => (queue.length ? queue.shift() : lcg()) }); // spread would be empty: Math's props are non-enumerable
const colours = (...cs) => cs.map(c => (c + 0.5) / 6);
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });

function game(globals = {}) {
  const d = makeDoc();
  const g = load('../gemswap.html', { document: d.document, Math: stubMath, ...globals });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`)); // arrays cross the vm boundary badly
  const key = (code, o = {}) => d.listeners.keydown({ code, repeat: false, preventDefault() {}, ...o });
  const at = (r, c) => ({ clientX: 10 + c * 28 + 14, clientY: 5 + r * 28 + 14 });
  const ptr = (type, r, c, o = {}) => d.listeners[type]({ target: d.els.board, button: 0, isPrimary: true, pointerId: 1, ...at(r, c), ...o });
  const tap = (r, c) => { ptr('pointerdown', r, c); ptr('pointerup', r, c); };
  const click = (id, detail = 0) => d.listeners.click({ target: d.document.getElementById(id), detail }); // detail > 0: a mouse click
  const put = (cells, extra = '') => g.run(`board = ${JSON.stringify(cells)}; phase = 'idle'; t = idleMs = cascade = 0;
    swap = pending = from = sel = hint = drag = null; ${extra}`);
  const step = (ms) => g.run(`step(${ms})`);
  const busy = () => ['swapping', 'clearing', 'falling'].includes(g.run('phase'));
  const settle = () => { let ms = 0; while (busy() && ms < 10000) { step(10); ms += 10; } assert.ok(ms < 10000, 'never settled'); return ms; };
  const status = () => { g.run('render()'); return d.els.status.textContent; };
  const hud = () => { g.run('render()'); return d.els.hud.textContent; };
  const state = () => json(`{ board, phase, t, swap, pending: pending && { set: [...pending.set], made: pending.made }, from, cascade,
    sel, cur, hint, idleMs, drag, level, score, target, reds, goal, moves, note, best }`);
  return { ...g, ...d, json, key, ptr, tap, click, put, step, settle, status, hud, state };
}

// boards: plain gems from a colour function, a sparse board of nulls, and cell edits
const gem = (c, k = '') => ({ c, k });
const BOMB = { c: -1, k: 'b' };
const base = () => Array.from({ length: 64 }, (_, i) => gem((Math.floor(i / 8) + (i % 8)) % 3 + 3)); // colours 3-5, no run, no move
const edit = (b, cells) => { for (const [r, c, g] of cells) b[r * 8 + c] = typeof g === 'number' ? gem(g) : g; return b; };
const sparse = (cells) => edit(Array(64).fill(null), cells);
const idx = (r, c) => r * 8 + c;
const sorted = (a) => [...a].sort((x, y) => x - y);

let g = game();
const vm = (name) => g.run(name);
const findRuns = (b) => g.json(`findRuns(${JSON.stringify(b)})`);
const findMove = (b) => g.json(`findMove(${JSON.stringify(b)})`);
const clearSet = (b, cells, keep = []) => sorted(g.json(`[...clearSet(${JSON.stringify(b)}, ${JSON.stringify(cells)}, ${JSON.stringify(keep)})]`));
const resolve = (b, swapped = []) => g.json(`(r => ({ set: [...r.set].sort((a, b) => a - b), made: r.made }))(resolve(${JSON.stringify(b)}, ${JSON.stringify(swapped)}))`);
const bombClear = (b, a, c) => sorted(g.json(`[...bombClear(${JSON.stringify(b)}, ${a}, ${c}).set]`));

// ---- Start board: no run, 64 plain gems, a valid move, with any Math.random ----
for (const v of [0, 0.5, 0.9999]) {
  const b = g.json(`makeBoard(() => ${v})`);
  assert.equal(b.length, 64);
  assert.ok(b.every(x => x && x.k === '' && x.c >= 0 && x.c < 6), `plain gems, rand ${v}`);
  assert.deepEqual(findRuns(b), [], `no run, rand ${v}`);
  assert.ok(findMove(b), `a move, rand ${v}`);
}
for (let n = 0; n < 30; n++) {
  g.run('reset()');
  const s = g.state();
  assert.ok(s.board.every(x => x && x.k === '' && x.c >= 0 && x.c < 6));
  assert.deepEqual(findRuns(s.board), []);
  assert.ok(findMove(s.board));
  assert.deepEqual([s.phase, s.level, s.score, s.target, s.moves, s.reds, s.goal, s.sel, s.hint], ['idle', 1, 0, 1000, 30, 0, 12, null, null]);
}
assert.equal(g.hud(), 'Level 1 · Score 0 / 1000 · 30 moves · Red 0 / 12');
assert.match(g.status(), /Click two neighbouring gems or drag one/);
assert.ok(g.els.next.hidden);
// 64 shapes drawn: each plain gem is one filled path
g.calls.length = 0;
g.run('render()');
assert.equal(g.calls.filter(([k, pen]) => k === 'fill' && ['#e5484d', '#f5872a', '#f2c94c', '#3fb950', '#3b82f6', '#a371f7'].includes(pen.fillStyle)).length, 64);

// ---- findRuns ----
assert.deepEqual(findRuns(sparse([[0, 0, 1], [0, 1, 1], [0, 2, 1]])), [{ dir: 'h', c: 1, cells: [0, 1, 2] }]);
assert.deepEqual(findRuns(sparse([[2, 5, 4], [3, 5, 4], [4, 5, 4], [5, 5, 4], [6, 5, 4]])), [{ dir: 'v', c: 4, cells: [21, 29, 37, 45, 53] }]);
assert.deepEqual(findRuns(sparse([[0, 0, 1], [0, 1, 1]])), []); // two is not a run
assert.deepEqual(findRuns(sparse([[0, 0, BOMB], [0, 1, BOMB], [0, 2, BOMB]])), []); // bombs never match
assert.deepEqual(findRuns(sparse([[0, 0, 2], [0, 1, gem(2, 'v')], [0, 2, gem(2, 'h')]])).map(r => r.cells), [[0, 1, 2]]); // specials match by colour
assert.deepEqual(findRuns(sparse([[7, 5, 0], [7, 6, 0], [7, 7, 0]])).map(r => r.cells), [[61, 62, 63]]); // run at the board edge

// ---- findMove: row-major, right before down; a bomb makes any swap valid; null without a move ----
assert.equal(findMove(base()), null);
assert.deepEqual(findMove(edit(base(), [[7, 0, 0], [7, 1, 0], [6, 2, 0]])), [idx(6, 2), idx(7, 2)]);
assert.deepEqual(findMove(edit(base(), [[5, 6, BOMB]])), [idx(4, 6), idx(5, 6)]); // the gem above the bomb, swapping down
assert.deepEqual(findMove(edit(base(), [[0, 0, BOMB]])), [0, 1]);

// ---- resolve: runs of 4 make a line gem, 5+ a bomb, at the swapped cell, else the second; a taken cell moves on ----
let r = resolve(sparse([[7, 0, 0], [7, 1, 0], [7, 2, 0], [7, 3, 0]]), [idx(7, 2), idx(6, 2)]);
assert.deepEqual(r, { set: [56, 57, 59], made: [[58, gem(0, 'h')]] });
r = resolve(sparse([[7, 0, 0], [7, 1, 0], [7, 2, 0], [7, 3, 0]]));
assert.deepEqual(r, { set: [56, 58, 59], made: [[57, gem(0, 'h')]] });
r = resolve(sparse([[2, 3, 5], [3, 3, 5], [4, 3, 5], [5, 3, 5]]));
assert.deepEqual(r, { set: [19, 35, 43], made: [[27, gem(5, 'v')]] });
r = resolve(sparse([[1, 0, 2], [1, 1, 2], [1, 2, 2], [1, 3, 2], [1, 4, 2]]), [idx(1, 4)]);
assert.deepEqual(r, { set: [8, 9, 10, 11], made: [[12, BOMB]] });
r = resolve(sparse([[1, 0, 2], [1, 1, 2], [1, 2, 2], [1, 3, 2], [1, 4, 2], [1, 5, 2]]));
assert.deepEqual(r.made, [[9, BOMB]]);
// a 3-run is cleared whole; crossing 3-runs (an L) make nothing special
assert.deepEqual(resolve(sparse([[0, 0, 1], [0, 1, 1], [0, 2, 1], [1, 0, 1], [2, 0, 1]])), { set: [0, 1, 2, 8, 16], made: [] });
// two runs of 4 crossing at the cell both want: the horizontal (found first) takes it, the vertical its next free cell
r = resolve(sparse([[3, 0, 4], [3, 1, 4], [3, 2, 4], [3, 3, 4], [2, 1, 4], [4, 1, 4], [5, 1, 4]]));
assert.deepEqual(r.made, [[idx(3, 1), gem(4, 'h')], [idx(4, 1), gem(4, 'v')]]);
assert.deepEqual(r.set, sorted([idx(3, 0), idx(3, 2), idx(3, 3), idx(2, 1), idx(5, 1)]));
// a line gem in a run fires; the new special is never cleared by it
r = resolve(sparse([[6, 0, 3], [6, 1, 3], [6, 2, gem(3, 'v')], [7, 2, 1], [0, 2, 1]]));
assert.deepEqual(r.set, sorted([48, 49, 50, idx(7, 2), idx(0, 2)])); // the whole column; empty cells aren't counted
r = resolve(sparse([[6, 0, 3], [6, 1, 3], [6, 2, 3], [6, 3, 3], [0, 1, gem(3, 'v')]]), [idx(6, 1)]);
assert.deepEqual(r.made, [[idx(6, 1), gem(3, 'h')]]);
assert.ok(!r.set.includes(idx(6, 1)));
// a line gem swapped into a 4-run is never the kept cell: it stays in the clear and fires; the next free cell is kept
r = resolve(edit(base(), [[7, 0, 0], [7, 1, 0], [7, 2, gem(0, 'v')], [7, 3, 0]]), [idx(7, 2), idx(6, 2)]);
assert.deepEqual(r.made, [[idx(7, 3), gem(0, 'h')]]);
assert.deepEqual(r.set, sorted([56, 57, ...[0, 1, 2, 3, 4, 5, 6, 7].map(y => idx(y, 2))]));
// a run of specials only makes nothing new
assert.deepEqual(resolve(sparse([0, 1, 2, 3].map(c => [0, c, gem(1, 'v')]))).made, []);

// ---- clearSet: line gems take their row / column and chain; a bomb hit takes the most common colour ----
assert.deepEqual(clearSet(edit(base(), [[2, 4, gem(3, 'h')]]), [idx(2, 4)]), [16, 17, 18, 19, 20, 21, 22, 23]);
assert.deepEqual(clearSet(edit(base(), [[2, 4, gem(3, 'v')]]), [idx(2, 4)]), [4, 12, 20, 28, 36, 44, 52, 60]);
assert.deepEqual(clearSet(edit(base(), [[2, 4, gem(3, 'h')], [2, 6, gem(5, 'v')]]), [idx(2, 4)]),
  sorted([16, 17, 18, 19, 20, 21, 22, 23, 6, 14, 30, 38, 46, 54, 62]));
// bomb hit: base has 21 / 22 / 21 of colours 3 / 4 / 5; with a 5 turned red and a 4 turned bomb, 3 and 4 tie at 21 and the lower index, 3, wins
const hit = edit(base(), [[2, 0, gem(0, 'h')], [2, 5, BOMB]]);
const common = (b) => b.map((x, i) => (x && x.c === g.run(`commonColour(${JSON.stringify(b)})`) ? i : -1)).filter(i => i >= 0);
assert.equal(g.run(`commonColour(${JSON.stringify(hit)})`), 3);
assert.deepEqual(clearSet(hit, [idx(2, 0)]), sorted([...new Set([16, 17, 18, 19, 20, 21, 22, 23, ...common(hit)])]));
// tie: the lowest colour index
assert.equal(g.run(`commonColour(${JSON.stringify(sparse([[0, 0, 4], [0, 1, 2], [0, 2, 4], [0, 3, 2], [0, 4, BOMB]]))})`), 2);
// keep: a kept cell is never taken, nor does it fire
assert.deepEqual(clearSet(edit(base(), [[2, 4, gem(3, 'h')], [2, 6, gem(5, 'v')]]), [idx(2, 4)], [idx(2, 6)]), [16, 17, 18, 19, 20, 21, 23]);
assert.deepEqual(clearSet(sparse([[0, 0, 1]]), [0, 1, 2]), [0]); // empty cells are skipped

// ---- bombClear: a bomb with colour X clears the bomb and every X; two bombs clear the board ----
const bx = edit(base(), [[7, 0, BOMB]]); // swapped already: the bomb at 56, colour 5 at 57
assert.equal(bx[57].c, 5);
assert.deepEqual(bombClear(bx, 56, 57), sorted([56, ...bx.map((x, i) => (x.c === 5 ? i : -1)).filter(i => i >= 0)]));
assert.deepEqual(bombClear(edit(base(), [[7, 0, BOMB], [7, 1, BOMB]]), 56, 57), [...Array(64).keys()]);

// ---- collapse: gems keep their column order; new gems start above the board ----
queue = colours(1, 2, 3);
const col = g.json(`collapse(${JSON.stringify(edit(base(), [[7, 0, null], [5, 0, null], [0, 1, null]]))}, Math.random)`);
assert.deepEqual(col.board.filter((_, i) => i % 8 === 0).map(x => x.c), [2, 1, 3, 4, 5, 3, 4, 3]); // new 2, 1 (filled bottom up) above old rows 0, 1, 2, 3, 4, 6
assert.deepEqual(col.from.filter((_, i) => i % 8 === 0), [-2, -1, 0, 1, 2, 3, 4, 6]);
assert.equal(col.board[1].c, 3);
assert.deepEqual(col.from.filter((_, i) => i % 8 === 1), [-1, 1, 2, 3, 4, 5, 6, 7]);
assert.ok(col.from.every((f, i) => i % 8 < 2 || f === Math.floor(i / 8)));
assert.equal(queue.length, 0);

// ---- shuffle: the same gems, specials kept, no run and a valid move; a fresh board after 100 failures ----
const tally = (b) => JSON.stringify(b.map(x => `${x.c}${x.k}`).sort());
// six colours, (c + 2r) % 6, with two specials of the colour they replace: no run, no move, no bomb
const six = () => Array.from({ length: 64 }, (_, i) => gem((i % 8 + 2 * Math.floor(i / 8)) % 6));
const unmovable = edit(six(), [[3, 3, gem(3, 'h')], [4, 4, gem(0, 'v')]]);
assert.equal(findMove(unmovable), null);
const sh = g.json(`shuffle(${JSON.stringify(unmovable)}, Math.random)`);
assert.equal(tally(sh), tally(unmovable));
assert.deepEqual(findRuns(sh), []);
assert.ok(findMove(sh));
const mono = Array(64).fill(gem(2)); // every order has runs
const fresh = g.json(`shuffle(${JSON.stringify(mono)}, () => 0)`);
assert.deepEqual(fresh, g.json('makeBoard(() => 0)'));

// ---- Valid swap: swapping 150 ms, clearing 200 ms, falling 250 ms; moves -1 ----
// row 7 reads 0 0 [3] ... with a 0 above the 3: swap it down for a red 3-run
const three = () => edit(base(), [[7, 0, 0], [7, 1, 0], [6, 2, 0]]);
g = game();
g.put(three());
g.tap(6, 2);
assert.equal(g.run('sel'), idx(6, 2));
g.tap(7, 2);
assert.deepEqual(g.json('[phase, swap]'), ['swapping', { a: idx(6, 2), b: idx(7, 2), valid: true, back: false }]);
assert.equal(g.run('moves'), 30); // counted when the slide lands
g.step(149);
assert.equal(g.run('phase'), 'swapping');
g.step(1);
assert.deepEqual(g.json('[phase, moves, cascade, [...pending.set].sort((a, b) => a - b)]'), ['clearing', 29, 1, [56, 57, 58]]);
assert.equal(g.json('board[58].c'), 0);
g.step(199);
assert.equal(g.run('phase'), 'clearing');
queue = colours(0, 1, 2); // refill, top of columns 0-2
g.step(1);
assert.deepEqual(g.json('[phase, score, reds]'), ['falling', 30, 3]);
assert.deepEqual(g.json('[0, 1, 2].map(c => from[c])'), [-1, -1, -1]);
g.step(249);
assert.equal(g.run('phase'), 'falling');
g.step(1);
assert.equal(g.run('phase'), 'idle');
assert.equal(g.hud(), 'Level 1 · Score 30 / 1000 · 29 moves · Red 3 / 12');

// ---- Invalid swap: there and back (150 ms each), board and moves unchanged ----
g = game();
g.put(three());
let before = g.json('board');
g.tap(5, 0);
g.tap(5, 1);
assert.deepEqual(g.json('[phase, swap.valid]'), ['swapping', false]);
assert.equal(g.status(), 'No line there, so the gems swap back.');
g.step(150);
assert.deepEqual(g.json('[phase, swap.back]'), ['swapping', true]);
g.step(149);
assert.equal(g.run('phase'), 'swapping');
g.step(1);
assert.deepEqual(g.json('[phase, swap, moves, sel]'), ['idle', null, 30, null]);
assert.deepEqual(g.json('board'), before);

// ---- Non-adjacent pick moves the selection; a second press on the selected gem deselects it ----
g.tap(2, 2);
g.tap(4, 2);
assert.deepEqual(g.json('[phase, sel]'), ['idle', idx(4, 2)]);
g.tap(4, 5);
assert.equal(g.run('sel'), idx(4, 5)); // same row, three apart
g.tap(4, 5);
assert.equal(g.run('sel'), null);
g.tap(3, 3);
g.tap(4, 4); // diagonal is not adjacent
assert.deepEqual(g.json('[phase, sel]'), ['idle', idx(4, 4)]);

// ---- Busy input: pointer, arrows, Space and Enter do nothing while not idle ----
g = game();
g.put(three());
g.tap(6, 2);
g.tap(7, 2);
for (const ph of ['swapping', 'clearing', 'falling']) {
  while (g.run('phase') !== ph) g.step(10);
  const s = g.state();
  g.tap(0, 0);
  g.ptr('pointerdown', 6, 6);
  g.ptr('pointermove', 6, 7);
  g.key('ArrowLeft');
  g.key('Space');
  g.key('Enter');
  assert.deepEqual(g.state(), s, `input acted while ${ph}`);
}

// ---- Cascade: points = 10 x cleared x cascade number ----
// the 3-run in row 7 drops column 2, whose 1 lands beside the two 1s in row 6
g = game();
g.put(edit(three(), [[5, 2, 1], [6, 3, 1], [6, 4, 1]]));
assert.deepEqual(findRuns(g.json('board')), []);
g.tap(6, 2);
g.tap(7, 2);
queue = colours(0, 1, 2, 0, 1, 2);
g.step(150);
g.step(200);
assert.equal(g.run('score'), 30);
g.step(250);
assert.deepEqual(g.json('[phase, cascade, [...pending.set].sort((a, b) => a - b)]'), ['clearing', 2, [idx(6, 2), idx(6, 3), idx(6, 4)]]);
assert.equal(g.status(), 'Combo x2!');
g.step(200);
assert.equal(g.run('score'), 30 + 10 * 3 * 2);
g.settle();
assert.deepEqual(g.json('[phase, score, moves, reds]'), ['idle', 90, 29, 3]);

// ---- Match 4: a red line gem stays at the swapped cell; 3 reds counted ----
g = game();
g.put(edit(three(), [[7, 3, 0]]));
g.tap(6, 2);
g.tap(7, 2);
queue = colours(1, 2, 1);
g.step(150);
assert.deepEqual(g.json('pending.made'), [[idx(7, 2), gem(0, 'h')]]);
g.step(200);
assert.deepEqual(g.json('[score, reds, board[58]]'), [30, 3, gem(0, 'h')]);
g.settle();
assert.deepEqual(g.json('board[58]'), gem(0, 'h'));

// ---- Bomb swaps: always valid, a move is spent ----
g = game();
g.put(edit(base(), [[7, 0, BOMB]]));
const fives = g.json('board.filter(x => x.c === 5).length');
g.tap(7, 0);
g.tap(7, 1);
assert.equal(g.json('swap.valid'), true);
g.step(150);
assert.deepEqual(g.json('[moves, pending.set.size, pending.set.has(57)]'), [29, fives + 1, true]); // the bomb, now at 57
g.step(200);
assert.equal(g.run('score'), 10 * (fives + 1));
g.settle();

g = game();
g.put(edit(base(), [[7, 0, BOMB], [7, 1, BOMB]]));
g.key('ArrowDown'); // keyboard: cursor from 0 down to row 7 ...
for (let n = 0; n < 6; n++) g.key('ArrowDown');
g.key('Space'); // ... select ...
assert.equal(g.run('sel'), 56);
g.key('ArrowRight'); // ... and swap right
assert.deepEqual(g.json('[phase, swap.a, swap.b, swap.valid]'), ['swapping', 56, 57, true]);
g.step(150);
assert.equal(g.json('pending.set.size'), 64);
g.step(200);
assert.equal(g.run('score'), 640);

// ---- Level cleared: settled with score >= target and reds >= goal; Space / Enter / board click / #next ----
for (const go of ['Space', 'Enter', 'tap', 'next']) {
  g = game();
  g.put(three(), 'score = 990; reds = 9; moves = 1'); // level cleared beats out of moves
  g.tap(6, 2);
  g.tap(7, 2);
  queue = colours(0, 1, 2);
  g.settle();
  assert.deepEqual(g.json('[phase, score, reds]'), ['next', 1020, 12]);
  assert.equal(g.status(), 'Level 1 cleared! Press Space, Enter, click the board or Next level.');
  assert.equal(g.els.next.hidden, false);
  g.key('ArrowLeft');
  assert.equal(g.run('phase'), 'next');
  if (go === 'tap') g.ptr('pointerdown', 3, 3);
  else if (go === 'next') g.click('next');
  else g.key(go);
  const s = g.state();
  assert.deepEqual([s.phase, s.level, s.score, s.target, s.moves, s.reds, s.goal, s.sel], ['idle', 2, 1020, 2000, 30, 0, 12, null], go);
  assert.deepEqual(findRuns(s.board), []);
  assert.ok(s.board.every(x => x.k === ''));
  assert.equal(g.hud(), 'Level 2 · Score 1020 / 2000 · 30 moves · Red 0 / 12');
  assert.equal(g.els.next.hidden, true);
}
// level 3 from level 2: target += 800 + 200 * 2, goal = 10 + 2 * 2
g.run("phase = 'next'; nextLevel()");
assert.deepEqual(g.json('[level, target, goal]'), [3, 3200, 14]);
// nextLevel does nothing outside 'next'
g.click('next');
assert.equal(g.run('level'), 3);
// a focused Next level button that hides is blurred, so focus isn't left on a button a later Space would click
g.run("phase = 'next'; render()");
g.els.next.focus();
g.run("phase = 'idle'; render()");
assert.equal(g.focused.el, null);
// a mouse click blurs #new / #next; keyboard activation (detail 0) keeps focus
g.document.getElementById('new').focus();
g.click('new', 1);
assert.equal(g.focused.el, null);
g.els.new.focus();
g.click('new');
assert.equal(g.focused.el, g.els.new);
g.run("phase = 'next'");
g.els.next.focus();
g.click('next', 1);
assert.deepEqual([g.focused.el, g.run('phase')], [null, 'idle']);
// score alone is not enough
g = game();
g.put(three(), 'score = 990; reds = 0');
g.tap(6, 2);
g.tap(7, 2);
queue = colours(0, 1, 2);
g.settle();
assert.equal(g.run('phase'), 'idle');

// ---- Out of moves: over, best re-read and saved only when beaten ----
const store = { 'gemswap-best': '20' };
g = game({ localStorage: memStorage(store) });
assert.equal(g.run('best'), 20);
g.put(three(), 'moves = 1');
g.tap(6, 2);
g.tap(7, 2);
queue = colours(0, 1, 2);
g.settle();
assert.deepEqual(g.json('[phase, score, best]'), ['over', 30, 30]);
assert.equal(store['gemswap-best'], '30');
assert.equal(g.status(), 'Out of moves. Score: 30. Best: 30. Press N or New game.');
g.calls.length = 0;
g.run('render()');
assert.ok(g.calls.some(([k, , t]) => k === 'fillText' && t === 'Best 30 · N or New game'), 'best on the game-over screen');
g.tap(6, 2);
g.key('Space');
assert.deepEqual(g.json('[phase, sel]'), ['over', null]);
g.key('KeyN');
assert.deepEqual(g.json('[phase, score, moves, best]'), ['idle', 0, 30, 30]);
// another tab raised it after load: kept, and not overwritten by a lower score
g.put(three(), 'moves = 1');
store['gemswap-best'] = '500';
g.tap(6, 2);
g.tap(7, 2);
queue = colours(0, 1, 2);
g.settle();
assert.deepEqual([g.run('best'), store['gemswap-best']], [500, '500']);
assert.match(g.status(), /Score: 30\. Best: 500\./);
// junk, blocked and missing storage: best 0, no throw
assert.equal(game({ localStorage: { getItem: () => 'junk', setItem() {} } }).run('best'), 0);
const boom = () => { throw new Error('SecurityError'); };
for (const globals of [{ localStorage: { getItem: boom, setItem: boom } }, {}]) {
  g = game(globals);
  assert.equal(g.run('best'), 0);
  g.put(three(), 'moves = 1');
  g.tap(6, 2);
  g.tap(7, 2);
  queue = colours(0, 1, 2);
  g.settle();
  assert.deepEqual(g.json('[phase, best]'), ['over', 30]);
}

// ---- No moves left: reshuffle the same gems at the end of a move ----
g = game();
g.put(unmovable, "phase = 'falling'; from = Array(64).fill(0)");
g.step(250);
assert.equal(g.run('phase'), 'idle');
assert.equal(tally(g.json('board')), tally(unmovable));
assert.deepEqual(findRuns(g.json('board')), []);
assert.ok(findMove(g.json('board')));
assert.equal(g.status(), 'No moves left, so the board was reshuffled.');

// ---- Hint: after 5 s idle, findMove's cells get a ring; board input clears it ----
g = game();
g.put(three());
g.step(4999);
assert.equal(g.run('hint'), null);
g.step(1);
assert.deepEqual(g.json('hint'), [idx(6, 2), idx(7, 2)]);
assert.equal(g.status(), 'Hint: try row 7, column 3 with the gem below.');
g.calls.length = 0;
g.run('render()');
assert.equal(g.calls.filter(([k, pen]) => k === 'stroke' && pen.strokeStyle === '#7ee0ff').length, 2);
g.key('ArrowRight');
assert.deepEqual(g.json('[hint, idleMs, cur]'), [null, 0, 1]);
g.step(4000);
g.tap(0, 0);
g.step(4000);
assert.equal(g.run('hint'), null); // the tap restarted the clock
g.step(1000);
assert.ok(g.json('hint'));
g.ptr('pointerdown', 0, 0); // tapping the selected gem again
assert.equal(g.run('hint'), null);
g.ptr('pointerup', 0, 0);
assert.equal(g.run('sel'), null);
// a horizontal hint: the 0 at (0, 1) swapped left lines up column 0
g = game();
g.put(edit(base(), [[0, 0, 1], [0, 1, 0], [1, 0, 0], [2, 0, 0]]));
g.step(5000);
assert.deepEqual(g.json('hint'), [0, 1]);
assert.equal(g.status(), 'Hint: try row 1, column 1 with the gem to its right.');

// ---- Keyboard: arrows move the cursor (clamped); Space / Enter select and deselect; an arrow swaps the selection ----
g = game();
g.put(three());
g.key('ArrowLeft');
g.key('ArrowUp');
assert.equal(g.run('cur'), 0);
g.key('ArrowRight');
g.key('ArrowDown');
assert.equal(g.run('cur'), 9);
g.key('Enter');
assert.equal(g.run('sel'), 9);
g.key('NumpadEnter');
assert.equal(g.run('sel'), null);
g.key('Space', { repeat: true }); // held keys don't act
g.key('Space', { ctrlKey: true });
assert.equal(g.run('sel'), null);
g.key('Space', { target: g.document.getElementById('new') }); // a focused button keeps Space / Enter
assert.equal(g.run('sel'), null);
let prevented = 0;
g.key('ArrowUp', { preventDefault: () => prevented++ });
g.key('Space', { preventDefault: () => prevented++ });
assert.equal(prevented, 2); // no page scroll; that Space selected the gem at the cursor
g.key('ArrowUp'); // selected at row 0: no neighbour above, nothing happens
assert.deepEqual(g.json('[phase, sel]'), ['idle', 1]);
// N resets at any time, even mid-swap
g.put(three());
g.tap(6, 2);
g.tap(7, 2);
g.key('KeyN');
assert.deepEqual(g.json('[phase, swap, moves, score]'), ['idle', null, 30, 0]);

// ---- Pointer drag: half a cell picks the neighbour; less does nothing; another pointer is ignored ----
g = game();
g.put(three());
g.ptr('pointerdown', 6, 2);
g.ptr('pointermove', 6, 2, { clientY: 5 + 6 * 28 + 14 + 13 }); // 13 px: under half of 28
assert.equal(g.run('phase'), 'idle');
g.ptr('pointermove', 6, 2, { clientY: 5 + 6 * 28 + 14 + 14, pointerId: 2 });
assert.equal(g.run('phase'), 'idle');
g.ptr('pointermove', 6, 2, { clientY: 5 + 6 * 28 + 14 + 14, clientX: 10 + 2 * 28 + 14 + 5 });
assert.deepEqual(g.json('[phase, swap.a, swap.b]'), ['swapping', idx(6, 2), idx(7, 2)]);
g.ptr('pointerup', 7, 2);
g.settle();
// a drag off the board edge does nothing; pointercancel drops the drag
g = game();
g.put(three());
g.ptr('pointerdown', 0, 0);
g.ptr('pointermove', 0, 0, { clientX: 0 });
assert.deepEqual(g.json('[phase, drag]'), ['idle', null]);
g.ptr('pointerdown', 3, 3);
g.ptr('pointercancel', 3, 3);
g.ptr('pointermove', 3, 3, { clientX: 200 });
assert.equal(g.run('phase'), 'idle');
// other buttons and other targets are ignored
g.run('sel = null');
g.ptr('pointerdown', 3, 3, { button: 2 });
g.ptr('pointerdown', 3, 3, { target: g.els.hud });
assert.equal(g.run('sel'), null);

// ---- #status: a valid swap clears the last note; cursor moves and selections are announced ----
g = game();
g.put(three());
g.tap(5, 0);
g.tap(5, 1);
g.settle();
assert.equal(g.status(), 'No line there, so the gems swap back.');
g.tap(6, 2);
g.tap(7, 2);
assert.equal(g.status(), '');
g.settle();
g.run('cur = 0');
g.key('ArrowDown');
assert.equal(g.status(), 'Row 2, column 1: ' + g.run('NAMES[board[8].c]'));
g.key('ArrowUp');
assert.equal(g.status(), 'Row 1, column 1: ' + g.run('NAMES[board[0].c]'));
g.run('board[0] = { c: 0, k: "" }; board[1] = { c: 2, k: "v" }; board[2] = { c: -1, k: "b" }; board[3] = { c: 4, k: "h" }');
g.key('Space');
assert.equal(g.status(), 'Row 1, column 1: red circle, selected');
g.key('Space');
assert.equal(g.status(), 'Row 1, column 1: red circle, deselected');
g.key('ArrowRight');
assert.equal(g.status(), 'Row 1, column 2: yellow diamond line gem, clears its column');
g.key('ArrowRight');
assert.equal(g.status(), 'Row 1, column 3: colour bomb');
g.key('ArrowRight');
assert.equal(g.status(), 'Row 1, column 4: blue hexagon line gem, clears its row');

// ---- A live pointer drag is dropped by a keyboard swap ----
g = game();
g.put(three());
g.ptr('pointerdown', 6, 2);
assert.ok(g.json('drag'));
g.key('ArrowDown');
assert.deepEqual(g.json('[phase, drag]'), ['swapping', null]);

// ---- New game button mid-play ----
g = game();
g.put(three(), 'score = 500; moves = 12; level = 2');
g.tap(6, 2);
g.tap(7, 2);
g.step(160);
g.click('new');
assert.deepEqual(g.json('[phase, level, score, moves, target, goal, reds, swap, pending, sel]'), ['idle', 1, 0, 30, 1000, 12, 0, null, null, null]);

// ---- Frame loop: step(min(dt, 100)) then render, re-queued ----
const frames = [];
g = game({ requestAnimationFrame: (fn) => frames.push(fn) });
assert.equal(frames.length, 1);
frames.shift()(1000); // the first frame only renders
assert.equal(g.els.hud.textContent, 'Level 1 · Score 0 / 1000 · 30 moves · Red 0 / 12');
g.put(three());
g.tap(6, 2);
g.tap(7, 2);
frames.shift()(1016);
assert.equal(g.run('t'), 16);
frames.shift()(5000);
assert.equal(g.run('t'), 116, 'dt capped at 100 ms');
assert.equal(frames.length, 1);
queue = colours(0, 1, 2);
for (let n = 1; n < 100 && g.run('phase') !== 'idle'; n++) frames.shift()(5000 + n * 16);
assert.equal(g.els.hud.textContent, 'Level 1 · Score 30 / 1000 · 29 moves · Red 3 / 12', 'frame rendered the move');
const ws = g.writes.status;
for (let i = 0; i < 10; i++) frames.shift()(7000 + i * 16);
assert.equal(g.writes.status, ws, 'aria-live status rewritten with the same text');

// ---- render() is read-only, and #status / #hud are written only on change ----
g = game();
g.put(edit(three(), [[7, 3, 0]]));
g.tap(6, 2);
g.tap(7, 2);
queue = colours(1, 2, 1);
for (const ms of [0, 70, 80, 100, 100, 100, 100, 100]) {
  g.step(ms);
  const s = g.state();
  g.run('render(); render()');
  assert.deepEqual(g.state(), s);
}
g.settle();
const w = { ...g.writes };
g.run('render(); render()');
assert.deepEqual([g.writes.status, g.writes.hud], [w.status, w.hud]);

// ---- Review cases ----
const X0 = 10 + 3 * 28 + 14, Y0 = 5 + 3 * 28 + 14; // centre of cell (3, 3) on the half-size canvas
// browser shortcuts pass through; a held arrow is still kept from scrolling but does nothing
g = game();
g.put(three());
prevented = 0;
const count = { preventDefault: () => prevented++ };
g.key('ArrowLeft', { altKey: true, ...count });
g.key('ArrowLeft', { metaKey: true, ...count });
g.key('Enter', { ctrlKey: true, ...count });
assert.equal(prevented, 0);
g.key('ArrowRight', { repeat: true, ...count });
assert.deepEqual([prevented, g.run('cur')], [1, 1]); // a held arrow is kept from scrolling and keeps moving the cursor
// Space / Enter / NumpadEnter on a button are left to the button
prevented = 0;
for (const code of ['Space', 'Enter', 'NumpadEnter']) g.key(code, { target: g.document.getElementById('new'), ...count });
assert.equal(prevented, 0);
// an arrow that acts on the board takes focus off a focused button
g.els.new.focus();
g.key('ArrowRight', { target: g.els.new });
assert.deepEqual([g.focused.el, g.run('cur')], [null, 2]);
// KeyN held or with a modifier doesn't reset
g.run('score = 500');
for (const o of [{ repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) g.key('KeyN', o);
assert.equal(g.run('score'), 500);
// reset clears a selection and a showing hint
g.tap(0, 0);
g.step(5000);
assert.deepEqual(g.json('[sel, !!hint]'), [0, true]);
g.key('KeyN');
assert.deepEqual(g.json('[sel, hint]'), [null, null]);

// board input empties #status: a tap after a hint
g = game();
g.put(three());
g.step(5000);
assert.match(g.status(), /^Hint: /);
g.tap(0, 0);
assert.deepEqual([g.status(), g.run('hint')], ['', null]);
// releasing a held, selected gem deselects it and dismisses a hint that came up meanwhile
g.ptr('pointerdown', 0, 0);
g.step(5000);
assert.ok(g.json('hint'));
g.ptr('pointerup', 0, 0);
assert.deepEqual([g.run('sel'), g.run('hint'), g.status()], [null, null, '']);

// a settled move announces score, moves and reds; combos prefix it; one move is singular
g = game();
g.put(three());
g.tap(6, 2);
g.tap(7, 2);
queue = colours(0, 1, 2);
g.settle();
assert.equal(g.status(), 'Score 30. 29 moves left, red 3 of 12.');
g = game();
g.put(edit(three(), [[5, 2, 1], [6, 3, 1], [6, 4, 1]]), 'moves = 2');
g.tap(6, 2);
g.tap(7, 2);
queue = colours(0, 1, 2, 0, 1, 2);
g.settle();
assert.equal(g.status(), 'Combo x2! Score 90. 1 move left, red 3 of 12.');

// reds alone don't clear a level
g = game();
g.put(three(), 'reds = 20');
g.tap(6, 2);
g.tap(7, 2);
queue = colours(0, 1, 2);
g.settle();
assert.deepEqual(g.json('[phase, reds]'), ['idle', 23]);

// a coloured gem picked first, then a bomb: valid, and the bomb clears the gem's colour
g = game();
g.put(edit(base(), [[7, 1, BOMB]]));
g.tap(7, 0);
g.tap(7, 1);
assert.equal(g.json('swap.valid'), true);
g.step(150);
const fours = g.json('board.map((x, i) => x.c === 4 ? i : -1).filter(i => i >= 0)');
assert.deepEqual(sorted(g.json('[...pending.set]')), sorted([56, ...fours]));
assert.ok(fours.includes(57));
// bomb + a colour-X line gem whose row crosses the bomb: the line fires, the swapped bomb doesn't fire again
// (colour 1 is the most common, so a bomb hit would take (2, 2), (4, 4) and (5, 5) too)
const crossed = sparse([[7, 0, gem(2, 'h')], [7, 1, BOMB], [0, 0, 2], [3, 3, 2], [7, 5, 1], [2, 2, 1], [4, 4, 1], [5, 5, 1]]);
assert.deepEqual(bombClear(crossed, 56, 57), [0, 27, 56, 57, 61]);

// cascades: a 4-run still makes a line gem (second cell), and a line gem still fires; a cleared red line gem counts
g = game();
g.put(edit(base(), [[7, 0, 0], [7, 1, 0], [7, 2, 0], [7, 3, 0]]), "phase = 'falling'; from = Array(64).fill(0); cascade = 1");
g.step(250);
assert.deepEqual(g.json('[phase, cascade, pending.made]'), ['clearing', 2, [[57, gem(0, 'h')]]]);
g = game();
g.put(edit(base(), [[7, 0, 0], [7, 1, 0], [7, 2, gem(0, 'v')]]), "phase = 'falling'; from = Array(64).fill(0); cascade = 1");
g.step(250);
assert.deepEqual(sorted(g.json('[...pending.set]')), sorted([56, 57, 2, 10, 18, 26, 34, 42, 50, 58]));
g.step(200);
assert.deepEqual(g.json('[reds, score]'), [3, 10 * 10 * 2]);

// drags left, right and up pick that neighbour; a non-primary pointer is ignored; a selected gem can be dragged
for (const [dx, dy, j] of [[-14, 0, 26], [14, 0, 28], [0, -14, 19]]) {
  g = game();
  g.put(three());
  g.ptr('pointerdown', 3, 3);
  g.ptr('pointermove', 3, 3, { clientX: X0 + dx, clientY: Y0 + dy });
  assert.deepEqual(g.json('[swap.a, swap.b]'), [27, j]);
}
g = game();
g.put(three());
g.ptr('pointerdown', 3, 3, { isPrimary: false });
assert.deepEqual(g.json('[sel, drag]'), [null, null]);
g.tap(6, 2);
g.ptr('pointerdown', 6, 2);
g.ptr('pointermove', 6, 2, { clientY: 5 + 6 * 28 + 14 + 14 });
assert.deepEqual(g.json('[phase, swap.a, swap.b, swap.valid]'), ['swapping', 50, 58, true]);

// out of moves on a board with no move: game over, not a reshuffle
g = game();
g.put(unmovable, "phase = 'falling'; from = Array(64).fill(0); moves = 0");
g.step(250);
assert.equal(g.run('phase'), 'over');
assert.deepEqual(g.json('board'), unmovable);

// makeBoard and shuffle reject a first attempt with no valid move
queue = six().map(x => (x.c + 0.5) / 6); // makeBoard's first try draws exactly the no-move board
let made = g.json('makeBoard(Math.random)');
assert.equal(queue.length, 0);
assert.notDeepEqual(made, six());
assert.ok(findMove(made));
queue = Array(63).fill(0.99999); // shuffle's first try is the identity: no run, but no move
made = g.json(`shuffle(${JSON.stringify(six())}, Math.random)`);
assert.equal(queue.length, 0);
assert.notDeepEqual(made, six());
assert.equal(tally(made), tally(six()));
assert.ok(findMove(made));
assert.deepEqual(findRuns(made), []);

// drawing: six different shapes, stripes along their line in the dark edge colour, the bomb's ring, cursor, selection, banner
const drawn = (code) => { g.calls.length = 0; g.run(code); return g.calls.map(([k, pen, ...a]) => ({ k, pen, a })); };
const shapes = [0, 1, 2, 3, 4, 5].map(c => JSON.stringify(drawn(`drawGem({ c: ${c}, k: '' }, 100, 100, 1)`).filter(x => ['arc', 'moveTo', 'lineTo'].includes(x.k)).map(x => [x.k, ...x.a])));
assert.equal(new Set(shapes).size, 6);
for (const k of ['h', 'v']) {
  const calls = drawn(`drawGem({ c: 2, k: '${k}' }, 100, 100, 1)`);
  const stripe = calls.slice(calls.map(x => x.k).lastIndexOf('beginPath') + 1);
  assert.deepEqual(stripe.map(x => x.k), ['moveTo', 'lineTo', 'moveTo', 'lineTo', 'stroke']);
  for (const n of [0, 2]) {
    const [from, to] = [stripe[n].a, stripe[n + 1].a];
    if (k === 'h') assert.ok(from[1] === to[1] && from[0] !== to[0], 'h stripes run across');
    else assert.ok(from[0] === to[0] && from[1] !== to[1], 'v stripes run down');
  }
  assert.equal(stripe[4].pen.strokeStyle, '#0b0e13');
}
const bombCalls = drawn('drawGem({ c: -1, k: "b" }, 100, 100, 1)');
assert.ok(bombCalls.some(x => x.k === 'fill' && x.pen.fillStyle === '#f4f4f4'));
const ringAt = bombCalls.findIndex(x => x.k === 'arc' && x.a[2] === 11);
assert.ok(ringAt > 0 && bombCalls[ringAt + 1].k === 'stroke' && bombCalls[ringAt + 1].pen.strokeStyle === '#0b0e13' && bombCalls[ringAt + 1].pen.lineWidth === 4);
g = game();
g.put(three(), 'cur = 9; sel = 20');
const boxes = drawn('render()').filter(x => x.k === 'strokeRect').map(x => [x.pen.strokeStyle, ...x.a]);
assert.deepEqual(boxes, [['#ff9f1c', 59, 59, 50, 50], ['#ffffff', 225.5, 113.5, 53, 53]]);
const banner = drawn("phase = 'next'; render()").filter(x => x.k === 'fillText').map(x => x.a[0]);
assert.deepEqual(banner, ['Level 1 cleared', 'Score 0', 'Space, Enter or click for the next level']);

// ---- Review cases, round 3 ----
// the labelled N on any layout: e.key 'n' / 'N' resets whatever e.code is; a held one doesn't
g = game();
g.put(three());
for (const [code, key] of [['KeyB', 'n'], ['KeyL', 'N']]) {
  g.run('score = 500');
  g.key(code, { key });
  assert.equal(g.run('score'), 0, `${code} as ${key}`);
}
g.run('score = 500');
g.key('KeyB', { key: 'n', repeat: true });
assert.equal(g.run('score'), 500);

// an arrow into the wall keeps #status, the hint and its clock
g = game();
g.put(three());
g.step(5000);
const hinted = g.status();
g.key('ArrowLeft');
g.key('ArrowUp');
assert.deepEqual([g.status(), !!g.json('hint'), g.run('idleMs'), g.run('cur')], [hinted, true, 5000, 0]);

// an arrow during a swap still takes focus off a focused button, and does nothing else
g = game();
g.put(three());
g.tap(6, 2);
g.tap(7, 2);
g.document.getElementById('new').focus();
g.key('ArrowRight', { target: g.els.new });
assert.deepEqual([g.focused.el, g.run('phase'), g.run('cur')], [null, 'swapping', 58]);

// after a keyboard swap the cursor is on the moved-to cell
g = game();
g.put(three());
g.run('cur = 50');
g.key('Space');
g.key('ArrowDown');
assert.deepEqual(g.json('[phase, swap.a, swap.b, cur]'), ['swapping', 50, 58, 58]);

// a tap moves the cursor, so Space acts on the tapped gem, never swapping it with the old cursor cell; New game and N put it back at 0
g = game();
g.put(three());
g.tap(0, 1);
assert.deepEqual(g.json('[cur, sel]'), [1, 1]);
g.key('Space');
assert.deepEqual(g.json('[phase, sel, cur]'), ['idle', null, 1]);
g.tap(3, 3);
g.tap(3, 3); // deselected on release
g.key('Space');
assert.deepEqual(g.json('[phase, sel, cur]'), ['idle', 27, 27]);
g.click('new');
assert.equal(g.run('cur'), 0);
g.tap(3, 3);
g.key('KeyN');
assert.equal(g.run('cur'), 0);

// mid-phase drawing: the slide back, the clear shrink, the eased fall, the hint pulse
const redArcs = () => drawn('render()').filter(x => x.k === 'arc' && x.pen.fillStyle === '#e5484d').map(x => x.a.slice(0, 3));
g = game();
g.put(three());
g.tap(7, 0);
g.tap(6, 0); // the red at (7, 0) up into row 6 makes no line
assert.equal(g.json('swap.valid'), false);
g.step(150);
g.step(75); // halfway back: between rows 6 and 7
assert.deepEqual(redArcs().filter(([x]) => x === 28), [[28, 6.5 * 56 + 28, 20]]);
g.step(45); // 80% of the way back
const [[, yBack]] = redArcs().filter(([x]) => x === 28);
assert.ok(Math.abs(yBack - (6.8 * 56 + 28)) < 1e-9, `back-leg y ${yBack}`);
g = game();
g.put(three());
g.tap(6, 2);
g.tap(7, 2);
g.step(150);
g.step(100); // halfway through clearing: the three reds at half size
assert.deepEqual(redArcs(), [[28, 420, 10], [84, 420, 10], [140, 420, 10]]);
queue = colours(0, 1, 2);
g.step(100);
g.step(125); // halfway through the fall: the new red at (0, 0), from row -1, has eased a quarter of the way (linear would be half)
assert.deepEqual(redArcs(), [[28, -0.75 * 56 + 28, 20]]);
g = game();
g.put(three());
g.step(5000);
const rings = () => drawn('render()').filter(x => x.k === 'arc' && x.pen.strokeStyle === '#7ee0ff').map(x => x.a[2]);
const ringsA = rings();
g.step(100);
const ringsB = rings();
assert.deepEqual([ringsA.length, ringsB.length], [2, 2]);
assert.notEqual(ringsA[0], ringsB[0], 'the hint ring pulses');
assert.ok([...ringsA, ...ringsB].every(r => r >= 22 && r <= 26));

console.log('all gemswap tests passed');
