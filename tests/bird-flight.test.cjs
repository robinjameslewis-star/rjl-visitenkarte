const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const source = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../bird-flight.js'), 'utf8');

function environment({ reduced = false, failed = false, readyState = 'complete', astFertig = false } = {}) {
  let now = 0, id = 0;
  const pending = new Map();
  const events = {};
  const frames = ['rest', 'up', 'glide', 'down', 'landing'].map(name => ({
    dataset: { pose: name, ...(name === 'rest' ? {} : { src: `${name}.webp` }) },
    style: {}, src: name === 'rest' ? 'vogel.webp' : '',
    getAttribute() { return this.src; },
    decode() { return failed && name === 'up' ? Promise.reject(new Error('offline')) : Promise.resolve(); }
  }));
  const bird = { style: {} }, tilt = { style: {} }, branch = { style: {} };
  // Ast der Szene: lädt er, beginnen die Flugbilder (03.12.2026); 'astload' löst das im Test aus
  const ast = { complete: astFertig, naturalWidth: astFertig ? 1677 : 0, addEventListener: (name, fn) => { events['ast' + name] = fn; } };
  const classes = new Set();
  const scene = {
    dataset: {},
    classList: { add: (...names) => names.forEach(n => classes.add(n)), remove: (...names) => names.forEach(n => classes.delete(n)) },
    querySelector: s => ({ '.bird-move': bird, '.bird-tilt': tilt, '.branch': branch, '.branch img': ast }[s]),
    querySelectorAll: () => frames,
    addEventListener: (name, fn) => { events[name] = fn; },
    getBoundingClientRect: () => ({ left: 28, top: 120, bottom: 375, width: 410 })
  };
  const media = { matches: reduced, addEventListener: (_, fn) => { events.motion = fn; } };
  // readyState 'complete' wie auf den Unterseiten (goch-seite.js lädt das Skript nach dem Laden); 'loading' wie auf der Startseite.
  const document = { hidden: false, readyState, getElementById: () => scene, addEventListener: (name, fn) => { events[name] = fn; } };
  const timers = [];
  const context = {
    document, matchMedia: () => media, innerHeight: 850,
    performance: { now: () => now }, clearTimeout,
    // Die Obergrenze ab Skriptstart (10 s) wird nur vorgemerkt; der Test löst sie bei Bedarf selbst aus.
    setTimeout: (fn, ms) => ms === 10000 ? (timers.push(fn), 0) : setTimeout(fn, ms),
    window: { addEventListener: (name, fn) => { events[name] = fn; }, removeEventListener: (name, fn) => { if (events[name] === fn) delete events[name]; } },
    requestAnimationFrame: fn => { pending.set(++id, fn); return id; },
    cancelAnimationFrame: key => pending.delete(key)
  };
  vm.runInNewContext(source, context);
  return {
    scene, frames, bird, branch, document, media, events, pending, classes, timers,
    async ready() { await new Promise(resolve => setImmediate(resolve)); },
    step(time) {
      now = time;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(fn => fn(time));
    }
  };
}

test('the branch stays empty until the flight starts', async () => {
  const e = environment();
  // Synchronously after the script ran: no frame visible, state 'arriving'.
  assert.equal(e.scene.dataset.state, 'arriving');
  assert.ok(e.frames.every(f => f.style.opacity === '0'));
  await e.ready();
  assert.equal(e.scene.dataset.pose, 'up');
  assert.equal(e.frames[0].style.opacity, '0');
});

test('a tab opened in the background shows the seated bird without a flight', async () => {
  const e = environment(); e.document.hidden = true; await e.ready();
  assert.equal(e.scene.dataset.ready, 'true');
  assert.equal(e.pending.size, 0);
  assert.equal(e.frames[0].style.opacity, '1');
  assert.equal(e.scene.dataset.state, 'rest');
});

test('all four poses appear, land, and stop without leaving an animation loop', async () => {
  const e = environment(); await e.ready();
  assert.equal(e.scene.dataset.ready, 'true');
  const poses = new Set();
  for (let t = 0; t <= 5250; t += 25) {
    e.step(t); poses.add(e.scene.dataset.pose);
    assert.ok(e.pending.size <= 1);
    assert.ok(!e.bird.style.transform.includes('NaN'));
  }
  assert.deepEqual([...poses].sort(), ['down', 'glide', 'landing', 'rest', 'up']);
  assert.equal(e.scene.dataset.state, 'rest');
  assert.equal(e.pending.size, 0);
  assert.equal(e.branch.style.transform, '');
});

test('rapid replay replaces the previous flight instead of queuing it', async () => {
  const e = environment(); await e.ready();
  e.step(900);
  for (let n = 0; n < 12; n++) e.events.click();
  assert.equal(e.pending.size, 1);
  e.step(6200);
  assert.equal(e.scene.dataset.state, 'rest');
  assert.equal(e.pending.size, 0);
});

