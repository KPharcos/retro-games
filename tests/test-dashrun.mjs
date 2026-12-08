// Self-check for dashrun.html: runs its <script> in node:vm with a stub DOM and asserts the core rules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const { run, key, listeners, texts } = load('../dashrun.html');
const up = (code) => listeners.keyup({ code, preventDefault() {} });
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
const play = 'reset(); state = "playing"; gapLeft = 1e9'; // playing, with no spawns in the way

// Canvas is 800x300
const html = readFileSync(new URL('../dashrun.html', import.meta.url), 'utf8');
assert.match(html, /<canvas[^>]*\bwidth="800"[^>]*\bheight="300"/);
assert.match(html, /<canvas id="gameCanvas" width="800" height="300" role="img" aria-label="Dashrun game: [^"]+">/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
// One bare script; no timers, audio or assets
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>/);
for (const banned of ['setInterval', 'Audio', 'src=', 'url(', '@import']) assert.ok(!html.includes(banned), banned);

// Ready: nothing moves; title, hint and best drawn
run('reset(); step(1000)');
assert.deepEqual([run('state'), run('y'), run('vy'), run('dist'), run('speed')], ['ready', 250, 0, 0, 6]);
texts.length = 0;
run('render()');
for (const t of ['Dashrun', 'Space / Up to jump, Down to duck', 'Best: 0']) assert.ok(texts.includes(t), t);

// Start: Space, ArrowUp or left pointerdown -> playing with vy = -12; right button ignored
for (const go of [() => key('Space'), () => key('ArrowUp'), () => listeners.pointerdown({ button: 0 })]) {
  run('reset()');
  go();
  assert.deepEqual([run('state'), run('vy')], ['playing', -12]);
}
run('reset()');
listeners.pointerdown({ button: 2 });
assert.deepEqual([run('state'), run('vy')], ['ready', 0], 'right-click must not jump');

// Repeat: no jump
run(`${play}`);
key('Space', true);
assert.equal(run('vy'), 0);

// Air, no power-up: press leaves vy alone
run(`${play}; y = 200; vy = -3`);
key('Space');
assert.equal(run('vy'), -3);

// Cut: release while rising fast caps at -5; slower rise or falling stays
run(`${play}; y = 200; vy = -10`);
up('Space');
assert.equal(run('vy'), -5);
run('vy = -3');
up('ArrowUp');
assert.equal(run('vy'), -3);
run('vy = 4');
listeners.pointerup({ button: 0 });
assert.equal(run('vy'), 4);
run('vy = -10');
listeners.pointerup({ button: 2 });
assert.equal(run('vy'), -10, 'right-button release must not cut');
listeners.pointerup({ button: 0 });
assert.equal(run('vy'), -5);

// Height: held peak (84 px with gravity-then-move ticks; 90 is the continuous v^2/2g) beats a tap
const peak = (releaseAfter) => {
  run(play);
  key('Space');
  let top = 250;
  for (let i = 0; i < 60; i++) {
    if (i === releaseAfter) up('Space');
    run('tick()');
    top = Math.min(top, run('y'));
  }
  return 250 - top;
};
const held = peak(-1), tapped = peak(2);
near(held, 84, 'held peak');
assert.ok(held > tapped && tapped > 0, `held ${held} vs tapped ${tapped}`);
near(peak(0), 13.2, 'released before the first tick'); // under the 22 px a 30 px crate needs

// Gravity: one tick is vy += 0.8 then y += vy; landing clamps to the ground with vy 0
run(`${play}; y = 200; vy = 0; tick()`);
assert.deepEqual([run('vy'), run('y')], [0.8, 200.8]);
run(`${play}; y = 245; vy = 6; airUsed = true; tick()`);
assert.deepEqual([run('y'), run('vy'), run('airUsed')], [250, 0, false]);
run('tick()');
assert.deepEqual([run('y'), run('vy')], [250, 0], 'standing still stays on the ground');

