// 4-voice selector component (US Male, US Female, UK London Male, UK London Female)
// All four voices are presented as equal primary neural studio options.

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer, syncSpeedButtons } from '../audioPlayer.js';
import { escapeHtml } from '../utils/arabicSearch.js';

export function renderVoicePicker(container, { onChange = null } = {}) {
  const { manifest } = getData();
  const voices = manifest.voices;

  function draw() {
    const prefs = store.getPrefs();
    const activeVoice = prefs.voice || 'us-male';
    const activeSpeed = prefs.playbackRate === 0.8 ? 0.8 : 1;
    container.innerHTML = `
      <div class="voice-picker" role="radiogroup" aria-label="اختيار الصوت واللهجة">
        ${voices.map((v) => {
          const isSel = v.id === activeVoice;
          const shortBadge = v.accent === 'US' ? 'US' : 'UK • London';
          const genderAr = v.gender === 'male' ? 'رجالي' : 'نسائي';
          const accentAr = v.accent === 'US' ? 'أمريكي' : 'بريطاني (لندن)';
          return `
            <button type="button"
              class="voice-option ${isSel ? 'selected' : ''}"
              role="radio"
              aria-checked="${isSel}"
              data-voice="${escapeHtml(v.id)}">
              <span class="voice-option-top">
                <span class="ltr-inline">${shortBadge}</span>
                <span>${isSel ? 'مُختار' : ''}</span>
              </span>
              <span class="voice-option-label">${accentAr} — ${genderAr}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="vp-speed-row" role="group" aria-label="سرعة النطق الطبي">
        <span>سرعة النطق:</span>
        <button type="button" class="vp-speed-btn mono-num ${activeSpeed === 1 ? 'selected' : ''}" data-vp-speed="1" aria-pressed="${activeSpeed === 1}">1x طبيعي</button>
        <button type="button" class="vp-speed-btn mono-num ${activeSpeed === 0.8 ? 'selected' : ''}" data-vp-speed="0.8" aria-pressed="${activeSpeed === 0.8}">0.8x بطيء</button>
      </div>
    `;

    container.querySelectorAll('[data-voice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = btn.dataset.voice;
        store.updatePrefs({ voice: vid });
        // Sync global header select if present
        const headerSel = document.getElementById('header-voice-select');
        if (headerSel && headerSel.value !== vid) headerSel.value = vid;
        draw();
        if (onChange) onChange(vid);
      });
    });

    container.querySelectorAll('[data-vp-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rate = parseFloat(btn.dataset.vpSpeed) === 0.8 ? 0.8 : 1;
        audioPlayer.setSpeed(rate);
        syncSpeedButtons(rate);
        draw();
      });
    });
  }

  draw();
}
