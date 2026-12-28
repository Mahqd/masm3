// Reusable multi-chapter selector (with live count, All vs Custom count, persistence)
// and independent 8-system Anatomical Diagram selector.

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { escapeHtml } from '../utils/arabicSearch.js';

/**
 * Filter pool of listening/quiz items by selected chapters.
 * Excludes the 3 prose rules (Word-Analysis Rule 1/2/3) from quiz pools.
 * Deduplicates identical spoken terms by audio_id (or normalized term), preferring
 * primary (non-example_term) entries and merging chapter links.
 */
export function getListeningPool(selectedChapters) {
  const { terms, abbreviations } = getData();
  const sel = new Set(selectedChapters || []);
  const includeAll = sel.has('all');
  const out = [];
  const byAudioKey = new Map();

  for (const t of terms) {
    if (t.term.startsWith('Word-Analysis Rule')) continue;
    if (!(includeAll || t.chapters.some((c) => sel.has(c)))) continue;
    const key = t.audio_id || t.term.trim().toLowerCase();
    const candidate = {
      id: t.id,
      kind: 'term',
      term: t.term,
      meaning_en: t.meaning_en,
      meaning_ar: t.meaning_ar,
      category: t.category,
      components: t.components || '',
      pronunciation_guide: t.pronunciation_guide || '',
      audio_id: t.audio_id,
      chapters: [...(t.chapters || [])],
      pdf_page: t.sources?.[0]?.pdf_page || '',
    };
    const existingIdx = byAudioKey.get(key);
    if (existingIdx === undefined) {
      byAudioKey.set(key, out.length);
      out.push(candidate);
    } else {
      const existing = out[existingIdx];
      const mergedChapters = Array.from(new Set([...existing.chapters, ...candidate.chapters]));
      const existingIsExample = existing.category === 'example_term';
      const candidateIsExample = candidate.category === 'example_term';
      if (existingIsExample && !candidateIsExample) {
        candidate.chapters = mergedChapters;
        out[existingIdx] = candidate;
      } else {
        existing.chapters = mergedChapters;
      }
    }
  }

  if (includeAll || sel.has('abbreviations')) {
    for (const a of abbreviations) {
      const key = a.audio_full_id || a.full_terms.join(' / ').trim().toLowerCase();
      const existingIdx = byAudioKey.get(key);
      if (existingIdx !== undefined) {
        const existing = out[existingIdx];
        if (!existing.chapters.includes('abbreviations')) {
          existing.chapters.push('abbreviations');
        }
        continue;
      }
      byAudioKey.set(key, out.length);
      out.push({
        id: a.id,
        kind: 'abbreviation',
        term: `${a.abbr} — ${a.full_terms.join(' / ')}`,
        display_term: a.abbr,
        meaning_en: a.full_terms.join(' / '),
        meaning_ar: a.meaning_ar,
        category: 'abbreviation',
        components: '',
        pronunciation_guide: '',
        audio_id: a.audio_full_id,
        chapters: ['abbreviations'],
        pdf_page: a.pdf_page,
      });
    }
  }

  return out;
}

