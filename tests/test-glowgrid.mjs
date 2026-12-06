// Self-check for glowgrid.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-glowgrid-lights-puzzle.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../glowgrid.html', import.meta.url), 'utf8');

// Page: one bare <script>, DOM buttons (no canvas, timers, rAF, sound, assets, saved scores or emoji), never the classic toy's name
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['setTimeout', 'setInterval', 'requestAnimationFrame', '<canvas', '<audio', 'Audio(', 'src=', 'href=', '@import', 'url(', 'localStorage']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.ok(!/lights\s*out/i.test(html), 'classic name in page');
assert.match(html, /<title>Glowgrid<\/title>/);
assert.match(html, /id="status" aria-live="polite"/);
assert.match(html, /<button id="new">New puzzle<\/button>/);
assert.match(html, /<button id="restart">Reset to start<\/button>/);
assert.match(html, /<button id="hint">Show hint<\/button>/);
assert.match(html, /<div id="board" role="group" aria-label="Board, 5 by 5\./);
assert.match(html, /#board \{[^}]*grid-template-columns: repeat\(5, 1fr\);[^}]*grid-template-rows: repeat\(5, 1fr\);/);
assert.match(html, /button:focus-visible \{ outline: 3px solid #ffcf5c/);
assert.match(html, /\.cell\[aria-disabled="true"\] \{ cursor: default; \}/);
assert.match(html, /@media \(forced-colors: active\) \{[^@]*\.cell\.on \{ forced-color-adjust: none; background: Highlight;[^@]*\.cell\.hint \{ border:[^@]*button:focus-visible \{ outline-color: CanvasText; \}\s*\}/);
assert.match(html, /<div id="keys">Click \/ tap \/ Enter \/ Space: press a light · H: hint · R: reset · N: new puzzle<\/div>/);

// DOM stub: one persistent element per id (every id must exist in the markup), created elements tracked as children
function makeDoc() {
  // sets: every write (text, attributes, className); writes: text writes per id
  const els = {}, listeners = {}, touches = { sets: 0 }, writes = {};
  const node = (id, tag) => {
    const attrs = {}, props = { className: '' };
    let text = '';
    if (id) writes[id] = 0;
    const set = () => { touches.sets++; };
    const el = {
      id, tag, children: [], parent: null,
      get textContent() { return text; },
      set textContent(v) { text = String(v); set(); if (id) writes[id]++; },
      setAttribute(k, v) { attrs[k] = String(v); set(); },
      getAttribute(k) { return attrs[k] ?? null; },
      appendChild(c) { this.children.push(c); c.parent = this; return c; },
    };
    Object.defineProperty(el, 'className', { get: () => props.className, set: (v) => { props.className = v; set(); } });
    return el;
  };
  const document = {
    getElementById: (id) => {
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      return (els[id] ??= node(id));
    },
    createElement: (tag) => node(undefined, tag),
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  return { document, els, listeners, touches, writes };
}

// Math.random returns queued values, else a seeded PRNG; every draw is logged so a test can replay generation
let queue = [], drawn = [], seed = 12345;
const prng = () => { // mulberry32: 32-bit integer math, so no bits are lost to float rounding
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const stubMath = Object.assign(Object.create(Math), { random: () => { const r = queue.length ? queue.shift() : prng(); drawn.push(r); return r; } }); // spread would be empty: Math's props are non-enumerable

function game() {
  const d = makeDoc();
  const g = load('../glowgrid.html', { document: d.document, Math: stubMath });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`)); // arrays cross the vm boundary badly
  const cells = () => d.els.board.children;
  const click = (target) => d.listeners.click({ target });
  const tap = (i) => click(cells()[i]);
  const button = (id) => click(d.document.getElementById(id));
  let prevented = 0;
  const key = (code, o = {}) => d.listeners.keydown({ code, repeat: false, preventDefault: () => prevented++, ...o });
  const lit = () => cells().flatMap((c, i) => (c.className.split(' ').includes('on') ? [i] : []));
  const hinted = () => cells().flatMap((c, i) => (c.className.split(' ').includes('hint') ? [i] : []));
  const status = () => d.els.status.textContent;
  const hud = () => [d.els.moves.textContent, d.els.par.textContent];
  return { ...g, ...d, prevented: () => prevented, json, cells, click, tap, button, key, lit, hinted, status, hud };
}
const On = (...idx) => Array.from({ length: 25 }, (_, i) => idx.includes(i));
const litOf = (b) => b.flatMap((on, i) => (on ? [i] : []));

// Reference: replays reset()'s draws (par, then a partial Fisher-Yates) and returns the par, the distinct picks and the start board
const refPress = (b, i) => {
  const r = Math.floor(i / 5), c = i % 5;
  const n = b.slice();
  for (const [rr, cc] of [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) if (rr >= 0 && rr < 5 && cc >= 0 && cc < 5) n[rr * 5 + cc] = !n[rr * 5 + cc];
  return n;
};
function replay(rs) {
  rs = rs.slice();
  const draw = () => { assert.ok(rs.length > 0, 'replay: draws exhausted'); return rs.shift(); };
  for (;;) {
    const par = 10 + Math.floor(draw() * 11), cells = [...Array(25).keys()], picks = [];
    let b = Array(25).fill(false);
    for (let k = 0; k < par; k++) {
      const j = k + Math.floor(draw() * (25 - k));
      [cells[k], cells[j]] = [cells[j], cells[k]];
      picks.push(cells[k]);
      b = refPress(b, cells[k]);
    }
    if (b.includes(true)) { assert.equal(rs.length, 0, 'draws left after the last puzzle'); return { par, picks, b }; }
  }
}

let g = game();
const press = g.run('press'), solve = g.run('solve');
const solveIdx = (b) => { const s = solve(b); return s === null ? null : [...s]; };

// ---- Pure rules: press ----
assert.deepEqual(litOf([...press(On(), 12)]), [7, 11, 12, 13, 17], 'centre');
assert.deepEqual(litOf([...press(On(), 0)]), [0, 1, 5], 'corner');
assert.deepEqual(litOf([...press(On(), 2)]), [1, 2, 3, 7], 'edge');
assert.deepEqual(litOf([...press(On(), 24)]), [19, 23, 24], 'far corner');
assert.deepEqual(litOf([...press(On(), 5)]), [0, 5, 6, 10], 'left edge, no wrap to 4');
assert.deepEqual(litOf([...press(On(), 9)]), [4, 8, 9, 14], 'right edge, no wrap to 10');
for (let i = 0; i < 25; i++) assert.deepEqual([...press(On(), i)], refPress(On(), i), `press ${i}`);
assert.deepEqual([...press(press(On(3, 9), 7), 7)], On(3, 9), 'press twice undoes');

// ---- Pure rules: solve ----
assert.deepEqual(solveIdx(press(On(), 12)), [12], 'one press at 12');
assert.equal(solve(On(0)), null, 'single corner light is unsolvable');
assert.deepEqual(solveIdx(On()), [], 'all off: nothing to press');
// Quiet patterns (null space): pressing every cell of one leaves the board unchanged
const QUIET = [[0, 2, 4, 5, 7, 9, 15, 17, 19, 20, 22, 24], [0, 1, 3, 4, 10, 11, 13, 14, 20, 21, 23, 24], [1, 2, 3, 5, 7, 9, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23]];
for (const q of QUIET) assert.deepEqual(q.reduce((b, i) => refPress(b, i), On()), On(), `quiet ${q}`);
assert.deepEqual(QUIET[2], [...new Set([...QUIET[0], ...QUIET[1]])].filter(i => !(QUIET[0].includes(i) && QUIET[1].includes(i))).sort((a, b) => a - b), 'third is the XOR of the first two');
const xor = (a, b) => [...new Set([...a, ...b])].filter(i => !(a.includes(i) && b.includes(i))).sort((x, y) => x - y);
const apply = (b, s) => s.reduce((acc, i) => refPress(acc, i), b);
// Minimum weight: for random press sets, solve's answer clears the board and is the lightest of the 4 equivalent sets
for (let t = 0; t < 300; t++) {
  const set = [...Array(25).keys()].filter(() => prng() < 0.5);
  const b = apply(On(), set);
  const s = solveIdx(b);
  assert.deepEqual(apply(b, s), On(), `solve clears ${set}`);
  const minW = Math.min(...[[], ...QUIET].map(q => xor(set, q).length));
  assert.equal(s.length, minW, `minimum weight for ${set}`);
  assert.deepEqual(s, [...s].sort((x, y) => x - y), 'ascending');
}
// Tie: [0, 2, 4, 5, 7, 9] shares 6 cells with QUIET[0], so it and [15, 17, 19, 20, 22, 24] both clear the board in 6; the first found is kept
assert.deepEqual(xor([0, 2, 4, 5, 7, 9], QUIET[0]), [15, 17, 19, 20, 22, 24]);
assert.deepEqual(solveIdx(apply(On(), [0, 2, 4, 5, 7, 9])), [0, 2, 4, 5, 7, 9], 'tie keeps the first candidate');
// A board is solvable iff it lights an even number of cells of each quiet pattern; one light is solvable only off every pattern (6, 8, 12, 16, 18)
for (let i = 0; i < 25; i++) assert.equal(solve(On(i)) === null, QUIET.some(q => q.includes(i)), `single light ${i}`);
assert.deepEqual(apply(On(12), solveIdx(On(12))), On(), 'centre light clears');

// Purity: inputs untouched, no Math.random draws
for (const b of [On(), On(12), On(0), apply(On(), [1, 6, 18, 22])]) {
  const copy = b.slice(), d0 = drawn.length;
  press(b, 7);
  solve(b);
  assert.deepEqual(b, copy, 'input mutated');
  assert.equal(drawn.length, d0, 'pure rules drew Math.random');
}

// ---- Generate: 200 puzzles; par 10..20; start = XOR of par distinct presses; not all off; solve clears it within par ----
const pars = new Set();
for (let t = 0; t < 200; t++) {
  drawn = [];
  g.run('reset()');
  const { par, picks, b } = replay(drawn);
  assert.equal(new Set(picks).size, par, 'distinct picks');
  assert.equal(g.run('par'), par);
  assert.deepEqual(g.json('start'), b, 'start is the XOR of the picks');
  assert.deepEqual(g.json('board'), b, 'board starts at start');
  assert.ok(b.includes(true), 'not all off');
  assert.ok(par >= 10 && par <= 20, `par ${par}`);
  const s = solveIdx(b);
  assert.ok(s.length <= par, 'solution within par');
  assert.deepEqual(apply(b, s), On(), 'solution clears');
  pars.add(par);
}
assert.equal(pars.size, 11, 'every par 10..20 seen');
// Par extremes: r = 0 gives 10, r just under 1 gives 20
for (const [r, p] of [[0, 10], [0.9999, 20]]) { queue = [r]; drawn = []; g.run('reset()'); assert.equal(g.run('par'), p); queue = []; }

// Regenerate: queued draws pick the 12-cell quiet pattern QUIET[0] (cancels to all off), so reset() draws again
const pickDraws = (targets) => {
  const cells = [...Array(25).keys()], rs = [(targets.length - 10 + 0.5) / 11];
  targets.forEach((t, k) => {
    const j = cells.indexOf(t);
    rs.push((j - k + 0.5) / (25 - k));
    [cells[k], cells[j]] = [cells[j], cells[k]];
  });
  return rs;
};
queue = [...pickDraws(QUIET[0]), ...pickDraws([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])];
drawn = [];
g.run('reset()');
assert.equal(queue.length, 0, 'second puzzle drawn');
assert.equal(g.run('par'), 11, 'par from the redraw');
assert.deepEqual(g.json('start'), apply(On(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
assert.equal(replay(drawn).par, 11);
// And the 16-cell quiet pattern too
queue = [...pickDraws(QUIET[2]), ...pickDraws([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])];
g.run('reset()');
assert.deepEqual([queue.length, g.run('par')], [0, 10]);
assert.deepEqual(g.json('start'), apply(On(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));

// ---- Acceptance: page opens with a 5x5 grid, some lights on, Moves 0, Par 10..20 ----
g = game();
assert.equal(g.cells().length, 25);
assert.ok(g.cells().every(c => c.tag === 'button' && c.className.startsWith('cell')));
assert.ok(g.lit().length > 0, 'some lights on');
assert.deepEqual(g.lit(), litOf(g.json('board')));
const [m0, p0] = g.hud();
assert.equal(m0, '0');
assert.ok(Number(p0) >= 10 && Number(p0) <= 20, `par ${p0}`);
assert.equal(g.status(), 'Turn every light off.');
assert.ok(g.cells().every(c => c.getAttribute('aria-disabled') === 'false'));
assert.equal(g.els.hint.getAttribute('aria-disabled'), 'false');
const els0 = [...g.cells()];

// A render with nothing changed writes nothing; render() leaves state alone
let s0 = g.touches.sets;
g.run('render(); render()');
assert.equal(g.touches.sets, s0, 'idle render wrote');
const state = () => g.run('JSON.stringify([start, board, par, moves, hint, note])');
const readOnly = () => { const before = state(); g.run('render()'); assert.equal(state(), before, 'render changed state'); };
readOnly();

// ---- Centre press through the shell: plus toggled, moves 1, labels ----
g.run('start = Array(25).fill(false); start[0] = true; board = start.slice(); moves = 0; par = 13; hint = -1; render()');
g.tap(12);
assert.deepEqual(g.lit(), [0, 7, 11, 12, 13, 17]);
assert.deepEqual(g.hud(), ['1', '13']);
assert.equal(g.cells()[12].getAttribute('aria-label'), 'Row 3, column 3, on');
assert.equal(g.cells()[6].getAttribute('aria-label'), 'Row 2, column 2, off');
assert.equal(g.status(), 'Move 1: 6 lights on.', 'a press reports the move and lit count');
// Unsolvable board: Hint does nothing (no cell, no status change, no writes)
s0 = g.touches.sets;
g.button('hint');
assert.deepEqual([g.hinted(), g.touches.sets], [[], s0], 'hint on an unsolvable board');

// ---- Hint: lowest cell of the minimal solution; status names it; pressing it leaves a solution one shorter ----
g.run('start = Array(25).fill(false); [3, 7, 16, 18, 24].forEach(i => { start = press(start, i); }); board = start.slice(); moves = 0; par = 15; hint = -1; note = GOAL; render()');
assert.deepEqual(solveIdx(g.run('board')), [3, 7, 16, 18, 24]);
g.button('hint');
assert.deepEqual(g.hinted(), [3]);
assert.equal(g.cells()[3].getAttribute('aria-label'), `Row 1, column 4, ${g.lit().includes(3) ? 'on' : 'off'}, hint`);
assert.equal(g.status(), 'Hint: press row 1, column 4.');
assert.equal(g.run('moves'), 0, 'hint is not a move');
readOnly();
// The next press clears it (any cell)
g.tap(3);
assert.deepEqual(g.hinted(), []);
assert.equal(g.status(), `Move 1: ${g.lit().length} lights on.`);
assert.equal(g.cells()[3].getAttribute('aria-label').endsWith(', hint'), false);
assert.deepEqual(solveIdx(g.run('board')), [7, 16, 18, 24], 'one fewer move');
// Hint again then Reset clears it; then hint then New puzzle clears it
g.key('KeyH');
assert.deepEqual(g.hinted(), [7]);
g.button('restart');
assert.deepEqual([g.hinted(), g.hud(), g.status()], [[], ['0', '15'], 'Turn every light off.']);
assert.deepEqual(g.json('board'), g.json('start'), 'start restored');
g.key('KeyH');
assert.deepEqual(g.hinted(), [3]);
g.button('new');
assert.deepEqual([g.hinted(), g.hud()[0]], [[], '0']);

// Acceptance: on every generated puzzle, Hint then press, repeated, solves it in exactly the minimal number of moves
for (let t = 0; t < 30; t++) {
  g.button('new');
  const need = solveIdx(g.run('board')).length;
  for (let k = 0; k < need; k++) {
    const before = solveIdx(g.run('board')).length;
    g.button('hint');
    const h = g.hinted();
    assert.equal(h.length, 1, 'exactly one hinted cell');
    g.tap(h[0]);
    if (k < need - 1) assert.equal(solveIdx(g.run('board')).length, before - 1, 'hint keeps it solvable in one fewer');
  }
  assert.equal(g.lit().length, 0);
  assert.equal(g.status(), `Solved in ${need} move${need === 1 ? '' : 's'} (par ${g.hud()[1]}).`);
}

// ---- Win: pressing solve()'s cells clears it; status, disabled cells, ignored clicks, no hint ----
g.button('new');
const sol = solveIdx(g.run('board')), par = g.hud()[1];
assert.ok(sol.length > 1, 'puzzle needs more than one press');
for (const i of sol) g.tap(i);
assert.deepEqual(g.lit(), []);
assert.equal(g.status(), `Solved in ${sol.length} moves (par ${par}).`);
assert.deepEqual(g.hud(), [String(sol.length), par]);
assert.ok(g.cells().every(c => c.getAttribute('aria-disabled') === 'true'), 'solved: every cell disabled');
assert.equal(g.els.hint.getAttribute('aria-disabled'), 'true', 'solved: hint disabled');
readOnly();
s0 = g.touches.sets;
g.tap(12); g.button('hint'); g.key('KeyH');
assert.deepEqual([g.lit(), g.hinted(), g.touches.sets], [[], [], s0], 'clicks and hint after the win');
// One move: grammar
g.run('start = press(Array(25).fill(false), 6); board = start.slice(); moves = 0; par = 11; hint = -1; render()');
g.tap(6);
assert.equal(g.status(), 'Solved in 1 move (par 11).');
g.run('start = Array(25).fill(false); start[0] = start[1] = true; restart()');
g.tap(0);
assert.equal(g.status(), 'Move 1: 1 light on.', 'singular');
// Same lit count after two presses: the move number still makes each status differ, so aria-live announces both
g.run('start = Array(25).fill(false); start[1] = start[2] = start[10] = true; restart()');
const wSame = g.writes.status;
g.tap(2);
assert.equal(g.status(), 'Move 1: 3 lights on.');
g.tap(2);
assert.equal(g.status(), 'Move 2: 3 lights on.');
assert.equal(g.writes.status, wSame + 2, 'each press rewrites #status');

// ---- Reset to start: after moves, start back, moves 0, par unchanged; re-enables cells; cells reused ----
g.button('new');
const start0 = g.json('start'), par0 = g.hud()[1];
g.tap(0); g.tap(24); g.tap(12);
assert.deepEqual(g.hud(), ['3', par0]);
g.button('restart');
assert.deepEqual([g.json('board'), g.hud()], [start0, ['0', par0]]);
assert.deepEqual(g.lit(), litOf(start0));
assert.ok(g.cells().every((c, i) => c === els0[i]), 'cell buttons reused');
// After a win too
g.run('board = Array(25).fill(false); render()');
assert.ok(g.cells().every(c => c.getAttribute('aria-disabled') === 'true'));
g.key('KeyR');
assert.deepEqual(g.json('board'), start0);
assert.ok(g.cells().every(c => c.getAttribute('aria-disabled') === 'false'), 'reset re-enables cells');
assert.equal(g.els.hint.getAttribute('aria-disabled'), 'false', 'reset re-enables hint');
assert.equal(g.status(), 'Turn every light off.', 'reset shows the goal');

// ---- New puzzle: button or N gives a fresh board, moves 0, new par drawn ----
g.tap(5);
queue = [...pickDraws([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19])];
g.key('KeyN');
assert.deepEqual([g.hud(), queue.length], [['0', '20'], 0]);
assert.deepEqual(g.json('board'), apply(On(), [...Array(20).keys()]));
queue = [...pickDraws([24, 23, 22, 21, 20, 19, 18, 17, 16, 15])];
g.button('new');
assert.deepEqual([g.hud(), queue.length], [['0', '10'], 0]);
assert.deepEqual(g.json('board'), apply(On(), [24, 23, 22, 21, 20, 19, 18, 17, 16, 15]));

// ---- Keys: repeat or modified ignored; other keys ignored; held Space / Enter prevented ----
const snap = () => g.run('JSON.stringify([start, board, par, moves, hint])');
g.tap(7);
let before = snap();
for (const code of ['KeyR', 'KeyN', 'KeyH']) {
  for (const o of [{ repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    g.key(code, o);
    assert.equal(snap(), before, `${code} ${JSON.stringify(o)}`);
  }
}
g.key('KeyX'); g.key('Space');
assert.equal(snap(), before, 'other keys');
for (const code of ['Space', 'Enter', 'NumpadEnter']) {
  const p = g.prevented();
  g.key(code, { repeat: true });
  assert.equal(g.prevented(), p + 1, code);
}
const pv = g.prevented();
g.key('Enter'); g.key('Space'); g.key('Tab', { repeat: true }); g.key('ArrowDown', { repeat: true });
assert.equal(g.prevented(), pv, 'preventDefault beyond held Space / Enter');

// #status is written only on change: repeated resets showing the goal text don't rewrite it
g.button('restart');
const w0 = g.writes.status;
g.button('restart'); g.key('KeyR');
assert.equal(g.writes.status, w0, 'aria-live status rewritten with the same text');

console.log('all glowgrid tests passed');
