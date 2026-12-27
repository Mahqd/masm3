// End-of-quiz summary with score, %, mistakes review list, audio replay, Retry Mistakes, and Full Restart.

import { audioPlayer } from '../audioPlayer.js';
import { icon, soundBars } from '../icons.js';
import { escapeHtml } from '../utils/arabicSearch.js';

export function renderQuizSummary(container, {
  title,
  total,
  correct,
  mistakes = [],
  onRetryMistakes = null,
  onRestartAll = null,
  onBackSetup = null,
}) {
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const ringClass = pct >= 80 ? 'is-high' : pct < 50 ? 'is-low' : '';

  const message =
    pct === 100 ? 'ممتاز جدًا! إتقان كامل لجميع البنود.'
    : pct >= 80 ? 'أداء رائع! راجع الأخطاء القليلة لترسيخ الإتقان.'
    : pct >= 55 ? 'نتيجة جيدة، أعد اختبار الأخطاء لتقوية الحفظ.'
    : 'بداية موفقة — خصّص مراجعة سريعة للأخطاء ثم أعد المحاولة.';

  container.innerHTML = `
    <div class="summary-hero">
      <div class="summary-ring ${ringClass}">
        <span class="summary-pct mono-num">${pct}%</span>
        <span class="summary-frac mono-num">${correct} / ${total}</span>
      </div>
      <h2 class="page-title">${escapeHtml(title || 'نتيجة الاختبار')}</h2>
      <p class="page-subtitle mt-12">${message}</p>
      <div class="summary-actions">
        ${mistakes.length > 0 && onRetryMistakes ? `
          <button type="button" class="btn btn-primary" data-act="retry-mistakes">
            ${icon('rotate')}
            <span>إعادة اختبار الأخطاء فقط (${mistakes.length})</span>
          </button>
        ` : ''}
        ${onRestartAll ? `
          <button type="button" class="btn btn-secondary" data-act="restart-all">
            <span>إعادة الاختبار كاملًا</span>
          </button>
        ` : ''}
        ${onBackSetup ? `
          <button type="button" class="btn btn-ghost" data-act="back-setup">
            <span>تغيير الاختيارات</span>
          </button>
        ` : ''}
      </div>
    </div>

    ${mistakes.length > 0 ? `
      <section class="stack-sm">
        <h3 class="section-heading">المصطلحات والأجزاء التي أخطأت فيها (${mistakes.length})</h3>
        ${mistakes.map((m, idx) => `
          <div class="mistake-row">
            <div class="mistake-row-head">
              <div>
                <strong class="ltr-inline" style="font-size:1.04rem;color:var(--navy);">${escapeHtml(m.term)}</strong>
                ${m.meta ? `<span class="badge" style="margin-inline-start:6px;">${escapeHtml(m.meta)}</span>` : ''}
              </div>
              ${m.audioId ? `
                <button type="button" class="audio-btn btn-sm" data-play="${escapeHtml(m.audioId)}" aria-label="استماع إلى ${escapeHtml(m.term)}">
                  ${soundBars()}<span>استماع</span>
                </button>
              ` : ''}
            </div>
            <div class="mistake-diff">
              <span>إجابتك: <span class="diff-wrong ${m.ltrAnswers ? 'ltr-inline' : ''}">${escapeHtml(m.studentAnswer || '—')}</span></span>
              <span>الإجابة الصحيحة: <span class="diff-right ${m.ltrAnswers ? 'ltr-inline' : ''}">${escapeHtml(m.correctAnswer)}</span></span>
            </div>
            ${m.meaningAr ? `<div class="text-sm text-muted">${escapeHtml(m.meaningAr)}</div>` : ''}
          </div>
        `).join('')}
      </section>
    ` : `
      <div class="empty-state">
        <h3>لا توجد أخطاء في هذه الجولة!</h3>
        <p>أجبت عن جميع الأسئلة بصورة صحيحة.</p>
      </div>
    `}
  `;

  container.querySelector('[data-act="retry-mistakes"]')?.addEventListener('click', onRetryMistakes);
  container.querySelector('[data-act="restart-all"]')?.addEventListener('click', onRestartAll);
  container.querySelector('[data-act="back-setup"]')?.addEventListener('click', onBackSetup);
  container.querySelectorAll('[data-play]').forEach((btn) => {
    btn.addEventListener('click', () => audioPlayer.play(btn.dataset.play, { button: btn }));
  });
}
