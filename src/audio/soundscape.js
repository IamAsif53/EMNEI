// Native HTML5 <audio> soundscape powered by in-memory synthesized 16-bit PCM WAV Blobs.
// Works reliably across iOS Safari (including Silent Switch), Android Chrome, and desktop browsers.

const SAMPLE_RATE = 22050;

function encodeWavBlobUrl(floatSamples, sampleRate = SAMPLE_RATE) {
  const numSamples = floatSamples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, floatSamples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

function buildFlowerMusicUrl(scaleFreqs) {
  const durationSec = 16.0;
  const totalSamples = Math.floor(SAMPLE_RATE * durationSec);
  const mix = new Float32Array(totalSamples);
  const s = scaleFreqs || [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25];

  // 4 warm chord bars (4s each), wrapping seamlessly at 0s / 16s
  const chordRoots = [
    [s[0], s[2], s[4]],
    [s[1] || s[0] * 1.125, s[3], s[5] || s[0] * 2],
    [s[2], s[4], s[6] || s[2] * 2],
    [s[0], s[3], s[4]],
  ];

  const barLen = totalSamples / 4;
  for (let b = 0; b < 4; b++) {
    const freqs = chordRoots[b];
    const startIdx = Math.floor(b * barLen);
    for (let i = 0; i < barLen; i++) {
      const idx = startIdx + i;
      const t = idx / SAMPLE_RATE;
      const barFrac = i / barLen;
      // Smooth crossfade envelope so loop seam is completely click-free
      const env = Math.sin(barFrac * Math.PI);
      let val = 0;
      for (let k = 0; k < freqs.length; k++) {
        const f = freqs[k];
        // Snap frequency slightly to integer cycles over 4s for smooth harmonic blend
        val += Math.sin(2 * Math.PI * f * t) * 0.14;
        val += Math.sin(2 * Math.PI * f * 1.003 * t) * 0.08;
        val += Math.sin(2 * Math.PI * f * 2.0 * t) * 0.03;
      }
      mix[idx] += val * env;
    }
  }

  // Expressive ambient piano/harp melody notes every 0.5s with baked-in echo
  const pattern = [0, 2, 4, -1, 5, 4, 2, -1, 3, 5, 6, 4, 2, -1, 4, 1, 0, 4, 5, -1, 6, 4, 3, -1, 2, 4, 5, 4, 3, 2, 0, -1];
  const noteLen = Math.floor(SAMPLE_RATE * 1.6);
  const echoDelay = Math.floor(SAMPLE_RATE * 0.34);

  for (let step = 0; step < pattern.length; step++) {
    const noteCode = pattern[step];
    if (noteCode < 0) continue;
    const baseFreq = s[noteCode % s.length] * (noteCode >= s.length ? 2 : 1);
    const startIdx = Math.floor(step * 0.5 * SAMPLE_RATE);

    for (let i = 0; i < noteLen; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.015);
      const decay = Math.exp(-t * 2.9);
      const tone =
        (Math.sin(2 * Math.PI * baseFreq * t) * 0.72 +
          Math.sin(2 * Math.PI * baseFreq * 2 * t) * 0.22 +
          Math.sin(2 * Math.PI * baseFreq * 3 * t) * 0.06) *
        attack *
        decay *
        0.26;

      const idx1 = (startIdx + i) % totalSamples;
      const idx2 = (startIdx + i + echoDelay) % totalSamples;
      mix[idx1] += tone;
      mix[idx2] += tone * 0.32;
    }
  }

  // Soft fade in/out across first & last 40ms + normalize to 0.82 peak
  const seam = Math.floor(SAMPLE_RATE * 0.04);
  for (let i = 0; i < seam; i++) {
    const w = i / seam;
    mix[i] *= w;
    mix[totalSamples - 1 - i] *= w;
  }

  let peak = 0.001;
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.abs(mix[i]);
    if (a > peak) peak = a;
  }
  const scale = 0.82 / peak;
  for (let i = 0; i < totalSamples; i++) {
    mix[i] *= scale;
  }

  return encodeWavBlobUrl(mix);
}

function buildSparkleWavUrl() {
  const len = Math.floor(SAMPLE_RATE * 0.65);
  const samples = new Float32Array(len);
  const freqs = [880, 1174.66, 1318.51];
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.008);
    const decay = Math.exp(-t * 6.5);
    let v = 0;
    freqs.forEach((f, idx) => {
      v += Math.sin(2 * Math.PI * f * t + idx) * (0.45 / (idx + 1));
    });
    samples[i] = v * attack * decay * 0.75;
  }
  return encodeWavBlobUrl(samples);
}

function buildWhooshWavUrl() {
  const len = Math.floor(SAMPLE_RATE * 1.45);
  const samples = new Float32Array(len);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const p = i / len;
    const env = Math.sin(p * Math.PI);
    const noise = Math.random() * 2 - 1;
    // Sweeping lowpass resonance feel
    const cutoff = 0.04 + 0.35 * Math.sin(p * Math.PI);
    lp += (noise - lp) * cutoff;
    const chime =
      Math.sin(2 * Math.PI * 587.33 * t) * Math.exp(-Math.max(0, t - 0.1) * 2.5) * 0.25 +
      Math.sin(2 * Math.PI * 880.0 * t) * Math.exp(-Math.max(0, t - 0.25) * 2.5) * 0.22;
    samples[i] = (lp * 0.75 + chime) * env * 0.85;
  }
  return encodeWavBlobUrl(samples);
}

