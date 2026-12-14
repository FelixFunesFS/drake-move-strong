/** Deterministic media-time animation: scrubbing and recorded frames use the same poses. */
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const expoOut = (n: number) => n <= 0 ? 0 : n >= 1 ? 1 : 1 - Math.pow(2, -10 * n);
export function kineticPose(time: number, delay = 0, enabled = true) {
  if (!enabled) return { reveal: 1, scale: 1, lift: 0 };
  const p = clamp01((time - delay) / 0.55);
  const overshoot = 1 + 2.70158 * Math.pow(p - 1, 3) + 1.70158 * Math.pow(p - 1, 2);
  return { reveal: expoOut(p), scale: 1.18 - 0.18 * overshoot, lift: (1 - expoOut(p)) * 58 };
}
/** Highlights refer to the video chapter, never observed rounds or measured reps. */
export function chapterPosition(time: number, duration: number, count: number) {
  if (!count) return { index: -1, progress: 0, localTime: 0 };
  const span = Math.max(0.1, duration / count);
  const index = Math.min(count - 1, Math.max(0, Math.floor(time / span)));
  return { index, progress: clamp01((time - index * span) / span), localTime: Math.max(0, time - index * span) };
}
export function loopBlend(time: number, duration: number, enabled: boolean) {
  return enabled ? clamp01((time - (duration - 0.55)) / 0.5) : 0;
}

/** A bounded per-cut camera move; motion-off and fit framing retain the original framing. */
export function cameraDriftScale(time: number, length: number, enabled: boolean) {
  return enabled ? 1 + clamp01(time / Math.max(0.1, length)) * 0.06 : 1;
}
