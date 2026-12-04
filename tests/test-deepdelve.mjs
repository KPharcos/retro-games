// Self-check for deepdelve.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-deepdelve-roguelike.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../deepdelve.html', import.meta.url), 'utf8');
const W = 60, H = 30;

// ---- Page: one bare <script>, labelled canvas, the controls; no loop, timers, audio, assets, storage or emoji ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['requestAnimationFrame', 'setTimeout', 'setInterval', '<audio', 'Audio(', 'AudioContext', 'src=', 'href=', '@import', 'url(', 'pointerdown', 'touchstart', 'localStorage', 'function step']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.ok(!/rogue|nethack|angband|moria/i.test(html), 'existing game name in page');
assert.equal(html.match(/Math\.random/g).length, 1, 'Math.random only in roll()');
assert.match(html, /const roll = \(\) => String\(100000 \+ Math\.floor\(Math\.random\(\) \* 900000\)\);/);
assert.match(html, /<title>Deepdelve<\/title>/);
assert.match(html, /<h1>Deepdelve<\/h1>/);
assert.match(html, /<canvas id="board" width="960" height="480" role="img" aria-label="[^"]+"><\/canvas>/);
assert.match(html, /<label for="seed">Seed<\/label>\s*<input id="seed"/);
assert.match(html, /<button id="newrun">New run<\/button>/);
assert.match(html, /<button id="potion">Potion \(0\)<\/button>/);
assert.match(html, /<button id="scroll">Scroll \(0\)<\/button>/);
assert.match(html, /<div id="hud"><\/div>/);
assert.match(html, /<div id="log" role="log" aria-live="polite"><\/div>/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /<div id="hint">[^<]+<\/div>/);
assert.match(html, /:focus-visible/);
assert.match(html, /forced-colors: active/);

