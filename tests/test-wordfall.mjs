// Self-check for wordfall.html: runs its <script> in node:vm with a stub DOM and asserts the core rules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './harness.mjs';

const html = readFileSync(new URL('../wordfall.html', import.meta.url), 'utf8');
const { run, key, listeners, texts } = load('../wordfall.html');
// harness key() sends only code/repeat; letters need e.key too
const press = (k, extra = {}) => listeners.keydown({ key: k, code: 'Key' + k.toUpperCase(), repeat: false, preventDefault() {}, ...extra });
const typeStr = (s) => { for (const ch of s) press(ch); };
const setWords = (list) => run(`words = ${JSON.stringify(list.map((text) => ({ text, x: 20, y: 100 })))}`);
const play = () => run('start(); words = []; spawnT = 0'); // a game with an empty screen

// Markup: canvas 480x640, exactly one bare <script>
assert.match(html, /<canvas[^>]*\bwidth="480"[^>]*\bheight="640"/);
assert.equal(html.match(/<script\b[^>]*>/g).length, 1);
assert.match(html, /<script>/);
assert.match(html, /<div id="status"[^>]*\baria-live="polite"/);
// the harness hands out a canvas for any id, so pin the one the script asks for
assert.match(html, /<canvas id="gameCanvas"/);
assert.ok(html.match(/<script>([\s\S]*?)<\/script>/)[1].includes("getElementById('gameCanvas')"));

// Word lists: 200 unique each, EN plain a-z, HU lowercase with Hungarian accents
const en = run('EN'), hu = run('HU');
assert.equal(en.length, 200);
assert.equal(new Set(en).size, 200);
assert.ok(en.every((w) => /^[a-z]+$/.test(w)), 'EN charset');
assert.equal(hu.length, 200);
assert.equal(new Set(hu).size, 200);
assert.ok(hu.every((w) => /^[a-záéíóöőúüű]+$/.test(w)), 'HU charset');
assert.ok(hu.some((w) => /[áéíóöőúüű]/.test(w)), 'HU has accents');
// No word is a prefix of another in its list: typing the short one could lock the long one and trap the player
for (const [name, list] of [['EN', en], ['HU', hu]])
  for (const a of list) assert.ok(!list.some((b) => b !== a && b.startsWith(a)), `${name}: ${a} is a prefix of another word`);

// Ready: nothing falls; title, language and start hint drawn
run('reset()');
assert.equal(run('lang'), 'en');
run('step(5000)');
assert.deepEqual([run('state'), run('words.length'), run('playMs')], ['ready', 0, 0]);
texts.length = 0;
run('render()');
for (const t of ['Wordfall', 'Language: English (L to switch)', 'Enter to start']) assert.ok(texts.includes(t), t);
press('a');
assert.equal(run('buffer'), '', 'letter typed while ready');

// Start: Enter -> playing with one word on screen, inside the 10 px edges
key('Enter');
assert.deepEqual([run('state'), run('words.length'), run('lives'), run('score')], ['playing', 1, 5, 0]);
assert.ok(run('words[0].x >= 10 && words[0].x + words[0].text.length * CHAR_W <= W - 10'));
run('score = 7; lives = 3; words[0].y = 300');
key('Enter');
assert.deepEqual([run('score'), run('lives'), run('words[0].y')], [7, 3, 300], 'Enter is ignored mid-game');
// x bounds at the extremes of Math.random
let rnd = 0;
const m = load('../wordfall.html', { Math: Object.assign(Object.create(Math), { random: () => rnd }) });
m.run('reset(); words = []; spawn()');
assert.equal(m.run('words[0].x'), 10);
assert.equal(m.run('words[0].y'), m.run('TOP'));
assert.equal(m.run('TOP'), 56, 'spawns just under the top bar');
const firstWord = m.run('words[0].text');
rnd = 0.999999;
m.run('words = []; spawn()');
assert.ok(m.run('Math.abs(words[0].x + words[0].text.length * CHAR_W - (W - 10)) < 0.01'));
assert.notEqual(m.run('words[0].text'), firstWord, 'word choice ignores Math.random');

// Fall: 50 px/s by dt
play();
setWords(['cat']);
run('step(1000)');
assert.equal(run('words[0].y'), 150);
assert.equal(run('playMs'), 1000, 'play time not counted');

