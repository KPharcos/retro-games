// Self-check for skyguard.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-skyguard-missile-defense.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../skyguard.html', import.meta.url), 'utf8');
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

// ---- Page: one bare <script>, canvas 800x600, the controls; no timers, audio, assets or emoji ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['setInterval', 'setTimeout', '<audio', 'Audio(', 'AudioContext', '<img', 'src=', 'href=', '@import', 'url(']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.match(html, /<title>Skyguard<\/title>/);
assert.match(html, /<canvas id="board" width="800" height="600" role="img" aria-label="[^"]+"><\/canvas>/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /<div id="hint">[^<]*Click or tap: fire[^<]*Arrows \/ WASD: aim[^<]*Space: fire[^<]*<\/div>/);
assert.match(html, /#game-container \{ width: min\(804px, 96vw, max\(280px, calc\(\(100vh - 146px\) \* 4 \/ 3\)\)\); width: min\(804px, 96vw, max\(280px, calc\(\(100dvh - 146px\) \* 4 \/ 3\)\)\); container-type: inline-size;/);
assert.match(html, /\n        canvas \{[^}]*touch-action: none;[^}]*\}/); // in the canvas rule: a pan on the board must not scroll the page
assert.match(html, /#status \{ min-height: 40px; line-height: 20px;[^\n]*\n\s*@container \(max-width: 520px\) \{ #status \{ min-height: 80px; \} \}/); // after the base rule, or it loses to it

// ---- Stubs: seeded Math.random, one element per id, a recording ctx, a canvas shrunk to half size inside a 2 px border ----
function rng(a) { // mulberry32
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });

