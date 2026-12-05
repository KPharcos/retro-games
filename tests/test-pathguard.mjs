// Self-check for pathguard.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-pathguard-tower-defense.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../pathguard.html', import.meta.url), 'utf8');

// ---- Page: one bare <script>, canvas 800x480, the controls; no timers, audio, assets, storage or randomness ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['setInterval', 'setTimeout', '<audio', 'Audio(', 'AudioContext', '<img', 'src=', 'href=', '@import', 'url(', 'localStorage', 'Math.random']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.match(html, /<title>Pathguard<\/title>/);
assert.match(html, /<canvas id="board" width="800" height="480" role="img" aria-label="[^"]+"><\/canvas>/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /<div id="hud"><\/div>/);
assert.match(html, /<div id="hint">[^<]*U: upgrade[^<]*N: start wave[^<]*F: 2x speed[^<]*R: new game<\/div>/);
for (const [id, label] of [['t0', 'Bolt 50'], ['t1', 'Cannon 80'], ['t2', 'Frost 60']]) assert.match(html, new RegExp(`<button id="${id}" aria-pressed="false">${label}</button>`));
assert.match(html, /<button id="up" disabled>Upgrade<\/button>/);
assert.match(html, /<button id="sell" disabled>Sell<\/button>/);
assert.match(html, /<button id="wave">Start wave<\/button>/);
assert.match(html, /<button id="speed" aria-pressed="false">2x speed<\/button>/);
assert.match(html, /<button id="new">New game<\/button>/);

// ---- Stubs: one persistent element per id (every id must exist in the markup); the canvas records arcs and fillText strings ----
function makeDoc() {
  const els = {}, listeners = {}, writes = {}, arcs = [], texts = [], focused = { el: null };
  const ctx = new Proxy({}, {
    get: (_, k) => (...a) => { if (k === 'arc') arcs.push(a); else if (k === 'fillText') texts.push(a[0]); },
    set: () => true,
  });
  const node = (id) => {
    let text = '';
    writes[id] = 0;
    const attrs = { 'aria-pressed': html.match(new RegExp(`id="${id}" aria-pressed="(\\w+)"`))?.[1] ?? null };
    return {
      id,
      tagName: id === 'board' ? 'CANVAS' : 'BUTTON',
      disabled: new RegExp(`id="${id}" disabled`).test(html),
      get textContent() { return text; },
      set textContent(v) { text = String(v); writes[id]++; },
      getAttribute: (k) => attrs[k],
      setAttribute: (k, v) => { attrs[k] = String(v); writes[id]++; },
      focus() { focused.el = this; },
      blur() { if (focused.el === this) focused.el = null; },
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 404, height: 244 }), // CSS-shrunk to half size, plus a 2 px border
      clientLeft: 2, clientTop: 2, clientWidth: 400, clientHeight: 240,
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
  return { document, els, listeners, writes, arcs, texts, focused };
}