// Spawn: every 2000 ms from start; ramp 5% per 10 completed words, no floor
play();
run('step(1999)');
assert.equal(run('words.length'), 0);
run('step(1)');
assert.equal(run('words.length'), 1);
for (const [c, ms] of [[0, 2000], [9, 2000], [10, 1900], [20, 1805], [1000, 2000 * 0.95 ** 100]]) {
  run(`completed = ${c}`);
  assert.ok(Math.abs(run('interval()') - ms) < 1e-9, `interval at ${c}`);
}
run('words = []; spawnT = 0; completed = 10; step(1899)');
assert.equal(run('words.length'), 0);
run('step(1)');
assert.equal(run('words.length'), 1);

// Lock first: cat before car, type c -> target cat, 1 correct
play();
setWords(['cat', 'car']);
press('c');
assert.deepEqual([run('target.text'), run('correct'), run('wrong')], ['cat', 1, 0]);
// Locked stays: a, r -> still cat, r is wrong
typeStr('ar');
assert.deepEqual([run('target.text'), run('buffer'), run('correct'), run('wrong')], ['cat', 'car', 2, 1]);
// Backspace never changes counts; complete after fixing
key('Backspace');
assert.deepEqual([run('buffer'), run('target.text'), run('correct'), run('wrong')], ['ca', 'cat', 2, 1]);
press('t');
assert.deepEqual([run('words.map(w => w.text).join()'), run('score'), run('completed'), run('buffer'), run('target')],
  ['car', 3, 1, '', null]);
assert.equal(run('correct'), 3);

// No match: x -> buffer x, no target, wrong 1
play();
setWords(['cat']);
press('x');
assert.deepEqual([run('buffer'), run('target'), run('wrong'), run('correct')], ['x', null, 1, 0]);

// Backspace: emptying clears target; on empty it's a no-op; repeat allowed; preventDefault
play();
setWords(['cat']);
press('c');
let prevented = 0;
listeners.keydown({ code: 'Backspace', repeat: true, preventDefault: () => prevented++ });
assert.deepEqual([run('buffer'), run('target'), prevented], ['', null, 1]);
key('Backspace');
assert.deepEqual([run('buffer'), run('correct'), run('wrong')], ['', 1, 0]);
// Backspace works with a modifier held too
play();
setWords(['cat']);
typeStr('ca');
listeners.keydown({ code: 'Backspace', ctrlKey: true, repeat: false, preventDefault() {} });
assert.equal(run('buffer'), 'c');
// Backspace that leaves a matching buffer locks (it is a buffer change)
play();
typeStr('ax'); // nothing on screen: no target
assert.deepEqual([run('buffer'), run('target')], ['ax', null]);
setWords(['apple']); // a spawn alone doesn't lock; the next buffer change does
key('Backspace');
assert.deepEqual([run('buffer'), run('target.text')], ['a', 'apple']);
// Erasing back to a whole word finishes it; Backspace still never counts
play();
typeStr('cats'); // nothing on screen: no target, 4 wrong
run('words.push({ text: "cat", x: 20, y: 100 })'); // falls in without locking
key('Backspace');
assert.deepEqual([run('completed'), run('score'), run('words.length'), run('buffer')], [1, 3, 0, '']);
assert.deepEqual([run('correct'), run('wrong')], [0, 4]);

// Bottom: removed, -1 life; clears target/buffer only if it was the target
play();
run('words = [{ text: "cat", x: 20, y: 599 }, { text: "dog", x: 20, y: 100 }]');
press('d');
run('step(20)'); // cat reaches 600
assert.deepEqual([run('words.map(w => w.text).join()'), run('lives'), run('buffer'), run('target.text')], ['dog', 4, 'd', 'dog']);
run('words[0].y = 599.5; step(10)');
assert.deepEqual([run('words.length'), run('lives'), run('buffer'), run('target')], [0, 3, '', null]);
// Unmatched letters, no target: a falling word leaves the buffer alone
play();
run('words = [{ text: "cat", x: 20, y: 599.9 }]');
press('x');
run('step(10)');
assert.deepEqual([run('buffer'), run('target'), run('lives')], ['x', null, 4]);
// Last life: over; two words at once never go below 0
play();
run('lives = 1; words = [{ text: "cat", x: 20, y: 599.9 }]; step(10)');
assert.equal(run('state'), 'over');
play();
run('lives = 1; words = [{ text: "cat", x: 20, y: 599.9 }, { text: "dog", x: 20, y: 599.9 }]; step(10)');
assert.deepEqual([run('state'), run('lives')], ['over', 0]);
const ms = run('playMs');
run('step(1000)');
assert.equal(run('playMs'), ms, 'playMs counted while over');

