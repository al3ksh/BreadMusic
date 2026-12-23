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
const { recordOf, replay, MAX_TICKS } = load('replay');
const { BOSSES, OPENING, PAIRS, RESTS, SHORT_RESTS, TURN } = load('bosses');
const { BREADS, breadSprite, burntBread, owns } = load('breads');
const { BUN, BURNERS, LID, LOOSE_TOAST, PALETTE, OBSTACLE_SPRITES, RIMMED, SHOT_TURNS, SOOT, flat, isLong, turns, TOAST_HEIGHT, TOAST_WIDTH } = load('sprites');
const FRAME = 1 / 60;
/** The first fight: from its first beat to the first one after it. */
const FIGHT = 7 * engine.BEATS_PER_SECTION;
const FOUGHT = FIGHT + engine.BOSS_SECTIONS * engine.BEATS_PER_SECTION;

/** Plays a run. `pressAt` gives the song time to jump for an event, or null to leave it alone. */
function play(seed, { until, from = null, frame = () => FRAME, tweak, pressAt = (event) => engine.timeAtBeat(event.pressBeat) }) {
  const world = engine.createWorld(seed, from);
  const seen = new Set();
  const presses = [];
  const cues = [];
  let releaseAt = Infinity;
  while (!world.over && world.beat < until) {
    for (const event of world.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      // Nothing to press for: pans are run under, and a trail is caught on the way over a grill.
      if (event.type === 'overhead' || event.lift !== undefined) continue;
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
    cues.push(...engine.step(world, frame()));
  }
  return { world, cues, count: (type) => cues.filter((cue) => cue.type === type).length };
}

test('jumping on every beat clears any run without a scratch', () => {
  for (let seed = 0; seed < 25; seed += 1) {
    // Through all three bosses, on to where the endless tempo tops out and a lap beyond.
    const { world, count } = play(seed, { until: engine.fightStart(4) + FOUGHT - FIGHT + 32 });
    assert.equal(world.over, false, `seed ${seed} died at beat ${world.beat}`);
    assert.equal(count('hurt'), 0, `seed ${seed} was hit`);
    assert.equal(engine.accuracy(world), 100);
    assert.ok(world.bestCombo > 400);
    assert.equal(world.bossesBeaten, 5);
    assert.equal(world.flawless, 5);
  }
});

test('the count is over before the first jump is due', () => {
  const { countText } = load('render');
  assert.deepEqual([0, 1, 2, 3].map((beat) => countText(beat)), ['3', '2', '1', 'GO']);
  assert.equal(countText(4), null);
  for (let seed = 0; seed < 25; seed += 1) {
    const { world } = play(seed, { until: 1 });
    assert.equal(world.events[0].pressBeat, 4);
  }
});

test('a run picks up from the last stop it went past', () => {
  const at = (beat, toasted = []) => engine.lastStop({ beat, toasted });
  const door = FIGHT - 8;
  assert.equal(at(0), null);
  assert.equal(at(door - 1), null);
  assert.deepEqual(at(door), { kind: 'door', beat: door, toasted: [] });
  // Beaten or not, a run that burns before the fight's end goes back to the door of that fight.
  assert.deepEqual(at(FOUGHT - 1, [0]), { kind: 'door', beat: door, toasted: [] });
  assert.deepEqual(at(FOUGHT, [0]), { kind: 'road', beat: FOUGHT, toasted: [0] });
  const second = engine.fightStart(1);
  assert.deepEqual(at(second + 5, [0]), { kind: 'door', beat: second - 8, toasted: [0] });
  const endless = engine.ENDLESS_SECTION * engine.BEATS_PER_SECTION;
  for (const beat of [endless, endless + 900]) assert.deepEqual(at(beat, [0, 1, 2, 3]), { kind: 'endless', beat: endless, toasted: [0, 1, 2] });
});

test('from every stop there is a count in, a fair fight and no shortcut to the secret bread', () => {
  const { countText } = load('render');
  const stops = [0, 1, 2].flatMap((round) => [engine.fightStart(round), engine.roadStart(round + 1)]).map((beat) => engine.lastStop({ beat, toasted: [] }));
  assert.deepEqual(stops.map(({ kind }) => kind), ['door', 'road', 'door', 'road', 'door', 'endless']);
  for (const from of stops) {
    assert.deepEqual([0, 1, 2, 3].map((beat) => countText(from.beat + beat, from.beat)), ['3', '2', '1', 'GO']);
    for (let seed = 0; seed < 12; seed += 1) {
      let first = Infinity;
      const { world, count, cues } = play(seed, {
        from,
        until: from.beat + (from.kind === 'door' ? FOUGHT - FIGHT + 16 : engine.roadStart(2) - engine.roadStart(1)),
        tweak: ({ events }) => { for (const event of events) first = Math.min(first, event.pressBeat); },
      });
      const label = `${from.kind} at ${from.beat}, seed ${seed}`;
      assert.equal(world.over, false, label);
      assert.equal(count('hurt'), 0, label);
      assert.ok(first >= from.beat + 4 && first <= from.beat + 8, `${label}: first press at ${first - from.beat}`);
      assert.equal(world.bossesBeaten, 1, label);
      assert.equal(world.flawless, 0, label);
      // Only the road pays for having come by it.
      assert.equal(count('road'), from.kind === 'door' ? 0 : 1, label);
      if (from.kind === 'door') {
        assert.equal(first, from.beat + 4, label);
        assert.equal(cues.find(({ type }) => type === 'butter')?.event.pressBeat, from.beat + 4, label);
      }
    }
  }
});

test('starting at the door never pays as much as the whole road', () => {
  for (let seed = 0; seed < 10; seed += 1) {
    const whole = play(seed, { until: FOUGHT }).world.score;
    const door = play(seed, { from: engine.lastStop({ beat: FIGHT, toasted: [] }), until: FOUGHT }).world.score;
    assert.ok(door < whole - 1000, `seed ${seed}: ${door} against ${whole}`);
  }
});

/** A player who is good but not perfect, and gives up at some point. Its presses land wherever the frames let them. */
function mortal(seed, { from = null, frame, until, width = 200 }) {
  let state = seed * 7919 + 1;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const { shotCalls } = load('render');
  const { world } = play(seed, {
    from,
    frame,
    until: Infinity,
    pressAt: (event) => (event.pressBeat > until || next() < 0.01 ? null : engine.timeAtBeat(event.pressBeat) + (next() - 0.5) * 0.14),
    // The picture and the sound look at the world as often as they like.
    tweak: (state) => { if (state.tick % 3) shotCalls(state, width); },
  });
  assert.equal(world.over, true);
  return world;
}

test('a run played again from its inputs comes to the same score, whatever the frames were', () => {
  const frames = {
    '7 ms': () => () => 0.007,
    '16.7 ms': () => () => 1 / 60,
    '33 ms': () => () => 1 / 30,
    irregular: () => { let turn = 0; return () => [0.004, 0.031, 0.0167, 0.0001, 0.12, 0.0083, 0.05][(turn += 1) % 7]; },
  };
  const stops = [null, engine.stopAt(FIGHT - 8), engine.stopAt(engine.roadStart(1)), engine.stopAt(engine.roadStart(3))];
  for (const [label, frame] of Object.entries(frames)) {
    for (const [index, from] of stops.entries()) {
      const start = from?.beat ?? 0;
      const world = mortal(3 + index, { from, frame: frame(), until: start + 500, width: 150 + index * 50 });
      const record = JSON.parse(JSON.stringify(recordOf(world)));
      assert.equal(record.from, from?.beat ?? null);
      const again = replay(world.seed, record);
      const { score, bossesBeaten: bosses, bestCombo: combo } = world;
      assert.deepEqual(again, { ok: true, score, bosses, combo, seconds: world.tick / 240 }, `${label}, from ${start}`);
    }
  }
  // The very same inputs through step(), cut into frames of any length.
  const world = mortal(8, { frame: () => FRAME, until: 700 });
  const record = recordOf(world);
  for (const most of [1, 3, 8, 11]) {
    const other = engine.createWorld(8);
    const run = (ticks) => { for (let left = ticks; left > 0;) { const now = Math.min(left, 1 + ((left * 7) % most)); engine.step(other, now / 240); left -= now; } };
    for (const input of record.inputs) {
      run(Math.floor(input / 2));
      if (input % 2) engine.press(other);
      else engine.release(other);
    }
    run(record.ticks - other.tick);
    assert.deepEqual([other.over, other.tick, other.score, other.inputs], [true, record.ticks, world.score, record.inputs]);
  }
});

test('time spent does not depend on how it is cut up, and a frame leaves its rest to the next one', () => {
  const world = engine.createWorld(1);
  for (let frame = 0; frame < 301; frame += 1) engine.step(world, 0.01);
  assert.equal(world.tick, 722);
  // A stall is not made up for.
  engine.step(world, 3);
  assert.equal(world.tick, 734);
});

test('a record that was tampered with is refused', () => {
  const world = mortal(5, { frame: () => FRAME, until: 300 });
  const record = recordOf(world);
  const refuse = (change, reason) => assert.deepEqual(replay(5, { ...record, ...change }), { ok: false, reason });
  assert.equal(replay(5, record).ok, true);
  for (const from of [0, 1, FIGHT, FIGHT - 7, -8, 0.5, NaN, Infinity, '216', undefined, [], engine.roadStart(4), engine.fightStart(3) - 8]) refuse({ from }, 'stop');
  for (const ticks of [0, -5, 1.5, NaN, Infinity, MAX_TICKS + 1, `${record.ticks}`, null]) refuse({ ticks }, 'length');
  for (const inputs of [null, 'x', {}, [-1], [1.5], [NaN], ['3'], [null], [Infinity], [2 * record.ticks], [...record.inputs, 2 * record.ticks], Array(40001).fill(1)]) refuse({ inputs }, 'inputs');
  // Not where it burnt, not burnt at all, or not the same run.
  for (const ticks of [record.ticks - 1, record.ticks + 1, record.ticks + 5000]) refuse({ ticks }, 'unfinished');
  assert.equal(replay(5, { ...record, inputs: [] }).ok, false);
  const other = replay(6, record);
  assert.ok(!other.ok || other.score !== world.score);
  // Every real stop is one to go on from, and nothing between them is.
  const stops = Array.from({ length: 3000 }, (_, beat) => engine.stopAt(beat)).filter(Boolean);
  assert.deepEqual(stops.map(({ kind, beat }) => [kind, beat]), [['door', FIGHT - 8], ['road', engine.roadStart(1)], ['door', engine.fightStart(1) - 8], ['road', engine.roadStart(2)], ['door', engine.fightStart(2) - 8], ['endless', engine.roadStart(3)]]);
});

/** Everything laid out in a stretch of a run, in the order it comes. */
function laidOut(seed, until) {
  const events = new Map();
  play(seed, { until, tweak: (world) => { for (const event of world.events) events.set(event.id, event); } });
  return [...events.values()].sort((a, b) => a.pressBeat - b.pressBeat);
}

test('the first pan and the first grill come alone, with room to see what they want', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const events = laidOut(seed, 200);
    const pan = events.find(({ type }) => type === 'overhead');
    const grill = events.find(({ kind }) => isLong(kind));
    assert.equal(pan.pressBeat, 60);
    assert.equal(grill.pressBeat, 114);
    for (const [lesson, before, after] of [[pan, 4, 4], [grill, 3, 6]]) {
      const close = events.filter((event) => event !== lesson && event.lift === undefined && event.pressBeat > lesson.pressBeat - before && event.pressBeat < lesson.pressBeat + after);
      assert.deepEqual(close.map(({ type, pressBeat }) => `${type} on ${pressBeat}`), [], `seed ${seed}`);
    }
  }
});

