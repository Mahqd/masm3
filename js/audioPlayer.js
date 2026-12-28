// iOS / iPadOS Safari-safe HTML5 Audio Player for Masm3 (4 neural voices)
// Plays individual clips cleanly, aborts rapid previous plays, unlimited replays.

import { store } from './store.js';

const audio = new Audio();
audio.preload = 'auto';
audio.playsInline = true;

let currentId = null;
let currentBtn = null;
let playSeq = 0;
const listeners = new Set();

function notify(state) {
  listeners.forEach((cb) => cb(state));
}

function clearActiveBtn() {
  if (currentBtn) {
    currentBtn.classList.remove('is-playing');
    currentBtn.setAttribute('aria-pressed', 'false');
    currentBtn = null;
  }
}

audio.addEventListener('ended', () => {
  clearActiveBtn();
  const prev = currentId;
  currentId = null;
  notify({ playing: false, audioId: prev });
});

audio.addEventListener('error', () => {
  clearActiveBtn();
  currentId = null;
  notify({ playing: false, error: true });
});

function applyPlaybackRate(rate) {
  const safeRate = rate === 0.8 ? 0.8 : 1;
  audio.defaultPlaybackRate = safeRate;
  audio.playbackRate = safeRate;
  if ('preservesPitch' in audio) audio.preservesPitch = true;
  if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
  if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
  return safeRate;
}

export function syncSpeedButtons(rate = null) {
  const r = rate ?? (store.getPrefs().playbackRate === 0.8 ? 0.8 : 1);
  document.querySelectorAll('[data-speed-toggle], #speed-toggle-btn').forEach((btn) => {
    const isSlow = r === 0.8;
    btn.classList.toggle('is-slow', isSlow);
    btn.setAttribute('aria-pressed', String(isSlow));
    btn.setAttribute('aria-label', isSlow ? 'السرعة بطيئة 0.8x — اضغط للعودة إلى 1x' : 'السرعة طبيعية 1x — اضغط للإبطاء إلى 0.8x');
    const lbl = btn.querySelector('[data-speed-label]');
    if (lbl) lbl.textContent = isSlow ? '0.8x' : '1x';
    else btn.textContent = isSlow ? '0.8x' : '1x';
  });
  document.querySelectorAll('[data-vp-speed]').forEach((btn) => {
    const btnRate = parseFloat(btn.dataset.vpSpeed) === 0.8 ? 0.8 : 1;
    const isSel = btnRate === r;
    btn.classList.toggle('selected', isSel);
    btn.setAttribute('aria-pressed', String(isSel));
  });
}

export const audioPlayer = {
  onStateChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },

  getSpeed() {
    return store.getPrefs().playbackRate === 0.8 ? 0.8 : 1;
  },

  setSpeed(rate) {
    const safeRate = rate === 0.8 ? 0.8 : 1;
    store.updatePrefs({ playbackRate: safeRate });
    applyPlaybackRate(safeRate);
    syncSpeedButtons(safeRate);
    return safeRate;
  },

  toggleSpeed() {
    const next = this.getSpeed() === 0.8 ? 1 : 0.8;
    return this.setSpeed(next);
  },

  stop() {
    playSeq += 1;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch (_) {}
    clearActiveBtn();
    currentId = null;
    notify({ playing: false, audioId: null });
  },

  async play(audioId, { voice = null, button = null } = {}) {
    if (!audioId) return false;
    const prefs = store.getPrefs();
    const selectedVoice = voice || prefs.voice || 'us-male';
    const rate = prefs.playbackRate === 0.8 ? 0.8 : 1;
    const src = `./audio/${selectedVoice}/${audioId}.mp3`;
    const seq = ++playSeq;

    // Reset previous active button
    clearActiveBtn();
    currentId = audioId;
    if (button) {
      currentBtn = button;
      button.classList.add('is-playing');
      button.setAttribute('aria-pressed', 'true');
    }

    try {
      audio.pause();
      // Always reassign src so voice switches reload cleanly on Safari
      const absoluteTarget = new URL(src, window.location.href).href;
      if (audio.src !== absoluteTarget) {
        audio.src = src;
      }
      applyPlaybackRate(rate);
      audio.currentTime = 0;
      notify({ playing: true, audioId, voice: selectedVoice, playbackRate: rate });
      await audio.play();
      // Re-apply after play() starts for Safari reliability
      applyPlaybackRate(rate);
      return true;
    } catch (err) {
      if (seq !== playSeq) return false; // Superseded by another play click
      if (err && err.name === 'AbortError') return false;
      clearActiveBtn();
      currentId = null;
      notify({ playing: false, error: true, audioId });
      return false;
    }
  },
};
