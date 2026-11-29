// Self-check for crossline.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-crossline-tictactoe.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../crossline.html', import.meta.url), 'utf8');

// Page: one bare <script>, DOM buttons (no canvas, timers, rAF, sound, assets, saved scores or emoji)
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['setTimeout', 'setInterval', 'requestAnimationFrame', '<canvas', '<audio', 'Audio(', 'src=', 'href=', '@import', 'url(', 'localStorage']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.match(html, /<title>Crossline<\/title>/);
assert.match(html, /id="status" aria-live="polite"/);
assert.match(html, /<button id="first" aria-pressed="false">Computer starts<\/button>/);
assert.match(html, /<button id="easy" aria-pressed="false">Easy<\/button>/);
assert.match(html, /<button id="restart">Restart<\/button>/);
assert.match(html, /\.cell\.win \{[^}]*background/);
assert.match(html, /:focus-visible \{ outline/);
// Layout and a11y CSS the stub DOM can't see
assert.match(html, /header \{ display: grid; grid-template-columns: repeat\(3, 1fr\);/);
assert.match(html, /h1 \{ grid-column: 1 \/ -1;/);
assert.match(html, /#board \{[^}]*grid-template-rows: repeat\(3, 1fr\);/);
assert.match(html, /<div id="board" role="group" aria-label="Board, 3 by 3\. You are X, the computer is O">/);
assert.match(html, /\.buttons button\[aria-pressed="true"\] \{[^}]*box-shadow: inset 0 0 0 2px #ffcf5c, inset 0 0 0 4px #1b2230;/);
assert.match(html, /\.cell\[aria-disabled="true"\] \{ cursor: default; \}/);
assert.match(html, /#status \{ min-height: 40px; line-height: 20px;/);
assert.match(html, /@media \(forced-colors: active\) \{\s*\.cell, \.buttons button \{ border: 1px solid ButtonText; \}\s*\.cell\.win, \.buttons button\[aria-pressed="true"\] \{ forced-color-adjust: none; background: Highlight; color: HighlightText; box-shadow: none; \}\s*button:focus-visible \{ outline-color: CanvasText; \}\s*\}/);
assert.match(html, /<div id="hint">You are X · Click \/ tap \/ Enter \/ Space: mark a cell · R: restart<\/div>/);

// DOM stub: one persistent element per id (every id must exist in the markup), created elements tracked as children
function makeDoc() {
  // sets: every write (text, attributes, className); writes: text writes per id
  const els = {}, listeners = {}, focused = { el: null }, touches = { sets: 0 }, writes = {};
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
      focus() { focused.el = this; },
      appendChild(c) { this.children.push(c); c.parent = this; return c; },
    };
    Object.defineProperty(el, 'className', { get: () => props.className, set: (v) => { props.className = v; set(); } });
    if (id) attrs['aria-pressed'] = html.match(new RegExp(`id="${id}" aria-pressed="(\\w+)"`))?.[1]; // markup default
    return el;
  };
  const document = {
    getElementById: (id) => {
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      return (els[id] ??= node(id));
    },
    createElement: (tag) => node(undefined, tag),
    get activeElement() { return focused.el; },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  return { document, els, listeners, focused, touches, writes };
}

let queue = [], randomCalls = 0; // Math.random returns queued values (0 when empty) and counts calls
const stubMath = Object.assign(Object.create(Math), { random: () => { randomCalls++; return queue.length ? queue.shift() : 0; } }); // spread would be empty: Math's props are non-enumerable

function game() {
  const d = makeDoc();
  const g = load('../crossline.html', { document: d.document, Math: stubMath });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`)); // arrays cross the vm boundary badly
  const cells = () => d.els.board.children;
  const click = (target) => d.listeners.click({ target });
  const tap = (i) => click(cells()[i]);
  const button = (id) => { assert.ok(html.includes(`<button id="${id}"`), id); click(d.document.getElementById(id)); };
  let prevented = 0;
  const key = (code, o = {}) => d.listeners.keydown({ code, repeat: false, preventDefault: () => prevented++, ...o });
  const shown = () => cells().map(c => c.textContent || '.').join('');
  const tally = () => ['wins', 'losses', 'draws'].map(id => d.els[id].textContent);
  const winCells = () => cells().flatMap((c, i) => (c.className.includes('win') ? [i] : []));
  const status = () => d.els.status.textContent;
  return { ...g, ...d, prevented: () => prevented, json, cells, click, tap, button, key, shown, tally, winCells, status };
}
const B = (s) => [...s].map(c => (c === '.' ? '' : c)); // '.' marks an empty cell

// ---- Pure rules ----
let g = game();
const getBestMove = g.run('getBestMove'), winLine = g.run('winLine');
assert.equal(g.run('LINES.length'), 8);
assert.deepEqual([...winLine(B('XXX......'))], [0, 1, 2]);
assert.deepEqual([...winLine(B('..O.O.O..'))], [2, 4, 6]);
assert.equal(winLine(B('XOXXOOOXX')), null, 'full board, no line');

// Immediate win: 8 wins now (9); 1 and 7, lower, only win later (7)
assert.equal(getBestMove(B('O.XXO.X..')), 8);
// Block: X threatens 3; O cannot win now, and the lower empties 1 and 2 lose at once
assert.equal(getBestMove(B('O...XX...')), 3);
// Slower loss: X threatens 6; blocking there loses later than the rest, which depth-blind scoring would tie with 2
assert.equal(getBestMove(B('XO.X.....')), 6);
// Lost position: X threatens 1 and 3; every reply loses on X's next move (-8), so the tie-break takes 1, a block
assert.equal(getBestMove(B('O...XX.XO')), 1);
// Two X threats (6 and 8): every reply loses, so the tie goes to a blocking cell, the lowest first
assert.equal(getBestMove(B('XOXOX....')), 6);
// Over: a complete line, or a full board, gives -1
assert.equal(getBestMove(B('XXXOO....')), -1);
assert.equal(getBestMove(B('OOOXX.X..')), -1);
assert.equal(getBestMove(B('XOXXOOOXX')), -1);
// Empty board: every move draws, so index 0
assert.equal(getBestMove(B('.........')), 0);

// Purity: input untouched and no Math.random draws
for (const s of ['.........', 'O.XXO.X..', 'O...XX.XO', 'XXXOO....']) {
  const b = B(s), d0 = randomCalls;
  getBestMove(b);
  winLine(b);
  assert.deepEqual(b, B(s), `${s} mutated`);
  assert.equal(randomCalls, d0, 'pure rules drew Math.random');
}

// Never loses: every human sequence from both starters, Normal, through the shell's play()
for (const first of [false, true]) {
  g.run(`easy = false; computerFirst = ${first}; reset()`);
  let ends = 0;
  const walk = (b) => {
    for (let i = 0; i < 9; i++) {
      if (b[i]) continue;
      const next = g.json(`(board = ${JSON.stringify(b)}, play(${i}), board)`);
      const line = winLine(next);
      assert.ok(!line || next[line[0]] === 'O', `X won from ${b.join(',')} at ${i}`);
      if (line || !next.includes('')) ends++;
      else walk(next);
    }
  };
  walk(g.json('board'));
  assert.equal(ends, first ? 73 : 569, "every ending walked"); // pins the walk, so a broken walk can't pass vacuously
  assert.equal(g.run('wins'), 0, 'no win tallied');
}

// Draw the computer completes: Normal, computer first; O's ninth mark, at 8, fills the board with no line
g.run('easy = false; computerFirst = true');
g.button('restart'); // O opens at 0
const tally0 = g.tally(); // the walk left its own tally: assert deltas
for (const i of [4, 2, 3, 7]) g.tap(i);
assert.equal(g.shown(), 'OOXXXOOXO');
assert.deepEqual([g.status(), g.winCells()], ['Computer took row 3, column 3. Draw.', []]);
assert.deepEqual(g.tally(), [tally0[0], tally0[1], String(Number(tally0[2]) + 1)], 'Draws +1, nothing else');

// Every reachable unfinished O-to-move position, both starters: getBestMove matches a plain unpruned minimax
const REF_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const refLine = (b) => REF_LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]);
const refValue = (b, turn, depth) => {
  const line = refLine(b);
  if (line) return b[line[0]] === 'O' ? 10 - depth : depth - 10;
  if (!b.includes('')) return 0;
  const vals = [];
  for (let i = 0; i < 9; i++) if (!b[i]) { const n = b.slice(); n[i] = turn; vals.push(refValue(n, turn === 'O' ? 'X' : 'O', depth + 1)); }
  return turn === 'O' ? Math.max(...vals) : Math.min(...vals);
};
const refBlocks = (b, i) => REF_LINES.some(l => l.includes(i) && l.filter(k => b[k] === 'X').length === 2);
const refBest = (b) => { // best value; lowest index on a tie, but while O is lost a tie goes to a blocking cell
  const vals = [];
  for (let i = 0; i < 9; i++) if (!b[i]) { const n = b.slice(); n[i] = 'O'; vals.push([i, refValue(n, 'X', 1)]); }
  const top = Math.max(...vals.map(([, v]) => v));
  const tied = vals.filter(([, v]) => v === top).map(([i]) => i);
  return (top < 0 ? tied.find(i => refBlocks(b, i)) : undefined) ?? tied[0];
};
const seen = new Set();
let positions = 0;
const visit = (b, turn) => {
  const k = b.join(',') + turn;
  if (seen.has(k) || refLine(b) || !b.includes('')) return;
  seen.add(k);
  if (turn === 'O') { positions++; assert.equal(getBestMove(b), refBest(b), `pick at ${k}`); }
  for (let i = 0; i < 9; i++) if (!b[i]) { const n = b.slice(); n[i] = turn; visit(n, turn === 'O' ? 'X' : 'O'); }
};
visit(B('.........'), 'X');
visit(B('.........'), 'O');
assert.equal(positions, 4520);

// ---- Acceptance: page opens on an empty 3x3 board, tally 0/0/0, both toggles off, "Your move." ----
g = game();
assert.equal(g.cells().length, 9);
assert.ok(g.cells().every(c => c.tag === 'button' && c.className === 'cell' && c.textContent === ''));
assert.deepEqual(g.tally(), ['0', '0', '0']);
assert.deepEqual(['first', 'easy'].map(id => g.els[id].getAttribute('aria-pressed')), ['false', 'false']);
assert.equal(g.status(), 'Your move.');
assert.equal(g.cells()[5].getAttribute('aria-label'), 'Row 2, column 3, empty');
assert.ok(g.cells().every(c => c.getAttribute('aria-disabled') === 'false'));
const els0 = [...g.cells()];

// A render with nothing changed writes nothing; #status only on change
let s0 = g.touches.sets;
g.run('render(); render()');
assert.equal(g.touches.sets, s0, 'idle render wrote');
// render() is read-only: game state unchanged across a call
const state = () => g.run('JSON.stringify([board, computerFirst, easy, wins, losses, draws, note])');
const readOnly = () => { const before = state(); g.run('render()'); assert.equal(state(), before, 'render changed state'); };
readOnly();

// ---- Human move: X placed, O replies at once, status names the computer's cell ----
const d0 = randomCalls;
g.tap(4);
assert.equal(g.shown(), 'O...X....');
assert.equal(randomCalls, d0, 'Normal mode never draws Math.random');
assert.equal(g.status(), 'Computer took row 1, column 1. Your move.');
assert.equal(g.cells()[4].className, 'cell x');
assert.equal(g.cells()[0].className, 'cell o');
assert.equal(g.cells()[4].getAttribute('aria-label'), 'Row 2, column 2, X');
assert.equal(g.cells()[0].getAttribute('aria-label'), 'Row 1, column 1, O');
assert.deepEqual(g.cells().map(c => c.getAttribute('aria-disabled')), ['true', 'false', 'false', 'false', 'true', 'false', 'false', 'false', 'false'], 'filled cells disabled');

// Ignored click: a filled cell
s0 = g.touches.sets;
g.tap(4); g.tap(0);
assert.equal(g.shown(), 'O...X....');
assert.equal(g.touches.sets, s0, 'filled-cell click wrote');

// ---- Computer wins: three cells win, Losses +1, labels name the line ----
g.button('restart');
for (const i of [1, 2, 5]) g.tap(i); // O at 0, 3, then 6: wins 0-3-6
assert.equal(g.shown(), 'OXXO.XO..');
assert.deepEqual(g.winCells(), [0, 3, 6]);
assert.deepEqual(g.tally(), ['0', '1', '0']);
assert.equal(g.status(), 'Computer took row 3, column 1. Computer wins.');
assert.equal(g.cells()[6].getAttribute('aria-label'), 'Row 3, column 1, O, winning line');
assert.equal(g.cells()[6].className, 'cell o win');
assert.ok(g.cells().every(c => c.getAttribute('aria-disabled') === 'true'), 'round over: every cell disabled');
readOnly();
// Ignored click: round over
s0 = g.touches.sets;
g.tap(8);
assert.equal(g.shown(), 'OXXO.XO..');
assert.equal(g.touches.sets, s0, 'click after the round wrote');

// ---- Restart: empty board, tally kept, cells reused ----
g.button('restart');
assert.deepEqual([g.shown(), g.tally(), g.winCells(), g.status()], ['.........', ['0', '1', '0'], [], 'Your move.']);
assert.ok(g.cells().every((c, i) => c === els0[i]), 'cell buttons reused');
assert.equal(g.cells()[6].getAttribute('aria-label'), 'Row 3, column 1, empty');
assert.ok(g.cells().every(c => c.getAttribute('aria-disabled') === 'false'), 'restart re-enables cells');

// ---- Draw: 9th mark, no line, Draws +1, no win cells ----
for (const i of [4, 1, 6, 5, 8]) g.tap(i);
assert.equal(g.shown(), 'OXOOXXXOX');
assert.deepEqual([g.tally(), g.winCells(), g.status()], [['0', '1', '1'], [], 'Draw.']);

// ---- Key R: restart; repeat or modified ignored ----
for (const o of [{ repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
  g.key('KeyR', o);
  assert.equal(g.shown(), 'OXOOXXXOX', JSON.stringify(o));
}
g.key('KeyN');
assert.equal(g.shown(), 'OXOOXXXOX');
g.key('KeyR');
assert.deepEqual([g.shown(), g.tally()], ['.........', ['0', '1', '1']]);
// A held Space / Enter is swallowed so it can't click a focused toggle again and again
for (const code of ['Space', 'Enter', 'NumpadEnter']) {
  const p = g.prevented();
  g.key(code, { repeat: true });
  assert.equal(g.prevented(), p + 1, code);
}
const p0 = g.prevented();
g.key('Enter');
assert.equal(g.prevented(), p0, 'a fresh Enter still clicks');
// Only those: a held Tab or arrow, and a fresh Space, keep their default
g.key('Tab', { repeat: true }); g.key('ArrowDown', { repeat: true }); g.key('Space');
assert.equal(g.prevented(), p0, 'preventDefault beyond held Space / Enter');

// ---- Computer starts: new round with O at 0, human to move; abandoned round not tallied ----
g.tap(1);
g.button('first');
assert.equal(g.focused.el, g.els.first, 'toggle keeps focus');
assert.equal(g.els.first.getAttribute('aria-pressed'), 'true');
assert.deepEqual([g.shown(), g.tally(), g.status()], ['O........', ['0', '1', '1'], 'Computer took row 1, column 1. Your move.']);
g.tap(4);
assert.equal(g.json('board').filter(Boolean).length, 3, 'O replied');
// Restart keeps Computer starts
g.key('KeyR');
assert.equal(g.shown(), 'O........');
// Toggle off: new empty round
g.button('first');
assert.deepEqual([g.els.first.getAttribute('aria-pressed'), g.shown(), g.status()], ['false', '.........', 'Your move.']);

// ---- Easy: applies from the next computer move, same round ----
g.tap(0); // O at 4 (Normal)
assert.equal(g.shown(), 'X...O....');
g.button('easy');
assert.equal(g.focused.el, g.els.easy);
assert.equal(g.els.easy.getAttribute('aria-pressed'), 'true');
assert.equal(g.shown(), 'X...O....', 'Easy toggle keeps the round');
// Easy random: 0.39 then r picks empty[floor(r * n)]; empties after X at 8 are 1, 2, 3, 5, 6, 7
queue = [0.39, 0.5];
g.tap(8);
assert.equal(g.shown(), 'X...OO..X', 'empty[floor(0.5 * 6)] = 5');
assert.equal(queue.length, 0, 'two draws');
// Easy best: 0.4 plays getBestMove (one draw)
g.button('restart');
queue = [0.4];
g.tap(0);
assert.deepEqual([g.shown(), queue.length], ['X...O....', 0]);

// ---- Human wins (Easy): three cells win, Wins +1, no O reply ----
g.button('restart');
queue = [0, 0]; g.tap(0);    // random: empty[0] = 1
queue = [0, 0.99]; g.tap(3); // random: empty[5] of 2, 4, 5, 6, 7, 8 = 8
const before = randomCalls;
g.tap(6);
assert.equal(randomCalls, before, 'no O reply after a human win');
assert.equal(g.shown(), 'XO.X..X.O');
assert.deepEqual(g.winCells(), [0, 3, 6]);
assert.deepEqual(g.tally(), ['1', '1', '1']);
assert.equal(g.status(), 'You win!');
assert.equal(g.cells()[3].getAttribute('aria-label'), 'Row 2, column 1, X, winning line');
// Winning ninth mark: a win, not a draw. Easy picks O at 3, 4, 7, 8 (empty[2] of 8, [1] of 6, [2] of 4, [1] of 2)
g.button('restart');
for (const [i, r] of [[0, 2.5 / 8], [1, 1.5 / 6], [5, 2.5 / 4], [6, 1.5 / 2]]) { queue = [0, r]; g.tap(i); }
g.tap(2);
assert.equal(g.shown(), 'XXXOOXXOO');
assert.deepEqual([g.status(), g.tally(), g.winCells()], ['You win!', ['2', '1', '1'], [0, 1, 2]]);
// Easy + Computer starts: the opening move goes through the random pick too
g.button('first'); // rand 0 when the queue is empty: random empty[0]
queue = [0.39, 0.5];
g.button('restart');
assert.deepEqual([g.shown(), queue.length], ['....O....', 0], 'empty[floor(0.5 * 9)] = 4');
g.button('first');
// Easy off again: back to getBestMove, no Math.random draws
g.button('easy');
assert.equal(g.els.easy.getAttribute('aria-pressed'), 'false');
const r0 = randomCalls;
g.tap(4);
assert.deepEqual([g.shown(), randomCalls], ['O...X....', r0], 'Easy off draws nothing');
// Tally survives Restart and both toggles
g.button('restart');
assert.deepEqual(g.tally(), ['2', '1', '1']);

// #status is written only on change: restarts showing the same text don't rewrite it
const w0 = g.writes.status;
g.button('restart'); g.key('KeyR');
assert.equal(g.writes.status, w0, 'aria-live status rewritten with the same text');

console.log('all crossline tests passed');
