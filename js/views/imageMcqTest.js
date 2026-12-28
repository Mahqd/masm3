// Image-Based MCQ Test (Section 9)
// Multi-system selection, locked numbered SVG pins, zoom/pan/reset, 4 same-system English options,
// immediate feedback, unified mistakes review, Retry Mistakes Only & Full Restart.

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { renderDiagramSelector } from '../components/chapterSelector.js';
import { createDiagramViewer } from '../components/diagramViewer.js';
import { renderProgressHeader } from '../components/progressHeader.js';
import { renderQuizSummary } from '../components/quizSummary.js';
import { icon, soundBars } from '../icons.js';
import { shuffle } from '../utils/shuffle.js';
import { pickDiagramDistractors } from '../utils/distractors.js';
import { escapeHtml } from '../utils/arabicSearch.js';

const TEST_KEY = 'image-mcq';

export function renderImageMcqTest(container) {
  const { diagrams, diagramsById } = getData();
  let selector = null;
  let viewer = null;
  let currentViewerDiagId = null;
  let session = null;

  function destroyViewer() {
    if (viewer) { viewer.destroy(); viewer = null; currentViewerDiagId = null; }
  }

  function saveState() {
    if (session && !session.completed) store.saveSession(TEST_KEY, session);
  }

  function buildQuestions(diagItems) {
    return shuffle(diagItems).map(({ diagramId, label }) => {
      const diag = diagramsById.get(diagramId);
      const distractors = pickDiagramDistractors(label, diag, diagrams, 3);
      const options = shuffle([
        { id: label.term_id, label: label.term, isCorrect: true },
        ...distractors,
      ]);
      return {
        diagramId,
        label,
        options,
        answered: false,
        chosenId: null,
        isCorrect: false,
      };
    });
  }

  function startQuiz(diagItems, scopeLabelAr) {
    session = {
      scopeLabelAr,
      questions: buildQuestions(diagItems),
      index: 0,
      correct: 0,
      wrong: 0,
      mistakes: [],
      completed: false,
    };
    saveState();
    destroyViewer();
    renderQuestion();
  }

  function renderSetup() {
    destroyViewer();
    const saved = store.getSession(TEST_KEY);
    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
            <h1 class="page-title">اختبار الصور والاختيار من متعدد</h1>
            <p class="page-subtitle">تعرّف على الأجزاء التشريحية المرقّمة على الرسومات الثماني الأصلية واختر المصطلح الإنجليزي الصحيح.</p>
          </div>
        </div>

        ${saved && !saved.completed && saved.questions?.length ? `
          <div class="resume-banner">
            <div class="resume-banner-text">
              <strong>يوجد اختبار صور غير مكتمل</strong>
              <span>أنجزت ${saved.index} من ${saved.questions.length} سؤال</span>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary btn-sm" id="im-resume">استكمال الاختبار</button>
              <button type="button" class="btn btn-ghost btn-sm" id="im-discard">تجاهل</button>
            </div>
          </div>
        ` : ''}

        <div class="card stack-lg">
          <div id="im-selector"></div>
          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-lg" id="im-start">
              ${icon('image')}
              <span>ابدأ اختبار الصور</span>
            </button>
          </div>
        </div>
      </div>
    `;

    selector = renderDiagramSelector(container.querySelector('#im-selector'), {
      testKey: 'imageMcq',
      showCountPicker: true,
    });

    container.querySelector('#im-resume')?.addEventListener('click', () => {
      session = saved;
      renderQuestion();
    });
    container.querySelector('#im-discard')?.addEventListener('click', () => {
      store.clearSession(TEST_KEY);
      renderSetup();
    });
    container.querySelector('#im-start').addEventListener('click', () => {
      const st = selector.getState();
      const pool = [];
      for (const did of st.diagrams) {
        const d = diagramsById.get(did);
        if (!d) continue;
        for (const lbl of d.labels) pool.push({ diagramId: did, label: lbl });
      }
      const chosen = shuffle(pool).slice(0, st.targetCount);
      const scope = st.diagrams.map((id) => diagramsById.get(id)?.title_ar || id).join(' + ');
      startQuiz(chosen, scope);
    });
  }

  function renderQuestion() {
    if (!session || session.index >= session.questions.length) {
      finishQuiz();
      return;
    }

    const q = session.questions[session.index];
    const diag = diagramsById.get(q.diagramId);
    const completed = session.questions.filter((x) => x.answered).length;

    // Build pin states for current diagram
    const pinStates = {};
    for (const other of session.questions) {
      if (other.diagramId !== q.diagramId) continue;
      if (other.answered) {
        pinStates[other.label.number] = other.isCorrect ? 'correct' : 'wrong';
      }
    }
    pinStates[q.label.number] = q.answered ? (q.isCorrect ? 'correct' : 'wrong') : 'active';

    // Mount workspace shell once per diagram transition to preserve zoom smoothly
    const needsFullMount = !viewer || currentViewerDiagId !== q.diagramId;
    if (needsFullMount) {
      destroyViewer();
      container.innerHTML = `
        <div class="view-enter">
          <div class="page-header">
            <div class="page-title-wrap">
              <button type="button" class="back-link" id="im-exit">${icon('arrowRight')}<span>اختيار الأجهزة</span></button>
              <h1 class="page-title">اختبار الصور والاختيار من متعدد</h1>
            </div>
            <span class="badge badge-teal">${escapeHtml(diag.title_ar)} — PDF ص ${diag.pdf_page}</span>
          </div>
          <div id="im-progress"></div>
          <div class="split-workspace">
            <div id="im-dv"></div>
            <div class="target-prompt-card" id="im-side"></div>
          </div>
        </div>
      `;
      container.querySelector('#im-exit').addEventListener('click', () => {
        saveState();
        renderSetup();
      });
      viewer = createDiagramViewer(container.querySelector('#im-dv'), {
        diagram: diag,
        mode: 'numbered',
        imageType: 'quiz',
        pinStates,
        hintText: 'يمكنك تكبير الصورة وتحريكها لفحص خطوط الإشارة بدقة.',
      });
      currentViewerDiagId = q.diagramId;
    } else {
      viewer.updatePins(pinStates);
    }

    renderProgressHeader(container.querySelector('#im-progress'), {
      total: session.questions.length,
      completed,
      correct: session.correct,
      wrong: session.wrong,
    });

    const isLast = session.index === session.questions.length - 1;
    const side = container.querySelector('#im-side');
    side.innerHTML = `
      <div class="target-pin-pill">
        <span>الرقم المطلوب على الرسم:</span>
        <span class="mono-num" style="font-size:1.15rem;">#${q.label.number}</span>
      </div>
      <p class="text-muted text-sm mb-16">اختر المصطلح التشريحي الصحيح للجزء المشار إليه بالرقم (${q.label.number}) في <strong style="color:var(--navy);">${escapeHtml(diag.title_ar)}</strong>.</p>

      <div class="options-grid">
        ${q.options.map((opt, i) => {
          const letter = String.fromCharCode(65 + i);
          let cls = 'option-btn ltr-opt';
          if (q.answered) {
            if (opt.isCorrect) cls += ' is-correct';
            else if (opt.id === q.chosenId) cls += ' is-wrong';
          }
          return `
            <button type="button" class="${cls}" data-opt-id="${escapeHtml(opt.id)}" ${q.answered ? 'disabled' : ''}>
              <span class="option-key">${letter}</span>
              <span class="option-text">${escapeHtml(opt.label)}</span>
            </button>
          `;
        }).join('')}
      </div>

      ${q.answered ? `
        <div class="feedback-box ${q.isCorrect ? 'correct' : 'wrong'}">
          <div class="feedback-head">
            <span class="feedback-status">${q.isCorrect ? 'إجابة صحيحة!' : 'إجابة غير صحيحة'}</span>
            <button type="button" class="audio-btn btn-sm" id="im-play-ans">
              ${soundBars()}<span>استماع للنطق</span>
            </button>
          </div>
          <div class="ltr" style="font-size:1.18rem;font-weight:700;color:var(--navy);text-align:left;">${escapeHtml(q.label.term)}</div>
          <div class="text-sm text-muted" style="margin-top:4px;">${escapeHtml(q.label.meaning_ar)} ${q.label.combining_forms ? `• <span class="ltr-inline">${escapeHtml(q.label.combining_forms)}</span>` : ''}</div>
          <div class="row-wrap mt-16" style="justify-content:flex-end;">
            <button type="button" class="btn btn-primary" id="im-next">
              <span>${isLast ? 'عرض النتيجة النهائية' : 'السؤال التالي'}</span>
              ${icon('arrowLeft')}
            </button>
          </div>
        </div>
      ` : ''}
    `;

    side.querySelectorAll('[data-opt-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (q.answered) return;
        const chosenId = btn.dataset.optId;
        const opt = q.options.find((o) => o.id === chosenId);
        q.answered = true;
        q.chosenId = chosenId;
        q.isCorrect = Boolean(opt?.isCorrect);

        if (q.isCorrect) {
          session.correct += 1;
          store.recordAttempt(q.label.term_id, true);
        } else {
          session.wrong += 1;
          store.recordAttempt(q.label.term_id, false);
          session.mistakes.push({
            itemId: `${q.diagramId}_${q.label.number}`,
            term: `${q.label.term} (#${q.label.number})`,
            studentAnswer: opt?.label || '—',
            correctAnswer: q.label.term,
            meaningAr: q.label.meaning_ar,
            audioId: q.label.audio_id,
            meta: diag.title_ar,
            ltrAnswers: true,
          });
          store.recordMistake({
            testType: 'image-mcq',
            itemId: `${q.diagramId}_${q.label.number}`,
            term: q.label.term,
            question: `${diag.title_ar} — ما اسم الجزء رقم #${q.label.number}؟`,
            studentAnswer: opt?.label || '—',
            correctAnswer: q.label.term,
            meaningEn: q.label.meaning_en,
            meaningAr: q.label.meaning_ar,
            chapter: 'diagrams',
            pdfPage: diag.pdf_page,
            audioId: q.label.audio_id,
            diagramId: q.diagramId,
            diagramLabelNum: q.label.number,
            diagramTitleAr: diag.title_ar,
          });
        }
        saveState();
        renderQuestion();
      });
    });

    side.querySelector('#im-play-ans')?.addEventListener('click', (e) => {
      audioPlayer.play(q.label.audio_id, { button: e.currentTarget });
    });
    side.querySelector('#im-next')?.addEventListener('click', () => {
      session.index += 1;
      saveState();
      renderQuestion();
    });
  }

  function finishQuiz() {
    destroyViewer();
    session.completed = true;
    store.clearSession(TEST_KEY);
    store.addHistory({
      testType: 'image-mcq',
      testLabelAr: 'اختبار الصور والاختيار من متعدد',
      scopeLabelAr: session.scopeLabelAr,
      correct: session.correct,
      total: session.questions.length,
    });

    const wrongItems = session.mistakes
      .map((m) => session.questions.find((q) => `${q.diagramId}_${q.label.number}` === m.itemId))
      .filter(Boolean)
      .map((q) => ({ diagramId: q.diagramId, label: q.label }));
    const allItems = session.questions.map((q) => ({ diagramId: q.diagramId, label: q.label }));

    container.innerHTML = `<div class="view-enter listening-stage" id="im-summary"></div>`;
    renderQuizSummary(container.querySelector('#im-summary'), {
      title: 'ملخص اختبار الصور والاختيار من متعدد',
      total: session.questions.length,
      correct: session.correct,
      mistakes: session.mistakes,
      onRetryMistakes: () => startQuiz(wrongItems, 'إعادة الأخطاء'),
      onRestartAll: () => startQuiz(allItems, session.scopeLabelAr),
      onBackSetup: () => renderSetup(),
    });
  }

  function onKeyDown(e) {
    if (!session || session.completed || session.index >= session.questions.length) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const q = session.questions[session.index];
    const k = e.key.toLowerCase();
    if (k === 'r' && q.answered) {
      container.querySelector('#im-play-ans')?.click();
      return;
    }
    if (!q.answered) {
      const idx = ['1', '2', '3', '4'].indexOf(k) >= 0 ? ['1', '2', '3', '4'].indexOf(k) : ['a', 'b', 'c', 'd'].indexOf(k);
      if (idx >= 0) {
        container.querySelectorAll('[data-opt-id]')[idx]?.click();
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      const nextBtn = container.querySelector('#im-next');
      if (nextBtn) {
        e.preventDefault();
        nextBtn.click();
      }
    }
  }
  document.addEventListener('keydown', onKeyDown);

  renderSetup();
  return () => {
    document.removeEventListener('keydown', onKeyDown);
    destroyViewer();
    audioPlayer.stop();
  };
}
