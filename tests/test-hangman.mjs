// Self-check for hangman.html: runs its <script> in node:vm with a stub DOM and asserts the rules in spec-hangman-word-game.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../hangman.html', import.meta.url), 'utf8');

// ---- Page: one bare <script>, DOM buttons and SVG (no canvas, timers, rAF, audio, assets or emoji) ----
assert.equal(html.match(/<script/g).length, 1);
assert.match(html, /<script>\n/);
for (const banned of ['setTimeout', 'setInterval', 'requestAnimationFrame', '<canvas', '<audio', 'Audio(', 'src=', 'href=', '@import', 'url(']) assert.ok(!html.includes(banned), banned);
assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji in page');
assert.match(html, /<title>Hangman<\/title>/);
assert.match(html, /id="status" aria-live="polite"/);
assert.match(html, /<button id="lang" aria-pressed="false">Hungarian<\/button>/);
assert.match(html, /<button id="next">Next word<\/button>/);
assert.match(html, /<div id="result" hidden>/);
assert.match(html, /<svg id="figure" role="img" aria-label="0 of 6 parts drawn"/);
assert.match(html, /:focus-visible \{ outline/);
assert.match(html, /@media \(forced-colors: active\) \{[^}]*ButtonText/);
const forced = html.match(/@media \(forced-colors: active\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/)[1];
assert.ok(forced.includes('#figure .gallows, #figure .part { stroke: CanvasText'), 'forced-colors stroke must match the specificity of .gallows / .part');
assert.match(html, /\.key\.wrong \{[^}]*line-through/);
assert.match(html, /#word \{[^}]*gap: 4px;[^}]*font: bold min\(24px, 5vw\)/); // 13 slots fit at 320px
assert.match(html, /\.slot\[hidden\] \{ display: none; \}/); // .slot sets display, which would beat [hidden]
assert.match(html, /<div id="help">Click \/ tap \/ type a letter to guess · Enter: next word when the round is over<\/div>/);
const PARTS = ['head', 'torso', 'arm-left', 'arm-right', 'leg-left', 'leg-right'];
const at = PARTS.map(id => html.indexOf(`id="${id}"`));
assert.ok(at.every((p, i) => p > 0 && (i === 0 || p > at[i - 1])), 'SVG parts in order');
assert.equal((html.match(/class="gallows"/g) || []).length, 4);

// ---- DOM stub: one persistent element per id (every id must exist in the markup), created elements tracked ----
function makeDoc() {
  const els = {}, listeners = {}, focused = { el: null }, touches = { sets: 0 };
  const node = (id, tag) => {
    const attrs = {}, props = { className: '', hidden: id === 'result' };
    let text = '';
    const set = () => { touches.sets++; };
    const el = {
      id, tagName: tag, children: [],
      get textContent() { return text; },
      set textContent(v) { text = String(v); set(); },
      setAttribute(k, v) { attrs[k] = String(v); set(); },
      getAttribute(k) { return attrs[k] ?? null; },
      focus() { focused.el = this; },
      appendChild(c) { this.children.push(c); return c; },
    };
    for (const k of ['className', 'hidden']) Object.defineProperty(el, k, { get: () => props[k], set: (v) => { props[k] = v; set(); } });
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
  return { document, els, listeners, focused, touches };
}

let queue = [];
const stubMath = Object.assign(Object.create(Math), { random: () => (queue.length ? queue.shift() : 0) });
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });

function game(storage = memStorage({})) {
  const d = makeDoc();
  const g = load('../hangman.html', { document: d.document, Math: stubMath, localStorage: storage });
  const json = (expr) => JSON.parse(g.run(`JSON.stringify(${expr})`));
  const keys = () => d.els.keys.children;
  const keyEl = (l) => keys().find(k => k.textContent === l);
  const click = (target) => d.listeners.click({ target });
  const tap = (l) => click(keyEl(l));
  const button = (id) => click(d.document.getElementById(id));
  let prevented = 0;
  const press = (key, o = {}) => d.listeners.keydown({ key, code: o.code ?? '', repeat: false, target: null, preventDefault: () => prevented++, ...o });
  const shown = () => d.els.word.children.filter(s => !s.hidden).map(s => s.textContent || '_').join('');
  const status = () => d.els.status.textContent;
  const setWord = (w, cat = 'Animals') => g.run(`category = '${cat}'; word = '${w}'; guessed = []; render()`);
  const visible = () => PARTS.filter(id => d.els[id].getAttribute('visibility') === 'visible');
  return { ...g, ...d, prevented: () => prevented, json, keys, keyEl, click, tap, button, press, shown, status, setWord, visible };
}

// ---- Word lists: 3 x 50 per language, unique, single words, alphabet-valid ----
let g = game();
const WORDS = g.json('WORDS'), ALPHA = g.json('ALPHABETS');
assert.equal(ALPHA.en.length, 26);
assert.equal(ALPHA.hu.length, 35);
assert.deepEqual(ALPHA.hu.filter(l => !ALPHA.en.includes(l)), [...'ÁÉÍÓÖŐÚÜŰ']);
assert.equal(ALPHA.hu.join(''), 'AÁBCDEÉFGHIÍJKLMNOÓÖŐPQRSTUÚÜŰVWXYZ');
for (const lang of ['en', 'hu']) {
  assert.deepEqual(Object.keys(WORDS[lang]), ['Animals', 'Food', 'Countries']);
  const all = Object.values(WORDS[lang]).flat().map(w => w.toUpperCase());
  for (const [cat, ws] of Object.entries(WORDS[lang])) {
    assert.equal(ws.length, 50, `${lang} ${cat}`);
    assert.equal(new Set(ws.map(w => w.toUpperCase())).size, 50, `${lang} ${cat} unique`);
  }
  assert.equal(new Set(all).size, 150, `${lang} unique across categories`);
  for (const w of all) {
    assert.ok(w.length >= 3, w);
    assert.ok([...w].every(l => ALPHA[lang].includes(l)), `${w} outside the ${lang} alphabet`);
  }
  if (lang === 'hu') for (const l of 'ÁÉÍÓÖŐÚÜŰ') assert.ok(all.some(w => w.includes(l)), `no HU word with ${l}`);
}
assert.ok(Math.max(...Object.values(WORDS).flatMap(Object.values).flat().map(w => w.length)) <= 13, 'a word longer than the 13 slots the CSS fits at 320px');
assert.deepEqual(Object.keys(g.json('HU_NAMES')), Object.keys(WORDS.hu));

// ---- Pure rules ----
const wrongCount = g.run('wrongCount'), won = g.run('won');
assert.deepEqual(g.json('PARTS'), PARTS);
assert.equal(g.run('MAX_WRONG'), 6);
assert.equal(wrongCount('ZEBRA', ['A', 'Q', 'X']), 2);
assert.equal(won('GOOSE', ['G', 'O', 'S', 'E']), true);
assert.equal(won('GOOSE', ['G', 'O', 'S']), false);

// ---- Load: category, blanks, empty gallows, 26 keys, saved streak ----
g = game(memStorage({ 'hangman-streak': '4' }));
assert.deepEqual([g.run('category'), g.run('word')], ['Animals', 'CAT'], 'random 0 picks the first word');
assert.equal(g.els.category.textContent, 'Animals');
assert.equal(g.shown(), '___');
assert.deepEqual(g.visible(), []);
assert.equal(g.els.figure.getAttribute('aria-label'), '0 of 6 parts drawn');
assert.equal(g.keys().length, 35);
assert.equal(g.keys().filter(k => !k.hidden).length, 26);
assert.ok(g.keys().filter(k => k.hidden).every(k => 'ÁÉÍÓÖŐÚÜŰ'.includes(k.textContent)));
assert.equal(g.els.streak.textContent, '4');
assert.equal(g.els.wrong.textContent, '0/6');
assert.equal(g.els.result.hidden, true);
assert.equal(g.status(), 'New word: Animals, 3 letters.');

// Draw: uniform over 150, never the previous word
queue = [0.9999];
g.run('reset()');
assert.equal(g.run('word'), 'VIETNAM', 'last of 149');
g.run("word = 'CAT'");
queue = [0];
g.run('reset()');
assert.equal(g.run('word'), 'DOG', 'previous word skipped');

// ---- Right guess: ZEBRA, A by click and by key ----
g.setWord('ZEBRA');
g.tap('A');
assert.equal(g.shown(), '____A');
assert.equal(g.keyEl('A').className, 'key right');
assert.equal(g.keyEl('A').getAttribute('aria-disabled'), 'true');
assert.equal(g.keyEl('A').getAttribute('aria-label'), 'A, in the word');
assert.equal(g.els.wrong.textContent, '0/6');
assert.equal(g.status(), 'Yes, 1 × A.');
assert.equal(g.els.word.getAttribute('aria-label'), 'Word, 5 letters: blank, blank, blank, blank, A');
g.press('z');
assert.equal(g.shown(), 'Z___A');

// Repeat guess: ignored, no state change and no status write
let before = g.touches.sets;
g.tap('A');
g.press('A');
assert.deepEqual(g.json('guessed'), ['A', 'Z']);
assert.equal(g.touches.sets, before, 'repeat guess wrote the DOM');

// Wrong guess: Q struck, head only
g.press('q');
assert.equal(g.keyEl('Q').className, 'key wrong');
assert.equal(g.keyEl('Q').getAttribute('aria-label'), 'Q, not in the word');
assert.equal(g.els.wrong.textContent, '1/6');
assert.deepEqual(g.visible(), ['head']);
assert.equal(g.els.figure.getAttribute('aria-label'), '1 of 6 parts drawn');
assert.equal(g.status(), 'No Q. 5 wrong guesses left.');
assert.equal(g.keyEl('B').getAttribute('aria-disabled'), 'false');

// Render writes only on change
before = g.touches.sets;
g.run('render(); render()');
assert.equal(g.touches.sets, before, 'render rewrote unchanged DOM');

// Repeat letters
g.setWord('GOOSE');
g.press('o');
assert.equal(g.shown(), '_OO__');
assert.equal(g.status(), 'Yes, 2 × O.');

// ---- Keys: modifiers, repeat, non-letters, accented in EN mode ignored ----
for (const ev of [['e', { ctrlKey: true }], ['e', { metaKey: true }], ['e', { repeat: true }], ['1'], [' '], ['Enter', { code: 'Enter' }], ['á'], ['ő'], ['ß']]) g.press(...ev);
assert.deepEqual(g.json('guessed'), ['O']);
// Alt (Option) and Ctrl+Alt (AltGr) letters type
g.press('s', { altKey: true });
g.press('z', { ctrlKey: true, altKey: true });
assert.deepEqual(g.json('guessed'), ['O', 'S', 'Z']);
// preventDefault: held Space/Enter and letters only (plus the mid-round toggle keys below)
const pv = (...ev) => { const b = g.prevented(); g.press(...ev); return g.prevented() - b; };
assert.equal(pv(' ', { code: 'Space', repeat: true }), 1, 'held Space');
assert.equal(pv('Enter', { code: 'Enter', repeat: true }), 1, 'held Enter');
assert.equal(pv('a'), 1, 'letter');
assert.equal(pv('Tab', { code: 'Tab' }), 0, 'Tab');
assert.equal(pv('1', { code: 'Digit1' }), 0, 'digit');
assert.equal(pv('Enter', { code: 'Enter' }), 0, 'Enter mid-round');
assert.equal(pv('e', { ctrlKey: true }), 0, 'Ctrl+e');
// mid-round Enter / Space on a focused Next word or language button must not click it (no skip, no flip)
const was = [g.run('word'), g.run('streak')];
assert.equal(pv('Enter', { code: 'Enter', target: g.els.next }), 1, 'Enter on #next mid-round');
assert.equal(pv(' ', { code: 'Space', target: g.els.next }), 1, 'Space on #next mid-round');
assert.deepEqual([g.run('word'), g.run('streak')], was);
assert.equal(pv('Enter', { code: 'Enter', target: g.els.lang }), 1, 'Enter on #lang mid-round');
assert.equal(g.run('lang'), 'en');

// ---- Win: streak +1 saved, all disabled, result panel, Enter for next ----
let store = { 'hangman-streak': '2' };
g = game(memStorage(store));
g.setWord('GOOSE');
for (const l of 'gos') g.press(l);
assert.equal(g.run('streak'), 2);
store['hangman-streak'] = '7'; // another tab moved it on
g.press('e');
assert.equal(g.run('streak'), 8, 're-read at round end');
assert.equal(store['hangman-streak'], '8');
assert.equal(g.els.streak.textContent, '8');
assert.equal(g.els.result.hidden, false);
assert.equal(g.els.verdict.textContent, 'You win!');
assert.equal(g.els.reveal.textContent, 'The word was GOOSE · Streak 8');
assert.equal(g.status(), 'Yes, 1 × E. You win! The word was GOOSE. Streak 8.');
assert.equal(g.focused.el, g.els.again, 'focus to Next word');
assert.equal(g.els.next.hidden, true, 'one Next word button at the end');
assert.ok(g.keys().every(k => k.getAttribute('aria-disabled') === 'true'));
// After end: guesses ignored
before = g.touches.sets;
g.press('x');
g.tap('X');
assert.equal(g.touches.sets, before);
// Enter on a focused button is the button's own click, not ours
g.press('Enter', { code: 'Enter', target: g.els.again });
assert.equal(g.run('word'), 'GOOSE');
assert.equal(pv('Enter', { code: 'Enter', target: g.els.lang }), 0, 'after the end Enter on #lang is its own click');
g.press('Enter', { code: 'Enter', repeat: true });
assert.equal(g.run('word'), 'GOOSE', 'held Enter');
queue = [0];
g.press('Enter', { code: 'NumpadEnter' });
assert.equal(g.run('word'), 'CAT', 'Enter after the end');
assert.equal(g.shown(), '___', 'spare slots hidden');
assert.equal(g.els.next.hidden, false);
assert.equal(g.els.category.textContent, 'Animals');
assert.equal(g.els.wrong.textContent, '0/6');
assert.equal(g.els.result.hidden, true);
assert.ok(g.keys().filter(k => !k.hidden).every(k => k.getAttribute('aria-disabled') === 'false' && k.className === 'key'));
assert.ok(g.keys().filter(k => !k.hidden).every(k => k.getAttribute('aria-label') === k.textContent), 'stale key labels');
assert.equal(g.run('streak'), 8, 'next after a win keeps the streak');
// Enter mid-round: no effect
g.press('c');
g.press('Enter', { code: 'Enter' });
assert.equal(g.run('word'), 'CAT');

// ---- Lose: 6th wrong letter, full figure, word revealed with missing letters marked, streak 0 ----
g.setWord('ZEBRA');
g.press('a');
[...'qwtyu'].forEach((l, n) => { g.press(l); assert.deepEqual(g.visible(), PARTS.slice(0, n + 1), l); });
g.focused.el = null;
assert.equal(g.status(), 'No U. 1 wrong guess left.');
assert.equal(g.run('streak'), 8);
g.press('i');
assert.deepEqual(g.visible(), PARTS);
assert.equal(g.els.wrong.textContent, '6/6');
assert.equal(g.els.verdict.textContent, 'Out of guesses');
assert.equal(g.els.reveal.textContent, 'The word was ZEBRA · Streak 0');
assert.equal(g.status(), 'No I. Out of guesses. The word was ZEBRA. Streak 0.');
assert.equal(g.focused.el, g.els.again, 'focus to Next word on a loss');
assert.equal(g.els.word.getAttribute('aria-label'), 'Word, 5 letters: Z, E, B, R, A');
assert.equal(g.shown(), 'ZEBRA');
assert.deepEqual(g.els.word.children.filter(s => !s.hidden).map(s => s.className), ['slot missed', 'slot missed', 'slot missed', 'slot missed', 'slot']);
assert.equal(g.run('streak'), 0);
assert.equal(store['hangman-streak'], '0');
assert.ok(g.keys().every(k => k.getAttribute('aria-disabled') === 'true'));
g.press('z');
assert.equal(g.shown(), 'ZEBRA', 'guess after a loss');
// a new word after a loss is no skip, by #again and by the language toggle; figure and word row start clean
const freshWord = (n) => {
  assert.deepEqual(g.visible(), [], 'figure parts left over');
  assert.equal(g.els.word.getAttribute('aria-label'), `Word, ${n} letters: ${Array(n).fill('blank').join(', ')}`);
  assert.ok(g.els.word.children.filter(s => !s.hidden).every(s => s.className === 'slot'), 'stale slot class');
};
queue = [0];
g.button('again');
assert.equal(g.run('word'), 'CAT');
freshWord(3);
assert.doesNotMatch(g.status(), /Skipped/);
assert.equal(g.run('streak'), 0);
for (const l of 'bdefgh') g.press(l);
assert.equal(g.els.verdict.textContent, 'Out of guesses');
queue = [0];
g.button('lang');
assert.equal(g.run('word'), 'KUTYA');
freshWord(5);
assert.doesNotMatch(g.status(), /Skipped/);
assert.equal(g.run('streak'), 0);
g.button('lang');

// ---- Skip: Next word mid-round with a guess resets the streak; with none it keeps it ----
store['hangman-streak'] = '3';
g = game(memStorage(store));
g.setWord('ZEBRA');
g.button('next');
assert.equal(g.run('streak'), 3, 'skip with no guess');
g.setWord('ZEBRA');
g.press('a');
queue = [0];
g.button('next');
assert.equal(g.run('streak'), 0);
assert.equal(store['hangman-streak'], '0');
assert.equal(g.run('word'), 'CAT');
assert.match(g.status(), /^Skipped, streak reset\. New word/);
// the result panel's button too
g.setWord('ZEBRA');
g.press('z');
for (const l of 'ebra') g.press(l);
assert.equal(g.run('streak'), 1);
g.button('again');
assert.equal(g.run('streak'), 1, 'next after the end is no skip');
assert.equal(g.focused.el, g.els.next, 'focus off the hidden #again');

// ---- Hungarian: toggle, 35 keys, HU word and category, accented guesses ----
store['hangman-streak'] = '5';
g = game(memStorage(store));
g.press('k');
queue = [0];
g.button('lang');
assert.equal(g.run('streak'), 0, 'toggle mid-round with a guess is a skip');
assert.equal(g.els.lang.getAttribute('aria-pressed'), 'true');
assert.equal(g.focused.el, g.els.lang);
assert.equal(g.run('word'), 'KUTYA');
assert.equal(g.els.category.textContent, 'Állatok');
assert.equal(g.status(), 'Skipped, streak reset. New word: Állatok, 5 letters.');
assert.equal(g.els.category.getAttribute('lang'), 'hu');
for (const id of ['word', 'keys']) assert.notEqual(g.els[id].getAttribute('lang'), 'hu', `${id} labels are English`);
assert.equal(g.keys().filter(k => !k.hidden).length, 35);
g.setWord('KANADA', 'Countries');
assert.equal(g.els.category.textContent, 'Országok');
g.setWord('SZŐLŐ', 'Food');
assert.equal(g.els.category.textContent, 'Ételek');
g.press('ő');
assert.equal(g.shown(), '__Ő_Ő');
assert.equal(g.status(), 'Yes, 2 × Ő.');
g.press('O');
assert.equal(g.keyEl('O').className, 'key wrong', 'O is not Ő');
g.press('Ő');
assert.equal(g.status(), 'No O. 5 wrong guesses left.', 'Ő again ignored');
g.tap('Ű');
assert.equal(g.keyEl('Ű').className, 'key wrong');
for (const l of 'szl') g.press(l);
assert.equal(g.els.verdict.textContent, 'You win!');
// toggle back: 26 keys, English word, no skip after the end
queue = [0];
g.button('lang');
assert.equal(g.els.lang.getAttribute('aria-pressed'), 'false');
assert.equal(g.run('word'), 'CAT');
assert.equal(g.keys().filter(k => !k.hidden).length, 26);
assert.equal(g.run('streak'), 1);
assert.equal(g.els.category.getAttribute('lang'), 'en');
for (const id of ['word', 'keys']) assert.notEqual(g.els[id].getAttribute('lang'), 'hu', `${id} labels are English`);
// HU toggle with no guess keeps the streak
g.button('lang');
assert.equal(g.run('streak'), 1);

// ---- Storage failures: 0 at load, play continues ----
const boom = () => { throw new Error('SecurityError'); };
for (const storage of [{ getItem: boom, setItem: boom }, { getItem: () => 'junk', setItem() {} }, { getItem: () => '-3', setItem() {} }, null]) {
  const b = game(storage);
  assert.equal(b.run('streak'), 0);
  b.setWord('CAT');
  for (const l of 'cat') b.press(l);
  assert.equal(b.els.verdict.textContent, 'You win!');
  assert.equal(b.run('streak'), 1);
}
// blocked storage: the in-memory streak still counts up
const blocked = game({ getItem: boom, setItem: boom });
for (let i = 1; i <= 2; i++) {
  blocked.setWord('CAT');
  for (const l of 'cat') blocked.press(l);
  assert.equal(blocked.run('streak'), i);
}
// reads work, writes throw: the win still counts from the stored value
const ro = game({ getItem: () => '3', setItem: boom });
ro.setWord('CAT');
for (const l of 'cat') ro.press(l);
assert.equal(ro.run('streak'), 4);
// persists across loads
const persist = {};
let p = game(memStorage(persist));
p.setWord('CAT');
for (const l of 'cat') p.press(l);
p = game(memStorage(persist));
assert.equal(p.els.streak.textContent, '1');
assert.deepEqual(Object.keys(persist), ['hangman-streak'], 'saved something besides the streak');

console.log('hangman ok');