// Frame timing: 16 ms is no frame, one more ms is exactly one
run(`${play}; y = 200`);
run('step(16)');
assert.equal(run('vy'), 0);
run('step(1)');
assert.equal(run('vy'), 0.8);
// time on the ready screen doesn't bank frames for the run
run('reset(); step(1000)');
key('Space');
run('step(16)');
assert.deepEqual([run('dist'), run('vy')], [0, -12]);

// Duck: Down on the ground gives 40x24; in the air stays 30x44; keyup restores
run(play);
key('ArrowDown');
assert.equal(run('JSON.stringify(runnerBox())'), JSON.stringify([80, 226, 40, 24]));
run('y = 200');
assert.equal(run('JSON.stringify(runnerBox())'), JSON.stringify([80, 156, 30, 44]));
run('y = GROUND');
up('ArrowDown');
assert.equal(run('JSON.stringify(runnerBox())'), JSON.stringify([80, 206, 30, 44]));

// Speed: +0.001 per tick, capped at 13; dist grows by the speed
run(`${play}; for (let i = 0; i < 1000; i++) tick()`);
near(run('speed'), 7, 'speed after 1000 ticks');
run(`${play}; speed = 12.9995; tick(); tick()`);
assert.equal(run('speed'), 13);
run(`${play}; speed = 8; tick()`);
near(run('dist'), 8.001, 'dist per tick');

// Score: floor(dist / 25) + bonus
run('dist = 2500; bonus = 50');
assert.equal(run('score()'), 150);
run('dist = 2524.9; bonus = 0');
assert.equal(run('score()'), 100);

// Night every other 500 points
for (const [d, n] of [[499 * 25, false], [500 * 25, true], [999 * 25, true], [1000 * 25, false], [1500 * 25, true]]) {
  run(`dist = ${d}; bonus = 0`);
  assert.equal(run('isNight()'), n, `night at ${d / 25}`);
}
run('dist = 450 * 25; bonus = 50');
assert.equal(run('isNight()'), true, 'coins count toward night');

