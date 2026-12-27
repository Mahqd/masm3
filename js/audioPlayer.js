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

export const audioPlayer = {
  onStateChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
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
    const selectedVoice = voice || store.getPrefs().voice || 'us-male';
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
      audio.currentTime = 0;
      notify({ playing: true, audioId, voice: selectedVoice });
      await audio.play();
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