// ---- Stubs ----
// one persistent element per id (every id must exist in the markup); the canvas context records fillText as [text, fillStyle, x, y]
function makeDoc() {
  const els = {}, listeners = {}, texts = [], pen = {};
  const ctx = new Proxy({}, {
    get: (_, k) => (...a) => { if (k === 'fillText') texts.push([a[0], pen.fillStyle, a[1], a[2]]); },
    set: (_, k, v) => { pen[k] = v; return true; },
  });
  const node = (id) => ({ id, textContent: '', value: '', disabled: false, getContext: () => ctx });
  const document = {
    getElementById: (id) => {
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      return (els[id] ??= node(id));
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  return { document, els, listeners, texts };
}

const body = { id: '' };
function game(seed = 'abc', globals = {}) {
  const d = makeDoc();
  d.document.getElementById('seed').value = seed;
  const g = load('../deepdelve.html', { document: d.document, ...globals });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`)); // arrays and objects cross the vm boundary badly
  let prevented = 0;
  const keyOf = (code) => (code.startsWith('Key') ? code.slice(3).toLowerCase() : { Space: ' ', Period: '.' }[code] ?? code);
  const key = (code, o = {}) => d.listeners.keydown({ code, key: keyOf(code), repeat: false, target: body, preventDefault: () => prevented++, ...o });
  const click = (id) => d.listeners.click({ target: d.document.getElementById(id) });
  const state = () => json('{ seed, depth, hero, lvl, seen: [...seen].sort((a, b) => a - b), messages }');
  // a hand-made floor: rows drawn at the top-left of an all-wall map; @ hero, > stairs, r g o T monsters, ! ? / [ items
  const setup = (rows) => {
    const map = new Array(W * H).fill(1), mons = [], items = [];
    let at = -1, stairs = -1;
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const c = y * W + x;
      if (ch === '#') return;
      map[c] = 0;
      if (ch === '@') at = c;
      if (ch === '>') stairs = c;
      if ('rgoT'.includes(ch)) mons.push([ch, c]);
      if ('!?/['.includes(ch)) items.push({ ch, at: c });
    }));
    g.run(`lvl = { map: ${JSON.stringify(map)}, rooms: [], start: ${at}, stairs: ${stairs}, items: ${JSON.stringify(items)},
      monsters: ${JSON.stringify(mons)}.map(([ch, at]) => ({ ...TYPES.find(t => t.ch === ch), at })) };
      hero.at = ${at}; seen = new Set(); messages = []; look(); render()`);
  };
  return { ...g, ...d, prevented: () => prevented, json, key, click, state, setup };
}

// ---- hash and RNG ----
let g = game();
assert.equal(g.run('hash("")'), 2166136261);
assert.equal(g.run('hash("a")'), 0xe40c292c); // published FNV-1a 32-bit value
assert.equal(g.run('hash("abc#1")'), g.run('hash("abc#1")'));
assert.notEqual(g.run('hash("abc#1")'), g.run('hash("abc#2")'));
{
  const a = g.json('(() => { const r = mulberry32(42); return Array.from({ length: 100 }, r); })()');
  assert.deepEqual(a, g.json('(() => { const r = mulberry32(42); return Array.from({ length: 100 }, r); })()'));
  assert.ok(a.every(v => v >= 0 && v < 1));
  assert.ok(new Set(a).size > 95);
}

// ---- Same seed / different seed ----
assert.deepEqual(g.json('gen("abc", 3)'), g.json('gen("abc", 3)'));
assert.notDeepEqual(g.json('gen("abc", 1)').map, g.json('gen("abd", 1)').map);
assert.notDeepEqual(g.json('gen("abc", 1)').map, g.json('gen("abc", 2)').map);
// golden: what seed 'abc' builds on floor 1 is pinned, so a reordered draw in gen can't silently change shared seeds
{
  const { rooms, start, stairs, monsters, items } = g.json('gen("abc", 1)');
  assert.deepEqual(monsters.map(m => m.ch + m.at), ['r525', 'r768', 'r1245', 'r913']);
  assert.deepEqual(items.map(i => i.ch + i.at), ['!805', '!797', '?522', '[1207']);
  assert.deepEqual({ rooms, start, stairs }, {
    rooms: [{ x: 5, y: 11, w: 5, h: 6 }, { x: 30, y: 19, w: 9, h: 6 }, { x: 16, y: 12, w: 10, h: 6 }, { x: 7, y: 2, w: 7, h: 5 }, { x: 28, y: 11, w: 5, h: 5 },
      { x: 18, y: 20, w: 11, h: 5 }, { x: 41, y: 5, w: 5, h: 5 }, { x: 43, y: 16, w: 11, h: 5 }, { x: 49, y: 2, w: 7, h: 5 }, { x: 42, y: 11, w: 10, h: 4 }],
    start: 847, stairs: 827,
  });
}
// gen draws nothing from Math.random
{
  let draws = 0;
  const counting = Object.assign(Object.create(Math), { random: () => { draws++; return 0.5; } });
  const gm = game('x', { Math: counting });
  assert.equal(draws, 0, 'a non-blank seed draws nothing');
  gm.run('gen("q", 5); gen("q", 9)');
  assert.equal(draws, 0);
}

// ---- Sweep: 200 seeds x floors 1-8 ----
const TYPES = g.json('TYPES');
assert.deepEqual(g.json('TYPES.map(t => [t.ch, t.hp, t.atk, t.def])'), [['r', 4, 2, 0], ['g', 8, 3, 1], ['o', 14, 5, 2], ['T', 24, 7, 3]]);
const tier = { r: 0, g: 1, o: 2, T: 3 };
const xy = (c) => [c % W, Math.floor(c / W)];
for (let s = 0; s < 200; s++) {
  for (let f = 1; f <= 8; f++) {
    const L = g.json(`gen("seed${s}", ${f})`), where = `seed${s} floor ${f}`;
    const { map, rooms, start, stairs, monsters, items } = L;
    assert.equal(map.length, W * H, where);
    for (let c = 0; c < W * H; c++) {
      const [x, y] = xy(c);
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) assert.equal(map[c], 1, `${where} border ${c}`);
    }
    assert.ok(rooms.length >= 2 && rooms.length <= 10, where);
    rooms.forEach((r, i) => {
      assert.ok(r.w >= 5 && r.w <= 11 && r.h >= 4 && r.h <= 7, where);
      assert.ok(r.x >= 2 && r.y >= 2 && r.x + r.w <= W - 2 && r.y + r.h <= H - 2, `${where} room off the border`);
      for (let j = 0; j < i; j++) {
        const o = rooms[j];
        assert.ok(r.x > o.x + o.w || o.x > r.x + r.w || r.y > o.y + o.h || o.y > r.y + r.h, `${where} rooms ${j} and ${i} touch`);
      }
    });
    const centre = (r) => (r.y + (r.h >> 1)) * W + r.x + (r.w >> 1);
    assert.equal(start, centre(rooms[0]), where);
    assert.equal(stairs, centre(rooms[rooms.length - 1]), where);
    // connected: every floor cell reachable from start
    const reach = new Set([start]), todo = [start];
    while (todo.length) {
      const c = todo.pop();
      for (const n of [c - 1, c + 1, c - W, c + W]) if (!map[n] && !reach.has(n)) { reach.add(n); todo.push(n); }
    }
    const floorCount = map.filter(v => v === 0).length;
    assert.equal(reach.size, floorCount, `${where} disconnected`);
    // spawns: distinct floor cells off start and stairs; monsters never in room 0
    const r0 = rooms[0], inR0 = (c) => { const [x, y] = xy(c); return x >= r0.x && x < r0.x + r0.w && y >= r0.y && y < r0.y + r0.h; };
    const cells = [...monsters.map(m => m.at), ...items.map(i => i.at)];
    assert.equal(new Set(cells).size, cells.length, `${where} shared spawn`);
    for (const c of cells) assert.ok(reach.has(c) && c !== start && c !== stairs, `${where} spawn ${c}`);
    assert.equal(monsters.length, Math.min(12, 3 + f), where);
    const top = Math.min(3, Math.floor(f / 2));
    for (const m of monsters) {
      assert.ok(!inR0(m.at), `${where} monster in room 0`);
      assert.ok(tier[m.ch] === top || tier[m.ch] === Math.max(0, top - 1), `${where} tier ${m.ch}`);
      const t = TYPES[tier[m.ch]];
      assert.deepEqual({ ch: m.ch, name: m.name, hp: m.hp, atk: m.atk, def: m.def },
        { ch: t.ch, name: t.name, hp: t.hp + f - 1, atk: t.atk + Math.floor((f - 1) / 3), def: t.def }, where);
    }
    assert.equal(items[0].ch, '!', where);
    assert.ok(items.length >= 1 && items.length <= 5 && items.every(i => '!?/['.includes(i.ch)), where);
  }
}

// the 12-monster cap and stat scaling on deep floors (only trolls from floor 6 on: top 3, or tier 2 orcs)
for (const s of ['a', 'b', 'c', 'd']) {
  for (const f of [9, 15]) {
    const ms = g.json(`gen("${s}", ${f}).monsters`);
    assert.equal(ms.length, 12, `${s} floor ${f}`);
    for (const m of ms) {
      const t = TYPES[tier[m.ch]];
      assert.ok(m.ch === 'T' || m.ch === 'o', `${s} floor ${f} tier`);
      assert.deepEqual([m.hp, m.atk, m.def], [t.hp + f - 1, t.atk + Math.floor((f - 1) / 3), t.def], `${s} floor ${f} stats`);
    }
  }
}

// ---- Opening page with a blank seed: a 6-digit seed, @ at room 0's centre, only FOV cells bright ----
{
  const gb = game('', { Math: Object.assign(Object.create(Math), { random: () => 0.5 }) });
  const st = gb.state(), COL = gb.json('COL');
  assert.equal(st.seed, '550000');
  assert.equal(gb.els.seed.value, '550000');
  assert.match(gb.els.hud.textContent, /Seed 550000$/);
  assert.equal(gb.els.hud.textContent, 'Floor 1 · HP 25/25 · Atk 5 · Def 1 · Seed 550000');
  assert.deepEqual(st.lvl, gb.json('gen("550000", 1)'));
  assert.equal(st.hero.at, st.lvl.start);
  assert.deepEqual({ ...st.hero, at: 0 }, { hp: 25, max: 25, atk: 5, def: 1, potions: 0, scrolls: 0, at: 0 });
  const vis = gb.json('[...vis]'), cellOf = ([, , x, y]) => Math.floor(y / 16) * W + Math.floor(x / 16);
  const [hx, hy] = xy(st.hero.at);
  assert.ok(gb.texts.some(t => t[0] === '@' && t[1] === COL['@'] && t[2] === hx * 16 + 8 && t[3] === hy * 16 + 8), '@ at room 0 centre');
  const glyphs = gb.texts.filter(t => t[0].length === 1);
  assert.equal(glyphs.length, vis.length, 'one glyph per seen cell');
  const bright = new Set(glyphs.filter(t => t[1] !== COL.dim).map(cellOf));
  assert.deepEqual([...bright].sort((a, b) => a - b), [...vis].sort((a, b) => a - b));
  assert.equal(gb.els.status.textContent, 'Floor 1. Find the > stairs to go deeper.');
  assert.equal(gb.els.potion.textContent, 'Potion (0)');
  assert.ok(gb.els.potion.disabled && gb.els.scroll.disabled);
  assert.equal(gb.els.log.textContent, 'Seed 550000. You enter floor 1.');
  // a typed seed is kept as typed, trimmed
  assert.equal(game('  hello ').json('seed'), 'hello');
}

// ---- Same seed plus same keys replays the same run ----
{
  const seq = [];
  let x = 7;
  for (let i = 0; i < 400; i++) { x = (x * 1103515245 + 12345) % 2147483648; seq.push(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'Space', 'KeyQ', 'KeyF'][x % 9]); }
  const runs = [game('replay'), game('replay')].map(gr => { for (const k of seq) gr.key(k); return gr.state(); });
  assert.deepEqual(runs[0], runs[1]);
  assert.ok(runs[0].messages.length > 0);
}

// ---- Lit stairs, items and monsters are drawn at their cells in their colours ----
g = game();
{
  const COL = g.json('COL');
  g.texts.length = 0;
  g.setup(['########', '#@.>[.r#', '########']);
  const at = (c) => g.texts.filter(t => t[2] === (c % W) * 16 + 8 && t[3] === Math.floor(c / W) * 16 + 8).map(t => t[0] + t[1]);
  assert.deepEqual(at(W + 3), ['>' + COL['>']]);
  assert.deepEqual(at(W + 4), ['[' + COL['[']]);
  assert.deepEqual(at(W + 6), ['r' + COL.r]);
  assert.deepEqual(at(1), ['#' + COL['#']], 'lit wall above the hero');
}

// ---- Wall bump ----
g = game();
g.setup([
  '##########',
  '#@...g...#',
  '##########',
]);
{
  const before = g.state();
  g.key('ArrowUp');
  assert.deepEqual(g.state(), before, 'wall bump: no move, no monster turn, no log');
  g.key('ArrowLeft');
  assert.deepEqual(g.state(), before);
}

// ---- Open-floor steps: each arrow from the centre, and a NumLock-off numpad arrow (code Numpad8, key ArrowUp) ----
{
  const room = ['#####', '#...#', '#.@.#', '#...#', '#####'], c = 2 * W + 2;
  for (const [k, d] of [['ArrowUp', -W], ['ArrowDown', W], ['ArrowLeft', -1], ['ArrowRight', 1]]) {
    g.setup(room);
    g.key(k);
    assert.equal(g.json('hero.at'), c + d, k);
  }
  g.setup(room);
  const p = g.prevented();
  g.key('Numpad8', { key: 'ArrowUp' });
  assert.equal(g.json('hero.at'), c - W, 'numpad arrow');
  assert.equal(g.prevented(), p + 1, 'numpad arrow prevented');
}

// ---- Chase: visible monster closes in; unseen one stays ----
g.setup([
  '##########',
  '#@..g....#',
  '##########',
  '#.....g..#',
  '##########',
]);
assert.ok(!g.run('vis.has(3 * 60 + 6)'), 'the lower goblin is unseen');
g.key('Space');
assert.deepEqual(g.json('lvl.monsters.map(m => m.at)'), [1 * W + 3, 3 * W + 6]);
g.key('Period');
assert.deepEqual(g.json('lvl.monsters.map(m => m.at)'), [1 * W + 2, 3 * W + 6]);
// now adjacent: it attacks instead of moving, for max(1, 3 - 1) = 2
g.key('Space');
assert.equal(g.json('hero.hp'), 23);
assert.deepEqual(g.json('lvl.monsters.map(m => m.at)'), [1 * W + 2, 3 * W + 6]);
assert.equal(g.json('messages.at(-1)'), 'The goblin hits you for 2.');
// a monster doesn't step onto another monster, and doesn't step if no move lowers the distance
g.setup([
  '#######',
  '#@gg..#',
  '#######',
]);
g.key('Space');
assert.deepEqual(g.json('lvl.monsters.map(m => m.at)'), [W + 2, W + 3]);
// a plain step onto a free cell is followed by a monster turn
g.setup(['##########', '#@...g...#', '##########']);
g.key('ArrowRight');
assert.equal(g.json('hero.at'), W + 2);
assert.equal(g.json('lvl.monsters[0].at'), W + 4);
// a key that types '.' waits, whatever its code
g.setup(['##########', '#@...g...#', '##########']);
g.key('Slash', { key: '.' });
assert.equal(g.json('lvl.monsters[0].at'), W + 4);
// a monster never steps into a wall: up (W+2) would be closer, but it's wall, so it goes left
g.setup(['#####', '#@###', '#.g.#', '#####']);
assert.ok(g.run(`vis.has(${2 * W + 2})`), 'the goblin is seen');
g.key('Space');
assert.equal(g.json('lvl.monsters[0].at'), 2 * W + 1);

// ---- Attack ----
g = game();
g.setup([
  '#####',
  '#@g.#',
  '#####',
]);
g.key('ArrowRight'); // the hero hits for max(1, 5 - 1) = 4: 8 - 4 = 4 left; the goblin replies max(1, 3 - 1) = 2
assert.equal(g.json('lvl.monsters[0].hp'), 4);
assert.equal(g.json('hero.at'), W + 1, 'attacking does not move');
assert.deepEqual(g.json('messages'), ['You hit the goblin for 4.', 'The goblin hits you for 2.']);
g.key('ArrowRight'); // 4 - 4 = 0: dead, so no reply
assert.equal(g.json('lvl.monsters.length'), 0);
assert.equal(g.json('messages.at(-1)'), 'You hit the goblin for 4, killing it.');
assert.equal(g.json('hero.hp'), 23);
// a monster left on exactly 0 hp dies: a 5-hp rat takes max(1, 5 - 0) = 5
g.setup(['#####', '#@r.#', '#####']);
g.run('lvl.monsters[0].hp = 5');
g.key('ArrowRight');
assert.equal(g.json('lvl.monsters.length'), 0);
assert.equal(g.json('messages.at(-1)'), 'You hit the rat for 5, killing it.');
// damage is at least 1: the hero deals max(1, 1 - 2) = 1 to the orc, the orc max(1, 5 - 10) = 1 back
g.run('hero.def = 10; hero.atk = 1; hero.hp = 14');
g.setup(['#####', '#@o.#', '#####']);
g.key('ArrowRight');
assert.equal(g.json('lvl.monsters[0].hp'), 13);
assert.equal(g.json('hero.hp'), 13);
g = game();

// ---- Items ----
g.setup(['########', '#@/[!?.#', '########']);
for (let i = 0; i < 4; i++) g.key('ArrowRight');
assert.deepEqual(g.json('[hero.atk, hero.def, hero.potions, hero.scrolls, lvl.items.length]'), [7, 2, 1, 1, 0]);
assert.deepEqual(g.json('messages'), ['You pick up a sword (+2 attack).', 'You pick up armor (+1 defense).', 'You pick up a potion.', 'You pick up a scroll.']);
assert.equal(g.els.potion.textContent, 'Potion (1)');
assert.equal(g.els.scroll.textContent, 'Scroll (1)');
assert.ok(!g.els.potion.disabled && !g.els.scroll.disabled);
// a pickup step is followed by a monster turn: the goblin three tiles off closes in
g.setup(['########', '#@/.g..#', '########']);
g.key('ArrowRight');
assert.equal(g.json('lvl.items.length'), 0);
assert.equal(g.json('lvl.monsters[0].at'), W + 3);

// ---- Potion ----
g = game();
g.setup(['#########', '#@....g.#', '#########']);
g.key('KeyQ');
assert.equal(g.json('messages.at(-1)'), 'You have no potion.');
g.run('hero.potions = 2');
const goblinAt = () => g.json('lvl.monsters[0].at');
g.key('KeyQ'); // full hp: count kept, no turn
assert.equal(g.json('hero.potions'), 2);
assert.equal(goblinAt(), W + 6);
assert.equal(g.json('messages.at(-1)'), 'You are already at full health.');
g.run('hero.hp = 10');
g.key('KeyQ'); // 10 + min(10, 25 - 10) = 20
assert.deepEqual(g.json('[hero.hp, hero.potions]'), [20, 1]);
assert.equal(goblinAt(), W + 5, 'drinking takes a turn');
g.click('potion'); // capped at max: 20 + min(10, 25 - 20) = 25
assert.deepEqual(g.json('[hero.hp, hero.potions]'), [25, 0]);
assert.equal(g.json('messages.at(-1)'), 'You drink a potion and heal 5.');
assert.ok(g.els.potion.disabled);
// AZERTY: the key labelled Q sends KeyA with key q
g.run('hero.potions = 1; hero.hp = 1; render()');
g.key('KeyA', { key: 'q' });
assert.equal(g.json('hero.hp'), 11);
// and a key that types f reads a scroll
g.setup(['#######', '#@..g.#', '#######']);
g.run('hero.scrolls = 1');
g.key('KeyA', { key: 'f' });
assert.equal(g.json('hero.scrolls'), 0);
assert.equal(g.json('messages.at(-1)'), 'The scroll blasts the goblin for 10, killing it.');

// ---- Scroll: nearest visible monster, ties by list order; none in sight keeps it ----
g = game();
g.setup([
  '###########',
  '#.T...@.o.#',
  '#.........#',
  '###########',
  '#.g.......#',
  '###########',
]);
g.key('KeyF');
assert.equal(g.json('messages.at(-1)'), 'You have no scroll.');
g.run('hero.scrolls = 2; render()');
g.key('KeyF');
assert.deepEqual(g.json('lvl.monsters.map(m => m.hp)'), [24, 4, 8], 'orc at 2 is hit before the troll at 4');
assert.equal(g.json('hero.scrolls'), 1);
assert.equal(g.json('messages.at(-1)'), 'The scroll blasts the orc for 10.');
// tie: orc and troll both at distance 2; setup lists monsters in row-scan order, so the orc is listed first
g.setup([
  '#########',
  '#.o.@.T.#',
  '#########',
]);
g.run('hero.scrolls = 1');
g.click('scroll');
assert.deepEqual(g.json('lvl.monsters.map(m => [m.ch, m.hp])'), [['o', 4], ['T', 24]], 'list order breaks the tie');
// nearest is Euclidean: the orc at (+2,+2) (8) beats the goblin at (+3,0) (9), though the goblin is nearer by Manhattan distance
g.setup([
  '##########',
  '#@..g....#',
  '#........#',
  '#..o.....#',
  '##########',
]);
assert.ok(g.run(`vis.has(${W + 4}) && vis.has(${3 * W + 3})`), 'both seen');
g.run('hero.scrolls = 1');
g.key('KeyF');
assert.deepEqual(g.json('lvl.monsters.map(m => [m.ch, m.hp])'), [['g', 8], ['o', 4]]);
// reading takes a turn: the troll steps closer
g.setup(['#########', '#@..T...#', '#.o.....#', '#########']);
g.run('hero.scrolls = 1');
g.key('KeyF');
assert.deepEqual(g.json('lvl.monsters.map(m => [m.ch, m.hp, m.at])'), [['T', 24, W + 3], ['o', 4, W + 2]]);
// a held F or Q does nothing (nothing used, no turn); a held arrow still moves; fresh presses work
g.setup(['#########', '#@....g.#', '#########']);
g.run('hero.scrolls = 1; hero.potions = 1; hero.hp = 5; render()');
{
  const held = g.state();
  g.key('KeyF', { repeat: true });
  g.key('KeyQ', { repeat: true });
  assert.deepEqual(g.state(), held, 'held F and Q');
  g.key('ArrowRight', { repeat: true });
  assert.equal(g.json('hero.at'), W + 2, 'held arrow');
  g.key('KeyF');
  assert.equal(g.json('hero.scrolls'), 0);
  g.key('KeyQ');
  assert.deepEqual(g.json('[hero.potions, hero.hp]'), [0, 15]);
}
// none visible: kept, no turn
g.setup([
  '#######',
  '#@....#',
  '#######',
  '#.g...#',
  '#######',
]);
g.run('hero.scrolls = 1');
const before = g.state();
g.key('KeyF');
assert.equal(g.json('hero.scrolls'), 1);
assert.equal(g.json('messages.at(-1)'), 'No monster in sight; you keep the scroll.');
assert.deepEqual(g.json('lvl.monsters'), before.lvl.monsters);

// ---- Stairs: next floor from the seed, stats kept, no monster turn ----
g = game('abc');
g.setup(['######', '#.@>g#', '#.r..#', '######']);
g.run('hero.atk = 9; hero.potions = 2; hero.hp = 7');
g.key('ArrowRight');
{
  const st = g.state();
  assert.equal(st.depth, 2);
  assert.deepEqual(st.lvl, g.json('gen("abc", 2)'));
  assert.equal(st.hero.at, st.lvl.start);
  assert.deepEqual([st.hero.hp, st.hero.atk, st.hero.potions], [7, 9, 2]);
  assert.equal(st.messages.at(-1), 'You descend to floor 2.');
  assert.deepEqual(st.seen, g.json('[...fov(lvl.map, hero.at)]').sort((a, b) => a - b), 'seen starts fresh');
  assert.match(g.els.hud.textContent, /^Floor 2 · HP 7\/25 · Atk 9/);
}
// seed s11's floor 2 start sees a monster more than one step away: a monster turn on arrival would move it
g = game('s11');
g.setup(['#####', '#@>.#', '#####']);
g.key('ArrowRight');
{
  const fresh = g.json('gen("s11", 2)');
  assert.ok(g.json('lvl.monsters.some(m => vis.has(m.at) && manhattan(m.at, hero.at) > 1)'), 'a monster in view');
  assert.deepEqual(g.json('lvl.monsters'), fresh.monsters, 'no monster turn on the way down');
  assert.equal(g.json('hero.hp'), 25);
  g.run('monstersTurn()'); // the same check would catch a turn
  assert.notDeepEqual(g.json('lvl.monsters'), fresh.monsters);
}
g = game('abc');
// entering floor 3 from a fresh game builds exactly gen(seed, 3)
g.run('enter(3)');
assert.deepEqual(g.json('lvl'), game('abc').json('gen("abc", 3)'));

// ---- FOV ----
{
  const open = new Array(W * H).fill(0);
  for (let c = 0; c < W * H; c++) { const [x, y] = xy(c); if (!x || !y || x === W - 1 || y === H - 1) open[c] = 1; }
  const from = 15 * W + 30;
  const v = new Set(g.json(`[...fov(${JSON.stringify(open)}, ${from})]`));
  assert.ok(v.has(from));
  assert.ok(v.has(15 * W + 38), 'distance 8');
  assert.ok(!v.has(15 * W + 39), 'distance 9');
  assert.ok(!v.has(21 * W + 36), 'distance sqrt(72)');
  assert.ok(v.has(21 * W + 35), 'distance sqrt(61)');
  // a pillar: the wall itself is visible, the cell behind it is not
  const pillar = open.slice();
  pillar[15 * W + 32] = 1;
  const pv = new Set(g.json(`[...fov(${JSON.stringify(pillar)}, ${from})]`));
  assert.ok(pv.has(15 * W + 32), 'wall visible');
  assert.ok(!pv.has(15 * W + 33) && !pv.has(15 * W + 36), 'behind the wall');
  assert.ok(pv.has(14 * W + 33), 'beside the shadow');
}
// seen persists; a remembered cell is drawn dim with no monster on it
g = game();
g.setup([
  '##################################',
  '#@...............................g#',
  '##################################',
]);
assert.ok(!g.json(`seen.has(${W + 10})`), 'x=10 is beyond sight at the start');
for (let i = 0; i < 20; i++) g.key('ArrowRight');
{
  const COL = g.json('COL'), heroAt = g.json('hero.at');
  assert.ok(g.json('seen.has(61)'), 'start cell still remembered');
  assert.ok(!g.json('vis.has(61)'));
  assert.ok(g.json(`seen.has(${W + 10}) && !vis.has(${W + 10})`), 'revealed mid-walk, now out of view');
  g.run('lvl.monsters[0].at = 62'); // a monster on a remembered, unseen cell
  g.texts.length = 0;
  g.run('render()');
  const at = (c) => g.texts.filter(t => t[2] === (c % W) * 16 + 8 && t[3] === Math.floor(c / W) * 16 + 8);
  assert.deepEqual(at(62).map(t => t[0] + t[1]), ['.' + COL.dim], 'dim floor, no monster');
  assert.deepEqual(at(61).map(t => t[0] + t[1]), ['.' + COL.dim]);
  assert.deepEqual(at(W + 10).map(t => t[0] + t[1]), ['.' + COL.dim], 'revealed mid-walk, drawn dim');
  assert.deepEqual(at(1).map(t => t[0] + t[1]), ['#' + COL.dim], 'remembered wall drawn dim');
  assert.deepEqual(at(heroAt).map(t => t[0] + t[1]), ['@' + COL['@']]);
  // unseen monster didn't move
  g.key('Space');
  assert.equal(g.json('lvl.monsters[0].at'), 62);
}

// ---- Death ----
const deathRoll = { v: 0.25 };
g = game('abc', { Math: Object.assign(Object.create(Math), { random: () => deathRoll.v }) });
g.setup(['######', '#@g..#', '######']);
g.run('hero.hp = 1; hero.potions = 1; hero.scrolls = 1; depth = 4'); // overkill: 1 - max(1, 3 - 1) = -1
g.texts.length = 0;
g.key('Space');
{
  const st = g.state();
  assert.equal(st.hero.hp, -1);
  assert.equal(st.messages.at(-1), 'You die on floor 4.');
  assert.ok(g.texts.some(t => t[0] === 'You died'), 'death banner');
  assert.equal(g.els.status.textContent, 'You died on floor 4. Press R or New run to start again.');
  assert.match(g.els.hud.textContent, /HP 0\/25/);
  assert.ok(g.els.potion.disabled && g.els.scroll.disabled, 'buttons off when dead');
  for (const k of ['ArrowRight', 'ArrowDown', 'Space', 'Period', 'KeyQ', 'KeyF']) g.key(k);
  g.click('potion');
  g.click('scroll');
  assert.deepEqual(g.state(), st, 'game keys ignored when dead');
  g.key('KeyR', { repeat: true });
  assert.deepEqual(g.state(), st, 'held R ignored');
  g.key('KeyR'); // a fresh seed, not 'abc' again
  assert.deepEqual(g.json('[seed, depth, hero.hp, hero.potions]'), ['325000', 1, 25, 0]);
  assert.equal(g.els.seed.value, '325000');
  assert.deepEqual(g.json('lvl'), g.json('gen("325000", 1)'));
  assert.equal(g.els.status.textContent, 'Floor 1. Find the > stairs to go deeper.');
  // the New run button while dead
  g.run('hero.hp = -1; depth = 3; render()');
  deathRoll.v = 0.5;
  g.click('newrun');
  assert.deepEqual(g.json('[seed, depth, hero.hp]'), ['550000', 1, 25]);
  assert.equal(g.els.seed.value, '550000');
  // Enter in the Seed field while dead
  g.run('hero.hp = -1; depth = 3; render()');
  g.els.seed.value = 'fresh';
  g.key('Enter', { target: g.els.seed });
  assert.deepEqual(g.json('[seed, depth, hero.hp]'), ['fresh', 1, 25]);
}
// two adjacent monsters: the first kills, the second doesn't hit a dead hero
g = game();
g.setup(['#####', '#g@g#', '#####']);
g.run('hero.hp = 2'); // the first hit, max(1, 3 - 1) = 2, leaves exactly 0
g.key('Space');
assert.deepEqual(g.json('messages'), ['The goblin hits you for 2.', 'You die on floor 1.']);
// Dvorak-style: a key with another code that types r
g.run('hero.hp = 0; render()');
g.key('KeyP', { key: 'r' });
assert.equal(g.json('hero.hp'), 25);
// the New run button while alive
g.run('hero.hp = 3');
g.click('newrun');
assert.equal(g.json('hero.hp'), 25);

// ---- Log: last 5, newest last ----
g.run('messages = []; for (let i = 1; i <= 7; i++) log("m" + i); render()');
assert.equal(g.els.log.textContent, 'm3\nm4\nm5\nm6\nm7');

// ---- Seed field ----
const seedRoll = { v: 0, n: 0 };
g = game('abc', { Math: Object.assign(Object.create(Math), { random: () => { seedRoll.n++; return seedRoll.v; } }) });
{
  const seedEl = g.els.seed, before = g.state();
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyQ', 'KeyF', 'KeyR']) g.key(k, { target: seedEl });
  assert.deepEqual(g.state(), before, 'typing in the seed field');
  assert.equal(g.prevented(), 0);
  seedEl.value = 'zzz';
  let blurs = 0;
  seedEl.blur = () => blurs++;
  g.key('Enter', { target: seedEl });
  assert.equal(blurs, 1, 'Enter in the seed field hands the keys back');
  assert.equal(g.json('seed'), 'zzz');
  assert.equal(seedRoll.n, 0, 'a typed seed rolls nothing');
  assert.deepEqual(g.json('lvl'), g.json('gen("zzz", 1)'));
  assert.match(g.els.hud.textContent, /Seed zzz$/);
  // with focus gone, the next arrow comes from the page and moves (room 0's centre has floor on every side, and no monster)
  const at0 = g.json('hero.at');
  g.key('ArrowRight');
  assert.equal(g.json('hero.at'), at0 + 1);
  // Enter with a blank field rolls a seed
  seedEl.value = '';
  g.key('Enter', { target: seedEl });
  assert.deepEqual([g.json('seed'), seedEl.value, seedRoll.n], ['100000', '100000', 1]);
  // R and New run roll a fresh seed even with one typed in the field, and write it there
  seedEl.value = 'typed';
  seedRoll.v = 0.999999;
  g.key('KeyR');
  assert.deepEqual([g.json('seed'), seedEl.value], ['999999', '999999']);
  assert.deepEqual(g.json('lvl'), g.json('gen("999999", 1)'));
  assert.match(g.els.hud.textContent, /Seed 999999$/);
  seedEl.value = 'typed';
  seedRoll.v = 0.5;
  g.click('newrun');
  assert.deepEqual([g.json('seed'), seedEl.value], ['550000', '550000']);
  assert.equal(seedRoll.n, 3);
}

// ---- Modifiers ignored; preventDefault only on arrows and Space ----
g = game();
g.setup(['######', '#@...#', '######']);
{
  const before = g.state();
  for (const m of ['ctrlKey', 'altKey', 'metaKey']) { g.key('ArrowRight', { [m]: true }); g.key('KeyR', { [m]: true }); }
  assert.deepEqual(g.state(), before);
  assert.equal(g.prevented(), 0);
  g.key('ArrowRight');
  g.key('Space');
  assert.equal(g.prevented(), 2);
  for (const k of ['Period', 'KeyQ', 'KeyF', 'KeyX', 'Enter', 'Tab']) g.key(k);
  g.key('KeyR');
  assert.equal(g.prevented(), 2);
}

// ---- render() reads state only ----
{
  const before = g.state();
  g.run('render(); render()');
  assert.deepEqual(g.state(), before);
}

console.log('deepdelve: all tests passed');