// Ignored keys: repeat letter, Ctrl/Meta/Alt+letter, digit, multi-char key
play();
setWords(['cat']);
press('c', { repeat: true });
for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
  let n = 0;
  press('c', { [mod]: true, preventDefault: () => n++ }); // browser shortcuts stay the browser's
  assert.equal(n, 0, `${mod}+letter prevented`);
}
listeners.keydown({ key: '1', code: 'Digit1', repeat: false, preventDefault() {} });
listeners.keydown({ key: 'Shift', code: 'ShiftLeft', repeat: false, preventDefault() {} });
assert.deepEqual([run('buffer'), run('correct'), run('wrong')], ['', 0, 0]);
// Uppercase (Shift) is lowercased
press('C');
assert.equal(run('buffer'), 'c');
// preventDefault during play: once for a letter; once for / and ' too (Firefox Quick Find), held or not, and they aren't typed
play();
setWords(['cat']);
for (const [k, code, repeat] of [['c', 'KeyC', false], ['/', 'Slash', false], ["'", 'Quote', false], ['/', 'Slash', true]]) {
  let n = 0;
  listeners.keydown({ key: k, code, repeat, preventDefault: () => n++ });
  assert.equal(n, 1, `preventDefault for ${k}${repeat ? ' (repeat)' : ''}`);
}
assert.deepEqual([run('buffer'), run('correct'), run('wrong')], ['c', 1, 0]);

// Hungarian: kő completes, +2
run('lang = "hu"');
play();
setWords(['kő']);
listeners.keydown({ key: 'k', code: 'KeyK', repeat: false, preventDefault() {} });
listeners.keydown({ key: 'ő', code: 'Equal', repeat: false, preventDefault() {} });
assert.deepEqual([run('score'), run('completed'), run('words.length')], [2, 1, 0]);
// Accents count: o does not match ő
play();
setWords(['kő']);
typeStr('ko');
assert.equal(run('wrong'), 1);
run('lang = "en"');

// Language toggle: L in ready/over flips; in playing it's a letter; next game uses the list
run('reset()');
key('KeyL');
assert.equal(run('lang'), 'hu');
key('KeyL', true);
assert.equal(run('lang'), 'hu', 'repeat toggled');
key('Enter');
assert.ok(run('HU.includes(words[0].text)'));
setWords(['lap']);
press('l');
assert.deepEqual([run('lang'), run('buffer')], ['hu', 'l']);
run('state = "over"');
key('KeyL');
assert.equal(run('lang'), 'en');
texts.length = 0;
run('render()');
assert.ok(texts.includes('Next language: English (L to switch)'));
key('Enter');
assert.ok(run('EN.includes(words[0].text)'));

// Ctrl/Meta/Alt chords on ready/over do nothing (Ctrl+L is the address bar); NumpadEnter starts
run('reset()');
for (const mod of ['ctrlKey', 'metaKey', 'altKey'])
  for (const code of ['KeyL', 'Enter', 'NumpadEnter'])
    listeners.keydown({ code, key: code === 'KeyL' ? 'l' : 'Enter', repeat: false, [mod]: true, preventDefault() {} });
assert.deepEqual([run('state'), run('lang')], ['ready', 'en']);
key('NumpadEnter');
assert.equal(run('state'), 'playing');
run('state = "over"');
key('NumpadEnter');
assert.deepEqual([run('state'), run('score'), run('lives')], ['playing', 0, 5]);

// Space during play: no page scroll, not typed
play();
setWords(['él']);
prevented = 0;
listeners.keydown({ key: ' ', code: 'Space', repeat: false, preventDefault: () => prevented++ });
assert.deepEqual([prevented, run('buffer'), run('correct'), run('wrong')], [1, '', 0, 0]);
// Dead key: ignored; the composed letter that follows is typed
listeners.keydown({ key: 'Dead', code: 'Quote', repeat: false, preventDefault() {} });
assert.deepEqual([run('buffer'), run('correct'), run('wrong')], ['', 0, 0]);
listeners.keydown({ key: 'é', code: 'KeyE', repeat: false, preventDefault() {} });
assert.deepEqual([run('buffer'), run('target.text'), run('correct')], ['é', 'él', 1]);