function game({ seed = 1, store = {}, ...globals } = {}) {
  const els = {}, listeners = {}, style = {}, fns = {}, rand = rng(seed);
  let calls = [], randoms = 0;
  const ctx = new Proxy({}, {
    get: (_, k) => (k in style ? style[k] : (fns[k] ??= (...a) => {
      calls.push({ k, a, fill: style.fillStyle, font: style.font, align: style.textAlign });
      return { addColorStop() {} }; // the gradient
    })),
    set: (_, k, v) => { style[k] = v; return true; },
  });
  const document = {
    getElementById: (id) => {
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      let text = '';
      return (els[id] ??= {
        writes: 0, get textContent() { return text; }, set textContent(v) { text = v; this.writes++; }, getContext: () => ctx,
        getBoundingClientRect: () => ({ left: 10, top: 20, width: 404, height: 304 }),
        clientLeft: 2, clientTop: 2, clientWidth: 400, clientHeight: 300,
      });
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const g = load('../skyguard.html', {
    Math: Object.assign(Object.create(Math), { random: () => { randoms++; return rand(); } }), document, localStorage: memStorage(store), ...globals,
  });
  const { run } = g;
  const json = (expr) => JSON.parse(run(`JSON.stringify(${expr})`)); // arrays cross the vm boundary badly
  const tap = (x, y, more) => listeners.pointerdown({ target: els.board, button: 0, clientX: x / 2 + 12, clientY: y / 2 + 22, ...more });
  const key = (code, more) => { let p = 0; listeners.keydown({ code, repeat: false, preventDefault: () => p++, ...more }); return p; };
  const up = (code) => listeners.keyup({ code });
  const adv = (n) => run(`for (let i = 0; i < ${n}; i++) step(TICK)`);
  const draw = () => { calls = []; run('render()'); return calls; };
  const texts = () => draw().filter((c) => c.k === 'fillText').map((c) => c.a[0]);
  const status = () => { run('render()'); return els.status.textContent; };
  // a missile 'above' px over the ground, falling straight onto its target at 60 px/s
  const drop = (target, above) => run(`missiles.push(missile(${target}.x, GROUND - ${above}, ${target}, 60, [[${target}.x, 0]]))`);
  const still = (x, y) => run(`missiles.push({ ...missile(${x}, ${y}, cities[0], 60, [[${x}, 0]]), vx: 0, vy: 0 })`);
  return { run, json, tap, key, up, adv, draw, texts, status, drop, still, els, randoms: () => randoms };
}
// In play, wave 1, with nothing falling and the wave unable to end
function calm(opts) {
  const t = game(opts);
  t.key('Space');
  t.adv(1);
  t.run('spawnTimer = 1e9');
  return t;
}

// Every canvas text inside the canvas and clear of the others (0.62 em per character is wider than bold Arial's average)
function checkTexts(calls, where) {
  const boxes = calls.filter((c) => c.k === 'fillText' && c.a[0]).map(({ a: [s, x, y], font, align }) => {
    const size = Number(/(\d+)px/.exec(font)[1]), w = s.length * size * 0.62;
    const l = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    return { s, l, r: l + w, t: y - size * 0.75, b: y + size * 0.22 };
  });
  boxes.forEach((p, i) => {
    assert.ok(p.l >= 0 && p.r <= 800 && p.t >= 0 && p.b <= 600, `${where}: "${p.s}" leaves the canvas`);
    for (const q of boxes.slice(i + 1)) assert.ok(p.r <= q.l || q.r <= p.l || p.b <= q.t || q.b <= p.t, `${where}: "${p.s}" overlaps "${q.s}"`);
  });
}

// Defect 8: every row of the centre panel is centred by textAlign, not by a guessed offset
function checkPanel(t, rows) {
  const calls = t.draw().filter((c) => c.k === 'fillText');
  for (const row of rows) {
    const c = calls.find((o) => o.a[0] === row);
    assert.ok(c, `${row} not drawn`);
    assert.deepEqual([c.align, c.a[1]], ['center', 400], row);
  }
}

{ // Start: six cities, three bases x 10 at slots 2, 4, 6; only Space or a primary click on the canvas starts, and that click fires nothing
  const t = game({ store: { 'skyguard-best': '70' } });
  assert.deepEqual(t.json('[state, cities.map(c => c.x), bases.map(b => [b.name, b.x, b.ammo])]'),
    ['ready', [60, 145, 315, 485, 655, 740], [['West', 230, 10], ['Mid', 400, 10], ['East', 570, 10]]]);
  assert.equal(t.status(), 'Ready. Best: 70. Press Space or click to start.');
  checkPanel(t, ['Skyguard', 'Shoot down the missiles before they hit your cities', 'Best: 70', 'Press Space or click to start']);
  checkTexts(t.draw(), 'ready');
  const { writes } = t.els.status;
  t.draw();
  assert.equal(t.els.status.writes, writes, 'an unchanged status was rewritten');
  for (const code of ['Enter', 'ArrowLeft', 'KeyA', 'KeyR']) { t.key(code); t.up(code); }
  t.key('Space', { repeat: true });
  t.key('Space', { ctrlKey: true });
  t.tap(400, 300, { button: 2 });
  t.tap(400, 300, { target: {} });
  t.adv(100);
  assert.equal(t.run('state'), 'ready', 'started by something else');
  t.tap(400, 300);
  t.adv(1);
  assert.deepEqual(t.json('[state, wave, shots.length, bases.map(b => b.ammo), spawnLeft]'), ['play', 1, 0, [10, 10, 10], 8]);
  assert.equal(t.status(), 'Wave 1. 8 missiles incoming.');
  t.adv(60);
  assert.ok(t.run('missiles.length > 0 && missiles.every(m => m.path[0][1] === 0 && m.vy > 0)'), 'missiles fall from the top edge');
}

{ // Targets: every standing city and base is drawn; a fallen city or a base knocked out never is
  const t = calm();
  const seen = () => t.json('(() => { missiles = []; for (let i = 0; i < 400; i++) spawnMissile(); const all = [...cities, ...bases]; const n = all.map(() => 0); for (const m of missiles) n[all.indexOf(m.target)]++; missiles = []; return n; })()');
  assert.ok(seen().every((n) => n > 20 && n < 80), 'not uniform over the nine targets');
  t.run('cities[1].alive = false; bases[2].alive = false');
  assert.deepEqual(seen().map((n) => n > 0), [true, false, true, true, true, true, true, true, false]);
  // each one flies straight at its target
  t.run('spawnMissile()');
  near(t.run('missiles[0].x + missiles[0].vx * ROOF_Y / missiles[0].vy'), t.run('missiles[0].target.x'), 'heading');
}

{ // Fire: the nearest base with ammo, then the next nearest; all empty fires nothing and says so
  const t = calm();
  t.tap(300, 300);
  assert.deepEqual(t.json('[shots.length, shots[0].tx, shots[0].ty, shots[0].sx, bases.map(b => b.ammo)]'), [1, 300, 300, 230, [9, 10, 10]]);
  assert.ok(t.draw().some((c) => c.k === 'moveTo' && c.a[0] === 295 && c.a[1] === 295), 'no target marker');
  t.adv(20);
  near(t.run('Math.hypot(shots[0].x - 230, shots[0].y - MUZZLE_Y)'), 160, '480 px/s');
  const [sx, sy] = t.json('[shots[0].x, shots[0].y]'), inFlight = t.draw();
  const seq = (i, n) => JSON.stringify(inFlight.slice(i, i + n).map((c) => [c.k, ...c.a.slice(0, 2)]));
  assert.ok(inFlight.some((_, i) => seq(i, 3) === JSON.stringify([['moveTo', 230, t.run('MUZZLE_Y')], ['lineTo', sx, sy], ['stroke']])), 'no trail from the muzzle');
  assert.ok(inFlight.some((_, i) => seq(i, 2) === JSON.stringify([['arc', sx, sy], ['fill']])), 'no head');
  t.run('bases[0].ammo = 0');
  t.tap(100, 300);
  assert.deepEqual(t.json('bases.map(b => b.ammo)'), [0, 9, 10], 'not the next nearest');
  // Defect 5: a shot is not announced
  t.adv(1);
  assert.equal(t.status(), 'Wave 1. 8 missiles incoming.', 'a shot changed the status');
  t.run('bases[1].ammo = 0; bases[2].ammo = 0; shots = []');
  t.tap(400, 300);
  t.adv(1);
  assert.equal(t.run('shots.length'), 0);
  assert.equal(t.status(), 'Wave 1. 8 missiles incoming. All bases empty.');
  t.drop('cities[0]', 19);
  t.adv(3);
  assert.equal(t.status(), 'City lost. 5 cities left.');
  for (let i = 0; i < 3; i++) { // an empty click keeps the loss; more of them change nothing
    t.tap(400, 300);
    t.adv(1);
    assert.equal(t.status(), 'City lost. 5 cities left. All bases empty.');
  }
  assert.equal(t.els.status.writes, 4, 'status rewritten'); // wave, empty, loss, loss + empty
  // the last interceptor leaving says so too
  const u = calm();
  u.run('bases[0].ammo = 0; bases[1].ammo = 1; bases[2].ammo = 0');
  u.tap(400, 300);
  u.adv(1);
  assert.equal(u.run('shots.length'), 1);
  assert.equal(u.status(), 'Wave 1. 8 missiles incoming. All bases empty.');
  // the ammo drawn is the ammo left
  t.run('bases[0].ammo = 3; bases[1].ammo = 7; bases[2].ammo = 0');
  assert.equal(t.draw().filter((c) => c.k === 'fillRect' && c.fill === '#ffd166').length, 10, 'pips');
}

{ // Defect 4: a click on the ground, a city or outside the canvas is clamped above the tops
  const t = calm();
  for (const [x, y] of [[230, 599], [60, 540], [900, -50], [-20, 300]]) t.tap(x, y);
  assert.deepEqual(t.json('shots.map(s => [s.tx, s.ty])'), [[230, 500], [60, 500], [800, 0], [0, 300]]);
  assert.ok(t.run('AIM_MAX_Y < MUZZLE_Y && SKYLINES.flat().every(b => AIM_MAX_Y < GROUND - b.h)'), 'clamped below a top');
}

{ // Intercept: the blast grows to 46 px and shrinks to 0 over 1.1 s; a head inside dies for 25 and bursts, one outside lives
  const t = calm();
  t.still(400, 300);
  t.still(400, 200);
  t.tap(400, 300);
  t.adv(29); // 224 px at 8 px a tick, then the first ticks of the blast
  assert.deepEqual(t.json('[score, missiles.length, missiles[0].y, blasts.map(b => b.link)]'), [25, 1, 200, [1, 2]]);
  assert.deepEqual(t.json('pops'), [], 'a plain kill has no popup');
  const radii = [];
  for (let i = 0; i < 70; i++) { t.adv(1); radii.push(t.run('blasts.length ? blastR(blasts[0]) : 0')); }
  const top = radii.indexOf(Math.max(...radii));
  assert.ok(Math.abs(radii[top] - 46) < 0.1 && radii.every((r, i) => !i || (i <= top ? r >= radii[i - 1] : r <= radii[i - 1])), 'grow then shrink');
  assert.deepEqual(t.json('[blasts.length, score, missiles.length]'), [0, 25, 1]);
}

{ // Chain: 25, 50, 75, 100, then 100 for every later link, with a popup from the second on
  const t = calm();
  for (let i = 0; i < 6; i++) t.still(160 + i * 40, 300); // 40 px apart: each is reached by the burst before it only
  t.run('blasts.push({ x: 120, y: 300, t: 0, link: 1 })');
  const scores = [0], popped = new Set();
  for (let i = 0; i < 260; i++) {
    t.adv(1);
    const s = t.run('score');
    if (s !== scores.at(-1)) scores.push(s);
    t.json('pops.map(p => p.text)').forEach((p) => popped.add(p));
    checkTexts(t.draw(), 'chain');
  }
  assert.deepEqual(scores, [0, 25, 75, 150, 250, 350, 450]);
  assert.deepEqual([...popped], ['+50', '+75', '+100']);
  // two blasts on one missile in one tick score once
  t.run('score = 0; blasts = [{ x: 400, y: 300, t: 0.5, link: 1 }, { x: 405, y: 300, t: 0.5, link: 1 }]');
  t.still(402, 300);
  t.adv(1);
  assert.deepEqual(t.json('[score, blasts.length]'), [25, 3]);
}

{ // City hit: ruins, an impact burst, a counted status in good grammar (defects 5 and 7)
  const t = calm();
  t.drop('cities[0]', 19);
  t.still(60, 535); // beside the impact: the burst must not touch it
  t.adv(3);
  assert.deepEqual(t.json('[cities.map(c => c.alive), fx.length, blasts.length, missiles.length, score, state]'), [[false, true, true, true, true, true], 1, 0, 1, 0, 'play']);
  assert.equal(t.run('fx[0].big'), true, 'a small burst on a city');
  assert.equal(t.status(), 'City lost. 5 cities left.');
  t.adv(60);
  assert.deepEqual(t.json('[fx.length, missiles.length, score]'), [0, 1, 0], 'the burst hit a missile or never ended');
  t.run('cities.forEach((c, i) => { c.alive = i < 2; })');
  t.drop('cities[0]', 19);
  t.adv(3);
  assert.equal(t.status(), 'City lost. 1 city left.');
  // a missile whose target is gone falls to the ground and only bursts there
  t.run('cities[1].alive = true; missiles = []');
  t.drop('cities[0]', 19);
  t.adv(3);
  assert.equal(t.run('missiles.length'), 1, 'burst above the ruin');
  t.adv(20);
  assert.deepEqual(t.json('[missiles.length, fx.at(-1).big, fx.at(-1).y >= GROUND, standing().length, state]'), [0, false, true, 1, 'play']);
  assert.equal(t.status(), 'City lost. 1 city left.');
  // a missile already under the roof line of a ruin does not hit the city a bonus rebuilds there
  t.run('cities[0].alive = false; missiles = [{ ...missile(60, 0, cities[0], 60, [[60, 0]]), x: 60, y: GROUND - 10, vx: 0, vy: 60 }]; addScore(10000)');
  t.adv(1);
  assert.deepEqual(t.json('[cities[0].alive, missiles.length]'), [true, 1]);
  t.adv(10);
  assert.deepEqual(t.json('[cities[0].alive, missiles.length, fx.at(-1).big]'), [true, 0, false]);
  assert.equal(t.status(), 'Bonus city rebuilt.');
  // two losses on one tick are both told
  const u = calm();
  u.drop('cities[2]', 19); u.drop('bases[0]', 19);
  u.adv(3);
  assert.equal(u.status(), 'City lost. 5 cities left. West base knocked out.');
}

{ // Base hit: ammo 0 until the next wave; hit again it is a ground burst only; the last ammo gone is announced
  const t = calm();
  t.drop('bases[1]', 19);
  t.adv(3);
  assert.deepEqual(t.json('[bases.map(b => b.ammo), standing().length, fx.map(f => f.big)]'), [[10, 0, 10], 6, [true]]);
  assert.equal(t.status(), 'Mid base knocked out.');
  t.tap(400, 300);
  assert.equal(t.run('bases[1].ammo'), 0, 'a knocked-out base fired');
  t.run('bases[0].ammo = 0; news.clear(); note = ""');
  t.drop('bases[1]', 19);
  t.adv(23);
  assert.equal(t.status(), '', 'a second hit was announced');
  t.drop('bases[2]', 19);
  t.adv(3);
  assert.equal(t.status(), 'East base knocked out. All bases empty.');
  t.run('missiles = []; spawnLeft = 0');
  t.adv(152);
  assert.deepEqual(t.json('[wave, bases.map(b => [b.alive, b.ammo])]'), [2, [[true, 10], [true, 10], [true, 10]]]);
}

{ // Defect 1: the last city falls with missiles before and after it in the list: over, no throw, step keeps running, best saved
  const store = {}, t = calm({ store });
  t.run('score = 15; cities.forEach((c, i) => { c.alive = i === 3; })');
  t.still(100, 100); t.drop('cities[3]', 19); t.still(200, 100); t.still(300, 100);
  t.tap(300, 200);
  t.run('blasts.push({ x: 600, y: 200, t: 0, link: 1 })');
  t.adv(25);
  assert.deepEqual(t.json('[state, missiles.length, score, best]'), ['over', 0, 15, 15]);
  assert.equal(store['skyguard-best'], '15');
  assert.equal(t.status(), 'Game over. Score: 15. Best: 15. Press Space or click to play again.');
  for (const s of ['Game over', 'Score: 15', 'Best: 15']) assert.ok(t.texts().includes(s), s);
  // Defect 7: shots, blasts and bursts play out, for no points
  assert.deepEqual(t.json('[shots.length, blasts.length, fx.length]'), [1, 1, 1]);
  t.adv(120);
  assert.deepEqual(t.json('[shots.length, blasts.length, fx.length, score, state]'), [0, 0, 0, 15, 'over']);
  // a splitter splitting on the tick the last target falls does not throw
  const u = calm();
  u.run('cities.forEach((c, i) => { c.alive = i === 0; }); bases.forEach(b => { b.alive = false; })');
  u.drop('cities[0]', 18.5);
  u.run('missiles.push({ ...missile(400, SPLIT_Y - 0.5, bases[0], 60, [[400, 0]]), split: true })');
  u.adv(1);
  assert.equal(u.run('state'), 'over');
}

const end = (t, score = 0) => { t.run(`score = ${score}; cities.forEach((c, i) => { c.alive = i === 0; })`); t.drop('cities[0]', 19); t.adv(3); assert.equal(t.run('state'), 'over'); };

{ // Defect 2: restart only 500 ms after game over and never from a key repeat; then a clean game
  const t = calm();
  end(t, 40);
  t.run('overTime = 0');
  t.key('Space'); t.tap(400, 300);
  t.run('step(499)');
  t.key('Space'); t.tap(400, 300);
  assert.equal(t.run('state'), 'over', 'restarted under 500 ms');
  assert.ok(!t.texts().includes('Press Space or click to play again'));
  checkTexts(t.draw(), 'over, locked');
  t.run('step(1)');
  checkPanel(t, ['Game over', 'Score: 40', 'Best: 40', 'Press Space or click to play again']);
  checkTexts(t.draw(), 'over');
  assert.equal(t.key('Space', { repeat: true }), 1, 'a held Space would scroll the page');
  assert.equal(t.run('state'), 'over', 'restarted by a held Space');
  t.key('Space');
  t.adv(1);
  assert.deepEqual(t.json('[state, wave, score, reserve, standing().length, bases.map(b => b.ammo), missiles.length, shots.length, blasts.length, fx.length]'), ['play', 1, 0, 0, 6, [10, 10, 10], 0, 0, 0, 0]);
  assert.equal(t.status(), 'Wave 1. 8 missiles incoming.');
  end(t);
  t.run('step(500)');
  t.tap(400, 300);
  assert.deepEqual(t.json('[state, shots.length]'), ['play', 0], 'click restarts and fires nothing');
}

{ // Wave clear: paid once and itemised, no firing in the intermission, then a harder wave with full bases
  const t = calm();
  t.run('cities[0].alive = false; bases[0].ammo = 8; spawnLeft = 0');
  t.still(400, 300);
  t.adv(5);
  assert.deepEqual(t.json('[gap, score]'), [0, 0], 'cleared with a missile in flight');
  t.run('missiles = []');
  t.adv(1);
  assert.equal(t.run('score'), 28 * 5 + 5 * 100);
  assert.equal(t.status(), 'Wave 1 cleared. Plus 140 for interceptors, plus 500 for cities.');
  checkPanel(t, ['Wave 1 cleared', 'Interceptors: 28 × 5 = 140', 'Cities: 5 × 100 = 500']);
  t.tap(400, 300); t.key('Space');
  t.adv(140);
  assert.deepEqual(t.json('[score, wave, shots.length, blasts.length, bases[0].ammo]'), [640, 1, 0, 0, 8], 'paid twice or fired');
  t.adv(11);
  assert.deepEqual(t.json('[wave, spawnLeft, bases.map(b => b.ammo), standing().length]'), [2, 10, [10, 10, 10], 5]);
  assert.equal(t.status(), 'Wave 2. 10 missiles incoming.');
  assert.ok(!t.texts().includes('Wave 1 cleared'));
  // the last missile takes the last city: game over, no payout
  const u = calm();
  u.run('spawnLeft = 0');
  end(u, 30);
  assert.deepEqual(u.json('[score, gap]'), [30, 0]);
  // harder by count and speed, up to a cap
  const speed = (w) => t.run(`wave = ${w}; missiles = []; spawnMissile(); Math.hypot(missiles[0].vx, missiles[0].vy)`);
  near(speed(1), 60, 'wave 1'); near(speed(2), 66, 'wave 2'); near(speed(500), 150, 'speed cap');
  assert.equal(t.run('wave = 499; nextWave(); spawnLeft'), 30, 'count cap');
  // spawn gaps: jittered from half to one and a half times a mean that shrinks per wave down to a floor
  t.run('gap = 0');
  for (const [w, mean] of [[1, 1.1], [4, 0.86], [500, 0.35]]) {
    const gaps = [];
    for (let i = 0; i < 200; i++) {
      t.run(`wave = ${w}; missiles = []; spawnLeft = 5; spawnTimer = 0`);
      t.adv(1);
      gaps.push(t.run('spawnTimer') / mean);
    }
    const lo = Math.min(...gaps), hi = Math.max(...gaps);
    assert.ok(lo >= 0.5 && lo < 0.6 && hi > 1.4 && hi <= 1.5, `wave ${w} spawn gaps: ${lo} to ${hi} of ${mean} s`);
  }
}

{ // Defect 3: a bonus city from the payout is told with the wave clear and does not raise that payout; with every city standing it waits in reserve
  const t = calm();
  t.run('score = 9900; cities[2].alive = false; spawnLeft = 0; missiles = []');
  t.adv(1);
  assert.deepEqual(t.json('[score, standing().length, reserve]'), [9900 + 150 + 500, 6, 0]);
  assert.equal(t.status(), 'Wave 1 cleared. Plus 150 for interceptors, plus 500 for cities. Bonus city rebuilt.');
  assert.ok(t.texts().includes('Bonus city!'));
  checkTexts(t.draw(), 'intermission');
  // the same payout with every city standing: into the reserve
  const v = calm();
  v.run('score = 9900; spawnLeft = 0');
  v.adv(1);
  assert.deepEqual(v.json('[score, standing().length, reserve]'), [9900 + 150 + 600, 6, 1]);
  assert.equal(v.status(), 'Wave 1 cleared. Plus 150 for interceptors, plus 600 for cities. Bonus city held in reserve.');
  assert.ok(v.texts().includes('Bonus city!'));
  v.adv(151);
  assert.deepEqual(v.json('[wave, reserve]'), [2, 1], 'the reserve did not survive the next wave');
  // two reserve cities used on one tick are both told
  v.run('gap = 0; spawnLeft = 1; spawnTimer = 1e9; reserve = 2');
  v.drop('cities[0]', 19); v.drop('cities[1]', 19);
  v.adv(3);
  assert.deepEqual(v.json('[standing().length, reserve]'), [6, 0]);
  assert.equal(v.status(), 'City lost. 6 cities left. A reserve city took its place, 1 left in reserve. City lost. 6 cities left. A reserve city took its place, 0 left in reserve.');
  const u = calm();
  u.run('score = 9990');
  u.still(400, 300);
  u.run('blasts.push({ x: 400, y: 300, t: 0, link: 1 })');
  u.adv(1);
  assert.deepEqual(u.json('[score, reserve]'), [10015, 1]);
  assert.equal(u.status(), 'Bonus city held in reserve.');
  assert.ok(u.texts().includes('Reserve 1'));
  // the reserve takes the place of the next city lost, even the last one
  u.run('cities.forEach((c, i) => { c.alive = i === 0; })');
  u.drop('cities[0]', 19);
  u.adv(3);
  assert.deepEqual(u.json('[state, standing().length, reserve]'), ['play', 1, 0]);
  assert.equal(u.status(), 'City lost. 1 city left. A reserve city took its place, 0 left in reserve.');
  u.run('score = 9990; addScore(20010)'); // 10000, 20000 and 30000 at once
  assert.deepEqual(u.json('[standing().length, reserve]'), [4, 0]);
}

{ // Split: from wave 3, at mid-height, into two at the same speed for different targets, with the parent's path kept (defect 6)
  const t = calm();
  const splitters = (w) => t.run(`wave = ${w}; missiles = []; for (let i = 0; i < 300; i++) spawnMissile(); missiles.filter(m => m.split).length`);
  assert.equal(splitters(2), 0);
  assert.ok(splitters(3) > 50 && splitters(3) < 150);
  const split = () => { t.run('missiles = [{ ...missile(300, 259.5, cities[0], 72, [[340, 0]]), split: true }]'); };
  split();
  const look = JSON.stringify(t.draw().filter((c) => c.a[0] > 280 && c.a[0] < 320).map((c) => c.k));
  t.run('missiles[0].split = false');
  assert.notEqual(look, JSON.stringify(t.draw().filter((c) => c.a[0] > 280 && c.a[0] < 320).map((c) => c.k)), 'a splitter looks like the rest');
  for (let i = 0; i < 20; i++) {
    split();
    t.adv(1);
    assert.deepEqual(t.json('[missiles.length, missiles[0].target !== missiles[1].target, missiles.some(m => m.split)]'), [2, true, false]);
    for (const j of [0, 1]) near(t.run(`Math.hypot(missiles[${j}].vx, missiles[${j}].vy)`), 72, 'speed');
  }
  t.adv(30);
  const drawn = t.draw(), trails = drawn.flatMap((c, i) => (c.k === 'moveTo' && c.a[0] === 340 && c.a[1] === 0 ? [drawn.slice(i + 1, i + 3)] : []));
  assert.equal(trails.length, 2, 'the trail above the split is gone');
  trails.forEach(([corner, head], i) => {
    assert.deepEqual([corner.k, head.k], ['lineTo', 'lineTo']);
    assert.ok(Math.hypot(corner.a[0] - 300, corner.a[1] - 260) < 2, 'a trail misses the split point');
    assert.deepEqual(head.a, t.json(`[missiles[${i}].x, missiles[${i}].y]`));
  });
  t.run('cities.forEach((c, i) => { c.alive = i === 4; }); bases.forEach(b => { b.alive = false; })');
  split();
  t.adv(1);
  assert.deepEqual(t.json('missiles.map(m => cities.indexOf(m.target))'), [4, 4]);
  // a shallow half lands on its target, not beside it
  t.run('cities.forEach((c, i) => { c.alive = i === 0; }); missiles = [{ ...missile(740, 259.5, cities[0], 72, [[740, 0]]), split: true }]');
  for (let i = 0; i < 900 && t.run('missiles.length'); i++) t.adv(1);
  assert.equal(t.run('cities[0].alive'), false);
  assert.ok(Math.abs(t.run('fx.at(-1).x') - 60) < 3, `landed at x ${t.run('fx.at(-1).x')}`);
}

{ // Defect 9, keyboard: held keys move the crosshair, diagonals no faster, stopping at the edges; Space fires at it
  const t = calm();
  const cross = () => t.draw().some((c) => c.k === 'arc' && c.a[2] === 10 && c.a[0] === t.run('aim.x') && c.a[1] === t.run('aim.y'));
  assert.ok(!cross(), 'crosshair before any aiming');
  assert.equal(t.key('ArrowLeft'), 1);
  t.adv(10);
  near(t.run('aim.x'), 330, '420 px/s');
  assert.ok(cross());
  t.key('KeyW'); t.adv(10);
  near(t.run('Math.hypot(aim.x - 330, aim.y - 300)'), 70, 'diagonal');
  t.up('KeyW'); t.adv(100);
  assert.equal(t.run('aim.x'), 0);
  const y = t.run('aim.y');
  assert.equal(t.key('Space'), 1);
  assert.deepEqual(t.json('[shots.length, shots[0].tx, shots[0].ty, bases[0].ammo]'), [1, 0, y, 9]);
  t.key('Space', { repeat: true });
  assert.equal(t.run('shots.length'), 1, 'a held Space emptied the base');
  t.up('ArrowLeft');
  t.key('KeyS'); t.adv(200);
  assert.equal(t.run('aim.y'), 500, 'below the clamp');
  t.up('KeyS'); t.key('KeyD'); t.adv(200); t.up('KeyD');
  assert.equal(t.run('aim.x'), 800, 'right edge');
  t.key('KeyW'); t.adv(200); t.up('KeyW');
  assert.equal(t.run('aim.y'), 0, 'top edge');
  t.run('aim.x = 0');
  t.key('KeyD'); t.adv(5);
  const x = t.run('aim.x');
  assert.ok(x > 0);
  t.run('onblur()'); t.adv(5);
  assert.equal(t.run('aim.x'), x, 'moved after blur');
  t.tap(300, 200);
  assert.ok(!cross(), 'crosshair after a pointer shot');
  t.key('Space');
  assert.ok(cross(), 'hidden after a Space shot');
  t.run('gap = 1');
  t.tap(300, 200);
  assert.ok(cross(), 'an intermission tap hid it');
  t.run('gap = 0; bases.forEach(b => { b.ammo = 0; })');
  t.tap(300, 200);
  assert.ok(cross(), 'a click with every base empty hid it');
  // macOS: no keyup for a key released while Cmd is down
  t.key('ArrowRight'); t.key('MetaLeft', { metaKey: true }); t.adv(5);
  assert.equal(t.run('aim.x'), x, 'moved after Meta');
  t.run('bases.forEach(b => { b.ammo = 10; })');
  t.tap(300, 200);
  // browser shortcuts are left alone
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) for (const code of ['ArrowLeft', 'KeyD', 'Space']) assert.equal(t.key(code, { [mod]: true }), 0);
  t.adv(5);
  assert.deepEqual(t.json('[aim.x, bases.reduce((n, b) => n + b.ammo, 0)]'), [x, 29]);
  assert.deepEqual(['ArrowUp', 'ArrowDown', 'ArrowRight', 'KeyA', 'Tab'].map((c) => t.key(c)), [1, 1, 1, 0, 0]);
  // Space without any aiming shows it; it is gone at game over, and a restart centres and hides it
  const u = calm(), shown = () => u.draw().some((c) => c.k === 'arc' && c.a[2] === 10);
  u.key('Space');
  assert.ok(shown());
  u.key('ArrowLeft'); u.adv(5); u.up('ArrowLeft');
  end(u);
  assert.equal(u.run('aimOn'), true);
  assert.ok(!shown(), 'drawn at game over');
  u.run('step(500)');
  u.key('Space');
  assert.deepEqual(u.json('[state, aim, aimOn]'), ['play', { x: 400, y: 300 }, false]);
}

{ // Drawn: city or ruin, base or shell, blasts at their real radius, bursts, popups, the HUD values under the missiles
  const t = calm();
  const at = (x) => t.draw().filter((c) => Math.abs(c.a[0] - x) < 32 && c.a[1] > 500);
  t.run('bases.forEach(b => { b.ammo = 0; })');
  for (const o of [0, 1, 2, 3, 4, 5].map((i) => `cities[${i}]`).concat([0, 1, 2].map((i) => `bases[${i}]`))) {
    const x = t.run(`${o}.x`), up = at(x).filter((c) => c.a[1] <= 560);
    t.run(`${o}.alive = false`);
    const down = at(x).filter((c) => c.a[1] <= 560);
    assert.ok(up.length && down.length, `${o} not drawn`);
    assert.notDeepEqual(up, down, `${o} looks the same when lost`);
    t.run(`${o}.alive = true`);
  }
  t.run('blasts = [{ x: 200, y: 200, t: 0.3, link: 1 }, { x: 500, y: 250, t: 0.8, link: 3 }]');
  const calls = t.draw();
  for (const [x, y, r] of t.json('blasts.map(b => [b.x, b.y, blastR(b)])')) {
    const i = calls.findIndex((c) => c.k === 'arc' && c.a[0] === x && c.a[1] === y);
    assert.ok(i >= 0 && calls[i + 1].k === 'fill', 'blast not drawn');
    near(calls[i].a[2], r, 'blast radius');
  }
  t.run('blasts = []');
  const bare = t.draw().length;
  t.run('fx = [{ x: 200, y: 200, t: 0.2, big: true }]');
  assert.ok(t.draw().length > bare, 'impact burst not drawn');
  const reach = (big) => {
    t.run(`fx[0].big = ${big}`);
    return Math.max(...t.draw().filter((c) => c.k === 'lineTo').map((c) => Math.hypot(c.a[0] - 200, c.a[1] - 200)).filter((d) => d < 80));
  };
  assert.ok(reach(true) > 1.5 * reach(false), 'a hit looks no bigger than a ground burst');
  t.run('fx = []; popup(300, 300, "+75")');
  assert.ok(t.texts().includes('+75'), 'popup not drawn');
  t.run('pops = []; popup(300, 20, "+50")');
  assert.deepEqual(t.json('pops.map(p => [p.text, p.y])'), [['+50', 90]], 'a popup under the HUD');
  t.adv(10);
  near(t.run('pops[0].y'), 85, 'popup rise');
  t.run('score = 1234; wave = 7; best = 5678');
  t.still(400, 20);
  const all = t.draw();
  for (const s of ['Score 1234', 'Wave 7', 'Best 5678']) {
    const i = all.findIndex((c) => c.k === 'fillText' && c.a[0] === s);
    assert.ok(i >= 0, `${s} not drawn`);
    assert.ok(i < all.findIndex((c) => c.k === 'arc' && c.a[0] === 400 && c.a[1] === 20), 'HUD painted over a missile');
  }
  const hud = (s) => { const c = all.find((o) => o.k === 'fillText' && o.a[0] === s); return [c.align, c.a[1]]; };
  assert.deepEqual([hud('Score 1234'), hud('Best 5678')], [['left', 16], ['right', 784]]);
  t.run('score = 9999');
  assert.ok(t.texts().includes('Best 9999'), 'the HUD best lags behind the score');
  // a popup behind the centre panel is skipped
  const u = calm();
  u.run('spawnLeft = 0');
  u.still(400, 200);
  u.run('blasts.push({ x: 400, y: 200, t: 0.5, link: 2 })');
  u.adv(1);
  assert.deepEqual(u.json('[pops.length, gap > 0]'), [1, true]);
  checkTexts(u.draw(), 'popup behind the panel');
}

{ // Frame loop: one callback queued at load and by each frame; the first only renders, later ones advance by elapsed time, at most 100 ms
  const queue = [], t = game({ requestAnimationFrame: (fn) => queue.push(fn) });
  const frame = (time) => { assert.equal(queue.length, 1, 'callbacks queued'); queue.shift()(time); };
  let was;
  const ticks = () => { const now = t.run('spawnTimer'), n = Math.round((was - now) * 60); was = now; return n; };
  t.key('Space');
  t.run('spawnTimer = 1000');
  was = 1000;
  frame(5000);
  assert.equal(ticks(), 0, 'the first frame advanced');
  assert.notEqual(t.els.status.textContent, '', 'the first frame did not render');
  frame(5051);
  assert.equal(ticks(), 3);
  frame(10051);
  assert.equal(ticks(), 6, 'a 5 s gap');
  // a 60 Hz display's jitter: one tick per frame, never 0 then 2
  t.run('acc = 0');
  let time = 10051;
  for (const off of [-0.2, 0.2, -0.2, -0.2, 0.2, 0.2]) {
    frame(time += 1000 / 60 + off);
    assert.equal(ticks(), 1, `a frame of TICK ${off}`);
  }
  t.run('cities.forEach((c, i) => { c.alive = i === 0; })');
  t.still(100, 100); t.drop('cities[0]', 19); t.still(200, 100);
  for (let i = 1; i <= 60; i++) frame(time + i * 17);
  assert.equal(t.run('state'), 'over');
  assert.ok(t.run('overTime') > 500, 'time stopped at game over');
  assert.equal(queue.length, 1, 'the chain died at game over');
}

{ // Best: read at load, re-read at game over, saved only when beaten; blocked, missing or junk storage gives 0 and the game plays
  const store = { 'skyguard-best': '12' }, t = calm({ store });
  const replay = (score) => { t.run('step(500)'); t.key('Space'); t.run('step(TICK); spawnTimer = 1e9'); end(t, score); return [t.run('best'), store['skyguard-best']]; };
  assert.equal(t.run('best'), 12);
  end(t, 15);
  assert.deepEqual([t.run('best'), store['skyguard-best']], [15, '15']);
  assert.deepEqual(replay(9), [15, '15'], 'a lower score keeps the best');
  store['skyguard-best'] = '20'; // another tab
  assert.deepEqual(replay(18), [20, '20'], 're-read at game over');
  store['skyguard-best'] = 'junk';
  assert.deepEqual(replay(9), [20, 'junk']);
  assert.equal(game({ store }).run('best'), 0, 'junk is 0');
  const boom = () => { throw new Error('SecurityError'); };
  for (const [localStorage, was] of [[{ getItem: boom, setItem: boom }, 0], [undefined, 0], [{ getItem: () => '12', setItem: boom }, 12]]) {
    const b = calm({ localStorage });
    assert.equal(b.run('best'), was);
    end(b, 40);
    assert.equal(b.run('best'), 40, 'the in-memory best still rises');
  }
}

// ---- Whole games by a seeded bot of modest skill: slow to react, up to 45 px off, firing through real clicks ----
function playGame(seed, { idle = false, render = false } = {}) {
  const t = game({ seed }), r = rng(seed + 1000), aimed = new Set();
  let next = 0, n = 0, falling = 0, wave1 = false;
  const snap = () => t.run('JSON.stringify([state, score, wave, reserve, gap, acc, overTime, cities, bases, missiles, blasts, shots, fx, pops, spawnLeft, spawnTimer, payout, aim, aimOn, note, [...news], best])');
  const tick = () => {
    t.adv(1);
    if (!render) return;
    const before = snap(), randoms = t.randoms();
    checkTexts(t.draw(), `seed ${seed} tick ${n}`);
    assert.equal(t.randoms(), randoms, 'render() drew a random number');
    assert.equal(snap(), before, 'render() changed the state');
  };
  t.tap(400, 300);
  t.run('let ids = 0');
  for (; t.run('state') === 'play'; n++) {
    assert.ok(n < 60 * 60 * 15, `seed ${seed}: still playing after 15 minutes`);
    falling = t.run('missiles.length');
    if (!idle && n >= next) {
      const m = t.json('missiles.map(m => { m.id ??= ++ids; return [m.id, m.x, m.y, m.vx, m.vy]; }).sort((a, b) => b[2] - a[2])').find((o) => o[2] > 60 && !aimed.has(o[0]));
      if (m) {
        const lead = 0.25 + Math.max(0, 524 - m[2]) / 540, off = () => (r() * 2 - 1) * 45;
        aimed.add(m[0]);
        t.tap(m[1] + m[3] * lead + off(), m[2] + m[4] * lead + off());
        next = n + 60 * (0.55 + 0.5 * r());
      }
    }
    tick();
    wave1 ||= t.run('wave > 1');
  }
  for (let i = 0; i < 40; i++, n++) tick(); // the page lives on
  const result = t.json('({ state, wave, score })');
  t.key('Space');
  t.adv(1);
  assert.deepEqual(t.json('[state, wave, score]'), ['play', 1, 0], `seed ${seed}: no new game after the end`);
  return { ...result, falling, wave1 };
}
const games = Array.from({ length: 20 }, (_, i) => playGame(i + 1, { render: i < 2 }));
assert.ok(games.every((g) => g.state === 'over' && g.score > 0));
assert.ok(games.filter((g) => g.wave1).length >= 19, 'the bot rarely clears wave 1');
assert.ok(games.some((g) => g.falling > 1), 'no game ended with another missile in the air');
for (let seed = 1; seed <= 5; seed++) assert.equal(playGame(seed, { idle: true }).state, 'over', 'an idle player must lose');

console.log('skyguard: all tests passed');