function buildTypeClickWavUrl() {
  const len = Math.floor(SAMPLE_RATE * 0.035);
  const samples = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 140);
    samples[i] = (Math.sin(2 * Math.PI * 1450 * t) * 0.5 + (Math.random() * 2 - 1) * 0.5) * env * 0.65;
  }
  return encodeWavBlobUrl(samples);
}

export class Soundscape {
  constructor(onStateChange = null) {
    this.onStateChange = onStateChange;
    this.musicCache = new Map();
    this.currentScaleKey = '';
    this.muted = false;
    this.isPlaying = true;
    this.unlocked = false;
    this.lastStage = '';
    this.lastTouchMs = 0;

    // Primary looping music element
    this.musicEl = new Audio();
    this.musicEl.loop = true;
    this.musicEl.preload = 'auto';
    this.musicEl.setAttribute('playsinline', '');
    this.musicEl.volume = 0.72;

    this.musicEl.addEventListener('play', () => {
      this.unlocked = true;
      this.onStateChange?.();
    });
    this.musicEl.addEventListener('pause', () => {
      this.onStateChange?.();
    });

    // Pooled SFX elements for responsive chimes & bursts
    const sparkleUrl = buildSparkleWavUrl();
    this.sparklePool = [0, 1, 2].map(() => {
      const a = new Audio(sparkleUrl);
      a.setAttribute('playsinline', '');
      a.volume = 0.45;
      return a;
    });
    this.sparkleIdx = 0;

    this.whooshEl = new Audio(buildWhooshWavUrl());
    this.whooshEl.setAttribute('playsinline', '');
    this.whooshEl.volume = 0.7;

    this.typeEl = new Audio(buildTypeClickWavUrl());
    this.typeEl.setAttribute('playsinline', '');
    this.typeEl.volume = 0.45;
  }

  _getMusicUrl(scaleFreqs) {
    const key = (scaleFreqs || []).join(',');
    if (!this.musicCache.has(key)) {
      this.musicCache.set(key, buildFlowerMusicUrl(scaleFreqs));
    }
    return { key, url: this.musicCache.get(key) };
  }

  unlockAndPlay(scaleFreqs) {
    if (scaleFreqs) {
      this.setMood(scaleFreqs, false);
    }
    if (this.muted) return;

    this.musicEl.volume = this.isPlaying ? 0.72 : 0.28;
    const p = this.musicEl.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.unlocked = true;
        this.onStateChange?.();
      }).catch(() => {
        this.onStateChange?.();
      });
    }
  }

  setMood(scaleFreqs, tryPlay = true) {
    const { key, url } = this._getMusicUrl(scaleFreqs);
    if (this.currentScaleKey !== key) {
      this.currentScaleKey = key;
      const wasPlaying = !this.musicEl.paused || this.unlocked;
      this.musicEl.src = url;
      this.musicEl.load();
      if ((tryPlay || wasPlaying) && !this.muted) {
        const p = this.musicEl.play();
        if (p && p.catch) p.catch(() => {});
      }
    }
  }

  setPlayingState(playing) {
    this.isPlaying = playing;
    if (!this.muted) {
      this.musicEl.volume = playing ? 0.72 : 0.28;
    }
  }

  playTouchSparkle() {
    if (this.muted || !this.unlocked) return;
    const now = performance.now();
    if (now - this.lastTouchMs < 130) return;
    this.lastTouchMs = now;

    const el = this.sparklePool[this.sparkleIdx % this.sparklePool.length];
    this.sparkleIdx++;
    el.currentTime = 0;
    el.volume = 0.42;
    const p = el.play();
    if (p && p.catch) p.catch(() => {});
  }

  playStageCue(stageId) {
    if (this.muted || !this.unlocked) return;
    if (stageId === this.lastStage) return;
    this.lastStage = stageId;

    if (stageId === 'finale') {
      this.playBurstWhoosh();
    } else if (stageId === 'petals' || stageId === 'bloom') {
      const el = this.sparklePool[this.sparkleIdx % this.sparklePool.length];
      this.sparkleIdx++;
      el.currentTime = 0;
      el.volume = 0.36;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    }
  }

  playTypeClick() {
    if (this.muted || !this.unlocked) return;
    this.typeEl.currentTime = 0;
    const p = this.typeEl.play();
    if (p && p.catch) p.catch(() => {});
  }

  playBurstWhoosh() {
    if (this.muted || !this.unlocked) return;
    this.whooshEl.currentTime = 0;
    const p = this.whooshEl.play();
    if (p && p.catch) p.catch(() => {});
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) {
      this.musicEl.pause();
    } else {
      this.unlockAndPlay();
    }
    this.onStateChange?.();
  }

  getDebugInfo() {
    return {
      unlocked: this.unlocked,
      muted: this.muted,
      paused: this.musicEl.paused,
      currentTime: Number(this.musicEl.currentTime.toFixed(2)),
      duration: Number((this.musicEl.duration || 0).toFixed(2)),
      volume: this.musicEl.volume,
    };
  }
}
