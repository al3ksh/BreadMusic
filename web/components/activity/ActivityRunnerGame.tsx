'use client';

import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { DEFAULT_VOLUME, RunnerAudio, type RunnerSound } from './runner/audio';
import { breadOf, BREADS, breadShadow, breadSprite, DEFAULT_BREAD, owns, type Bread, type RunnerRecord } from './runner/breads';
import { accuracy, BEATS_PER_SECTION, bpmAt, createWorld, gliding, HIT_STOP, inFever, lap, lastStop, multiplier, press, release, reportOf, sceneSongTime, step, type RunnerCue, type RunnerReport, type RunnerWorld, type Stop } from './runner/engine';
import { newGifts, readGifts, seeGifts } from './runner/gifts';
import { applyCues, clearFx, createFx, drawScene, passedFurthest, shotCalls, smoulder, updateFx, type RunnerMode } from './runner/render';
import { drawSprite, TOAST_HEIGHT, TOAST_WIDTH } from './runner/sprites';

// A rhythm runner for the Activity outage screens and the idle player: a slice of toast jumps
// kitchen hazards and equalizer bars to a chiptune loop. Jumps on the beat build a combo; the tempo
// climbs as you go, and every time round the song ends in a boss. Good runs win other breads to run as.

const BEST_KEY = 'bread-activity-runner-best';
const MUTED_KEY = 'bread-activity-runner-muted';
const VOLUME_KEY = 'bread-activity-runner-volume';
const RECORD_KEY = 'bread-activity-runner-record';
const BREAD_KEY = 'bread-activity-runner-bread';
const MAX_WIDTH = 300;
const MIN_HEIGHT = 72;
// A phone held upright has the room, so the picture may grow tall there.
const MAX_HEIGHT = 160;
// Stops a jump meant for the toast from instantly restarting the run it just ended.
const RESTART_LOCK_MS = 450;
/** Beats counted out before a paused run picks up again. */
const RESUME_BEATS = 3;
/** A jump pressed this many beats before the count ends still counts. */
const RESUME_EARLY_BEATS = 0.25;

type Size = 'invite' | 'stage';

function readStored(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked inside the Discord iframe; the value then lasts for the session.
  }
}

function readVolume() {
  const stored = readStored(VOLUME_KEY);
  const value = stored === null ? NaN : Number(stored);
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_VOLUME;
}

function readRecord(): RunnerRecord {
  const best = Number(readStored(BEST_KEY)) || 0;
  try {
    const stored = JSON.parse(readStored(RECORD_KEY) ?? '{}');
    return { best, combo: Number(stored?.combo) || 0, bosses: Number(stored?.bosses) || 0, flawless: Number(stored?.flawless) || 0, far: Number(stored?.far) || 0 };
  } catch {
    return { best, combo: 0, bosses: 0, flawless: 0, far: 0 };
  }
}

function soundFor(cue: RunnerCue): RunnerSound | null {
  if (cue.type === 'judge') return cue.grade;
  if (cue.type === 'dodge') return 'good';
  if (cue.type === 'road') return 'note';
  if (cue.type === 'note') return cue.event.item === 'butter' ? null : 'note';
  if (cue.type === 'section' || cue.type === 'fall' || cue.type === 'beat' || cue.type === 'land') return null;
  if (cue.type !== 'fever') return cue.type;
  return cue.on ? 'fever' : 'feverEnd';
}

/** Seconds before the end of a boss's last scene that the band is woken, to be in on the beat. */
const BAND_WAKES = 0.6;

/** Where a tap picks the run up again after it burnt. */
const RETRY: Record<Stop['kind'], string> = {
  door: "Tap to retry at the boss's door",
  road: 'Tap to go on from the last boss',
  endless: 'Tap to go on from Endless',
};

function hintFor(mode: RunnerMode, newBest: boolean, stop: Stop['kind'] | null) {
  switch (mode) {
    case 'idle':
      return 'Jump on the beat, hold to float. Space or tap to play';
    case 'paused':
      return 'Paused. Tap to continue';
    case 'over':
      // The picture says it is a new best, and a longer line would wrap on a phone.
      if (stop) return RETRY[stop];
      return newBest ? 'Burnt! New best. Tap to try again' : 'Burnt! Tap to try again';
    default:
      return '';
  }
}

/**
 * Picks a whole number of device pixels per game pixel, so the art stays crisp, then sizes the
 * game to the space it was given. On the stage the pixels grow along with the view.
 */