test('the notes over the first grill are caught by holding on, and not by a tap', () => {
  const trail = (hold) => {
    const world = engine.createWorld(1);
    let caught = 0;
    let hurt = 0;
    const start = engine.timeAtBeat(114);
    while (world.beat < 119) {
      // Straight to the grill: nothing before it gets in the way.
      for (const event of world.events) if (event.pressBeat < 114) event.resolved = true;
      const before = world.songTime;
      const cues = [];
      if (before < start && before + FRAME >= start) cues.push(...engine.press(world));
      if (before < start + hold && before + FRAME >= start + hold) engine.release(world);
      cues.push(...engine.step(world, FRAME));
      caught += cues.filter((cue) => cue.type === 'note' && cue.event.lift !== undefined).length;
      hurt += cues.filter((cue) => cue.type === 'hurt').length;
    }
    return { caught, hurt };
  };
  assert.deepEqual(trail(1), { caught: 4, hurt: 0 });
  assert.deepEqual(trail(0.08), { caught: 1, hurt: 1 });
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
    play(seed, { until: 2000, tweak: ({ boss }) => { if (boss && !met.includes(boss)) met.push(boss); } });
    const names = met.map(({ boss }) => boss.id);
    assert.deepEqual(names.slice(0, 3), ['toaster', 'kettle', 'oven']);
    names.forEach((name, index) => assert.notEqual(name, names[index - 1], `${name} came twice running`));
    orders.add(names.join());
  }
  assert.ok(orders.size > 3);
  const beat = (section) => section * engine.BEATS_PER_SECTION;
  assert.equal(engine.bpmAt(engine.fightStart(2)), 172);
  // A furious boss drags the song along, and lets go of it when it leaves.
  assert.equal(engine.bpmAt(engine.fightStart(2) + 64), 182);
  assert.equal(engine.bpmAt(FIGHT + 64), engine.bpmAt(FIGHT + 63) + 12);
  assert.ok(engine.bpmAt(FOUGHT) < engine.bpmAt(FOUGHT - 1));
  assert.equal(engine.bpmAt(beat(engine.ENDLESS_SECTION)), 178);
  assert.equal(engine.bpmAt(beat(200)), 196);
  for (let at = 0; at < 1500; at += 7.3) assert.ok(Math.abs(engine.beatAtTime(engine.timeAtBeat(at)) - at) < 1e-6);
});