// Spawn with a stubbed Math.random: queue of values, 0.99 once it runs dry (block, no item)
let seq = [];
const stubMath = Object.assign(Object.create(Math), { random: () => (seq.length ? seq.shift() : 0.99) }); // spread would be empty: Math's props are non-enumerable
const m = load('../dashrun.html', { Math: stubMath });
// first spawn: gapLeft starts at 400 and drops by the speed each tick
m.run('reset(); state = "playing"; y = -1e4'); // runner far above, nothing can hit it
let ticks = 0;
while (m.run('obs.length') === 0 && ticks < 200) { m.run('tick()'); ticks++; }
assert.ok(ticks >= 66 && ticks <= 67, `first spawn after ${ticks} ticks`);
// block: kind 0.5, width index 0.5 -> 30, height 0.99 -> 46; gap roll 0.5; item 0.99 -> none
seq = [0.5, 0.5, 0.99, 0.5, 0.99];
m.run('reset(); speed = 6; spawn()');
assert.equal(m.run('JSON.stringify(obs)'), JSON.stringify([{ x: 800, y: 204, w: 30, h: 46, flyer: false }]));
assert.equal(m.run('gapLeft'), 30 + 6 * 36 + 180);
assert.equal(m.run('items.length'), 0);
seq = [0.5, 0, 0, 0.5, 0.99];
m.run('reset(); spawn()');
assert.deepEqual([m.run('obs[0].w'), m.run('obs[0].h'), m.run('obs[0].y')], [20, 30, 220]);
// minimum gap grows with speed
seq = [0.5, 0.5, 0.5, 0, 0.99];
m.run('reset(); speed = 13; spawn()');
assert.equal(m.run('gapLeft'), 30 + 13 * 36);
seq = [0.5, 0.5, 0.5, 0, 0.99];
m.run('reset(); speed = 6; spawn()');
assert.equal(m.run('gapLeft'), 30 + 6 * 36);
// flyer: 40x20, bottom at GROUND - 30; coin low, midway in the new gap
seq = [0.1, 0, 0.3, 0.2];
m.run('reset(); speed = 6; spawn()');
assert.equal(m.run('JSON.stringify(obs)'), JSON.stringify([{ x: 800, y: 200, w: 40, h: 20, flyer: true }]));
assert.equal(m.run('gapLeft'), 40 + 216);
assert.equal(m.run('JSON.stringify(items)'), JSON.stringify([{ x: 800 + (40 + 256) / 2 - 8, y: 226, kind: 'coin' }]));
// wing, high
seq = [0.5, 0.5, 0.5, 0, 0.05, 0.7];
m.run('reset(); speed = 6; spawn()');
assert.deepEqual([m.run('items[0].kind'), m.run('items[0].y')], ['wing', 162]);
// boundaries: 0.06 is a coin, 0.4 is nothing, 0.3 is a block
seq = [0.3, 0.5, 0.5, 0, 0.06, 0.2];
m.run('reset(); spawn()');
assert.deepEqual([m.run('obs[0].flyer'), m.run('items[0].kind')], [false, 'coin']);
seq = [0.5, 0.5, 0.5, 0, 0.4];
m.run('reset(); spawn()');
assert.equal(m.run('items.length'), 0);
// spawn through tick() when gapLeft reaches 0; culled once off the left edge
seq = [0.5, 0.5, 0.5, 0, 0.99];
m.run('reset(); state = "playing"; y = -1e4; gapLeft = 6.001; tick()');
assert.deepEqual([m.run('obs.length'), m.run('obs[0].x')], [1, 800]);
m.run('obs = [{ x: -24.5, y: 220, w: 30, h: 30, flyer: false }]; items = [{ x: -10.5, y: 226, kind: "coin" }]; gapLeft = 1e9; tick()');
assert.deepEqual([m.run('obs.length'), m.run('items.length')], [0, 0]);
// partly off the left edge: still kept
m.run('obs = [{ x: -4, y: 220, w: 30, h: 30, flyer: false }]; items = [{ x: 1, y: 226, kind: "coin" }]; speed = 6; tick()');
assert.deepEqual([m.run('obs.length'), m.run('items.length')], [1, 1]);
assert.ok(m.run('obs[0].x < 0 && items[0].x < 0'), 'not past the edge yet');
// real Math.random: shapes stay in range
for (let i = 0; i < 300; i++) {
  run('reset(); spawn()');
  const o = run('obs[0]');
  assert.ok(o.flyer ? o.w === 40 && o.h === 20 && o.y === 200 : [20, 30, 44].includes(o.w) && o.h >= 30 && o.h <= 46 && o.y + o.h === 250, JSON.stringify(o));
  assert.ok(run('gapLeft') >= o.w + 216 && run('gapLeft') < o.w + 216 + 360);
}

// Hit: inset 4 px on both boxes means > 8 px of raw overlap ends the run; obstacle moves 6.001 first
const crate = (x) => `${play}; obs = [{ x: ${x}, y: 210, w: 30, h: 40, flyer: false }]; tick()`;
run(crate(80 + 30 - 9 + 6.001)); // overlaps by 9
assert.equal(run('state'), 'over');
run(crate(80 + 30 - 8 + 6.001)); // overlaps by 8
assert.equal(run('state'), 'playing');
// runner's back edge: a crate behind it whose right edge reaches 8 / 9 px past x 80
run(crate(80 + 8 - 30 + 6.001));
assert.equal(run('state'), 'playing');
run(crate(80 + 9 - 30 + 6.001));
assert.equal(run('state'), 'over');
// vertical near miss: feet 8 px into a crate top
run(`${play}; y = 218; vy = -0.8; obs = [{ x: 96.001, y: 210, w: 30, h: 40, flyer: false }]; tick()`);
assert.equal(run('state'), 'playing');
run(`${play}; y = 219; vy = -0.8; obs = [{ x: 96.001, y: 210, w: 30, h: 40, flyer: false }]; tick()`);
assert.equal(run('state'), 'over');

// Flyer: standing hits, ducking clears
const drone = `obs = [{ x: 86.001, y: 200, w: 40, h: 20, flyer: true }]; tick()`;
run(`${play}; duck = false; ${drone}`);
assert.equal(run('state'), 'over');
run(`${play}; duck = true; ${drone}`);
assert.equal(run('state'), 'playing');
run('duck = false');

