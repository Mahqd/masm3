// Listening Test View (Section 8)
// Multi-chapter mixed random audio test, written term hidden before answer, 4 plausible options,
// unlimited replay, resume saved session, unified mistakes review, Retry Mistakes Only & Full Restart.

import { getData, CHAPTER_LABELS_AR } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { renderChapterSelector, getListeningPool } from '../components/chapterSelector.js';
import { renderVoicePicker } from '../components/voicePicker.js';
import { renderProgressHeader } from '../components/progressHeader.js';
import { renderQuizSummary } from '../components/quizSummary.js';
import { icon, soundBars } from '../icons.js';
import { shuffle } from '../utils/shuffle.js';
import { pickTermDistractors } from '../utils/distractors.js';
import { escapeHtml } from '../utils/arabicSearch.js';

const TEST_KEY = 'listening';

export function renderListeningTest(container) {
  const { terms } = getData();
  const fullTermPool = getListeningPool(['all']);
  let selector = null;
  let session = null;

  function saveState() {
    if (session && !session.completed) {
      store.saveSession(TEST_KEY, session);
    }
  }

  function startQuiz(items, scopeLabelAr) {
    const shuffled = shuffle(items);
    const questions = shuffled.map((item) => {
      const distractors = pickTermDistractors(item, fullTermPool, 3);
      const options = shuffle([
        { id: item.id, label: item.meaning_en, isCorrect: true },
        ...distractors,
      ]);
      return {
        item,
        options,
        answered: false,
        chosenId: null,
        isCorrect: false,
      };
    });

    session = {
      scopeLabelAr,
      questions,
      index: 0,
      correct: 0,
      wrong: 0,
      mistakes: [],
      completed: false,
    };
    saveState();
    renderActiveQuestion();
  }

  function renderSetup() {
    const saved = store.getSession(TEST_KEY);
    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
            <h1 class="page-title">اختبار الاستماع</h1>
            <p class="page-subtitle">استمع إلى المصطلح الطبي دون ظهور كتابته واختر المعنى الصحيح من 4 خيارات متقاربة.</p>
          </div>
        </div>

        ${saved && !saved.completed && saved.questions?.length ? `
          <div class="resume-banner">
            <div class="resume-banner-text">
              <strong>يوجد اختبار استماع غير مكتمل</strong>
              <span>أنجزت ${saved.index} من ${saved.questions.length} سؤال (${saved.scopeLabelAr || ''})</span>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary btn-sm" id="lt-resume">استكمال الاختبار</button>
              <button type="button" class="btn btn-ghost btn-sm" id="lt-discard">تجاهل</button>
            </div>
          </div>
        ` : ''}

        <div class="card stack-lg">
          <div id="lt-chapters"></div>
          <div>
            <div class="selector-title mb-12">اختر الصوت واللهجة</div>
            <div id="lt-voice"></div>
          </div>
          <div class="row-wrap" style="justify-content:flex-start;">
            <button type="button" class="btn btn-primary btn-lg" id="lt-start">
              ${icon('headphones')}
              <span>ابدأ اختبار الاستماع</span>
            </button>
          </div>
        </div>
      </div>
    `;

    selector = renderChapterSelector(container.querySelector('#lt-chapters'), {
      testKey: 'listening',
      includeAbbreviations: true,
      showCountPicker: true,
    });
    renderVoicePicker(container.querySelector('#lt-voice'));

    container.querySelector('#lt-resume')?.addEventListener('click', () => {
      session = saved;
      renderActiveQuestion();
    });
    container.querySelector('#lt-discard')?.addEventListener('click', () => {
      store.clearSession(TEST_KEY);
      renderSetup();
    });

    container.querySelector('#lt-start').addEventListener('click', () => {
      const st = selector.getState();
      const pool = shuffle(getListeningPool(st.chapters)).slice(0, st.targetCount);
      if (!pool.length) return;
      const scopeLabelAr = st.chapters.map((c) => CHAPTER_LABELS_AR[c] || c).join(' + ');
      startQuiz(pool, scopeLabelAr);
    });
  }

  function renderActiveQuestion() {
    if (!session || session.index >= session.questions.length) {
      finishQuiz();
      return;
    }

    const q = session.questions[session.index];
    const completed = session.questions.filter((x) => x.answered).length;
    const chLabel = (q.item.chapters || []).map((c) => CHAPTER_LABELS_AR[c] || c).join(' • ');

    container.innerHTML = `
      <div class="view-enter listening-stage">
        <div class="page-header">
          <div class="page-title-wrap">
            <button type="button" class="back-link" id="lt-exit">${icon('arrowRight')}<span>إعدادات الاختبار</span></button>
            <h1 class="page-title">اختبار الاستماع</h1>
          </div>
          <span class="badge">${escapeHtml(session.scopeLabelAr)}</span>
        </div>

        <div id="lt-progress"></div>

        <div class="listen-card">
          <div class="listen-meta">
            <span class="badge badge-teal">السؤال ${session.index + 1} من ${session.questions.length}</span>
            <span class="badge">${escapeHtml(chLabel)}</span>
            ${q.item.pdf_page ? `<span class="badge mono-num">PDF ص ${q.item.pdf_page}</span>` : ''}
          </div>

          <p class="listen-prompt">اضغط على الزر للاستماع إلى المصطلح الطبي، ثم اختر معناه الصحيح.</p>

          <div class="listen-controls">
            <button type="button" class="audio-btn audio-btn-hero" id="lt-play-btn" aria-label="استماع إلى المصطلح الطبي">
              ${soundBars()}
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="lt-replay-btn">
              ${icon('volume')}<span>إعادة الاستماع</span>
            </button>
          </div>

          <div id="lt-voice-inline" class="mt-16" style="max-width:620px;margin-inline:auto;"></div>
        </div>

        <div class="options-grid" id="lt-options">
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

        <div id="lt-feedback"></div>
      </div>
    `;

    renderProgressHeader(container.querySelector('#lt-progress'), {
      total: session.questions.length,
      completed,
      correct: session.correct,
      wrong: session.wrong,
    });
    renderVoicePicker(container.querySelector('#lt-voice-inline'), {
      onChange: () => {
        audioPlayer.play(q.item.audio_id, { button: container.querySelector('#lt-play-btn') });
      },
    });

    const playBtn = container.querySelector('#lt-play-btn');
    const triggerPlay = () => audioPlayer.play(q.item.audio_id, { button: playBtn });
    playBtn.addEventListener('click', triggerPlay);
    container.querySelector('#lt-replay-btn').addEventListener('click', triggerPlay);
    container.querySelector('#lt-exit').addEventListener('click', () => {
      saveState();
      audioPlayer.stop();
      renderSetup();
    });

    if (!q.answered) {
      // Auto-play audio cleanly when question opens (browser policy may block initial load before click, gracefully ignored)
      triggerPlay();
    } else {
      drawFeedback(q);
    }

    container.querySelectorAll('[data-opt-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (q.answered) return;
        const chosenId = btn.dataset.optId;
        const opt = q.options.find((o) => o.id === chosenId);
        q.answered = true;
        q.chosenId = chosenId;
        q.isCorrect = Boolean(opt?.isCorrect);

        if (q.isCorrect) {
          session.correct += 1;
          store.recordAttempt(q.item.id, true);
        } else {
          session.wrong += 1;
          store.recordAttempt(q.item.id, false);
          const m = {
            itemId: q.item.id,
            term: q.item.term,
            studentAnswer: opt?.label || '—',
            correctAnswer: q.item.meaning_en,
            meaningAr: q.item.meaning_ar,
            audioId: q.item.audio_id,
            meta: chLabel,
            ltrAnswers: true,
          };
          session.mistakes.push(m);
          store.recordMistake({
            testType: 'listening',
            itemId: q.item.id,
            term: q.item.term,
            question: 'اختبار الاستماع — اختر معنى المصطلح المسموع',
            studentAnswer: opt?.label || '—',
            correctAnswer: q.item.meaning_en,
            meaningEn: q.item.meaning_en,
            meaningAr: q.item.meaning_ar,
            chapter: q.item.chapters?.[0] || '',
            pdfPage: q.item.pdf_page || '',
            audioId: q.item.audio_id,
          });
        }
        saveState();
        renderActiveQuestion();
      });
    });
  }

  function drawFeedback(q) {
    const box = container.querySelector('#lt-feedback');
    const isLast = session.index === session.questions.length - 1;
    box.innerHTML = `
      <div class="feedback-box ${q.isCorrect ? 'correct' : 'wrong'}">
        <div class="feedback-head">
          <span class="feedback-status">${q.isCorrect ? 'إجابة صحيحة!' : 'إجابة غير صحيحة'}</span>
          <button type="button" class="audio-btn btn-sm" id="lt-fb-play">
            ${soundBars()}<span>استمع للمصطلح مرة أخرى</span>
          </button>
        </div>
        <div class="ltr" style="font-size:1.3rem;font-weight:700;color:var(--navy);text-align:left;">
          ${escapeHtml(q.item.term)}
        </div>
        ${q.item.pronunciation_guide ? `<div class="term-pron ltr" style="text-align:left;">${escapeHtml(q.item.pronunciation_guide)}</div>` : ''}
        ${q.item.components ? `<div class="term-components ltr mt-12" style="text-align:left;">${escapeHtml(q.item.components)}</div>` : ''}
        <div class="ltr mt-12" style="text-align:left;font-weight:600;">${escapeHtml(q.item.meaning_en)}</div>
        <div class="text-muted mt-12" style="margin-top:4px;">${escapeHtml(q.item.meaning_ar)}</div>
        <div class="row-wrap mt-16" style="justify-content:flex-end;">
          <button type="button" class="btn btn-primary" id="lt-next">
            <span>${isLast ? 'عرض النتيجة النهائية' : 'السؤال التالي'}</span>
            ${icon('arrowLeft')}
          </button>
        </div>
      </div>
    `;
    box.querySelector('#lt-fb-play').addEventListener('click', (e) => {
      audioPlayer.play(q.item.audio_id, { button: e.currentTarget });
    });
    box.querySelector('#lt-next').addEventListener('click', () => {
      session.index += 1;
      saveState();
      renderActiveQuestion();
    });
  }

  function finishQuiz() {
    session.completed = true;
    store.clearSession(TEST_KEY);
    store.addHistory({
      testType: 'listening',
      testLabelAr: 'اختبار الاستماع',
      scopeLabelAr: session.scopeLabelAr,
      correct: session.correct,
      total: session.questions.length,
    });

    const wrongItems = session.mistakes.map((m) => session.questions.find((q) => q.item.id === m.itemId)?.item).filter(Boolean);
    const originalItems = session.questions.map((q) => q.item);

    container.innerHTML = `<div class="view-enter listening-stage" id="lt-summary"></div>`;
    renderQuizSummary(container.querySelector('#lt-summary'), {
      title: 'ملخص اختبار الاستماع',
      total: session.questions.length,
      correct: session.correct,
      mistakes: session.mistakes,
      onRetryMistakes: () => startQuiz(wrongItems, 'إعادة الأخطاء'),
      onRestartAll: () => startQuiz(originalItems, session.scopeLabelAr),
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
    if (k === 'r') {
      const btn = container.querySelector('#lt-fb-play') || container.querySelector('#lt-play-btn');
      btn?.click();
      return;
    }
    if (!q.answered) {
      const idx = ['1', '2', '3', '4'].indexOf(k) >= 0 ? ['1', '2', '3', '4'].indexOf(k) : ['a', 'b', 'c', 'd'].indexOf(k);
      if (idx >= 0) {
        const btns = container.querySelectorAll('[data-opt-id]');
        btns[idx]?.click();
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      const nextBtn = container.querySelector('#lt-next');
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
    audioPlayer.stop();
  };
}