test('a fight opens, lets up at the end of each part and always leaves more open than the boss can take', () => {
  const tricks = { toaster: /[rW]/, kettle: /V/, oven: /[mM]/ };
  for (const { id, attacks } of BOSSES) {
    const { signature, ...usual } = attacks;
    for (const phrases of Object.values(usual)) {
      assert.ok(phrases.length >= 2);
      for (const phrase of phrases) assert.match(phrase, /^[.sfvwSF*]{8}$/);
    }
    // Nobody else does what a boss is remembered for, and it does more of it once it is furious.
    const count = (phrases) => phrases.join('').replaceAll('.', '').length;
    for (const phrases of Object.values(signature)) {
      assert.match(phrases.join(''), tricks[id]);
      for (const phrase of phrases) assert.match(phrase, /^[.frWVmM]{8}$/);
    }
    assert.ok(count(signature.fury) > count(signature.calm), id);
    // The rage asks for more than the way there, and gives something back all through the fight.
    assert.ok(count([...attacks.rage, ...signature.fury]) >= count([...attacks.script, ...signature.calm]) + 4, id);
    assert.match(attacks.script.join(''), /\*/);
    assert.match(attacks.rage.join('') + TURN, /\*/);
    // A volley is all in capitals, and nothing on the way in is.
    for (const phrase of [...attacks.volley, attacks.script[2], attacks.rage[2]]) assert.match(phrase, /^[.SF]+$/);
    for (const phrase of attacks.lair) assert.doesNotMatch(phrase, /[SF*]/, id);
    // Whatever size an endless fight asks for there is a choice, also for one that cannot slam.
    for (const size of [4, 5, 6]) {
      for (const pool of [attacks.volley, attacks.fury, PAIRS]) {
        const fits = pool.filter((phrase) => engine.openings([phrase]) === size && !phrase.includes('w'));
        assert.ok(new Set(fits).size >= 2, `${id}: ${fits} of size ${size}`);
      }
    }
  }
  assert.match(BOSSES[2].attacks.rage.join(''), /v/);
  assert.doesNotMatch(Object.values(BOSSES[0].attacks).flat(2).join(''), /v/i);
  for (let seed = 0; seed < 12; seed += 1) {
    let checked = 0;
    play(seed, {
      until: 1300,
      tweak: ({ boss, fight }) => {
        if (!boss || fight.lap !== boss.lap) return;
        const { phrases } = fight;
        assert.equal(phrases.length, 16);
        assert.equal(phrases[0], OPENING);
        // Further into the endless ones the first three rests get cut short, the last of them first.
        const rests = [phrases[3], phrases[7], phrases[11], phrases[15]];
        const short = boss.lap < 3 ? 0 : Math.min(3, Math.floor((boss.lap - 2) / 2));
        assert.deepEqual(rests, RESTS.map((rest, index) => (index < 3 && index >= 3 - short ? SHORT_RESTS[index] : rest)));
        assert.equal(phrases[8], TURN);
        assert.ok(engine.openings(phrases) >= boss.maxHits + 3, `${boss.boss.id}: ${engine.openings(phrases)} for ${boss.maxHits}`);
        assert.ok(boss.maxHits >= 20);
        checked += 1;
      },
    });
    assert.ok(checked);
  }
});

test('the first three fights are always the same, with every step of them in its place', () => {
  const layouts = BOSSES.map(() => new Set());
  for (const seed of [1, 2, 3]) {
    for (const round of [0, 1, 2]) {
      const start = engine.fightStart(round);
      const laid = new Map();
      let phrases = null;
      const from = round ? engine.lastStop({ beat: start + 4, toasted: [] }) : null;
      const { count } = play(seed, {
        until: start + FOUGHT - FIGHT,
        from,
        tweak: ({ boss, fight, events }) => {
          if (boss) boss.maxHits = 999;
          if (boss?.lap === round) phrases = fight.phrases;
          for (const { pressBeat, kind, way, type, lift } of events) if (lift === undefined) laid.set(pressBeat - start, `${type} ${kind} ${way}`);
        },
      });
      assert.equal(count('hurt'), 0, `lap ${round}, seed ${seed}`);
      layouts[round].add(phrases.join('|'));
      for (const [beat, step] of [...phrases.join('')].entries()) if (step !== '.') assert.ok(laid.has(beat), `lap ${round}: ${step} on ${beat} is missing`);
    }
  }
  for (const seen of layouts) assert.equal(seen.size, 1);
  // Without an end they are made up as they go.
  const endless = new Set();
  for (const seed of [1, 2, 3, 4]) {
    const start = engine.fightStart(3);
    play(seed, { until: start + 4, from: engine.lastStop({ beat: start - 8, toasted: [0, 1, 2] }), tweak: ({ boss, fight }) => { if (boss) endless.add(`${boss.boss.id} ${fight.phrases.join('|')}`); } });
  }
  assert.ok(endless.size > 1);
});

