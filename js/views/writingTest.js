// Writing Test View (Section 10)
// CRITICAL REQUIREMENT:
//   - Independent English input per numbered label.
//   - Strict medical spelling (case-insensitive, space-normalized, accepts textbook variants ONLY).
//   - On "مراجعة الأخطاء" (Retry Mistakes): KEEP & LOCK all correct answers visible (green, disabled)
//     in their places and clear ONLY wrong/empty inputs until 100% mastered!
//   - Separate "إظهار الحل الصحيح" button and separate "إعادة الاختبار بالكامل" button.

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { renderDiagramSelector } from '../components/chapterSelector.js';
import { createDiagramViewer } from '../components/diagramViewer.js';
import { renderProgressHeader } from '../components/progressHeader.js';
import { showToast, confirmDialog } from '../components/modal.js';
import { icon, soundBars } from '../icons.js';
import { gradeMedicalSpelling } from '../utils/grading.js';
import { escapeHtml } from '../utils/arabicSearch.js';

const TEST_KEY = 'writing';

export function renderWritingTest(container) {
  const { diagramsById } = getData();
  let selector = null;
  let viewer = null;
  let session = null;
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
            <h1 class="page-title">اختبار الكتابة</h1>
            <p class="page-subtitle">اكتب المصطلح التشريحي الصحيح بالإنجليزية لكل رقم على الرسم، مع تثبيت الإجابات الصحيحة عند مراجعة الأخطاء.</p>
          </div>
        </div>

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
      </div>
    `;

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
      renderWorkspace();
    });

    // CRITICAL: Retry Mistakes keeps ALL correct answers visible AND locked, clears ONLY wrong inputs!
    container.querySelector('#wr-retry-mistakes')?.addEventListener('click', () => {
      for (const lbl of diag.labels) {
        const st = diagState[lbl.number];
        if (st.status !== 'correct') {
          st.value = '';
          st.status = 'idle';
          st.locked = false;
          st.showSol = false;
        }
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
      renderWorkspace();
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