// End stats: 2 words in 60 s, 9 correct, 1 wrong -> WPM 2, Accuracy 90%
run('state = "over"; score = 7; completed = 2; playMs = 60000; correct = 9; wrong = 1');
assert.deepEqual([run('wpm()'), run('accuracy()')], [2, 90]);
texts.length = 0;
run('render()');
for (const t of ['Game Over', 'WPM: 2', 'Accuracy: 90%', 'Enter to play again']) assert.ok(texts.includes(t), t);
assert.equal(texts.filter((t) => t === 'Score: 7').length, 2, 'score on the top bar and the end screen');
run('completed = 0; playMs = 0; correct = 0; wrong = 0');
assert.deepEqual([run('wpm()'), run('accuracy()')], [0, 0]);
// Held Enter (auto-repeat) on game over does not restart
run('state = "over"; score = 7');
key('Enter', true);
assert.deepEqual([run('state'), run('score')], ['over', 7], 'held Enter restarted');
// Restart from over: fresh game and clocks, chosen language kept
run('playMs = 4321; spawnT = 1234');
key('KeyL');
key('Enter');
assert.deepEqual([run('state'), run('score'), run('lives'), run('completed'), run('lang'), run('words.length')], ['playing', 0, 5, 0, 'hu', 1]);
assert.deepEqual([run('playMs'), run('spawnT')], [0, 0]);

// Render: read-only; target prefix lit, input line drawn; HUD
play();
setWords(['cat', 'car']);
typeStr('ca');
const snap = () => run('JSON.stringify([state, words, target, buffer, score, lives, completed, correct, wrong, spawnT, playMs, lang, best])');
const before = snap();
texts.length = 0;
run('render()');
assert.equal(snap(), before, 'render() changed state');
for (const t of ['ca', 'Score: 0', 'Lives: 5', 'HU']) assert.ok(texts.includes(t), t);
run('lang = "en"');
texts.length = 0;
run('render()');
assert.ok(texts.includes('EN') && !texts.includes('HU'), 'top bar language');

// Colours and positions: only the target lights its typed prefix; letters sit CHAR_W apart on the word's y
const calls = [];
const c = load('../wordfall.html', { document: {
  getElementById: () => ({ textContent: '', getContext: () => new Proxy({}, {
    get: (o, k) => (k === 'fillText' ? (t, x, y) => calls.push([t, o.fillStyle, x, y]) : k in o ? o[k] : () => {}),
    set: (o, k, v) => { o[k] = v; return true; },
  }) }),
  addEventListener: () => {},
} });
const [HIT, TEXT, BAD, CW] = c.run('[COL.hit, COL.text, COL.bad, CHAR_W]');
const draw = () => { calls.length = 0; c.run('render()'); };
const col = (t) => calls.find(([s]) => s === t)?.[1];
const at = (y) => calls.filter((call) => call[3] === y).map(([t, colour, x]) => [t, colour, x]); // letters drawn on one word's y
const car = [['c', TEXT, 200], ['a', TEXT, 200 + CW], ['r', TEXT, 200 + 2 * CW]];
c.run('start(); words = [{ text: "cat", x: 20, y: 100 }, { text: "car", x: 200, y: 300 }]; type("c")');
draw();
assert.deepEqual(at(100), [['c', HIT, 20], ['a', TEXT, 20 + CW], ['t', TEXT, 20 + 2 * CW]]);
assert.deepEqual(at(300), car, 'non-target word lit');
c.run('type("a")');
draw();
assert.equal(col('ca'), HIT, 'matching input line not highlighted');
assert.deepEqual(at(100).map(([, colour]) => colour), [HIT, HIT, TEXT]);
assert.deepEqual(at(300), car, 'non-target word lit');
c.run('backspace(); type("x")');
draw();
assert.equal(col('cx'), BAD, 'mismatch not in error colour');
assert.deepEqual(at(100).map(([, colour]) => colour), [HIT, TEXT, TEXT], 'only the matching prefix stays lit');

// frame() caps dt at 100 ms
play();
setWords(['cat']);
run('last = null; frame(0); frame(5000)');
assert.equal(run('words[0].y'), 105);

// rAF wiring: the script queues the loop once; each frame() draws and queues the next
const rafs = [];
const f = load('../wordfall.html', { requestAnimationFrame: (cb) => rafs.push(cb) });
assert.deepEqual([rafs.length, f.texts.length], [1, 0]);
f.run('frame(0)');
assert.equal(rafs.length, 2);
assert.ok(f.texts.includes('Enter to start'), 'frame() did not render');

