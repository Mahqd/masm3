// Unified Mistakes Review Hub ("مراجعة أخطائي" — Section 13)
// Displays all wrong answers across EVERY test type persisted in LocalStorage,
// with filters, frequency sorting, audio replay, diagram preview, targeted retry, mark mastered, and clear.

import { getData, CHAPTER_LABELS_AR } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { createDiagramViewer } from '../components/diagramViewer.js';
import { renderQuizSummary } from '../components/quizSummary.js';
import { renderProgressHeader } from '../components/progressHeader.js';
import { confirmDialog, showToast } from '../components/modal.js';
import { icon, soundBars } from '../icons.js';
import { shuffle } from '../utils/shuffle.js';
import {
  pickTermDistractors,
  pickDiagramDistractors,
  pickAbbrFullTermDistractors,
  formatAbbrFullDisplay,
} from '../utils/distractors.js';
import { escapeHtml } from '../utils/arabicSearch.js';

const TEST_TYPE_LABELS = {
  listening: 'اختبار الاستماع',
  'image-mcq': 'اختبار الصور',
  writing: 'اختبار الكتابة',
  labeling: 'تحديد الأجزاء',
  abbreviations: 'الاختصارات الطبية',
};

export function renderMistakes(container) {
  const { terms, abbreviations, diagrams, diagramsById, abbrsById } = getData();
  let filterType = 'all';
  let filterChapter = 'all';
  let sortBy = 'freq'; // 'freq' | 'recent'
  let retrySession = null;
  let retryViewer = null;

  function destroyRetryViewer() {
    if (retryViewer) {
      retryViewer.destroy();
      retryViewer = null;
    }
  }

  function getFiltered() {
    let list = store.getMistakesList({ includeMastered: false });
    if (filterType !== 'all') list = list.filter((m) => m.testType === filterType);
    if (filterChapter !== 'all') list = list.filter((m) => m.chapter === filterChapter || m.diagramId === filterChapter);
    if (sortBy === 'freq') list.sort((a, b) => (b.wrongCount - a.wrongCount) || (b.updatedAt - a.updatedAt));
    else list.sort((a, b) => b.updatedAt - a.updatedAt);
    return list;
  }

  // Targeted inline retry quiz using authentic Diagram Viewer, Abbr distractors, or Term distractors
  function startInlineRetry(mistakesList) {
    const termsPool = terms.filter((t) => !t.term.startsWith('Word-Analysis Rule'));
    const questions = shuffle(mistakesList).map((m) => {
      // 1. Diagram mistake (image-mcq, writing on diagram, or labeling)
      if (m.diagramId && diagramsById.has(m.diagramId)) {
        const diag = diagramsById.get(m.diagramId);
        const lbl = diag.labels.find(
          (l) => l.number === m.diagramLabelNum || l.term.toLowerCase() === (m.term || '').toLowerCase()
        );
        if (lbl) {
          const distractors = pickDiagramDistractors(lbl, diag, diagrams, 3);
          const options = shuffle([
            { id: `${diag.id}_${lbl.number}_ok`, label: lbl.term, isCorrect: true },
            ...distractors,
          ]);
          return {
            mistake: m,
            kind: 'diagram',
            diagram: diag,
            label: lbl,
            correctDisplay: lbl.term,
            options,
            answered: false,
            chosenId: null,
            isCorrect: false,
          };
        }
      }

      // 2. Abbreviation mistake
      if (m.testType === 'abbreviations' || m.chapter === 'abbreviations') {
        const abbrObj = abbrsById.get(m.itemId) || abbreviations.find((a) => a.abbr === m.term);
        if (abbrObj) {
          const correctDisplay = formatAbbrFullDisplay(abbrObj);
          const distractors = pickAbbrFullTermDistractors(abbrObj, abbreviations, 3);
          const options = shuffle([
            { id: `${abbrObj.id}_ok`, label: correctDisplay, isCorrect: true },
            ...distractors,
          ]);
          return {
            mistake: m,
            kind: 'abbr',
            abbr: abbrObj,
            correctDisplay,
            options,
            answered: false,
            chosenId: null,
            isCorrect: false,
          };
        }
      }

      // 3. Regular Term mistake (use coreGloss-guarded distractors)
      const rightText = m.meaningEn || m.correctAnswer;
      const targetObj = {
        id: m.itemId || m.key,
        term: m.term,
        meaning_en: rightText,
        category: terms.find((t) => t.id === m.itemId)?.category || '',
        audio_id: m.audioId || null,
      };
      const distractors = pickTermDistractors(targetObj, termsPool, 3);
      const options = shuffle([
        { id: m.key, label: rightText, isCorrect: true },
        ...distractors,
      ]);
      return {
        mistake: m,
        kind: 'term',
        correctDisplay: rightText,
        options,
        answered: false,
        chosenId: null,
        isCorrect: false,
      };
    });

    retrySession = { questions, index: 0, correct: 0, wrong: 0, newMistakes: [] };
    renderRetryActive();
  }

  function renderRetryActive() {
    destroyRetryViewer();
    if (!retrySession || retrySession.index >= retrySession.questions.length) {
      const s = retrySession;
      retrySession = null;
      container.innerHTML = `<div class="view-enter listening-stage" id="mk-retry-summary"></div>`;
      renderQuizSummary(container.querySelector('#mk-retry-summary'), {
        title: 'ملخص إعادة اختبار الأخطاء',
        total: s.questions.length,
        correct: s.correct,
        mistakes: s.newMistakes,
        onRetryMistakes: s.newMistakes.length ? () => startInlineRetry(s.newMistakes.map((nm) => nm.raw)) : null,
        onRestartAll: () => drawHub(),
        onBackSetup: () => drawHub(),
      });
      return;
    }

    const q = retrySession.questions[retrySession.index];
    const m = q.mistake;
    const completed = retrySession.questions.filter((x) => x.answered).length;
    const isLast = retrySession.index === retrySession.questions.length - 1;

    container.innerHTML = `
      <div class="view-enter ${q.kind === 'diagram' ? '' : 'listening-stage'}">
        <div class="page-header">
          <div class="page-title-wrap">
            <button type="button" class="back-link" id="mk-exit-retry">${icon('arrowRight')}<span>العودة إلى قائمة الأخطاء</span></button>
            <h1 class="page-title">إعادة اختبار أخطائي</h1>
          </div>
          <span class="badge badge-danger">${escapeHtml(TEST_TYPE_LABELS[m.testType] || m.testType)}</span>
        </div>

        <div id="mk-progress"></div>

        ${q.kind === 'diagram' ? `
          <div class="split-workspace">
            <div id="mk-retry-dv"></div>
            <div class="card stack">
              <div class="listen-meta" style="justify-content:space-between;">
                <span class="badge badge-teal">السؤال ${retrySession.index + 1} من ${retrySession.questions.length}</span>
                <span class="badge badge-amber mono-num">أخطأت ${m.wrongCount} مرة</span>
              </div>
              <div style="font-size:1.1rem;font-weight:700;color:var(--navy);">
                ${escapeHtml(q.diagram.title_ar)} — ما اسم الجزء رقم <span class="mono-num">#${q.label.number}</span>؟
              </div>
              <div class="options-grid" style="grid-template-columns:1fr;">
                ${q.options.map((opt, i) => {
                  const letter = String.fromCharCode(65 + i);
                  let cls = 'option-btn ltr-opt';
                  if (q.answered) {
                    if (opt.isCorrect) cls += ' is-correct';
                    else if (opt.id === q.chosenId) cls += ' is-wrong';
                  }
                  return `
                    <button type="button" class="${cls}" data-mk-opt="${escapeHtml(opt.id)}" ${q.answered ? 'disabled' : ''}>
                      <span class="option-key">${letter}</span>
                      <span class="option-text">${escapeHtml(opt.label)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
              ${q.answered ? `
                <div class="feedback-box ${q.isCorrect ? 'correct' : 'wrong'}">
                  <div class="feedback-head">
                    <span class="feedback-status">${q.isCorrect ? 'ممتاز! تمت إزالة هذا الخطأ من قائمة المراجعة.' : 'لا يزال يحتاج مراجعة.'}</span>
                    ${m.audioId ? `<button type="button" class="audio-btn btn-sm" id="mk-retry-play">${soundBars()}<span>استماع</span></button>` : ''}
                  </div>
                  <div class="ltr" style="font-weight:700;color:var(--navy);">${escapeHtml(q.label.term)}</div>
                  <div class="text-sm text-muted">${escapeHtml(m.meaningAr || q.label.meaning_ar || '')}</div>
                  <div class="row-wrap mt-16" style="justify-content:flex-end;">
                    <button type="button" class="btn btn-primary" id="mk-retry-next">
                      <span>${isLast ? 'عرض النتيجة' : 'التالي'}</span>${icon('arrowLeft')}
                    </button>
                  </div>
                </div>
              ` : ''}
            </div>
          </div>
        ` : `
          <div class="listen-card">
            <div class="listen-meta">
              <span class="badge badge-teal">السؤال ${retrySession.index + 1} من ${retrySession.questions.length}</span>
              <span class="badge badge-amber mono-num">أخطأت ${m.wrongCount} مرة</span>
            </div>
            <div class="ltr" style="font-size:1.5rem;font-weight:700;color:var(--navy);text-align:center;">${escapeHtml(m.term)}</div>
            <p class="listen-prompt mt-12">${q.kind === 'abbr' ? 'اختر المصطلح الطبي الكامل الصحيح لهذا الاختصار:' : 'اختر المعنى أو الإجابة الصحيحة:'}</p>
            ${m.audioId ? `
              <button type="button" class="audio-btn btn-sm" id="mk-retry-play">${soundBars()}<span>استماع للنطق</span></button>
            ` : ''}
          </div>

          <div class="options-grid">
            ${q.options.map((opt, i) => {
              const letter = String.fromCharCode(65 + i);
              let cls = 'option-btn ltr-opt';
              if (q.answered) {
                if (opt.isCorrect) cls += ' is-correct';
                else if (opt.id === q.chosenId) cls += ' is-wrong';
              }
              return `
                <button type="button" class="${cls}" data-mk-opt="${escapeHtml(opt.id)}" ${q.answered ? 'disabled' : ''}>
                  <span class="option-key">${letter}</span>
                  <span class="option-text">${escapeHtml(opt.label)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${q.answered ? `
            <div class="feedback-box ${q.isCorrect ? 'correct' : 'wrong'}">
              <div class="feedback-head">
                <span class="feedback-status">${q.isCorrect ? 'ممتاز! تمت إزالة هذا الخطأ من قائمة المراجعة.' : 'لا يزال يحتاج مراجعة.'}</span>
              </div>
              <div class="text-sm text-muted">${escapeHtml(m.meaningAr || '')}</div>
              <div class="row-wrap mt-16" style="justify-content:flex-end;">
                <button type="button" class="btn btn-primary" id="mk-retry-next">
                  <span>${isLast ? 'عرض النتيجة' : 'التالي'}</span>${icon('arrowLeft')}
                </button>
              </div>
            </div>
          ` : ''}
        `}
      </div>
    `;

    renderProgressHeader(container.querySelector('#mk-progress'), {
      total: retrySession.questions.length,
      completed,
      correct: retrySession.correct,
      wrong: retrySession.wrong,
    });

    if (q.kind === 'diagram') {
      const pinStates = {
        [q.label.number]: q.answered ? (q.isCorrect ? 'correct' : 'wrong') : 'active',
      };
      // Show ONLY the active target pin so other pins don't clutter targeted mistake retry
      const focusedDiagram = { ...q.diagram, labels: [q.label] };
      retryViewer = createDiagramViewer(container.querySelector('#mk-retry-dv'), {
        diagram: focusedDiagram,
        mode: 'numbered',
        imageType: 'quiz',
        pinStates,
        hintText: 'يمكنك تكبير الرسم وتحريكه لتأكيد موقع الجزء المطلوب.',
      });
    }

    container.querySelector('#mk-exit-retry').addEventListener('click', () => {
      destroyRetryViewer();
      retrySession = null;
      drawHub();
    });
    container.querySelector('#mk-retry-play')?.addEventListener('click', (e) => {
      audioPlayer.play(m.audioId, { button: e.currentTarget });
    });
    container.querySelectorAll('[data-mk-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (q.answered) return;
        const opt = q.options.find((o) => o.id === btn.dataset.mkOpt);
        q.answered = true;
        q.chosenId = btn.dataset.mkOpt;
        q.isCorrect = Boolean(opt?.isCorrect);
        if (q.isCorrect) {
          retrySession.correct += 1;
          store.markMistakeMastered(m.key);
          store.recordAttempt(m.itemId, true);
        } else {
          retrySession.wrong += 1;
          store.recordAttempt(m.itemId, false);
          retrySession.newMistakes.push({
            raw: m,
            term: m.term,
            studentAnswer: opt?.label || '—',
            correctAnswer: q.correctDisplay,
            meaningAr: m.meaningAr,
            audioId: m.audioId,
            ltrAnswers: true,
          });
        }
        renderRetryActive();
      });
    });
    container.querySelector('#mk-retry-next')?.addEventListener('click', () => {
      retrySession.index += 1;
      renderRetryActive();
    });
  }

  function drawHub() {
    destroyRetryViewer();
    const allActive = store.getMistakesList({ includeMastered: false });
    const filtered = getFiltered();

    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
            <h1 class="page-title">مراجعة أخطائي</h1>
            <p class="page-subtitle">سجل موحد لكل الأخطاء عبر جميع الاختبارات — محفوظ محليًا على جهازك.</p>
          </div>
          <div class="row-wrap">
            ${filtered.length > 0 ? `
              <button type="button" class="btn btn-primary" id="mk-start-retry">
                ${icon('rotate')}<span>إعادة اختبار المعروض (${filtered.length})</span>
              </button>
            ` : ''}
            ${allActive.length > 0 ? `
              <button type="button" class="btn btn-danger-outline" id="mk-clear-all">
                ${icon('trash')}<span>مسح سجل الأخطاء</span>
              </button>
            ` : ''}
          </div>
        </div>

        <section class="card mb-16">
          <div class="filters-bar" style="margin-bottom:0;">
            <select id="mk-filter-type" class="select" style="max-width:210px;" aria-label="تصفية حسب نوع الاختبار">
              <option value="all" ${filterType === 'all' ? 'selected' : ''}>جميع الاختبارات</option>
              ${Object.entries(TEST_TYPE_LABELS).map(([k, v]) => `<option value="${k}" ${filterType === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
            <select id="mk-filter-ch" class="select" style="max-width:230px;" aria-label="تصفية حسب الفصل أو الجهاز">
              <option value="all" ${filterChapter === 'all' ? 'selected' : ''}>جميع الفصول والأجهزة</option>
              <optgroup label="الفصول والأقسام">
                ${Object.entries(CHAPTER_LABELS_AR).map(([k, v]) => `<option value="${k}" ${filterChapter === k ? 'selected' : ''}>${v}</option>`).join('')}
              </optgroup>
              <optgroup label="الأجهزة التشريحية (8)">
                ${diagrams.map((d) => `<option value="${escapeHtml(d.id)}" ${filterChapter === d.id ? 'selected' : ''}>${escapeHtml(d.title_ar)}</option>`).join('')}
              </optgroup>
            </select>
            <select id="mk-sort" class="select" style="max-width:200px;" aria-label="ترتيب الأخطاء">
              <option value="freq" ${sortBy === 'freq' ? 'selected' : ''}>الأكثر تكرارًا في الأخطاء</option>
              <option value="recent" ${sortBy === 'recent' ? 'selected' : ''}>الأحدث</option>
            </select>
            <span class="badge badge-danger mono-num">${filtered.length} بند</span>
          </div>
        </section>

        ${filtered.length === 0 ? `
          <div class="empty-state">
            <h3>${allActive.length === 0 ? 'لا توجد أخطاء مسجلة حاليًا' : 'لا توجد أخطاء ضمن هذا الفلتر'}</h3>
            <p>${allActive.length === 0 ? 'ابدأ أحد الاختبارات وستُحفظ أي إجابات خاطئة هنا تلقائيًا لمراجعتها.' : 'اختر «جميع الاختبارات» أو «جميع الفصول» لعرض بقية الأخطاء.'}</p>
            <div class="row-wrap mt-16" style="justify-content:center;">
              <a href="#/listening" class="btn btn-primary btn-sm">اختبار الاستماع</a>
              <a href="#/image-mcq" class="btn btn-secondary btn-sm">اختبار الصور</a>
              <a href="#/abbreviations" class="btn btn-secondary btn-sm">الاختصارات الطبية</a>
            </div>
          </div>
        ` : `
          <div class="mistakes-list">
            ${filtered.map((m) => {
              const diag = m.diagramId ? diagramsById.get(m.diagramId) : null;
              return `
                <article class="mistake-card-full">
                  <div style="display:flex;gap:14px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;">
                    <div style="flex:1;min-width:220px;" class="stack-sm">
                      <div class="row-wrap" style="gap:6px;">
                        <span class="badge badge-teal">${escapeHtml(TEST_TYPE_LABELS[m.testType] || m.testType)}</span>
                        <span class="badge">${escapeHtml(CHAPTER_LABELS_AR[m.chapter] || m.diagramTitleAr || m.chapter)}</span>
                        ${m.pdfPage ? `<span class="badge mono-num">PDF ص ${m.pdfPage}</span>` : ''}
                        <span class="badge badge-danger mono-num">عدد الأخطاء: ${m.wrongCount}</span>
                      </div>
                      <div class="ltr" style="font-size:1.18rem;font-weight:700;color:var(--navy);text-align:left;">${escapeHtml(m.term)}</div>
                      <div class="text-sm text-muted">${escapeHtml(m.question)}</div>
                      <div class="mistake-diff">
                        <span>إجابتك: <span class="diff-wrong">${escapeHtml(m.studentAnswer)}</span></span>
                        <span>الإجابة الصحيحة: <span class="diff-right ltr-inline">${escapeHtml(m.correctAnswer)}</span></span>
                      </div>
                      ${m.meaningAr ? `<div class="text-sm">${escapeHtml(m.meaningAr)}</div>` : ''}
                    </div>
                    ${diag ? `<img src="${diag.study_image}" alt="${escapeHtml(diag.title_en)}" class="mistake-thumb" />` : ''}
                  </div>
                  <div class="mistake-card-actions">
                    ${m.audioId ? `
                      <button type="button" class="audio-btn btn-sm" data-play="${escapeHtml(m.audioId)}">
                        ${soundBars()}<span>استماع</span>
                      </button>
                    ` : ''}
                    <button type="button" class="btn btn-secondary btn-sm" data-master="${escapeHtml(m.key)}">
                      ${icon('check')}<span>تم الإتقان — إزالة من المراجعة</span>
                    </button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    container.querySelector('#mk-filter-type').addEventListener('change', (e) => { filterType = e.target.value; drawHub(); });
    container.querySelector('#mk-filter-ch').addEventListener('change', (e) => { filterChapter = e.target.value; drawHub(); });
    container.querySelector('#mk-sort').addEventListener('change', (e) => { sortBy = e.target.value; drawHub(); });

    container.querySelector('#mk-start-retry')?.addEventListener('click', () => startInlineRetry(filtered));
    container.querySelector('#mk-clear-all')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'مسح سجل الأخطاء بالكامل؟',
        message: 'هل أنت متأكد من رغبتك في حذف جميع الأخطاء المحفوظة في قائمة المراجعة؟',
        confirmText: 'مسح السجل',
        danger: true,
      });
      if (!ok) return;
      store.clearMistakes();
      showToast('تم مسح سجل الأخطاء.');
      drawHub();
    });

    container.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', () => audioPlayer.play(btn.dataset.play, { button: btn }));
    });
    container.querySelectorAll('[data-master]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.markMistakeMastered(btn.dataset.master);
        showToast('تمت إزالة البند من قائمة المراجعة.');
        drawHub();
      });
    });
  }

  drawHub();
  return () => {
    destroyRetryViewer();
    audioPlayer.stop();
  };
}
