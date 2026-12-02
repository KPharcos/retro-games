// Self-check for lanehop.html: runs its <script> in node:vm with a stub DOM and asserts the spec's I/O matrix.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../lanehop.html', import.meta.url), 'utf8');
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

// Markup: one bare script, 624x672 labelled canvas, live status, key hint, no timers/audio/images/borrowed names
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
assert.match(html, /<title>Lanehop<\/title>/);
assert.match(html, /<canvas id="gameCanvas" width="624" height="672" role="img" aria-label="Lanehop game: [^"]+">/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /canvas \{\s*box-sizing: border-box;/);
assert.match(html, /<div id="hint">← ↑ → ↓: hop · Space: start<\/div>/);
for (const bad of [/setInterval/, /setTimeout/, /Audio/, /<audio/, /<img/, /src=/, /href=/, /url\(/, /@import/, /frog/i])
  assert.ok(!bad.test(html), `forbidden: ${bad}`);

// A document stub: asserts ids, keeps one element per id with write counts, and records canvas calls with the current styles
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });
function game(globals = {}) {
  const els = {}, writes = {}, texts = [], calls = [], st = {};
  const ctx = new Proxy({}, {
    get: (_, k) => (...a) => { if (k === 'fillText') texts.push(a[0]); calls.push([k, st.fillStyle, st.strokeStyle, ...a]); },
    set: (_, k, v) => { st[k] = v; return true; },
  });
  const listeners = {};
  const document = {
    getElementById: (id) => {
      assert.ok(['gameCanvas', 'status'].includes(id) && html.includes(`id="${id}"`), `unknown id ${id}`);
      return (els[id] ??= (() => {
        let text = '';
        writes[id] = 0;
        return { getContext: () => ctx, get textContent() { return text; }, set textContent(v) { text = v; writes[id]++; } };
      })());
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const g = load('../lanehop.html', { document, ...globals });
  const ev = (code, repeat = false, mods = {}) => { let p = 0; listeners.keydown({ code, repeat, ...mods, preventDefault: () => p++ }); return p; };
  const draw = () => { texts.length = 0; calls.length = 0; g.run('render()'); return texts.slice(); };
  const drawn = () => { draw(); return calls.slice(); };
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`));
  const ticks = (n) => g.run(`for (let i = 0; i < ${n}; i++) tick()`);
  return { ...g, ev, draw, drawn, json, ticks, els, writes, listeners };
}

let g = game();
const { run, ev, draw, drawn, json, ticks } = g;
const snap = () => run('JSON.stringify([state, score, lives, level, x, row, alive, gone, time, furthest, filled, offs, clock, acc, overTime, best])');
const play = (extra = '') => run(`reset(); start(); ${extra}`);

// Load: ready screen; nothing moves
assert.equal(run('state'), 'ready');
let t = draw();
for (const s of ['Lanehop', 'Press Space to start', 'Best: 0']) assert.ok(t.includes(s), s);
assert.equal(g.els.status.textContent, 'Ready. Press Space to start.');
let before = snap();
run('step(1000)');
ev('ArrowUp');
assert.equal(snap(), before, 'something moved on the ready screen');

// Start: repeat Space ignored; Space -> playing, level 1, score 0, lives 3, col 6 row 12, time 3600
ev('Space', true);
assert.equal(run('state'), 'ready');
assert.equal(ev('Space'), 1);
assert.deepEqual(json('[state, level, score, lives, x, row, time, furthest, alive]'), ['playing', 1, 0, 3, 288, 12, 3600, 12, true]);
assert.ok(!draw().includes('Press Space to start'));
assert.equal(g.els.status.textContent, 'Level 1, 3 lives.');
ev('Space'); assert.equal(run('state'), 'playing', 'Space mid-game');

// Lanes: object i's left edge is mod(off + i·P/n, P) − len·TILE; speeds scale by 1 + 0.2(level − 1)
assert.deepEqual(json('lefts(1)'), [-144, 112, 368]);
assert.deepEqual(json('lefts(8)'), [-48, 288]);
run('offs[1] = 800');
assert.deepEqual(json('lefts(1)'), [-112, 144, 400]);
run('offs[1] = -100');
assert.deepEqual(json('lefts(1)'), [524, 12, 268]);
const BASES = [null, 1.0, -1.2, 0.8, -1.0, 1.4, null, -1.2, 2.0, -0.8, 1.4, -1.0, null];
const LENS = [null, 3, 2, 5, 3, 4, null, 2, 1, 2, 1, 1, null], NS = [null, 3, 4, 2, 3, 3, null, 3, 2, 2, 3, 3, null];
assert.deepEqual(json('LANES.map(L => L && [L.base, L.len, L.n])'), BASES.map((b, i) => b === null ? null : [b, LENS[i], NS[i]]));
assert.deepEqual(json('LANES.map(L => L && L.kind)'), [null, 'log', 'turtle', 'log', 'turtle', 'log', null, 'truck', 'car', 'truck', 'car', 'car', null]);
for (const lv of [1, 2, 3]) {
  play(`level = ${lv}; offs = LANES.map(() => 0)`);
  ticks(1);
  const offs = json('offs');
  BASES.forEach((b, r) => near(offs[r], b === null ? 0 : b * (1 + 0.2 * (lv - 1)), `lane ${r} level ${lv}`));
}

// Hop: up scores a new row once; down at row 12, repeats and walls don't move
play();
ev('ArrowUp');
assert.deepEqual(json('[row, score, furthest]'), [11, 10, 11]);
t = draw();
for (const s of ['Score 10', 'Lives 3', 'Level 1']) assert.ok(t.includes(s), s);
ev('ArrowDown'); ev('ArrowUp');
assert.deepEqual(json('[row, score]'), [11, 10]);
ev('ArrowDown'); ev('ArrowDown');
assert.equal(run('row'), 12, 'down from row 12');
ev('ArrowUp', true);
assert.equal(run('row'), 12, 'repeat key hopped');
assert.equal(ev('ArrowLeft'), 1);
assert.equal(run('x'), 240);
run('x = 0'); ev('ArrowLeft'); assert.equal(run('x'), 0, 'left at x 0');
run('x = 576'); ev('ArrowRight'); assert.equal(run('x'), 576, 'right at the wall');
assert.equal(ev('KeyW'), 0); assert.equal(ev('Enter'), 0);
assert.equal(ev(undefined), 0, 'a keydown with no code');
for (const m of ['altKey', 'ctrlKey', 'metaKey']) for (const k of ['ArrowUp', 'ArrowLeft', 'Space'])
  assert.equal(ev(k, false, { [m]: true }), 0, `${m}+${k} prevented`);
assert.equal(run('row'), 12);
before = snap();
for (const k of ['constructor', 'toString']) assert.equal(ev(k), 0, k); // inherited keys of the hop table
assert.equal(snap(), before, 'a prototype-named code changed state');
// a hop off a river row snaps to the nearest column; on the river it keeps the carried x
play('row = 6; x = 288; offs[5] = 0');
ev('ArrowUp'); assert.equal(run('row'), 5);
run('x = 301'); ev('ArrowLeft'); assert.equal(run('x'), 253, 'river hop keeps x');
ev('ArrowDown'); assert.equal(run('x'), 240, 'landing on the safe row snaps');
run('row = 5; x = 10'); ev('ArrowLeft'); assert.equal(run('x'), 0, 'river hop clamps');
run('row = 5; x = 590'); ev('ArrowRight'); assert.equal(run('x'), 576);
run('row = 2; x = 599'); ev('ArrowUp'); assert.equal(run('x'), 599, 'an up hop on the river is not clamped');
run('row = 5; x = 270'); ev('ArrowDown'); assert.deepEqual(json('[row, x]'), [6, 288], 'snaps to the nearest column, not down');
play('row = 1; x = 270; furthest = 1'); ev('ArrowUp');
assert.deepEqual(json('[alive, filled[2], row]'), [true, true, 12], 'x 270 rounds into slot col 6');
// hops ignored while gone
play('row = 9; die()');
ev('ArrowUp'); assert.equal(run('row'), 9, 'hop while gone');

// Car: strict overlap of the car span with [x + 6, x + 42] kills; touching spans survive
play('row = 8; x = 288; furthest = 8; offs[8] = 292');
ticks(1);
assert.deepEqual(json('[alive, lefts(8)[0] + 48]'), [true, 294], 'touching spans');
ticks(1);
assert.deepEqual(json('[alive, lives, gone]'), [false, 2, 60]);
t = draw(); assert.ok(t.includes('Lives 2'), 'Lives 2');
run('offs[8] = 0; clock = 0');
ticks(30);
near(run('offs[8]'), 30 * run('speed(8)'), 'lanes move while gone');
assert.equal(run('clock'), 30, 'clock runs while gone');
ticks(29);
assert.deepEqual(json('[alive, row, x]'), [false, 8, 288], 'back before 60 ticks');
ticks(1);
assert.deepEqual(json('[alive, x, row, time, furthest, lives]'), [true, 288, 12, 3600, 12, 2]);
// a left-moving truck: a 0.8 px overlap on the player's right kills, a 0.8 px gap survives
play('row = 9; x = 288; offs[9] = 426');
ticks(1);
assert.equal(run('alive'), false, 'truck overlap');
play('row = 9; x = 288; offs[9] = 427.6');
ticks(1);
assert.equal(run('alive'), true, 'truck 0.8 px clear');
// a left-moving car whose left edge touches the player's right hit edge (330) survives
play('row = 11; x = 288; offs[11] = 379');
assert.equal(run('speed(11)'), -1);
ticks(1);
assert.deepEqual(json('[alive, lefts(11)[0]]'), [true, 330], 'leading-side touch');

// Log: carried 1 px per tick on row 1
play('row = 1; x = 288; offs[1] = 432');
ticks(1); near(run('x'), 289, 'log carry');
ticks(1); near(run('x'), 290, 'log carry');
assert.equal(run('alive'), true);
// at level 2 the carry is 1.2
play('level = 2; row = 1; x = 288; offs[1] = 432');
ticks(1); near(run('x'), 289.2, 'level 2 carry');

// Support is judged before the lanes move, span edges inclusive: centre 112 on log 1's left edge rides it
play('row = 1; x = 88; offs[1] = 0');
ticks(1);
assert.deepEqual(json('[alive, x]'), [true, 89], 'trailing edge');
play('row = 1; x = 232; offs[1] = 0'); // centre 256 on log 1's right edge
ticks(1);
assert.deepEqual(json('[alive, x]'), [true, 233], 'leading edge');

// Water: no object under the centre drowns
play('row = 1; x = 288');
ticks(1);
assert.deepEqual(json('[alive, lives]'), [false, 2]);

// Carried off: a centre past 624 dies; at 624 it holds
play('row = 1; x = 599; offs[1] = 644');
ticks(1);
assert.deepEqual(json('[alive, x]'), [true, 600], 'centre at 624');
ticks(1);
assert.equal(run('alive'), false, 'carried off the right');
play('row = 2; x = -22; offs[2] = 70');
ticks(1); assert.equal(run('alive'), true, 'centre 0.8');
ticks(1); assert.equal(run('alive'), false, 'carried off the left');
play('row = 4; x = -23; offs[4] = 556'); // turtle group 1 spans -100..44
ticks(1);
assert.deepEqual(json('[alive, x]'), [true, -24], 'centre exactly 0 holds');
ticks(1); assert.equal(run('alive'), false, 'centre -1');

// Dive: turtle group 0 holds through 179, is under at 180; group 1 never dives; the cycle repeats
play('row = 2; x = 288; offs[2] = 396; clock = 149');
ticks(30);
assert.deepEqual(json('[alive, clock]'), [true, 179], 'warning still holds');
ticks(1);
assert.deepEqual(json('[alive, clock]'), [false, 180], 'dived');
play('row = 2; x = 500; offs[2] = 396; clock = 178');
ticks(5);
assert.equal(run('alive'), true, 'group 1 holds');
play('row = 4; x = 288; offs[4] = 450; clock = 179');
ticks(1); assert.equal(run('alive'), false, 'row 4 group 0 dived');
play('clock = 239');
ticks(1);
assert.equal(run('under(2, 0)'), false, 'up again at 240');
run('clock = 180'); assert.equal(run('under(2, 0) && !under(2, 1) && !under(1, 0)'), true);

// Goal: a free slot fills, +60, back at the start; hedge or filled slot dies
play('row = 1; x = 150; furthest = 1; time = 100');
ev('ArrowUp');
assert.deepEqual(json('[filled, score, x, row, time, furthest, alive, lives]'), [[false, true, false, false, false], 60, 288, 12, 3600, 12, true, 3]);
play('row = 1; x = 96; furthest = 1');
ev('ArrowUp');
assert.deepEqual(json('[alive, lives, row, score]'), [false, 2, 0, 0], 'hedge: dies, no points');
ticks(59); assert.equal(run('alive'), false);
ticks(1);
assert.deepEqual(json('[alive, x, row, time, furthest]'), [true, 288, 12, 3600, 12], 'back after a hedge death');
play('row = 1; x = 144; furthest = 1; filled[1] = true');
ev('ArrowUp');
assert.deepEqual(json('[alive, lives, score]'), [false, 2, 0], 'filled slot: dies, no points');
play('row = 1; x = 600; furthest = 1');
ev('ArrowUp');
assert.deepEqual(json('[alive, filled[4]]'), [true, true], 'col 12');
for (const [px, i] of [[432, 3], [0, 0], [-24, 0]]) {
  play(`row = 1; x = ${px}; furthest = 1`);
  ev('ArrowUp');
  const f = [false, false, false, false, false]; f[i] = true;
  assert.deepEqual(json('[alive, filled, score]'), [true, f, 60], `goal from x ${px}`);
}

// Level: the 5th slot -> level 2, slots empty, lanes ×1.2
play('row = 1; x = 576; furthest = 1; filled = [true, true, true, true, false]; score = 500');
ev('ArrowUp');
assert.deepEqual(json('[level, filled, score, row]'), [2, [false, false, false, false, false], 560, 12]);
near(run('speed(8)'), 2.4, 'level 2 speed');
// speed cap: 40 px per tick each way, below the 84 px hit window
run('level = 95'); near(run('speed(8)'), 39.6, 'under the cap');
run('level = 300'); assert.deepEqual(json('[speed(8), speed(11), speed(1)]'), [40, -40, 40]);
run('level = 2');
t = draw();
for (const s of ['Score 560', 'Lives 3', 'Level 2']) assert.ok(t.includes(s), s);
run('render()'); assert.equal(g.els.status.textContent, 'Level 2, 3 lives.');

// Timer: counts down while alive, seconds shown rounded up, 0 kills
play();
ticks(60);
assert.equal(run('time'), 3540);
assert.ok(draw().includes('59s'));
ticks(1); assert.ok(draw().includes('59s'), 'ceil');
run('time = 1'); ticks(1);
assert.deepEqual(json('[alive, lives]'), [false, 2]);
ticks(60);
assert.deepEqual(json('[alive, time]'), [true, 3600]);

// Game over: last life with score 150 and best 100 -> over, stored '150'
let store = { 'lanehop-best': '100' };
g = game({ localStorage: memStorage(store) });
assert.equal(g.run('best'), 100);
assert.ok(g.draw().includes('Best: 100'), 'best on the ready screen');
g.run('reset(); start(); lives = 1; score = 150; row = 1; x = 288');
g.ticks(1);
assert.deepEqual(g.json('[state, lives, best]'), ['over', 0, 150]);
assert.equal(store['lanehop-best'], '150');
t = g.draw();
for (const s of ['Game over', 'Score: 150', 'Best: 150']) assert.ok(t.includes(s), s);
assert.ok(!t.includes('Press Space to play again'), 'restart prompt before 500 ms');
assert.equal(g.els.status.textContent, 'Game over. Score: 150. Best: 150. Press Space to play again.');
before = g.run('JSON.stringify([x, row, offs, clock])');
g.run('step(1000)');
assert.equal(g.run('JSON.stringify([x, row, offs, clock])'), before, 'lanes moved after game over');
// not beaten: store kept
store['lanehop-best'] = '150';
g.run('reset(); start(); lives = 1; score = 90'); g.run('die()');
assert.deepEqual([g.run('best'), store['lanehop-best']], [150, '150']);
// another tab raised it: kept
store['lanehop-best'] = '300';
g.run('reset(); start(); lives = 1; score = 200'); g.run('die()');
assert.deepEqual([g.run('best'), store['lanehop-best']], [300, '300']);
// a last-life hedge death ends the game from hop() and saves the best
store['lanehop-best'] = '0';
g.run('best = 0; reset(); start(); lives = 1; score = 30; row = 1; x = 96; furthest = 1');
g.ev('ArrowUp');
assert.deepEqual(g.json('[state, lives, score, best]'), ['over', 0, 30, 30]);
assert.equal(store['lanehop-best'], '30');
// throwing storage: best 0 at load, in-memory best still rises
const boom = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
g = game({ localStorage: boom });
assert.equal(g.run('best'), 0);
g.run('reset(); start(); lives = 1; score = 70'); g.run('die()');
assert.deepEqual(g.json('[state, best]'), ['over', 70]);
// missing storage and junk read as 0
assert.equal(game().run('best'), 0);
assert.equal(game({ localStorage: memStorage({ 'lanehop-best': 'junk' }) }).run('best'), 0);

// Restart: Space before 500 ms ignored, after it a new game
g = game();
g.run('reset(); start(); lives = 1; score = 40; die()');
g.run('step(499)'); g.ev('Space');
assert.equal(g.run('state'), 'over');
g.run('step(1)');
assert.ok(g.draw().includes('Press Space to play again'));
g.ev('Space', true); assert.equal(g.run('state'), 'over', 'repeat Space restarted');
g.ev('Space');
assert.deepEqual(g.json('[state, score, lives, level, x, row, time, filled, offs.every(o => o === 0), clock]'),
  ['playing', 0, 3, 1, 288, 12, 3600, [false, false, false, false, false], true, 0]);

// preventDefault: arrows and Space only
assert.equal(g.ev('ArrowDown'), 1);
assert.equal(g.ev('Space', true), 1);
assert.equal(g.ev('KeyA'), 0);

// Step: 60 Hz fixed ticks, remainder kept, stops at game over; frame caps dt at 100 ms
g = game();
g.run('reset(); start(); row = 6');
g.run('step(40)');
assert.equal(g.run('clock'), 2);
near(g.run('acc'), 40 - 2 * 1000 / 60, 'acc');
g.run('reset(); start(); row = 6; time = 2; lives = 1');
g.run('step(1000)');
assert.deepEqual(g.json('[state, clock]'), ['over', 2]);
g = game();
g.run('reset(); start(); row = 6');
g.run('frame(0)'); g.run('frame(5000)');
near(g.run('clock * TICK + acc'), 100, '100 ms cap');

// render() is read-only; #status is written only on change; the death spot and goal discs draw without error
g = game();
g.run('reset(); start(); row = 2; x = 300; clock = 200; filled[2] = true');
before = g.run('JSON.stringify([state, score, lives, level, x, row, alive, gone, time, furthest, filled, offs, clock, acc, overTime, best])');
g.draw(); g.run('alive = false'); g.draw(); g.run('alive = true');
assert.equal(g.run('JSON.stringify([state, score, lives, level, x, row, alive, gone, time, furthest, filled, offs, clock, acc, overTime, best])'), before);
const w = g.writes.status;
g.draw(); g.draw();
assert.equal(g.writes.status, w, 'status rewritten unchanged');
g.run('lives = 1'); g.draw();
assert.equal(g.els.status.textContent, 'Level 1, 1 life.');
assert.equal(g.writes.status, w + 1);

// Drawing: styles per shape, read through the recorded canvas calls
let c;
const arcsAt = (c, cy, fill) => c.filter(([k, f, , , y, r]) => k === 'arc' && y === cy && r === 18 && (fill === undefined || f === fill)).map(a => a[3]);
play('offs[2] = 396; clock = 149'); // turtle group 0 at left 300 (discs at 324, 372), group 1 at 480
c = drawn();
assert.ok([324, 372].every(x => arcsAt(c, 120, '#3fa37a').includes(x)), 'group 0 up at 149');
assert.deepEqual(arcsAt(c, 120, '#d9c35b'), [], 'no warning at 149');
run('clock = 150');
assert.deepEqual(arcsAt(drawn(), 120, '#d9c35b'), [324, 372], 'warning from 150');
assert.ok([504, 552].every(x => arcsAt(drawn(), 120, '#3fa37a').includes(x)), 'group 1 never warns');
for (const c of [180, 239]) {
  run(`clock = ${c}`);
  const xs = arcsAt(drawn(), 120);
  assert.ok(!xs.includes(324) && xs.includes(504), `group 0 hidden at ${c}`);
}
run('clock = 240'); assert.ok(arcsAt(drawn(), 120).includes(324), 'up again at 240');
// player disc radius 18 = TILE/2 − 6 (drawn edge = hit edge); vehicles over their full span
c = drawn();
assert.deepEqual(arcsAt(c, 600, '#ff7f6b'), [312], 'player disc');
const rect = (c, fill, a) => c.some(([k, f, , ...r]) => k === 'fillRect' && f === fill && JSON.stringify(r) === JSON.stringify(a));
assert.ok(rect(c, '#f2c14e', [288, 392, 48, 32]), 'car drawn over its span');
assert.ok(rect(c, '#9a6b45', [114, 56, 140, 32]), 'log 1 body on row 1');
assert.ok(rect(c, '#1f4e79', [4, 6, 40, 42]), 'goal pit at column 0');
assert.ok(rect(c, '#1f4e79', [0, 48, 624, 48]), 'river band on row 1');
assert.ok(rect(c, '#20232c', [320, 397, 6, 22]), 'right-moving windscreen at the right end');
assert.ok(rect(c, '#20232c', [186, 541, 6, 22]), 'left-moving windscreen at the left end');
run('time = 1800'); assert.ok(rect(drawn(), '#9bc53d', [380, 640, 90, 16]), 'time bar half');
run('time = 600'); assert.ok(rect(drawn(), '#e4572e', [380, 640, 30, 16]), 'time bar low');
// filled slot hopper only in filled slots
run('filled[2] = true');
assert.deepEqual(arcsAt(drawn(), 24, '#c4614f'), [312], 'filled slot');
// death cross centred on the spot, clamped on screen
const cross = (c) => c.filter(([k, , s]) => k === 'moveTo' && s === '#ff7f6b').map(a => a.slice(3));
for (const [px, cx] of [[288, 312], [600, 610], [-24, 14]]) {
  run(`alive = false; row = 1; x = ${px}`);
  assert.deepEqual(cross(drawn()), [[cx - 14, 58], [cx + 14, 58]], `cross at x ${px}`);
}
run('alive = true'); assert.deepEqual(cross(drawn()), [], 'no cross while alive');

// Wiring: keydown is the only listener; frame renders and re-queues itself
const q = [];
g = game({ requestAnimationFrame: (f) => q.push(f) });
assert.deepEqual(Object.keys(g.listeners), ['keydown']);
assert.equal(q.length, 1);
assert.equal(q[0], g.run('frame'));
assert.equal(g.els.status, undefined, 'status written before the first frame');
q[0](0);
assert.equal(g.els.status.textContent, 'Ready. Press Space to start.', 'frame renders');
assert.equal(q.length, 2);
assert.equal(q[1], g.run('frame'));

console.log('lanehop: all tests passed');