// Coin / wing: runner box overlap picks up and removes; a near item stays
run(`${play}; items = [{ x: 106.001, y: 226, kind: "coin" }]; tick()`);
assert.deepEqual([run('bonus'), run('items.length')], [50, 0]);
run(`${play}; items = [{ x: 116.001, y: 226, kind: "coin" }]; tick()`);
assert.deepEqual([run('bonus'), run('items.length')], [0, 1], 'item just ahead must stay');
run(`${play}; items = [{ x: 115.001, y: 226, kind: "coin" }]; tick()`);
assert.deepEqual([run('bonus'), run('items.length')], [50, 0], 'pickups use the full box: 1 px overlap counts');
run(`${play}; y = 200; airUsed = true; items = [{ x: 90.001, y: 162, kind: "wing" }]; tick()`);
assert.deepEqual([run('dbl'), run('airUsed'), run('items.length'), run('bonus')], [600, false, 0, 0]);
run('tick()');
assert.equal(run('dbl'), 599);
run(`${play}; y = 200; dbl = 100; airUsed = true; items = [{ x: 90.001, y: 162, kind: "wing" }]; tick()`);
assert.deepEqual([run('y') < 250, run('dbl'), run('airUsed')], [true, 600, false], 'second wing restarts the timer and re-arms mid-air');

// Double jump: one air jump while dbl > 0, re-armed on landing; none once it runs out
run(`${play}; dbl = 600`);
key('Space');
run('tick(); tick()');
key('Space');
assert.equal(run('vy'), -12, 'air jump');
run('tick()');
key('Space');
near(run('vy'), -11.2, 'second air jump must not fire');
run('for (let i = 0; i < 80; i++) tick()');
assert.deepEqual([run('y'), run('airUsed')], [250, false]);
key('Space'); run('tick()'); key('Space');
assert.equal(run('vy'), -12, 're-armed after landing');
run(`${play}; dbl = 1; tick()`);
key('Space'); run('tick()'); key('Space');
near(run('vy'), -11.2, 'no air jump after the power-up ends');

// Death mid-step stops the loop
run(`${play}; obs = [{ x: 90, y: 210, w: 30, h: 40, flyer: false }]; step(100)`);
assert.equal(run('state'), 'over');
near(run('dist'), 6.001, 'exactly one tick ran');
const distOver = run('dist');
run('step(1000); overTime = 0');
assert.equal(run('dist'), distOver, 'scrolled while over');

// Game over screen; early restart ignored; after 500 ms restart runs with a jump
texts.length = 0;
run('render()');
for (const t of ['Game Over', 'Score: 0', 'Best: 0']) assert.ok(texts.includes(t), t);
assert.ok(!texts.includes('Space / Up or tap to run again'), 'restart hint before 500 ms');
run('step(499)');
key('Space');
key('ArrowUp');
listeners.pointerdown({ button: 0 });
assert.equal(run('state'), 'over');
run('step(1)');
texts.length = 0;
run('render()');
assert.ok(texts.includes('Space / Up or tap to run again'));
run('bonus = 99');
key('Space');
assert.deepEqual([run('state'), run('vy'), run('dist'), run('bonus'), run('obs.length'), run('overTime')], ['playing', -12, 0, 0, 0, 0]);
run('obs = [{ x: 90, y: 210, w: 30, h: 40, flyer: false }]; y = GROUND; vy = 0; tick(); step(500)');
listeners.pointerdown({ button: 0 });
assert.deepEqual([run('state'), run('vy')], ['playing', -12], 'restart by pointer');
run('acc = 5; overTime = 600; dbl = 3; airUsed = true; gapLeft = 1; speed = 9; reset()');
assert.deepEqual([run('acc'), run('overTime'), run('dbl'), run('airUsed'), run('gapLeft'), run('speed')], [0, 0, 0, false, 400, 6]);
// restart after an airborne death starts from the ground
run(`${play}; y = 200; vy = 3; obs = [{ x: 90, y: 150, w: 30, h: 60, flyer: false }]; tick()`);
assert.equal(run('state'), 'over');
run('step(500)');
key('Space');
assert.deepEqual([run('state'), run('y'), run('vy')], ['playing', 250, -12]);

