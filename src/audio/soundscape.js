// Procedural Web Audio API soundscape generator (zero external audio dependencies)
export class Soundscape {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.padGain = null;
    this.padOscs = [];
    this.muted = false;
    this.initialized = false;
    this.currentScale = [220, 261.63, 329.63, 392.0, 493.88];
    this.lastStage = '';
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.28;
    this.master.connect(this.ctx.destination);

    this.padGain = this.ctx.createGain();
    this.padGain.gain.value = 0.0;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.7;

    this.padGain.connect(filter);
    filter.connect(this.master);

    this.initialized = true;
  }

  setMood(scaleFreqs) {
    this.currentScale = scaleFreqs || [220, 261.63, 329.63, 392.0, 493.88];
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    // Gently fade out old pad voices
    this.padOscs.forEach(({ osc, gain }) => {
      try {
        gain.gain.setTargetAtTime(0, now, 0.35);
        osc.stop(now + 1.5);
      } catch (_) {}
    });
    this.padOscs = [];

    // Start lush harmonic drone chord using root + fifth + ninth
    const chord = [
      this.currentScale[0] * 0.5,
      this.currentScale[1] * 0.5,
      this.currentScale[2],
      this.currentScale[3],
    ];

    chord.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 1.5) * 6, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.08 / (idx * 0.4 + 1), now + 1.4);

      osc.connect(g);
      g.connect(this.padGain);
      osc.start(now);
      this.padOscs.push({ osc, gain: g });
    });

    this.padGain.gain.setTargetAtTime(0.55, now, 0.6);
  }

  playChime(noteIndex = 0, volume = 0.12) {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;
    const freq = this.currentScale[noteIndex % this.currentScale.length] * (noteIndex >= this.currentScale.length ? 2 : 1);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.7);
  }

  playStageCue(stageId) {
    if (stageId === this.lastStage) return;
    this.lastStage = stageId;

    const cues = {
      sky: 0,
      stem: 1,
      petals: 2,
      stamens: 3,
      embers: 4,
      bloom: 6,
    };
    if (stageId === 'finale') {
      this.playBurstWhoosh();
    } else if (stageId in cues) {
      this.playChime(cues[stageId], 0.11);
    }
  }

  playTypeClick() {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(950 + Math.random() * 450, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.022);

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playBurstWhoosh() {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 1.4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.9);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(now);

    // Shimmer chord arpeggio
    [0, 2, 4, 6].forEach((n, idx) => {
      setTimeout(() => this.playChime(n, 0.08), idx * 90);
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.28, this.ctx.currentTime, 0.08);
    }
  }
}
