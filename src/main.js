import './style.css';
import { FLOWERS } from './flowers/flowerDefinitions.js';
import { FlowerEngine } from './engine/FlowerEngine.js';
import { Soundscape } from './audio/soundscape.js';
import { getCodeLinesForFlower } from './data/codeTheaterSnippets.js';

const appEl = document.getElementById('app');
const canvasContainer = document.getElementById('canvas-container');
const pickerEl = document.getElementById('flower-picker');
const activeTitleEl = document.getElementById('active-flower-title');
const stageLabelEl = document.getElementById('stage-label');

const bannerEl = document.getElementById('flower-banner');
const bannerLatinEl = document.getElementById('banner-latin');
const bannerTitleEl = document.getElementById('banner-title');

const scrubberEl = document.getElementById('timeline-scrubber');
const btnPlayPause = document.getElementById('btn-play-pause');
const iconPause = document.getElementById('icon-pause');
const iconPlay = document.getElementById('icon-play');
const btnReplay = document.getElementById('btn-replay');

const btnCodeTheater = document.getElementById('btn-code-theater');
const codeTheaterEl = document.getElementById('code-theater');
const codeFilenameEl = document.getElementById('code-filename');
const codeBodyEl = document.getElementById('code-body');
const codeCmdEl = document.getElementById('code-cmd');

const btnAudio = document.getElementById('btn-audio');
const audioLabelEl = document.getElementById('audio-label');
const iconAudioOn = document.getElementById('icon-audio-on');
const iconAudioOff = document.getElementById('icon-audio-off');

const btnSettings = document.getElementById('btn-settings');
const settingsDrawer = document.getElementById('settings-drawer');
const btnResetCamera = document.getElementById('btn-reset-camera');
const ctrlBloom = document.getElementById('ctrl-bloom');
const ctrlWind = document.getElementById('ctrl-wind');
const ctrlSpeed = document.getElementById('ctrl-speed');
const ctrlOrbit = document.getElementById('ctrl-orbit');
const ctrlFinale = document.getElementById('ctrl-finale');

const btnHudHide = document.getElementById('btn-hud-hide');
const btnHudShow = document.getElementById('btn-hud-show');

let activeFlower = FLOWERS[0];
let bannerTimeout = null;
let codeTheaterOpen = false;
let currentCodeLines = [];
let typingTimer = null;
let isScrubbing = false;

const soundscape = new Soundscape(() => syncAudioButtonUI());
window.__getAudioDebug = () => soundscape.getDebugInfo();

const engine = new FlowerEngine(canvasContainer, {
  onTimelineUpdate(t, stage) {
    if (!isScrubbing) {
      scrubberEl.value = t.toFixed(4);
    }
    stageLabelEl.textContent = stage.label;
    soundscape.playStageCue(stage.id);
    if (codeTheaterOpen) {
      highlightCodeStage(stage.lineKey);
    }
  },
  onPlayState(playing) {
    iconPause.classList.toggle('hidden', !playing);
    iconPlay.classList.toggle('hidden', playing);
    soundscape.setPlayingState(playing);
  },
  onTouchBurst() {
    ensureAudioStarted(false);
    soundscape.playTouchSparkle();
  },
});