test('every endless lap asks for more than the last, and a perfect player still gets through all of them', () => {
  const LAPS = 11;
  const grown = new Map();
  for (let seed = 0; seed < 12; seed += 1) {
    const laid = new Set();
    const fights = [];
    const { world, count } = play(seed, {
      until: engine.fightStart(LAPS) - 8,
      tweak: ({ boss, fight, events, twists }) => {
        for (const event of events) if (event.lift === undefined) laid.add(event.pressBeat);
        if (boss && !fights[boss.lap]) fights[boss.lap] = { boss, phrases: fight.phrases, twists, maxHits: boss.maxHits };
      },
    });
    assert.deepEqual([world.over, count('hurt'), world.bossesBeaten, world.flawless], [false, 0, LAPS, LAPS], `seed ${seed}, beat ${world.beat}`);
    for (const [round, { boss, phrases, maxHits }] of fights.entries()) {
      const start = engine.fightStart(round);
      const { downAt } = boss;
      // It never goes down before it has shown its last trick, and nothing it does is left out.
      assert.ok(downAt - start > engine.LAST_TRICK_BEAT, `seed ${seed}, lap ${round}: down on ${downAt - start}`);
      for (const [beat, step] of [...phrases.join('')].entries()) if (step !== '.' && start + beat < downAt) assert.ok(laid.has(start + beat), `seed ${seed}, lap ${round}: ${step} on ${beat} is missing from ${phrases}`);
      if (round < 3) continue;
      const steps = phrases.join('');
      const shots = engine.openings([steps.replaceAll(/[nb]/g, '.')]);
      const before = grown.get(round);
      // The same for everyone, whoever turns up.
      if (before) assert.equal(maxHits, before.maxHits, `lap ${round}`);
      grown.set(round, { maxHits, shots: Math.min(shots, before?.shots ?? Infinity), most: Math.max(shots, before?.most ?? 0), notes: steps.replaceAll(/[^n]/g, '').length });
    }
  }
  const beats = engine.BOSS_SECTIONS * engine.BEATS_PER_SECTION;
  const seconds = (round) => engine.timeAtBeat(engine.fightStart(round) + beats) - engine.timeAtBeat(engine.fightStart(round));
  for (let round = 4; round < LAPS; round += 1) {
    const [last, now] = [grown.get(round - 1), grown.get(round)];
    assert.ok(now.maxHits > last.maxHits, `lap ${round}: ${now.maxHits} after ${last.maxHits}`);
    assert.ok(now.shots > last.most, `lap ${round}: ${now.shots} shots after ${last.most}`);
    assert.ok(now.notes <= last.notes);
    assert.ok(seconds(round) <= seconds(round - 1) + 1e-6);
  }
  assert.ok(grown.get(LAPS - 1).notes < grown.get(3).notes);
  // The rage takes over sooner, until the whole fight is one, and then it is as fast as it gets.
  const raging = (round) => [0, 1, 2, 3].map((part) => engine.bpmAt(engine.fightStart(round) + part * 32) - engine.bpmAt(engine.roadStart(round)));
  assert.deepEqual([raging(3), raging(4), raging(5)], [[0, 0, 10, 10], [0, 10, 10, 10], [6, 6, 6, 6]]);
});

test('whoever is only just on the beat gets through everything and beats every boss as well', () => {
  for (const late of [-0.08, 0.08]) {
    for (let seed = 0; seed < 5; seed += 1) {
      const { world, count } = play(seed, { until: engine.roadStart(9) + 2, pressAt: (event) => engine.timeAtBeat(event.pressBeat) + late });
      assert.deepEqual([count('hurt'), count('smash'), world.bossesBeaten], [0, 0, 9], `${late} s, seed ${seed}`);
    }
  }
});

test('a golden shot goes back on a perfect jump and counts for three', () => {
  for (const [late, worth, grade] of [[0, 3, 'perfect'], [0.08, 1, 'good']]) {
    let gold = null;
    let landed = null;
    let before = null;
    const { cues } = play(7, {
      until: FIGHT + 18,
      pressAt: (event) => engine.timeAtBeat(event.pressBeat) + (event.golden ? late : 0),
      tweak: ({ boss, events, beat }) => {
        gold ??= events.find(({ golden }) => golden) ?? null;
        if (!gold) return;
        if (!gold.resolved) before = boss?.hits;
        else if (boss.returns.length) {
          const [back] = boss.returns;
          assert.deepEqual([back.kind, back.to], ['slice', 'toaster']);
          assert.ok(Math.abs(back.until - back.from - 0.5) < 1e-9);
          assert.equal(boss.hits, before);
        } else landed ??= { hits: boss.hits, beat };
      },
    });
    assert.equal(gold.type, 'obstacle');
    assert.equal(gold.from, 'toaster');
    assert.equal(landed.hits - before, worth);
    assert.equal(cues.find(({ type, event }) => type === 'judge' && event === gold).grade, grade);
    const own = cues.filter(({ type }) => type === 'reflect' || type === 'smash').map(({ type }) => type);
    assert.deepEqual(own, worth === 3 ? ['reflect', 'smash'] : []);
  }
  // Only single low ones glow, only in a fight, and there are some in every one.
  for (let seed = 0; seed < 4; seed += 1) {
    const glowing = laidOut(seed, engine.roadStart(8)).filter(({ golden }) => golden);
    for (const event of glowing) assert.ok(event.type === 'obstacle' && !event.volley && !event.way && !isLong(event.kind) && event.from, event.kind);
    const laps = glowing.map(({ pressBeat }) => { const section = Math.floor(pressBeat / 32); assert.ok(engine.fightPart(section) >= 0); return engine.lap(section); });
    for (let round = 0; round < 8; round += 1) assert.ok(laps.filter((lap) => lap === round).length >= 2, `seed ${seed}, lap ${round}`);
  }
});

test('every endless lap draws its own twists, more of them as it goes on', () => {
  const firsts = new Set();
  for (let seed = 0; seed < 16; seed += 1) {
    const laps = [];
    const from = seed % 2 ? engine.stopAt(engine.roadStart(3)) : null;
    const { world } = play(seed, { from, until: engine.roadStart(9) + 1, tweak: ({ beat, twists }) => { laps[engine.lap(Math.floor(beat / 32))] ??= twists; } });
    assert.deepEqual([3, 4, 5, 6, 7, 8].map((round) => laps[round].length), [1, 1, 2, 2, 3, 3]);
    if (!from) assert.deepEqual(laps.slice(0, 3), [[], [], []]);
    for (const [round, twists] of laps.entries()) {
      if (!twists?.length) continue;
      for (const twist of twists) assert.ok(engine.TWIST_NAMES[twist]);
      assert.equal(new Set(twists).size, twists.length);
      assert.notEqual(twists[0], laps[round - 1]?.[0], `seed ${seed}, lap ${round}`);
      firsts.add(twists[0]);
    }
    assert.equal(world.over, false);
  }
  assert.equal(firsts.size, 4);
});

test('each twist does what its name says', () => {
  const met = { dry: 0, fast: 0, double: 0 };
  for (let seed = 0; seed < 14; seed += 1) {
    const laps = [];
    const events = new Map();
    play(seed, {
      from: engine.stopAt(engine.roadStart(3)),
      until: engine.roadStart(6),
      tweak: (world) => {
        laps[engine.lap(Math.floor(world.beat / 32))] ??= world.twists;
        for (const event of world.events) events.set(event.id, event);
        if (world.boss?.downAt === null && world.fight.lap === world.boss.lap && world.twists.includes('double')) {
          for (const at of [2, 10]) assert.ok(PAIRS.includes(world.fight.phrases[at]));
          met.double += 1;
        }
      },
    });
    for (const event of events.values()) {
      const round = engine.lap(Math.floor(event.pressBeat / 32));
      const [dry, fast] = ['dry', 'fast'].map((twist) => laps[round]?.includes(twist) ?? false);
      if (event.item === 'butter') assert.equal(dry, false);
      if (event.kind in SHOT_TURNS) assert.equal(event.speed, fast ? engine.FAST_SHOT_SPEED : engine.SHOT_SPEED);
      met.dry += dry;
      met.fast += fast;
    }
  }
  for (const [twist, times] of Object.entries(met)) assert.ok(times > 0, twist);
  // In pairs: whatever is not one of two is only there because the phrase has no room for the other.
  for (const phrase of PAIRS) assert.match(phrase, /s\.s|ff/);
});

