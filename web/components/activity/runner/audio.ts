// Chiptune soundtrack and sound effects for the Activity runner, synthesised with WebAudio.
//
// The game owns the clock: the song is written in beats and scheduled a little ahead of the
// song time the game reports every frame. Notes are placed so they are heard (not merely
// scheduled) when the picture reaches the same song time, using the output timestamp when the
// browser provides one.
//
// Every part of the arrangement (music.ts) is always scheduled, each into the gate of its layer.
// The combo opens and closes the gates: a layer joins on the next beat, so it comes in on the
// grid, and leaves at once when the combo breaks, so a mistake is heard straight away.

import type { BossId } from './bosses';
import { beatAtTime, BEATS_PER_SECTION, timeAtBeat } from './engine';
import { arrange, chordAt, chordTone, LAYERS, layersFor, STEPS_PER_BEAT, type Chord, type Fight, type Layer, type MusicEvent } from './music';

const LOOKAHEAD = 0.18;
const DRIFT_LIMIT = 0.03;
const MASTER_LEVEL = 0.26;
/** Where the volume slider starts: a notch under full, which is loud on laptop speakers. */
export const DEFAULT_VOLUME = 0.7;
const MUSIC_LEVEL = 0.8;
const EFFECTS_LEVEL = 4;
/** What is left of the effects while the bot is playing: there to feel the jumps, not to compete. */
const DUCKED_EFFECTS = 0.45;
const STEPS_PER_SECTION = BEATS_PER_SECTION * STEPS_PER_BEAT;
/** The echo repeats a dotted eighth later, so it lands between the notes instead of on them. */
const ECHO_BEATS = 0.75;
const LAYER_LEVEL: Record<Layer, number> = { base: 1, groove: 0.9, lead: 1, full: 0.85, fever: 0.8 };

export type RunnerSound = 'jump' | 'perfect' | 'good' | 'offbeat' | 'note' | 'hurt' | 'crash' | 'tick' | 'fever' | 'feverEnd' | 'bossHit' | 'bossDown' | 'bossGone' | 'butter' | 'throw' | 'splat' | 'furious' | 'spring' | 'reflect' | 'smash';
/** A boss's shot leaving it, on a beat, or one of a volley being loaded, `step` along. The rest belong to the signatures. */
export type ShotCall = {
  beat: number;
  shot: 'low' | 'high' | 'long' | 'slam' | 'load' | 'pop' | 'drop' | 'leap' | 'whistle' | 'signHot' | 'signCold' | 'dark';
  step?: number;
  /** Whose it is, when there are two of them. */
  from?: BossId;
};
export type RunnerMix = { combo: number; fever: boolean; fight?: Fight; calls: ShotCall[] };

function frequency(midi: number) {
  return 440 * 2 ** ((midi - 69) / 12);
}

type AudioContextConstructor = typeof AudioContext;

