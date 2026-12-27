// Anatomical Labeling Test (Section 11)
// Displays English anatomical term; student clicks/taps exact location on diagram.
// Works seamlessly at any zoom, pan, pinch, orientation, or mobile viewport via CTM inverse!

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { renderDiagramSelector } from '../components/chapterSelector.js';
import { createDiagramViewer } from '../components/diagramViewer.js';
import { renderProgressHeader } from '../components/progressHeader.js';
import { renderQuizSummary } from '../components/quizSummary.js';
import { icon, soundBars } from '../icons.js';
import { shuffle } from '../utils/shuffle.js';
import { escapeHtml } from '../utils/arabicSearch.js';

const TEST_KEY = 'labeling';

export function renderLabelingTest(container) {
  const { diagramsById } = getData();
  let selector = null;
  let viewer = null;
  let currentDiagId = null;
  let session = null;

  function destroyViewer() {
    if (viewer) { viewer.destroy(); viewer = null; currentDiagId = null; }
  }

  function saveState() {
    if (session && !session.completed) store.saveSession(TEST_KEY, session);
  }

  function startQuiz(items, scopeLabelAr) {
    session = {
      scopeLabelAr,
      questions: shuffle(items).map(({ diagramId, label }) => ({
        diagramId,
        label,
        answered: false,
        isCorrect: false,
        clickPt: null,
      })),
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
            <h1 class="page-title">اختبار تحديد الأجزاء</h1>
            <p class="page-subtitle">اضغط مباشرة على موقع التركيب التشريحي المطلوب فوق الرسم (متوافق مع التكبير والتحريك واللمس).</p>
          </div>
        </div>

        ${saved && !saved.completed && saved.questions?.length ? `
          <div class="resume-banner">
            <div class="resume-banner-text">
              <strong>يوجد اختبار تحديد أجزاء غير مكتمل</strong>
              <span>أنجزت ${saved.index} من ${saved.questions.length} جزء</span>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary btn-sm" id="lb-resume">استكمال الاختبار</button>
              <button type="button" class="btn btn-ghost btn-sm" id="lb-discard">تجاهل</button>
            </div>
          </div>
        ` : ''}

        <div class="card stack-lg">
          <div id="lb-selector"></div>
          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-lg" id="lb-start">
              ${icon('target')}
              <span>ابدأ اختبار تحديد الأجزاء</span>
            </button>
          </div>
        </div>
      </div>
    `;

    selector = renderDiagramSelector(container.querySelector('#lb-selector'), {
      testKey: 'labeling',
      showCountPicker: true,
    });

    container.querySelector('#lb-resume')?.addEventListener('click', () => {
      session = saved;
      renderQuestion();
    });
    container.querySelector('#lb-discard')?.addEventListener('click', () => {
      store.clearSession(TEST_KEY);
      renderSetup();
    });
    container.querySelector('#lb-start').addEventListener('click', () => {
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
    const isLast = session.index === session.questions.length - 1;

    const needsMount = !viewer || currentDiagId !== q.diagramId;
    if (needsMount) {
      destroyViewer();
      container.innerHTML = `
        <div class="view-enter">
          <div class="page-header">
            <div class="page-title-wrap">
              <button type="button" class="back-link" id="lb-exit">${icon('arrowRight')}<span>اختيار الأجهزة</span></button>
              <h1 class="page-title">اختبار تحديد الأجزاء</h1>
            </div>
            <span class="badge badge-teal">${escapeHtml(diag.title_ar)} — PDF ص ${diag.pdf_page}</span>
          </div>
          <div id="lb-progress"></div>
          <div class="split-workspace">
            <div id="lb-dv"></div>
            <div class="target-prompt-card" id="lb-side"></div>
          </div>
        </div>
      `;
      container.querySelector('#lb-exit').addEventListener('click', () => {
        saveState();
        renderSetup();
      });

      viewer = createDiagramViewer(container.querySelector('#lb-dv'), {
        diagram: diag,
        mode: 'labeling',
        imageType: 'quiz',
        hintText: 'كبّر الرسم وحرّكه كما تشاء، ثم اضغط مباشرة على موضع التركيب المطلوب.',
        onLabelingClick: ({ x, y }) => {
          const curQ = session.questions[session.index];
          if (!curQ || curQ.answered) return;
          const res = viewer.evaluateHit(x, y, curQ.label);
          curQ.answered = true;
          curQ.isCorrect = res.isCorrect;
          curQ.clickPt = { x: Math.round(x), y: Math.round(y) };

          if (curQ.isCorrect) {
            session.correct += 1;
            store.recordAttempt(curQ.label.term_id, true);
          } else {
            session.wrong += 1;
            store.recordAttempt(curQ.label.term_id, false);
            session.mistakes.push({
              itemId: `${curQ.diagramId}_${curQ.label.number}`,
              term: curQ.label.term,
              studentAnswer: 'تحديد موقع خاطئ',
              correctAnswer: `${curQ.label.term} (#${curQ.label.number})`,
              meaningAr: curQ.label.meaning_ar,
              audioId: curQ.label.audio_id,
              meta: diagramsById.get(curQ.diagramId)?.title_ar || '',
              ltrAnswers: false,
            });
            store.recordMistake({
              testType: 'labeling',
              itemId: `${curQ.diagramId}_${curQ.label.number}`,
              term: curQ.label.term,
              question: `${diagramsById.get(curQ.diagramId)?.title_ar || ''} — حدّد موقع ${curQ.label.term}`,
              studentAnswer: 'موضع غير صحيح',
              correctAnswer: `الموقع #${curQ.label.number}: ${curQ.label.term}`,
              meaningEn: curQ.label.meaning_en,
              meaningAr: curQ.label.meaning_ar,
              chapter: 'diagrams',
              pdfPage: diagramsById.get(curQ.diagramId)?.pdf_page || '',
              audioId: curQ.label.audio_id,
              diagramId: curQ.diagramId,
              diagramLabelNum: curQ.label.number,
              diagramTitleAr: diagramsById.get(curQ.diagramId)?.title_ar || '',
            });
          }
          saveState();
          renderQuestion();
        },
      });
      currentDiagId = q.diagramId;
    }

    viewer.setLabelingOverlay(
      q.answered
        ? {
            targetNum: q.label.number,
            wrongPt: q.isCorrect ? null : q.clickPt,
            isCorrect: q.isCorrect,
          }
        : null
    );

    renderProgressHeader(container.querySelector('#lb-progress'), {
      total: session.questions.length,
      completed,
      correct: session.correct,
      wrong: session.wrong,
    });

    const side = container.querySelector('#lb-side');
    side.innerHTML = `
      <span class="badge badge-teal mb-12">السؤال ${session.index + 1} من ${session.questions.length}</span>
      <p class="text-muted text-sm">اضغط على الموقع الصحيح لهذا التركيب التشريحي فوق الرسم:</p>
      <div class="row-wrap mt-12" style="justify-content:space-between;padding:14px 16px;border-radius:var(--radius-sm);background:var(--surface-alt);border:1px solid var(--border);">
        <div class="ltr" style="font-size:1.45rem;font-weight:700;color:var(--navy);text-align:left;">
          ${escapeHtml(q.label.term)}
        </div>
        <button type="button" class="audio-btn audio-btn-icon-only" id="lb-play-term" aria-label="استماع إلى ${escapeHtml(q.label.term)}">
          ${soundBars()}
        </button>
      </div>

      ${!q.answered ? `
        <p class="text-sm text-muted mt-16">ملاحظة: يمكنك التكبير والتحريك بحرية؛ لن يُحتسب السحب كإجابة.</p>
      ` : `
        <div class="feedback-box ${q.isCorrect ? 'correct' : 'wrong'}">
          <div class="feedback-head">
            <span class="feedback-status">${q.isCorrect ? 'ممتاز! موقع صحيح.' : 'الموقع غير صحيح — تم توضيح الموقع الصحيح بالأخضر.'}</span>
          </div>
          <div class="text-sm text-muted">${escapeHtml(q.label.meaning_ar)} ${q.label.combining_forms ? `• <span class="ltr-inline">${escapeHtml(q.label.combining_forms)}</span>` : ''}</div>
          <div class="row-wrap mt-16" style="justify-content:flex-end;">
            <button type="button" class="btn btn-primary" id="lb-next">
              <span>${isLast ? 'عرض النتيجة النهائية' : 'التركيب التالي'}</span>
              ${icon('arrowLeft')}
            </button>
          </div>
        </div>
      `}
    `;

    side.querySelector('#lb-play-term').addEventListener('click', (e) => {
      audioPlayer.play(q.label.audio_id, { button: e.currentTarget });
    });
    side.querySelector('#lb-next')?.addEventListener('click', () => {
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
      testType: 'labeling',
      testLabelAr: 'اختبار تحديد الأجزاء',
      scopeLabelAr: session.scopeLabelAr,
      correct: session.correct,
      total: session.questions.length,
    });

    const wrongItems = session.mistakes
      .map((m) => session.questions.find((q) => `${q.diagramId}_${q.label.number}` === m.itemId))
      .filter(Boolean)
      .map((q) => ({ diagramId: q.diagramId, label: q.label }));
    const allItems = session.questions.map((q) => ({ diagramId: q.diagramId, label: q.label }));

    container.innerHTML = `<div class="view-enter listening-stage" id="lb-summary"></div>`;
    renderQuizSummary(container.querySelector('#lb-summary'), {
      title: 'ملخص اختبار تحديد الأجزاء',
      total: session.questions.length,
      correct: session.correct,
      mistakes: session.mistakes,
      onRetryMistakes: () => startQuiz(wrongItems, 'إعادة الأخطاء'),
      onRestartAll: () => startQuiz(allItems, session.scopeLabelAr),
      onBackSetup: () => renderSetup(),
    });
  }

  renderSetup();
  return () => { destroyViewer(); audioPlayer.stop(); };
}