test('two bosses at once take turns, and the tricks and slams belong to the one on the ground', () => {
  assert.deepEqual(Array.from({ length: 12 }, (_, round) => round).filter(engine.twoAtOnce), [6, 8, 10]);
  const shots = Object.fromEntries(BOSSES.map(({ id, low, high, long }) => [id, [low, high, long]]));
  for (let seed = 0; seed < 8; seed += 1) {
    const events = new Map();
    const bosses = [];
    const { world } = play(seed, {
      from: engine.stopAt(engine.roadStart(3)),
      until: engine.roadStart(9),
      tweak: ({ boss, events: all }) => {
        if (boss) bosses[boss.lap] = boss;
        for (const event of all) events.set(event.id, { ...event });
      },
    });
    assert.equal(world.bossesBeaten, 6);
    for (const { lap, boss, partner } of bosses.filter(Boolean)) {
      assert.equal(partner !== null, engine.twoAtOnce(lap));
      assert.notEqual(partner?.id, boss.id);
      const sent = [...events.values()].filter(({ from, pressBeat }) => from && engine.lap(Math.floor(pressBeat / 32)) === lap);
      const senders = new Set(sent.map(({ from }) => from));
      assert.deepEqual([...senders].sort(), [boss.id, partner?.id].filter(Boolean).sort());
      const turns = new Map();
      for (const { from, kind, way, pressBeat } of sent) {
        // Everything it throws is its own.
        if (kind === 'wave' || kind === 'flood' || way) assert.equal(from, boss.id, `${way ?? kind} from the wrong one`);
        else assert.ok(shots[from].includes(kind), `${kind} from ${from}`);
        const phrase = Math.floor(pressBeat / 8);
        assert.equal(turns.get(phrase) ?? from, from, 'two of them in one phrase');
        turns.set(phrase, from);
      }
      if (!partner) continue;
      const own = [...turns.values()];
      assert.ok(own.filter((from) => from === partner.id).length >= 4);
    }
  }
});

test('the first spring comes alone, and then they turn up on every road but the first', () => {
  const start = engine.roadStart(1);
  const roads = new Set();
  for (let seed = 0; seed < 30; seed += 1) {
    const events = laidOut(seed, engine.roadStart(5));
    const springs = events.filter(({ type }) => type === 'spring');
    const [first] = springs;
    assert.equal(first.pressBeat, start + 18);
    assert.equal(first.centerBeat, first.pressBeat);
    assert.equal(first.kind, null);
    const close = events.filter((event) => event !== first && event.lift === undefined && Math.abs(event.pressBeat - first.pressBeat) < 4);
    assert.deepEqual(close, [], `seed ${seed}`);
    for (const { pressBeat } of springs) {
      const section = Math.floor(pressBeat / 32);
      assert.ok(['verse', 'chorus', 'bridge', 'drop'].includes(engine.sectionKind(section)));
      roads.add(engine.lap(section));
      const arc = events.filter((event) => event.lift > 48 && event.pressBeat > pressBeat && event.pressBeat < pressBeat + 3);
      assert.ok(arc.length >= 3, `${arc.length} notes over a spring on ${pressBeat}`);
    }
  }
  assert.deepEqual([...roads].sort(), [1, 2, 3, 4]);
});

test('a spring reaches notes nothing else does, stays on the smallest screen and does no harm when missed', () => {
  const { groundY } = load('backdrop');
  const beat = engine.roadStart(1) + 18;
  /** Everything but the spring out of the way, and one press. */
  const jump = ({ after = 0, hold = 0.08, broken = false }) => {
    const world = engine.createWorld(1, engine.stopAt(engine.roadStart(1)));
    const out = { notes: 0, top: 0, hurt: 0, spring: 0 };
    const at = engine.timeAtBeat(beat) + after;
    while (world.beat < beat + 5) {
      for (const event of world.events) if (event.lift === undefined && (broken || event.type !== 'spring')) event.resolved = true;
      const before = world.songTime;
      const cues = before < at && before + 1 / 240 >= at ? engine.press(world) : [];
      if (before < at + hold && before + 1 / 240 >= at + hold) engine.release(world);
      for (const { type, grade } of [...cues, ...engine.step(world, 1 / 240)]) {
        if (type === 'note') out.notes += 1;
        if (type === 'hurt') out.hurt += 1;
        if (type === 'spring') out.spring = grade;
      }
      out.top = Math.max(out.top, world.lift);
    }
    return out;
  };
  const sprung = jump({});
  assert.deepEqual([sprung.notes, sprung.spring], [3, 'perfect']);
  assert.ok(sprung.top > 44 && sprung.top <= groundY(72) - TOAST_HEIGHT - 1, `${sprung.top} up`);
  assert.equal(jump({ after: 0.08 }).spring, 'good');
  // Held on to or not is all the same.
  assert.deepEqual(jump({ hold: 2 }), sprung);
  // The same notes with a plain jump, whenever it comes and however long it is held.
  for (let after = -0.6; after < 1.2; after += 0.02) for (const hold of [0.08, 2]) assert.equal(jump({ after, hold, broken: true }).notes, 0, `${after} s after`);

  const missed = (pressAt) => {
    let combo = 0;
    const { world, count, cues } = play(2, {
      from: engine.stopAt(engine.roadStart(1)),
      until: beat + 5,
      pressAt,
      tweak: (state) => { if (state.beat < beat) combo = state.combo; },
    });
    assert.ok(combo > 0);
    assert.deepEqual([count('hurt'), count('spring'), world.spare, world.scratched, world.combo], [0, 0, 1, true, 0]);
    assert.equal(engine.accuracy(world), 100);
    assert.equal(cues.filter(({ type, event }) => type === 'judge' && event.type === 'spring').length, 1);
  };
  missed((event) => (event.type === 'spring' ? null : engine.timeAtBeat(event.pressBeat)));
  missed((event) => engine.timeAtBeat(event.pressBeat) + (event.type === 'spring' ? 0.15 : 0));
});