// #status (aria-live) is written only on change
const els = {}, writes = {}, docListeners = {};
const g = load('../wordfall.html', { document: {
  getElementById: (id) => (els[id] ??= (() => {
    let text = '';
    writes[id] = 0;
    return { getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), get textContent() { return text; }, set textContent(v) { text = v; writes[id]++; } };
  })()),
  addEventListener: (type, fn) => { docListeners[type] = fn; },
} });
const gKey = (code) => docListeners.keydown({ code, repeat: false, preventDefault() {} });
g.run('render(); render()');
assert.match(els.status.textContent, /^Ready\. Language: English\./);
assert.equal(writes.status, 1, 'live region rewritten every render');
gKey('KeyL');
g.run('render(); render()');
assert.match(els.status.textContent, /^Ready\. Language: Hungarian\./);
assert.equal(writes.status, 2);
gKey('Enter');
g.run('render(); render()');
assert.equal(els.status.textContent, 'Playing. Lives: 5.');
assert.equal(writes.status, 3);
g.run('lives = 1; score = 7; words = [{ text: "cat", x: 20, y: 599.9 }]; step(10); render(); render()');
assert.equal(els.status.textContent, 'Game over. Score 7, best 7, 0 words per minute, accuracy 0%. Next language: Hungarian, L to switch. Press Enter to play again.');
assert.equal(writes.status, 4);
gKey('KeyL');
g.run('render(); render()');
assert.match(els.status.textContent, /Next language: English, L to switch\./);
assert.equal(writes.status, 5);


// Best: read at load, re-read and saved only when beaten; drawn on the ready and over screens and in the over status
const memStorage = (s) => ({ getItem: (k) => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); } });
const drawn = (x, code) => { x.texts.length = 0; x.run(code); return x.texts; };
const dieWith = (x, s) => x.run(`start(); lives = 1; score = ${s}; words = [{ text: 'cat', x: 20, y: 599.9 }]; step(10)`);
const store = { 'wordfall-best': '12' };
let bw = load('../wordfall.html', { localStorage: memStorage(store) });
assert.equal(bw.run('best'), 12);
assert.ok(drawn(bw, 'render()').includes('Best: 12'), 'ready best');
assert.ok(!drawn(bw, 'start(); score = 13; render()').some(t => t.startsWith('Best')), 'best drawn while playing');
dieWith(bw, 15);
assert.deepEqual([bw.run('best'), store['wordfall-best']], [15, '15']);
assert.equal(drawn(bw, 'render()').filter(t => t === 'Best: 15').length, 1, 'over screen best');
dieWith(bw, 9);
assert.deepEqual([bw.run('best'), store['wordfall-best']], [15, '15']);
assert.ok(drawn(bw, 'render()').includes('Best: 15'), 'best below a lower score');
bw = load('../wordfall.html', { localStorage: memStorage(store) });
assert.equal(bw.run('best'), 15, 'not read back at load');
// another tab raised the record after this tab loaded: the re-read keeps it
store['wordfall-best'] = '20';
dieWith(bw, 15);
assert.deepEqual([bw.run('best'), store['wordfall-best']], [20, '20']);
// reads work but writes throw: the in-memory best still rises
const ro = load('../wordfall.html', { localStorage: { getItem: () => '12', setItem() { throw new Error('QuotaExceededError'); } } });
dieWith(ro, 15);
assert.equal(ro.run('best'), 15);
dieWith(ro, 9);
assert.equal(ro.run('best'), 15);
// the stored value turns to junk after load: the re-read counts it as 0
const js = { 'wordfall-best': '12' };
const jw = load('../wordfall.html', { localStorage: memStorage(js) });
js['wordfall-best'] = 'junk';
dieWith(jw, 9);
assert.deepEqual([jw.run('best'), js['wordfall-best']], [12, 'junk']);
assert.deepEqual(Object.keys(store), ['wordfall-best'], 'saved something besides the best');
assert.equal(load('../wordfall.html', { localStorage: { getItem: () => 'junk', setItem() {} } }).run('best'), 0);
const boom = () => { throw new Error('SecurityError'); };
for (const globals of [{ localStorage: { getItem: boom, setItem: boom } }, {}]) {
  const b = load('../wordfall.html', globals);
  assert.equal(b.run('best'), 0);
  dieWith(b, 4);
  assert.equal(b.run('best'), 4);
}
// one best for both languages
bw.run('lang = "hu"');
dieWith(bw, 25);
assert.deepEqual([bw.run('best'), Object.keys(store), store['wordfall-best']], [25, ['wordfall-best'], '25']);

console.log('all wordfall tests passed');
