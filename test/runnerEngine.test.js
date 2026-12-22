const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// The game's rules are plain TypeScript with no DOM, so they are compiled here and run as they are.
const RUNNER = path.join(__dirname, '../web/components/activity/runner');
const loaded = new Map();
function load(name) {
  if (loaded.has(name)) return loaded.get(name);
  const source = fs.readFileSync(path.join(RUNNER, `${name}.ts`), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  loaded.set(name, exports);
  new Function('exports', 'require', outputText)(exports, (request) => load(request.replace('./', '')));
  return exports;
}

const engine = load('engine');
const { layersFor } = load('music');
const FRAME = 1 / 60;

/** Plays a run. `pressAt` gives the song time to jump for an event, or null to leave it alone. */
function play(seed, { until, pressAt = (event) => engine.timeAtBeat(event.pressBeat) }) {
  const world = engine.createWorld(seed);
  const seen = new Set();
  const presses = [];
  const cues = [];
  let releaseAt = Infinity;
  while (!world.over && world.beat < until) {
    for (const event of world.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      if (event.type === 'overhead') continue;
      const at = pressAt(event);
      if (at === null) continue;
      const grill = event.kind === 'grill' || event.kind === 'grillLong';
      const end = grill ? engine.timeAtBeat(event.centerBeat + (event.width / 2 + 9) / engine.PX_PER_BEAT) : at + 0.08;
      presses.push({ at, end });
    }
    while (presses.length && presses[0].at <= world.songTime) {
      cues.push(...engine.press(world));
      releaseAt = presses.shift().end;
    }
    if (world.songTime >= releaseAt) {
      engine.release(world);
      releaseAt = Infinity;
    }
    cues.push(...engine.step(world, FRAME, 250));
  }
  return { world, cues, count: (type) => cues.filter((cue) => cue.type === type).length };
}

test('jumping on every beat clears any run without a scratch', () => {
  for (let seed = 0; seed < 25; seed += 1) {
    const { world, count } = play(seed, { until: 500 });
    assert.equal(world.over, false, `seed ${seed} died at beat ${world.beat}`);
    assert.equal(count('hurt'), 0, `seed ${seed} was hit`);
    assert.equal(engine.accuracy(world), 100);
    assert.ok(world.bestCombo > 100);
  }
});

test('the first hit costs the combo and the second one ends the run', () => {
  const { world, cues, count } = play(3, { until: 200, pressAt: () => null });
  assert.equal(count('hurt'), 1);
  assert.equal(count('crash'), 1);
  assert.equal(world.over, true);
  assert.equal(world.spare, 0);
  assert.equal(engine.accuracy(world), 0);
  const types = cues.map((cue) => cue.type);
  assert.ok(types.indexOf('hurt') < types.indexOf('crash'));
});

test('a hit during a combo drops it, and nothing touches the toast for a moment after', () => {
  let skipped = false;
  const { world, cues } = play(5, {
    until: 60,
    pressAt: (event) => {
      if (!skipped && event.type === 'obstacle' && event.pressBeat >= 24) {
        skipped = true;
        return null;
      }
      return engine.timeAtBeat(event.pressBeat);
    },
  });
  assert.equal(cues.filter((cue) => cue.type === 'hurt').length, 1);
  assert.equal(world.over, false);
  assert.ok(world.combo > 0 && world.combo < world.onBeat);
  assert.ok(engine.accuracy(world) < 100 && engine.accuracy(world) > 80);
});

test('the opening is roomier than the run it leads into', () => {
  const late = (seconds, from) => {
    let clean = 0;
    for (let seed = 0; seed < 20; seed += 1) {
      const { count } = play(seed, {
        until: from + 24,
        pressAt: (event) => engine.timeAtBeat(event.pressBeat) + (event.pressBeat >= from ? seconds : 0),
      });
      clean += count('hurt') === 0;
    }
    return clean;
  };
  assert.equal(late(0.12, 0), 20);
  assert.equal(late(-0.12, 0), 20);
});

test('the tune joins after four hits and the full band later', () => {
  assert.equal(layersFor(3, false).lead, false);
  assert.equal(layersFor(4, false).lead, true);
  assert.equal(layersFor(4, false).full, false);
  assert.equal(layersFor(12, false).full, true);
});