function game() {
  const d = makeDoc(), frames = [];
  const g = load('../pathguard.html', { document: d.document, requestAnimationFrame: (fn) => frames.push(fn) });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`));
  const key = (code, o = {}) => d.listeners.keydown({ code, repeat: false, preventDefault() {}, ...o });
  const click = (id) => d.listeners.click({ target: d.document.getElementById(id) });
  // centre of tile (c, r) on the half-size canvas: 20 px per tile, inside the 2 px border
  const at = (c, r) => ({ target: d.els.board, button: 0, clientX: 2 + c * 20 + 10, clientY: 2 + r * 20 + 10 });
  const tap = (c, r) => d.listeners.click({ ...at(c, r), detail: 1 }); // a mouse click or touch tap on the board
  const hoverAt = (c, r) => d.listeners.pointermove(at(c, r));
  const status = () => { g.run('render()'); return d.els.status.textContent; };
  return { ...g, ...d, frames, json, key, click, tap, hoverAt, status };
}


// the end message survives picks, Escape, speed and tile clicks; the canvas shows the end band
function endKept(g, re, title) {
  g.run('pick = null');
  g.key('Digit1'); g.click('t1'); g.key('Escape'); g.key('KeyF'); g.click('speed');
  g.tap(5, 5); g.run('pick = null'); g.tap(5, 5);
  if (g.run('towers.length')) { const t = g.json('towers[0]'); g.tap(t.c, t.r); }
  assert.match(g.status(), re);
  g.texts.length = 0;
  g.run('render()');
  assert.ok(g.texts.includes(title), title);
  assert.ok(g.texts.includes('Press R for a new game'));
}

let g = game();
const TICK = g.run('TICK');

// ---- Path: 37 in-grid tiles, 1520 px long, start and end off-grid ----
assert.equal(g.run('PATH.filter(Boolean).length'), 37);
assert.equal(g.run('PATH_LEN'), 1520);
for (const [c, r] of [[0, 2], [4, 2], [4, 8], [9, 8], [9, 3], [14, 3], [14, 9], [19, 9]]) assert.ok(g.run(`PATH[${r * 20 + c}]`), `path ${c},${r}`);
for (const [c, r] of [[0, 0], [5, 2], [10, 7], [15, 8], [19, 10]]) assert.ok(!g.run(`PATH[${r * 20 + c}]`), `not path ${c},${r}`);
const pos = (dist, fly = false) => g.json(`posOf(Object.assign(foe(1, 1, 1, ${fly}), { dist: ${dist} }))`);
assert.deepEqual(pos(0), { x: -20, y: 100 });
assert.deepEqual(pos(200), { x: 180, y: 100 });
assert.deepEqual(pos(300), { x: 180, y: 200 });
assert.deepEqual(pos(1520), { x: 820, y: 380 });
assert.deepEqual(pos(0, true), { x: -20, y: 100 });
assert.deepEqual(pos(g.run('FLY_LEN'), true), { x: 820, y: 380 });

// ---- Load: build state, gold 120, lives 20, wave 0, nothing moves ----
assert.deepEqual(g.json('{ gold, lives, wave, state, fast, n: towers.length + enemies.length }'), { gold: 120, lives: 20, wave: 0, state: 'build', fast: false, n: 0 });
g.run('step(1000)');
assert.equal(g.run('enemies.length + queue.length'), 0);
g.run('render()');
assert.equal(g.els.hud.textContent, 'Gold 120 · Lives 20 · Wave 0/10');
assert.match(g.els.status.textContent, /Pick a tower/);
assert.equal(g.els.up.disabled, true);
assert.equal(g.els.up.textContent, 'Upgrade');
assert.equal(g.els.sell.disabled, true);
assert.equal(g.els.wave.disabled, false);

// ---- Build: Bolt picked, click (0,0) → tower, gold 70; type stays picked ----
g.key('Digit1');
assert.equal(g.run('pick'), 0);
g.run('render()');
assert.equal(g.els.t0.getAttribute('aria-pressed'), 'true');
assert.equal(g.els.t1.getAttribute('aria-pressed'), 'false');
g.tap(0, 0);
assert.deepEqual(g.json('towers'), [{ c: 0, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 }]);
assert.equal(g.run('gold'), 70);
assert.equal(g.run('pick'), 0);
// path tile, occupied tile, gold short: nothing built, status explains
g.tap(0, 2);
assert.equal(g.run('towers.length'), 1);
assert.match(g.status(), /path/);
g.click('t1'); // Cannon, 80 > 70
assert.equal(g.run('pick'), 1);
g.tap(1, 0);
assert.equal(g.run('towers.length'), 1);
assert.match(g.status(), /Not enough gold/);
g.tap(0, 0); // occupied: selects it instead
assert.equal(g.run('towers.length'), 1);
assert.equal(g.run('sel === towers[0]'), true);
assert.match(g.status(), /Bolt selected/);
g.click('t1'); // again: unpick
assert.equal(g.run('pick'), null);
g.run('pick = null; sel = null');
g.tap(5, 5); // no type picked
assert.equal(g.run('towers.length'), 1);
assert.match(g.status(), /Pick a tower first/);

// ---- Upgrade: select Bolt, U → lvl 1, gold −40, range 110; again or gold short: nothing ----
g.tap(0, 0);
g.run('render()');
assert.equal(g.els.up.disabled, false);
assert.equal(g.els.up.textContent, 'Upgrade 40');
assert.equal(g.els.sell.disabled, false);
assert.equal(g.els.sell.textContent, 'Sell +35');
g.key('KeyU');
assert.deepEqual(g.json('{ gold, lvl: towers[0].lvl, spent: towers[0].spent, range: TYPES[0].range[towers[0].lvl] }'), { gold: 30, lvl: 1, spent: 90, range: 110 });
g.run('gold = 100');
g.key('KeyU');
g.click('up');
assert.deepEqual(g.json('{ gold, lvl: towers[0].lvl, spent: towers[0].spent }'), { gold: 100, lvl: 1, spent: 90 }, 'second upgrade: nothing');
g.run('render()');
assert.equal(g.els.up.disabled, true);
assert.equal(g.els.up.textContent, 'Upgraded');
g.run('towers.push({ c: 1, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 }); sel = towers[1]; gold = 39');
g.key('KeyU');
assert.deepEqual(g.json('{ gold, lvl: towers[1].lvl }'), { gold: 39, lvl: 0 });
g.run('render()');
assert.equal(g.els.up.disabled, true, 'gold short: Upgrade disabled');

// Cannon upgrade costs 60, Frost 40: the label shows it before the press
let u = game();
u.run('gold = 200; towers = [{ c: 0, r: 0, t: 1, lvl: 0, cd: 0, spent: 80 }, { c: 1, r: 0, t: 2, lvl: 0, cd: 0, spent: 60 }]; sel = towers[0]');
u.run('render()');
assert.equal(u.els.up.textContent, 'Upgrade 60');
u.key('KeyU');
assert.deepEqual(u.json('{ gold, spent: towers[0].spent, lvl: towers[0].lvl }'), { gold: 140, spent: 140, lvl: 1 });
u.run('sel = towers[1]; render()');
assert.equal(u.els.up.textContent, 'Upgrade 40');
u.key('KeyU');
assert.deepEqual(u.json('{ gold, spent: towers[1].spent, lvl: towers[1].lvl }'), { gold: 100, spent: 100, lvl: 1 });

// ---- Sell: upgraded Bolt (spent 90) → removed, gold +63; nothing selected: ignored ----
g.run('sel = towers[0]; gold = 30');
g.key('KeyS');
assert.deepEqual(g.json('{ gold, n: towers.length, sel }'), { gold: 93, n: 1, sel: null });
g.key('KeyS');
assert.deepEqual(g.json('{ gold, n: towers.length }'), { gold: 93, n: 1 });
// Escape clears pick and selection
g.run('pick = 2; sel = towers[0]');
g.key('Escape');
assert.deepEqual(g.json('{ pick, sel }'), { pick: null, sel: null });
// the board builds on a primary click, not on a press: a press alone (the start of a pan or pinch) and a button-2 click do nothing
g.run('pick = 0');
const untouched = g.json('{ towers, gold, sel }');
g.listeners.pointerdown?.({ target: g.els.board, button: 0, clientX: 30, clientY: 30 }); // tile (1,1) is free and Bolt affordable
g.listeners.click({ target: g.els.board, button: 2, detail: 1, clientX: 30, clientY: 30 });
g.listeners.click({ target: g.document.getElementById('sell'), button: 0, detail: 1, clientX: 30, clientY: 30 }); // over a button: no build
assert.deepEqual(g.json('{ towers, gold, sel }'), untouched);
g.listeners.click({ target: g.els.board, button: 0, detail: 1, clientX: 30, clientY: 30 });
assert.deepEqual(g.json('{ last: towers.at(-1), gold }'), { last: { c: 1, r: 1, t: 0, lvl: 0, cd: 0, spent: 50 }, gold: untouched.gold - 50 });
g.run('pick = null');
// the pointer maps from the content box, inside the 2 px border: 22.5 is just inside tile 1, 21.5 still tile 0
g = game();
g.run('pick = 0');
g.listeners.click({ target: g.els.board, button: 0, detail: 1, clientX: 22.5, clientY: 22.5 });
assert.deepEqual(g.json('{ hover, last: towers.at(-1) }'), { hover: { c: 1, r: 1 }, last: { c: 1, r: 1, t: 0, lvl: 0, cd: 0, spent: 50 } });
g.listeners.click({ target: g.els.board, button: 0, detail: 1, clientX: 21.5, clientY: 21.5 });
assert.deepEqual(g.json('{ hover, last: towers.at(-1) }'), { hover: { c: 0, r: 0 }, last: { c: 0, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 } });

// ---- Wave start: build, wave 2, N → wave 3, 10 enemies 45 ticks apart, indices 2/5/8 fly ----
g = game();
g.run('wave = 2');
g.key('KeyN');
assert.deepEqual(g.json('{ wave, state, n: queue.length }'), { wave: 3, state: 'wave', n: 10 });
let cd = game();
cd.run('towers = [{ c: 0, r: 0, t: 1, lvl: 0, cd: 40, spent: 80 }]');
cd.key('KeyN');
assert.equal(cd.run('towers[0].cd'), 0, 'cooldowns reset at wave start');
assert.deepEqual(g.json('queue.map(q => q.at)'), [0, 45, 90, 135, 180, 225, 270, 315, 360, 405]);
assert.deepEqual(g.json('queue.map((q, i) => q.e.fly ? i : -1).filter(i => i >= 0)'), [2, 5, 8]);
assert.deepEqual(g.json('queue.map(q => [q.e.hp, q.e.speed, q.e.gold])').slice(0, 3), [[31, 1.2, 6], [31, 1.2, 6], [19, 1.5, 6]]);
g.run('render()');
assert.equal(g.els.wave.disabled, true);
g.run('tick()');
assert.equal(g.run('enemies.length'), 1);
assert.equal(g.run('enemies[0].dist'), 1.2);
for (let i = 0; i < 44; i++) g.run('tick()');
assert.equal(g.run('enemies.length'), 1);
g.run('tick()');
assert.equal(g.run('enemies.length'), 2);
g.key('KeyN'); // during a wave: ignored
g.click('wave');
assert.deepEqual(g.json('{ wave, n: queue.length }'), { wave: 3, n: 8 });
// a flyer goes straight across
for (let i = 0; i < 46; i++) g.run('tick()');
assert.deepEqual(g.json('enemies.map(e => e.fly)'), [false, false, true]);
assert.equal(g.run('enemies[2].dist'), 3); // spawned at waveT 90, two ticks of 1.5
assert.ok(Math.abs(g.json('posOf(enemies[2])').y - (100 + 3 * 280 / g.run('FLY_LEN'))) < 1e-9);
// wave 1 and 2 have no flyers
g = game();
g.key('KeyN');
assert.equal(g.json('queue.filter(q => q.e.fly).length'), 0);
assert.equal(g.run('queue.length'), 6);

// ---- Targeting: highest progress in range; out of range: no shot, cooldown stays 0 ----
g = game();
// Bolt at (10,7), centre (420,300); ground at 0.4 → (348,340), flyer at 0.6 → (484,268), both within 100
g.run('towers = [{ c: 10, r: 7, t: 0, lvl: 0, cd: 0, spent: 50 }]');
g.run('enemies = [Object.assign(foe(50, 1.2, 5, false), { dist: 608 }), Object.assign(foe(50, 1.5, 5, true), { dist: 0.6 * FLY_LEN })]');
g.run('fire(towers[0])');
assert.deepEqual(g.json('enemies.map(e => e.hp)'), [50, 44]);
assert.equal(g.run('towers[0].cd'), 15);
assert.equal(g.run('fx.length'), 1);
// cooldown: fires again 15 ticks later
for (let i = 0; i < 14; i++) g.run('fire(towers[0])');
assert.deepEqual(g.json('enemies.map(e => e.hp)'), [50, 44]);
g.run('fire(towers[0])');
assert.deepEqual(g.json('enemies.map(e => e.hp)'), [50, 38]);
g.run('towers[0].cd = 0; enemies = [Object.assign(foe(50, 1.2, 5, false), { dist: 100 })]'); // (80,100): far away
g.run('fire(towers[0])');
assert.deepEqual(g.json('{ hp: enemies[0].hp, cd: towers[0].cd }'), { hp: 50, cd: 0 });

// upgraded Bolt hits for 11
g.run('towers = [{ c: 10, r: 7, t: 0, lvl: 1, cd: 0, spent: 90 }]; enemies = [Object.assign(foe(50, 1.2, 5, false), { dist: 608 })]');
g.run('fire(towers[0])');
assert.equal(g.run('enemies[0].hp'), 39);

// ---- Splash: Cannon at (2,4) centre (100,180); target (100,100), one 40 px away, one 50 px away ----
g.run('towers = [{ c: 2, r: 4, t: 1, lvl: 0, cd: 0, spent: 80 }]');
g.run('enemies = [120, 80, 70].map(d => Object.assign(foe(100, 1.2, 5, false), { dist: d }))');
g.run('fire(towers[0])');
assert.deepEqual(g.json('enemies.map(e => e.hp)'), [75, 75, 100]);
g.run('towers[0].lvl = 1; towers[0].cd = 0');
g.run('fire(towers[0])'); // splash 55 now reaches the 50 px one
assert.deepEqual(g.json('enemies.map(e => e.hp)'), [30, 30, 55]);

// ---- Slow: Frost hit → ×0.5 for 90 ticks, then normal; stronger factor kept while it lasts ----
g = game();
g.run('towers = [{ c: 2, r: 4, t: 2, lvl: 0, cd: 0, spent: 60 }]');
g.run('enemies = [Object.assign(foe(100, 1.2, 5, false), { dist: 120 })]');
g.run('fire(towers[0])');
assert.deepEqual(g.json('{ hp: enemies[0].hp, slowT: enemies[0].slowT, slowF: enemies[0].slowF }'), { hp: 98, slowT: 90, slowF: 0.5 });
g.run('towers = []; state = "wave"; queue = [{ at: 1e9, e: foe(1, 1, 1, false) }]');
for (let i = 0; i < 90; i++) g.run('tick()');
assert.ok(Math.abs(g.run('enemies[0].dist') - (120 + 90 * 0.6)) < 1e-9);
assert.equal(g.run('enemies[0].slowT'), 0);
g.run('tick()');
assert.ok(Math.abs(g.run('enemies[0].dist') - (120 + 90 * 0.6 + 1.2)) < 1e-9);
g.run('enemies[0].dist = 120; towers = [{ c: 2, r: 4, t: 2, lvl: 1, cd: 0, spent: 100 }, { c: 3, r: 4, t: 2, lvl: 0, cd: 0, spent: 60 }]');
g.run('fire(towers[0]); fire(towers[1])'); // (3,4) centre (140,180) is 89.4 px from (100,100)
assert.deepEqual(g.json('[enemies[0].slowT, enemies[0].slowF]'), [90, 0.35]);
g.run('enemies[0].slowT = 0; towers[1].cd = 0; fire(towers[1])'); // expired: the weaker factor applies
assert.deepEqual(g.json('[enemies[0].slowT, enemies[0].slowF]'), [90, 0.5]);
// upgraded Frost at (16,3), centre (660,140): range 110 reaches (555,140) at 105 px, not (545,140) at 115 px
for (const [dist, slowT] of [[1015, 90], [1005, 0]]) {
  g.run(`towers = [{ c: 16, r: 3, t: 2, lvl: 1, cd: 0, spent: 100 }]; enemies = [Object.assign(foe(100, 1.2, 5, false), { dist: ${dist} })]`);
  g.run('fire(towers[0])');
  assert.equal(g.run('enemies[0].slowT'), slowT, `dist ${dist}`);
}

// ---- Cadence: with a target kept in range (speed 0), Cannon fires every 60 ticks, Frost every 30 ----
for (const [t, every, dmg] of [[1, 60, 25], [2, 30, 2]]) {
  const f = game();
  f.run(`state = "wave"; queue = [{ at: 1e9, e: foe(1, 1, 1, false) }]; towers = [{ c: 2, r: 4, t: ${t}, lvl: 0, cd: 0, spent: 80 }]`);
  f.run('enemies = [Object.assign(foe(1000, 0, 5, false), { dist: 120 })]');
  f.run('tick()');
  assert.equal(f.run('enemies[0].hp'), 1000 - dmg, `type ${t}: tick 1`);
  for (let i = 1; i < every; i++) f.run('tick()');
  assert.equal(f.run('enemies[0].hp'), 1000 - dmg, `type ${t}: no shot through tick ${every}`);
  f.run('tick()');
  assert.equal(f.run('enemies[0].hp'), 1000 - 2 * dmg, `type ${t}: tick ${every + 1}`);
}

// ---- Shot effect: drawn from its tick, gone after the 6th tick after it ----
g = game();
g.run('state = "wave"; queue = [{ at: 1e9, e: foe(1, 1, 1, false) }]; towers = [{ c: 10, r: 7, t: 0, lvl: 0, cd: 0, spent: 50 }]');
g.run('enemies = [Object.assign(foe(500, 0, 5, false), { dist: 608 })]');
g.run('tick()');
assert.equal(g.run('fx.length'), 1);
for (let i = 0; i < 5; i++) g.run('tick()');
assert.equal(g.run('fx.length'), 1, 'still there after 5 ticks');
g.run('tick()');
assert.equal(g.run('fx.length'), 0, 'gone after the 6th');

// ---- Kill / leak: gold +(3 + n) / lives −1; lives 0 → lost ----
g = game();
g.run('wave = 4; state = "wave"; queue = [{ at: 1e9, e: foe(1, 1, 1, false) }]; gold = 0');
g.run('towers = [{ c: 2, r: 4, t: 0, lvl: 0, cd: 0, spent: 50 }]');
g.run('enemies = [Object.assign(foe(5, 1.2, 3 + wave, false), { dist: 120 })]');
g.run('tick()');
assert.deepEqual(g.json('{ gold, n: enemies.length }'), { gold: 7, n: 0 });
// two towers that could both hit a 5 hp enemy: the kill pays once (Bolt + Bolt, then Cannon splash + Bolt)
for (const first of [0, 1]) {
  g.run(`gold = 0; towers = [{ c: 2, r: 4, t: ${first}, lvl: 0, cd: 0, spent: 50 }, { c: 3, r: 4, t: 0, lvl: 0, cd: 0, spent: 50 }]`);
  g.run('enemies = [Object.assign(foe(5, 1.2, 7, false), { dist: 120 })]');
  g.run('tick()');
  assert.deepEqual(g.json('{ gold, n: enemies.length }'), { gold: 7, n: 0 }, `kill pays once, type ${first}`);
}
// Bolt (2,4) kills A (the furthest along), then Cannon (3,4) targets B with A, now dead, 20 px away inside its splash
g.run('gold = 0; towers = [{ c: 2, r: 4, t: 0, lvl: 0, cd: 0, spent: 50 }, { c: 3, r: 4, t: 1, lvl: 0, cd: 0, spent: 80 }]');
g.run('enemies = [Object.assign(foe(5, 1.2, 3 + wave, false), { dist: 140 }), Object.assign(foe(100, 1.2, 3 + wave, false), { dist: 120 })]');
g.run('tick()');
assert.deepEqual(g.json('{ gold, hp: enemies.map(e => e.hp) }'), { gold: g.run('3 + wave'), hp: [75] }, 'splash skips the dead');
g.run('towers = []; enemies = [Object.assign(foe(5, 1.2, 7, false), { dist: 1519 })]');
g.run('tick()');
assert.deepEqual(g.json('{ lives, n: enemies.length, state }'), { lives: 19, n: 0, state: 'wave' });
g.run('enemies = [Object.assign(foe(5, 1.5, 7, true), { dist: FLY_LEN - 1 })]');
g.run('tick()');
assert.equal(g.run('lives'), 18, 'flyer leak');
g.run('lives = 1; enemies = [1519, 1519, 100].map(d => Object.assign(foe(5, 1.2, 7, false), { dist: d }))');
g.run('step(TICK * 3)');
assert.deepEqual(g.json('{ lives, state }'), { lives: 0, state: 'lost' });
assert.match(g.status(), /broke.*R for a new game/);
const frozen = g.json('enemies');
g.run('step(1000)');
assert.deepEqual(g.json('enemies'), frozen, 'lost stops at once');
// two leaks in one tick cost two lives; a tower in range of the route end doesn't shoot an enemy leaking this tick
let k = game();
k.run('state = "wave"; queue = [{ at: 1e9, e: foe(1, 1, 1, false) }]; enemies = [1519.5, 1519.5].map(d => Object.assign(foe(5, 1.2, 7, false), { dist: d }))');
k.run('tick()');
assert.equal(k.run('lives'), 18);
k.run('towers = [{ c: 19, r: 10, t: 0, lvl: 0, cd: 0, spent: 50 }]; enemies = [Object.assign(foe(5, 1.2, 7, false), { dist: 1519.5 })]'); // (780,420) is 56 px from (819.5,380)
k.run('tick()');
assert.deepEqual(k.json('{ gold, lives, fx: fx.length }'), { gold: 120, lives: 17, fx: 0 });
// the last life lost on the wave's last enemy: lost, not build (wave 4) or won (wave 10)
for (const w of [4, 10]) {
  const l = game();
  l.run(`wave = ${w}; state = "wave"; queue = []; lives = 1; enemies = [Object.assign(foe(5, 1.2, 7, false), { dist: 1519.5 })]`);
  l.run('tick()');
  assert.equal(l.run('state'), 'lost', `wave ${w}`);
  assert.match(l.status(), /broke/);
}
// no build, upgrade or sell once lost
g.run('gold = 999; pick = 0; towers = [{ c: 0, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 }]');
g.tap(1, 0);
g.run('sel = towers[0]');
g.key('KeyU');
g.key('KeyS');
assert.deepEqual(g.json('{ gold, n: towers.length, lvl: towers[0].lvl }'), { gold: 999, n: 1, lvl: 0 });
assert.match(g.status(), /broke/);
g.run('render()');
assert.equal(g.els.sell.disabled, true);
assert.equal(g.els.up.disabled, true);
endKept(g, /broke/, 'The line broke');
// a cleared wave before 10 → build
g = game();
g.key('KeyN');
g.run('queue = []; enemies = []; tick()');
assert.equal(g.run('state'), 'build');
assert.match(g.status(), /Wave 1 cleared/);

// ---- Boss: wave 10 → 24 enemies then the boss 90 ticks after the last; clearing all → won ----
g = game();
g.run('wave = 9');
g.key('KeyN');
assert.equal(g.run('queue.length'), 25);
assert.deepEqual(g.json('queue[24]'), { at: 23 * 45 + 90, e: { dist: 0, len: 1520, fly: false, hp: 2000, max: 2000, speed: 0.6, slowT: 0, slowF: 1, gold: 100 } });
assert.equal(g.json('queue[0].e.hp'), Math.round(20 * 1.25 ** 9));
assert.match(g.status(), /boss/);
g.run('queue = [queue[24]]; queue[0].at = 0; tick()');
assert.deepEqual(g.json('{ n: enemies.length, hp: enemies[0].hp, state }'), { n: 1, hp: 2000, state: 'wave' });
g.run('enemies[0].dist = 1519.5; tick()');
assert.deepEqual(g.json('{ lives, state }'), { lives: 19, state: 'won' });
assert.match(g.status(), /held all 10 waves/);
g.run('render()');
assert.equal(g.els.wave.disabled, true);
endKept(g, /held all 10 waves/, 'The path held!');
g.key('KeyR');
assert.deepEqual(g.json('{ gold, lives, wave, state, fast, n: towers.length + enemies.length }'), { gold: 120, lives: 20, wave: 0, state: 'build', fast: false, n: 0 });

// ---- Speed: 2x on, one TICK of dt → two ticks; #speed aria-pressed ----
g = game();
g.key('KeyN');
g.key('KeyF');
assert.equal(g.run('fast'), true);
g.run('render()');
assert.equal(g.els.speed.getAttribute('aria-pressed'), 'true');
g.run('step(TICK)');
assert.equal(g.run('waveT'), 2);
g.click('speed');
g.run('step(TICK)');
assert.equal(g.run('waveT'), 3);
g.click('new'); // restart at any time
assert.deepEqual(g.json('{ wave, state, fast }'), { wave: 0, state: 'build', fast: false });

// ---- Hover: a tower's range, a ghost range for a picked type on a buildable tile; keyboard cursor ----
g = game();
g.run('towers = [{ c: 0, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 }]');
const ringAt = (x, y, r) => g.arcs.some(a => a[0] === x && a[1] === y && a[2] === r);
g.hoverAt(0, 0);
g.arcs.length = 0;
g.run('render()');
assert.ok(ringAt(20, 20, 100), 'tower range on hover');
g.hoverAt(5, 0);
g.arcs.length = 0;
g.run('render()');
assert.ok(!g.arcs.some(a => a[2] >= 90), 'no ghost without a pick');
g.key('Digit2');
g.arcs.length = 0;
g.run('render()');
assert.ok(ringAt(220, 20, 110), 'ghost range for Cannon');
g.hoverAt(0, 2); // path tile
g.arcs.length = 0;
g.run('render()');
assert.ok(!g.arcs.some(a => a[2] >= 90), 'no ghost on the path');
g.hoverAt(3, 3);
assert.deepEqual(g.json('hover'), { c: 3, r: 3 });
g.listeners.pointermove({ target: g.document.getElementById('new'), clientX: 0, clientY: 0 });
assert.equal(g.run('hover'), null);
// arrows move the cursor (clamped); Enter / Space act on it like a click; a focused button keeps Enter / Space
g.key('ArrowRight');
assert.deepEqual(g.json('hover'), { c: 0, r: 0 });
g.key('ArrowLeft');
g.key('ArrowUp');
assert.deepEqual(g.json('hover'), { c: 0, r: 0 });
g.key('ArrowDown', { repeat: true });
g.key('ArrowRight');
assert.deepEqual(g.json('hover'), { c: 1, r: 1 });
g.key('Enter');
assert.deepEqual(g.json('towers.at(-1)'), { c: 1, r: 1, t: 1, lvl: 0, cd: 0, spent: 80 });
assert.equal(g.run('gold'), 40);
g.key('ArrowLeft');
g.key('ArrowUp');
g.key('Space', { target: g.els.t0 });
assert.equal(g.run('towers.length'), 2, 'Space on a focused button is left to the button');
g.key('Space');
assert.equal(g.run('sel === towers[0]'), true);
g.key('KeyU', { ctrlKey: true });
assert.equal(g.run('towers[0].lvl'), 0, 'chords ignored');

// selected tower's range; shot lines and rings hidden once over
g = game();
g.run('towers = [{ c: 10, r: 7, t: 1, lvl: 1, cd: 0, spent: 140 }]; sel = towers[0]');
g.arcs.length = 0;
g.run('render()');
assert.ok(ringAt(420, 300, 120), 'selected range');
g.run('sel = null; state = "wave"; fx = [{ x1: 420, y1: 300, x2: 300, y2: 300, r: 45, k: 1, t: 6 }]');
g.arcs.length = 0;
g.run('render()');
assert.ok(ringAt(300, 300, 45), 'splash ring in play');
g.run('state = "lost"');
g.arcs.length = 0;
g.run('render()');
assert.ok(!g.arcs.some(a => a[2] === 45), 'no splash ring once over');
g.run('state = "wave"; fx = []; pick = 1; hover = { c: 5, r: 0 }');
g.arcs.length = 0;
g.run('render()');
assert.ok(ringAt(220, 20, 110), 'ghost in play');
g.run('state = "lost"; sel = towers[0]');
g.arcs.length = 0;
g.run('render()');
assert.ok(!ringAt(220, 20, 110), 'no ghost once over');
assert.ok(ringAt(420, 300, 120), 'selected range kept once over');

// ---- Wiring: the buttons, keys and numpad; build, upgrade and sell mid-wave; clamps ----
g = game();
g.run('towers = [{ c: 0, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 }]; sel = towers[0]; gold = 100');
g.click('up');
assert.deepEqual(g.json('{ gold, lvl: towers[0].lvl }'), { gold: 60, lvl: 1 });
g.click('sell');
assert.deepEqual(g.json('{ gold, n: towers.length }'), { gold: 123, n: 0 });
g.click('t2');
assert.equal(g.run('pick'), 2);
g.tap(0, 0);
assert.deepEqual(g.json('towers.at(-1)'), { c: 0, r: 0, t: 2, lvl: 0, cd: 0, spent: 60 });
g.key('Escape');
g.key('Digit3');
assert.equal(g.run('pick'), 2);
g.tap(1, 0);
assert.deepEqual(g.json('{ last: towers.at(-1), gold }'), { last: { c: 1, r: 0, t: 2, lvl: 0, cd: 0, spent: 60 }, gold: 3 });
g = game();
g.key('Numpad1');
assert.equal(g.run('pick'), 0);
g.key('ArrowDown'); g.key('ArrowRight'); // cursor appears at 0,0, then 1,0
g.key('NumpadEnter');
assert.deepEqual(g.json('towers'), [{ c: 1, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 }]);
g.key('KeyN');
assert.equal(g.run('state'), 'wave');
g.run('gold = 500');
g.tap(2, 0);
assert.equal(g.run('towers.length'), 2, 'build mid-wave');
g.tap(1, 0);
g.key('KeyU');
assert.deepEqual(g.json('{ lvl: towers[0].lvl, gold }'), { lvl: 1, gold: 410 });
g.key('KeyS');
assert.deepEqual(g.json('{ n: towers.length, gold }'), { n: 1, gold: 473 });
g.run('hover = { c: 18, r: 10 }');
for (let i = 0; i < 2; i++) { g.key('ArrowRight'); g.key('ArrowDown'); }
assert.deepEqual(g.json('hover'), { c: 19, r: 11 });
g.listeners.pointermove({ target: g.els.board, clientX: 450, clientY: 100 });
assert.equal(g.json('hover').c, 19);
g.listeners.pointermove({ target: g.els.board, clientX: -5, clientY: 100 });
assert.equal(g.json('hover').c, 0);

// ---- Held keys: repeats of F, 1, R, N, Enter and Space do nothing; the first press works ----
g = game();
g.run('pick = 1; hover = { c: 5, r: 5 }; gold = 500');
const held = 'JSON.stringify({ fast, pick, gold, wave, state, towers })';
const quiet = g.run(held);
for (const code of ['KeyF', 'Digit1', 'KeyR', 'KeyN', 'Enter', 'Space']) g.key(code, { repeat: true });
assert.equal(g.run(held), quiet);
g.key('Enter');
assert.deepEqual(g.json('{ n: towers.length, gold }'), { n: 1, gold: 420 });
g.key('KeyF');
g.key('Digit1');
g.key('KeyN');
assert.deepEqual(g.json('{ fast, pick, state }'), { fast: true, pick: 0, state: 'wave' });
g.key('KeyR');
assert.deepEqual(g.json('{ gold, state, n: towers.length, hover }'), { gold: 120, state: 'build', n: 0, hover: { c: 5, r: 5 } });

// ---- Buttons: disabling the focused one blurs it, so Space / Enter go to the tile cursor ----
g = game();
g.focused.el = g.document.getElementById('wave');
g.click('wave');
g.run('render()');
assert.equal(g.els.wave.disabled, true);
assert.equal(g.focused.el, null);

// a mouse or touch click (detail 1) blurs the button, so Enter goes to the tile cursor; a keyboard click (detail 0) keeps focus
g = game();
const t0 = g.document.getElementById('t0');
g.focused.el = t0; // browsers focus a button on mousedown
g.listeners.click({ target: t0, detail: 1 });
assert.equal(g.run('pick'), 0);
assert.equal(g.focused.el, null);
g.run('hover = { c: 0, r: 0 }');
g.key('Enter', { target: { tagName: 'BODY' } });
assert.deepEqual(g.json('towers'), [{ c: 0, r: 0, t: 0, lvl: 0, cd: 0, spent: 50 }]);
g.focused.el = t0;
g.listeners.click({ target: t0, detail: 0 });
assert.equal(g.run('pick'), null);
assert.equal(g.focused.el, t0);

// ---- render() is read-only and writes the DOM only on change ----
g = game();
g.run('towers = [{ c: 10, r: 7, t: 1, lvl: 0, cd: 0, spent: 80 }]; sel = towers[0]; pick = 0');
g.key('KeyN');
for (let i = 0; i < 100; i++) g.run('tick()');
g.hoverAt(10, 7);
const snap = 'JSON.stringify({ gold, lives, wave, state, fast, towers, enemies, queue, fx, pick, acc, waveT, note, hover })';
const before = g.run(snap);
g.run('render()');
const counts = JSON.stringify(g.writes);
g.run('render()');
assert.equal(g.run(snap), before);
assert.equal(JSON.stringify(g.writes), counts, 'second render writes nothing');

// ---- Loop: dt capped at 100 ms; frame re-queues itself ----
g = game();
g.key('KeyN');
assert.equal(g.frames.length, 1);
g.run('frame(0)');
assert.equal(g.run('waveT'), 0, 'first frame only renders');
g.run('frame(10000)');
let a = 100, n = 0;
while (a >= TICK) { a -= TICK; n++; }
assert.equal(g.run('waveT'), n);
assert.equal(g.frames.length, 3);

console.log('pathguard: all tests passed');
