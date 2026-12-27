// Study Anatomical Diagrams View — full labeled original illustrations with clickable audio list

import { getData } from '../dataLoader.js';
import { audioPlayer } from '../audioPlayer.js';
import { createDiagramViewer } from '../components/diagramViewer.js';
import { renderVoicePicker } from '../components/voicePicker.js';
import { icon, soundBars } from '../icons.js';
import { escapeHtml } from '../utils/arabicSearch.js';

export function renderStudyDiagrams(container) {
  const { diagrams } = getData();
  let activeId = diagrams[0].id;
  let viewer = null;

  function draw() {
    if (viewer) { viewer.destroy(); viewer = null; }
    const diag = diagrams.find((d) => d.id === activeId) || diagrams[0];

    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <a href="#/library" class="back-link">${icon('arrowRight')}<span>مكتبة المصطلحات</span></a>
            <h1 class="page-title">الرسومات التشريحية التعليمية</h1>
            <p class="page-subtitle">استعرض الرسومات الثماني الأصلية مع الأسماء الكاملة والنطق الصوتي لكل جزء.</p>
          </div>
          <div class="row-wrap">
            <a href="#/image-mcq" class="btn btn-secondary btn-sm">اختبار الصور</a>
            <a href="#/writing" class="btn btn-secondary btn-sm">اختبار الكتابة</a>
            <a href="#/labeling" class="btn btn-secondary btn-sm">تحديد الأجزاء</a>
          </div>
        </div>

        <div class="card mb-16">
          <div class="chapter-pills mb-12">
            ${diagrams.map((d) => `
              <button type="button" class="pill-choice ${d.id === diag.id ? 'selected' : ''}" data-diag-tab="${d.id}">
                ${escapeHtml(d.title_ar)} (${d.labels.length})
              </button>
            `).join('')}
          </div>
          <div id="study-voice-picker"></div>
        </div>

        <div class="split-workspace">
          <div id="study-dv-box"></div>
          <div class="card">
            <div class="selector-header">
              <span class="selector-title">${escapeHtml(diag.title_ar)} — <span class="ltr-inline">${escapeHtml(diag.title_en)}</span></span>
              <span class="badge mono-num">PDF ص ${diag.pdf_page}</span>
            </div>
            <div class="study-legend-list" id="study-legend">
              ${diag.labels.map((lbl) => `
                <div class="study-legend-item" data-legend-num="${lbl.number}">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                    <span class="writing-num" style="margin-top:0;width:30px;height:30px;font-size:0.8rem;">${lbl.number}</span>
                    <div style="min-width:0;flex:1;">
                      <div class="ltr" style="font-weight:700;color:var(--navy);text-align:left;">${escapeHtml(lbl.term)}</div>
                      <div class="text-sm text-muted">${escapeHtml(lbl.meaning_ar)} ${lbl.combining_forms ? `• <span class="ltr-inline">${escapeHtml(lbl.combining_forms)}</span>` : ''}</div>
                    </div>
                  </div>
                  <button type="button" class="audio-btn audio-btn-icon-only" style="width:36px;height:36px;" data-play="${escapeHtml(lbl.audio_id)}" aria-label="استماع إلى ${escapeHtml(lbl.term)}">
                    ${soundBars()}
                  </button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    renderVoicePicker(container.querySelector('#study-voice-picker'));

    viewer = createDiagramViewer(container.querySelector('#study-dv-box'), {
      diagram: diag,
      mode: 'study',
      imageType: 'study',
      hintText: 'اسحب لتحريك الصورة واستخدم أزرار التكبير أو عجلة الفأرة أو اللمس بإصبعين.',
    });

    container.querySelectorAll('[data-diag-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeId = btn.dataset.diagTab;
        draw();
      });
    });

    container.querySelectorAll('[data-legend-num]').forEach((row) => {
      row.addEventListener('click', (e) => {
        const num = parseInt(row.dataset.legendNum, 10);
        container.querySelectorAll('.study-legend-item').forEach((r) => r.classList.remove('is-active'));
        row.classList.add('is-active');
        viewer?.highlightStudyLabel(num);
        if (!e.target.closest('[data-play]')) {
          const lbl = diag.labels.find((l) => l.number === num);
          if (lbl?.audio_id) {
            const btn = row.querySelector('[data-play]');
            audioPlayer.play(lbl.audio_id, { button: btn });
          }
        }
      });
    });

    container.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audioPlayer.play(btn.dataset.play, { button: btn });
      });
    });
  }

  draw();
  return () => { if (viewer) viewer.destroy(); };
}
