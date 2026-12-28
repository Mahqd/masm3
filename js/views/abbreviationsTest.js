// Medical Abbreviations Reference & 6-Mode Test Suite (Section 12)
// Exact 75 textbook items (PDF pp. 334-341), preserving capitalization, grouping variants,
// and respecting multi-meaning items (CCU, CP, ER, IM) so valid meanings never become wrong options.
// Modes: A (Abbr->Full MCQ), B (Full->Abbr MCQ), C (Writing Full), D (Reverse Writing Abbr),
//        E (Listening Full->Abbr), F (Mixed).

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { renderVoicePicker } from '../components/voicePicker.js';
import { renderProgressHeader } from '../components/progressHeader.js';
import { renderQuizSummary } from '../components/quizSummary.js';
import { icon, soundBars } from '../icons.js';
import { shuffle } from '../utils/shuffle.js';
import { matchesSearch, escapeHtml } from '../utils/arabicSearch.js';
import { gradeAbbreviationFullTerm, gradeAbbreviationCode } from '../utils/grading.js';
import {
  pickAbbrFullTermDistractors,
  pickAbbrCodeDistractors,
  formatAbbrFullDisplay,
} from '../utils/distractors.js';

const TEST_KEY = 'abbreviations';

const MODES = [
  { id: 'A', letter: 'A', title: 'اختصار ← المصطلح الكامل', desc: 'اختيار من متعدد (يُظهر جميع المعاني المعتمدة للاختصارات المتعددة).' },
  { id: 'B', letter: 'B', title: 'المصطلح الكامل ← اختصار', desc: 'يظهر المصطلح الطبي الكامل وتختار الاختصار الصحيح.' },
  { id: 'C', letter: 'C', title: 'اختبار الكتابة', desc: 'يظهر الاختصار وتكتب المصطلح الكامل بالإنجليزية.' },
  { id: 'D', letter: 'D', title: 'اختبار الكتابة العكسي', desc: 'يظهر المصطلح الكامل وتكتب الاختصار (يقبل الصيغ المعتمدة).' },
  { id: 'E', letter: 'E', title: 'اختبار الاستماع', desc: 'استمع للمصطلح الطبي الكامل دون ظهوره واختر الاختصار الصحيح.' },
  { id: 'F', letter: 'F', title: 'اختبار مختلط (A–E)', desc: 'جولة عشوائية تجمع الأنماط الخمسة السابقة معًا.' },
];