function setThemeAccent(hex) {
  document.documentElement.style.setProperty('--accent', hex);
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  document.documentElement.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.22)`);
}

function showIntroBanner(flower) {
  clearTimeout(bannerTimeout);
  bannerLatinEl.textContent = flower.latin;
  bannerTitleEl.textContent = flower.name;
  bannerEl.classList.add('visible');
  bannerTimeout = setTimeout(() => {
    bannerEl.classList.remove('visible');
  }, 1900);
}

function renderCodeTheater(flower, animateType = true) {
  clearInterval(typingTimer);
  currentCodeLines = getCodeLinesForFlower(flower);
  codeFilenameEl.textContent = flower.filename;
  codeCmdEl.textContent = `python ${flower.filename} --live`;
  codeBodyEl.innerHTML = '';

  if (!animateType) {
    currentCodeLines.forEach((line, i) => appendCodeLine(line, i + 1));
    return;
  }

  let idx = 0;
  typingTimer = setInterval(() => {
    if (idx >= currentCodeLines.length) {
      clearInterval(typingTimer);
      return;
    }
    appendCodeLine(currentCodeLines[idx], idx + 1);
    if (idx % 2 === 0) soundscape.playTypeClick();
    codeBodyEl.scrollTop = codeBodyEl.scrollHeight;
    idx++;
  }, 55);
}

function appendCodeLine(lineObj, lineNumber) {
  const row = document.createElement('div');
  row.className = 'code-line';
  row.dataset.key = lineObj.key;

  const ln = document.createElement('span');
  ln.className = 'code-ln';
  ln.textContent = String(lineNumber);

  const code = document.createElement('span');
  code.textContent = lineObj.text || ' ';

  row.appendChild(ln);
  row.appendChild(code);
  codeBodyEl.appendChild(row);
}

function highlightCodeStage(stageKey) {
  const rows = codeBodyEl.querySelectorAll('.code-line');
  let lastActive = null;
  rows.forEach((row) => {
    const match = row.dataset.key === stageKey;
    row.classList.toggle('active-line', match);
    if (match) lastActive = row;
  });
  if (lastActive) {
    lastActive.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function syncAudioButtonUI() {
  const activelyPlaying = !soundscape.muted && !soundscape.musicEl.paused;
  btnAudio.classList.toggle('active', activelyPlaying);
  btnAudio.classList.toggle('needs-tap', !soundscape.muted && !activelyPlaying);
  iconAudioOn.classList.toggle('hidden', soundscape.muted);
  iconAudioOff.classList.toggle('hidden', !soundscape.muted);
  if (audioLabelEl) {
    audioLabelEl.textContent = soundscape.muted
      ? 'Muted'
      : activelyPlaying
      ? 'Playing ♪'
      : 'Tap ♪';
  }
}

function ensureAudioStarted() {
  soundscape.unlockAndPlay(activeFlower.scaleFreqs);
  syncAudioButtonUI();
}

function selectFlower(flower, fromUserClick = false) {
  activeFlower = flower;
  setThemeAccent(flower.accent);
  activeTitleEl.textContent = flower.name;

  pickerEl.querySelectorAll('.flower-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.id === flower.id);
  });

  soundscape.lastStage = '';
  soundscape.setMood(flower.scaleFreqs, fromUserClick);
  if (fromUserClick) {
    ensureAudioStarted();
  }

  engine.loadFlower(flower);
  showIntroBanner(flower);

  if (codeTheaterOpen) {
    renderCodeTheater(flower, true);
  }
}

// Build flower picker cards
FLOWERS.forEach((flower) => {
  const btn = document.createElement('button');
  btn.className = 'flower-card';
  btn.dataset.id = flower.id;
  btn.style.setProperty('--card-accent', flower.accent);

  const swatch = document.createElement('span');
  swatch.className = 'flower-swatch';

  const label = document.createElement('span');
  label.textContent = flower.name;

  btn.appendChild(swatch);
  btn.appendChild(label);
  btn.addEventListener('click', () => selectFlower(flower, true));
  pickerEl.appendChild(btn);
});

// Playback & Scrubber Controls
btnPlayPause.addEventListener('click', () => {
  ensureAudioStarted();
  engine.setPlaying(!engine.playing);
});

btnReplay.addEventListener('click', () => {
  soundscape.lastStage = '';
  ensureAudioStarted();
  engine.replay();
  showIntroBanner(activeFlower);
});

scrubberEl.addEventListener('pointerdown', () => {
  isScrubbing = true;
});
scrubberEl.addEventListener('input', () => {
  ensureAudioStarted();
  engine.setTimeline(parseFloat(scrubberEl.value));
});
scrubberEl.addEventListener('pointerup', () => {
  isScrubbing = false;
});
scrubberEl.addEventListener('change', () => {
  isScrubbing = false;
});

// Code Theater Toggle
btnCodeTheater.addEventListener('click', () => {
  ensureAudioStarted();
  codeTheaterOpen = !codeTheaterOpen;
  appEl.classList.toggle('code-theater-open', codeTheaterOpen);
  btnCodeTheater.classList.toggle('active', codeTheaterOpen);
  codeTheaterEl.classList.toggle('hidden', !codeTheaterOpen);
  if (codeTheaterOpen) {
    renderCodeTheater(activeFlower, true);
  } else {
    clearInterval(typingTimer);
  }
});

// Audio Toggle
btnAudio.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
});

btnAudio.addEventListener('click', () => {
  if (soundscape.musicEl.paused && !soundscape.muted) {
    ensureAudioStarted();
  } else {
    soundscape.setMuted(!soundscape.muted);
  }
  syncAudioButtonUI();
});

// Settings Drawer
btnSettings.addEventListener('click', () => {
  const isHidden = settingsDrawer.classList.toggle('hidden');
  btnSettings.classList.toggle('active', !isHidden);
});

btnResetCamera.addEventListener('click', () => engine.resetCamera());
ctrlBloom.addEventListener('input', () => engine.setBloomStrength(parseFloat(ctrlBloom.value)));
ctrlWind.addEventListener('input', () => engine.setWind(parseFloat(ctrlWind.value)));
ctrlSpeed.addEventListener('input', () => engine.setSpeed(parseFloat(ctrlSpeed.value)));

ctrlOrbit.addEventListener('click', () => {
  const next = !ctrlOrbit.classList.contains('active');
  ctrlOrbit.classList.toggle('active', next);
  ctrlOrbit.textContent = next ? 'On' : 'Off';
  ctrlOrbit.setAttribute('aria-pressed', String(next));
  engine.setAutoOrbit(next);
});

ctrlFinale.addEventListener('click', () => {
  const next = !ctrlFinale.classList.contains('active');
  ctrlFinale.classList.toggle('active', next);
  ctrlFinale.textContent = next ? 'On' : 'Off';
  ctrlFinale.setAttribute('aria-pressed', String(next));
  engine.setAutoFinale(next);
});

// Cinema View (Hide/Show HUD)
btnHudHide.addEventListener('click', () => {
  appEl.classList.add('hud-hidden');
  btnHudShow.classList.remove('hidden');
});

btnHudShow.addEventListener('click', () => {
  appEl.classList.remove('hud-hidden');
  btnHudShow.classList.add('hidden');
});

// Unlock native HTML5 audio on any real user activation (click, touchend, keydown)
['click', 'touchend', 'keydown'].forEach((evt) => {
  window.addEventListener(evt, (e) => {
    if (e.target && e.target.closest && e.target.closest('#btn-audio')) return;
    if (!soundscape.muted && soundscape.musicEl.paused) {
      ensureAudioStarted();
    }
  });
});

// Initialize label on load
syncAudioButtonUI();

// Immediately launch Red Spider Lily on open
selectFlower(FLOWERS[0], false);
