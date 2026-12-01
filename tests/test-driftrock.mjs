// Self-check for driftrock.html: runs its <script> in node:vm with a stub DOM and asserts the spec's I/O matrix.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../driftrock.html', import.meta.url), 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

// Markup: one bare script, 800x600 labelled canvas, live status, key hint, line art only, no timers/audio/images
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
assert.match(html, /<title>Driftrock<\/title>/);
assert.match(html, /<canvas id="gameCanvas" width="800" height="600" role="img" aria-label="Driftrock game: [^"]+">/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /canvas \{\s*box-sizing: border-box;/, 'border pushes the canvas past max-width');
assert.match(html, /<div id="hint">← → \/ A D: turn · ↑ \/ W: thrust · Space: fire · Shift: hyperspace<\/div>/);
for (const bad of [/setInterval/, /setTimeout/, /Audio/, /<audio/, /<img/, /src=/, /href=/, /url\(/, /@import/, /asteroid/i])
  assert.ok(!bad.test(html), `forbidden: ${bad}`);
assert.ok(!/\.fill\(/.test(src), 'a filled shape');
assert.equal(src.match(/fillRect\(/g).length, 1, 'only the background is filled');

// A document stub: asserts ids, keeps one element per id with write counts, and records every canvas call
let rq = [];
const stubMath = Object.assign(Object.create(Math), { random: () => rq.shift() ?? 0.5 }); // spread would be empty: Math's props are non-enumerable
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });
function game(globals = {}) {
  const els = {}, writes = {}, calls = [], texts = [];
  const ctx = new Proxy({}, {
    get: (_, k) => (...a) => { calls.push([k, ...a]); if (k === 'fillText') texts.push(a[0]); },
    set: (_, k, v) => { calls.push(['set', k, v]); return true; },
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
  const g = load('../driftrock.html', { Math: stubMath, document, ...globals });
  const ev = (code, repeat = false) => { let p = 0; listeners.keydown({ code, repeat, preventDefault: () => p++ }); return p; };
  const up = (code) => listeners.keyup({ code });
  const draw = () => { calls.length = 0; texts.length = 0; g.run('render()'); return { calls, texts }; };
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`)); // arrays cross the vm boundary badly
  const ticks = (n) => g.run(`for (let i = 0; i < ${n}; i++) tick()`);
  return { ...g, ev, up, draw, json, ticks, els, writes, listeners };
}

let g = game();
const { run, ev, up, draw, json, ticks } = g;
// playing with no rocks and no next wave: isolates the ship, bullets and saucer
const calm = (extra = '') => { rq = []; run(`reset(); start(); rocks = []; clear = -1e9; ${extra}`); };
const snap = () => run('JSON.stringify([state, score, lives, wave, ship, alive, invuln, respawn, hyperCD, bullets, rocks, saucer, sBullets, saucerT, clear, acc, overTime, keyL, keyR, keyU, best])');

// Load: ready screen; nothing moves
assert.equal(run('state'), 'ready');
let t = draw().texts;
for (const s of ['Driftrock', 'Press Space to start', 'Best: 0']) assert.ok(t.includes(s), s);
let before = snap();
run('step(1000)');
assert.equal(snap(), before, 'something moved on the ready screen');

// Start: repeat Space ignored; Space -> playing, wave 1, 4 large rocks, score 0, lives 3
ev('Space', true);
assert.equal(run('state'), 'ready');
rq = [0.05, 0.3, 0.62, 0.95].flatMap(u => [u, ...Array(12).fill(0.5)]); // one edge point per rock, on four different edges
ev('Space');
assert.deepEqual(json('[state, wave, score, lives, rocks.length, rocks.map(r => r.size)]'), ['playing', 1, 0, 3, 4, [0, 0, 0, 0]]);
assert.ok(run('rocks.every(r => Math.hypot(r.x - ship.x, r.y - ship.y) >= 150)'));
assert.ok(run('rocks.every(r => r.x === 0 || r.x === W || r.y === 0 || r.y === H)'), 'rock not on an edge');
assert.equal(run('new Set(rocks.map(r => r.x + "," + r.y)).size'), 4, 'rocks share a point');
assert.ok(!draw().texts.includes('Press Space to start'));
// Edge point: the four edges, and the top or bottom point 400 px across from the ship when the drawn one is within 150 px
run('ship.x = 400; ship.y = 300');
for (const [u, p] of [[0.1, [280, 0]], [0.5, [600, 600]], [0.6, [0, 80]], [0.9, [800, 320]]]) { rq = [u]; assert.deepEqual(json('edgePoint()'), p); }
run('ship.x = 10; ship.y = 10'); rq = [0];
assert.deepEqual(json('edgePoint()'), [410, 600]);
run('ship.x = 149; ship.y = 0'); rq = [0];
assert.deepEqual(json('edgePoint()'), [549, 600], '149 px away: far edge point, not the drawn one');
run('ship.x = 150; ship.y = 0'); rq = [0];
assert.deepEqual(json('edgePoint()'), [0, 0], '150 px away replaced');
// Edge points too close across the seam are replaced: ship at x 790, the left-edge point (0, 310) is 10 px away the short way
run('ship.x = 790; ship.y = 300'); rq = [(2 * 800 + 310) / (2 * (800 + 600))];
assert.deepEqual(json('edgePoint()'), [390, 0], 'left-edge point across the seam kept');
// Rock speed per size and its 10-point outline at 0.75-1.0 of the radius
for (const [size, lo] of [[0, 0.5], [1, 1], [2, 1.5]]) {
  for (const [r, v] of [[0, lo], [0.999999, lo + 0.999999]]) {
    rq = [0.25, r, ...Array(10).fill(r)];
    const rock = json(`makeRock(5, 6, ${size})`);
    assert.deepEqual([rock.x, rock.y, rock.size, rock.pts.length], [5, 6, size, 10]);
    near(Math.hypot(rock.vx, rock.vy), v, `speed size ${size}`);
    near(Math.atan2(rock.vy, rock.vx), Math.PI / 2, 'direction');
    for (const [x, y] of rock.pts) near(Math.hypot(x, y), [40, 20, 10][size] * (0.75 + 0.25 * r), 'outline radius');
  }
}

// Rotate: Left held 10 ticks -> -0.75 rad; keyup and blur stop it; A/D and Right too
calm();
assert.equal(ev('ArrowLeft'), 1);
ticks(10);
near(run('ship.a'), -0.75, 'left 10 ticks');
up('ArrowLeft'); ticks(5);
near(run('ship.a'), -0.75, 'turned after keyup');
ev('KeyD'); ticks(10);
near(run('ship.a'), 0, 'KeyD');
up('KeyD'); ticks(5);
near(run('ship.a'), 0, 'turned after KeyD keyup');
ev('ArrowRight'); ticks(2); up('ArrowRight'); ticks(3);
near(run('ship.a'), 0.15, 'turned after ArrowRight keyup');
ev('KeyA'); ticks(2); run('onblur()'); ticks(5);
near(run('ship.a'), 0, 'turned after blur');
ev('ArrowRight'); run('onblur()'); ticks(3);
near(run('ship.a'), 0, 'blur kept Right held');
ev('ArrowRight'); ev('KeyA'); ticks(3);
near(run('ship.a'), 0, 'left and right together');
up('KeyA'); up('ArrowRight');
// Thrust: grows along the nose, capped at 7, decays x0.99 per tick after release
calm('ship.a = Math.PI / 2');
assert.equal(ev('ArrowUp'), 1);
ticks(1);
near(run('ship.vx'), 0.12 * 0.99, 'first thrust tick');
near(run('ship.vy'), 0, 'thrust off the nose');
ticks(80);
assert.ok(run('Math.hypot(ship.vx, ship.vy)') < 7);
ticks(20);
near(run('Math.hypot(ship.vx, ship.vy)'), 7, 'cap');
up('ArrowUp'); ticks(1);
near(run('Math.hypot(ship.vx, ship.vy)'), 7 * 0.99, 'friction after release');
ticks(1);
near(run('Math.hypot(ship.vx, ship.vy)'), 7 * 0.99 * 0.99, 'friction every tick');
calm(); ev('KeyW'); ticks(1);
near(run('ship.vy'), -0.12 * 0.99, 'KeyW thrusts up');
up('KeyW'); ticks(1);
near(run('ship.vy'), -0.12 * 0.99 * 0.99, 'thrust after KeyW keyup');
ev('ArrowUp'); run('onblur()'); ticks(1);
near(run('ship.vy'), -0.12 * 0.99 ** 3, 'thrust after blur');
// a held key survives a death and a restart; keyup still releases it
calm('lives = 1; rocks = [makeRock(400, 300, 0)]');
ev('ArrowUp'); ticks(1);
assert.equal(run('state'), 'over');
run('step(500)'); ev('Space');
assert.deepEqual(json('[state, keyU]'), ['playing', true]);
ticks(1);
near(run('ship.vy'), -0.12 * 0.99, 'held thrust after restart');
up('ArrowUp');
assert.equal(run('keyU'), false);
// preventDefault only on arrows and Space
assert.deepEqual(['ArrowDown', 'Space', 'KeyW', 'ShiftLeft', 'Tab', 'F5'].map(c => ev(c, true)), [1, 1, 0, 0, 0, 0]);
run('onblur()');

// Fire: 4 bullets max, from the nose with the ship's velocity added; held Space fires once; 55-tick life
calm('ship.vx = 1; ship.vy = 0');
for (let i = 0; i < 5; i++) ev('Space');
ev('Space', true);
assert.equal(run('bullets.length'), 4);
assert.deepEqual(json('bullets[0]'), { x: 400, y: 288, vx: 1, vy: -8, life: 55 });
calm();
ev('Space'); ev('Space', true); ev('Space', true);
assert.equal(run('bullets.length'), 1, 'held Space fired again');
ev('Space'); ev('Space'); ev('Space');
ticks(54);
assert.equal(run('bullets.length'), 4);
ev('Space');
assert.equal(run('bullets.length'), 4, '5th fired');
ticks(1);
assert.equal(run('bullets.length'), 0, 'life not 55 ticks');
ev('Space');
assert.equal(run('bullets.length'), 1);
// the cap counts only the player's shots
calm('sBullets = [{ x: 100, y: 100, vx: 0, vy: 0, life: 50 }, { x: 120, y: 100, vx: 0, vy: 0, life: 50 }]');
for (let i = 0; i < 4; i++) ev('Space');
assert.equal(run('bullets.length'), 4, 'saucer shots counted against the cap');
calm('ship.a = Math.PI / 2'); // nose right: spawn and velocity follow the heading
ev('Space');
const sb = json('bullets[0]');
near(sb.x, 412, 'shot x'); near(sb.y, 300, 'shot y'); near(sb.vx, 8, 'shot vx'); near(sb.vy, 0, 'shot vy');

// Wrap on all four edges: past an edge by the radius -> that far past the opposite edge
calm('ship.x = 811; ship.vx = 2 / 0.99');
ticks(1);
near(run('ship.x'), -11, 'right edge');
calm('ship.x = -11; ship.vx = -2 / 0.99'); ticks(1);
near(run('ship.x'), 811, 'left edge');
calm('ship.y = 611; ship.vy = 2 / 0.99'); ticks(1);
near(run('ship.y'), -11, 'bottom edge');
calm('ship.y = -11; ship.vy = -2 / 0.99'); ticks(1);
near(run('ship.y'), 611, 'top edge');
calm('ship.x = 810; ship.vx = 2 / 0.99'); ticks(1);
near(run('ship.x'), 812, 'wrapped before passing by the radius');
calm('rocks = [makeRock(839, 300, 0), makeRock(400, -19, 1)]; rocks[0].vx = 2; rocks[0].vy = 0; rocks[1].vx = 0; rocks[1].vy = -2; ship.x = 100');
ticks(1);
assert.deepEqual(json('rocks.map(r => [r.x, r.y])'), [[-39, 300], [400, 619]]);
calm('bullets = [{ x: 801, y: 5, vx: 2, vy: 0, life: 9 }]; sBullets = [{ x: 9, y: 1, vx: 0, vy: -4, life: 9 }]');
ticks(1);
assert.deepEqual(json('[bullets[0].x, sBullets[0].y]'), [-1, 601]);

// Split: large +20 -> two medium at its spot; medium +50 -> two small; small +100 -> none
const shoot = (size) => run(`rocks = [makeRock(200, 150, ${size})]; rocks[0].vx = rocks[0].vy = 0; bullets = [{ x: 200, y: 150, vx: 0, vy: 0, life: 9 }]; tick()`);
calm();
shoot(0);
assert.deepEqual(json('[score, bullets.length, rocks.map(r => [r.size, r.x, r.y])]'), [20, 0, [[1, 200, 150], [1, 200, 150]]]);
calm('rocks = [makeRock(200, 150, 1)]; rocks[0].vx = rocks[0].vy = 0; bullets = [{ x: 200, y: 150, vx: 0, vy: 0, life: 9 }]');
rq = [0, 0.5, ...Array(10).fill(0.5), 0.5, 0.5, ...Array(10).fill(0.5)]; // new random directions: 0 and pi
ticks(1);
assert.deepEqual(json('[score, rocks.map(r => [r.size, r.x, r.y])]'), [50, [[2, 200, 150], [2, 200, 150]]]);
near(run('Math.atan2(rocks[0].vy, rocks[0].vx)'), 0, 'first direction');
near(Math.abs(run('Math.atan2(rocks[1].vy, rocks[1].vx)')), Math.PI, 'second direction');
calm(); shoot(2);
assert.deepEqual(json('[score, rocks.length, bullets.length]'), [100, 0, 0]);
// a fast shot is tested along its path: at 15 px/tick it would skip this small rock between tick ends
calm('rocks = [makeRock(22, 11, 2)]; rocks[0].vx = rocks[0].vy = 0; bullets = [{ x: 0, y: 0, vx: 15, vy: 0, life: 9 }]');
ticks(1);
assert.deepEqual(json('[rocks.length, score]'), [1, 0], 'hit before the path reached the rock');
ticks(1);
assert.deepEqual(json('[rocks.length, score]'), [0, 100], 'shot passed through the rock');
calm('saucer = { x: 22, y: 16, vx: 0, vy: 0, turn: 999, fire: 999 }; bullets = [{ x: 0, y: 0, vx: 15, vy: 0, life: 9 }]');
ticks(2);
assert.deepEqual(json('[saucer, score]'), [null, 200], 'shot passed through the saucer');
// the path starts where the shot was: a rock just behind that point is not hit
calm('rocks = [makeRock(0, 5, 2)]; rocks[0].vx = rocks[0].vy = 0; bullets = [{ x: 15, y: 0, vx: 15, vy: 0, life: 9 }]');
ticks(1);
assert.equal(run('rocks.length'), 1, 'hit behind the start of the path');
// the rock hit is the one removed
calm('rocks = [makeRock(100, 100, 2), makeRock(300, 100, 2)]; rocks.forEach(r => { r.vx = r.vy = 0; }); bullets = [{ x: 300, y: 100, vx: 0, vy: 0, life: 9 }]');
ticks(1);
assert.deepEqual(json('rocks.map(r => [r.x, r.y])'), [[100, 100]]);
// one bullet takes one rock
calm('rocks = [makeRock(200, 150, 2), makeRock(200, 150, 2)]; rocks.forEach(r => { r.vx = r.vy = 0; }); bullets = [{ x: 200, y: 150, vx: 0, vy: 0, life: 9 }]');
ticks(1);
assert.deepEqual(json('[score, rocks.length]'), [100, 1]);
// circle vs circle: touching is not a hit
calm('rocks = [makeRock(200, 150, 2)]; rocks[0].vx = rocks[0].vy = 0; bullets = [{ x: 212, y: 150, vx: 0, vy: 0, life: 9 }]');
ticks(1);
assert.equal(run('rocks.length'), 1, 'r1 + r2 apart counted as a hit');
run('bullets[0].x = 211.9'); ticks(1);
assert.equal(run('rocks.length'), 0);

// Hit radii: no hit at exactly the radius sum, a hit 0.1 closer (still objects, ship at the centre, not invulnerable)
const ring = (d) => [[d, false], [d - 0.1, true]];
for (const [size, sum] of [[0, 52], [1, 32], [2, 22]]) for (const [d, hit] of ring(sum)) {
  calm(`rocks = [makeRock(${400 + d}, 300, ${size})]; rocks[0].vx = rocks[0].vy = 0`); ticks(1);
  assert.equal(run('alive'), !hit, `ship-rock size ${size} at ${d}`);
}
for (const [d, hit] of ring(27)) {
  calm(`saucer = { x: ${400 + d}, y: 300, vx: 0, vy: 0, turn: 999, fire: 999 }`); ticks(1);
  assert.equal(run('alive'), !hit, `ship-saucer at ${d}`);
}
for (const [d, hit] of ring(14)) {
  calm(`sBullets = [{ x: ${400 + d}, y: 300, vx: 0, vy: 0, life: 9 }]`); ticks(1);
  assert.equal(run('alive'), !hit, `saucer shot-ship at ${d}`);
}
for (const [d, hit] of ring(17)) {
  calm(`saucer = { x: 100, y: 100, vx: 0, vy: 0, turn: 999, fire: 999 }; bullets = [{ x: ${100 + d}, y: 100, vx: 0, vy: 0, life: 9 }]`); ticks(1);
  assert.equal(run('score'), hit ? 200 : 0, `shot-saucer at ${d}`);
}

// Wave: last rock gone -> 120 ticks later the next wave with 3 + n large rocks; waves start through tick(), clear never set by hand
rq = []; run('reset(); start(); lives = 2; rocks = [makeRock(200, 150, 2)]; rocks[0].vx = rocks[0].vy = 0; bullets = [{ x: 200, y: 150, vx: 0, vy: 0, life: 9 }]');
ticks(1);
assert.deepEqual(json('[wave, rocks.length]'), [1, 0]);
ticks(119);
assert.deepEqual(json('[wave, rocks.length]'), [1, 0]);
ticks(1);
assert.deepEqual(json('[wave, rocks.length, rocks.map(r => r.size)]'), [2, 5, [0, 0, 0, 0, 0]]);
assert.deepEqual(json('[wave, score, lives]'), [2, 100, 2], 'a new wave reset the score or lives');
// wave 2 runs 500 ticks (saucer timer part spent), then clears: wave 3 comes 120 ticks later and its saucer a full 900 ticks in
const park = 'rocks = [makeRock(50, 50, 2)]; rocks[0].vx = rocks[0].vy = 0'; // one still rock away from the ship
run(park); ticks(500);
assert.deepEqual(json('[wave, saucerT, saucer]'), [2, 399, null]);
run('rocks = []'); ticks(119);
assert.deepEqual(json('[wave, rocks.length]'), [2, 0]);
ticks(1);
assert.deepEqual(json('[wave, rocks.length]'), [3, 6]);
run(park); ticks(898);
assert.equal(run('saucer'), null, 'saucer timer carried over from wave 2');
ticks(1);
assert.notEqual(run('saucer'), null);

// Death: lives 3 -> 2, ship gone 60 ticks (rocks keep moving), then centre, v 0, nose up, invulnerable 120 ticks
const shipDrawn = () => draw().calls.some(c => c[0] === 'moveTo' && c[1] === run('ship.x') && c[2] === run('ship.y') - 12);
calm('ship.x = 100; ship.y = 100; ship.vx = 3; ship.a = 1; rocks = [makeRock(100, 100, 0)]; rocks[0].vx = 1; rocks[0].vy = 0');
ticks(1);
assert.deepEqual(json('[lives, alive]'), [2, false]);
run('ship.a = 0');
assert.ok(!shipDrawn(), 'dead ship drawn');
ev('Space'); ev('ShiftLeft');
assert.deepEqual(json('[bullets.length, hyperCD]'), [0, 0], 'fired or jumped while gone');
ticks(59);
assert.deepEqual(json('[alive, rocks[0].x]'), [false, 160]);
ticks(1);
assert.deepEqual(json('[alive, ship, invuln]'), [true, { x: 400, y: 300, vx: 0, vy: 0, a: 0 }, 120]);
// blink: hidden on ticks where floor(invuln / 6) is odd
assert.ok(shipDrawn(), 'hidden at invuln 120');
ticks(1);
assert.ok(!shipDrawn(), 'shown at invuln 119');
run('invuln = 108'); assert.ok(shipDrawn());
run('invuln = 107'); assert.ok(!shipDrawn());
run('invuln = 0'); assert.ok(shipDrawn());
// rock, saucer and saucer bullet contact during invuln do nothing
calm('invuln = 50; rocks = [makeRock(400, 300, 0)]; rocks[0].vx = rocks[0].vy = 0; saucer = { x: 400, y: 300, vx: 0, vy: 0, turn: 999, fire: 999 }; sBullets = [{ x: 400, y: 300, vx: 0, vy: 0, life: 50 }]');
ticks(10);
assert.deepEqual(json('[alive, lives, !!saucer, sBullets.length, rocks.length]'), [true, 3, true, 1, 1]);
run('invuln = 1'); ticks(1);
assert.deepEqual(json('[alive, lives, rocks.length]'), [false, 2, 1], 'rock survives hitting the ship');
assert.equal(run('ship.x'), 400);

// Game over: last life, score 150 beats stored 100 -> saved, shown, status
const store = { 'driftrock-best': '100' };
const b = game({ localStorage: memStorage(store) });
assert.equal(b.run('best'), 100);
assert.ok(b.draw().texts.includes('Best: 100'));
const dieWith = (x, s) => { rq = []; x.run(`reset(); start(); lives = 1; score = ${s}; rocks = [makeRock(400, 300, 0)]; tick()`); };
dieWith(b, 150);
assert.deepEqual([b.run('state'), b.run('lives'), b.run('best'), store['driftrock-best']], ['over', 0, 150, '150']);
t = b.draw().texts;
for (const s of ['Game over', 'Score: 150', 'Best: 150']) assert.ok(t.includes(s), s);
assert.ok(!t.includes('Press Space to play again'), 'restart offered before 500 ms');
assert.equal(b.els.status.textContent, 'Game over. Score: 150. Best: 150. Press Space to play again.');
dieWith(b, 90);
b.draw();
assert.deepEqual([b.run('best'), store['driftrock-best']], [150, '150'], 'lower score saved');
assert.equal(b.els.status.textContent, 'Game over. Score: 90. Best: 150. Press Space to play again.');
// another tab raised the record after load: kept
store['driftrock-best'] = '400';
dieWith(b, 200);
assert.deepEqual([b.run('best'), store['driftrock-best']], [400, '400']);
assert.deepEqual(Object.keys(store), ['driftrock-best']);
assert.equal(game({ localStorage: memStorage(store) }).run('best'), 400, 'not read at load');
assert.equal(game({ localStorage: { getItem: () => 'junk', setItem() {} } }).run('best'), 0);
// throwing or missing storage: best 0 at load, in-memory best still rises
const boom = () => { throw new Error('SecurityError'); };
for (const globals of [{ localStorage: { getItem: boom, setItem: boom } }, {}]) {
  const x = game(globals);
  assert.equal(x.run('best'), 0);
  dieWith(x, 70);
  assert.deepEqual([x.run('state'), x.run('best')], ['over', 70]);
}
const ro = game({ localStorage: { getItem: () => '10', setItem: boom } });
dieWith(ro, 30); dieWith(ro, 20);
assert.equal(ro.run('best'), 30);
// best is not drawn while playing
b.run('reset(); start()');
assert.ok(!b.draw().texts.some(s => s.startsWith('Best')));

// Restart: Space before 500 ms ignored; after -> a new game; the over screen is frozen
dieWith(b, 10);
before = b.run('JSON.stringify(rocks)');
b.ev('Space');
b.run('step(499)');
b.ev('Space');
assert.equal(b.run('state'), 'over');
assert.equal(b.run('JSON.stringify(rocks)'), before, 'rocks moved after game over');
b.run('step(1)');
assert.ok(b.draw().texts.includes('Press Space to play again'));
b.ev('Space', true);
assert.equal(b.run('state'), 'over', 'held Space restarted');
b.run('sBullets = [{ x: 1, y: 1, vx: 1, vy: 0, life: 9 }]; saucer = { x: 5, y: 5, vx: 2, vy: 0, turn: 9, fire: 9 }');
b.ev('Space');
assert.deepEqual(b.json('[sBullets, saucer]'), [[], null], 'restart kept the saucer or its shots');
assert.deepEqual(b.json('[state, wave, score, lives, rocks.length, alive, bullets.length]'), ['playing', 1, 0, 3, 4, true, 0]);

// Hyperspace: uniform random point, v 0; 60-tick cooldown; ignored while gone and when not playing
calm('ship.vx = 3; ship.vy = -2; ship.a = 1');
rq = [0.25, 0.75];
ev('ShiftRight');
assert.deepEqual(json('[ship, invuln]'), [{ x: 200, y: 450, vx: 0, vy: 0, a: 1 }, 0]);
ticks(59); rq = [0.5, 0.5];
ev('ShiftLeft');
assert.deepEqual(json('[ship.x, ship.y]'), [200, 450], 'jumped within 60 ticks');
ticks(1); rq = [0.5, 0.5];
ev('ShiftLeft', true);
assert.deepEqual(json('[ship.x, ship.y]'), [200, 450], 'repeat jumped');
ev('ShiftLeft');
assert.deepEqual(json('[ship.x, ship.y]'), [400, 300]);
// a ship that dies mid-cooldown comes back with hyperspace ready
calm(); rq = [0.25, 0.25]; ev('ShiftLeft');
run('rocks = [makeRock(ship.x, ship.y, 0)]; rocks[0].vx = rocks[0].vy = 0'); ticks(1);
assert.deepEqual(json('[alive, hyperCD > 0]'), [false, true]);
run('rocks = []'); ticks(60);
assert.deepEqual(json('[alive, hyperCD]'), [true, 0]);
rq = [0.5, 0.75]; ev('ShiftLeft');
assert.deepEqual(json('[ship.x, ship.y]'), [400, 450], 'hyperspace locked after respawn');
run('reset()'); rq = [0.1, 0.1];
ev('ShiftLeft');
assert.deepEqual(json('[state, ship.x, ship.y]'), ['ready', 400, 300]);

// Saucer: none in wave 1; from wave 2, 900 ticks in, from a side
calm();
ticks(1000);
assert.equal(run('saucer'), null);
calm('startWave(2); rocks = []; clear = -1e9');
ticks(899);
assert.equal(run('saucer'), null);
rq = [0.25, 0.5, 0]; // from the left, y 300, vy -1
ticks(1);
assert.deepEqual(json('saucer'), { x: -15, y: 300, vx: 2, vy: -1, turn: 60, fire: 90 });
ticks(1);
assert.deepEqual(json('[saucer.x, saucer.y]'), [-13, 299]);
calm('startWave(2); rocks = []; clear = -1e9; saucerT = 1');
rq = [0.75, 0.1, 0.99];
ticks(1);
assert.deepEqual(json('saucer'), { x: 815, y: 60, vx: -2, vy: 1, turn: 60, fire: 90 });
// new vy every 60 ticks
rq = [0.5];
ticks(59);
assert.equal(run('saucer.vy'), 1);
ticks(1);
assert.equal(run('saucer.vy'), 0);
// fires every 90 ticks at the ship, ± up to 0.25 rad, speed 5, life 90
calm('ship.x = 400; ship.y = 300; saucer = { x: 100, y: 300, vx: 0, vy: 0, turn: 999, fire: 90 }');
ticks(89);
assert.equal(run('sBullets.length'), 0);
rq = [0.5];
ticks(1);
assert.deepEqual(json('sBullets'), [{ x: 105, y: 300, vx: 5, vy: 0, life: 89 }]); // spawned and moved in the same tick
for (const [r, a] of [[0, -0.25], [0.999999, 0.25 * (2 * 0.999999 - 1)]]) {
  run('sBullets = []; saucer.fire = 1'); rq = [r]; ticks(1);
  near(Math.atan2(run('sBullets[0].vy'), run('sBullets[0].vx')), a, 'spread');
  near(Math.hypot(run('sBullets[0].vy'), run('sBullets[0].vx')), 5, 'saucer bullet speed');
}
calm('saucer = { x: 400, y: 100, vx: 0, vy: 0, turn: 999, fire: 1 }'); rq = [0.5]; ticks(1); // straight down at the ship
near(run('sBullets[0].vx'), 0, 'aim vx'); near(run('sBullets[0].vy'), 5, 'aim vy');
run('sBullets = []; saucer.fire = 1; alive = false; respawn = 999');
ticks(1);
assert.deepEqual(json('[sBullets.length, saucer.fire]'), [0, 90], 'fired at a missing ship');
// saucer bullets live 90 ticks and ignore rocks
calm('sBullets = [{ x: 100, y: 100, vx: 0, vy: 0, life: 90 }]; rocks = [makeRock(100, 100, 2)]; rocks[0].vx = rocks[0].vy = 0');
ticks(89);
assert.deepEqual(json('[sBullets.length, rocks.length]'), [1, 1]);
ticks(1);
assert.equal(run('sBullets.length'), 0);
// shot down: +200, timer restarts
calm('saucer = { x: 300, y: 100, vx: 0, vy: 0, turn: 999, fire: 999 }; bullets = [{ x: 310, y: 100, vx: 0, vy: 0, life: 9 }]; wave = 2; saucerT = 5');
ticks(1);
assert.deepEqual(json('[score, saucer, saucerT, bullets.length]'), [200, null, 900, 0]);
// leaves past the far edge (not wrapped horizontally); wraps vertically; next one 900 ticks later
calm('wave = 2; saucer = { x: 500, y: 615, vx: 2, vy: 1, turn: 999, fire: 999 }');
ticks(1);
assert.deepEqual(json('[saucer.x, saucer.y]'), [502, -14]);
calm('wave = 2; saucer = { x: 813, y: 100, vx: 2, vy: 0, turn: 999, fire: 999 }');
ticks(1);
assert.equal(run('saucer.x'), 815);
ticks(1);
assert.deepEqual(json('[saucer, saucerT]'), [null, 900]);
ticks(899);
assert.equal(run('saucer'), null);
ticks(1);
assert.notEqual(run('saucer'), null);
calm('wave = 2; saucer = { x: -14, y: 100, vx: -2, vy: 0, turn: 999, fire: 999 }');
ticks(1);
assert.equal(run('saucer'), null, 'left-moving saucer stayed');
// ignores rocks
calm('saucer = { x: 300, y: 100, vx: 0, vy: 0, turn: 999, fire: 999 }; rocks = [makeRock(300, 100, 0)]; rocks[0].vx = rocks[0].vy = 0');
ticks(5);
assert.deepEqual(json('[!!saucer, rocks.length]'), [true, 1]);
// ship contact: ship dies, saucer removed, no score
calm('saucer = { x: 410, y: 300, vx: 0, vy: 0, turn: 999, fire: 999 }; wave = 2');
ticks(1);
assert.deepEqual(json('[alive, lives, saucer, saucerT, score]'), [false, 2, null, 900, 0]);
// saucer bullet hit: ship dies, bullet gone
calm('sBullets = [{ x: 100, y: 100, vx: 0, vy: 0, life: 50 }, { x: 400, y: 310, vx: 0, vy: 0, life: 50 }]');
ticks(1);
assert.deepEqual(json('[alive, lives, sBullets.map(b => [b.x, b.y])]'), [false, 2, [[100, 100]]]);
// a saucer doesn't hold back the next wave
calm('clear = 0; wave = 2; saucer = { x: 100, y: 100, vx: 0, vy: 0, turn: 999, fire: 999 }');
ticks(120);
assert.deepEqual(json('[wave, rocks.length, !!saucer]'), [3, 6, true]);

// Collision is wrap-aware: a ship and a rock touching across an edge collide; far apart on the screen they don't
calm('ship.x = 5; ship.y = 300; rocks = [makeRock(795, 300, 0)]; rocks[0].vx = rocks[0].vy = 0'); ticks(1);
assert.equal(run('alive'), false, 'ship across the seam not hit');
calm('ship.x = 5; ship.y = 300; rocks = [makeRock(700, 300, 0)]; rocks[0].vx = rocks[0].vy = 0'); ticks(1);
assert.equal(run('alive'), true, 'far rock hit');
// The saucer aims the shorter way across an edge
calm('ship.x = 760; ship.y = 300; saucer = { x: 10, y: 300, vx: 0, vy: 0, turn: 999, fire: 1 }'); rq = [0.5]; ticks(1);
near(run('sBullets[0].vx'), -5, 'aims left across the seam'); near(run('sBullets[0].vy'), 0, 'seam aim y');
// A shot that crosses the seam this tick hits a rock just across it (the path is measured the shorter way round)
calm('bullets = [{ x: 790, y: 0, vx: 15, vy: 0, life: 9 }]; rocks = [makeRock(795, 11, 2)]; rocks[0].vx = rocks[0].vy = 0'); ticks(1);
assert.deepEqual(json('[score, rocks.length, bullets.length]'), [100, 0, 0], 'seam-crossing shot missed');
// A saucer spawn does not land on a ship parked across the seam at its height
calm('ship.x = 790; ship.y = 300; saucer = null; wave = 2; saucerT = 1'); rq = [0.25, 0.5, 0.5]; ticks(1);
assert.deepEqual(json('[saucer.x, saucer.y, alive]'), [-15, 0, true]);
// Respawn waits for a clear centre: a rock sitting on it holds the ship back until it clears
calm('ship.x = 100; ship.y = 100; rocks = [makeRock(100, 100, 0)]; rocks[0].vx = rocks[0].vy = 0'); ticks(1);
assert.equal(run('alive'), false);
run('rocks = [makeRock(400, 300, 0)]; rocks[0].vx = rocks[0].vy = 0'); ticks(70);
assert.deepEqual(json('[alive, respawn]'), [false, 0], 'ship returned into a rock');
run('rocks = []'); ticks(1);
assert.deepEqual(json('[alive, ship.x, ship.y]'), [true, 400, 300]);
// a saucer or a saucer shot on the centre holds it back too
for (const [what, blocker] of [['saucer', 'saucer = { x: 400, y: 300, vx: 0, vy: 0, turn: 999, fire: 999 }'], ['saucer shot', 'sBullets = [{ x: 400, y: 300, vx: 0, vy: 0, life: 99 }]']]) {
  calm(`alive = false; respawn = 1; ${blocker}`); ticks(1);
  assert.deepEqual(json('[alive, respawn]'), [false, 0], `ship returned into a ${what}`);
}

// Line art: a full frame fills only the background, before any stroke, then strokes each object at its own spot
calm('rocks = [makeRock(100, 100, 0)]; saucer = { x: 300, y: 100, vx: 0, vy: 0, turn: 999, fire: 999 }; bullets = [{ x: 50, y: 60, vx: 3, vy: 4, life: 9 }, { x: 70, y: 80, vx: 0.6, vy: -0.8, life: 9 }]; sBullets = [{ x: 9, y: 9, vx: 5, vy: 0, life: 9 }]');
let c = draw().calls;
const at = (name, ...args) => c.findIndex(x => x[0] === name && args.every((v, i) => Math.abs(x[i + 1] - v) < 1e-9));
assert.deepEqual(c.filter(x => x[0].startsWith('fill') && x[0] !== 'fillText'), [['fillRect', 0, 0, 800, 600]]);
assert.ok(at('fillRect', 0, 0, 800, 600) < c.findIndex(x => x[0] === 'stroke'), 'background painted after a stroke');
const rk = json('rocks[0]');
assert.ok(at('moveTo', rk.x + rk.pts[0][0], rk.y + rk.pts[0][1]) >= 0, 'rock not at its spot');
// shots: a 4.8 px streak back along the velocity, whatever the speed (the second one is slow)
for (const [x, y, tx, ty] of [[50, 60, 50 - 2.88, 60 - 3.84], [70, 80, 70 - 2.88, 80 + 3.84], [9, 9, 9 - 4.8, 9]]) {
  const i = at('moveTo', x, y);
  assert.ok(i >= 0, `shot at ${x},${y} not drawn`);
  assert.equal(c[i + 1][0], 'lineTo');
  near(c[i + 1][1], tx, 'streak x'); near(c[i + 1][2], ty, 'streak y');
}
assert.ok(at('moveTo', 285, 100) >= 0, 'saucer diamond not at its spot');
assert.ok(at('arc', 300, 100, 4) >= 0, 'saucer ring not at its centre');
let fs;
for (const x of c) {
  if (x[0] === 'set' && x[1] === 'fillStyle') fs = x[2];
  if (x[0] === 'fillText') assert.equal(fs, '#e6e8f0', `colour of ${x[1]}`);
}
assert.ok(c.some(x => x[0] === 'fillText'));
// the drawn ship follows its heading; no ship on the ready screen
calm('ship.a = Math.PI / 2');
c = draw().calls;
assert.ok(at('moveTo', 412, 300) >= 0, 'nose not to the right');
run('reset()');
assert.equal(draw().calls.filter(x => x[0] === 'moveTo').length, 0, 'something drawn on the ready screen');

// HUD: Score left, Lives centre, Wave right on one row; no life icons; flame stroke while thrust is held
calm('score = 70; wave = 3; lives = 2');
const hud = () => { let al; return draw().calls.flatMap(x => { if (x[0] === 'set' && x[1] === 'textAlign') al = x[2]; return x[0] === 'fillText' ? [[x[1], x[2], x[3], al]] : []; }); };
assert.deepEqual(hud(), [['Score 70', 16, 30, 'left'], ['Wave 3', 784, 30, 'right'], ['Lives 2', 400, 30, 'center']]);
run('lives = 1');
assert.ok(hud().some(x => x[0] === 'Lives 1'));
assert.equal(draw().calls.filter(x => x[0] === 'moveTo').length, 1, 'more than the ship outlined');
const strokes = () => draw().calls.filter(x => x[0] === 'stroke').length;
const s0 = strokes();
run('keyU = true');
assert.equal(strokes(), s0 + 1, 'no flame');
run('keyU = false');

// render() leaves state alone
calm('rocks = [makeRock(100, 100, 0)]; saucer = { x: 300, y: 100, vx: 1, vy: 0, turn: 9, fire: 9 }; acc = 7; invuln = 30');
before = snap();
draw();
assert.equal(snap(), before, 'render() changed state');

// step() stops its batch once a tick ends the game
calm('lives = 1; rocks = [makeRock(400, 300, 0)]; rocks[0].vx = 1; rocks[0].vy = 0');
run('step(100)');
assert.deepEqual(json('[state, rocks[0].x]'), ['over', 401]);

// Fixed 60 Hz step; frame() caps dt at 100 ms
calm('rocks = [makeRock(100, 100, 0)]; rocks[0].vx = 1; rocks[0].vy = 0; clear = 0');
run('step(16)');
assert.equal(run('rocks[0].x'), 100);
run('step(1)');
assert.equal(run('rocks[0].x'), 101);
run('rocks[0].x = 100; acc = 10; last = null; frame(0); frame(5000)'); // 10 + 100 ms: 6 ticks, well clear of a tick boundary
assert.equal(run('rocks[0].x'), 106, 'dt cap');
near(run('acc'), 110 - 6 * 1000 / 60, 'leftover acc');

// #status follows the state and is written only when its text changes
run('reset(); render()');
assert.equal(g.els.status.textContent, 'Ready. Press Space to start.');
let w = g.writes.status;
run('render()');
assert.equal(g.writes.status, w, 'unchanged status rewritten');
ev('Space'); run('render(); render()');
assert.equal(g.els.status.textContent, 'Wave 1, 3 lives.');
assert.equal(g.writes.status, w + 1);
run('lives = 1; render()');
assert.equal(g.els.status.textContent, 'Wave 1, 1 life.');

// rAF wiring: bootstraps once, each frame() re-queues; the default harness stub loads too
const rafs = [];
const f = load('../driftrock.html', { requestAnimationFrame: (cb) => rafs.push(cb) });
assert.equal(rafs.length, 1);
f.run('frame(0)');
assert.equal(rafs.length, 2);
assert.equal(f.run('state'), 'ready');
assert.ok(f.texts.includes('Driftrock'));

console.log('all driftrock tests passed');
