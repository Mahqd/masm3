// Writing Test View (Section 10)
// CRITICAL REQUIREMENT:
//   - Independent English input per numbered label.
//   - Strict medical spelling (case-insensitive, space-normalized, accepts textbook variants ONLY).
//   - On "مراجعة الأخطاء" (Retry Mistakes): KEEP & LOCK all correct answers visible (green, disabled)
//     in their places and clear ONLY wrong/empty inputs until 100% mastered!
//   - Separate "إظهار الحل الصحيح" button and separate "إعادة الاختبار بالكامل" button.

import { getData, CHAPTER_LABELS_AR, CATEGORY_LABELS_AR } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { renderDiagramSelector, renderChapterSelector, getListeningPool } from '../components/chapterSelector.js';
import { renderVoicePicker } from '../components/voicePicker.js';
import { createDiagramViewer } from '../components/diagramViewer.js';
import { renderProgressHeader } from '../components/progressHeader.js';
import { renderQuizSummary } from '../components/quizSummary.js';
import { showToast, confirmDialog } from '../components/modal.js';
import { icon, soundBars } from '../icons.js';
import { gradeMedicalSpelling } from '../utils/grading.js';
import { shuffle } from '../utils/shuffle.js';
import { escapeHtml } from '../utils/arabicSearch.js';

const TEST_KEY = 'writing';
const DICT_TEST_KEY = 'writingTerms';

function getDictationPool(selectedChapters) {
  return getListeningPool(selectedChapters).filter((item) => {
    if (item.kind !== 'term') return false;
    if (item.category === 'plural_rule') return false;
    if ((item.term || '').startsWith('Word-Analysis Rule')) return false;
    return true;
  });
}

function buildAcceptedDictationForms(item) {
  const raw = String(item.term || '').trim();
  const out = new Set([raw]);
  // Allow clean unpunctuated word parts (e.g. hemato for hemat/o, sub for sub-, itis for -itis)
  if (item.category === 'combining_form' || item.category === 'prefix' || item.category === 'suffix' || item.category === 'word_root') {
    const stripped = raw.replace(/[/\-]/g, '').trim();
    if (stripped) out.add(stripped);
  }
  // Support parenthetical textbook variants like "disk (disc)", "frontal (coronal) plane", "Testis (Testicle)"
  const parenMatch = raw.match(/^(.*?)\s*\(([^)]+)\)\s*(.*)$/);
  if (parenMatch) {
    const before = parenMatch[1].trim();
    const inside = parenMatch[2].trim();
    const after = parenMatch[3].trim();
    const joinClean = (...parts) => parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    out.add(joinClean(before, after));
    if (after) {
      // e.g. "frontal (coronal) plane" -> "coronal plane"
      out.add(joinClean(inside, after));
    } else {
      // e.g. "Mammary papilla (nipple)" -> "nipple"
      out.add(inside);
    }
  }
  return Array.from(out).filter(Boolean);
}