export function renderChapterSelector(container, {
  testKey = 'listening',
  includeAbbreviations = true,
  showCountPicker = true,
  countFn = null,
  onChange = null,
} = {}) {
  const { manifest } = getData();
  const chapters = manifest.chapters.filter((c) => includeAbbreviations || c.id !== 'abbreviations');

  const saved = store.getLastSelection(testKey) || {};
  let selected = new Set(
    Array.isArray(saved.chapters) && saved.chapters.length
      ? saved.chapters.filter((id) => id === 'all' || chapters.some((c) => c.id === id))
      : ['ch1']
  );
  if (selected.has('all')) {
    selected = new Set(chapters.map((c) => c.id));
  }
  if (selected.size === 0) selected.add(chapters[0].id);

  let mode = saved.mode === 'custom' ? 'custom' : 'all';
  let customCount = Math.max(1, parseInt(saved.customCount || 20, 10) || 20);

  function computeAvailable() {
    if (countFn) return countFn(Array.from(selected));
    return getListeningPool(Array.from(selected)).length;
  }

  function persist() {
    store.setLastSelection(testKey, {
      chapters: Array.from(selected),
      mode,
      customCount,
    });
    if (onChange) onChange(getState());
  }

  function getState() {
    const avail = computeAvailable();
    const targetCount = mode === 'custom' ? Math.min(customCount, avail) : avail;
    return {
      chapters: Array.from(selected),
      mode,
      customCount,
      available: avail,
      targetCount,
    };
  }

  function draw() {
    const avail = computeAvailable();
    const allSelected = selected.size === chapters.length;

    container.innerHTML = `
      <div class="selector-header">
        <span class="selector-title">اختر الفصول والأقسام (يمكنك اختيار أكثر من قسم معًا)</span>
        <div class="selector-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-act="select-all">
            ${allSelected ? 'إلغاء تحديد الكل' : 'تحديد جميع الفصول'}
          </button>
        </div>
      </div>
      <div class="selector-grid">
        ${chapters.map((ch) => {
          const isSel = selected.has(ch.id);
          const chAvail = countFn ? countFn([ch.id]) : getListeningPool([ch.id]).length;
          return `
            <button type="button" class="sel-card ${isSel ? 'selected' : ''}" data-ch="${escapeHtml(ch.id)}" aria-pressed="${isSel}">
              <div class="sel-card-top">
                <span class="sel-card-name">${escapeHtml(ch.short_ar)}</span>
                <span class="sel-check">${isSel ? icon('check') : ''}</span>
              </div>
              <span class="sel-card-sub ltr">${escapeHtml(ch.title_en)}</span>
              <span class="sel-count mono-num">${chAvail} بند متاح</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="count-row">
        <span class="badge badge-teal mono-num" data-role="avail-badge">
          المتاح حسب اختيارك: ${avail}
        </span>
        ${showCountPicker ? `
          <button type="button" class="pill-choice ${mode === 'all' ? 'selected' : ''}" data-mode="all">
            اختبار الكل (${avail})
          </button>
          <button type="button" class="pill-choice ${mode === 'custom' ? 'selected' : ''}" data-mode="custom">
            تحديد عدد
          </button>
          ${mode === 'custom' ? `
            <div class="row-wrap" style="gap:6px;">
              ${[10, 20, 30, 50].map((n) => `
                <button type="button" class="pill-choice ${customCount === n ? 'selected' : ''}" data-preset="${n}">${n}</button>
              `).join('')}
              <input type="number" class="custom-count-input" min="1" max="${Math.max(1, avail)}" value="${Math.min(customCount, Math.max(1, avail))}" aria-label="عدد الأسئلة المخصص" data-role="custom-input" />
            </div>
          ` : ''}
        ` : ''}
      </div>
    `;

    container.querySelector('[data-act="select-all"]').addEventListener('click', () => {
      if (allSelected) {
        selected = new Set([chapters[0].id]);
      } else {
        selected = new Set(chapters.map((c) => c.id));
      }
      persist();
      draw();
    });

    container.querySelectorAll('[data-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.ch;
        if (selected.has(cid)) {
          if (selected.size > 1) selected.delete(cid);
        } else {
          selected.add(cid);
        }
        persist();
        draw();
      });
    });

    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        persist();
        draw();
      });
    });

    container.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        customCount = parseInt(btn.dataset.preset, 10);
        persist();
        draw();
      });
    });

    const customInput = container.querySelector('[data-role="custom-input"]');
    if (customInput) {
      customInput.addEventListener('change', () => {
        const v = Math.max(1, Math.min(avail || 1, parseInt(customInput.value, 10) || 10));
        customCount = v;
        customInput.value = String(v);
        persist();
      });
    }
  }

  draw();
  return { getState };
}

export function renderDiagramSelector(container, {
  testKey = 'imageMcq',
  showCountPicker = true,
  onChange = null,
} = {}) {
  const { diagrams } = getData();
  const saved = store.getLastSelection(testKey) || {};
  let selected = new Set(
    Array.isArray(saved.diagrams) && saved.diagrams.length
      ? saved.diagrams.filter((id) => diagrams.some((d) => d.id === id))
      : [diagrams[0].id]
  );
  if (selected.size === 0) selected.add(diagrams[0].id);

  let mode = saved.mode === 'custom' ? 'custom' : 'all';
  let customCount = Math.max(1, parseInt(saved.customCount || 15, 10) || 15);

  function computeAvailable() {
    return diagrams
      .filter((d) => selected.has(d.id))
      .reduce((acc, d) => acc + (d.labels?.length || 0), 0);
  }

  function persist() {
    store.setLastSelection(testKey, {
      diagrams: Array.from(selected),
      mode,
      customCount,
    });
    if (onChange) onChange(getState());
  }

  function getState() {
    const avail = computeAvailable();
    const targetCount = mode === 'custom' ? Math.min(customCount, avail) : avail;
    return { diagrams: Array.from(selected), mode, customCount, available: avail, targetCount };
  }

  function draw() {
    const avail = computeAvailable();
    const allSelected = selected.size === diagrams.length;

    container.innerHTML = `
      <div class="selector-header">
        <span class="selector-title">اختر الأجهزة التشريحية المطلوبة</span>
        <div class="selector-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-act="select-all">
            ${allSelected ? 'إلغاء تحديد الكل' : `تحديد جميع الأجهزة (${diagrams.length})`}
          </button>
        </div>
      </div>
      <div class="selector-grid">
        ${diagrams.map((d) => {
          const isSel = selected.has(d.id);
          return `
            <button type="button" class="sel-card ${isSel ? 'selected' : ''}" data-diag="${escapeHtml(d.id)}" aria-pressed="${isSel}">
              <div class="sel-card-top">
                <span class="sel-card-name">${escapeHtml(d.title_ar)}</span>
                <span class="sel-check">${isSel ? icon('check') : ''}</span>
              </div>
              <span class="sel-card-sub ltr">${escapeHtml(d.title_en)}</span>
              <span class="sel-count mono-num">${d.labels.length} جزء • ص ${d.pdf_page}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="count-row">
        <span class="badge badge-teal mono-num">إجمالي الأجزاء المختارة: ${avail}</span>
        ${showCountPicker ? `
          <button type="button" class="pill-choice ${mode === 'all' ? 'selected' : ''}" data-mode="all">
            جميع الأجزاء (${avail})
          </button>
          <button type="button" class="pill-choice ${mode === 'custom' ? 'selected' : ''}" data-mode="custom">
            تحديد عدد
          </button>
          ${mode === 'custom' ? `
            <input type="number" class="custom-count-input" min="1" max="${Math.max(1, avail)}" value="${Math.min(customCount, Math.max(1, avail))}" aria-label="عدد الأجزاء" data-role="custom-input" />
          ` : ''}
        ` : ''}
      </div>
    `;

    container.querySelector('[data-act="select-all"]').addEventListener('click', () => {
      selected = allSelected ? new Set([diagrams[0].id]) : new Set(diagrams.map((d) => d.id));
      persist();
      draw();
    });

    container.querySelectorAll('[data-diag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const did = btn.dataset.diag;
        if (selected.has(did)) {
          if (selected.size > 1) selected.delete(did);
        } else {
          selected.add(did);
        }
        persist();
        draw();
      });
    });

    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        persist();
        draw();
      });
    });

    const customInput = container.querySelector('[data-role="custom-input"]');
    if (customInput) {
      customInput.addEventListener('change', () => {
        customCount = Math.max(1, Math.min(avail || 1, parseInt(customInput.value, 10) || 10));
        customInput.value = String(customCount);
        persist();
      });
    }
  }

  draw();
  return { getState };
}
