// Live progress bar + all 6 required metrics (Total, Completed, Correct, Wrong, Remaining, %)

export function renderProgressHeader(container, { total, completed, correct, wrong }) {
  const safeTotal = Math.max(0, total);
  const safeDone = Math.min(safeTotal, Math.max(0, completed));
  const remaining = Math.max(0, safeTotal - safeDone);
  const pct = safeTotal > 0 ? Math.round((safeDone / safeTotal) * 100) : 0;

  container.innerHTML = `
    <div class="progress-panel" aria-label="تقدم الاختبار">
      <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="progress-metrics">
        <div class="metric-box">
          <span class="metric-val" data-metric="total">${safeTotal}</span>
          <span class="metric-lbl">الإجمالي</span>
        </div>
        <div class="metric-box">
          <span class="metric-val is-teal" data-metric="completed">${safeDone}</span>
          <span class="metric-lbl">المنجز</span>
        </div>
        <div class="metric-box">
          <span class="metric-val is-good" data-metric="correct">${correct}</span>
          <span class="metric-lbl">صحيح</span>
        </div>
        <div class="metric-box">
          <span class="metric-val is-bad" data-metric="wrong">${wrong}</span>
          <span class="metric-lbl">خطأ</span>
        </div>
        <div class="metric-box">
          <span class="metric-val" data-metric="remaining">${remaining}</span>
          <span class="metric-lbl">المتبقي</span>
        </div>
        <div class="metric-box">
          <span class="metric-val is-teal" data-metric="percent">${pct}%</span>
          <span class="metric-lbl">نسبة الإنجاز</span>
        </div>
      </div>
    </div>
  `;
}