test('a high shot is out of the way of whoever stands and square in the way of whoever jumps', () => {
  const jump = 41;
  for (const { high } of BOSSES) {
    const image = OBSTACLE_SPRITES[high];
    const bottom = engine.overheadBottom(high);
    // Clear over the toast's head, and still in the way at the top of a jump.
    assert.ok(bottom >= TOAST_HEIGHT * 2, `${high} at ${bottom}`);
    assert.ok(bottom + image.height > jump, `${high} tops out at ${bottom + image.height}`);
  }
  const at = (lift) => {
    const world = engine.createWorld(1);
    while (world.beat < FIGHT + 1) world.events = [], engine.step(world, FRAME);
    const [event] = BOSSES.map(({ high }) => ({ id: -1, type: 'overhead', kind: high, pressBeat: world.beat, centerBeat: world.beat, width: 13, speed: 1.25, profile: [], pressOffset: null, resolved: false, collected: false }));
    world.events = [event];
    world.lift = lift;
    world.velocity = 0;
    return engine.step(world, 1 / 240).some(({ type }) => type === 'hurt');
  };
  assert.equal(at(0), false);
  assert.equal(at(10), false);
  assert.equal(at(30), true);
  assert.equal(at(38), true);
  // There is nothing over it to run into.
  assert.equal(at(60), false);
});

test('nobody misses the last trick: a boss keeps some of itself back until its signature comes round again', () => {
  for (const round of [0, 1, 2]) {
    const start = engine.fightStart(round);
    let down = null;
    play(3, {
      until: start + FOUGHT - FIGHT,
      from: round ? engine.lastStop({ beat: start + 4, toasted: [] }) : null,
      // One hit from the end from the start.
      tweak: ({ boss, beat }) => {
        if (boss?.lap !== round) return;
        if (boss.downAt === null) boss.hits = Math.max(boss.hits, boss.maxHits - Math.max(1, engine.keptBack(boss, beat)));
        else down ??= boss.downAt - start;
      },
    });
    assert.ok(down > engine.LAST_TRICK_BEAT, `lap ${round}: down on ${down}`);
  }
});

/** Plays up to a boss's last scene, and through it, a frame at a time. */
function lastScene(seed, { late = false, during } = {}) {
  let before = null;
  const seen = { frames: 0 };
  const { world, cues } = play(seed, {
    until: FOUGHT + 6,
    tweak: (state) => {
      const { boss, beat, scene } = state;
      if (late && boss?.downAt === null) {
        // The last note of the fight, moved to its very last beat: the band comes back in the next section.
        boss.maxHits = beat < FOUGHT - 3 ? 99 : boss.hits + 1;
        for (const event of state.events) {
          if (event.type !== 'note' || event.resolved || event.pressBeat !== FOUGHT - 4) continue;
          event.pressBeat += 3.25;
          event.centerBeat += 3.25;
        }
        if (beat >= FOUGHT - 0.75 && state.lift === 0) engine.press(state);
      }
      if (!scene) return;
      before ??= { score: state.score, spare: state.spare, onBeat: state.onBeat, songTime: state.songTime, to: scene.to, downAt: boss.downAt, wall: 0 };
      seen.frames += 1;
      during?.(state, seen);
    },
  });
  return { world, cues, before, ...seen };
}

test('a beaten boss gets a last scene with nothing in it to do or to lose', () => {
  for (const late of [false, true]) {
    let hops = 0;
    let slowest = Infinity;
    let last = null;
    const { world, cues, before, frames } = lastScene(4, {
      late,
      // Hammering on the button all through it.
      during: (state, { frames: frame }) => {
        if (frame % 9 === 0) engine.press(state);
        if (state.lift > 0 && last === state.songTime) hops += 1;
        if (frame % 9 === 4) engine.release(state);
        if (last !== null) slowest = Math.min(slowest, state.songTime - last);
        last = state.songTime;
        assert.ok(state.events.every((event) => event.resolved || event.pressBeat >= engine.comeback(state.boss.downAt) + 2));
      },
    });
    const from = cues.findIndex(({ type }) => type === 'bossDown');
    const to = cues.findIndex(({ type }) => type === 'bossGone');
    assert.ok(from >= 0 && to > from);
    // The hit that did it is judged like any other, and then there is nothing more to get right.
    const inside = cues.slice(cues.findIndex(({ type }) => type === 'fall'), to).map(({ type }) => type);
    for (const type of ['hurt', 'crash', 'judge', 'dodge', 'note', 'bossHit']) assert.ok(!inside.includes(type), type);
    assert.equal(inside.filter((type) => type === 'fall').length, BOSSES[0].fall.length);
    // It still hops about while everything else stands still.
    assert.ok(hops > 0);
    assert.ok(Math.abs(frames * FRAME - engine.SCENE_SECONDS) < 0.1, `${frames * FRAME} s`);
    // The counter comes to a stop, never goes backwards, and the band finds it on the half bar.
    assert.ok(slowest >= 0);
    const back = engine.beatAtTime(before.to);
    assert.ok(Math.abs(back - engine.comeback(before.downAt)) < 1e-6);
    assert.equal(Math.round(back) % 2, 0);
    assert.ok(back - before.downAt > 0.7 && back - before.downAt < 2.8);
    if (late) assert.ok(back > FOUGHT, `back on ${back - FOUGHT}`);
    assert.equal(world.scene, null);
    assert.equal(world.over, false);
  }
});

test('the band is woken on time for the end of the scene', () => {
  const scene = { age: engine.SCENE_SECONDS - 0.25, from: 0, to: 120, step: 0, points: 0, healed: false };
  assert.ok(Math.abs(engine.sceneSongTime(scene) - 119.75) < 1e-9);
  assert.equal(engine.sceneSongTime({ ...scene, age: engine.SCENE_SECONDS }), 120);
  for (const { fall } of BOSSES) {
    assert.deepEqual([...fall].sort((a, b) => a - b), fall);
    assert.ok(fall[0] >= engine.HIT_STOP && fall.at(-1) < engine.SCENE_SECONDS);
  }
});

test('the jam picked up on the road is thrown at a winded boss, one jar a breather', () => {
  const { cues } = play(6, { until: FOUGHT, tweak: ({ boss }) => { if (boss) boss.maxHits = 99; } });
  const at = new Map();
  const jars = [];
  play(6, {
    until: FOUGHT,
    tweak: (world) => {
      if (world.boss) world.boss.maxHits = 99;
      jars.push(world.jars);
      if (world.boss?.jamAt) at.set(world.boss.jamAt - FIGHT, world.boss.hits);
    },
  });
  assert.equal(Math.max(...jars), engine.MAX_JARS);
  assert.deepEqual([...at.keys()], [24, 56, 88]);
  assert.equal(cues.filter(({ type }) => type === 'throw').length, 3);
  assert.equal(cues.filter(({ type }) => type === 'splat').length, 3);
  assert.equal(jars.at(-1), 0);
  // Out of the way of a fight that is already won.
  const won = play(6, { until: FOUGHT, tweak: ({ boss }) => { if (boss) boss.maxHits = 1; } });
  assert.equal(won.count('throw'), 0);
});