function measure(cssWidth: number, cssHeight: number, size: Size) {
  const ratio = window.devicePixelRatio || 1;
  const width = cssWidth * ratio;
  const height = cssHeight * ratio;
  // Narrow views trade a little look-ahead for pixels big enough to read.
  const minWidth = cssWidth < 480 ? 150 : 200;
  let scale: number;
  let gameHeight: number;
  if (size === 'stage') {
    scale = Math.max(1, Math.min(Math.floor(width / minWidth), Math.floor(height / MIN_HEIGHT)));
    gameHeight = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.floor(height / scale)));
  } else {
    scale = Math.max(1, Math.min(Math.round(2 * ratio), Math.floor(width / Math.min(minWidth, 160))));
    gameHeight = MIN_HEIGHT;
  }
  const gameWidth = Math.max(1, Math.min(MAX_WIDTH, Math.floor(width / scale)));
  return { scale, ratio, width: gameWidth, height: gameHeight };
}

function BreadIcon({ bread, locked = false }: { bread: Bread; locked?: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, TOAST_WIDTH, TOAST_HEIGHT);
    drawSprite(ctx, locked ? breadShadow(bread) : breadSprite(bread, 'stand'), 0, 0);
  }, [bread, locked]);
  return <canvas ref={ref} width={TOAST_WIDTH} height={TOAST_HEIGHT} aria-hidden="true" />;
}

type RunnerGameProps = {
  size: Size;
  onStart?: () => void;
  onModeChange?: (mode: RunnerMode) => void;
  /** Told whenever a run gets somewhere new, with the bread it is run as and when it began. */
  onReport?: (report: RunnerReport & { bread: string; startedAt: number }) => void;
  /** Escape while no run is going asks to leave the game. */
  onExit?: () => void;
  /** The bot is playing: the loop steps aside so the game does not talk over the song. */
  ducked?: boolean;
  /** Something sits on top of the game; the run pauses and keys are left alone. */
  suspended?: boolean;
  autoFocus?: boolean;
};

