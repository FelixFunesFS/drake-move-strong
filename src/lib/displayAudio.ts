/** Short tones for the Studio Display. Browsers only allow sound after a tap or key press on that screen. */
let context: AudioContext | null = null;

/** Call from a tap or key press. Returns false when the browser has no audio support. */
export function unlockAudio(): boolean {
  try {
    const Engine = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Engine) return false;
    context ??= new Engine();
    if (context.state === 'suspended') void context.resume();
    return true;
  } catch {
    return false;
  }
}

export const audioReady = () => context?.state === 'running';

function tone(frequency: number, milliseconds: number, volume: number) {
  if (!context || context.state !== 'running') return;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const end = context.currentTime + milliseconds / 1000;
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(end);
}

/** 3-2-1 before a timed segment ends. */
export const countdownTick = () => tone(660, 140, 0.25);
/** A new segment has started. */
export const segmentTone = () => tone(990, 420, 0.35);
