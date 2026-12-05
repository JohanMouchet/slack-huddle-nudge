const START = 800;
const FIRST_GAP = 900;
const SPEED_UP = 0.78;
const MIN_GAP = 60;
const BOT_PAUSE = 500;

export function gapBefore(i: number): number {
  return i === 0 ? START : Math.max(MIN_GAP, FIRST_GAP * SPEED_UP ** (i - 1));
}

export function revealTimes(count: number): number[] {
  const times: number[] = [];
  let t = 0;
  for (let i = 0; i < count; i++) {
    t += i === count - 1 && i > 0 ? BOT_PAUSE : gapBefore(i);
    times.push(t);
  }
  return times;
}

export function motionBlur(i: number, count: number): number {
  if (i === count - 1) return 0;
  const gap = gapBefore(i);
  const BLUR_FROM = 250;
  return gap >= BLUR_FROM ? 0 : (3 * (BLUR_FROM - gap)) / (BLUR_FROM - MIN_GAP);
}

export function enterDuration(i: number, count: number): number {
  if (i === count - 1) return 500;
  return Math.round(Math.min(400, Math.max(160, gapBefore(i) * 1.5)));
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