function audioContextClass(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as typeof window & { webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

function layerMap<T>(make: (layer: Layer) => T) {
  return Object.fromEntries(LAYERS.map((layer) => [layer, make(layer)])) as Record<Layer, T>;
}

/** A pulse wave with the given duty cycle, the classic handheld sound. */
function pulseWave(ctx: BaseAudioContext, duty: number) {
  const harmonics = 32;
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  for (let n = 1; n < harmonics; n += 1) {
    real[n] = Math.sin(2 * Math.PI * n * duty) / (Math.PI * n);
    imag[n] = (1 - Math.cos(2 * Math.PI * n * duty)) / (Math.PI * n);
  }
  return ctx.createPeriodicWave(real, imag);
}

export class RunnerAudio {
  private readonly ctx: AudioContext;
  private readonly master: GainNode;
  private readonly music: GainNode;
  private readonly effects: GainNode;
  private readonly echo: DelayNode;
  private readonly gates: Record<Layer, GainNode>;
  /** The same gates again, feeding the echo, so a closed layer stops feeding it too. */
  private readonly sends: Record<Layer, GainNode>;
  private readonly noise: AudioBuffer;
  private readonly pulse: PeriodicWave;
  private readonly softPulse: PeriodicWave;
  private readonly sources = new Set<AudioScheduledSourceNode>();
  private layers = layersFor(0, false);
  private offset: number | null = null;
  private nextStep = 0;
  private beat = 0;
  private fight: Fight | undefined;
  private echoBeatLength = 0;
  private muted: boolean;
  private volume: number;

  /** Must be called from a user gesture, or the browser keeps the context suspended. */
  static create(muted: boolean, volume = DEFAULT_VOLUME, ducked = false): RunnerAudio | null {
    const Context = audioContextClass();
    if (!Context) return null;
    try {
      const audio = new RunnerAudio(new Context({ latencyHint: 'interactive' }), muted, volume);
      if (ducked) audio.setDucked(true, 0);
      return audio;
    } catch {
      return null;
    }
  }

  private constructor(ctx: AudioContext, muted: boolean, volume: number) {
    this.ctx = ctx;
    this.muted = muted;
    this.volume = volume;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 4;
    compressor.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.level();
    this.master.connect(compressor);
    this.music = ctx.createGain();
    this.music.gain.value = MUSIC_LEVEL;
    // Takes the fizz off the top of the mix, so a long run does not tire the ears.
    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.value = 5200;
    warmth.Q.value = 0.5;
    this.music.connect(warmth);
    warmth.connect(this.master);
    this.effects = ctx.createGain();
    this.effects.gain.value = EFFECTS_LEVEL;
    this.effects.connect(this.master);

    // Echo: each repeat a little quieter and darker than the last.
    this.echo = ctx.createDelay(2);
    const darken = ctx.createBiquadFilter();
    darken.type = 'lowpass';
    darken.frequency.value = 2600;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.echo.connect(darken);
    darken.connect(feedback);
    feedback.connect(this.echo);
    darken.connect(wet);
    wet.connect(this.music);

    const gate = (target: AudioNode) => (layer: Layer) => {
      const node = ctx.createGain();
      node.gain.value = this.layers[layer] ? LAYER_LEVEL[layer] : 0;
      node.connect(target);
      return node;
    };
    this.gates = layerMap(gate(this.music));
    this.sends = layerMap(gate(this.echo));

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
    this.pulse = pulseWave(ctx, 0.25);
    this.softPulse = pulseWave(ctx, 0.375);
    void ctx.resume().catch(() => undefined);
  }

  /**
   * Steps aside for the bot: the loop fades out and the effects drop back, so a song started in
   * the voice channel is not fighting the game. The loop keeps time underneath, ready to return.
   */
  setDucked(ducked: boolean, fade = 0.6) {
    const now = this.ctx.currentTime;
    const ramp = (param: AudioParam, value: number) => {
      param.cancelScheduledValues(now);
      if (fade > 0) param.setTargetAtTime(value, now, fade / 3);
      else param.setValueAtTime(value, now);
    };
    ramp(this.music.gain, ducked ? 0 : MUSIC_LEVEL);
    ramp(this.effects.gain, ducked ? EFFECTS_LEVEL * DUCKED_EFFECTS : EFFECTS_LEVEL);
  }

  /** Squared, so the slider feels even to the ear instead of jumping at the top. */
  private level() {
    return this.muted ? 0 : MASTER_LEVEL * this.volume * this.volume;
  }

  private applyLevel() {
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.level(), now, 0.03);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyLevel();
  }

  /** 0 to 1. */
  setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
    this.applyLevel();
  }

  /** Context time that is reaching the speakers right now. */
  private heardNow() {
    const stamp = typeof this.ctx.getOutputTimestamp === 'function' ? this.ctx.getOutputTimestamp() : null;
    if (stamp?.contextTime && stamp.performanceTime) {
      return stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000;
    }
    return this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
  }

  /**
   * Schedules the soundtrack up to a moment past the current song time and sets which layers are
   * heard. Called every frame.
   */
  update(songTime: number, mix: RunnerMix) {
    if (this.ctx.state !== 'running') return;
    this.beat = beatAtTime(songTime);
    this.fight = mix.fight;
    const offset = this.heardNow() - songTime;
    if (this.offset === null || Math.abs(offset - this.offset) > DRIFT_LIMIT) {
      if (this.offset === null) this.nextStep = Math.ceil(this.beat * STEPS_PER_BEAT);
      this.offset = offset;
    }

    const wanted = layersFor(mix.combo, mix.fever);
    const nextBeat = timeAtBeat(Math.floor(this.beat) + 1) + this.offset;
    for (const layer of LAYERS) {
      if (wanted[layer] !== this.layers[layer]) this.setGate(layer, wanted[layer], nextBeat);
    }

    const beatLength = timeAtBeat(Math.floor(this.beat) + 1) - timeAtBeat(Math.floor(this.beat));
    if (Math.abs(beatLength - this.echoBeatLength) > 0.001) {
      this.echoBeatLength = beatLength;
      this.echo.delayTime.setTargetAtTime(beatLength * ECHO_BEATS, this.ctx.currentTime, 0.05);
    }

    while (timeAtBeat(this.nextStep / STEPS_PER_BEAT) < songTime + LOOKAHEAD) {
      const step = this.nextStep;
      this.nextStep += 1;
      const at = timeAtBeat(step / STEPS_PER_BEAT) + this.offset;
      // Muted or already in the past: keep the pointer moving without making sound.
      if (this.muted || at < this.ctx.currentTime + 0.005) continue;
      this.playStep(step, at);
      for (const call of mix.calls) {
        if (call.beat * STEPS_PER_BEAT === step && mix.fight) this.call(call.from ?? mix.fight.boss, call, at, chordAt(call.beat, mix.fight));
      }
    }
  }

  /** Silences the soundtrack. The next update starts it again from the current song time. */
  stopMusic() {
    const now = this.ctx.currentTime;
    for (const source of this.sources) {
      try {
        source.stop(now);
      } catch {
        // Already stopped.
      }
    }
    this.sources.clear();
    this.offset = null;
    const bare = layersFor(0, false);
    for (const layer of LAYERS) {
      if (bare[layer] !== this.layers[layer]) this.setGate(layer, bare[layer], now);
    }
  }

  play(sound: RunnerSound) {
    if (this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + 0.002;
    const chord = chordAt(this.beat, this.fight);
    // Chord tones from the middle of the keyboard up, so every effect lands in key.
    const tone = (degree: number) => frequency(chordTone(chord, degree));
    const out = [this.effects];
    switch (sound) {
      case 'jump':
        this.blip(this.pulse, tone(6), now, 0.09, 0.06, out, tone(9));
        break;
      case 'perfect':
        this.blip(this.pulse, tone(10), now, 0.05, 0.075, out);
        this.blip(this.pulse, tone(12), now + 0.05, 0.09, 0.075, out);
        break;
      case 'good':
        this.blip(this.pulse, tone(10), now, 0.06, 0.065, out);
        break;
      case 'offbeat':
        this.blip('triangle', frequency(chord.root), now, 0.1, 0.14, out, frequency(chord.root - 5));
        break;
      case 'note':
        [9, 10, 11, 12].forEach((degree, index) => this.blip(this.pulse, tone(degree), now + index * 0.035, 0.05, 0.065, out));
        break;
      case 'hurt':
        // A short sizzle over a thud: the crash's little brother.
        this.noiseHit(now, 0.3, 0.26, 'bandpass', 5200, out, { sweepTo: 1400, q: 0.8, music: false });
        this.blip('triangle', 210, now, 0.18, 0.2, out, 80);
        break;
      case 'tick':
        this.blip(this.softPulse, tone(9), now, 0.06, 0.07, out);
        break;
      case 'crash':
        this.noiseHit(now, 0.55, 0.5, 'lowpass', 3200, out, { sweepTo: 160, music: false });
        this.blip('square', 300, now, 0.42, 0.14, out, 55);
        break;
      case 'fever':
        // A fast run up two octaves of the chord over a rising whoosh.
        for (let degree = 6; degree <= 14; degree += 1) {
          this.blip(this.pulse, tone(degree), now + (degree - 6) * 0.03, 0.07, 0.06, out);
        }
        this.noiseHit(now, 0.4, 0.12, 'bandpass', 900, out, { sweepTo: 7000, music: false });
        break;
      case 'bossHit':
        // Knuckles on sheet metal, tucked under the hit's own sound.
        this.blip('square', 523, now, 0.05, 0.035, out, 392);
        this.blip('triangle', 1390, now, 0.09, 0.05, out, 1320);
        break;
      case 'butter':
        // Something warm: a slow chord with a sizzle under it.
        [6, 7, 8, 9].forEach((degree, index) => this.blip('triangle', tone(degree), now + index * 0.06, 0.4, 0.11, out));
        this.noiseHit(now, 0.35, 0.05, 'highpass', 5200, out, { music: false });
        break;
      case 'throw':
        this.noiseHit(now, 0.28, 0.12, 'bandpass', 700, out, { sweepTo: 2600, q: 1.5, music: false });
        break;
      case 'splat':
        this.noiseHit(now, 0.22, 0.5, 'lowpass', 1500, out, { sweepTo: 180, music: false });
        this.blip('sine', 260, now, 0.16, 0.26, out, 70);
        this.blip(this.pulse, tone(12), now + 0.05, 0.12, 0.06, out);
        break;
      case 'spring':
        // A coil let go: up two octaves, and a wobble on the end of it.
        this.blip('triangle', tone(3), now, 0.24, 0.2, out, tone(9));
        [9, 10, 9, 10].forEach((degree, index) => this.blip(this.softPulse, tone(degree), now + 0.1 + index * 0.045, 0.05, 0.06 - index * 0.01, out, tone(degree + 1)));
        this.noiseHit(now, 0.04, 0.16, 'highpass', 3200, out, { music: false });
        break;
      case 'reflect':
        // The ring of a bat, and the air behind it.
        this.blip('triangle', tone(12), now, 0.32, 0.14, out);
        this.blip(this.pulse, tone(9), now, 0.16, 0.08, out, tone(14));
        this.noiseHit(now, 0.2, 0.16, 'bandpass', 1200, out, { sweepTo: 5200, q: 1.2, music: false });
        break;
      case 'smash':
        // Its own medicine: a thump, a clang and the bits coming down.
        this.blip('sine', 210, now, 0.22, 0.38, out, 48);
        this.noiseHit(now, 0.2, 0.36, 'bandpass', 2200, out, { sweepTo: 500, q: 0.8, music: false });
        this.blip('square', 880, now, 0.16, 0.06, out, 784);
        [12, 14, 15].forEach((degree, index) => this.blip(this.pulse, tone(degree), now + 0.05 + index * 0.04, 0.07, 0.06, out));
        break;
      case 'furious':
        // A roar: two saws growling against each other, over gravel.
        this.blip('sawtooth', 92, now, 0.95, 0.17, out, 58);
        this.blip('sawtooth', 97, now, 0.95, 0.17, out, 54);
        this.noiseHit(now, 0.9, 0.34, 'bandpass', 900, out, { sweepTo: 260, q: 0.9, music: false });
        break;
      case 'bossDown':
        // One great clank, and then nothing at all.
        this.noiseHit(now, 0.12, 0.5, 'bandpass', 2600, out, { q: 0.8, music: false });
        this.blip('square', 660, now, 0.3, 0.09, out, 622);
        this.blip('triangle', 1746, now, 0.5, 0.1, out, 1720);
        this.blip('sine', 110, now, 0.3, 0.4, out, 40);
        break;
      case 'bossGone':
        this.noiseHit(now, 0.7, 0.42, 'lowpass', 4200, out, { sweepTo: 140, music: false });
        this.blip('square', 220, now, 0.5, 0.1, out, 45);
        [6, 8, 9, 11, 12, 15].forEach((degree, index) => this.blip(this.pulse, tone(degree), now + 0.12 + index * 0.07, index === 5 ? 0.3 : 0.08, 0.07, out));
        break;
      case 'feverEnd':
        [12, 10, 8, 6].forEach((degree, index) => this.blip('triangle', tone(degree), now + index * 0.06, 0.09, 0.09, out));
        break;
    }
  }

  /** The sounds of a boss's last scene, one for each of its moments (`fall` in bosses.ts). */
  fall(boss: BossId, step: number) {
    if (this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + 0.002;
    const out = [this.effects];
    const noise = { music: false };
    if (boss === 'toaster') {
      if (step < 3) {
        // The lever, over and over, and nothing comes out.
        for (let click = 0; click < 3 + step; click += 1) {
          this.noiseHit(now + click * 0.06, 0.03, 0.2 + step * 0.05, 'highpass', 2600, out, noise);
          this.blip('square', 196 + step * 40 + (click % 2) * 60, now + click * 0.06, 0.05, 0.06, out);
        }
      } else if (step === 3) {
        this.blip('square', 220, now, 0.24, 0.12, out, 1760);
        this.noiseHit(now, 0.4, 0.4, 'bandpass', 500, out, { ...noise, sweepTo: 4000 });
      } else if (step === 4) {
        this.noiseHit(now, 0.7, 0.55, 'lowpass', 2400, out, { ...noise, sweepTo: 140 });
        this.blip('sine', 150, now, 0.4, 0.4, out, 38);
        // Bits of ceiling.
        for (let bit = 0; bit < 5; bit += 1) this.noiseHit(now + 0.3 + bit * 0.09 + Math.random() * 0.03, 0.03, 0.12, 'bandpass', 1800 + bit * 300, out, { ...noise, q: 2 });
      } else if (step === 5) {
        this.blip('triangle', 880, now + 0.55, 0.07, 0.1, out, 660);
      } else {
        // The long way down.
        this.blip('sine', 1900, now, 0.88, 0.13, out, 260);
      }
    } else if (boss === 'kettle') {
      if (step === 0) {
        this.noiseHit(now, 0.4, 0.2, 'bandpass', 2400, out, { ...noise, sweepTo: 7000, q: 1 });
        this.blip('sine', 1400, now, 0.38, 0.07, out, 2600);
      } else if (step === 1) {
        this.blip('sine', 320, now, 0.12, 0.35, out, 980);
        this.blip('triangle', 1760, now + 0.03, 0.4, 0.08, out, 1700);
      } else if (step < 5) {
        // Air out of a balloon, lower and ruder each time round.
        const length = [0.86, 0.72, 0.8][step - 2];
        const hz = [620, 460, 330][step - 2];
        this.blip('sawtooth', hz, now, length, 0.07, out, hz * 0.55);
        for (let flap = 0; flap < length * 26; flap += 1) this.noiseHit(now + flap / 26, 0.024, 0.2, 'bandpass', hz * 1.6 - flap * 6, out, { ...noise, q: 1.4 });
      } else {
        this.blip('triangle', 240, now + 0.12, 0.34, 0.16, out, 90);
      }
    } else if (step < 3) {
      // A click, a sigh, and one less burner.
      this.noiseHit(now, 0.025, 0.24, 'highpass', 3000, out, noise);
      this.noiseHit(now + 0.03, 0.3, 0.16, 'lowpass', 1400, out, { ...noise, sweepTo: 200 });
      this.blip('triangle', [330, 262, 196][step], now, 0.3, 0.14, out, [220, 175, 110][step]);
    } else {
      this.blip('sawtooth', 48, now, 1.08, 0.2, out, 210);
      this.noiseHit(now, 1.08, 0.3, 'lowpass', 120, out, { ...noise, sweepTo: 2400 });
    }
  }

  close() {
    this.stopMusic();
    void this.ctx.close().catch(() => undefined);
  }

  private setGate(layer: Layer, on: boolean, at: number) {
    this.layers = { ...this.layers, [layer]: on };
    const now = this.ctx.currentTime;
    for (const node of [this.gates[layer], this.sends[layer]]) {
      const gain = node.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      if (on) {
        gain.setValueAtTime(gain.value, Math.max(now, at));
        gain.linearRampToValueAtTime(LAYER_LEVEL[layer], Math.max(now, at) + 0.012);
      } else {
        gain.setTargetAtTime(0, now, 0.04);
      }
    }
  }

  private playStep(step: number, at: number) {
    for (const event of arrange(step, this.fight)) this.voice(event, step, at);
  }

  /**
   * A boss calls each shot as it leaves: low for one along the counter, high for one overhead, a
   * long breath for one to float over. The jumps answer in the same rhythm. Plays with the effects,
   * so it is still there when the music steps aside for the bot, but stops with the music: it is
   * sent off ahead in the same way, and a pause must not leave one behind.
   */
  private call(boss: BossId, { shot, step = 0 }: ShotCall, at: number, chord: Chord) {
    const out = [this.effects];
    if (shot === 'load') {
      // Cocked one after another, each a step up.
      this.blip(this.softPulse, frequency(chordTone(chord, 6 + step)), at, 0.07, 0.09, out, undefined, true);
      this.noiseHit(at, 0.025, 0.09, 'highpass', 4000, out);
      return;
    }
    if (shot === 'slam') {
      this.blip('sine', 130, at, 0.34, 0.42, out, 38, true);
      this.noiseHit(at, 0.3, 0.42, 'lowpass', 900, out, { sweepTo: 120 });
      return;
    }
    if (shot === 'pop') {
      this.noiseHit(at, 0.03, 0.13, 'highpass', 3000, out);
      this.blip('square', frequency(chordTone(chord, 3 + step)), at, 0.1, 0.08, out, frequency(chordTone(chord, 6 + step)), true);
      return;
    }
    if (shot === 'drop') {
      this.blip('sine', 190, at, 0.13, 0.32, out, 62, true);
      this.noiseHit(at, 0.06, 0.2, 'lowpass', 1600, out);
      return;
    }
    if (shot === 'leap') {
      this.blip('square', 110, at, 0.34, 0.12, out, 880, true);
      this.noiseHit(at, 0.4, 0.22, 'bandpass', 500, out, { sweepTo: 3600 });
      return;
    }
    if (shot === 'whistle') {
      // Higher every time, until it goes over.
      const pitch = frequency(chordTone(chord, 9 + step));
      this.blip('sine', pitch, at, 0.2 + step * 0.04, 0.1 + step * 0.02, out, pitch * 1.12, true);
      this.noiseHit(at, 0.2, 0.05 + step * 0.03, 'bandpass', 3000 + step * 900, out, { q: 1.4 });
      return;
    }
    if (shot === 'signHot' || shot === 'signCold') {
      // One goes up and the other stays down, so the order can be learned by ear as well.
      const hot = shot === 'signHot';
      const pitch = frequency(chordTone(chord, hot ? 9 : 5));
      this.noiseHit(at, 0.05, 0.1, 'highpass', 3600, out);
      this.blip(hot ? this.softPulse : 'triangle', pitch, at, 0.2, hot ? 0.09 : 0.2, out, hot ? pitch * 1.5 : pitch * 0.75, true);
      return;
    }
    if (shot === 'dark') {
      // Gives nothing away.
      this.noiseHit(at, 0.18, 0.28, 'lowpass', 900, out, { sweepTo: 160 });
      this.blip('triangle', frequency(chordTone(chord, 4)), at, 0.12, 0.14, out, undefined, true);
      return;
    }
    const hz = frequency(chordTone(chord, shot === 'high' ? 8 : 3));
    if (shot === 'long') {
      const steam = boss === 'kettle';
      this.noiseHit(at, 0.7, steam ? 0.17 : 0.3, 'bandpass', steam ? 2400 : 350, out, { sweepTo: steam ? 6500 : 1500, q: 1.2 });
      this.blip(steam ? 'sine' : 'triangle', steam ? hz * 4 : hz, at, 0.6, steam ? 0.05 : 0.13, out, steam ? hz * 6 : hz * 1.5, true);
    } else if (boss === 'toaster') {
      // The lever clacks and the slice springs out.
      this.noiseHit(at, 0.03, 0.15, 'highpass', 3000, out);
      this.blip('square', hz, at, 0.13, 0.095, out, hz * 1.5, true);
    } else if (boss === 'kettle') {
      this.noiseHit(at, 0.09, 0.09, 'bandpass', 3200, out, { q: 1 });
      this.blip('triangle', hz * 2, at, 0.16, 0.15, out, hz * 2.25, true);
    } else {
      this.noiseHit(at, 0.2, 0.3, 'lowpass', 1200, out, { sweepTo: 200 });
      this.blip('square', hz * 1.5, at, 0.17, 0.08, out, hz, true);
    }
  }

  private voice(event: MusicEvent, step: number, at: number) {
    const span = (steps: number) => timeAtBeat((step + steps) / STEPS_PER_BEAT) - timeAtBeat(step / STEPS_PER_BEAT);
    const out = this.gates[event.layer];
    const echoed = [out, this.sends[event.layer]];
    const velocity = event.velocity;
    const hz = frequency(event.midi ?? 69);
    const length = span(event.steps ?? 1);
    switch (event.voice) {
      case 'kick':
        this.kick(at, velocity, out);
        break;
      case 'snare':
        this.snare(at, velocity, out);
        break;
      case 'clap':
        this.clap(at, velocity, out);
        break;
      case 'hat':
        this.noiseHit(at, 0.03, 0.09 * velocity, 'highpass', 7000, [out]);
        break;
      case 'openHat':
        this.noiseHit(at, 0.17, 0.07 * velocity, 'highpass', 6000, [out]);
        break;
      case 'crash':
        this.noiseHit(at, 1.4, 0.13 * velocity, 'highpass', 4200, [out]);
        break;
      case 'tom':
        this.tom(hz, at, velocity, out);
        break;
      case 'bass':
        this.bass(hz, at, length * 0.92, velocity, out);
        break;
      case 'pad':
        this.pad(hz, at, length, velocity, echoed);
        break;
      case 'arp':
        this.arp(hz, at, Math.min(0.12, span(1) * 0.95), velocity, event.bright ?? 1, (event.bright ?? 1) < 1 ? echoed : [out]);
        break;
      case 'lead':
        this.lead(this.pulse, hz, at, length * 0.94, 0.15 * velocity, echoed);
        break;
      case 'harmony':
        this.lead(this.softPulse, hz, at, length * 0.94, 0.12 * velocity, echoed);
        break;
      case 'sparkle':
        this.sparkle(hz, at, velocity, echoed);
        break;
      case 'riser': {
        // Runs to the last sixteenth before the next section, which is left silent.
        const end = Math.ceil((step + 1) / STEPS_PER_SECTION) * STEPS_PER_SECTION;
        this.riser(at, span(end - step - 1), velocity, out);
        break;
      }
    }
  }

  private track(source: AudioScheduledSourceNode) {
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }

  private oscillator(wave: OscillatorType | PeriodicWave, hz: number, at: number, stopAt: number, music = true) {
    const node = this.ctx.createOscillator();
    if (typeof wave === 'string') node.type = wave as OscillatorType;
    else node.setPeriodicWave(wave);
    node.frequency.setValueAtTime(hz, at);
    node.start(at);
    node.stop(stopAt);
    if (music) this.track(node);
    return node;
  }

  /** A gain that strikes and dies away, for drums and plucks. */
  private decay(at: number, duration: number, peak: number, destinations: AudioNode[], attack = 0.003) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(duration, attack + 0.01));
    for (const destination of destinations) gain.connect(destination);
    return gain;
  }

  /** A gain that holds for the length of a note, then lets go. */
  private held(at: number, duration: number, peak: number, destinations: AudioNode[], attack = 0.006, release = 0.05) {
    const gain = this.ctx.createGain();
    const end = at + Math.max(duration, attack + 0.01);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.linearRampToValueAtTime(peak * 0.65, end);
    gain.gain.linearRampToValueAtTime(0, end + release);
    for (const destination of destinations) gain.connect(destination);
    return gain;
  }

  private blip(wave: OscillatorType | PeriodicWave, hz: number, at: number, duration: number, peak: number, destinations: AudioNode[], slideTo?: number, music = false) {
    const node = this.oscillator(wave, hz, at, at + duration + 0.02, music);
    if (slideTo) node.frequency.exponentialRampToValueAtTime(slideTo, at + duration);
    node.connect(this.decay(at, duration, peak, destinations));
  }

  private noiseHit(
    at: number,
    duration: number,
    peak: number,
    type: BiquadFilterType,
    hz: number,
    destinations: AudioNode[],
    { sweepTo, q, music = true }: { sweepTo?: number; q?: number; music?: boolean } = {},
  ) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(hz, at);
    if (q !== undefined) filter.Q.value = q;
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, at + duration);
    source.connect(filter);
    filter.connect(this.decay(at, duration, peak, destinations, 0.002));
    // Start somewhere random in the buffer so repeated hits do not sound identical.
    source.start(at, Math.random() * 0.5);
    source.stop(at + duration + 0.02);
    if (music) this.track(source);
  }

  private kick(at: number, velocity: number, out: AudioNode) {
    const body = this.oscillator('sine', 165, at, at + 0.3);
    body.frequency.exponentialRampToValueAtTime(48, at + 0.11);
    body.connect(this.decay(at, 0.28, 0.6 * velocity, [out], 0.002));
    // A short click on top, so the kick still reads on small speakers.
    const click = this.oscillator('square', 1400, at, at + 0.02);
    click.frequency.exponentialRampToValueAtTime(300, at + 0.012);
    click.connect(this.decay(at, 0.012, 0.08 * velocity, [out], 0.001));
  }

  private snare(at: number, velocity: number, out: AudioNode) {
    this.noiseHit(at, 0.15, 0.32 * velocity, 'bandpass', 1900, [out], { q: 0.7 });
    const body = this.oscillator('triangle', 220, at, at + 0.09);
    body.frequency.exponentialRampToValueAtTime(170, at + 0.07);
    body.connect(this.decay(at, 0.07, 0.22 * velocity, [out]));
  }

  private clap(at: number, velocity: number, out: AudioNode) {
    // Three quick slaps and a short tail, the way a handclap smears.
    for (let slap = 0; slap < 3; slap += 1) {
      this.noiseHit(at + slap * 0.011, 0.012, 0.3 * velocity, 'bandpass', 1300, [out], { q: 1.2 });
    }
    this.noiseHit(at + 0.033, 0.12, 0.24 * velocity, 'bandpass', 1300, [out], { q: 1.2 });
  }

  private tom(hz: number, at: number, velocity: number, out: AudioNode) {
    const body = this.oscillator('triangle', hz * 1.6, at, at + 0.22);
    body.frequency.exponentialRampToValueAtTime(hz, at + 0.08);
    body.connect(this.decay(at, 0.2, 0.38 * velocity, [out]));
  }

  private bass(hz: number, at: number, duration: number, velocity: number, out: AudioNode) {
    const stopAt = at + duration + 0.05;
    // A square through a resonant filter that snaps shut, with a triangle under it for weight.
    const wave = this.oscillator('square', hz, at, stopAt);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(2200, at);
    filter.frequency.exponentialRampToValueAtTime(520, at + 0.12);
    wave.connect(filter);
    filter.connect(this.held(at, duration, 0.12 * velocity, [out], 0.004, 0.03));
    const sub = this.oscillator('triangle', hz, at, stopAt);
    sub.connect(this.held(at, duration, 0.16 * velocity, [out], 0.004, 0.03));
  }

  private pad(hz: number, at: number, duration: number, velocity: number, destinations: AudioNode[]) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    filter.connect(this.held(at, duration, 0.05 * velocity, destinations, 0.14, 0.35));
    // Two saws a hair apart, so the chord shimmers.
    for (const detune of [-8, 8]) {
      const wave = this.oscillator('sawtooth', hz, at, at + duration + 0.4);
      wave.detune.value = detune;
      wave.connect(filter);
    }
  }

  private arp(hz: number, at: number, duration: number, velocity: number, bright: number, destinations: AudioNode[]) {
    const wave = this.oscillator(this.pulse, hz, at, at + duration + 0.02);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 4;
    filter.frequency.value = 500 + bright * bright * 3200;
    wave.connect(filter);
    filter.connect(this.decay(at, duration, 0.26 * velocity, destinations));
  }

  private lead(wave: PeriodicWave, hz: number, at: number, duration: number, peak: number, destinations: AudioNode[]) {
    const node = this.oscillator(wave, hz, at, at + duration + 0.08);
    // Long notes get a vibrato that eases in after the attack.
    if (duration > 0.25) {
      const lfo = this.oscillator('sine', 5.5, at, at + duration + 0.08);
      const depth = this.ctx.createGain();
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(0, at + 0.12);
      depth.gain.linearRampToValueAtTime(14, at + Math.min(duration, 0.4));
      lfo.connect(depth);
      depth.connect(node.detune);
    }
    node.connect(this.held(at, duration, peak, destinations));
  }

  private sparkle(hz: number, at: number, velocity: number, destinations: AudioNode[]) {
    // A small bell: the note and its octave, struck and let ring.
    for (const [ratio, level] of [[1, 1], [2, 0.4]]) {
      const wave = this.oscillator('sine', hz * ratio, at, at + 0.2);
      wave.connect(this.decay(at, 0.18, 0.1 * velocity * level, destinations, 0.002));
    }
  }

  private riser(at: number, duration: number, velocity: number, out: AudioNode) {
    const end = at + duration;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(350, at);
    filter.frequency.exponentialRampToValueAtTime(5500, end);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.16 * velocity, end);
    gain.gain.linearRampToValueAtTime(0, end + 0.01);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start(at);
    source.stop(end + 0.02);
    this.track(source);

    const tone = this.oscillator('sawtooth', 220, at, end + 0.02);
    tone.frequency.exponentialRampToValueAtTime(880, end);
    const toneFilter = this.ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 1800;
    tone.connect(toneFilter);
    const toneGain = this.ctx.createGain();
    toneGain.gain.setValueAtTime(0.0001, at);
    toneGain.gain.exponentialRampToValueAtTime(0.035 * velocity, end);
    toneGain.gain.linearRampToValueAtTime(0, end + 0.01);
    toneFilter.connect(toneGain);
    toneGain.connect(out);
  }
}
