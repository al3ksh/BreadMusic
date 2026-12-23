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
const { BOSSES, OPENING, RESTS, TURN } = load('bosses');
const { BREADS, breadSprite, burntBread, owns } = load('breads');
const { PALETTE, OBSTACLE_SPRITES, RIMMED, SHOT_TURNS, isLong, TOAST_HEIGHT, TOAST_WIDTH } = load('sprites');
const FRAME = 1 / 60;
/** The first fight: from its first beat to the first one after it. */
const FIGHT = 7 * engine.BEATS_PER_SECTION;
const FOUGHT = FIGHT + engine.BOSS_SECTIONS * engine.BEATS_PER_SECTION;

/** Plays a run. `pressAt` gives the song time to jump for an event, or null to leave it alone. */
function play(seed, { until, from = null, view = 250, tweak, pressAt = (event) => engine.timeAtBeat(event.pressBeat) }) {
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
    cues.push(...engine.step(world, FRAME, view));
  }
  return { world, cues, count: (type) => cues.filter((cue) => cue.type === type).length };
}

test('jumping on every beat clears any run without a scratch', () => {
  for (let seed = 0; seed < 25; seed += 1) {
    // Through all three bosses, on to where the endless tempo tops out and a lap beyond.
    const { world, count } = play(seed, { until: 1472, view: seed % 2 ? 250 : 150 });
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
        until: from.beat + 290,
        view: seed % 2 ? 250 : 150,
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
      cues.push(...engine.step(world, FRAME, 250));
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
  assert.equal(engine.bpmAt(beat(engine.ENDLESS_SECTION) - 1), 172);
  assert.equal(engine.bpmAt(beat(engine.ENDLESS_SECTION)), 178);
  assert.equal(engine.bpmAt(beat(200)), 196);
  for (let at = 0; at < 1500; at += 7.3) assert.ok(Math.abs(engine.beatAtTime(engine.timeAtBeat(at)) - at) < 1e-6);
});

test('a fight opens, lets up at the end of each part and always leaves more open than the boss can take', () => {
  for (const { id, attacks } of BOSSES) {
    for (const phrases of Object.values(attacks)) {
      assert.ok(phrases.length >= 2);
      for (const phrase of phrases) assert.match(phrase, /^[.sfvwSF]{8}$/);
    }
    // A volley is all in capitals, and nothing on the way in is.
    for (const phrase of attacks.volley) assert.match(phrase, /^[.SF]+$/);
    for (const phrase of attacks.lair) assert.doesNotMatch(phrase, /[SF]/, id);
  }
  for (let seed = 0; seed < 12; seed += 1) {
    let checked = 0;
    play(seed, {
      until: 1300,
      tweak: ({ boss, fight }) => {
        if (!boss || fight.lap !== boss.lap) return;
        const { phrases } = fight;
        assert.equal(phrases.length, 12);
        assert.equal(phrases[0], OPENING);
        assert.deepEqual([phrases[3], phrases[7], phrases[11]], RESTS);
        assert.equal(phrases[8], TURN);
        assert.ok(engine.openings(phrases) >= boss.maxHits + 3, `${boss.boss.id}: ${engine.openings(phrases)} for ${boss.maxHits}`);
        assert.ok(boss.maxHits >= 20);
        checked += 1;
      },
    });
    assert.ok(checked);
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

test('a boss turns furious for the last part of its fight, and an endless one starts that way', () => {
  const { cues } = play(3, { until: FOUGHT, tweak: ({ boss }) => { if (boss) boss.maxHits = 99; } });
  assert.equal(cues.filter(({ type }) => type === 'furious').length, 1);
  const rage = new Map();
  play(3, {
    until: engine.ENDLESS_SECTION * engine.BEATS_PER_SECTION + 330,
    tweak: ({ beat, boss }) => {
      if (boss?.downAt === null && !rage.get(boss.lap)?.furious) rage.set(boss.lap, { furious: boss.furious, into: beat - boss.section * engine.BEATS_PER_SECTION });
    },
  });
  for (const round of [0, 1, 2]) assert.ok(Math.abs(rage.get(round).into - engine.FURIOUS_BEAT) < 0.1);
  assert.ok(rage.get(3).into < 0.1);
});

test('beating a boss heals the toast and turns what it had left into notes', () => {
  const { world, cues } = play(4, { until: FOUGHT, tweak: (state) => { if (state.boss?.downAt === null) state.spare = 0; } });
  const down = cues.find((cue) => cue.type === 'bossDown');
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
      view: seed % 2 ? 300 : 150,
      tweak: ({ beat, boss, events }) => {
        if (boss) boss.maxHits = beat < FOUGHT - 7 ? 99 : boss.hits + 1;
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
  assert.equal(new Set(ids.map((id) => tune(7, id))).size, 3);
  for (const id of ids) assert.equal(tune(16, id), tune(7, id));
});

test('the music stops when a boss goes down and comes back as a fanfare', () => {
  const fight = { boss: 'oven', downAt: FIGHT + 48.8 };
  const voices = (beat) => new Set(Array.from({ length: 8 }, (_, step) => arrange(beat * 4 + step, fight)).flat().map(({ voice }) => voice));
  assert.ok(voices(FIGHT + 46).has('tom'));
  const gap = Array.from({ length: 2 }, (_, step) => arrange((FIGHT + 49.5) * 4 + step, fight)).flat();
  assert.deepEqual([...new Set(gap.map(({ voice }) => voice))], ['hat']);
  const back = arrange((FIGHT + 50) * 4, fight);
  assert.ok(back.some(({ voice }) => voice === 'crash'));
  assert.ok(back.some(({ voice, layer }) => voice === 'lead' && layer === 'base'));
  // The next verse is its usual self.
  assert.deepEqual(arrange(FOUGHT * 4 + 4, fight), arrange(FOUGHT * 4 + 4));
});

test('the music always has time to stop, however close to the half bar a boss goes down', () => {
  // The audio works 0.18 s ahead, so what it has already sent off cannot be the fanfare's first step.
  for (let downAt = FIGHT + 8; downAt < FOUGHT - 4; downAt += 0.05) {
    const sent = Math.floor(engine.beatAtTime(engine.timeAtBeat(downAt) + 0.18) * 4);
    const next = arrange(sent + 1, { boss: 'oven', downAt });
    assert.ok(next.every(({ voice }) => voice === 'hat') || next.some(({ voice }) => voice === 'crash'), `down on ${downAt}`);
  }
});

test('the band drops back while the boss is out of breath and plays higher once it is furious', () => {
  const fight = { boss: 'toaster', downAt: null };
  const bar = (beat, voice) => Array.from({ length: 16 }, (_, step) => arrange(beat * 4 + step, fight)).flat().filter((note) => !voice || note.voice === voice);
  assert.ok(bar(FIGHT + 24).length < bar(FIGHT + 16).length * 0.6);
  const lead = (beat) => bar(beat, 'lead').map(({ midi }) => midi);
  assert.deepEqual(lead(FIGHT + 64), lead(FIGHT).map((midi) => midi + 2));
});

test('a boss calls its shots on the beat, in the rhythm they are to be jumped in', () => {
  const { shotCalls } = load('render');
  for (const view of [150, 170, 200, 240, 300]) {
    const heard = new Map();
    const pressed = new Map();
    const fights = new Map();
    play(2, {
      until: 32 * 28,
      view,
      tweak: (world) => {
        const section = world.boss?.section ?? 'lair';
        for (const { beat, shot, step } of shotCalls(world, view)) {
          if (world.boss) {
            const into = beat - section * engine.BEATS_PER_SECTION;
            assert.ok(into >= 2, `called on beat ${into}, before it landed`);
            fights.set(section, world.boss.boss.id);
          }
          // Everything leaves on a beat; a volley is loaded in halves before that.
          assert.ok(Number.isInteger(shot === 'load' ? beat * 2 : beat), `${shot} on ${beat}`);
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
      const calls = [...heard.values()].filter(({ shot, section }) => section === group && shot !== 'long' && shot !== 'load').map(({ beat }) => beat);
      assert.ok(calls.length >= 8, `${group}: ${calls.length} calls`);
      // Never less than two, however narrow the screen.
      assert.ok([2, 3, 4].some((lead) => calls.every((beat) => presses.has(beat + lead))), `${group}, ${view} wide: calls do not match the jumps`);
    }
    // All of a volley is up before the first of it goes.
    const loads = [...heard.values()].filter(({ shot }) => shot === 'load');
    assert.ok(loads.length >= 12);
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
  for (const image of [...Object.values(OBSTACLE_SPRITES), ...Object.values(RIMMED), ...BOSSES.flatMap(({ looks }) => Object.values(looks)).flatMap(bossPoses)]) {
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
