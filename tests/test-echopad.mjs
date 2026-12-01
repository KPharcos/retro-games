// Self-check for echopad.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-echopad-memory-game.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../echopad.html', import.meta.url), 'utf8');

// Page: one bare <script>, DOM buttons (no canvas, timers, audio files or assets), aria-live status, Start, Strict checkbox
assert.equal(html.match(/<script/g).length, 1);
for (const banned of ['setTimeout', 'setInterval', '<canvas', '<audio', 'Audio(', 'src=', 'href=', '<img', 'url(']) assert.ok(!html.includes(banned), banned);
assert.ok(!/simon/i.test(html), 'named-game branding');
assert.match(html, /<title>Echopad<\/title>/);
assert.match(html, /id="status" aria-live="polite"/);
assert.match(html, /id="pads" role="group" aria-label="[^"]+"/);
assert.match(html, /<button id="start">Start<\/button>/);
assert.match(html, /<input type="checkbox" id="strict" checked autocomplete="off">/);
assert.match(html, /requestAnimationFrame\(frame\)/);
assert.match(html, /#panel\[hidden\] \{ display: none; \}/); // the panel's display: flex would beat `hidden`
// the board's width is also capped by the viewport height, so all pads fit on a landscape phone
assert.match(html, /#game-container \{ width: min\(400px, 94vw, max\(220px, calc\(100vh - 190px\)\)\);/);
// colour per position (p0-p3 are top left, top right, bottom left, bottom right): coral, teal, violet, amber
for (const [p, c] of [['p0', '#ff7f6b'], ['p1', '#2ec4b6'], ['p2', '#9b6dff'], ['p3', '#ffb627']]) assert.ok(html.includes(`.${p} { --c: ${c}; }`), p);
// lit look: the colour layer sits behind the digit and goes full strength when lit
assert.match(html, /isolation: isolate;/);
assert.match(html, /\.pad\.lit::before \{ opacity: 1; filter: brightness\(1\.25\); \}/);
assert.match(html, /\.pad\.lit \{ color: #1b1a2b; \}/); // dark digit on a lit pad: white is unreadable on bright amber

// DOM stub: one persistent element per id (every id must exist in the markup); `w.n` counts every DOM write
function makeDoc() {
  const els = {}, listeners = {}, w = { n: 0, looks: 0 }, f = { el: null }; // f.el: document.activeElement
  const node = (id, tag) => {
    let text = '', cls = '', hidden, inert;
    const attrs = {};
    return {
      id, tag, children: [],
      get textContent() { return text; },
      set textContent(v) { text = String(v); w.n++; },
      get className() { return cls; },
      set className(v) { cls = v; w.n++; },
      get hidden() { return hidden; },
      set hidden(v) { hidden = v; w.n++; },
      get inert() { return inert; },
      set inert(v) { inert = v; w.n++; },
      setAttribute(k, v) { attrs[k] = String(v); w.n++; },
      getAttribute(k) { return attrs[k] ?? null; },
      appendChild(c) { this.children.push(c); return c; },
      // a browser won't focus #start inside the hidden panel, or a pad inside the inert board
      focus() { if ((this === els.start && els.panel?.hidden) || (els.pads?.children.includes(this) && els.pads.inert)) return; f.el = this; },
      blur() { if (f.el === this) f.el = null; },
    };
  };
  const document = {
    getElementById: (id) => {
      w.looks++;
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      return (els[id] ??= node(id));
    },
    createElement: (tag) => node(undefined, tag),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    get activeElement() { return f.el; },
  };
  return { document, els, listeners, w, f };
}

// Math.random: queued values first, then `rdef`
let rq = [], rdef = 0;
const stubMath = Object.assign(Object.create(Math), { random: () => (rq.length ? rq.shift() : rdef) });
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });

// AudioContext stub: every finished tone lands in `tones` as {hz, type, ms, env, to (the gain's output)}; `ctxs` holds each context made; starts suspended
let tones = [], ctxs = [];
class FakeAudio {
  constructor() { this.currentTime = 2; this.destination = { dest: true }; this.resumes = 0; this.state = 'suspended'; ctxs.push(this); }
  resume() { this.resumes++; this.state = 'running'; return Promise.resolve(); }
  createGain() {
    const env = [];
    const g = { env, gain: { setValueAtTime: (v, t) => env.push(['set', v, t]), linearRampToValueAtTime: (v, t) => env.push(['ramp', v, t]) }, connect: (d) => { g.to = d; return d; } };
    return g;
  }
  createOscillator() {
    const ctx = this;
    const o = {
      type: 'sine', frequency: { value: 0 },
      connect: (g) => { o.g = g; return g; },
      start: (t) => { o.t0 = t; },
      stop: (t) => tones.push({ hz: o.frequency.value, type: o.type, ms: Math.round((t - o.t0) * 1000), env: o.g.env, to: o.g.to, t0: o.t0 - ctx.currentTime }),
    };
    return o;
  }
}
const hzs = () => tones.map(t => t.hz);

function game(globals = {}) {
  const d = makeDoc(), rafs = [];
  const g = load('../echopad.html', { document: d.document, Math: stubMath, requestAnimationFrame: (fn) => rafs.push(fn), AudioContext: FakeAudio, ...globals });
  d.document.getElementById('start'); d.document.getElementById('strict'); // so tests reach them as d.els.*; the script looks up `start` only to focus it
  d.els.strict.checked = true;
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`));
  const pad = (i) => g.run(`padEls[${i}]`);
  let prevented = 0;
  const down = (i, button = 0) => d.listeners.pointerdown({ target: pad(i), button });
  const click = (target, detail = 1) => d.listeners.click({ target, detail });
  const key = (code, mods = {}) => d.listeners.keydown({ code, repeat: false, preventDefault: () => prevented++, ...mods });
  const text = (id) => d.els[id].textContent;
  const lit = () => g.run('lit()');
  const step = (ms, chunk = 10) => { for (let k = 0; k < ms / chunk; k++) g.run(`step(${chunk})`); };
  const toInput = () => { for (let k = 0; k < 10000 && g.run('phase') === 'show'; k++) g.run('step(10)'); assert.equal(g.run('phase'), 'input'); };
  const strict = (on) => { d.els.strict.checked = on; d.listeners.change({ target: d.els.strict }); };
  return { ...g, ...d, rafs, json, pad, down, click, key, text, lit, step, toInput, strict, prevented: () => prevented };
}
const fresh = (globals) => { tones = []; ctxs = []; rq = []; rdef = 0; return game(globals); };

// ---- Open page: ready, panel with Start and a how-to, Round 0, Best 0, four labelled pad buttons ----
let g = fresh();
assert.equal(g.run('phase'), 'ready');
assert.deepEqual([g.text('round'), g.text('best'), g.text('status')], ['0', '0', '']);
assert.deepEqual([g.els.panel.hidden, g.els.pads.inert], [false, true]);
assert.ok(g.text('message').includes('repeat the pattern'));
assert.equal(g.els.pads.children.length, 4);
assert.deepEqual(g.els.pads.children.map(b => [b.tag, b.className, b.textContent, b.getAttribute('aria-label')]), [
  ['button', 'pad p0', '1', 'Pad 1, top left'], ['button', 'pad p1', '2', 'Pad 2, top right'],
  ['button', 'pad p2', '3', 'Pad 3, bottom left'], ['button', 'pad p3', '4', 'Pad 4, bottom right'],
]);
assert.match(html, /\.pad\.lit \{ box-shadow: 0 0 24px var\(--c\); \}/); // the glow keeps the pad colour, not the white digit's
assert.equal(g.rafs.length, 1);
assert.equal(ctxs.length, 0, 'AudioContext made before a gesture');

// ---- Locked input: presses in ready, show and over do nothing ----
const locked = (x) => {
  const before = x.json('[phase, seq, pos, timer, played, flashPad]'), n = tones.length;
  for (let i = 0; i < 4; i++) { x.down(i); x.click(x.pad(i), 0); }
  for (const code of ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad4']) x.key(code);
  assert.deepEqual(x.json('[phase, seq, pos, timer, played, flashPad]'), before);
  assert.equal(tones.length, n, 'tone from a locked press');
};
locked(g);

// ---- Start: click, Space, Enter, NumpadEnter; one random pad; panel hidden; AudioContext made or resumed ----
rq = [0.6]; // floor(0.6 * 4) = 2
g.click(g.els.start);
assert.deepEqual(g.json('[phase, seq, pos]'), ['show', [2], 0]);
assert.deepEqual([g.els.panel.hidden, g.els.pads.inert, g.text('round'), g.text('status')], [true, false, '1', 'Round 1: watch']);
assert.deepEqual([ctxs.length, ctxs[0].resumes], [1, 1]);
locked(g); // during show
g.click(g.els.start); // a second Start while playing does nothing
assert.deepEqual(g.json('[phase, seq, timer]'), ['show', [2], 0]);
for (const code of ['Space', 'Enter', 'NumpadEnter']) {
  g = fresh();
  rq = [0.99];
  g.key(code);
  assert.deepEqual([g.run('phase'), g.json('seq'), g.prevented()], ['show', [3], 1], code);
  g.key(code); // not ready/over: no restart, not prevented
  assert.deepEqual([g.run('timer'), g.prevented()], [0, 1]);
}
g = fresh();
g.key('Space', { repeat: true }); g.key('Enter', { ctrlKey: true }); g.key('Space', { shiftKey: true }); g.key('Enter', { metaKey: true }); g.key('Enter', { altKey: true });
assert.deepEqual([g.run('phase'), g.prevented()], ['ready', 5], 'repeat and chords prevented and ignored');
// Space on the focused Strict checkbox toggles it natively and does not start
g.key('Space', { target: g.els.strict });
assert.deepEqual([g.run('phase'), g.prevented()], ['ready', 5]);
// each start-key chord is prevented (so a focused Start or pad gets no native click) and changes nothing; the plain key still works
const chords = [['Enter', { ctrlKey: true }], ['Enter', { altKey: true }], ['Space', { shiftKey: true }]];
g = fresh();
for (const [code, mods] of chords) {
  const pv = g.prevented();
  g.key(code, mods);
  assert.deepEqual([g.run('phase'), g.prevented()], ['ready', pv + 1], code);
}
g.key('Enter');
assert.equal(g.run('phase'), 'show');
g.toInput();
const pv = g.prevented();
for (const [code, mods] of chords) g.key(code, mods);
assert.deepEqual([g.json('[phase, pos]'), g.prevented()], [['input', 0], pv + 3]);
g.key('Enter'); // plain Enter on a focused pad is left to its native click, which presses it
g.key('KeyF', { ctrlKey: true }); g.key('Digit1', { ctrlKey: true }); // other chords stay with the browser (find, tab switch)
assert.equal(g.prevented(), pv + 3);
// Space / Enter on a focused #start moves focus to pad 1 (the panel hides #start); other focus is left alone
for (const code of ['Enter', 'Space']) {
  g = fresh();
  g.els.start.focus();
  g.key(code);
  assert.equal(g.f.el, g.pad(0), code);
}
// a mouse click on Start moves no focus: a focused pad would let a stray Space press it
g = fresh();
g.els.start.focus();
g.click(g.els.start);
assert.deepEqual([g.run('phase'), g.f.el === g.els.start], ['show', true]);
g = fresh();
g.els.strict.focus();
g.key('Enter');
assert.deepEqual([g.run('phase'), g.f.el === g.els.strict], ['show', true]);
// a mouse click on Strict (box or label: detail 1) takes focus off it so Space starts; a keyboard toggle (detail 0) keeps it
g = fresh();
g.els.strict.focus();
g.click(g.els.strict, 0);
assert.equal(g.f.el, g.els.strict);
g.click(g.els.strict, 1);
assert.equal(g.f.el, null);
// random pad per Math.random value
for (const [r, p] of [[0, 0], [0.2499, 0], [0.25, 1], [0.5, 2], [0.75, 3], [0.9999, 3]]) {
  g = fresh(); rq = [r]; g.key('Enter');
  assert.deepEqual(g.json('seq'), [p], String(r));
}

// ---- Playback: 800 ms lead-in, ON 600 lit with its tone, then input when it goes dark ----
g = fresh();
rq = [0]; g.key('Space');
g.run('step(100); step(100); step(100); step(100); step(100); step(100); step(100); step(99)');
assert.deepEqual([g.lit(), tones.length], [-1, 0]);
g.run('step(1)');
assert.deepEqual([g.lit(), g.run('phase')], [0, 'show']);
assert.deepEqual(tones.map(({ hz, type, ms }) => ({ hz, type, ms })), [{ hz: 330, type: 'sine', ms: 600 }]);
g.run('step(100); step(100); step(100); step(100); step(100); step(99)');
assert.deepEqual([g.lit(), g.run('phase'), tones.length], [0, 'show', 1]);
g.run('step(1)');
assert.deepEqual(g.json('[phase, pos]'), ['input', 0]);
assert.equal(g.lit(), -1);
g.run('render()');
assert.equal(g.text('status'), 'Round 1: your turn');

// a late frame into an item plays only the lit time left, so the tone ends with the light
g = fresh();
g.key('Enter');
tones = [];
g.run('step(799); step(51)');
assert.deepEqual([g.lit(), tones.map(t => t.ms)], [0, [550]]);
g.run('step(549)');
assert.equal(g.lit(), 0);
g.run('step(1)');
assert.equal(g.lit(), -1);

// a tone envelope: attack from 0, release ramp to 0 exactly at stop, so no click; starts now
g = fresh();
g.key('Enter');
g.run('step(800)');
const env = tones[0].env;
assert.deepEqual(env[0], ['set', 0, 2]);
assert.ok(env[1][0] === 'ramp' && env[1][1] > 0 && env[1][2] > 2 && env[1][2] <= 2.02, 'audible attack'); // ramps up just after the start
assert.deepEqual(env[2].slice(0, 2), ['set', env[1][1]]); // holds the peak until the release
assert.equal(tones[0].to, ctxs[0].destination, 'gain not connected to the speakers');
assert.deepEqual(env.at(-1), ['ramp', 0, 2.6]);
assert.ok(env.at(-2)[2] < 2.6 && env.at(-2)[2] >= 2.55, 'short release');
assert.equal(tones[0].t0, 0);

// ---- Same pad twice: two lights, two tones, a dark gap between; trace in 50 ms steps ----
g = fresh();
g.key('Enter');
g.run('seq = [2, 2]; playback()');
tones = [];
const trace = [];
for (let t = 50; t <= 2400 && g.run('phase') === 'show'; t += 50) { g.run('step(50)'); trace.push([t, g.lit()]); }
const want = [];
for (let t = 50; t <= 2200; t += 50) want.push([t, t >= 800 && t < 1400 || t >= 1600 && t < 2200 ? 2 : -1]);
assert.deepEqual(trace, want);
assert.deepEqual([g.run('phase'), hzs()], ['input', [494, 494]]);

// ---- Correct press: 250 ms tone and flash, pos + 1 ----
g = fresh();
g.key('Enter');
g.run('seq = [1, 3, 0]; playback()');
g.toInput();
tones = [];
g.down(1);
assert.deepEqual(g.json('[phase, pos]'), ['input', 1]);
assert.deepEqual(tones.map(({ hz, type, ms }) => ({ hz, type, ms })), [{ hz: 392, type: 'sine', ms: 250 }]);
assert.deepEqual([g.lit(), g.pad(1).className], [1, 'pad p1 lit']);
g.run('step(100); step(100); step(49)');
assert.equal(g.lit(), 1);
g.run('step(1)');
assert.equal(g.lit(), -1);
g.key('Digit4');
assert.deepEqual([g.run('pos'), hzs().at(-1)], [2, 587]);

// ---- Round complete: best saved, one pad appended, show from the lead-in; the flash finishes first ----
let store = {};
g = fresh({ localStorage: memStorage(store) });
rq = [0]; g.key('Enter');
g.toInput();
rq = [0.5];
g.key('Numpad1');
assert.deepEqual(g.json('[phase, seq, pos, timer, best]'), ['show', [0, 2], 1, 0, 1]);
assert.deepEqual([store['echopad-best'], g.text('best'), g.text('round'), g.text('status')], ['1', '1', '2', 'Round 2: watch']);
assert.equal(g.lit(), 0, 'press flash');
g.run('step(100); step(100); step(50)');
assert.equal(g.lit(), -1, 'flash over before playback');
g.run('step(100); step(100); step(100); step(100); step(100); step(49)');
assert.equal(g.lit(), -1, 'lead-in');
g.run('step(1)');
assert.equal(g.lit(), 0);
g.toInput();
assert.equal(g.run('pos'), 0);

// ---- Wrong press, Strict on: error tone, over, panel message; best is the last round fully repeated ----
tones = [];
rq = [0.75];
g.key('Digit1'); g.key('Digit3'); // completes round 2
assert.deepEqual([g.json('seq'), g.run('best'), store['echopad-best']], [[0, 2, 3], 2, '2']);
g.toInput();
g.key('Digit1'); g.key('Digit2'); // wrong on round 3
assert.equal(g.run('phase'), 'over');
assert.deepEqual([tones.at(-1).hz, tones.at(-1).type, tones.at(-1).ms], [110, 'sawtooth', 500]);
assert.deepEqual([g.els.panel.hidden, g.els.pads.inert], [false, true]);
assert.equal(g.text('message'), 'Wrong pad! You reached round 3. Best: 2.');
assert.equal(g.text('status'), g.text('message'));
locked(g); // during over
// End lock: Start and Enter do nothing for 500 ms of step time, then Start begins a fresh game
assert.equal(g.run('lock'), 500);
g.run('step(499)');
g.click(g.els.start); g.key('Enter');
assert.deepEqual(g.json('[phase, lock]'), ['over', 1]);
g.run('step(1)');
const ctx0 = ctxs[0];
rq = [0.25]; g.click(g.els.start);
assert.deepEqual(g.json('[phase, seq, pos, retry]'), ['show', [1], 0, false]);
assert.deepEqual([ctxs.length, ctx0.resumes, g.text('round'), g.els.panel.hidden], [1, 2, '1', true], 'one context, resumed on each Start');

// ---- Wrong press, Strict off: error tone, same sequence replays from the lead-in, round unchanged ----
g = fresh();
g.strict(false);
assert.equal(g.run('strict'), false);
g.key('Enter');
g.run('seq = [3, 1]; playback()');
g.toInput();
g.key('Digit4');
tones = [];
g.key('Digit4'); // wrong: 1 expected
assert.deepEqual(g.json('[phase, seq, timer, played, pos]'), ['show', [3, 1], 0, -1, 1]);
assert.deepEqual(tones.map(({ hz, type, ms }) => ({ hz, type, ms })), [{ hz: 110, type: 'sawtooth', ms: 500 }]);
assert.deepEqual([g.text('status'), g.text('round'), g.els.panel.hidden], ['Wrong pad. Round 2 again: watch', '2', true]);
locked(g);
g.step(800);
assert.deepEqual([g.lit(), hzs().at(-1)], [3, 587]);
g.toInput();
assert.deepEqual([g.run('pos'), hzs().slice(1)], [0, [587, 392]]);
g.run('render()');
assert.equal(g.text('status'), 'Round 2: your turn');
g.key('Digit4'); g.key('Digit2'); // round passes after a retry
assert.deepEqual(g.json('[phase, seq.length, best, retry]'), ['show', 3, 2, false]);
assert.equal(g.text('status'), 'Round 3: watch');
// Strict read at the moment of the mistake: switch it on mid-game
g.toInput();
g.strict(true);
g.key('Digit1'); // seq[0] is 3
assert.equal(g.run('phase'), 'over');
// and off mid-game, from the default on
g = fresh();
g.key('Enter');
g.toInput();
g.strict(false);
g.key('Digit2');
assert.deepEqual(g.json('[phase, retry]'), ['show', true]);
// a new game clears `retry`: game over after a Strict-off replay, then Start shows plain round text
g.toInput();
g.strict(true);
g.key('Digit2');
assert.deepEqual(g.json('[phase, retry]'), ['over', true]);
g.run('step(500)');
g.key('Enter');
assert.deepEqual([g.run('retry'), g.text('status')], [false, 'Round 1: watch']);

// ---- Game over from a focused pad moves focus to Start (the pads go inert); focus elsewhere is left alone ----
g = fresh();
g.key('Enter');
g.toInput();
g.pad(0).focus();
g.key('Digit3');
assert.deepEqual([g.run('phase'), g.f.el === g.els.start], ['over', true]);
g = fresh();
g.key('Enter');
g.toInput();
g.els.strict.focus();
g.key('Digit3');
assert.deepEqual([g.run('phase'), g.f.el === g.els.strict], ['over', true]);

// ---- Round 6 and later: 400 ms on, 150 ms gap ----
for (const [n, on, gap] of [[5, 600, 200], [6, 400, 150], [9, 400, 150]]) {
  g = fresh();
  g.key('Enter');
  g.run(`seq = Array(${n}).fill(0).map((_, i) => i % 4); playback()`);
  tones = [];
  const lights = [];
  let prev = -1;
  for (let t = 10; g.run('phase') === 'show'; t += 10) {
    g.run('step(10)');
    const l = g.lit();
    if (l !== prev) lights.push([t, l]);
    prev = l;
    if (g.run('phase') === 'input') assert.equal(t, 800 + n * (on + gap) - gap, `input opens at round ${n}`);
  }
  const exp = [];
  for (let k = 0; k < n; k++) exp.push([800 + k * (on + gap), k % 4], [800 + k * (on + gap) + on, -1]);
  assert.deepEqual(lights, exp, `round ${n}`);
  assert.deepEqual(tones.map(t => t.ms), Array(n).fill(on));
}
// reaching round 6 by play switches the speed
g = fresh();
g.key('Enter');
g.run('seq = [0, 0, 0, 0, 0]; playback()');
assert.deepEqual(g.json('timing()'), [600, 200]);
g.toInput();
for (let k = 0; k < 5; k++) g.key('Digit1');
assert.deepEqual(g.json('[seq.length, timing()]'), [6, [400, 150]]);

// ---- Four distinct pad tones; the error tone differs from all of them ----
g = fresh();
g.key('Enter');
g.run('seq = [0, 1, 2, 3]; playback()');
g.toInput();
tones = [];
for (const code of ['Digit1', 'Digit2', 'Digit3', 'Digit4']) g.key(code);
const padHz = hzs();
assert.deepEqual(padHz, [330, 392, 494, 587]);
assert.ok(tones.every(t => t.type === 'sine'));
g.toInput();
g.key('Digit2'); // wrong: seq[0] is pad 1
const err = tones.at(-1);
assert.equal(err.type, 'sawtooth');
assert.ok(!padHz.includes(err.hz));

// ---- Keys: Digit1-4 and Numpad1-4 are pads 1-4; other keys, repeats and chords ignored ----
for (const [code, i] of [['Digit1', 0], ['Digit2', 1], ['Digit3', 2], ['Digit4', 3], ['Numpad1', 0], ['Numpad2', 1], ['Numpad3', 2], ['Numpad4', 3]]) {
  g = fresh();
  g.key('Enter');
  g.run(`seq = [${i}, 0]; playback()`);
  g.toInput();
  g.key(code);
  assert.equal(g.run('pos'), 1, code);
}
g = fresh();
g.key('Enter');
g.toInput();
for (const mods of [{ repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }]) g.key('Digit1', mods);
for (const code of ['Digit5', 'Digit0', 'Numpad5', 'KeyA', 'Space', 'Enter']) g.key(code);
assert.deepEqual(g.json('[phase, pos]'), ['input', 0]);

// ---- Pointer and keyboard clicks: pointerdown (button 0) presses; click only with detail 0; never twice ----
g = fresh();
g.key('Enter');
g.run('seq = [1, 1, 1, 0]; playback()');
g.toInput();
g.down(1, 2); // right button
g.click(g.pad(1)); // pointer click alone
assert.equal(g.run('pos'), 0);
g.down(1); g.click(g.pad(1)); // press then its click: once
assert.equal(g.run('pos'), 1);
g.click(g.pad(1), 0); // Enter / Space on a focused pad
assert.equal(g.run('pos'), 2);

// ---- Storage: best read at load (reload after round 3 shows 3); missing, junk or throwing storage reads as 0 ----
store = {};
g = fresh({ localStorage: memStorage(store) });
g.key('Enter');
g.run('seq = [0, 0, 0]; playback()');
g.toInput();
for (let k = 0; k < 3; k++) g.key('Digit1');
assert.equal(store['echopad-best'], '3');
g = fresh({ localStorage: memStorage(store) });
assert.deepEqual([g.run('best'), g.text('best')], [3, '3']);
g.key('Enter'); g.toInput(); g.key('Digit1'); // round 1 does not lower it
assert.deepEqual([store['echopad-best'], g.run('best')], ['3', 3]);
// another tab raised the record to 5 after load: round 4 here keeps it and raises the in-memory best
store['echopad-best'] = '5';
g.run('seq = [0, 0, 0, 0]; playback()');
g.toInput();
for (let k = 0; k < 4; k++) g.key('Digit1');
assert.deepEqual([store['echopad-best'], g.run('best'), g.text('best')], ['5', 5, '5']);
assert.deepEqual(Object.keys(store), ['echopad-best']);
const boom = () => { throw new Error('SecurityError'); };
for (const globals of [{}, { localStorage: { getItem: () => 'junk', setItem() {} } }, { localStorage: { getItem: boom, setItem: boom } }]) {
  g = fresh(globals);
  assert.equal(g.run('best'), 0);
  g.key('Enter'); g.toInput(); g.key('Digit1');
  assert.deepEqual([g.run('best'), g.text('best')], [1, '1']);
}

// ---- No Web Audio: the game plays silently ----
for (const AudioContext of [undefined, class { constructor() { throw new Error('NotAllowed'); } },
  class { resume() { return Promise.resolve(); } createOscillator() { throw new Error('closed'); } }]) {
  g = fresh({ AudioContext });
  g.key('Enter');
  g.toInput();
  g.key('Digit1');
  assert.deepEqual(g.json('[phase, seq.length]'), ['show', 2]);
  g.toInput();
  g.key('Digit2');
  assert.equal(g.run('phase'), 'over');
}

// ---- render() writes only what changed, and is read-only ----
g = fresh();
g.key('Enter');
g.run('seq = [2, 0]; playback()');
g.step(900);
const state = g.json('[phase, seq, pos, timer, played, flashPad, flashLeft, retry, best, strict]');
g.run('render()');
assert.deepEqual(g.json('[phase, seq, pos, timer, played, flashPad, flashLeft, retry, best, strict]'), state);
let n = g.w.n;
g.run('render()');
assert.equal(g.w.n, n, 'render rewrote unchanged DOM');

// ---- rAF: re-queues, caps dt at 100 ms, renders only when what it shows changes ----
g = fresh();
g.key('Enter');
g.rafs[0](1000); // first frame: no step
assert.deepEqual([g.rafs.length, g.run('timer')], [2, 0]);
g.rafs[1](6000); // a 5 s gap counts as 100 ms
assert.equal(g.run('timer'), 100);
n = g.w.n;
const looks = g.w.looks;
for (let k = 2; k < 8; k++) g.rafs[k](6000 + (k - 1) * 100); // timer 700: still in the lead-in
assert.deepEqual([g.w.n, g.w.looks, g.run('timer')], [n, looks, 700], 'frame rendered with nothing changed');
g.rafs[8](6800); // 800: pad lights
assert.equal(g.pad(0).className, 'pad p0 lit');
n = g.w.n;
for (let k = 9; k < 14; k++) g.rafs[k](6800 + (k - 8) * 100); // up to 1300: still lit
assert.deepEqual([g.w.n, g.run('timer')], [n, 1300]);
g.rafs[14](7400); // 1400: dark, input
assert.deepEqual([g.pad(0).className, g.run('phase'), g.text('status')], ['pad p0', 'input', 'Round 1: your turn']);
assert.deepEqual([g.els.panel.hidden, g.els.pads.inert], [true, false], 'board locked during input');
assert.equal(g.rafs.length, 16); // each of the 15 frames queued the next
// short frames step by their real interval
g = fresh();
g.key('Enter');
g.rafs[0](1000); g.rafs[1](1016); g.rafs[2](1032);
assert.equal(g.run('timer'), 32);

// the press flash ends through frame during input: the pad loses `lit` and the DOM is written
g = fresh();
g.key('Enter');
g.run('seq = [1, 3]; playback()');
g.toInput();
g.rafs[0](1000); // first frame: no step
g.key('Digit2');
assert.equal(g.pad(1).className, 'pad p1 lit');
g.rafs[1](1100); g.rafs[2](1200);
assert.equal(g.pad(1).className, 'pad p1 lit');
n = g.w.n;
g.rafs[3](1300); // 300 ms after the press
assert.ok(g.pad(1).className === 'pad p1' && g.w.n > n, 'flash end not rendered');

// ---- A context suspended after Start is resumed on a pad press ----
g = fresh();
g.key('Enter');
g.run('seq = [0, 0, 0]; playback()');
g.toInput();
g.key('Digit1');
assert.deepEqual([ctxs[0].resumes, ctxs[0].state], [1, 'running'], 'no resume while running');
ctxs[0].state = 'suspended';
g.key('Digit1');
assert.deepEqual([ctxs[0].resumes, ctxs[0].state, tones.at(-1).hz], [2, 'running', 330]);
ctxs[0].state = 'interrupted';
let rejected = 0;
ctxs[0].resume = () => (rejected++, Promise.reject(new Error('InvalidStateError')));
g.key('Digit1'); // a rejected resume is swallowed and the round still completes
assert.deepEqual([rejected, g.run('seq.length')], [1, 4]);

console.log('all echopad tests passed');
