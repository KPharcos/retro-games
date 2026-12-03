// Self-check for boxpush.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-boxpush-box-pushing-puzzle.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../boxpush.html', import.meta.url), 'utf8');

// ---- Page: one bare <script>, labelled canvas, the controls; no loop, timers, audio, assets or emoji ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['requestAnimationFrame', 'setTimeout', 'setInterval', '<audio', 'Audio(', 'AudioContext', 'src=', 'href=', '@import', 'url(', 'pointerdown', 'touchstart']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.ok(!/sokoban/i.test(html), 'product name in page');
assert.match(html, /<title>Boxpush<\/title>/);
assert.match(html, /<canvas id="board" width="432" height="384" role="img" aria-label="[^"]+"><\/canvas>/);
assert.match(html, /<div id="status" aria-live="polite"><\/div>/);
assert.match(html, /<button id="undo">Undo<\/button>/);
assert.match(html, /<button id="restart">Restart<\/button>/);
for (let i = 1; i <= 5; i++) assert.match(html, new RegExp(`<button id="lv${i}">Level ${i}</button>`));
assert.match(html, /:focus-visible \{ outline/);

// ---- Stubs ----
// one persistent element per id (every id must exist in the markup); writes counts textContent writes;
// the canvas context records fillText strings in texts, and fillRect / strokeRect / arc as [name, fillStyle, strokeStyle, ...args] in calls
function makeDoc() {
  const els = {}, listeners = {}, writes = {}, texts = [], calls = [], pen = {};
  const ctx = new Proxy({}, {
    get: (_, k) => (...a) => {
      if (k === 'fillText') texts.push(a[0]);
      if (k === 'fillRect' || k === 'strokeRect' || k === 'arc') calls.push([k, pen.fillStyle, pen.strokeStyle, ...a]);
    },
    set: (_, k, v) => { pen[k] = v; return true; },
  });
  const node = (id) => {
    let text = '';
    writes[id] = 0;
    return {
      id, className: '',
      get textContent() { return text; },
      set textContent(v) { text = String(v); writes[id]++; },
      getContext: () => ctx,
    };
  };
  const document = {
    getElementById: (id) => {
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      return (els[id] ??= node(id));
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  return { document, els, listeners, writes, texts, calls };
}

function memStorage(init = {}) {
  const data = { ...init };
  return { data, sets: 0, getItem(k) { return k in data ? data[k] : null; }, setItem(k, v) { this.sets++; data[k] = String(v); } };
}
const throwing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };

function game(globals = {}) {
  const d = makeDoc();
  const g = load('../boxpush.html', { document: d.document, ...globals });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`)); // arrays cross the vm boundary badly
  let prevented = 0;
  // e.key as a US layout with NumLock on gives it: '3' for Digit3 / Numpad3, 'z' for KeyZ, the code itself for arrows
  const keyOf = (code) => /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1] ?? (code.startsWith('Key') ? code.slice(3).toLowerCase() : code);
  const key = (code, o = {}) => d.listeners.keydown({ code, key: keyOf(code), repeat: false, preventDefault: () => prevented++, ...o });
  const click = (id) => d.listeners.click({ target: d.document.getElementById(id) });
  const state = () => json('{ level, player, boxes, pushes, moves: history.length, solved: solved() }');
  return { ...g, ...d, prevented: () => prevented, json, key, click, state };
}

// ---- parse ----
let g = game();
const parse = (rows) => g.json(`parse(${JSON.stringify(rows)})`);
assert.deepEqual(parse(['#####', '#@$.#', '#####']), { w: 5, h: 3, walls: [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14], goals: [8], boxes: [7], player: 6 });
// * is box + goal, + is player + goal, ragged rows padded to the widest
const p2 = parse(['####', '#+*#', '#$  #', '####']);
assert.equal(p2.w, 5);
assert.equal(p2.player, 6);
assert.deepEqual(p2.goals, [6, 7]);
assert.deepEqual(p2.boxes, [7, 11]);
for (const [bad, why] of [
  [['#  $.#'], /one player, found 0/], [['#@@$$..#'], /one player, found 2/], // the second has 2 boxes and 2 goals: only the player rule fires
  [['#@$$.#'], /2 boxes and 1 goals/], [['#@$..#'], /1 boxes and 2 goals/], [['#@ #'], /0 boxes and 0 goals/],
  [['#@$.-#'], /Unknown level symbol "-"/], [['#@$.\t#'], /Unknown level symbol "\\t"/], [['#@$.x#'], /Unknown level symbol "x"/],
]) assert.throws(() => g.run(`parse(${JSON.stringify(bad)})`), why, bad.join());

// ---- opening page: level 1, HUD, buttons ----
assert.deepEqual(g.state(), { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false });
assert.equal(g.els.hud.textContent, 'Level 1/5 · Moves: 0 · Pushes: 0 · Best: none');
assert.equal(g.els.status.textContent, 'Level 1. Push every box onto a goal.');
for (let i = 1; i <= 5; i++) {
  assert.equal(g.els[`lv${i}`].textContent, `Level ${i}`);
  assert.equal(g.els[`lv${i}`].className, i === 1 ? 'current' : '');
}
assert.equal(g.json('LEVELS.length'), 5);
// the drawn floor of level 1 is exactly the walkable inside; the outside corner (24) is not in it
assert.deepEqual(g.json('[...floor].sort((a, b) => a - b)'), [7, 8, 9, 10, 13, 14, 15, 16, 21, 22, 27, 28]);
assert.ok(!g.json('floor.has(24)'));

// ---- drawing, through the recorded canvas calls: level 1 is 6x6, so it sits at (72, 48) on the 432x384 canvas ----
{
  const gd = game(), COL = gd.json('COL');
  const px = (c) => [72 + (c % 6) * 48, 48 + Math.floor(c / 6) * 48];
  gd.run('boxes = [27, 14]; render()'); // 27 is the goal, 14 the box's start; the player is at 7
  gd.calls.length = 0;
  gd.run('render()');
  const at = (k, style, ...args) => gd.calls.findIndex(([n, f, s, ...a]) => n === k && (k === 'strokeRect' ? s : f) === style && JSON.stringify(a) === JSON.stringify(args));
  // one floor-coloured fillRect per floor cell, at its cell
  const floorRects = gd.calls.filter(([n, f]) => n === 'fillRect' && f === COL.floor).map(([, , , ...a]) => a);
  assert.deepEqual(floorRects, gd.json('[...floor]').map(c => [...px(c), 48, 48]));
  // the unplaced box: plain colour at its cell, no goal-coloured centre
  const [bx, by] = px(14);
  assert.ok(at('fillRect', COL.box, bx + 5, by + 5, 38, 38) >= 0, 'unplaced box');
  assert.ok(at('fillRect', COL.goal, bx + 19, by + 19, 10, 10) < 0, 'no centre on an unplaced box');
  // the placed box: done colour plus a goal-coloured centre
  const [gx, gy] = px(27);
  const placed = at('fillRect', COL.done, gx + 5, gy + 5, 38, 38);
  assert.ok(placed >= 0, 'placed box');
  assert.ok(at('fillRect', COL.goal, gx + 19, gy + 19, 10, 10) > placed, 'goal-coloured centre on a placed box');
  // the goal ring comes after the player disc and before the box fills
  const [ppx, ppy] = px(7);
  const disc = at('arc', COL.player, ppx + 24, ppy + 24, 16, 0, 2 * Math.PI);
  const ring = at('strokeRect', COL.goal, gx + 14, gy + 14, 20, 20);
  assert.ok(disc >= 0 && ring > disc, 'ring after the player');
  assert.ok(ring < placed && ring < at('fillRect', COL.box, bx + 5, by + 5, 38, 38), 'ring before the boxes');
  // walls: a wall-coloured cell and one lighter top band per wall cell, never a floor-coloured rect there
  const walls = gd.json('lv.walls'), rects = (style) => gd.calls.filter(([n, f]) => n === 'fillRect' && f === style).map(([, , , ...a]) => a);
  assert.deepEqual(rects(COL.wall), walls.map(c => [...px(c), 48, 48]));
  assert.deepEqual(rects(COL.wallTop), walls.map(c => [px(c)[0] + 3, px(c)[1] + 3, 42, 20]));
  for (const c of walls) assert.ok(at('fillRect', COL.floor, ...px(c), 48, 48) < 0, `floor colour on wall ${c}`);
  // a player standing on a goal with no box: the goal ring is drawn over the disc
  gd.run('player = 27; boxes = [14]');
  gd.calls.length = 0;
  gd.run('render()');
  const standing = at('arc', COL.player, gx + 24, gy + 24, 16, 0, 2 * Math.PI);
  assert.ok(standing >= 0 && at('strokeRect', COL.goal, gx + 14, gy + 14, 20, 20) > standing, 'ring over the standing player');
  // every level, level 5's 9x8 included, draws inside the 432x384 canvas
  for (let i = 0; i < 5; i++) {
    gd.calls.length = 0;
    gd.run(`level = ${i}; reset(); render()`);
    const drawn = gd.calls.filter(([n]) => n === 'fillRect' || n === 'strokeRect');
    assert.ok(drawn.length > 1, `level ${i + 1} drew`);
    for (const [n, , , x, y, w, h] of drawn) assert.ok(x >= 0 && y >= 0 && x + w <= 432 && y + h <= 384, `level ${i + 1} ${n} ${[x, y, w, h]} off the canvas`);
  }
}

// ---- moves on level 1: ['######','#@   #','# $  #','###  #','  #. #','  ####'], w 6 ----
g.key('ArrowUp'); // wall
g.key('ArrowLeft'); // wall
assert.deepEqual(g.state(), { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false });
assert.equal(g.prevented(), 2, 'arrows prevent default even when blocked');
g.key('ArrowDown'); // walk
assert.deepEqual(g.state(), { level: 0, player: 13, boxes: [14], pushes: 0, moves: 1, solved: false });
assert.equal(g.els.hud.textContent, 'Level 1/5 · Moves: 1 · Pushes: 0 · Best: none');
g.key('ArrowRight', { repeat: true }); // push: a held arrow repeats
assert.deepEqual(g.state(), { level: 0, player: 14, boxes: [15], pushes: 1, moves: 2, solved: false });
g.key('ArrowRight');
assert.deepEqual(g.state(), { level: 0, player: 15, boxes: [16], pushes: 2, moves: 3, solved: false });
g.key('ArrowRight'); // box ahead, wall beyond: blocked push
assert.deepEqual(g.state(), { level: 0, player: 15, boxes: [16], pushes: 2, moves: 3, solved: false });
g.key('ArrowLeft'); // walking away never pulls the box
assert.deepEqual(g.state(), { level: 0, player: 14, boxes: [16], pushes: 2, moves: 4, solved: false });
assert.equal(g.json('history.length'), 4);
// modifiers are ignored entirely
g.key('ArrowRight', { ctrlKey: true });
g.key('ArrowRight', { altKey: true });
g.key('ArrowRight', { metaKey: true });
assert.equal(g.state().player, 14);

// render() only reads state
const before = g.json('{ level, player, boxes, pushes, history, note, best, floor: [...floor] }');
g.run('render()');
assert.deepEqual(g.json('{ level, player, boxes, pushes, history, note, best, floor: [...floor] }'), before);

// undo to the start, extra Z does nothing; Z repeats while held
g.key('KeyZ');
assert.deepEqual(g.state(), { level: 0, player: 15, boxes: [16], pushes: 2, moves: 3, solved: false });
g.key('KeyZ', { repeat: true });
g.key('KeyZ', { repeat: true });
g.key('KeyZ', { repeat: true });
assert.deepEqual(g.state(), { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false });
g.key('KeyZ');
assert.deepEqual(g.state(), { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false });
g.click('undo');
assert.equal(g.state().moves, 0);
// the Undo button: a push undone puts the box back
g.key('ArrowDown'); g.key('ArrowRight');
g.click('undo');
assert.deepEqual(g.state(), { level: 0, player: 13, boxes: [14], pushes: 0, moves: 1, solved: false });
// QWERTZ: the key labelled Z sends code KeyY with key 'z' (Shift gives 'Z'); a plain KeyY 'y' does nothing
g.key('ArrowRight');
g.key('KeyY');
assert.equal(g.state().moves, 2);
g.key('KeyY', { key: 'z' });
assert.equal(g.state().moves, 1);
g.key('ArrowRight');
g.key('KeyY', { key: 'Z', repeat: true });
assert.equal(g.state().moves, 1);

// restart: R mid-level, a held R is ignored, the button works
g.key('ArrowRight');
g.key('KeyR', { repeat: true });
assert.equal(g.state().moves, 2);
g.key('KeyR');
assert.deepEqual(g.state(), { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false });
assert.equal(g.json('history.length'), 0);
// Dvorak / Colemak: the key labelled R sends another code but types r; held, it still does nothing
g.key('ArrowRight');
g.key('KeyP', { key: 'r', repeat: true });
g.key('KeyO', { key: 'R', repeat: true });
assert.equal(g.state().moves, 1);
g.key('KeyP', { key: 'r' });
assert.deepEqual(g.state(), { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false });
g.key('ArrowRight');
g.click('restart');
assert.deepEqual(g.state(), { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false });
g.key('ArrowRight');
g.key('KeyR', { ctrlKey: true }); // Ctrl+R stays the browser's reload: not prevented, not handled
assert.equal(g.state().moves, 1);
assert.equal(g.prevented(), 15, 'only the 15 arrow presses so far were prevented');
// the loaded level's key or button keeps the move and its history
const attempt = g.json('{ level, player, boxes, pushes, history }');
g.key('Digit1');
g.key('Numpad1');
g.click('lv1');
assert.deepEqual(g.json('{ level, player, boxes, pushes, history }'), attempt);
assert.equal(g.els.hud.textContent, 'Level 1/5 · Moves: 1 · Pushes: 0 · Best: none');
g.key('KeyR');

// two boxes in a row can't be pushed: level 2 middle row '# $@$ #' with a box set beside another
g.key('Digit2');
g.run('boxes = [16, 17]; player = 18'); // row 2 of w 7: cells 15..19 are floor, boxes at 16 and 17
g.key('ArrowLeft');
assert.deepEqual(g.state(), { level: 1, player: 18, boxes: [16, 17], pushes: 0, moves: 0, solved: false });
g.key('KeyR');

// ---- level select ----
g.key('Digit3');
assert.equal(g.state().level, 2);
assert.equal(g.els.hud.textContent, 'Level 3/5 · Moves: 0 · Pushes: 0 · Best: none');
assert.equal(g.els.lv3.className, 'current');
assert.equal(g.els.lv1.className, '');
g.key('ArrowLeft');
g.key('Numpad3'); // the loaded level: the attempt is kept
assert.equal(g.state().moves, 1);
g.click('lv5'); // each click renders: HUD, current class and status follow
assert.equal(g.state().level, 4);
const playing5 = 'Level 5. Push every box onto a goal.';
const clicked = (hud, status = playing5) => {
  assert.equal(g.els.hud.textContent, `Level 5/5 · Moves: ${hud} · Pushes: 0 · Best: none`);
  assert.equal(g.els.lv5.className, 'current');
  assert.equal(g.els.lv3.className, '');
  assert.equal(g.els.status.textContent, status);
};
clicked(0);
g.key('ArrowUp');
clicked(1);
g.click('undo');
clicked(0);
g.key('ArrowUp');
g.click('restart');
clicked(0);
for (const [code, o] of [['Digit6', {}], ['Digit0', {}], ['Digit2', { repeat: true }], ['Digit2', { ctrlKey: true }], ['Numpad2', { altKey: true }]]) {
  g.key(code, o);
  assert.equal(g.state().level, 4, code);
}
g.listeners.click({ target: { id: 'status' } }); // a click elsewhere does nothing
g.listeners.click({ target: null });
assert.equal(g.state().level, 4);
// NumLock off: Numpad2 sends key ArrowDown and must not pick level 2 (nor move: its code isn't an arrow)
g.key('Numpad2', { key: 'ArrowDown' });
assert.deepEqual([g.state().level, g.state().moves], [4, 0]);
g.key('Digit2', { key: 'é' }); // AZERTY: the unshifted number row types symbols, and Digit codes are trusted
assert.equal(g.state().level, 1);
g.key('Numpad1');
assert.equal(g.state().level, 0);
assert.equal(g.els.status.textContent, 'Level 1. Push every box onto a goal.');

// ---- BFS solver: each level solvable, optimal move counts strictly rising ----
const DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function solve(lv) {
  const wall = new Set(lv.walls), goals = new Set(lv.goals);
  const step = (c, [dx, dy]) => {
    const x = c % lv.w + dx, y = Math.floor(c / lv.w) + dy;
    return x < 0 || x >= lv.w || y < 0 || y >= lv.h || wall.has(y * lv.w + x) ? -1 : y * lv.w + x;
  };
  const start = { player: lv.player, boxes: [...lv.boxes].sort((a, b) => a - b), path: [], pushes: 0 };
  const seen = new Set([`${start.player}|${start.boxes}`]);
  let frontier = [start];
  while (frontier.length) {
    const nextFrontier = [];
    for (const s of frontier) {
      if (s.boxes.every(b => goals.has(b))) return s;
      for (const [code, d] of Object.entries(DIRS)) {
        const t = step(s.player, d);
        if (t < 0) continue;
        let boxes = s.boxes, pushed = 0;
        if (boxes.includes(t)) {
          pushed = 1;
          const u = step(t, d);
          if (u < 0 || boxes.includes(u)) continue;
          boxes = boxes.map(b => (b === t ? u : b)).sort((a, b) => a - b);
        }
        const k = `${t}|${boxes}`;
        if (seen.has(k)) continue;
        seen.add(k);
        nextFrontier.push({ player: t, boxes, path: [...s.path, code], pushes: s.pushes + pushed });
      }
    }
    frontier = nextFrontier;
  }
  return null;
}
const OPTIMAL = [[6, 1], [16, 2], [23, 3], [41, 4], [43, 4]];
const paths = [], pathPushes = [];
for (let i = 0; i < 5; i++) {
  const lv = g.json(`parse(LEVELS[${i}])`);
  assert.equal(lv.boxes.length, OPTIMAL[i][1], `level ${i + 1} boxes`);
  // fits the 432x384 canvas at 48 px cells; every box and goal is reachable; the reachable area is enclosed
  assert.ok(lv.w * 48 <= 432 && lv.h * 48 <= 384, `level ${i + 1} fits`);
  const inside = g.json(`[...reach(parse(LEVELS[${i}]))]`);
  for (const c of [...lv.boxes, ...lv.goals]) assert.ok(inside.includes(c), `level ${i + 1} cell ${c} reachable`);
  for (const c of inside) {
    const x = c % lv.w, y = Math.floor(c / lv.w);
    assert.ok(x > 0 && x < lv.w - 1 && y > 0 && y < lv.h - 1, `level ${i + 1} cell ${c} on the edge`);
  }
  const sol = solve(lv);
  assert.ok(sol, `level ${i + 1} solvable`);
  const path = sol.path;
  pathPushes.push(sol.pushes);
  assert.equal(path.length, OPTIMAL[i][0], `level ${i + 1} optimal moves`);
  if (i) assert.ok(path.length > paths[i - 1].length, `level ${i + 1} harder`);
  paths.push(path);
}

// ---- solve and records ----
const BEST = 'boxpush-best';
const play = (h, i, path = paths[i]) => { h.key(`Digit${i + 1}`); h.key('KeyR'); for (const k of path) h.key(k); }; // R: the loaded level's digit keeps its attempt

let store = memStorage();
g = game({ localStorage: store });
g.texts.length = 0;
g.run('render()');
assert.ok(!g.texts.includes('Solved!'), 'no banner mid-level');
play(g, 0);
assert.equal(g.state().solved, true);
assert.equal(g.state().moves, 6);
assert.equal(store.data[BEST], '[6,null,null,null,null]');
assert.equal(store.sets, 1);
assert.equal(g.els.status.textContent, `Level 1 solved in 6 moves and ${g.state().pushes} pushes. New record!`);
assert.equal(g.els.hud.textContent, `Level 1/5 · Moves: 6 · Pushes: ${g.state().pushes} · Best: 6`);
assert.equal(g.els.lv1.textContent, 'Level 1 (6)');
assert.ok(g.texts.includes('Solved!'));
// solved: arrows and the loaded level's key and button change nothing; Z, R, Restart, Undo and the other levels still work
const frozen = g.state();
for (const k of Object.keys(DIRS)) g.key(k);
g.key('Digit1');
g.click('lv1');
assert.deepEqual(g.state(), frozen);
assert.equal(g.els.status.textContent, `Level 1 solved in 6 moves and ${frozen.pushes} pushes. New record!`);
g.key('KeyZ');
assert.equal(g.state().solved, false);
assert.equal(g.els.status.textContent, 'Level 1. Push every box onto a goal.');
g.texts.length = 0;
g.run('render()');
assert.ok(!g.texts.includes('Solved!'), 'banner gone after undo');
g.key(paths[0].at(-1)); // solve again, same count: not a record, no write
assert.equal(g.state().solved, true);
assert.equal(store.sets, 1);
assert.equal(g.els.status.textContent, `Level 1 solved in 6 moves and ${g.state().pushes} pushes. Record: 6 moves.`);
const start1 = { level: 0, player: 7, boxes: [14], pushes: 0, moves: 0, solved: false };
const fresh1 = 'Level 1/5 · Moves: 0 · Pushes: 0 · Best: 6';
const resolve = () => {
  for (const k of paths[0]) g.key(k);
  assert.equal(g.state().solved, true);
  assert.equal(g.els.hud.textContent, `Level 1/5 · Moves: 6 · Pushes: ${frozen.pushes} · Best: 6`);
};
g.key('KeyR'); // from solved
assert.deepEqual(g.state(), start1);
assert.equal(g.els.hud.textContent, fresh1);
assert.equal(g.els.status.textContent, 'Level 1. Push every box onto a goal.');
resolve();
g.click('restart');
assert.deepEqual(g.state(), start1);
assert.equal(g.els.hud.textContent, fresh1);
resolve();
g.click('undo'); // the solving move is always a push
assert.deepEqual([g.state().level, g.state().moves, g.state().pushes, g.state().solved], [0, 5, frozen.pushes - 1, false]);
assert.equal(g.els.hud.textContent, `Level 1/5 · Moves: 5 · Pushes: ${frozen.pushes - 1} · Best: 6`);
g.key(paths[0].at(-1));
assert.equal(g.state().solved, true);
g.click('lv2');
assert.deepEqual(g.state(), { level: 1, player: 17, boxes: [16, 18], pushes: 0, moves: 0, solved: false });
assert.equal(g.els.hud.textContent, 'Level 2/5 · Moves: 0 · Pushes: 0 · Best: none');
assert.deepEqual([g.els.lv1.className, g.els.lv2.className], ['', 'current']);
assert.equal(g.els.status.textContent, 'Level 2. Push every box onto a goal.');
assert.equal(store.sets, 1, 'equal re-solves never write');
// a worse solve: walk right and back first
g.key('KeyR');
play(g, 0, ['ArrowRight', 'ArrowLeft', ...paths[0]]);
assert.equal(g.state().moves, 8);
assert.equal(store.sets, 1);
assert.match(g.els.status.textContent, /in 8 moves .*Record: 6 moves\.$/);
// status is written only when its text changes
const w = g.writes.status;
g.run('render()'); g.run('render()');
assert.equal(g.writes.status, w);

// reload: the button shows the record (acceptance)
g = game({ localStorage: store });
assert.equal(g.els.lv1.textContent, 'Level 1 (6)');
assert.equal(g.els.lv2.textContent, 'Level 2');
assert.match(g.els.hud.textContent, /Best: 6$/);
assert.deepEqual(g.json('best'), [6, null, null, null, null]);

// another tab solved more: merged (lower of each pair) and kept on write
store = memStorage({ [BEST]: '[9,null,null,null,null]' });
g = game({ localStorage: store });
store.data[BEST] = '[7,20,null,null,50]'; // after load
play(g, 1);
assert.deepEqual(JSON.parse(store.data[BEST]), [7, 16, null, null, 50]);
assert.deepEqual(g.json('best'), [7, 16, null, null, 50]);
// another tab's record beats this solve: no write, in-memory best merged
store.data[BEST] = '[3,16,null,null,50]';
const sets = store.sets;
play(g, 0);
assert.equal(store.sets, sets);
assert.deepEqual(g.json('best'), [3, 16, null, null, 50]);
assert.match(g.els.status.textContent, /Record: 3 moves\.$/);

// junk storage reads as null; junk entries read as null
for (const junk of ['not json', '{}', '"abc"', '5', '[0,-2,1.5,"7",true]', 'null']) {
  g = game({ localStorage: memStorage({ [BEST]: junk }) });
  assert.deepEqual(g.json('best'), [null, null, null, null, null], junk);
}
g = game({ localStorage: memStorage({ [BEST]: '[4,"x",null,12]' }) });
assert.deepEqual(g.json('best'), [4, null, null, 12, null]);
// blocked or missing storage: all null, a solve still updates the in-memory best
for (const globals of [{ localStorage: throwing }, {}]) {
  g = game(globals);
  assert.deepEqual(g.json('best'), [null, null, null, null, null]);
  play(g, 0);
  assert.equal(g.state().solved, true);
  assert.deepEqual(g.json('best'), [6, null, null, null, null]);
  assert.match(g.els.status.textContent, /New record!$/);
  play(g, 1); // storage still reads all null: lower(6, null) must keep level 1's record
  assert.deepEqual(g.json('best'), [6, 16, null, null, null]);
  assert.match(g.els.hud.textContent, /^Level 2\/5 .*Best: 16$/);
  assert.equal(g.els.lv1.textContent, 'Level 1 (6)');
  assert.equal(g.els.lv2.textContent, 'Level 2 (16)');
}

// every level plays through the page's own rules along the solver's path
g = game({ localStorage: memStorage() });
for (let i = 0; i < 5; i++) {
  play(g, i);
  assert.equal(g.state().solved, true, `level ${i + 1} solved in page`);
  assert.equal(g.state().moves, OPTIMAL[i][0]);
  assert.equal(g.state().pushes, pathPushes[i], `level ${i + 1} pushes match the solver`);
}
assert.deepEqual(g.json('best'), OPTIMAL.map(([m]) => m));

console.log('boxpush: all tests passed');
