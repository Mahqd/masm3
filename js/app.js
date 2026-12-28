// Masm3 | مِسمَع — Main SPA Entry Point & Hash Router (GitHub Pages compatible)

import { loadData } from './dataLoader.js';
import { store } from './store.js';
import { audioPlayer, syncSpeedButtons } from './audioPlayer.js';
import { icon } from './icons.js';
import { renderHome } from './views/home.js';
import { renderLibrary } from './views/library.js';
import { renderStudyDiagrams } from './views/studyDiagrams.js';
import { renderListeningTest } from './views/listeningTest.js';
import { renderImageMcqTest } from './views/imageMcqTest.js';
import { renderWritingTest } from './views/writingTest.js';
import { renderLabelingTest } from './views/labelingTest.js';
import { renderAbbreviationsTest } from './views/abbreviationsTest.js';
import { renderMistakes } from './views/mistakes.js';
import { renderStats } from './views/stats.js';
import { renderSettings } from './views/settings.js';

let currentCleanup = null;

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    btn.innerHTML = theme === 'dark' ? icon('sun') : icon('moon');
    btn.setAttribute('aria-label', theme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0A1520' : '#0D2B45');
}

function toggleTheme() {
  const cur = store.getPrefs().theme || 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  store.updatePrefs({ theme: next });
  applyTheme(next);
  return next;
}

function updateActiveNav(route) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    const target = el.dataset.nav;
    const isMatch = target === route || (target === 'library' && route === 'diagrams');
    el.classList.toggle('active', isMatch);
  });
}

function updateMistakeBadges(count) {
  document.querySelectorAll('[data-mistake-badge]').forEach((el) => {
    if (count > 0) {
      el.textContent = String(count);
      el.hidden = false;
    } else {
      el.hidden = true;
    }
  });
}

function parseRoute() {
  const raw = (window.location.hash || '#/').replace(/^#\/?/, '').split('?')[0];
  return raw || 'home';
}

function renderRoute() {
  audioPlayer.stop();
  if (typeof currentCleanup === 'function') {
    currentCleanup();
    currentCleanup = null;
  }

  const route = parseRoute();
  const main = document.getElementById('app-main');
  updateActiveNav(route);

  switch (route) {
    case 'home':
      currentCleanup = renderHome(main);
      break;
    case 'library':
      currentCleanup = renderLibrary(main);
      break;
    case 'diagrams':
      currentCleanup = renderStudyDiagrams(main);
      break;
    case 'listening':
      currentCleanup = renderListeningTest(main);
      break;
    case 'image-mcq':
      currentCleanup = renderImageMcqTest(main);
      break;
    case 'writing':
      currentCleanup = renderWritingTest(main);
      break;
    case 'labeling':
      currentCleanup = renderLabelingTest(main);
      break;
    case 'abbreviations':
      currentCleanup = renderAbbreviationsTest(main);
      break;
    case 'mistakes':
      currentCleanup = renderMistakes(main);
      break;
    case 'stats':
      currentCleanup = renderStats(main);
      break;
    case 'settings':
      currentCleanup = renderSettings(main, { onThemeToggle: toggleTheme });
      break;
    default:
      currentCleanup = renderHome(main);
      break;
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function initHeader(manifest) {
  // Voice quick-switch dropdown in header
  const voiceSel = document.getElementById('header-voice-select');
  if (voiceSel) {
    voiceSel.innerHTML = manifest.voices.map((v) => `
      <option value="${v.id}">${v.accent === 'US' ? 'أمريكي' : 'بريطاني'} • ${v.gender === 'male' ? 'رجالي' : 'نسائي'}</option>
    `).join('');
    voiceSel.value = store.getPrefs().voice || 'us-male';
    voiceSel.addEventListener('change', () => {
      store.updatePrefs({ voice: voiceSel.value });
    });
  }

  const speedBtn = document.getElementById('speed-toggle-btn');
  if (speedBtn) {
    syncSpeedButtons();
    speedBtn.addEventListener('click', () => {
      audioPlayer.toggleSpeed();
    });
  }

  document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function boot() {
  const prefs = store.getPrefs();
  applyTheme(prefs.theme || 'light');

  const main = document.getElementById('app-main');
  try {
    const data = await loadData();
    initHeader(data.manifest);
    store.onMistakesChange(updateMistakeBadges);
    window.addEventListener('hashchange', renderRoute);
    renderRoute();
    registerServiceWorker();
  } catch (err) {
    console.error('Failed to initialize Masm3:', err);
    main.innerHTML = `
      <div class="empty-state">
        <h3>تعذّر تحميل بيانات المقرر</h3>
        <p>يرجى إعادة تحميل الصفحة أو التأكد من فتح الموقع عبر خادم ويب محلي أو GitHub Pages.</p>
        <button type="button" class="btn btn-primary mt-16" onclick="location.reload()">إعادة التحميل</button>
      </div>
    `;
  }
}

boot();
