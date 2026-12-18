// Procedural Web Audio API soundscape generator with echo delay, ambient pad, melody arpeggio, and SFX
export class Soundscape {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.analyser = null;
    this.delayNode = null;
    this.delayFeedback = null;
    this.padGain = null;
    this.padFilter = null;
    this.padOscs = [];
    this.muted = false;
    this.initialized = false;
    this.currentScale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25];
    this.lastStage = '';
    this.arpTimer = null;
    this.arpStep = 0;
    this.isPlaying = true;
  }

  init() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.initialized) {
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.2;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;

      this.master.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Warm echo / shimmer delay bus for chimes & arpeggio
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.36;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.38;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2400;

      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.master);

      // Warm ambient pad bus
      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = 0.55;

      this.padFilter = this.ctx.createBiquadFilter();
      this.padFilter.type = 'lowpass';
      this.padFilter.frequency.value = 1550;
      this.padFilter.Q.value = 0.8;

      this.padGain.connect(this.padFilter);
      this.padFilter.connect(this.master);

      this.initialized = true;
      this._startArpeggiator();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this.muted && this.isPlaying) {
          this.playChime(0, 0.28, 1.9);
        }
      }).catch(() => {});
    }

    return true;
  }

  _startArpeggiator() {
    clearInterval(this.arpTimer);
    const pattern = [0, 2, 4, 3, 5, 2, 4, 6];
    this.arpTimer = setInterval(() => {
      if (!this.initialized || !this.ctx || this.muted || !this.isPlaying) return;
      if (this.ctx.state !== 'running') return;
      const noteIdx = pattern[this.arpStep % pattern.length];
      this.arpStep++;
      this.playChime(noteIdx, 0.22, 1.8);
    }, 950);
  }

  setPlayingState(playing) {
    this.isPlaying = playing;
    if (!this.initialized || !this.ctx || !this.padGain) return;
    const now = this.ctx.currentTime;
    this.padGain.gain.setTargetAtTime(playing ? 0.55 : 0.22, now, 0.25);
  }

  setMood(scaleFreqs) {
    this.currentScale = scaleFreqs || [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25];
    if (!this.initialized || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this.muted && this.isPlaying) {
          this.playChime(0, 0.28, 1.9);
        }
      }).catch(() => {});
    }

    const now = this.ctx.currentTime;
    // Crossfade out previous pad voices cleanly
    const oldOscs = this.padOscs;
    this.padOscs = [];
    oldOscs.forEach(({ osc, gain }) => {
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.55);
        osc.stop(now + 0.65);
      } catch (_) {}
    });

    // Mid-range rich chord (audible on laptop & phone speakers!)
    const chord = [
      this.currentScale[0],
      this.currentScale[1] || this.currentScale[0] * 1.125,
      this.currentScale[2],
      this.currentScale[4] || this.currentScale[3] * 1.25,
    ];

    chord.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : idx % 2 === 0 ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 1.5) * 8, now);

      const targetVol = idx === 2 ? 0.12 : 0.16;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(targetVol, now + 0.65);

      osc.connect(g);
      g.connect(this.padGain);
      osc.start(now);
      this.padOscs.push({ osc, gain: g });
    });

    this.padGain.gain.setTargetAtTime(this.isPlaying ? 0.55 : 0.22, now, 0.2);

    // Immediate welcoming note so flower switch feels instantaneously alive
    this.playChime(0, 0.3, 2.0);
  }

  playChime(noteIndex = 0, volume = 0.28, duration = 1.9) {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
      return;
    }

    const now = this.ctx.currentTime;
    const baseFreq = this.currentScale[noteIndex % this.currentScale.length];
    const octave = noteIndex >= this.currentScale.length ? 2 : 1;
    const freq = baseFreq * octave;

    // Warm bell blend: fundamental sine + soft octave harmonic
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);

    gain.connect(this.master);
    gain.connect(this.delayNode);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.08);
    osc2.stop(now + duration + 0.08);
  }

  playStageCue(stageId) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    if (stageId === this.lastStage) return;
    this.lastStage = stageId;

    const cues = {
      sky: 0,
      stem: 1,
      petals: 2,
      stamens: 4,
      bloom: 5,
    };
    if (stageId === 'finale') {
      this.playBurstWhoosh();
    } else if (stageId in cues) {
      this.playChime(cues[stageId], 0.34, 2.2);
    }
  }

  playTypeClick() {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250 + Math.random() * 550, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.028);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playBurstWhoosh() {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 1.4);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.85);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.5, now + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(now);

    [0, 2, 4, 6].forEach((n, idx) => {
      setTimeout(() => this.playChime(n, 0.25, 1.8), idx * 95);
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.06);
    }
  }

  getDebugInfo() {
    if (!this.initialized || !this.ctx || !this.analyser) {
      return { initialized: false, state: 'uninitialized', rms: 0 };
    }
    const buf = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteTimeDomainData(buf);
    let sumSq = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      sumSq += v * v;
    }
    return {
      initialized: true,
      state: this.ctx.state,
      muted: this.muted,
      padCount: this.padOscs.length,
      rms: Math.sqrt(sumSq / buf.length),
    };
  }
}