// frame() caps dt at 100 ms: a 5 s gap runs ~6 frames, not 300
run(`${play}; y = 100; last = null; frame(0); frame(5000)`);
assert.ok(run('vy') >= 0.8 * 5 - 1e-9 && run('vy') <= 0.8 * 6 + 1e-9, 'dt cap: expected 5 or 6 ticks');
// dt is elapsed time since the last frame, not the raw timestamp
const vyBefore = run('acc = 0; vy');
run('frame(5017)');
near(run('vy'), vyBefore + 0.8, 'one 17 ms frame is one tick');
// frame() renders
run('reset(); last = null');
texts.length = 0;
run('frame(0)');
assert.ok(texts.includes('Dashrun'), 'frame() did not render');

// rAF wiring: the script bootstraps the loop once, and each frame() re-queues itself
const calls = [];
const f = load('../dashrun.html', { requestAnimationFrame: (cb) => calls.push(cb) });
assert.equal(calls.length, 1);
f.run('frame(0)');
assert.equal(calls.length, 2);

// Playing: score and best drawn; render() leaves state alone (day and night)
for (const d of [75, 500 * 25 + 75]) {
  run(`reset(); state = "playing"; dist = ${d}; bonus = 50; y = 200; vy = -3; dbl = 10; duck = true;
    obs = [{ x: 300, y: 210, w: 30, h: 40, flyer: false }, { x: 500, y: 200, w: 40, h: 20, flyer: true }];
    items = [{ x: 400, y: 226, kind: "coin" }, { x: 600, y: 162, kind: "wing" }]`);
  const snap = () => run('JSON.stringify([state, y, vy, speed, dist, bonus, obs, items, gapLeft, dbl, airUsed, acc, overTime, duck, best])');
  const before = snap();
  texts.length = 0;
  run('render()');
  assert.ok(texts.includes('Score: ' + (d / 25 + 50)), 'score drawn');
  assert.ok(texts.includes('Best: 0'), 'best drawn');
  assert.equal(snap(), before, 'render() changed state');
}
run('duck = false');

// Duck survives a restart while Down is held; window blur clears it
run(`${play}; obs = [{ x: 90, y: 210, w: 30, h: 40, flyer: false }]; tick()`);
key('ArrowDown');
run('step(500)');
key('Space');
run('for (let i = 0; i < 40; i++) tick()');
assert.deepEqual([run('state'), run('y'), run('JSON.stringify(runnerBox())')], ['playing', 250, JSON.stringify([80, 226, 40, 24])]);
run('onblur()');
assert.deepEqual([run('duck'), run('JSON.stringify(runnerBox())')], [false, JSON.stringify([80, 206, 30, 44])]);

// Palette: sky swaps day/night; scarf is wing-blue only while dbl > 0
const sets = [], rects = [], ops = [];
let fill = null, stroke = null;
const recCtx = new Proxy({}, {
  get: (_, k) => (...a) => { ops.push([k, fill, stroke, ...a]); if (k === 'fillRect') rects.push([fill, ...a]); },
  set: (_, k, v) => { if (k === 'fillStyle') fill = v; if (k === 'strokeStyle') stroke = v; sets.push([k, v]); return true; },
});
const c = load('../dashrun.html', { document: { getElementById: () => ({ getContext: () => recCtx, textContent: '' }), addEventListener() {} } });
const paint = (code) => { sets.length = rects.length = ops.length = 0; c.run(code + '; render()'); };
const has = (k, f, ...a) => ops.some(([ok, of, , ...oa]) => ok === k && (f === null || of === f) && JSON.stringify(oa) === JSON.stringify(a));
const scarf = () => sets.filter(([k, v]) => k === 'strokeStyle' && (v === '#7bdff2' || v === '#e63946')).map(([, v]) => v);
paint('reset(); state = "playing"; dist = 0; dbl = 0');
assert.deepEqual(rects[0], ['#ffe9c7', 0, 0, 800, 300], 'day sky');
assert.deepEqual(scarf(), ['#e63946']);
paint('dist = 500 * 25; dbl = 5; obs = [{ x: 300, y: 210, w: 30, h: 40, flyer: false }]');
assert.deepEqual(rects[0], ['#1b2340', 0, 0, 800, 300], 'night sky');
assert.deepEqual(scarf(), ['#7bdff2']);
assert.ok(has('fillRect', '#232a4a', 0, 250, 800, 50), 'night ground');
assert.ok(has('fillRect', '#8f6a43', 300, 210, 30, 40), 'night crate');
assert.ok(has('fill', '#2a3560'), 'night far hills');
paint('dist = 1000 * 25; dbl = 0');
assert.equal(rects[0][0], '#ffe9c7', 'day again at 1000');

