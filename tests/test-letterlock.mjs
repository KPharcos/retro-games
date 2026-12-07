// Self-check for letterlock.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-letterlock-word-guess.md.
process.env.TZ = 'Europe/Budapest'; // a DST zone, so the across-DST day count can fail (UTC has no DST); set before any Date is used
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../letterlock.html', import.meta.url), 'utf8');

// ---- Page: one bare <script>, DOM tiles and buttons (no canvas, timers, rAF, audio, assets, emoji or the original's look) ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['setTimeout', 'setInterval', 'requestAnimationFrame', '<canvas', '<audio', 'Audio(', 'src=', 'href=', '@import', 'url(']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.ok(!/wordle/i.test(html), 'original name');
assert.ok(!/green|yellow|gr[ae]y/i.test(html.match(/<style>([\s\S]*?)<\/style>/)[1]), 'original colour names in the CSS');
assert.ok(!/#6aaa64|#c9b458|#787c7e|#538d4e|#b59f3b|#3a3a3c|#86888a/i.test(html), 'original colours');
assert.match(html, /<title>Letterlock<\/title>/);
assert.match(html, /<h1>Letterlock<\/h1>/);
assert.match(html, /id="status" aria-live="polite"/);
for (const [id, v] of [['daily', 'true'], ['random', 'false'], ['hard', 'false']]) assert.match(html, new RegExp(`<button id="${id}" aria-pressed="${v}">`));
assert.match(html, /<details id="stats">/);
assert.match(html, /:focus-visible \{ outline/);
assert.match(html, /@media \(forced-colors: active\) \{[^}]*ButtonText/);
assert.match(html, /\.tile\.present \{[^}]*border-radius: 50%/, 'present tiles round');
assert.match(html, /\.tile\.correct \{[^}]*border: 5px solid[^}]*border-radius: 0/, 'correct tiles square with a thick border');
assert.match(html, /\.tile \{[^}]*transition: background-color/);
assert.match(html, /\.key\.absent \{[^}]*text-decoration: line-through; text-decoration-thickness: 2px;/, 'longhand, so Safari before 26.2 keeps the strike');
const forced = html.match(/@media \(forced-colors: active\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/)[1];
assert.ok(forced.includes('.bar { border: 1px solid CanvasText; }'), 'bars visible in forced colours');
assert.ok(html.indexOf('<div id="status"') < html.indexOf('<details id="stats">'), '#status above the stats panel');
assert.match(html, /<div id="help">[^<]*Blue square: right spot, orange circle: wrong spot, dark: not in word · Leaving a started random game by Random or Daily counts as a loss ·/);

// ---- DOM stub: one persistent element per id (every id must exist in the markup), created elements tracked ----
function makeDoc({ animate = true } = {}) {
  const els = {}, listeners = {}, focused = { el: null }, touches = { sets: 0 }, shakes = [], scrolls = [];
  const node = (id, tag) => {
    const attrs = {}, props = { className: '', open: false };
    let text = '';
    const set = () => { touches.sets++; };
    const el = {
      id, tagName: tag, children: [],
      get textContent() { return text; },
      set textContent(v) { text = String(v); set(); },
      setAttribute(k, v) { attrs[k] = String(v); set(); },
      getAttribute(k) { return attrs[k] ?? null; },
      focus() { focused.el = this; },
      blur() { if (focused.el === this) focused.el = null; },
      scrollIntoView(o) { scrolls.push({ el: this, block: o?.block }); },
      appendChild(c) { this.children.push(c); return c; },
    };
    if (animate) el.animate = function (frames, ms) { shakes.push({ el: this, frames, ms }); };
    for (const k of ['className', 'open']) Object.defineProperty(el, k, { get: () => props[k], set: (v) => { props[k] = v; set(); } });
    if (id) attrs['aria-pressed'] = html.match(new RegExp(`id="${id}" aria-pressed="(\\w+)"`))?.[1]; // markup default
    return el;
  };
  const document = {
    getElementById: (id) => {
      assert.ok(html.includes(`id="${id}"`), `no element with id="${id}"`);
      return (els[id] ??= node(id, html.match(new RegExp(`<(\\w+)[^>]* id="${id}"`))[1].toUpperCase()));
    },
    createElement: (tag) => node(undefined, tag.toUpperCase()),
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  return { document, els, listeners, focused, touches, shakes, scrolls };
}

let queue = [];
const stubMath = Object.assign(Object.create(Math), { random: () => (queue.length ? queue.shift() : 0) });
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });
// "today" is 2026-01-03, day 2
const dateOn = (y, m, d, h = 15) => class extends Date { constructor(...a) { super(...(a.length ? a : [y, m, d, h])); } };
const Today = dateOn(2026, 0, 3);

function game(storage = memStorage({}), { date = Today, animate, matchMedia } = {}) {
  const d = makeDoc({ animate });
  const g = load('../letterlock.html', { document: d.document, Math: stubMath, Date: date, localStorage: storage, ...(matchMedia ? { matchMedia } : {}) });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`));
  const keys = () => d.els.keys.children.flatMap(r => r.children);
  const keyEl = (label) => keys().find(k => k.textContent === label);
  const click = (target) => d.listeners.click({ target });
  const tap = (label) => click(keyEl(label));
  const button = (id) => click(d.document.getElementById(id));
  let prevented = 0;
  const press = (key, o = {}) => d.listeners.keydown({ key, code: o.code ?? (key.length === 1 ? `Key${key.toUpperCase()}` : key), repeat: false, target: null, preventDefault: () => prevented++, ...o });
  const enter = (o = {}) => press('Enter', o);
  const type = (w) => { for (const l of w) press(l); };
  const guess = (w) => { type(w); enter(); };
  const rows = () => d.els.board.children;
  const row = (r) => rows()[r].children.map(t => t.textContent || '_').join('');
  const marks = (r) => rows()[r].children.map(t => t.className.replace('tile', '').trim() || '-');
  const status = () => d.els.status.textContent;
  // a random game with a chosen answer
  const setAnswer = (w) => g.run(`mode = 'random'; answer = '${w}'; guesses = []; typed = ''; render()`);
  return { ...g, ...d, prevented: () => prevented, json, keys, keyEl, click, tap, button, press, enter, type, guess, rows, row, marks, status, setAnswer };
}

// ---- Word list: 550 unique lower-case 5-letter words, strictly ascending; 211 coprime with the count ----
// pinned: any WORDS edit moves every daily word, so the count and these answers change only on purpose, together with the list
let g = game();
const WORDS = g.json('WORDS'), N = WORDS.length;
assert.equal(N, 550, `${N} words`);
assert.equal(new Set(WORDS).size, N, 'unique');
assert.ok(WORDS.every((w, i) => i === 0 || WORDS[i - 1] < w), 'strictly ascending');
assert.equal(WORDS[0], 'about');
assert.ok(WORDS.every(w => /^[a-z]{5}$/.test(w)), 'a-z, 5 letters');
assert.notEqual(N % 211, 0, '211 coprime with N');
assert.equal(g.run('MAX_GUESSES'), 6);

// ---- score: two passes ----
const score = g.run('score'), hardMiss = g.run('hardMiss'), dailyIndex = g.run('dailyIndex');
const sc = (a, b) => [...score(a, b)];
assert.equal(WORDS[dailyIndex(2)], 'spare', 'the 2026-01-03 daily');
assert.deepEqual(sc('crane', 'crane'), Array(5).fill('correct'));
assert.deepEqual(sc('bobby', 'abbey'), ['present', 'absent', 'correct', 'absent', 'correct']);
assert.deepEqual(sc('eerie', 'speed'), ['present', 'present', 'absent', 'absent', 'absent']);
assert.deepEqual(sc('zzzzz', 'crane'), Array(5).fill('absent'));
// reference: correct where equal; a non-correct letter is present while its earlier non-correct copies haven't used up the answer's unmatched ones
const reference = (gs, a) => [...gs].map((l, i) => {
  if (l === a[i]) return 'correct';
  const unmatched = [...a].filter((c, j) => c === l && gs[j] !== c).length;
  const before = [...gs.slice(0, i + 1)].filter((c, j) => c === l && a[j] !== c).length;
  return before <= unmatched ? 'present' : 'absent';
});
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
for (let n = 0; n < 5000; n++) {
  const w = () => Array.from({ length: 5 }, () => 'abcde'[rnd(5)]).join(''); // a small alphabet, so duplicates are common
  const [gs, a] = n % 2 ? [w(), w()] : [WORDS[rnd(N)], WORDS[rnd(N)]];
  assert.deepEqual(sc(gs, a), reference(gs, a), `${gs} vs ${a}`);
}

// ---- hardMiss: greens in place first, then counts of hinted letters ----
assert.equal(hardMiss('crane', [], 'crane'), '');
assert.equal(hardMiss('blank', ['trash'], 'crane'), '2nd letter must be R'); // trash: R, A correct
assert.equal(hardMiss('brand', ['trash'], 'crane'), '');
assert.equal(hardMiss('trace', ['chair'], 'crane'), '1st letter must be C'); // chair: C, A correct
assert.equal(hardMiss('drink', ['beach'], 'crane'), '3rd letter must be A'); // beach: A correct
assert.equal(hardMiss('beach', ['young'], 'crane'), '4th letter must be N'); // young: N correct
assert.equal(hardMiss('pearl', ['stare'], 'crane'), '5th letter must be E'); // stare: A, E correct, R present
assert.equal(hardMiss('crane', ['basic'], 'stone'), 'Guess must contain S'); // basic: S present
assert.equal(hardMiss('sport', ['basic'], 'stone'), '');
assert.equal(hardMiss('stage', ['sheep'], 'eerie'), 'Guess must contain 2 × E'); // sheep: both E present
assert.equal(hardMiss('agent', ['arena'], 'again'), 'Guess must contain 2 × A'); // arena: one A correct, one present

// ---- daily index: 365 days in a row all differ, negatives stay in range ----
const days = Array.from({ length: 365 }, (_, d) => dailyIndex(d));
assert.equal(new Set(days).size, 365);
assert.equal(new Set(Array.from({ length: 365 }, (_, d) => dailyIndex(d - 200))).size, 365);
assert.ok([-1, -500, 0, 10000].every(d => dailyIndex(d) >= 0 && dailyIndex(d) < N));
assert.equal(dailyIndex(1), 211 % N);

// ---- Load: today's daily, 26 letters + Enter + Back, saved stats ----
let store = { 'letterlock-stats': JSON.stringify({ played: 4, wins: 3, dist: [0, 1, 1, 1, 0, 0] }) };
g = game(memStorage(store));
assert.equal(g.run('DAY'), 2);
assert.equal(g.run('mode'), 'daily');
assert.equal(g.run('answer'), WORDS[dailyIndex(2)]);
assert.equal(g.els.mode.textContent, 'Daily #3');
assert.equal(g.els.played.textContent, '4');
assert.equal(g.els.winpct.textContent, '75');
assert.equal(g.els['s-played'].textContent, '4');
assert.equal(g.els['s-pct'].textContent, '75');
assert.equal(g.els['s-wins'].textContent, '3');
assert.deepEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].map(id => g.els[id].textContent), ['0', '1', '1', '1', '0', '0']);
assert.equal(g.els.d2.getAttribute('style'), 'width: 100%');
assert.equal(g.els.d1.getAttribute('style'), 'width: 10%');
assert.equal(g.keys().length, 28);
assert.deepEqual(g.keys().map(k => k.textContent).join(' '), 'Q W E R T Y U I O P A S D F G H J K L Enter Z X C V B N M Back');
assert.equal(g.keyEl('Back').getAttribute('aria-label'), 'Backspace');
assert.equal(g.rows().length, 6);
assert.ok(g.rows().every(r => r.children.length === 5 && r.getAttribute('role') === 'img'));
assert.equal(g.rows()[0].getAttribute('aria-label'), 'Row 1: empty');
assert.equal(g.status(), 'Daily #3: find the five-letter word in 6 guesses.');
assert.equal(g.els.daily.getAttribute('aria-pressed'), 'true');
assert.equal(g.els.random.getAttribute('aria-pressed'), 'false');
assert.equal(g.document.getElementById('stats').open, false);
assert.ok(g.keys().every(k => k.getAttribute('aria-disabled') === 'false'), 'keys enabled at load');
// the daily comes from the local calendar day, whatever the hour
assert.equal(game(memStorage({}), { date: dateOn(2026, 0, 3, 0) }).run('DAY'), 2);
assert.equal(game(memStorage({}), { date: dateOn(2026, 0, 3, 23) }).run('DAY'), 2);
assert.equal(game(memStorage({}), { date: dateOn(2026, 6, 1, 1) }).run('DAY'), 181, 'across a DST change');
assert.equal(game(memStorage({}), { date: dateOn(2027, 0, 1) }).els.mode.textContent, 'Daily #366');

// ---- Typing: keys by click and keydown, upper case, Backspace, sixth letter ignored ----
g = game();
g.setAnswer('crane');
g.tap('C');
g.press('R');
g.press('a', { repeat: true }); // a held letter types again
assert.equal(g.row(0), 'CRA__');
assert.deepEqual(g.marks(0), ['filled', 'filled', 'filled', '-', '-']);
assert.equal(g.rows()[0].getAttribute('aria-label'), 'Row 1: C, R, A');
g.press('Backspace', { code: 'Backspace' });
assert.equal(g.row(0), 'CR___');
g.tap('Back');
g.tap('Back');
g.press('Backspace', { code: 'Backspace' }); // empty row: no-op
assert.equal(g.run('typed'), '');
// a held Backspace erases again on each repeat
g.type('ab');
g.press('Backspace', { code: 'Backspace', repeat: true });
assert.equal(g.row(0), 'A____');
g.press('Backspace', { code: 'Backspace', repeat: true });
assert.equal(g.row(0), '_____');
assert.equal(g.run('typed'), '');
// ignored: Ctrl/Meta/Alt letters, digits, non-letters
for (const ev of [['e', { ctrlKey: true }], ['e', { metaKey: true }], ['e', { altKey: true }], ['e', { ctrlKey: true, altKey: true }], ['1', { code: 'Digit1' }], [' ', { code: 'Space' }], ['é', { code: 'KeyE' }], ['Tab', { code: 'Tab' }]]) g.press(...ev);
assert.equal(g.run('typed'), '');
g.type('cranes');
assert.equal(g.run('typed'), 'crane', 'sixth letter ignored');
// preventDefault only for keys we use
const pv = (...ev) => { const b = g.prevented(); g.press(...ev); return g.prevented() - b; };
assert.equal(pv('x'), 1, 'letter');
assert.equal(pv('Tab', { code: 'Tab' }), 0, 'Tab');
assert.equal(pv('r', { ctrlKey: true }), 0, 'Ctrl+R');
assert.equal(pv('f', { altKey: true }), 0, 'Alt+F');
assert.equal(pv('1', { code: 'Digit1' }), 0, 'digit');

// Render writes only on change
let before = g.touches.sets;
g.run('render(); render()');
assert.equal(g.touches.sets, before, 'render rewrote unchanged DOM');

// ---- Invalid submits keep the letters, shake the row, say why ----
g.setAnswer('crane');
g.type('cran');
g.enter();
assert.equal(g.status(), 'Not enough letters');
assert.equal(g.row(0), 'CRAN_');
assert.equal(g.shakes.length, 1);
assert.equal(g.shakes[0].el, g.rows()[0]);
assert.ok(g.shakes[0].frames.some(f => /translateX\(-?\d+px\)/.test(f.transform)));
g.tap('Back'); g.tap('Back'); g.tap('Back'); g.tap('Back');
g.type('zzzzz');
g.tap('Enter');
assert.equal(g.status(), 'Not in word list');
assert.equal(g.row(0), 'ZZZZZ');
assert.equal(g.shakes.length, 2);
// the same refusal again still changes #status, so aria-live announces it
g.enter();
assert.equal(g.status(), 'Not in word list.');
g.enter();
assert.equal(g.status(), 'Not in word list');
assert.equal(g.shakes.length, 4);
assert.equal(g.json('guesses').length, 0);
// no Element.animate, or reduced motion: no shake, the message still shows
for (const opts of [{ animate: false }, { matchMedia: (q) => ({ matches: q === '(prefers-reduced-motion: reduce)' }) }]) {
  const q = game(memStorage({}), opts);
  q.setAnswer('crane');
  q.guess('cr');
  assert.equal(q.status(), 'Not enough letters');
  assert.equal(q.shakes.length, 0);
}
// motion allowed: shakes
const m = game(memStorage({}), { matchMedia: () => ({ matches: false }) });
m.setAnswer('crane');
m.guess('cr');
assert.equal(m.shakes.length, 1);

// ---- Scored guesses: tiles, row label, keys keep their best mark, status ----
store = {};
g = game(memStorage(store));
g.setAnswer('stone');
g.guess('basic'); // S present
assert.deepEqual(g.marks(0), ['absent', 'absent', 'present', 'absent', 'absent']);
assert.equal(g.row(0), 'BASIC');
assert.equal(g.rows()[0].getAttribute('aria-label'), 'Row 1: B not in word, A not in word, S wrong spot, I not in word, C not in word');
assert.equal(g.status(), 'BASIC: B not in word, A not in word, S wrong spot, I not in word, C not in word. 5 guesses left.');
assert.equal(g.keyEl('S').className, 'key present');
assert.equal(g.keyEl('S').getAttribute('aria-label'), 'S, wrong spot');
assert.equal(g.keyEl('B').className, 'key absent');
assert.equal(g.keyEl('Q').className, 'key');
assert.equal(g.keyEl('Enter').className, 'key wide');
g.guess('sport'); // S correct now
assert.equal(g.keyEl('S').className, 'key correct');
g.guess('basic'); // S present again: key never downgrades
assert.equal(g.keyEl('S').className, 'key correct');
assert.equal(g.keyEl('S').getAttribute('aria-label'), 'S, right spot');
assert.equal(g.status().endsWith('3 guesses left.'), true);
assert.equal(g.json('stats').played, 0, 'no stats mid-game');

// ---- Exact: CRANE in 1 ----
store = {};
g = game(memStorage(store));
g.setAnswer('crane');
g.focused.el = null;
g.guess('crane');
assert.deepEqual(g.marks(0), Array(5).fill('correct'));
assert.equal(g.status(), 'CRANE: C right spot, R right spot, A right spot, N right spot, E right spot. Solved in 1! Played 1, win 100%.');
assert.deepEqual(JSON.parse(store['letterlock-stats']), { played: 1, wins: 1, dist: [1, 0, 0, 0, 0, 0] });
assert.equal(g.document.getElementById('stats').open, true, 'stats open at the end');
assert.equal(g.focused.el, g.els.random, 'focus to Random');
assert.deepEqual(g.scrolls.map(x => [x.el, x.block]), [[g.els.status, 'nearest']], '#status scrolled into view');
let pe = g.prevented();
g.enter({ target: g.els.random, repeat: true });
assert.equal(g.prevented() - pe, 1, 'a held Enter never clicks the focused Random');
assert.equal(g.run('over()'), true, 'finished board kept');
assert.equal(g.els.d1.className, 'bar now', "this game's bar marked");
assert.equal(g.els.d2.className, 'bar');
assert.equal(g.els.played.textContent, '1');
assert.equal(g.els.winpct.textContent, '100');
assert.ok(g.keys().every(k => k.getAttribute('aria-disabled') === 'true'));
assert.equal('letterlock-daily' in store, false, 'random games are not saved');
// After end: letters, Enter, Backspace ignored
before = g.touches.sets;
g.type('abc');
g.tap('D');
g.enter();
g.press('Backspace', { code: 'Backspace' });
g.tap('Back');
g.tap('Enter');
assert.equal(g.touches.sets, before, 'input after the end');
assert.equal(g.json('stats').played, 1);

// ---- Loss: 6 misses; another tab's stats re-read at the end ----
store = { 'letterlock-stats': JSON.stringify({ played: 1, wins: 1, dist: [1, 0, 0, 0, 0, 0] }) };
g = game(memStorage(store));
g.setAnswer('crane');
for (const w of ['basic', 'sport', 'thing', 'mouth', 'judge']) g.guess(w);
assert.equal(g.status().endsWith('1 guess left.'), true);
store['letterlock-stats'] = JSON.stringify({ played: 5, wins: 2, dist: [1, 1, 0, 0, 0, 0] }); // another tab played
g.guess('lucky');
assert.equal(g.json('guesses').length, 6);
assert.match(g.status(), /^LUCKY: .*\. The word was CRANE\. Played 6, win 33%\.$/);
assert.deepEqual(JSON.parse(store['letterlock-stats']), { played: 6, wins: 2, dist: [1, 1, 0, 0, 0, 0] });
assert.equal(g.document.getElementById('stats').open, true);
assert.ok(['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].every(id => g.els[id].className === 'bar'), 'no bar marked on a loss');
g.guess('crane');
assert.equal(g.json('guesses').length, 6, 'guess after a loss');

// ---- Hard mode ----
g = game();
g.button('hard');
assert.equal(g.run('hard'), true);
assert.equal(g.els.hard.getAttribute('aria-pressed'), 'true');
assert.equal(g.focused.el, g.els.hard);
queue = [0];
g.button('random');
assert.equal(g.run('hard'), true, 'a new game keeps the setting');
assert.equal(g.els.hard.getAttribute('aria-pressed'), 'true');
g.setAnswer('crane');
g.guess('trash'); // R and A correct
g.guess('blank');
assert.equal(g.status(), '2nd letter must be R');
assert.equal(g.row(1), 'BLANK', 'letters kept');
assert.equal(g.shakes.length, 1);
assert.equal(g.shakes[0].el, g.rows()[1], 'the second row shakes');
assert.equal(g.json('guesses').length, 1);
for (let i = 0; i < 5; i++) g.tap('Back');
g.guess('brand');
assert.equal(g.json('guesses').length, 2);
// toggling mid-game is refused
g.button('hard');
assert.equal(g.status(), 'Hard mode changes only before the first guess.');
assert.equal(g.run('hard'), true);
g.guess('crane'); // trash then brand: R and A once each, not summed to two
assert.equal(g.run('won()'), true);
g.setAnswer('crane');
g.guess('mouth');
g.guess('trash');
g.guess('mouth');
assert.equal(g.status(), '2nd letter must be R', 'every earlier row counts, not only the first');
g.setAnswer('stone');
g.guess('basic');
g.guess('crane');
assert.equal(g.status(), 'Guess must contain S');
// hard off again before a guess
g.setAnswer('stone');
g.button('hard');
assert.equal(g.run('hard'), false);
assert.equal(g.status(), 'Hard mode off.');
g.guess('basic');
g.guess('crane');
assert.equal(g.json('guesses').length, 2, 'normal mode accepts it');
// a started daily keeps the hard setting it had at its first guess; random games follow the toggle
const dAns = g.run("WORDS[dailyIndex(DAY)]");
const g1 = WORDS.find(w => w !== dAns && score(w, dAns).includes('correct'));
const g2 = WORDS.find(w => w !== dAns && hardMiss(w, [g1], dAns));
store = {};
g = game(memStorage(store));
g.guess(g1); // hard off
g.button('random');
g.button('hard');
assert.equal(g.run('hard'), true);
g.button('daily');
assert.equal(g.els.hard.getAttribute('aria-pressed'), 'false', 'the daily keeps hard off');
g.guess(g2);
assert.equal(g.json('guesses').length, 2, 'hint-breaking guess accepted on the daily');
g.button('random');
assert.equal(g.els.hard.getAttribute('aria-pressed'), 'true', 'random follows the toggle');
assert.deepEqual(Object.keys(JSON.parse(store['letterlock-daily'])), ['day', 'guesses'], 'the setting is not saved');
g = game();
g.button('hard'); // on before the daily's first guess
g.guess(g1);
g.button('random');
g.button('hard');
assert.equal(g.run('hard'), false);
g.button('daily');
assert.equal(g.els.hard.getAttribute('aria-pressed'), 'true', 'the daily keeps hard on');
g.guess(g2);
assert.equal(g.status(), hardMiss(g2, [g1], dAns));
assert.equal(g.json('guesses').length, 1);

// ---- Enter routing: on-screen keys, control buttons ----
g = game();
g.setAnswer('stone');
g.type('cran');
const pvg = (o) => { const b = g.prevented(); g.enter(o); return g.prevented() - b; };
// on a focused on-screen letter: submits, native click prevented
assert.equal(pvg({ target: g.keyEl('Z') }), 1);
assert.equal(g.status(), 'Not enough letters');
assert.equal(g.run('typed'), 'cran', 'no Z typed by a native click');
g.press('e');
assert.equal(pvg({ target: g.keyEl('Q'), code: 'NumpadEnter' }), 1);
assert.equal(g.json('guesses').length, 1, 'NumpadEnter on a key submitted');
// with letters typed: submits on a focused control button, which must not act
g.type('sport');
assert.equal(pvg({ target: g.els.hard }), 1);
assert.equal(g.json('guesses').length, 2);
assert.equal(g.run('hard'), false);
g.type('ba');
assert.equal(pvg({ target: g.els.random }), 1);
assert.equal(g.status(), 'Not enough letters');
assert.equal(pvg({ target: { tagName: 'SUMMARY' } }), 1, 'Statistics summary with letters typed: submits');
assert.equal(g.status(), 'Not enough letters.', 'the repeated refusal differs');
// empty row on a control button: left to the button, except a held Enter's repeat
g.tap('Back'); g.tap('Back');
assert.equal(pvg({ target: g.els.random }), 0);
assert.equal(pvg({ target: g.els.random, repeat: true }), 1, 'held Enter on Random');
assert.equal(pvg({ target: { tagName: 'SUMMARY' } }), 0, 'Statistics summary');
assert.equal(g.json('guesses').length, 2);
// empty row on a focused on-screen letter key: still submits, no native click
assert.equal(pvg({ target: g.keyEl('Z') }), 1);
assert.equal(g.status(), 'Not enough letters');
assert.equal(g.run('typed'), '', 'no Z typed by a native click');
// empty row elsewhere: Not enough letters; held Enter does nothing more
assert.equal(pvg({}), 1);
assert.equal(g.status(), 'Not enough letters.');
g.type('stone');
assert.equal(pvg({ repeat: true }), 1);
assert.equal(g.json('guesses').length, 2, 'held Enter');
g.enter();
assert.equal(g.run('won()'), true);

// ---- Random: uniform over WORDS minus the previous answer; abandon counts as a loss ----
store = {};
g = game(memStorage(store));
const dailyAnswer = g.run('answer');
queue = [0];
g.els.random.focus(); // a click focuses the button
g.button('random');
assert.equal(g.run('answer'), WORDS.filter(w => w !== dailyAnswer)[0]);
assert.equal(g.els.mode.textContent, 'Random');
assert.equal(g.els.random.getAttribute('aria-pressed'), 'true');
assert.equal(g.els.daily.getAttribute('aria-pressed'), 'false');
assert.equal(g.focused.el, null, 'a started game does not keep focus on Random');
assert.equal(g.status(), 'Random word: find it in 6 guesses.');
queue = [0.99999];
g.button('random'); // no guess yet: not counted
assert.equal(g.run('answer'), WORDS.at(-1));
assert.equal(g.json('stats').played, 0);
g.run(`answer = '${WORDS[0]}'`);
queue = [0];
g.button('random');
assert.equal(g.run('answer'), WORDS[1], 'previous answer skipped');
g.run("answer = 'crane'");
g.guess('basic');
queue = [0];
g.button('random');
assert.match(g.status(), /^Abandoned, counted as a loss\. Random word/);
assert.deepEqual(JSON.parse(store['letterlock-stats']), { played: 1, wins: 0, dist: [0, 0, 0, 0, 0, 0] });
assert.equal(g.json('guesses').length, 0);
assert.equal(g.row(0), '_____', 'board cleared');
assert.ok(g.keys().every(k => k.className === 'key' || k.className === 'key wide'), 'key marks cleared');
g.guess('basic');
g.button('daily'); // leaving a started random game for the daily is abandoning too
assert.equal(g.json('stats').played, 2);
assert.match(g.status(), /^Abandoned, counted as a loss\. Daily #3/);
// leaving a finished random game is no abandon
g.button('random');
g.run("answer = 'crane'");
g.guess('crane');
g.button('random');
assert.doesNotMatch(g.status(), /Abandoned/);
assert.ok(g.keys().every(k => k.getAttribute('aria-disabled') === 'false'), 'keys enabled after a finished game');
assert.deepEqual(g.json('stats'), { played: 3, wins: 1, dist: [1, 0, 0, 0, 0, 0] });

// ---- Daily: saved after each guess, restored on reload and on switching back, never counted twice within one browser profile ----
store = {};
g = game(memStorage(store));
const ans = g.run('answer');
const misses = WORDS.filter(w => w !== ans && !w.includes(ans[0]));
g.guess(misses[0]);
g.guess(misses[1]);
assert.deepEqual(JSON.parse(store['letterlock-daily']), { day: 2, guesses: [misses[0], misses[1]] });
g.type('ab');
// reload: same 2 rows scored, typing continues on row 3
g = game(memStorage(store));
assert.deepEqual(g.json('guesses'), [misses[0], misses[1]]);
assert.equal(g.row(1), misses[1].toUpperCase());
assert.ok(g.marks(1).every(c => ['correct', 'present', 'absent'].includes(c)));
assert.equal(g.status(), 'Daily #3 resumed: 2 of 6 guesses used.');
g.press('q');
assert.equal(g.row(2), 'Q____');
// the restored record is copied into memory: a cleared or junk record later can't reopen it
const keep = store['letterlock-daily'];
delete store['letterlock-daily'];
g.button('random');
g.button('daily');
assert.equal(g.json('guesses').length, 2, 'record cleared');
store['letterlock-daily'] = '{junk';
g.button('random');
g.button('daily');
assert.equal(g.json('guesses').length, 2, 'record overwritten');
store['letterlock-daily'] = keep;
// Daily -> Random -> Daily: restored, not abandoned
g.button('random');
assert.doesNotMatch(g.status(), /Abandoned/);
g.button('daily');
assert.equal(g.json('guesses').length, 2);
assert.equal(g.run('answer'), ans);
assert.equal(g.json('stats').played, 0);
// finish it: counted once
g.guess(ans);
assert.equal(g.run('won()'), true);
assert.deepEqual(JSON.parse(store['letterlock-stats']), { played: 1, wins: 1, dist: [0, 0, 1, 0, 0, 0] });
assert.equal(g.status().includes('Solved in 3!'), true);
// reload a finished daily: board finished, stats not re-counted, input ignored
g = game(memStorage(store));
assert.equal(g.run('over()'), true);
assert.equal(g.row(2), ans.toUpperCase());
assert.deepEqual(g.marks(2), Array(5).fill('correct'));
assert.equal(g.status(), 'Daily #3 is finished. Random gives another word.');
assert.equal(g.json('stats').played, 1);
before = g.touches.sets;
g.guess('crane');
g.tap('A');
assert.equal(g.touches.sets, before, 'input on a finished daily');
g.button('random');
g.button('daily');
assert.equal(g.json('stats').played, 1, 'switching back does not re-count');
assert.equal(g.els.d3.className, 'bar now');
// a lost daily says the word on reload
const lost = { 'letterlock-daily': JSON.stringify({ day: 2, guesses: misses.slice(0, 6) }) };
g = game(memStorage(lost));
assert.equal(g.status(), `Daily #3 is finished: the word was ${ans.toUpperCase()}. Random gives another word.`);
// another day, junk or a bad shape: fresh daily
for (const v of [JSON.stringify({ day: 1, guesses: [misses[0]] }), '{junk', 'null', '7', JSON.stringify({ day: 2, guesses: 'basic' }),
  JSON.stringify({ day: 2, guesses: ['zzzzz'] }), JSON.stringify({ day: 2, guesses: misses.slice(0, 7) }), JSON.stringify({ day: 2, guesses: [ans, misses[0]] }), JSON.stringify({ day: '2', guesses: [misses[0]] })]) {
  const f = game(memStorage({ 'letterlock-daily': v }));
  assert.deepEqual(f.json('guesses'), [], v);
  assert.equal(f.status(), 'Daily #3: find the five-letter word in 6 guesses.', v);
}
// hard mode can't change on a resumed daily with guesses
g = game(memStorage({ 'letterlock-daily': JSON.stringify({ day: 2, guesses: [misses[0]] }) }));
g.button('hard');
assert.equal(g.run('hard'), false);
assert.equal(g.status(), 'Hard mode changes only before the first guess.');

// ---- Storage failures: zeros at load, play continues, in-memory values kept ----
const boom = () => { throw new Error('SecurityError'); };
for (const storage of [{ getItem: boom, setItem: boom }, { getItem: () => '{junk', setItem() {} }, { getItem: () => '[1,2]', setItem() {} }, null,
  { getItem: () => JSON.stringify({ played: 2, wins: 3, dist: [3, 0, 0, 0, 0, 0] }), setItem() {} }, { getItem: () => JSON.stringify({ played: 2, wins: 1, dist: [0, 0, 0, 0, 0] }), setItem() {} },
  { getItem: () => JSON.stringify({ played: 2, wins: 1, dist: [0, 0, 0, 0, 0, 0] }), setItem() {} }, { getItem: () => JSON.stringify({ played: 2, wins: 1, dist: [2, -1, 0, 0, 0, 0] }), setItem() {} }, { getItem: () => JSON.stringify({ played: 1.5, wins: 0, dist: [0, 0, 0, 0, 0, 0] }), setItem() {} }, { getItem: () => JSON.stringify({ played: -1, wins: 0, dist: [0, 0, 0, 0, 0, 0] }), setItem() {} }]) {
  const b = game(storage);
  assert.deepEqual(b.json('stats'), { played: 0, wins: 0, dist: [0, 0, 0, 0, 0, 0] });
  assert.equal(b.els.played.textContent, '0');
  b.setAnswer('crane');
  b.guess('crane');
  assert.equal(b.run('won()'), true);
  assert.deepEqual(b.json('stats'), { played: 1, wins: 1, dist: [1, 0, 0, 0, 0, 0] });
}
// blocked storage: stats keep counting in memory, and the daily stays in memory across mode switches
const blocked = game({ getItem: boom, setItem: boom });
const bAns = blocked.run('answer');
blocked.guess(WORDS.find(w => w !== bAns));
blocked.button('random');
blocked.button('daily');
assert.equal(blocked.json('guesses').length, 1, 'daily kept in memory');
for (let i = 1; i <= 2; i++) {
  blocked.setAnswer('crane');
  blocked.guess('crane');
  assert.equal(blocked.json('stats').played, i);
}
// a shorter stored record never beats the in-memory daily (writes failing)
const short = { 'letterlock-daily': JSON.stringify({ day: 2, guesses: [misses[0]] }) };
const sd = game({ getItem: (k) => short[k] ?? null, setItem: boom });
sd.guess(misses[1]);
sd.button('random');
sd.button('daily');
assert.deepEqual(sd.json('guesses'), [misses[0], misses[1]]);
// reads work, writes throw: the end still counts from the stored value
const ro = game({ getItem: (k) => (k === 'letterlock-stats' ? JSON.stringify({ played: 3, wins: 1, dist: [1, 0, 0, 0, 0, 0] }) : null), setItem: boom });
ro.setAnswer('crane');
ro.guess('crane');
assert.deepEqual(ro.json('stats'), { played: 4, wins: 2, dist: [2, 0, 0, 0, 0, 0] });
// only the two keys are written
const persist = {};
const p = game(memStorage(persist));
p.guess(WORDS.find(w => w !== p.run('answer')));
p.setAnswer('crane');
p.guess('crane');
assert.deepEqual(Object.keys(persist).sort(), ['letterlock-daily', 'letterlock-stats']);
assert.equal(game(memStorage(persist)).els.played.textContent, '1', 'stats persist across loads');

console.log('letterlock ok');