export function renderWritingTest(container) {
  const { diagrams, diagramsById } = getData();
  const totalDiagLabels = diagrams.reduce((acc, d) => acc + (d.labels?.length || 0), 0);
  let setupTab = 'diagrams'; // 'diagrams' | 'terms'
  let selector = null;
  let termSelector = null;
  let viewer = null;
  let session = null;
  let termSession = null;
  // session shape: { diagramIds, activeDiagId, states: { [diagId]: { [num]: { value, status: 'idle'|'correct'|'wrong', locked, showSol } } }, graded, historyLogged }

  function destroyViewer() {
    if (viewer) { viewer.destroy(); viewer = null; }
  }

  function saveState() {
    if (session && !session.completed) store.saveSession(TEST_KEY, session);
  }

  function initSession(diagramIds) {
    const states = {};
    for (const did of diagramIds) {
      const diag = diagramsById.get(did);
      if (!diag) continue;
      states[did] = {};
      for (const lbl of diag.labels) {
        states[did][lbl.number] = { value: '', status: 'idle', locked: false, showSol: false };
      }
    }
    session = {
      diagramIds,
      activeDiagId: diagramIds[0],
      states,
      graded: false,
      completed: false,
      historyLogged: false,
    };
    saveState();
    renderWorkspace();
  }

  function startTermDictation(items, scopeLabelAr) {
    termSession = {
      scopeLabelAr,
      questions: shuffle(items).map((item) => ({
        item,
        typed: '',
        hintShown: false,
        answered: false,
        isCorrect: false,
      })),
      index: 0,
      correct: 0,
      wrong: 0,
      mistakes: [],
    };
    renderTermWorkspace();
  }

  function getTotals() {
    let total = 0, correct = 0, wrong = 0, filled = 0;
    for (const did of session.diagramIds) {
      const diag = diagramsById.get(did);
      for (const lbl of diag.labels) {
        total += 1;
        const st = session.states[did]?.[lbl.number];
        if (!st) continue;
        if (st.value.trim()) filled += 1;
        if (st.status === 'correct') correct += 1;
        else if (st.status === 'wrong') wrong += 1;
      }
    }
    return { total, correct, wrong, completed: correct + wrong, filled };
  }

  function renderSetup() {
    destroyViewer();
    const saved = store.getSession(TEST_KEY);
    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
            <h1 class="page-title">اختبار الكتابة والإملاء الطبي</h1>
            <p class="page-subtitle">تدرّب على كتابة الأجزاء التشريحية على الرسومات أو إملاء مصطلحات الفصول بالاستماع الدقيق.</p>
          </div>
        </div>

        <div class="mode-tabs-bar" role="tablist" aria-label="نمط اختبار الكتابة">
          <button type="button" class="mode-tab-btn ${setupTab === 'diagrams' ? 'active' : ''}" role="tab" aria-selected="${setupTab === 'diagrams'}" data-wr-mode="diagrams" id="wr-tab-diagrams">
            ${icon('image')}<span>كتابة الأجزاء التشريحية (${diagrams.length} رسومات — ${totalDiagLabels} جزءًا)</span>
          </button>
          <button type="button" class="mode-tab-btn ${setupTab === 'terms' ? 'active' : ''}" role="tab" aria-selected="${setupTab === 'terms'}" data-wr-mode="terms" id="wr-tab-terms">
            ${icon('headphones')}<span>إملاء وكتابة مصطلحات الفصول</span>
          </button>
        </div>

        ${setupTab === 'diagrams' ? `
          ${saved && !saved.completed && saved.diagramIds?.length ? `
            <div class="resume-banner">
              <div class="resume-banner-text">
                <strong>يوجد اختبار كتابة غير مكتمل</strong>
                <span>يمكنك متابعة الإجابات السابقة دون فقدان ما كتبته.</span>
              </div>
              <div class="row-wrap">
                <button type="button" class="btn btn-primary btn-sm" id="wr-resume">استكمال الاختبار</button>
                <button type="button" class="btn btn-ghost btn-sm" id="wr-discard">تجاهل</button>
              </div>
            </div>
          ` : ''}

          <div class="card stack-lg">
            <div id="wr-selector"></div>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary btn-lg" id="wr-start">
                ${icon('pen')}
                <span>ابدأ اختبار الكتابة</span>
              </button>
            </div>
          </div>
        ` : `
          <div class="card stack-lg">
            <div id="wr-terms-selector"></div>
            <div>
              <div class="selector-title mb-12">اختر الصوت واللهجة للإملاء</div>
              <div id="wr-terms-voice"></div>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary btn-lg" id="wr-terms-start">
                ${icon('pen')}
                <span>ابدأ إملاء المصطلحات</span>
              </button>
            </div>
          </div>
        `}
      </div>
    `;

    container.querySelectorAll('[data-wr-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setupTab = btn.dataset.wrMode;
        renderSetup();
      });
    });

    if (setupTab === 'diagrams') {
      selector = renderDiagramSelector(container.querySelector('#wr-selector'), {
        testKey: 'writing',
        showCountPicker: false,
      });

      container.querySelector('#wr-resume')?.addEventListener('click', () => {
        session = saved;
        renderWorkspace();
      });
      container.querySelector('#wr-discard')?.addEventListener('click', () => {
        store.clearSession(TEST_KEY);
        renderSetup();
      });
      container.querySelector('#wr-start').addEventListener('click', () => {
        const st = selector.getState();
        initSession(st.diagrams);
      });
    } else {
      termSelector = renderChapterSelector(container.querySelector('#wr-terms-selector'), {
        testKey: DICT_TEST_KEY,
        includeAbbreviations: false,
        showCountPicker: true,
        countFn: (chs) => getDictationPool(chs).length,
      });
      renderVoicePicker(container.querySelector('#wr-terms-voice'));
      container.querySelector('#wr-terms-start').addEventListener('click', () => {
        const st = termSelector.getState();
        const pool = shuffle(getDictationPool(st.chapters)).slice(0, st.targetCount);
        if (!pool.length) return;
        const scopeLabelAr = st.chapters.map((c) => CHAPTER_LABELS_AR[c] || c).join(' + ');
        startTermDictation(pool, scopeLabelAr);
      });
    }
  }

  function renderTermWorkspace() {
    destroyViewer();
    if (!termSession || termSession.index >= termSession.questions.length) {
      const s = termSession;
      if (!s) { renderSetup(); return; }
      store.addHistory({
        testType: 'writing',
        testLabelAr: 'إملاء وكتابة المصطلحات',
        scopeLabelAr: s.scopeLabelAr,
        correct: s.correct,
        total: s.questions.length,
      });
      const wrongItems = s.mistakes.map((m) => s.questions.find((q) => q.item.id === m.itemId)?.item).filter(Boolean);
      const origItems = s.questions.map((q) => q.item);
      container.innerHTML = `<div class="view-enter listening-stage" id="wr-terms-summary"></div>`;
      renderQuizSummary(container.querySelector('#wr-terms-summary'), {
        title: 'ملخص إملاء وكتابة المصطلحات',
        total: s.questions.length,
        correct: s.correct,
        mistakes: s.mistakes,
        onRetryMistakes: () => startTermDictation(wrongItems, 'إعادة الأخطاء'),
        onRestartAll: () => startTermDictation(origItems, s.scopeLabelAr),
        onBackSetup: () => renderSetup(),
      });
      return;
    }

    const q = termSession.questions[termSession.index];
    const completed = termSession.questions.filter((x) => x.answered).length;
    const isLast = termSession.index === termSession.questions.length - 1;
    const chLabel = (q.item.chapters || []).map((c) => CHAPTER_LABELS_AR[c] || c).join(' • ');
    const rawTermStr = String(q.item.term || '').trim();
    const cleanForHint = rawTermStr.replace(/[/\-]/g, '').trim();
    const letterLen = cleanForHint.replace(/\s+/g, '').length;
    const alnumIndices = [];
    for (let i = 0; i < rawTermStr.length; i += 1) {
      if (/[a-zA-Z0-9]/.test(rawTermStr[i])) alnumIndices.push(i);
    }
    const firstAlnumIdx = alnumIndices[0] ?? -1;
    const lastAlnumIdx = letterLen >= 6 ? (alnumIndices[alnumIndices.length - 1] ?? -1) : -1;
    const maskedPattern = rawTermStr.split('').map((ch, idx) => {
      if (/[a-zA-Z0-9]/.test(ch)) {
        return (idx === firstAlnumIdx || idx === lastAlnumIdx) ? ch : '_';
      }
      return ch;
    }).join('');
    const catLabelAr = CATEGORY_LABELS_AR[q.item.category] || q.item.category;

    container.innerHTML = `
      <div class="view-enter listening-stage">
        <div class="page-header">
          <div class="page-title-wrap">
            <button type="button" class="back-link" id="wr-term-exit">${icon('arrowRight')}<span>إعدادات الاختبار</span></button>
            <h1 class="page-title">إملاء وكتابة المصطلحات</h1>
          </div>
          <span class="badge">${escapeHtml(termSession.scopeLabelAr)}</span>
        </div>

        <div id="wr-term-progress"></div>

        <div class="listen-card stack-md">
          <div class="listen-meta" style="margin-bottom:0;">
            <span class="badge badge-teal">السؤال ${termSession.index + 1} من ${termSession.questions.length}</span>
            <span class="badge">${escapeHtml(chLabel)}</span>
            ${q.item.pdf_page ? `<span class="badge mono-num">PDF ص ${q.item.pdf_page}</span>` : ''}
          </div>

          <div class="dictation-meaning-ar">${escapeHtml(q.item.meaning_ar)}</div>
          <div class="dictation-meaning-en ltr">${escapeHtml(q.item.meaning_en)}</div>

          <div class="listen-controls" style="flex-direction:row;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="audio-btn" id="wr-term-play" aria-label="استماع للنطق الطبي">
              ${soundBars()}<span>استماع للنطق</span>
            </button>
            ${!q.answered ? `
              <button type="button" class="btn btn-secondary btn-sm" id="wr-term-hint">
                ${icon('eye')}<span>تلميح</span>
              </button>
            ` : ''}
          </div>

          ${q.hintShown ? `
            <div class="dictation-hint-box">
              <span>التصنيف: <strong>${escapeHtml(catLabelAr)}</strong></span>
              <span>النمط: <strong class="ltr-inline" style="letter-spacing:0.12em;">${escapeHtml(maskedPattern)}</strong></span>
              <span class="mono-num">عدد الأحرف: <strong>${letterLen}</strong></span>
            </div>
          ` : ''}
        </div>

        <form class="card stack-md" id="wr-term-form">
          <input type="text"
            class="writing-input"
            id="wr-term-input"
            dir="ltr"
            style="height:52px;font-size:1.1rem;"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            placeholder="Type the medical term..."
            value="${escapeHtml(q.typed)}"
            ${q.answered ? 'disabled readonly' : ''}
          />
          ${!q.answered ? `
            <div class="row-wrap" style="justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">${icon('check')}<span>تحقق من التهجئة</span></button>
            </div>
          ` : ''}
        </form>

        ${q.answered ? `
          <div class="feedback-box ${q.isCorrect ? 'correct' : 'wrong'} mt-16">
            <div class="feedback-head">
              <span class="feedback-status">${q.isCorrect ? 'تهجئة صحيحة!' : 'تهجئة غير صحيحة'}</span>
              <button type="button" class="audio-btn btn-sm" id="wr-term-fb-play">${soundBars()}<span>نطق المصطلح</span></button>
            </div>
            <div class="ltr" style="font-size:1.28rem;font-weight:700;color:var(--navy);text-align:left;">${escapeHtml(q.item.term)}</div>
            ${q.item.pronunciation_guide ? `<div class="term-pron ltr" style="text-align:left;">${escapeHtml(q.item.pronunciation_guide)}</div>` : ''}
            ${q.item.components ? `<div class="term-components ltr mt-12" style="text-align:left;">${escapeHtml(q.item.components)}</div>` : ''}
            <div class="row-wrap mt-16" style="justify-content:flex-end;">
              <button type="button" class="btn btn-primary" id="wr-term-next">
                <span>${isLast ? 'عرض النتيجة النهائية' : 'السؤال التالي'}</span>${icon('arrowLeft')}
              </button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    renderProgressHeader(container.querySelector('#wr-term-progress'), {
      total: termSession.questions.length,
      completed,
      correct: termSession.correct,
      wrong: termSession.wrong,
    });

    const playBtn = container.querySelector('#wr-term-play');
    playBtn?.addEventListener('click', () => audioPlayer.play(q.item.audio_id, { button: playBtn }));
    container.querySelector('#wr-term-fb-play')?.addEventListener('click', (e) => {
      audioPlayer.play(q.item.audio_id, { button: e.currentTarget });
    });
    container.querySelector('#wr-term-exit').addEventListener('click', () => {
      termSession = null;
      audioPlayer.stop();
      renderSetup();
    });
    container.querySelector('#wr-term-hint')?.addEventListener('click', () => {
      const inp = container.querySelector('#wr-term-input');
      q.typed = inp ? inp.value : q.typed;
      q.hintShown = true;
      renderTermWorkspace();
    });

    const form = container.querySelector('#wr-term-form');
    const inp = container.querySelector('#wr-term-input');
    if (!q.answered) inp?.focus();
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (q.answered) return;
      const val = inp.value;
      q.typed = val;
      const accepted = buildAcceptedDictationForms(q.item);
      const res = gradeMedicalSpelling(val, accepted);
      q.answered = true;
      q.isCorrect = res.isCorrect;
      if (q.isCorrect) {
        termSession.correct += 1;
        store.recordAttempt(q.item.id, true);
      } else {
        termSession.wrong += 1;
        store.recordAttempt(q.item.id, false);
        termSession.mistakes.push({
          itemId: q.item.id,
          term: q.item.term,
          studentAnswer: val.trim() || '(فارغ)',
          correctAnswer: q.item.term,
          meaningAr: q.item.meaning_ar,
          audioId: q.item.audio_id,
          meta: chLabel,
          ltrAnswers: true,
        });
        store.recordMistake({
          testType: 'writing',
          itemId: q.item.id,
          term: q.item.term,
          question: `إملاء وكتابة المصطلح — ${q.item.meaning_en}`,
          studentAnswer: val.trim() || '(فارغ)',
          correctAnswer: q.item.term,
          meaningEn: q.item.meaning_en,
          meaningAr: q.item.meaning_ar,
          chapter: q.item.chapters?.[0] || '',
          pdfPage: q.item.pdf_page || '',
          audioId: q.item.audio_id,
        });
      }
      renderTermWorkspace();
    });

    const nextBtn = container.querySelector('#wr-term-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        termSession.index += 1;
        renderTermWorkspace();
      });
      nextBtn.focus();
    }
  }

  function renderWorkspace() {
    destroyViewer();
    const diag = diagramsById.get(session.activeDiagId) || diagramsById.get(session.diagramIds[0]);
    const diagState = session.states[diag.id];
    const totals = getTotals();

    const pinStates = {};
    for (const lbl of diag.labels) {
      const st = diagState[lbl.number];
      pinStates[lbl.number] = st.status === 'correct' ? 'correct' : st.status === 'wrong' ? 'wrong' : 'default';
    }

    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <button type="button" class="back-link" id="wr-exit">${icon('arrowRight')}<span>اختيار الأجهزة</span></button>
            <h1 class="page-title">اختبار الكتابة — ${escapeHtml(diag.title_ar)}</h1>
          </div>
          <span class="badge mono-num">PDF ص ${diag.pdf_page}</span>
        </div>

        <div id="wr-progress"></div>

        ${session.diagramIds.length > 1 ? `
          <div class="writing-tabs">
            ${session.diagramIds.map((did) => {
              const d = diagramsById.get(did);
              const dDone = d.labels.filter((l) => session.states[did][l.number].status === 'correct').length;
              return `
                <button type="button" class="pill-choice ${did === diag.id ? 'selected' : ''}" data-wr-tab="${did}">
                  ${escapeHtml(d.title_ar)} (${dDone}/${d.labels.length})
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div class="split-workspace">
          <div id="wr-dv"></div>
          <div class="card">
            <div class="selector-header">
              <span class="selector-title">أدخل اسم كل جزء بالإنجليزية</span>
              <span class="badge badge-teal mono-num">${diag.labels.length} أجزاء</span>
            </div>

            <div class="writing-inputs-list" id="wr-list">
              ${diag.labels.map((lbl) => {
                const st = diagState[lbl.number];
                const rowCls = st.status === 'correct' ? 'is-correct' : st.status === 'wrong' ? 'is-wrong' : '';
                return `
                  <div class="writing-row ${rowCls}" data-row-num="${lbl.number}">
                    <button type="button" class="writing-num" data-focus-num="${lbl.number}" title="الانتقال إلى الرقم ${lbl.number}">${lbl.number}</button>
                    <div class="writing-input-col">
                      <input type="text"
                        class="writing-input"
                        autocomplete="off"
                        autocorrect="off"
                        autocapitalize="off"
                        spellcheck="false"
                        data-input-num="${lbl.number}"
                        value="${escapeHtml(st.value)}"
                        placeholder="Part #${lbl.number}"
                        ${st.locked ? 'disabled readonly' : ''}
                      />
                      ${st.status === 'correct' ? `
                        <div class="writing-note" style="color:var(--emerald);font-weight:600;">
                          <span>✓ صحيح — ${escapeHtml(lbl.meaning_ar)}</span>
                          <button type="button" class="audio-btn btn-sm" style="min-height:28px;padding:0 8px;" data-play="${lbl.audio_id}">
                            ${soundBars()}<span>نطق</span>
                          </button>
                        </div>
                      ` : ''}
                      ${st.status === 'wrong' ? `
                        <div class="writing-note" style="color:var(--danger);">
                          <span>× غير صحيح — تحقّق من التهجئة الطبية</span>
                        </div>
                      ` : ''}
                      ${st.showSol ? `
                        <div class="writing-note" style="color:var(--navy);">
                          <span>الحل: <strong class="ltr-inline">${escapeHtml(lbl.term)}</strong> (${escapeHtml(lbl.meaning_ar)})</span>
                          <button type="button" class="audio-btn btn-sm" style="min-height:28px;padding:0 8px;" data-play="${lbl.audio_id}">
                            ${soundBars()}<span>نطق</span>
                          </button>
                        </div>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="writing-actions">
              <button type="button" class="btn btn-primary" id="wr-grade">
                ${icon('check')}<span>تصحيح الإجابات</span>
              </button>
              ${totals.wrong > 0 ? `
                <button type="button" class="btn btn-emerald" id="wr-retry-mistakes">
                  ${icon('rotate')}<span>مراجعة الأخطاء (${totals.wrong})</span>
                </button>
              ` : ''}
              <button type="button" class="btn btn-secondary" id="wr-show-sol">
                ${icon('eye')}<span>إظهار الحل الصحيح</span>
              </button>
              <button type="button" class="btn btn-danger-outline" id="wr-reset-all">
                <span>إعادة الاختبار بالكامل</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    renderProgressHeader(container.querySelector('#wr-progress'), {
      total: totals.total,
      completed: totals.completed,
      correct: totals.correct,
      wrong: totals.wrong,
    });

    viewer = createDiagramViewer(container.querySelector('#wr-dv'), {
      diagram: diag,
      mode: 'numbered',
      imageType: 'quiz',
      pinStates,
      hintText: 'اضغط على أي رقم في الرسم للانتقال فورًا إلى حقل الكتابة الخاص به.',
      onPinClick: (lbl) => {
        const inp = container.querySelector(`[data-input-num="${lbl.number}"]`);
        if (inp) {
          inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (!inp.disabled) inp.focus();
        }
      },
    });

    function highlightPin(num) {
      const nextPins = {};
      for (const lbl of diag.labels) {
        const st = diagState[lbl.number];
        nextPins[lbl.number] = lbl.number === num
          ? (st.status === 'correct' ? 'correct' : st.status === 'wrong' ? 'wrong' : 'active')
          : (st.status === 'correct' ? 'correct' : st.status === 'wrong' ? 'wrong' : 'default');
      }
      viewer?.updatePins(nextPins);
      container.querySelectorAll('.writing-row').forEach((r) => {
        r.classList.toggle('is-active', parseInt(r.dataset.rowNum, 10) === num);
      });
    }

    container.querySelector('#wr-exit').addEventListener('click', () => {
      saveState();
      renderSetup();
    });

    container.querySelectorAll('[data-wr-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        session.activeDiagId = btn.dataset.wrTab;
        saveState();
        renderWorkspace();
      });
    });

    container.querySelectorAll('[data-input-num]').forEach((inp) => {
      const num = parseInt(inp.dataset.inputNum, 10);
      inp.addEventListener('focus', () => highlightPin(num));
      inp.addEventListener('input', () => {
        if (diagState[num].locked) return;
        diagState[num].value = inp.value;
        saveState();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const allInputs = Array.from(container.querySelectorAll('[data-input-num]:not(:disabled)'));
          const idx = allInputs.indexOf(inp);
          if (idx >= 0 && idx < allInputs.length - 1) allInputs[idx + 1].focus();
        }
      });
    });

    container.querySelectorAll('[data-focus-num]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = parseInt(btn.dataset.focusNum, 10);
        highlightPin(num);
        const inp = container.querySelector(`[data-input-num="${num}"]`);
        if (inp && !inp.disabled) inp.focus();
      });
    });

    container.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', () => audioPlayer.play(btn.dataset.play, { button: btn }));
    });

    // Grade all unlocked fields strictly
    container.querySelector('#wr-grade').addEventListener('click', () => {
      let newlyCorrect = 0;
      let newlyWrong = 0;
      for (const lbl of diag.labels) {
        const st = diagState[lbl.number];
        if (st.locked) continue;
        const accepted = lbl.accepted_terms && lbl.accepted_terms.length ? lbl.accepted_terms : [lbl.term];
        const res = gradeMedicalSpelling(st.value, accepted);
        if (res.isCorrect) {
          st.status = 'correct';
          st.locked = true;
          newlyCorrect += 1;
          store.recordAttempt(lbl.term_id, true);
        } else {
          st.status = 'wrong';
          newlyWrong += 1;
          store.recordAttempt(lbl.term_id, false);
          store.recordMistake({
            testType: 'writing',
            itemId: `${diag.id}_${lbl.number}`,
            term: lbl.term,
            question: `${diag.title_ar} — اكتب اسم الجزء رقم #${lbl.number}`,
            studentAnswer: st.value.trim() || '(فارغ)',
            correctAnswer: lbl.term,
            meaningEn: lbl.meaning_en,
            meaningAr: lbl.meaning_ar,
            chapter: 'diagrams',
            pdfPage: diag.pdf_page,
            audioId: lbl.audio_id,
            diagramId: diag.id,
            diagramLabelNum: lbl.number,
            diagramTitleAr: diag.title_ar,
          });
        }
      }
      session.graded = true;
      const t = getTotals();
      if (t.correct === t.total && !session.historyLogged) {
        session.historyLogged = true;
        store.addHistory({
          testType: 'writing',
          testLabelAr: 'اختبار الكتابة',
          scopeLabelAr: session.diagramIds.map((id) => diagramsById.get(id)?.title_ar || id).join(' + '),
          correct: t.correct,
          total: t.total,
        });
        showToast('أحسنت! أجبت عن جميع الأجزاء بصورة صحيحة.');
      } else if (newlyWrong > 0) {
        showToast(`تم تثبيت ${newlyCorrect} إجابة صحيحة. اضغط «مراجعة الأخطاء» لإعادة كتابة الأخطاء فقط.`);
      }
      saveState();
      const prevY = window.scrollY;
      renderWorkspace();
      requestAnimationFrame(() => window.scrollTo(0, prevY));
    });

    // CRITICAL: Retry Mistakes keeps ALL correct answers visible AND locked across ALL diagrams,
    // clears ONLY wrong/empty inputs, and switches to the first tab needing correction!
    container.querySelector('#wr-retry-mistakes')?.addEventListener('click', () => {
      let firstTabWithPending = null;
      let currentStillHasPending = false;
      for (const did of session.diagramIds) {
        const d = diagramsById.get(did);
        if (!d) continue;
        let tabHasPending = false;
        for (const lbl of d.labels) {
          const st = session.states[did][lbl.number];
          if (st.status !== 'correct') {
            st.value = '';
            st.status = 'idle';
            st.locked = false;
            st.showSol = false;
            tabHasPending = true;
          }
        }
        if (tabHasPending) {
          if (firstTabWithPending === null) firstTabWithPending = did;
          if (did === session.activeDiagId) currentStillHasPending = true;
        }
      }
      if (!currentStillHasPending && firstTabWithPending) {
        session.activeDiagId = firstTabWithPending;
      }
      saveState();
      renderWorkspace();
      const firstEmpty = container.querySelector('[data-input-num]:not(:disabled)');
      firstEmpty?.focus();
    });

    // Separate Show Solution button
    container.querySelector('#wr-show-sol').addEventListener('click', () => {
      for (const lbl of diag.labels) {
        const st = diagState[lbl.number];
        if (st.status !== 'correct') st.showSol = true;
      }
      saveState();
      const prevY = window.scrollY;
      renderWorkspace();
      requestAnimationFrame(() => window.scrollTo(0, prevY));
    });

    // Separate Full Reset button
    container.querySelector('#wr-reset-all').addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'إعادة الاختبار بالكامل؟',
        message: 'سيتم مسح جميع الإجابات الحالية (بما فيها الصحيحة) للبدء من جديد.',
        confirmText: 'مسح وإعادة الاختبار',
        danger: true,
      });
      if (!ok) return;
      initSession(session.diagramIds);
    });
  }

  renderSetup();
  return () => { destroyViewer(); audioPlayer.stop(); };
}