// Objects are drawn where they are (day palette)
paint(`reset(); state = "playing"; dist = 10; y = 200; duck = false;
  obs = [{ x: 300, y: 210, w: 30, h: 40, flyer: false }, { x: 500, y: 200, w: 40, h: 20, flyer: true }];
  items = [{ x: 400, y: 226, kind: "coin" }, { x: 600, y: 162, kind: "wing" }]`);
assert.ok(has('fillRect', '#c98b3e', 300, 210, 30, 40), 'crate');
assert.ok(has('fillRect', '#4f5d75', 504, 206, 32, 12), 'drone');
assert.ok(has('arc', '#ffd23f', 408, 234, 8, 0, Math.PI * 2), 'coin');
assert.ok(has('moveTo', '#7bdff2', 608, 161), 'wing');
const outlined = (i) => ops.slice(i + 1).find(([k]) => k === 'stroke' || k === 'beginPath')?.slice(0, 3);
assert.deepEqual(outlined(ops.findIndex(([k, f]) => k === 'arc' && f === '#ffd23f')), ['stroke', '#ffd23f', '#2d3142'], 'coin outline');
assert.deepEqual(outlined(ops.findIndex(([k, f]) => k === 'moveTo' && f === '#7bdff2')), ['stroke', '#7bdff2', '#2d3142'], 'wing outline');
assert.ok(has('fillRect', '#8a5a3c', 0, 250, 800, 50), 'ground');
assert.ok(has('fillRect', '#6e4630', -10, 256, 22, 4), 'stripes scroll with dist');
assert.ok(has('arc', '#f6d5b0', 97, 164, 8, 0, Math.PI * 2), 'head');
assert.ok(has('fillRect', '#2e86ab', 88, 170, 14, 16), 'torso follows y');
paint('dist = 30');
assert.ok(has('fillRect', '#6e4630', -30, 256, 22, 4) && !has('fillRect', '#6e4630', -10, 256, 22, 4), 'stripes moved');
paint('y = GROUND; duck = true');
assert.ok(has('fillRect', '#2e86ab', 84, 230, 22, 12), 'ducked torso');
assert.ok(has('arc', '#f6d5b0', 111, 236, 8, 0, Math.PI * 2), 'ducked head');
c.run('duck = false');

// Double-jump countdown, rounded up, only while it runs
const hud = (code) => { paint(code); return ops.filter(([k]) => k === 'fillText').map(([, , , txt]) => txt); };
assert.ok(hud('reset(); state = "playing"; dbl = 420').includes('Double jump 7s'));
assert.ok(hud('dbl = 1').includes('Double jump 1s'));
assert.ok(!hud('dbl = 0').some(t => String(t).startsWith('Double jump')));