export function ActivityRunnerGame({ size, onStart, onModeChange, onReport, onExit, ducked = false, suspended = false, autoFocus = false }: RunnerGameProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const volumeInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scoreRef = useRef<HTMLSpanElement | null>(null);
  const comboRef = useRef<HTMLSpanElement | null>(null);
  const comboCountRef = useRef<HTMLSpanElement | null>(null);
  const comboMultRef = useRef<HTMLElement | null>(null);
  const onStartRef = useRef(onStart);
  const onModeChangeRef = useRef(onModeChange);
  const onReportRef = useRef(onReport);
  const onExitRef = useRef(onExit);
  const duckedRef = useRef(ducked);
  const suspendedRef = useRef(suspended);
  const modeRef = useRef<RunnerMode>('idle');
  const viewRef = useRef({ scale: 1, width: 200, height: MIN_HEIGHT });
  const pressRef = useRef<(() => void) | null>(null);
  const releaseRef = useRef<(() => void) | null>(null);
  const startOverRef = useRef<(() => void) | null>(null);
  const pauseRef = useRef<(() => void) | null>(null);
  const redrawRef = useRef<(() => void) | null>(null);
  const mutedRef = useRef(false);
  const volumeRef = useRef(DEFAULT_VOLUME);
  const audioRef = useRef<RunnerAudio | null>(null);
  const [mode, setMode] = useState<RunnerMode>('idle');
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [result, setResult] = useState('');
  /** Where the next run picks up, or null for the very start. */
  const [stop, setStop] = useState<Stop['kind'] | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const breadRef = useRef(DEFAULT_BREAD);
  const shelfRef = useRef<HTMLDivElement | null>(null);
  const [bread, setBread] = useState(DEFAULT_BREAD);
  const [record, setRecord] = useState<RunnerRecord>({ best: 0, combo: 0, bosses: 0, flawless: 0, far: 0 });
  const [gifts, setGifts] = useState<string[]>([]);
  /** The shelf of breads is open over the game. */
  const [choosing, setChoosing] = useState(false);
  /** Won or handed over since the shelf was last looked at. */
  const [freshBreads, setFreshBreads] = useState<string[]>([]);

  useEffect(() => {
    onStartRef.current = onStart;
    onModeChangeRef.current = onModeChange;
    onReportRef.current = onReport;
    onExitRef.current = onExit;
  }, [onStart, onModeChange, onReport, onExit]);

  useEffect(() => {
    duckedRef.current = ducked;
    audioRef.current?.setDucked(ducked);
  }, [ducked]);

  useEffect(() => {
    suspendedRef.current = suspended;
    if (suspended) pauseRef.current?.();
  }, [suspended]);

  useEffect(() => {
    if (autoFocus) wrapperRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  useEffect(() => {
    const storedMuted = readStored(MUTED_KEY) === '1';
    mutedRef.current = storedMuted;
    setMuted(storedMuted);
    volumeRef.current = readVolume();
    setVolume(volumeRef.current);
    const stored = readRecord();
    setBest(stored.best);
    setRecord(stored);
    const given = readGifts();
    setGifts(given);
    setFreshBreads(newGifts());
    const chosen = breadOf(readStored(BREAD_KEY));
    if (owns(chosen, stored, given)) {
      breadRef.current = chosen;
      setBread(chosen);
      redrawRef.current?.();
    }
  }, []);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const board = boardRef.current;
    const screen = screenRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !board || !screen || !canvas) return;
    const resize = () => {
      // On the stage the board may use the height the wrapper was given, less the HUD and hint.
      const room = size === 'stage' ? wrapper.clientHeight - (board.offsetHeight - screen.offsetHeight) : 0;
      const next = measure(screen.clientWidth, room, size);
      viewRef.current = next;
      const pixelWidth = next.width * next.scale;
      const pixelHeight = next.height * next.scale;
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      canvas.style.width = `${pixelWidth / next.ratio}px`;
      canvas.style.height = `${pixelHeight / next.ratio}px`;
      redrawRef.current?.();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrapper);
    observer.observe(screen);
    // Zooming or moving to another screen changes the device pixel ratio without a resize.
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query.addEventListener('change', resize);
    return () => {
      observer.disconnect();
      query.removeEventListener('change', resize);
    };
  }, [size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let gameMode: RunnerMode = 'idle';
    let world: RunnerWorld = createWorld();
    let idleTime = 0;
    const fx = createFx();
    let bestScore = Number(readStored(BEST_KEY)) || 0;
    let shownScore = -1;
    let shownCombo = -1;
    let shownFever = false;
    let lockedUntil = 0;
    let frame = 0;
    let last = 0;
    let countdown = 0;
    let earlyPress = false;
    let held = false;
    let beaten = false;
    let unlocked: string | null = null;
    let far = readRecord().far;
    let furthest = false;
    let nextStop: Stop | null = null;
    let startedAt = 0;
    let reported = '';

    const changeMode = (next: RunnerMode) => {
      gameMode = next;
      modeRef.current = next;
      setMode(next);
      if (next === 'running' || next === 'resuming') setChoosing(false);
      onModeChangeRef.current?.(next);
    };

    // Score and combo change many times a second, so they skip React and write to the DOM.
    const showScore = () => {
      if (world.score !== shownScore && scoreRef.current) {
        shownScore = world.score;
        scoreRef.current.textContent = String(world.score).padStart(5, '0');
      }
      const fever = inFever(world);
      if (world.combo === shownCombo && fever === shownFever) return;
      // Fever doubles every point, so the pill shows the multiplier that is really paid.
      const previousMult = multiplier(Math.max(0, shownCombo)) * (shownFever ? 2 : 1);
      shownCombo = world.combo;
      shownFever = fever;
      const mult = multiplier(world.combo) * (fever ? 2 : 1);
      const pill = comboRef.current;
      if (comboCountRef.current) comboCountRef.current.textContent = String(world.combo);
      if (comboMultRef.current) comboMultRef.current.textContent = `x${mult}`;
      if (!pill) return;
      pill.toggleAttribute('data-active', world.combo >= 2);
      pill.toggleAttribute('data-fever', fever);
      if (mult > previousMult) {
        // Restart the pop each time the multiplier steps up.
        pill.removeAttribute('data-pop');
        void pill.offsetWidth;
        pill.setAttribute('data-pop', '');
      }
    };

    const draw = () => {
      const view = viewRef.current;
      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      drawScene(ctx, { world, fx, mode: gameMode, width: view.width, height: view.height, reducedMotion: motionQuery.matches, countdown, far, newBest: beaten, bread: breadRef.current, unlocked });
    };
    redrawRef.current = draw;

    const report = () => {
      const now = reportOf(world);
      const key = `${startedAt} ${now.stage} ${now.boss} ${now.beaten}`;
      if (key === reported) return;
      reported = key;
      onReportRef.current?.({ ...now, bread: breadRef.current.name, startedAt });
    };

    const finish = () => {
      audioRef.current?.stopMusic();
      lockedUntil = performance.now() + RESTART_LOCK_MS;
      const higher = world.score > bestScore;
      beaten = higher && bestScore > 0;
      setNewBest(beaten);
      nextStop = lastStop(world);
      setStop(nextStop?.kind ?? null);
      setResult(`Score ${world.score}, ${accuracy(world)}% on the beat, best combo ${world.bestCombo}.`);
      const before = readRecord();
      const after = { best: Math.max(before.best, world.score), combo: Math.max(before.combo, world.bestCombo), bosses: Math.max(before.bosses, world.bossesBeaten), flawless: Math.max(before.flawless, world.flawless), far: Math.max(before.far, far, world.beat) };
      const given = readGifts();
      const won = BREADS.filter((entry) => owns(entry, after, given) && !owns(entry, before, given));
      unlocked = won.at(-1)?.name ?? null;
      writeStored(RECORD_KEY, JSON.stringify({ combo: after.combo, bosses: after.bosses, flawless: after.flawless, far: after.far }));
      setRecord(after);
      if (won.length) {
        setFreshBreads((current) => [...current, ...won.map((entry) => entry.id)]);
        setResult((current) => `${current} New bread to run as: ${won.map((entry) => entry.name).join(', ')}.`);
      }
      if (higher) {
        bestScore = world.score;
        writeStored(BEST_KEY, String(bestScore));
        setBest(bestScore);
      }
      changeMode('over');
    };

    const handleCues = (cues: RunnerCue[]) => {
      if (!cues.length) return;
      applyCues(fx, cues, world, viewRef.current.width, viewRef.current.height, motionQuery.matches);
      for (const cue of cues) {
        // The song stops for a beaten boss's last scene, and each moment of that has a sound of its own.
        if (cue.type === 'bossDown') audioRef.current?.stopMusic();
        if (cue.type === 'fall') audioRef.current?.fall(cue.boss, cue.step);
        const sound = soundFor(cue);
        if (sound) audioRef.current?.play(sound);
        if (cue.type === 'crash') finish();
      }
    };

    const loop = (time: number) => {
      const dt = last ? Math.min(0.1, (time - last) / 1000) : 0;
      last = time;
      if (gameMode === 'running') {
        handleCues(step(world, dt, viewRef.current.width));
        if (!furthest && far > world.startBeat && world.beat > far) {
          furthest = true;
          passedFurthest(fx, world, viewRef.current.height);
        }
        // Silent for a boss's last scene, until just before the band is due back.
        const songTime = world.scene ? sceneSongTime(world.scene) : world.songTime;
        if (gameMode === 'running' && (!world.scene || world.scene.to - songTime < BAND_WAKES)) {
          const boss = world.boss?.boss ?? world.bossOrder[lap(Math.floor(world.beat / BEATS_PER_SECTION))];
          audioRef.current?.update(songTime, {
            combo: world.combo,
            fever: inFever(world),
            fight: boss && { boss: boss.id, downAt: world.boss?.downAt ?? null },
            calls: shotCalls(world, viewRef.current.width),
          });
        }
        if (gameMode === 'running' && world.spare <= 0 && !motionQuery.matches) smoulder(fx, world, viewRef.current.height, dt);
        showScore();
        report();
      } else if (gameMode === 'resuming') {
        // Counts on the beats that lead up to where the run stopped, so it carries on in time.
        const before = Math.floor(world.beat - countdown);
        countdown = Math.max(0, countdown - (dt * bpmAt(world.beat)) / 60);
        if (Math.floor(world.beat - countdown) > before && countdown > 0) audioRef.current?.play('tick');
        if (countdown === 0) {
          changeMode('running');
          if (earlyPress) {
            handleCues(press(world));
            if (!held) release(world);
          }
        }
      } else if (gameMode === 'idle') {
        // The idle screen keeps a gentle pulse going on a loop of its own.
        idleTime += dt;
        world.songTime = idleTime;
        world.beat = (idleTime * bpmAt(0)) / 60;
      } else if (gameMode === 'over') {
        fx.over += dt;
        if (!motionQuery.matches) smoulder(fx, world, viewRef.current.height, dt);
      }
      if (gameMode !== 'resuming' && !(world.scene && world.scene.age < HIT_STOP)) updateFx(fx, dt);
      draw();
      frame = gameMode === 'paused' ? 0 : window.requestAnimationFrame(loop);
    };

    const run = () => {
      last = 0;
      if (!frame) frame = window.requestAnimationFrame(loop);
    };

    const begin = (from: Stop | null = null) => {
      world = createWorld(undefined, from);
      startedAt = Date.now();
      far = Math.max(far, readRecord().far);
      furthest = false;
      unlocked = null;
      clearFx(fx);
      showScore();
      // Created inside the gesture: browsers only allow sound to start from one.
      if (!audioRef.current) audioRef.current = RunnerAudio.create(mutedRef.current, volumeRef.current, duckedRef.current);
      changeMode('running');
      wrapperRef.current?.focus({ preventScroll: true });
      run();
    };

    pressRef.current = () => {
      if (performance.now() < lockedUntil) return;
      if (gameMode === 'idle') {
        onStartRef.current?.();
        begin();
      } else if (gameMode === 'over') {
        begin(nextStop);
      } else if (gameMode === 'paused') {
        // Starts on a whole beat: three of them, then whatever was left of the one it stopped in.
        countdown = RESUME_BEATS + (world.beat - Math.floor(world.beat));
        earlyPress = false;
        changeMode('resuming');
        audioRef.current?.play('tick');
        run();
      } else if (gameMode === 'resuming') {
        earlyPress = countdown <= RESUME_EARLY_BEATS;
        held = true;
      } else {
        handleCues(press(world));
      }
    };

    startOverRef.current = () => {
      if (gameMode === 'over' && performance.now() >= lockedUntil) begin();
    };

    releaseRef.current = () => {
      held = false;
      // Letting go to reach for a menu should not drop a floating toast onto the grill under it.
      if (gameMode !== 'running' && gliding(world)) return;
      release(world);
    };

    pauseRef.current = () => {
      if (gameMode !== 'running' && gameMode !== 'resuming') return;
      audioRef.current?.stopMusic();
      changeMode('paused');
    };

    const handleVisibility = () => {
      if (document.hidden) pauseRef.current?.();
    };

    run();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (frame) window.cancelAnimationFrame(frame);
      pressRef.current = null;
      releaseRef.current = null;
      startOverRef.current = null;
      pauseRef.current = null;
      redrawRef.current = null;
      audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  const toggleMuted = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    writeStored(MUTED_KEY, next ? '1' : '0');
    audioRef.current?.setMuted(next);
  }, []);

  const changeVolume = useCallback((next: number) => {
    volumeRef.current = next;
    setVolume(next);
    writeStored(VOLUME_KEY, String(next));
    audioRef.current?.setVolume(next);
    // Reaching for the slider means they want to hear it.
    if (next > 0 && mutedRef.current) {
      mutedRef.current = false;
      setMuted(false);
      writeStored(MUTED_KEY, '0');
      audioRef.current?.setMuted(false);
    }
  }, []);

  // A mouse on the sound controls would otherwise leave the focus there, and the next Space with it.
  const takeKeysBack = useCallback(() => wrapperRef.current?.focus({ preventScroll: true }), []);

  const closeShelf = useCallback(() => {
    setChoosing(false);
    takeKeysBack();
  }, [takeKeysBack]);

  const chooseBread = useCallback((next: Bread) => {
    breadRef.current = next;
    setBread(next);
    writeStored(BREAD_KEY, next.id);
    redrawRef.current?.();
    closeShelf();
  }, [closeShelf]);

  const toggleShelf = () => {
    if (choosing) {
      closeShelf();
      return;
    }
    pauseRef.current?.();
    setFreshBreads([]);
    seeGifts();
    setChoosing(true);
  };

  useEffect(() => {
    if (!choosing) return;
    shelfRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    // Escape puts the shelf away and nothing else: not the game, nor a dialog it sits in.
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeShelf();
    };
    window.addEventListener('keydown', handleEscape, true);
    return () => window.removeEventListener('keydown', handleEscape, true);
  }, [choosing, closeShelf]);

  const silent = muted || volume === 0;

  useEffect(() => {
    const ownsKeyboard = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      // Space on a focused button should still press that button.
      const target = event.target as HTMLElement | null;
      return !target?.closest('button, a, input, textarea, select, [contenteditable="true"]');
    };
    const handleDown = (event: KeyboardEvent) => {
      if (suspendedRef.current) return;
      // Space means nothing to a slider, so there it goes back to being the jump.
      const fromSlider = event.code === 'Space' && !event.ctrlKey && !event.metaKey && !event.altKey && event.target === volumeInputRef.current;
      if (fromSlider) takeKeysBack();
      else if (!ownsKeyboard(event)) return;
      if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        if (!event.repeat) pressRef.current?.();
      } else if (event.code === 'KeyR' && !event.repeat) {
        startOverRef.current?.();
      } else if (event.code === 'KeyM' && !event.repeat) {
        toggleMuted();
      } else if (event.code === 'Escape' && modeRef.current !== 'running' && modeRef.current !== 'resuming' && onExitRef.current) {
        onExitRef.current();
      } else if (event.code === 'Escape' || event.code === 'KeyP') {
        pauseRef.current?.();
      }
    };
    const isJumpKey = (event: KeyboardEvent) => event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW';
    const handleUp = (event: KeyboardEvent) => {
      if (isJumpKey(event)) releaseRef.current?.();
    };
    // A float ends when the finger or key lets go, wherever that happens.
    const letGo = () => releaseRef.current?.();
    const handlePointerUp = () => {
      letGo();
      if (document.activeElement === volumeInputRef.current) takeKeysBack();
    };
    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', letGo);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', letGo);
      window.removeEventListener('blur', letGo);
    };
  }, [takeKeysBack, toggleMuted]);

  return (
    <div
      ref={wrapperRef}
      className="activity-runner"
      data-state={mode}
      data-size={size}
      tabIndex={0}
      role="group"
      aria-label="Toast runner minigame"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        pressRef.current?.();
      }}
    >
      <div ref={boardRef} className="activity-runner-board">
      <div className="activity-runner-hud">
        <button
          type="button"
          className="activity-runner-mute"
          aria-label={muted ? 'Unmute game sound' : 'Mute game sound'}
          aria-pressed={muted}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            toggleMuted();
            // No detail means the keyboard pressed it, and then the focus belongs here.
            if (event.detail > 0) takeKeysBack();
          }}
        >
          {silent ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
        <input
          ref={volumeInputRef}
          type="range"
          className="activity-runner-volume"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          aria-label="Game volume"
          aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)}%`}
          style={{ '--runner-volume': `${(muted ? 0 : volume) * 100}%` } as CSSProperties}
          onPointerDown={(event) => event.stopPropagation()}
          onChange={(event) => changeVolume(Number(event.target.value))}
        />
        <button
          type="button"
          className="activity-runner-bread"
          aria-label={freshBreads.length ? 'Choose your bread, new one unlocked' : 'Choose your bread'}
          aria-expanded={choosing}
          title="Choose your bread"
          data-fresh={freshBreads.length > 0 || undefined}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={toggleShelf}
        >
          <BreadIcon bread={bread} />
        </button>
        <span ref={comboRef} className="activity-runner-combo" aria-hidden="true">
          <span ref={comboCountRef}>0</span> combo <b ref={comboMultRef}>x1</b>
        </span>
        <span className="activity-runner-score" aria-hidden="true">
          {best > 0 && <span>HI {String(best).padStart(5, '0')}</span>}
          <span ref={scoreRef}>00000</span>
        </span>
      </div>
      <div ref={screenRef} className="activity-runner-screen">
        <canvas ref={canvasRef} role="img" aria-label="Toast rhythm runner. Jump on the beat with space or a tap." />
        {mode === 'over' && stop && !choosing && (
          <button
            type="button"
            className="activity-runner-over"
            title="Start over (R)"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => startOverRef.current?.()}
          >
            Start over
          </button>
        )}
        {choosing && (
          <div ref={shelfRef} className="activity-runner-shelf" onPointerDown={(event) => event.stopPropagation()}>
            <div role="group" aria-label="Your bread">
              {BREADS.filter((entry) => !entry.gift || owns(entry, record, gifts)).map((entry) => {
                const locked = !owns(entry, record, gifts);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={entry.id === bread.id}
                    aria-disabled={locked || undefined}
                    onClick={() => { if (!locked) chooseBread(entry); }}
                  >
                    <BreadIcon bread={entry} locked={locked} />
                    <b>{locked && entry.secret ? '???' : entry.name}</b>
                    <small>{locked ? entry.goal : ''}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <p className="activity-runner-hint" aria-live="polite">{hintFor(mode, newBest, stop)}{mode === 'over' && <span className="activity-runner-result"> {result}</span>}</p>
      </div>
    </div>
  );
}
