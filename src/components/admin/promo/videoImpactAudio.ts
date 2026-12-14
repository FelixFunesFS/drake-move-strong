/** Quiet procedural impact accents; no stock music, uploads or remote generation. */
export class VideoImpactAudio {
  readonly context = new AudioContext();
  private bus = this.context.createGain();
  constructor() { this.bus.gain.value = 0.15; this.bus.connect(this.context.destination); }
  async resume() { await this.context.resume(); }
  connect(node: AudioNode) { this.bus.connect(node); }
  disconnect(node: AudioNode) { this.bus.disconnect(node); }
  hit(heavy = false) {
    const now = this.context.currentTime;
    const tone = this.context.createOscillator(); const gain = this.context.createGain();
    tone.type = "sine"; tone.frequency.setValueAtTime(heavy ? 140 : 240, now); tone.frequency.exponentialRampToValueAtTime(45, now + 0.16);
    gain.gain.setValueAtTime(0.001, now); gain.gain.exponentialRampToValueAtTime(0.8, now + 0.008); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    tone.connect(gain); gain.connect(this.bus); tone.start(now); tone.stop(now + 0.24); tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  }
  close() { void this.context.close(); }
}
