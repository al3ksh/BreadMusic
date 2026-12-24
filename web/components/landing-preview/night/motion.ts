// Whether the page may move: the visitor's own switch, on top of what the system asks for.
// The switch also sits on <html data-motion="off"> so that styles and the other scenes can follow it.

import { useSyncExternalStore } from 'react';

const KEY = 'bread_landing_motion';
const listeners = new Set<() => void>();

function read() {
  try {
    return localStorage.getItem(KEY) === 'off';
  } catch {
    return false;
  }
}

/** Puts the remembered choice on the page. Called once the landing has mounted. */
export function restoreMotion() {
  if (read()) document.documentElement.dataset.motion = 'off';
  listeners.forEach((listener) => listener());
  return () => { delete document.documentElement.dataset.motion; };
}

export function setMotionPaused(paused: boolean) {
  if (paused) document.documentElement.dataset.motion = 'off';
  else delete document.documentElement.dataset.motion;
  try {
    if (paused) localStorage.setItem(KEY, 'off');
    else localStorage.removeItem(KEY);
  } catch {
    // The choice then lasts for this visit only.
  }
  listeners.forEach((listener) => listener());
}

export const motionPaused = () => document.documentElement.dataset.motion === 'off';

export function isStill() {
  return motionPaused() || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function onMotionChange(listener: () => void) {
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  listeners.add(listener);
  system.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    system.removeEventListener('change', listener);
  };
}

export function useMotionPaused() {
  return useSyncExternalStore(onMotionChange, motionPaused, () => false);
}

/** True when nothing should move, by either switch. Starts true so the server never promises movement. */
export function useStill() {
  return useSyncExternalStore(onMotionChange, isStill, () => true);
}