export function renderAbbreviationsTest(container) {
  const { abbreviations } = getData();
  let session = null;
  let refQuery = '';
  let countMode = store.getLastSelection('abbreviations')?.mode || 'all';
  let customCount = store.getLastSelection('abbreviations')?.customCount || 20;

  function saveState() {
    if (session && !session.completed) store.saveSession(TEST_KEY, session);
  }

  function buildQuestion(abbr, modeId) {
    const actualMode = modeId === 'F' ? ['A', 'B', 'C', 'D', 'E'][Math.floor(Math.random() * 5)] : modeId;
    let options = null;
    if (actualMode === 'A') {
      const dist = pickAbbrFullTermDistractors(abbr, abbreviations, 3);
      options = shuffle([{ id: abbr.id, label: formatAbbrFullDisplay(abbr), isCorrect: true }, ...dist]);
    } else if (actualMode === 'B' || actualMode === 'E') {
      const dist = pickAbbrCodeDistractors(abbr, abbreviations, 3);
      options = shuffle([{ id: abbr.id, label: abbr.abbr, isCorrect: true }, ...dist]);
    }
    return {
      abbr,
      mode: actualMode,
      options,
      answered: false,
      chosenId: null,
      typedAnswer: '',
      isCorrect: false,
    };
  }

  function startQuiz(modeId, poolItems = null) {
    const basePool = poolItems || shuffle(abbreviations).slice(0, countMode === 'custom' ? Math.min(customCount, abbreviations.length) : abbreviations.length);
    const modeInfo = MODES.find((m) => m.id === modeId) || MODES[0];
    session = {
      modeId,
      modeTitle: `${modeInfo.letter} — ${modeInfo.title}`,
      questions: shuffle(basePool).map((a) => buildQuestion(a, modeId)),
      index: 0,
      correct: 0,
      wrong: 0,
      mistakes: [],
      completed: false,
    };
    saveState();
    renderActive();
  }

  function renderHub() {
    const saved = store.getSession(TEST_KEY);
    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
            <h1 class="page-title">الاختصارات الطبية (75 اختصارًا)</h1>
            <p class="page-subtitle">صفحات الكتاب PDF 334–341 مع النطق للاختصار والمصطلح الكامل و6 أنماط اختبار متكاملة.</p>
          </div>
        </div>

        ${saved && !saved.completed && saved.questions?.length ? `
          <div class="resume-banner">
            <div class="resume-banner-text">
              <strong>يوجد اختبار اختصارات غير مكتمل</strong>
              <span>${escapeHtml(saved.modeTitle)} — أنجزت ${saved.index} من ${saved.questions.length}</span>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary btn-sm" id="ab-resume">استكمال</button>
              <button type="button" class="btn btn-ghost btn-sm" id="ab-discard">تجاهل</button>
            </div>
          </div>
        ` : ''}

        <section class="card mb-16 stack-md">
          <div class="selector-header" style="margin-bottom:0;">
            <span class="selector-title">إعدادات جولة الاختبار والصوت</span>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="pill-choice ${countMode === 'all' ? 'selected' : ''}" data-ab-cmode="all">الكل (75)</button>
              <button type="button" class="pill-choice ${countMode === 'custom' ? 'selected' : ''}" data-ab-cmode="custom">تحديد عدد</button>
              ${countMode === 'custom' ? `
                <input type="number" class="custom-count-input" id="ab-custom-n" min="1" max="75" value="${Math.min(75, Math.max(1, customCount))}" aria-label="عدد الاختصارات" />
              ` : ''}
            </div>
          </div>
          <div id="ab-voice-hub"></div>
        </section>

        <h2 class="section-heading">اختر نوع الاختبار</h2>
        <div class="abbr-modes-grid">
          ${MODES.map((m) => `
            <button type="button" class="mode-card" data-start-mode="${m.id}">
              <span class="mode-letter">${m.letter}</span>
              <h3>${m.title}</h3>
              <p>${m.desc}</p>
            </button>
          `).join('')}
        </div>

        <section class="card">
          <div class="selector-header">
            <span class="selector-title">مرجع الاختصارات الـ75</span>
            <span class="badge badge-teal mono-num" id="ab-ref-count">75</span>
          </div>
          <div class="search-wrap mb-16" style="max-width:440px;">
            ${icon('search')}
            <input type="search" id="ab-ref-search" class="input" placeholder="ابحث بالاختصار أو المعنى بالإنجليزية أو العربية..." value="${escapeHtml(refQuery)}" />
          </div>
          <div class="terms-grid" id="ab-ref-grid"></div>
        </section>
      </div>
    `;

    renderVoicePicker(container.querySelector('#ab-voice-hub'));

    container.querySelector('#ab-resume')?.addEventListener('click', () => {
      session = saved;
      renderActive();
    });
    container.querySelector('#ab-discard')?.addEventListener('click', () => {
      store.clearSession(TEST_KEY);
      renderHub();
    });
    container.querySelectorAll('[data-ab-cmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        countMode = btn.dataset.abCmode;
        store.setLastSelection('abbreviations', { mode: countMode, customCount });
        renderHub();
      });
    });
    container.querySelector('#ab-custom-n')?.addEventListener('change', (e) => {
      customCount = Math.max(1, Math.min(75, parseInt(e.target.value, 10) || 20));
      e.target.value = String(customCount);
      store.setLastSelection('abbreviations', { mode: countMode, customCount });
    });
    container.querySelectorAll('[data-start-mode]').forEach((btn) => {
      btn.addEventListener('click', () => startQuiz(btn.dataset.startMode));
    });

    function drawRef() {
      const list = abbreviations.filter((a) =>
        matchesSearch([a.abbr, ...a.variants, ...a.full_terms, a.meaning_ar], refQuery)
      );
      container.querySelector('#ab-ref-count').textContent = `${list.length} من 75`;
      const grid = container.querySelector('#ab-ref-grid');
      grid.innerHTML = list.map((a) => `
        <article class="term-card" style="padding:14px 16px;">
          <div class="term-card-top">
            <div>
              <div class="term-word ltr" style="text-align:left;">${escapeHtml(a.abbr)}</div>
              <div class="term-badges mt-12" style="margin-top:6px;">
                <span class="badge mono-num">#${String(a.num).padStart(2, '0')} • PDF ص ${a.pdf_page}</span>
                ${a.multi_meaning ? `<span class="badge badge-amber">متعدد المعاني</span>` : ''}
                ${a.variants.length > 1 ? `<span class="badge badge-teal">صيغ بديلة</span>` : ''}
              </div>
            </div>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="audio-btn btn-sm" data-play="${a.audio_abbr_id}" aria-label="نطق الاختصار ${escapeHtml(a.abbr)}">
                ${soundBars()}<span>اختصار</span>
              </button>
              <button type="button" class="audio-btn btn-sm" data-play="${a.audio_full_id}" aria-label="نطق المصطلح الكامل">
                ${soundBars()}<span>كامل</span>
              </button>
            </div>
          </div>
          <div class="term-meaning-en ltr" style="text-align:left;">${escapeHtml(a.full_terms.join(' / '))}</div>
          <div class="term-meaning-ar">${escapeHtml(a.meaning_ar)}</div>
        </article>
      `).join('');

      grid.querySelectorAll('[data-play]').forEach((btn) => {
        btn.addEventListener('click', () => audioPlayer.play(btn.dataset.play, { button: btn }));
      });
    }

    container.querySelector('#ab-ref-search').addEventListener('input', (e) => {
      refQuery = e.target.value;
      drawRef();
    });
    drawRef();
  }

  function recordResult(q, isCorrect, studentAnswerStr) {
    q.answered = true;
    q.isCorrect = isCorrect;
    const correctDisplay = q.mode === 'B' || q.mode === 'D' || q.mode === 'E'
      ? q.abbr.abbr
      : formatAbbrFullDisplay(q.abbr);

    if (isCorrect) {
      session.correct += 1;
      store.recordAttempt(q.abbr.id, true);
    } else {
      session.wrong += 1;
      store.recordAttempt(q.abbr.id, false);
      session.mistakes.push({
        itemId: q.abbr.id,
        term: `${q.abbr.abbr} — ${formatAbbrFullDisplay(q.abbr)}`,
        studentAnswer: studentAnswerStr || '—',
        correctAnswer: correctDisplay,
        meaningAr: q.abbr.meaning_ar,
        audioId: q.abbr.audio_full_id,
        meta: `نمط ${q.mode} • PDF ص ${q.abbr.pdf_page}`,
        ltrAnswers: true,
      });
      store.recordMistake({
        testType: 'abbreviations',
        itemId: q.abbr.id,
        term: q.abbr.abbr,
        question: `اختبار الاختصارات (${q.mode})`,
        studentAnswer: studentAnswerStr || '—',
        correctAnswer: `${q.abbr.abbr}: ${formatAbbrFullDisplay(q.abbr)}`,
        meaningEn: formatAbbrFullDisplay(q.abbr),
        meaningAr: q.abbr.meaning_ar,
        chapter: 'abbreviations',
        pdfPage: q.abbr.pdf_page,
        audioId: q.abbr.audio_full_id,
      });
    }
    saveState();
    renderActive();
  }

  function renderActive() {
    if (!session || session.index >= session.questions.length) {
      finishQuiz();
      return;
    }

    const q = session.questions[session.index];
    const completed = session.questions.filter((x) => x.answered).length;
    const isLast = session.index === session.questions.length - 1;

    let promptHtml = '';
    if (q.mode === 'A') {
      promptHtml = `
        <p class="listen-prompt">اختر المصطلح الطبي الكامل الصحيح لهذا الاختصار:</p>
        <div class="abbr-big">${escapeHtml(q.abbr.abbr)}</div>
        ${q.abbr.multi_meaning ? `<span class="badge badge-amber mt-12">هذا الاختصار يحمل أكثر من معنى معتمد</span>` : ''}
      `;
    } else if (q.mode === 'B') {
      promptHtml = `
        <p class="listen-prompt">اختر الاختصار الطبي الصحيح لهذا المصطلح:</p>
        <div class="ltr" style="font-size:1.35rem;font-weight:700;color:var(--navy);text-align:center;">${escapeHtml(formatAbbrFullDisplay(q.abbr))}</div>
      `;
    } else if (q.mode === 'C') {
      promptHtml = `
        <p class="listen-prompt">اكتب المصطلح الطبي الكامل بالإنجليزية:</p>
        <div class="abbr-big">${escapeHtml(q.abbr.abbr)}</div>
        ${q.abbr.multi_meaning ? `<p class="text-sm text-muted mt-12">يُقبل أي معنى معتمد في الكتاب أو جميع المعاني معًا.</p>` : ''}
      `;
    } else if (q.mode === 'D') {
      promptHtml = `
        <p class="listen-prompt">اكتب الاختصار الطبي المناسب:</p>
        <div class="ltr" style="font-size:1.35rem;font-weight:700;color:var(--navy);text-align:center;">${escapeHtml(formatAbbrFullDisplay(q.abbr))}</div>
      `;
    } else if (q.mode === 'E') {
      promptHtml = `
        <p class="listen-prompt">استمع إلى المصطلح الطبي الكامل، ثم اختر الاختصار الصحيح:</p>
        <div class="listen-controls mt-12">
          <button type="button" class="audio-btn audio-btn-hero" id="ab-play-q" aria-label="استماع إلى المصطلح الكامل">${soundBars()}</button>
          <button type="button" class="btn btn-ghost btn-sm" id="ab-replay-q">${icon('volume')}<span>إعادة الاستماع</span></button>
        </div>
      `;
    }

    const isMcq = q.mode === 'A' || q.mode === 'B' || q.mode === 'E';

    container.innerHTML = `
      <div class="view-enter listening-stage">
        <div class="page-header">
          <div class="page-title-wrap">
            <button type="button" class="back-link" id="ab-exit">${icon('arrowRight')}<span>العودة للاختصارات</span></button>
            <h1 class="page-title">${escapeHtml(session.modeTitle)}</h1>
          </div>
          <span class="badge badge-teal">نمط ${q.mode}</span>
        </div>

        <div id="ab-progress"></div>

        <div class="listen-card">
          <div class="listen-meta">
            <span class="badge badge-teal">السؤال ${session.index + 1} من ${session.questions.length}</span>
            <span class="badge mono-num">PDF ص ${q.abbr.pdf_page}</span>
          </div>
          ${promptHtml}
        </div>

        ${isMcq ? `
          <div class="options-grid ${q.mode === 'B' || q.mode === 'E' ? 'two-col' : ''}">
            ${q.options.map((opt, i) => {
              const letter = String.fromCharCode(65 + i);
              let cls = 'option-btn ltr-opt';
              if (q.answered) {
                if (opt.isCorrect) cls += ' is-correct';
                else if (opt.id === q.chosenId) cls += ' is-wrong';
              }
              return `
                <button type="button" class="${cls}" data-ab-opt="${escapeHtml(opt.id)}" ${q.answered ? 'disabled' : ''}>
                  <span class="option-key">${letter}</span>
                  <span class="option-text">${escapeHtml(opt.label)}</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : `
          <form class="card stack-md" id="ab-write-form">
            <input type="text"
              class="writing-input"
              id="ab-write-inp"
              style="height:50px;font-size:1.05rem;"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="${q.mode === 'C' ? 'Type full medical term...' : 'Type abbreviation...'}"
              value="${escapeHtml(q.typedAnswer)}"
              ${q.answered ? 'disabled readonly' : ''}
            />
            ${!q.answered ? `
              <div class="row-wrap" style="justify-content:flex-end;">
                <button type="submit" class="btn btn-primary">${icon('check')}<span>تحقق من الإجابة</span></button>
              </div>
            ` : ''}
          </form>
        `}

        ${q.answered ? `
          <div class="feedback-box ${q.isCorrect ? 'correct' : 'wrong'}">
            <div class="feedback-head">
              <span class="feedback-status">${q.isCorrect ? 'إجابة صحيحة!' : 'إجابة غير صحيحة'}</span>
              <div class="row-wrap" style="gap:6px;">
                <button type="button" class="audio-btn btn-sm" data-play="${q.abbr.audio_abbr_id}">${soundBars()}<span>الاختصار</span></button>
                <button type="button" class="audio-btn btn-sm" data-play="${q.abbr.audio_full_id}">${soundBars()}<span>المصطلح الكامل</span></button>
              </div>
            </div>
            <div class="ltr" style="font-size:1.15rem;font-weight:700;color:var(--navy);text-align:left;">
              ${escapeHtml(q.abbr.abbr)} — ${escapeHtml(formatAbbrFullDisplay(q.abbr))}
            </div>
            <div class="text-sm text-muted" style="margin-top:4px;">${escapeHtml(q.abbr.meaning_ar)}</div>
            <div class="row-wrap mt-16" style="justify-content:flex-end;">
              <button type="button" class="btn btn-primary" id="ab-next">
                <span>${isLast ? 'عرض النتيجة النهائية' : 'السؤال التالي'}</span>
                ${icon('arrowLeft')}
              </button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    renderProgressHeader(container.querySelector('#ab-progress'), {
      total: session.questions.length,
      completed,
      correct: session.correct,
      wrong: session.wrong,
    });

    container.querySelector('#ab-exit').addEventListener('click', () => {
      saveState();
      audioPlayer.stop();
      renderHub();
    });

    const playQ = container.querySelector('#ab-play-q');
    if (playQ) {
      const trig = () => audioPlayer.play(q.abbr.audio_full_id, { button: playQ });
      playQ.addEventListener('click', trig);
      container.querySelector('#ab-replay-q')?.addEventListener('click', trig);
      if (!q.answered) trig();
    }

    container.querySelectorAll('[data-ab-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (q.answered) return;
        const opt = q.options.find((o) => o.id === btn.dataset.abOpt);
        q.chosenId = btn.dataset.abOpt;
        recordResult(q, Boolean(opt?.isCorrect), opt?.label || '—');
      });
    });

    const form = container.querySelector('#ab-write-form');
    if (form) {
      const inp = container.querySelector('#ab-write-inp');
      if (!q.answered) inp?.focus();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (q.answered) return;
        const val = inp.value;
        q.typedAnswer = val;
        const res = q.mode === 'C'
          ? gradeAbbreviationFullTerm(val, q.abbr)
          : gradeAbbreviationCode(val, q.abbr);
        recordResult(q, res.isCorrect, val.trim() || '(فارغ)');
      });
    }

    container.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', () => audioPlayer.play(btn.dataset.play, { button: btn }));
    });
    container.querySelector('#ab-next')?.addEventListener('click', () => {
      session.index += 1;
      saveState();
      renderActive();
    });
  }

  function finishQuiz() {
    session.completed = true;
    store.clearSession(TEST_KEY);
    store.addHistory({
      testType: 'abbreviations',
      testLabelAr: `الاختصارات (${session.modeTitle})`,
      scopeLabelAr: `${session.questions.length} اختصار`,
      correct: session.correct,
      total: session.questions.length,
    });

    const wrongAbbrs = session.mistakes
      .map((m) => abbreviations.find((a) => a.id === m.itemId))
      .filter(Boolean);
    const origAbbrs = session.questions.map((q) => q.abbr);

    container.innerHTML = `<div class="view-enter listening-stage" id="ab-summary"></div>`;
    renderQuizSummary(container.querySelector('#ab-summary'), {
      title: `ملخص ${session.modeTitle}`,
      total: session.questions.length,
      correct: session.correct,
      mistakes: session.mistakes,
      onRetryMistakes: () => startQuiz(session.modeId, wrongAbbrs),
      onRestartAll: () => startQuiz(session.modeId, origAbbrs),
      onBackSetup: () => renderHub(),
    });
  }

  function onKeyDown(e) {
    if (!session || session.completed || session.index >= session.questions.length) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const q = session.questions[session.index];
    const k = e.key.toLowerCase();
    if (k === 'r') {
      const btn = container.querySelector('#ab-play-q') || container.querySelector('.feedback-box [data-play]');
      btn?.click();
      return;
    }
    if (!q.answered && (q.mode === 'A' || q.mode === 'B' || q.mode === 'E')) {
      const idx = ['1', '2', '3', '4'].indexOf(k) >= 0 ? ['1', '2', '3', '4'].indexOf(k) : ['a', 'b', 'c', 'd'].indexOf(k);
      if (idx >= 0) {
        container.querySelectorAll('[data-ab-opt]')[idx]?.click();
      }
    } else if (q.answered && (e.key === 'Enter' || e.key === ' ')) {
      const nextBtn = container.querySelector('#ab-next');
      if (nextBtn) {
        e.preventDefault();
        nextBtn.click();
      }
    }
  }
  document.addEventListener('keydown', onKeyDown);

  renderHub();
  return () => {
    document.removeEventListener('keydown', onKeyDown);
    audioPlayer.stop();
  };
}
