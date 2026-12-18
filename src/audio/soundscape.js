// Procedural Web Audio API soundscape generator:
// Warm ambient chord progression + expressive pentatonic melody + touch sparkles + SFX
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
    this.melodyTimer = null;
    this.melodyStep = 0;
    this.isPlaying = true;
    this.lastTouchSound = 0;
    this.iosUnlocked = false;
  }

  _unlockMobileAudioSession() {
    if (this.iosUnlocked) return;
    this.iosUnlocked = true;
    try {
      // Minimal 1-sample silent WAV data URI to wake mobile/iOS audio session
      const audio = new Audio(
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'
      );
      audio.setAttribute('playsinline', '');
      audio.volume = 0.01;
      const p = audio.play();
      if (p && p.catch) p.catch(() => {});
    } catch (_) {}
  }

  init() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    this._unlockMobileAudioSession();

    if (!this.initialized) {
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.18;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;

      this.master.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Warm shimmer echo bus
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.34;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.42;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2800;

      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.master);

      // Warm ambient synth pad bus
      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = 0.65;

      this.padFilter = this.ctx.createBiquadFilter();
      this.padFilter.type = 'lowpass';
      this.padFilter.frequency.value = 2200;
      this.padFilter.Q.value = 0.7;

      this.padGain.connect(this.padFilter);
      this.padFilter.connect(this.master);

      this.initialized = true;
      this._startMelodyLoop();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this.muted && this.isPlaying) {
          this.playPianoNote(0, 0.36, 2.0);
        }
      }).catch(() => {});
    }

    return true;
  }

  _startMelodyLoop() {
    clearInterval(this.melodyTimer);
    const pattern = [0, 2, 4, 5, 3, 4, 6, 2, 1, 4, 5, 7];
    this.melodyTimer = setInterval(() => {
      if (!this.initialized || !this.ctx || this.muted || !this.isPlaying) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const noteIdx = pattern[this.melodyStep % pattern.length];
      this.melodyStep++;
      this.playPianoNote(noteIdx, 0.32, 1.9);
    }, 680);
  }

  setPlayingState(playing) {
    this.isPlaying = playing;
    if (!this.initialized || !this.ctx || !this.padGain) return;
    const now = this.ctx.currentTime;
    this.padGain.gain.setTargetAtTime(playing ? 0.65 : 0.25, now, 0.25);
  }

  setMood(scaleFreqs) {
    this.currentScale = scaleFreqs || [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25];
    if (!this.initialized || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this.muted && this.isPlaying) {
          this.playPianoNote(0, 0.36, 2.0);
        }
      }).catch(() => {});
    }

    const now = this.ctx.currentTime;
    const oldOscs = this.padOscs;
    this.padOscs = [];
    oldOscs.forEach(({ osc, gain }) => {
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
        osc.stop(now + 0.55);
      } catch (_) {}
    });

    // Lush mid-range chord voices (clearly audible on all speakers)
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
      osc.detune.setValueAtTime((idx - 1.5) * 9, now);

      const targetVol = idx === 3 ? 0.16 : 0.22;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(targetVol, now + 0.45);

      osc.connect(g);
      g.connect(this.padGain);
      osc.start(now);
      this.padOscs.push({ osc, gain: g });
    });

    this.padGain.gain.setTargetAtTime(this.isPlaying ? 0.65 : 0.25, now, 0.18);

    // Immediate welcoming two-note bloom chord
    this.playPianoNote(0, 0.38, 2.2);
    setTimeout(() => {
      if (!this.muted) this.playPianoNote(4, 0.3, 2.0);
    }, 160);
  }

  playPianoNote(noteIndex = 0, volume = 0.34, duration = 1.9) {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this.muted && this.isPlaying) {
          this.playPianoNote(0, 0.36, 2.0);
        }
      }).catch(() => {});
    }

    const now = this.ctx.currentTime;
    const baseFreq = this.currentScale[noteIndex % this.currentScale.length];
    const octave = noteIndex >= this.currentScale.length ? 2 : 1;
    const freq = baseFreq * octave;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.28;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(freq * 6, 4800), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 600), now + duration * 0.7);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);

    gain.connect(this.master);
    gain.connect(this.delayNode);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.08);
    osc2.stop(now + duration + 0.08);
  }

  playTouchSparkle() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTouchSound < 110) return;
    this.lastTouchSound = nowMs;
    const note = 4 + Math.floor(Math.random() * 5);
    this.playPianoNote(note, 0.2, 0.85);
  }

  playStageCue(stageId) {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (stageId === this.lastStage) return;
    this.lastStage = stageId;

    const cues = {
      sky: 0,
      stem: 2,
      petals: 4,
      stamens: 5,
      bloom: 7,
    };
    if (stageId === 'finale') {
      this.playBurstWhoosh();
    } else if (stageId in cues) {
      this.playPianoNote(cues[stageId], 0.36, 2.1);
    }
  }

  playTypeClick() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1350 + Math.random() * 550, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.025);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playBurstWhoosh() {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this.muted && this.isPlaying) {
          this.playPianoNote(0, 0.36, 2.0);
        }
      }).catch(() => {});
    }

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
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.85);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(now);

    [0, 2, 4, 6].forEach((n, idx) => {
      setTimeout(() => {
        if (!this.muted) this.playPianoNote(n, 0.28, 1.8);
      }, idx * 95);
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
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
