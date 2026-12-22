// The small effects behind catching a bread on the landing: crumbs, a crunch and the toast that
// drops in after the last one. Everything here draws over the page and cleans up after itself.

import { breadSprite, DEFAULT_BREAD } from '@/components/activity/runner/breads';
import { drawSprite } from '@/components/activity/runner/sprites';

const TOAST = breadSprite(DEFAULT_BREAD, 'jump');
const CRUMBS = ['#a8622a', '#d38c45', '#f0c27a', '#fde2a6'];

function overlay(tag: 'span' | 'canvas', x: number, y: number) {
  const element = document.createElement(tag);
  element.setAttribute('aria-hidden', 'true');
  Object.assign(element.style, { position: 'fixed', left: `${x}px`, top: `${y}px`, zIndex: '90', pointerEvents: 'none' });
  document.body.append(element);
  return element;
}

export function scatterCrumbs(x: number, y: number, count = 14) {
  for (let index = 0; index < count; index += 1) {
    const crumb = overlay('span', x, y);
    const size = 3 + Math.round(Math.random() * 3);
    Object.assign(crumb.style, { width: `${size}px`, height: `${size}px`, background: CRUMBS[index % CRUMBS.length] });
    const angle = Math.random() * Math.PI * 2;
    const reach = 24 + Math.random() * 46;
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach - 26;
    crumb.animate([
      { transform: 'translate(-50%, -50%)', opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' },
      { transform: `translate(${dx}px, ${dy}px) rotate(120deg)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${dx * 1.3}px, ${dy + 90}px) rotate(260deg)`, opacity: 0 },
    ], { duration: 620 + Math.random() * 260, fill: 'forwards' }).onfinish = () => crumb.remove();
  }
}

export function showCount(x: number, y: number, text: string) {
  const label = overlay('span', x, y - 34);
  label.textContent = text;
  Object.assign(label.style, { color: '#fde2a6', font: '700 14px ui-monospace, monospace', textShadow: '0 1px 0 #0b0a12' });
  label.animate([
    { transform: 'translate(-50%, 6px)', opacity: 0 },
    { transform: 'translate(-50%, 0)', opacity: 1, offset: 0.18 },
    { transform: 'translate(-50%, -4px)', opacity: 1, offset: 0.7 },
    { transform: 'translate(-50%, -12px)', opacity: 0 },
  ], { duration: 1100, fill: 'forwards' }).onfinish = () => label.remove();
}

/** Drops a slice from the top of the window to its middle, then says it has landed. */
export function dropToast(onLanded: () => void) {
  const scale = 7;
  const width = TOAST.width * scale;
  const height = TOAST.height * scale;
  const canvas = overlay('canvas', innerWidth / 2 - width / 2, innerHeight / 2 - height / 2) as HTMLCanvasElement;
  canvas.width = TOAST.width;
  canvas.height = TOAST.height;
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px`, imageRendering: 'pixelated' });
  const ctx = canvas.getContext('2d');
  if (ctx) drawSprite(ctx, TOAST, 0, 0);
  const fall = canvas.animate([
    { transform: `translateY(${-innerHeight / 2 - height}px) rotate(-200deg)`, easing: 'cubic-bezier(.5,0,.9,.7)' },
    { transform: 'none', offset: 0.72 },
    { transform: 'translateY(6px) scale(1.14, .82)', offset: 0.82 },
    { transform: 'none' },
  ], { duration: 780, fill: 'forwards' });
  fall.onfinish = () => {
    scatterCrumbs(innerWidth / 2, innerHeight / 2 + height / 2, 18);
    onLanded();
    canvas.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' }).onfinish = () => canvas.remove();
  };
}

let audio: AudioContext | null = null;

/** Two dry snaps of filtered noise, kept quiet: the page is silent otherwise. */
export function crunch() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const start = audio.currentTime + 0.01;
    for (const [offset, length, level] of [[0, 0.05, 0.1], [0.06, 0.08, 0.07]]) {
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < samples.length; index += 1) {
        // Sparse grains rather than a hiss, so it cracks.
        samples[index] = Math.random() < 0.22 ? (Math.random() * 2 - 1) * (1 - index / samples.length) ** 2 : 0;
      }
      const source = audio.createBufferSource();
      source.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2600;
      filter.Q.value = 0.6;
      const gain = audio.createGain();
      gain.gain.value = level * 4;
      source.connect(filter).connect(gain).connect(audio.destination);
      source.start(start + offset);
    }
  } catch {
    // No sound is fine: the crumbs say enough.
  }
}
