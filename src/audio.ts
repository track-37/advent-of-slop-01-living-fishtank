// Every sound is synthesised live in the browser: bells, squishes, splats, splashes, pops and whooshes.
// No samples, no server. The AudioContext wakes on the first click, as browsers insist.

type BellPartial = { mult: number; amp: number; decay: number };

/** The inharmonic set that reads as a struck metal bell rather than a flute. */
const BELL_PARTIALS: BellPartial[] = [
  { mult: 1, amp: 1, decay: 1.7 },
  { mult: 2.0, amp: 0.4, decay: 1.1 },
  { mult: 2.98, amp: 0.16, decay: 0.7 },
  { mult: 4.2, amp: 0.07, decay: 0.4 },
  { mult: 5.65, amp: 0.035, decay: 0.25 },
];

export class Sound {
  muted = false;
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastAt = new Map<string, number>();

  /** Call from a user gesture; safe to call every gesture. */
  unlock(): void {
    if (this.ac !== null) {
      if (this.ac.state === 'suspended') void this.ac.resume();
      return;
    }
    const ac = new AudioContext();
    const master = ac.createGain();
    master.gain.value = this.muted ? 0 : 0.9;
    master.connect(ac.destination);
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.ac = ac;
    this.master = master;
    this.noise = buf;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master !== null) this.master.gain.value = muted ? 0 : 0.9;
  }

  /** Keeps one kind of sound from machine-gunning itself. */
  private gate(key: string, minGap: number): boolean {
    const ac = this.ac;
    if (ac === null || this.muted) return false;
    const now = ac.currentTime;
    const last = this.lastAt.get(key) ?? -99;
    if (now - last < minGap) return false;
    this.lastAt.set(key, now);
    return true;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, attack = 0.005, at = 0): void {
    const ac = this.ac;
    const master = this.master;
    if (ac === null || master === null) return;
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private hiss(dur: number, vol: number, filter: BiquadFilterType, f0: number, f1: number, q = 1, at = 0): void {
    const ac = this.ac;
    const master = this.master;
    const noise = this.noise;
    if (ac === null || master === null || noise === null) return;
    const t = ac.currentTime + at;
    const s = ac.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ac.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(master);
    s.start(t);
    s.stop(t + dur + 0.05);
  }

  /** A tuned bell, struck: music-box bright, with the strike itself in the attack. */
  bell(freq: number): void {
    if (!this.gate('bell', 0.015)) return;
    const ac = this.ac;
    const master = this.master;
    if (ac === null || master === null) return;
    const t = ac.currentTime + 0.005;
    for (const p of BELL_PARTIALS) {
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * p.mult;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.17 * p.amp), t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.decay);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + p.decay + 0.05);
    }
    this.hiss(0.03, 0.05, 'highpass', 3200, 4200);
  }

  /** A soft rubbery squeak — a glancing slide along the snow. */
  squish(strength: number): void {
    if (!this.gate('squish', 0.07)) return;
    const vol = Math.min(0.26, 0.07 + strength * 0.2);
    this.hiss(0.09, vol, 'bandpass', 750, 340, 1.3);
    this.tone('triangle', 235, 95, 0.11, vol * 0.8);
  }

  /** A wet thud — a hard slam into the snow, or the floor of the world. */
  splat(strength: number): void {
    if (!this.gate('splat', 0.09)) return;
    const vol = Math.min(0.4, 0.14 + strength * 0.26);
    this.hiss(0.16, vol, 'lowpass', 950, 170, 0.8);
    this.tone('sine', 115, 48, 0.15, vol * 0.9);
  }

  /** Water takes the fish: a sweep down, then three bubbles on their way up. */
  splash(): void {
    if (!this.gate('splash', 0.15)) return;
    this.hiss(0.28, 0.26, 'bandpass', 2400, 520, 0.9);
    for (let i = 0; i < 3; i++) this.tone('sine', 460 + i * 140, 900 + i * 160, 0.05, 0.07, 0.004, 0.07 + i * 0.06);
  }

  /** The dispenser ejecting a guppy. */
  pop(): void {
    if (!this.gate('pop', 0.05)) return;
    this.tone('sine', 640, 170, 0.07, 0.2);
    this.hiss(0.025, 0.09, 'highpass', 2400, 3000);
  }

  /** Air rushing through a booster hoop. */
  whoosh(): void {
    if (!this.gate('whoosh', 0.12)) return;
    this.hiss(0.3, 0.13, 'bandpass', 260, 1400, 0.7);
  }

  /** A nudge: the smallest possible "boop". */
  blip(): void {
    if (!this.gate('blip', 0.08)) return;
    this.tone('sine', 300, 520, 0.06, 0.07);
  }
}