// Keys: Space, ArrowUp, ArrowDown prevented on down and up; others untouched
let prevented = 0;
run('reset()');
for (const code of ['Space', 'ArrowUp', 'ArrowDown']) {
  listeners.keydown({ code, repeat: false, preventDefault: () => prevented++ });
  listeners.keyup({ code, preventDefault: () => prevented++ });
}
listeners.keydown({ code: 'Space', repeat: true, preventDefault: () => prevented++ });
assert.equal(prevented, 7);
run('reset()');
for (const code of ['ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'Enter', 'F5', 'Tab']) {
  listeners.keydown({ code, repeat: false, preventDefault: () => prevented++ });
  listeners.keyup({ code, preventDefault: () => prevented++ });
}
assert.equal(prevented, 7, 'non-game key prevented');
assert.deepEqual([run('state'), run('vy'), run('duck')], ['ready', 0, false], 'non-game key acted');

// #status (aria-live) follows the state; this stub keeps one element per id so the text sticks
const els = {}, docListeners = {}, writes = {};
const ctxStub = new Proxy({}, { get: () => () => {}, set: () => true });
const g = load('../dashrun.html', { document: {
  getElementById: (id) => (els[id] ??= (() => {
    assert.ok(html.includes(`id="${id}"`), `looked up #${id}, not in the markup`);
    let text = '';
    writes[id] = 0;
    return { getContext: () => ctxStub, get textContent() { return text; }, set textContent(v) { text = v; writes[id]++; } };
  })()),
  addEventListener: (type, fn) => { docListeners[type] = fn; },
} });
g.run('render(); render()');
assert.equal(els.status.textContent, 'Ready. Press Space or Up, or tap, to run.');
assert.equal(writes.status, 1, 'live region rewritten every render');
docListeners.keydown({ code: 'Space', repeat: false, preventDefault() {} });
g.run('render(); render()');
assert.equal(els.status.textContent, 'Running.');
assert.equal(writes.status, 2);
g.run('dist = 100; obs = [{ x: 90, y: 210, w: 30, h: 40, flyer: false }]; y = GROUND; vy = 0; tick(); render(); render()');
assert.equal(els.status.textContent, 'Game Over. Score: 4. Best: 4. Press Space or Up, or tap, to run again.');
assert.equal(writes.status, 3);

// Best: read at load, re-read at death, saved only when beaten; try/catch everywhere
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });
const drawn = (x, code) => { x.texts.length = 0; x.run(code); return x.texts; };
const dieWith = (x, s) => x.run(`reset(); state = 'playing'; dist = ${s * 25}; obs = [{ x: 90, y: 210, w: 30, h: 40, flyer: false }]; tick()`);
const store = { 'dashrun-best': '12' };
let bw = load('../dashrun.html', { localStorage: memStorage(store) });
assert.equal(bw.run('best'), 12);
assert.ok(drawn(bw, 'render()').includes('Best: 12'), 'ready screen best');
dieWith(bw, 15);
assert.deepEqual([bw.run('state'), bw.run('best'), store['dashrun-best']], ['over', 15, '15']);
for (const t of ['Score: 15', 'Best: 15']) assert.ok(drawn(bw, 'render()').includes(t), t);
dieWith(bw, 9);
assert.deepEqual([bw.run('best'), store['dashrun-best']], [15, '15']);
bw = load('../dashrun.html', { localStorage: memStorage(store) });
assert.equal(bw.run('best'), 15, 'not read back at load');
store['dashrun-best'] = '20'; // another tab raised it
dieWith(bw, 15);
assert.deepEqual([bw.run('best'), store['dashrun-best']], [20, '20']);
const ro = load('../dashrun.html', { localStorage: { getItem: () => '12', setItem() { throw new Error('QuotaExceededError'); } } });
dieWith(ro, 15);
assert.equal(ro.run('best'), 15);
const js = { 'dashrun-best': '12' };
const jw = load('../dashrun.html', { localStorage: memStorage(js) });
js['dashrun-best'] = 'junk';
dieWith(jw, 9);
assert.equal(jw.run('best'), 12);
assert.deepEqual(Object.keys(store), ['dashrun-best'], 'saved something besides the best');
assert.equal(load('../dashrun.html', { localStorage: { getItem: () => 'junk', setItem() {} } }).run('best'), 0);
const boom = () => { throw new Error('SecurityError'); };
for (const globals of [{ localStorage: { getItem: boom, setItem: boom } }, {}]) {
  const b = load('../dashrun.html', globals);
  assert.equal(b.run('best'), 0);
  dieWith(b, 4);
  assert.deepEqual([b.run('state'), b.run('best')], ['over', 4]);
}

console.log('all dashrun tests passed');