test('butter waits at the door and takes one more hit', () => {
  let before = null;
  const { cues } = play(6, { until: FIGHT + 4, tweak: (world) => { before ??= world.beat >= FIGHT - 12 ? world.spare : null; } });
  assert.equal(before, 1);
  const butter = cues.filter(({ type }) => type === 'butter');
  assert.equal(butter.length, 1);
  assert.equal(butter[0].healed, false);
  const hits = [];
  const { world, cues: all } = play(6, {
    until: FOUGHT,
    pressAt: (event) => (event.pressBeat < FIGHT ? engine.timeAtBeat(event.pressBeat) : null),
    tweak: (state) => hits.push(state.spare),
  });
  assert.equal(Math.max(...hits), 2);
  assert.deepEqual(all.filter(({ type }) => type === 'hurt').map(({ buttered }) => buttered), [true, false]);
  assert.equal(world.over, true);
  assert.equal(world.flawless, 0);
});

test('only bosses beaten before the first hit count as flawless', () => {
  let hit = false;
  const { world } = play(6, {
    until: 1000,
    pressAt: (event) => {
      if (hit || event.type !== 'obstacle' || event.pressBeat < FOUGHT + 8) return engine.timeAtBeat(event.pressBeat);
      hit = true;
      return null;
    },
  });
  assert.equal(world.bossesBeaten, 3);
  assert.equal(world.flawless, 1);
});

test('a boss turns furious for the back half of its fight, and an endless one starts that way', () => {
  const { cues } = play(3, { until: FOUGHT, tweak: ({ boss }) => { if (boss) boss.maxHits = 99; } });
  assert.equal(cues.filter(({ type }) => type === 'furious').length, 1);
  const rage = new Map();
  play(3, {
    until: engine.fightStart(3) + 100,
    tweak: ({ beat, boss }) => {
      if (boss?.downAt === null && !rage.get(boss.lap)?.furious) rage.set(boss.lap, { furious: boss.furious, into: beat - boss.section * engine.BEATS_PER_SECTION });
    },
  });
  for (const round of [0, 1, 2]) assert.ok(Math.abs(rage.get(round).into - engine.FURIOUS_BEAT) < 0.1);
  assert.ok(rage.get(3).into < 0.1);
});

test('beating a boss heals the toast and turns what it had left into notes', () => {
  const { world, cues } = play(4, { until: FOUGHT, tweak: (state) => { if (state.boss?.downAt === null) state.spare = 0; } });
  const down = cues.find((cue) => cue.type === 'bossGone');
  assert.equal(down.healed, true);
  assert.equal(world.spare, 1);
  assert.equal(world.bossesBeaten, 1);
  assert.ok(world.events.every((event) => event.resolved || !(event.kind in SHOT_TURNS)));
  assert.ok(cues.slice(cues.indexOf(down)).some((cue) => cue.type === 'note'));
});

