// Statistics & Progress Tracking Dashboard ("إحصائياتي" — Section 14)

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { confirmDialog, showToast } from '../components/modal.js';
import { icon } from '../icons.js';
import { escapeHtml } from '../utils/arabicSearch.js';

export function renderStats(container) {
  const { manifest, terms, abbreviations, diagrams } = getData();

  function draw() {
    const pr = store.getProgress();
    const mistakes = store.getMistakesList({ includeMastered: false });
    const history = store.getHistory();

    const totalAvailable = terms.length + abbreviations.length;
    const practicedCount = Object.keys(pr.practiced).length;
    const masteredCount = Object.keys(pr.mastered).length;
    const accuracy = pr.totalAnswered > 0 ? Math.round((pr.totalCorrect / pr.totalAnswered) * 100) : 0;

    // Per-chapter progress
    const chapterStats = manifest.chapters
      .filter((c) => c.id !== 'diagrams' && c.id !== 'abbreviations')
      .map((ch) => {
        const chTerms = terms.filter((t) => t.chapters.includes(ch.id));
        const done = chTerms.filter((t) => pr.mastered[t.id]).length;
        const pct = chTerms.length ? Math.round((done / chTerms.length) * 100) : 0;
        return { title: `${ch.short_ar} — ${ch.title_ar}`, done, total: chTerms.length, pct };
      });

    // Per-diagram progress
    const diagStats = diagrams.map((d) => {
      const done = d.labels.filter((l) => pr.mastered[l.term_id]).length;
      const pct = d.labels.length ? Math.round((done / d.labels.length) * 100) : 0;
      return { title: d.title_ar, done, total: d.labels.length, pct };
    });

    // Abbreviations progress
    const abbrDone = abbreviations.filter((a) => pr.mastered[a.id]).length;
    const abbrPct = abbreviations.length ? Math.round((abbrDone / abbreviations.length) * 100) : 0;

    container.innerHTML = `
      <div class="view-enter">
        <div class="page-header">
          <div class="page-title-wrap">
            <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
            <h1 class="page-title">إحصائياتي وتقدمي</h1>
            <p class="page-subtitle">متابعة شاملة لمستوى الإنجاز في الفصول والأجهزة التشريحية والاختصارات الطبية.</p>
          </div>
          <button type="button" class="btn btn-danger-outline btn-sm" id="st-reset">
            ${icon('trash')}<span>إعادة تعيين التقدم</span>
          </button>
        </div>

        <section class="stats-grid-top">
          <div class="stat-tile">
            <strong class="mono-num">${totalAvailable}</strong>
            <span>إجمالي المتاح</span>
          </div>
          <div class="stat-tile is-teal">
            <strong class="mono-num">${practicedCount}</strong>
            <span>تدربت عليه</span>
          </div>
          <div class="stat-tile is-emerald">
            <strong class="mono-num">${masteredCount}</strong>
            <span>تم إتقانه</span>
          </div>
          <div class="stat-tile is-danger">
            <strong class="mono-num">${mistakes.length}</strong>
            <span>يحتاج مراجعة</span>
          </div>
          <div class="stat-tile is-teal">
            <strong class="mono-num">${accuracy}%</strong>
            <span>دقة الإجابات</span>
          </div>
        </section>

        <div class="stats-bars-grid">
          <section class="card">
            <h2 class="section-heading">التقدم حسب الفصول</h2>
            ${chapterStats.map((c) => `
              <div class="bar-row">
                <div class="bar-meta">
                  <strong>${escapeHtml(c.title)}</strong>
                  <span class="text-muted mono-num">${c.done}/${c.total} (${c.pct}%)</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${c.pct}%"></div></div>
              </div>
            `).join('')}
            <div class="bar-row mt-16" style="padding-top:12px;border-top:1px solid var(--border);">
              <div class="bar-meta">
                <strong>الاختصارات الطبية (75)</strong>
                <span class="text-muted mono-num">${abbrDone}/${abbreviations.length} (${abbrPct}%)</span>
              </div>
              <div class="bar-track"><div class="bar-fill is-emerald" style="width:${abbrPct}%"></div></div>
            </div>
          </section>

          <section class="card">
            <h2 class="section-heading">التقدم حسب الأجهزة التشريحية</h2>
            ${diagStats.map((d) => `
              <div class="bar-row">
                <div class="bar-meta">
                  <strong>${escapeHtml(d.title)}</strong>
                  <span class="text-muted mono-num">${d.done}/${d.total} (${d.pct}%)</span>
                </div>
                <div class="bar-track"><div class="bar-fill is-emerald" style="width:${d.pct}%"></div></div>
              </div>
            `).join('')}
          </section>
        </div>

        <section class="card">
          <h2 class="section-heading">نتائج الاختبارات السابقة</h2>
          ${history.length === 0 ? `
            <p class="text-muted text-sm">لم تكمل أي اختبار بعد. ستظهر نتائجك هنا تلقائيًا بعد إنهاء كل جولة.</p>
          ` : `
            <div class="history-table-wrap">
              <table class="history-table">
                <thead>
                  <tr>
                    <th>الاختبار</th>
                    <th>النطاق</th>
                    <th>النتيجة</th>
                    <th>النسبة</th>
                    <th>التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  ${history.map((h) => {
                    const dt = new Date(h.date);
                    const dateStr = dt.toLocaleDateString('ar-PS', { year: 'numeric', month: 'short', day: 'numeric' });
                    return `
                      <tr>
                        <td><strong>${escapeHtml(h.testLabelAr)}</strong></td>
                        <td>${escapeHtml(h.scopeLabelAr || '—')}</td>
                        <td class="mono-num">${h.correct} / ${h.total}</td>
                        <td><span class="badge ${h.percent >= 80 ? 'badge-emerald' : h.percent < 50 ? 'badge-danger' : 'badge-teal'} mono-num">${h.percent}%</span></td>
                        <td class="text-muted">${escapeHtml(dateStr)}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </section>
      </div>
    `;

    container.querySelector('#st-reset').addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'إعادة تعيين جميع البيانات؟',
        message: 'سيتم حذف سجل التقدم والإتقان والأخطاء والاختبارات غير المكتملة نهائيًا من هذا الجهاز.',
        confirmText: 'حذف وإعادة التعيين',
        danger: true,
      });
      if (!ok) return;
      store.resetAllProgress();
      showToast('تمت إعادة تعيين التقدم بنجاح.');
      draw();
    });
  }

  draw();
}
