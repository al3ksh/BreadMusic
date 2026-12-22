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
const { arrange, layersFor } = load('music');
const { BOSSES } = load('bosses');
const { BREADS, breadSprite, burntBread } = load('breads');
const { PALETTE, OBSTACLE_SPRITES, SHOT_TURNS, isLong, TOAST_HEIGHT, TOAST_WIDTH } = load('sprites');
const FRAME = 1 / 60;

/** Plays a run. `pressAt` gives the song time to jump for an event, or null to leave it alone. */
function play(seed, { until, view = 250, tweak, pressAt = (event) => engine.timeAtBeat(event.pressBeat) }) {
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
      const end = isLong(event.kind) ? engine.timeAtBeat(event.centerBeat + (event.width / 2 + 9) / engine.PX_PER_BEAT) : at + 0.08;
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
    tweak?.(world);
    cues.push(...engine.step(world, FRAME, view));
  }
  return { world, cues, count: (type) => cues.filter((cue) => cue.type === type).length };
}

test('jumping on every beat clears any run without a scratch', () => {
  for (let seed = 0; seed < 25; seed += 1) {
    // Through all three bosses, on to where the endless tempo tops out and a lap beyond.
    const { world, count } = play(seed, { until: 1312, view: seed % 2 ? 250 : 150 });
    assert.equal(world.over, false, `seed ${seed} died at beat ${world.beat}`);
    assert.equal(count('hurt'), 0, `seed ${seed} was hit`);
    assert.equal(engine.accuracy(world), 100);
    assert.ok(world.bestCombo > 400);
    assert.equal(world.bossesBeaten, 8);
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

test('three bosses in turn, then furious ones in any order at a tempo with a ceiling', () => {
  const orders = new Set();
  for (let seed = 0; seed < 12; seed += 1) {
    const met = [];
    play(seed, { until: 1300, tweak: ({ boss }) => { if (boss && !met.includes(boss)) met.push(boss); } });
    const names = met.map(({ boss }) => boss.id);
    assert.deepEqual(names.slice(0, 3), ['toaster', 'kettle', 'oven']);
    names.forEach((name, index) => assert.notEqual(name, names[index - 1], `${name} came twice running`));
    met.forEach(({ boss, maxHits }, index) => assert.equal(maxHits, boss.hits[index < 3 ? 0 : 1]));
    orders.add(names.join());
  }
  assert.ok(orders.size > 3);
  const beat = (section) => section * engine.BEATS_PER_SECTION;
  assert.equal(engine.bpmAt(beat(engine.ENDLESS_SECTION) - 1), 172);
  assert.equal(engine.bpmAt(beat(engine.ENDLESS_SECTION)), 178);
  assert.equal(engine.bpmAt(beat(200)), 196);
  for (let at = 0; at < 1500; at += 7.3) assert.ok(Math.abs(engine.beatAtTime(engine.timeAtBeat(at)) - at) < 1e-6);
});

test('every boss can be beaten with a few hits to spare', () => {
  for (const boss of BOSSES) {
    boss.sets.forEach((sets, index) => {
      for (const set of sets) {
        assert.equal(set.length, 4);
        for (const phrase of set) assert.match(phrase, /^[.sfv]{8}$/);
        const hits = set.join('').replace(/\./g, '').length;
        assert.ok(hits >= boss.hits[index] + 2, `${boss.id} ${set.join(' ')} holds ${hits}`);
      }
    });
  }
});

test('beating a boss heals the toast and turns what it had left into notes', () => {
  const { world, cues } = play(4, { until: 188, tweak: (state) => { if (state.boss && !state.boss.hits) state.spare = 0; } });
  const down = cues.find((cue) => cue.type === 'bossDown');
  assert.equal(down.healed, true);
  assert.equal(world.spare, 1);
  assert.equal(world.bossesBeaten, 1);
  assert.ok(world.events.every((event) => event.resolved || !(event.kind in SHOT_TURNS)));
  assert.ok(cues.slice(cues.indexOf(down)).some((cue) => cue.type === 'note'));
});

test('a boss that is not beaten leaves with its section', () => {
  const { world, count } = play(4, { until: 200, tweak: ({ boss }) => { if (boss) boss.maxHits = 99; } });
  assert.equal(count('bossDown'), 0);
  assert.equal(world.bossesBeaten, 0);
  assert.equal(world.boss, null);
});

test('a boss that goes down late still leaves a bar with nothing in it that hurts', () => {
  let checked = 0;
  for (let seed = 0; seed < 12; seed += 1) {
    // One hit at the very end of the fight finishes it, with the next verse already on its way.
    let downAt = null;
    const { cues } = play(seed, {
      until: 200,
      view: seed % 2 ? 300 : 150,
      tweak: ({ beat, boss, events }) => {
        if (boss) boss.maxHits = beat < 186 ? 99 : boss.hits + 1;
        if (boss?.downAt && downAt === null) downAt = boss.downAt;
        if (downAt === null) return;
        const threats = events.filter((event) => !event.resolved && event.type !== 'note' && event.pressBeat < downAt + engine.REST_BEATS);
        assert.deepEqual(threats.map(({ kind, pressBeat }) => `${kind} on ${pressBeat}`), []);
        checked += 1;
      },
    });
    assert.ok(cues.some((cue) => cue.type === 'bossDown'), `seed ${seed}`);
  }
  assert.ok(checked > 100);
});

test('every boss keeps its own tune, whichever lap it turns up in', () => {
  const tune = (section, boss) => Array.from({ length: 128 }, (_, step) => arrange(section * 128 + step, { boss, downAt: null }).filter(({ voice, layer }) => voice === 'lead' && layer === 'lead').map(({ midi }) => midi)).join();
  const ids = BOSSES.map(({ id }) => id);
  assert.equal(new Set(ids.map((id) => tune(5, id))).size, 3);
  for (const id of ids) assert.equal(tune(20, id), tune(5, id));
});

test('the music stops when a boss goes down and comes back as a fanfare', () => {
  const fight = { boss: 'oven', downAt: 5 * 32 + 16.8 };
  const voices = (beat) => new Set(Array.from({ length: 8 }, (_, step) => arrange(beat * 4 + step, fight)).flat().map(({ voice }) => voice));
  assert.ok(voices(5 * 32 + 14).has('tom'));
  const gap = Array.from({ length: 2 }, (_, step) => arrange((5 * 32 + 17.5) * 4 + step, fight)).flat();
  assert.deepEqual([...new Set(gap.map(({ voice }) => voice))], ['hat']);
  const back = arrange((5 * 32 + 18) * 4, fight);
  assert.ok(back.some(({ voice }) => voice === 'crash'));
  assert.ok(back.some(({ voice, layer }) => voice === 'lead' && layer === 'base'));
  // The next verse is its usual self.
  assert.deepEqual(arrange(6 * 128 + 4, fight), arrange(6 * 128 + 4));
});

test('the music always has time to stop, however close to the half bar a boss goes down', () => {
  // The audio works 0.18 s ahead, so what it has already sent off cannot be the fanfare's first step.
  for (let downAt = 5 * 32 + 8; downAt < 5 * 32 + 28; downAt += 0.05) {
    const sent = Math.floor(engine.beatAtTime(engine.timeAtBeat(downAt) + 0.18) * 4);
    const next = arrange(sent + 1, { boss: 'oven', downAt });
    assert.ok(next.every(({ voice }) => voice === 'hat') || next.some(({ voice }) => voice === 'crash'), `down on ${downAt}`);
  }
});

test('a boss calls its shots on the beat, in the rhythm they are to be jumped in', () => {
  const { shotCalls } = load('render');
  for (const view of [150, 170, 200, 240, 300]) {
    const heard = new Map();
    const pressed = new Map();
    const fights = new Map();
    play(2, {
      until: 32 * 16,
      view,
      tweak: (world) => {
        if (!world.boss) return;
        const start = world.boss.section * engine.BEATS_PER_SECTION;
        for (const { beat, shot } of shotCalls(world, view)) {
          assert.ok(Number.isInteger(beat));
          assert.ok(beat >= start + 2, `called on beat ${beat - start}, before it landed`);
          heard.set(`${beat}${shot}`, { beat, shot, section: world.boss.section });
          fights.set(world.boss.section, world.boss.boss.id);
        }
        for (const event of world.events) if (event.kind in SHOT_TURNS) pressed.set(event.id, event.pressBeat);
      },
    });
    const presses = new Set(pressed.values());
    assert.equal(fights.size, 3);
    // Each fight keeps to one distance between hearing a shot and jumping it.
    for (const [section, id] of fights) {
      const calls = [...heard.values()].filter((call) => call.shot !== 'long' && call.section === section).map(({ beat }) => beat);
      assert.ok(calls.length >= 5);
      assert.ok([1, 2, 3].some((lead) => calls.every((beat) => presses.has(beat + lead))), `${id}, ${view} wide: calls do not match the jumps`);
    }
  }
});

test('every bread keeps the same outline box and is won one step at a time', () => {
  for (const bread of BREADS) {
    assert.equal(bread.body.length, 11);
    const drawn = ['calm', 'happy', 'worried'].flatMap((mood) => [false, true].map((singed) => breadSprite(bread, 'stand', { mood, singed })));
    for (const image of [...drawn, burntBread(bread)]) {
      assert.equal(image.rows.length, TOAST_HEIGHT);
      for (const row of image.rows) assert.equal(row.length, TOAST_WIDTH);
      for (const key of image.rows.join('').replaceAll('.', '')) assert.ok(PALETTE[key], `${bread.id} uses ${key}`);
    }
  }
  const open = (record) => BREADS.filter((bread) => bread.unlocked(record)).map((bread) => bread.id);
  assert.deepEqual(open({ best: 0, combo: 0, bosses: 0 }), ['toast']);
  assert.deepEqual(open({ best: 1999, combo: 20, bosses: 1 }), ['toast', 'butter', 'bagel']);
  assert.deepEqual(open({ best: 2000, combo: 20, bosses: 3 }), ['toast', 'butter', 'rye', 'bagel', 'croissant']);
});

/** A boss in every mix of poses, cold and furious. */
function bossPoses({ pose }) {
  return Array.from({ length: 32 }, (_, bits) => pose({ tuck: !!(bits & 1), bite: !!(bits & 2), blink: !!(bits & 4), trick: !!(bits & 8) }, !!(bits & 16)));
}

test('the art is made of whole rows in known colours', () => {
  for (const image of [...Object.values(OBSTACLE_SPRITES), ...BOSSES.flatMap(({ looks }) => Object.values(looks)).flatMap(bossPoses)]) {
    for (const row of image.rows) assert.equal(row.length, image.width);
    for (const key of image.rows.join('').replaceAll('.', '')) assert.ok(PALETTE[key], `unknown colour ${key}`);
  }
  for (const { looks } of BOSSES) {
    assert.deepEqual([looks.small.width, looks.small.height], [32, 24]);
    assert.deepEqual([looks.big.width, looks.big.height], [48, 36]);
    // No two moods look alike.
    for (const look of Object.values(looks)) assert.equal(new Set(bossPoses(look).map(({ rows }) => rows.join())).size, 32);
  }
});

test('the door of a boss room passes the toast on the first beat of the fight and the first after it', () => {
  const { roomSpan } = load('rooms');
  const at = (beat) => roomSpan({ beat }, 300);
  const start = 5 * engine.BEATS_PER_SECTION;
  const end = start + engine.BEATS_PER_SECTION;
  assert.equal(at(start - 12), null);
  assert.equal(at(start - 2).from, engine.TOAST_CENTER + 2 * engine.PX_PER_BEAT);
  assert.equal(at(start).from, engine.TOAST_CENTER);
  assert.ok(at(start + 16).from < 0 && at(start + 16).to > 300);
  assert.equal(at(end).to, engine.TOAST_CENTER);
  assert.equal(at(end + 2), null);
});