test('reduced motion skips flight image requests and keeps the seated bird', async () => {
  const e = environment({ reduced: true });
  assert.equal(e.frames[0].style.opacity, '1');
  await e.ready();
  assert.ok(e.frames.slice(1).every(f => !f.src));
  e.events.click();
  assert.equal(e.pending.size, 0);
  assert.equal(e.scene.dataset.pose, 'rest');
  e.media.matches = false; e.events.motion(); await e.ready();
  assert.equal(e.scene.dataset.ready, 'true');
  e.media.matches = true; e.events.motion();
  assert.equal(e.pending.size, 0);
  assert.equal(e.scene.dataset.pose, 'rest');
});

test('a failed flight image leaves the original illustration visible', async () => {
  const e = environment({ failed: true }); await e.ready();
  assert.equal(e.scene.dataset.state, 'rest');
  assert.equal(e.frames[0].style.opacity, '1');
  assert.equal(e.pending.size, 0);
});

test('hidden tabs and resize settle immediately, without stale transforms', async () => {
  const e = environment(); await e.ready(); e.step(800);
  e.document.hidden = true; e.events.visibilitychange();
  assert.equal(e.pending.size, 0);
  assert.equal(e.bird.style.transform, '');
  e.events.click(); assert.equal(e.pending.size, 0);
  e.document.hidden = false; e.events.click(); e.step(1300);
  e.events.resize();
  assert.equal(e.pending.size, 0);
  assert.equal(e.scene.dataset.pose, 'rest');
});

test('landscape flight enters below the branch and returns to the unchanged landing point', async () => {
  const e = environment(); e.scene.dataset.flightRoute = 'under-branch'; await e.ready();
  const position = () => e.bird.style.transform.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px/).slice(1).map(Number);
  const start = position();
  assert.ok(start[0] > 410 && start[1] > 200, 'begin below and to the right of the scene');
  e.step(1600); const mid = position();
  assert.ok(mid[0] < start[0] && mid[1] > 0, 'approach below the canopy');
  e.step(4199); const end = position();
  assert.ok(Math.abs(end[0]) < .1 && Math.abs(end[1]) < .1, 'touchdown has no positional offset');
  e.step(5250);
  assert.equal(e.scene.dataset.state, 'rest');
  assert.equal(e.bird.style.transform, '');
  assert.equal(e.branch.style.transform, '');
});

// 03.12.2026: Die Flugposen werden auf der Startseite erst angefordert, wenn der Ast geladen ist, spätestens beim load-Ereignis
// (vorher per <link rel=preload> gleich im <head>), damit sie Ast, Landschaft und Schrift nicht die Leitung nehmen. Nicht erst
// nach load: Mit Einwilligung hält Cal.com das load-Ereignis auf. Geflogen wird weiter erst nach dem Dekodieren.
const posen = e => e.frames.filter(f => f.dataset.pose !== 'rest');
test('on the homepage the flight poses are requested once the branch has loaded', async () => {
  const e = environment({ readyState: 'loading' }); await e.ready();
  assert.equal(e.scene.dataset.state, 'arriving');
  assert.ok(posen(e).every(f => !f.src), 'no pose requested before the branch');
  e.events.astload(); await e.ready();
  assert.ok(posen(e).every(f => f.src.endsWith('.webp')));
  assert.equal(e.scene.dataset.ready, 'true');
  assert.equal(e.scene.dataset.pose, 'up');
  assert.equal(e.events.load, undefined, 'load listener removed, no second start');
});

test('without a branch event the load event starts the poses', async () => {
  const e = environment({ readyState: 'loading' }); await e.ready();
  e.events.load(); await e.ready();
  assert.ok(posen(e).every(f => f.src.endsWith('.webp')));
  assert.equal(e.scene.dataset.ready, 'true');
});

test('a branch already in the cache starts the poses at once', async () => {
  const e = environment({ readyState: 'interactive', astFertig: true }); await e.ready();
  assert.ok(posen(e).every(f => f.src.endsWith('.webp')));
  assert.equal(e.scene.dataset.ready, 'true');
});

test('if the flight has not begun after 10 s, Goch sits and does not take off later', async () => {
  const e = environment({ readyState: 'loading' }); await e.ready();
  assert.equal(e.timers.length, 1);
  e.timers[0](); await e.ready();
  assert.equal(e.scene.dataset.state, 'rest');
  assert.equal(e.frames[0].style.opacity, '1');
  assert.equal(e.events.load, undefined, 'load listener removed');
  e.events.astload(); await e.ready();
  assert.ok(posen(e).every(f => !f.src), 'a late branch does not start the flight');
});