test('a boss that is not beaten leaves when its time is up', () => {
  const { world, count } = play(4, { until: FOUGHT + 8, tweak: ({ boss }) => { if (boss) boss.maxHits = 99; } });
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
      until: FOUGHT + 8,
      tweak: ({ beat, boss, events }) => {
        if (boss) boss.maxHits = beat < FOUGHT - 7 ? 99 : boss.hits + 1;
        if (boss?.downAt && downAt === null) downAt = boss.downAt;
        if (downAt === null) return;
        const threats = events.filter((event) => !event.resolved && event.type !== 'note' && event.pressBeat < engine.comeback(downAt) + engine.REST_BEATS);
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
  assert.equal(new Set(ids.map((id) => tune(7, id))).size, 3);
  for (const id of ids) assert.equal(tune(17, id), tune(7, id));
});

test('the music stops when a boss goes down and comes back as a fanfare', () => {
  const fight = { boss: 'oven', downAt: FIGHT + 48.8 };
  const voices = (beat) => new Set(Array.from({ length: 8 }, (_, step) => arrange(beat * 4 + step, fight)).flat().map(({ voice }) => voice));
  assert.ok(voices(FIGHT + 46).has('tom'));
  assert.equal(engine.comeback(fight.downAt), FIGHT + 50);
  assert.deepEqual(Array.from({ length: 4 }, (_, step) => arrange((FIGHT + 49) * 4 + step, fight)).flat(), []);
  const back = arrange((FIGHT + 50) * 4, fight);
  assert.ok(back.some(({ voice }) => voice === 'crash'));
  assert.ok(back.some(({ voice, layer }) => voice === 'lead' && layer === 'base'));
  // The next verse is its usual self.
  assert.deepEqual(arrange(FOUGHT * 4 + 4, fight), arrange(FOUGHT * 4 + 4));
  // Unless the boss went down with the last note of the fight: then the fanfare gets to finish.
  const late = { boss: 'oven', downAt: FOUGHT - 0.5 };
  assert.ok(arrange((FOUGHT + 2) * 4, late).some(({ voice }) => voice === 'crash'));
  assert.notDeepEqual(arrange((FOUGHT + 4) * 4, late), arrange((FOUGHT + 4) * 4));
  const verse = (FOUGHT + 2 + engine.ENCORE_BEATS) * 4;
  assert.deepEqual(arrange(verse, late), arrange(verse));
});

test('two bosses share the tune, and an endless fight starts a step up', () => {
  const lead = (beat, fight) => Array.from({ length: 32 }, (_, step) => arrange(beat * 4 + step, fight)).flat().filter(({ voice, layer }) => voice === 'lead' && layer === 'lead').map(({ midi }) => midi);
  const start = engine.fightStart(6);
  const both = { boss: 'toaster', partner: 'kettle', downAt: null };
  for (const phrase of [0, 1, 2]) {
    const beat = start + phrase * 8;
    assert.deepEqual(lead(beat, both), lead(beat, { boss: engine.partnersTurn(beat) ? 'kettle' : 'toaster', downAt: null }));
  }
  assert.notDeepEqual(lead(start + 8, both), lead(start + 8, { boss: 'toaster', downAt: null }));
  assert.deepEqual(lead(start, both), lead(FIGHT, both).map((midi) => midi + 1));
});

test('the band drops back while the boss is out of breath and plays higher once it is furious', () => {
  const fight = { boss: 'toaster', downAt: null };
  const bar = (beat, voice) => Array.from({ length: 16 }, (_, step) => arrange(beat * 4 + step, fight)).flat().filter((note) => !voice || note.voice === voice);
  assert.ok(bar(FIGHT + 24).length < bar(FIGHT + 16).length * 0.6);
  const lead = (beat) => bar(beat, 'lead').map(({ midi }) => midi);
  assert.deepEqual(lead(FIGHT + 64), lead(FIGHT).map((midi) => midi + 2));
  assert.deepEqual(lead(FIGHT + 96), lead(FIGHT).map((midi) => midi + 4));
});

test('a boss calls its shots on the beat, in the rhythm they are to be jumped in', () => {
  const { shotCalls } = load('render');
  for (const view of [150, 170, 200, 240, 300]) {
    const heard = new Map();
    const pressed = new Map();
    const fights = new Map();
    play(2, {
      until: engine.roadStart(3),
      tweak: (world) => {
        const section = world.boss?.section ?? 'lair';
        for (const { beat, shot, step } of shotCalls(world, view)) {
          if (world.boss) {
            const into = beat - section * engine.BEATS_PER_SECTION;
            assert.ok(into >= 2, `called on beat ${into}, before it landed`);
            fights.set(section, world.boss.boss.id);
          }
          // Everything leaves on a beat; a volley is loaded in halves before that, and what is shown off
          // for a signature comes in quarters at the closest, which is as fine as the song is written.
          const thrown = ['low', 'high', 'long', 'slam', 'dark', 'drop'].includes(shot);
          assert.ok(Number.isInteger(thrown ? beat : beat * 4), `${shot} on ${beat}`);
          heard.set(`${beat}${shot}${step}`, { beat, shot, section });
        }
        for (const event of world.events) {
          if (event.kind in SHOT_TURNS) pressed.set(event.id, event.pressBeat);
          if (event.sentBeat !== undefined) assert.ok(event.pressBeat - event.sentBeat >= 2, `${event.kind} with no notice, ${view} wide`);
        }
      },
    });
    const presses = new Set(pressed.values());
    assert.equal(fights.size, 3);
    // Each fight, and the road to it, keeps to one distance between hearing a shot and jumping it.
    for (const group of ['lair', ...fights.keys()]) {
      const calls = [...heard.values()].filter(({ shot, section }) => section === group && ['low', 'high', 'slam', 'dark'].includes(shot)).map(({ beat }) => beat);
      assert.ok(calls.length >= 8, `${group}: ${calls.length} calls`);
      // Never less than two, however narrow the screen.
      assert.ok([2, 3, 4].some((lead) => calls.every((beat) => presses.has(beat + lead))), `${group}, ${view} wide: calls do not match the jumps`);
    }
    // All of a volley is up before the first of it goes.
    const loads = [...heard.values()].filter(({ shot }) => shot === 'load');
    assert.ok(loads.length >= 12);
    // Every signature is heard coming: the rain goes up, the kettle whistles, the oven shows its order.
    const heardOf = (...shots) => [...heard.values()].filter(({ shot }) => shots.includes(shot)).length;
    assert.ok(heardOf('pop') >= 8 && heardOf('drop') >= 8, `${heardOf('pop')} pops`);
    assert.equal(heardOf('whistle'), 8);
    assert.ok(heardOf('signHot') >= 5 && heardOf('signCold') >= 2);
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
  assert.deepEqual(open({ best: 0, combo: 0, bosses: 0, flawless: 0 }), ['toast']);
  assert.deepEqual(open({ best: 1999, combo: 20, bosses: 1, flawless: 1 }), ['toast', 'butter', 'bagel']);
  assert.deepEqual(open({ best: 2000, combo: 20, bosses: 3, flawless: 2 }), ['toast', 'butter', 'rye', 'bagel', 'croissant']);
  assert.deepEqual(open({ best: 9e9, combo: 999, bosses: 99, flawless: 3 }), ['toast', 'butter', 'rye', 'bagel', 'croissant', 'golden']);
  // The last one is only ever handed out.
  const nothing = { best: 0, combo: 0, bosses: 0, flawless: 0 };
  assert.deepEqual(BREADS.filter((bread) => owns(bread, nothing, ['golden', 'beta'])).map(({ id }) => id), ['toast', 'golden', 'beta']);
});

/** A boss in every mix of poses, cold and furious. */
function bossPoses({ pose }) {
  return Array.from({ length: 32 }, (_, bits) => pose({ tuck: !!(bits & 1), bite: !!(bits & 2), blink: !!(bits & 4), trick: !!(bits & 8) }, !!(bits & 16)));
}

test('the art is made of whole rows in known colours', () => {
  for (const image of [...Object.values(OBSTACLE_SPRITES), ...Object.values(RIMMED), SOOT, LID, BUN, LOOSE_TOAST, ...Object.values(BURNERS), ...turns(LID), flat(BOSSES[1].looks.small.pose({}, false)), ...BOSSES.flatMap(({ looks }) => Object.values(looks)).flatMap(bossPoses)]) {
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
  const start = FIGHT;
  const end = FOUGHT;
  assert.equal(at(start - 12), null);
  assert.equal(at(start - 2).from, engine.TOAST_CENTER + 2 * engine.PX_PER_BEAT);
  assert.equal(at(start).from, engine.TOAST_CENTER);
  assert.ok(at(start + 16).from < 0 && at(start + 16).to > 300);
  assert.equal(at(end).to, engine.TOAST_CENTER);
  assert.equal(at(end + 2), null);
});

test('the words over what is not to be jumped come once, to whoever has never been past it', () => {
  const { sayStayDown } = load('render');
  const said = (far, until) => {
    const heard = new Set();
    play(2, { until, tweak: ({ events }) => { for (const event of events) if (sayStayDown(event, far)) heard.add(event.pressBeat); } });
    return [...heard];
  };
  const [first, ...rest] = said(0, engine.fightStart(2));
  assert.ok(first > FIGHT - engine.BEATS_PER_SECTION && first < FIGHT, `on ${first}`);
  assert.deepEqual(rest, []);
  // Burnt before it, they are still new. Once past it, never again.
  assert.deepEqual(said(first - 1, FIGHT), [first]);
  assert.deepEqual(said(first + 1, FIGHT), []);
});

test('a run tells the outside where it has got to, and only when that changes', () => {
  const told = [];
  const tell = (world) => {
    const { stage, boss, beaten } = engine.reportOf(world);
    const now = [stage, boss, beaten].filter((part) => part !== null).join(' ');
    if (told.at(-1) !== now) told.push(now);
  };
  play(3, { until: engine.fightStart(3) + 4, tweak: tell });
  assert.equal(told.shift(), 'road toaster 0');
  assert.deepEqual(told, ['boss toaster 0', 'road kettle 1', 'boss kettle 1', 'road oven 2', 'boss oven 2', 'endless 3', told.at(-1)]);
  assert.match(told.at(-1), /^boss \w+ 3$/);
  const { world } = play(3, { until: 200, pressAt: () => null });
  assert.deepEqual(engine.reportOf(world), { stage: 'over', boss: null, beaten: 0, score: world.score });
});
