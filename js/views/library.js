// Interactive Vocabulary & Pronunciation Library (all chapters, diagrams, abbreviations, examples)

import { getData, CATEGORY_LABELS_AR, CHAPTER_LABELS_AR } from '../dataLoader.js';
import { store } from '../store.js';
import { audioPlayer } from '../audioPlayer.js';
import { renderVoicePicker } from '../components/voicePicker.js';
import { icon, soundBars } from '../icons.js';
import { matchesSearch, escapeHtml } from '../utils/arabicSearch.js';

const PAGE_SIZE = 40;

export function renderLibrary(container) {
  const { manifest, terms, abbreviations, diagrams } = getData();
  const prefs = store.getPrefs();
  const toggles = { ...prefs.libraryToggles };

  let selectedChapters = new Set(['all']);
  let selectedCategory = 'all';
  let searchQuery = '';
  let visibleCount = PAGE_SIZE;

  // Merge unified browse list when abbreviations are selected
  function buildAllItems() {
    const out = [];
    for (const t of terms) {
      out.push({ kind: 'term', ...t });
    }
    for (const a of abbreviations) {
      out.push({
        kind: 'abbreviation',
        id: a.id,
        term: a.abbr,
        meaning_en: a.full_terms.join(' / '),
        meaning_ar: a.meaning_ar,
        category: 'abbreviation',
        components: '',
        pronunciation_guide: '',
        chapters: ['abbreviations'],
        sources: [{ chapter: 'abbreviations', pdf_page: a.pdf_page }],
        audio_id: a.audio_abbr_id,
        audio_full_id: a.audio_full_id,
        examples: [],
        multi_meaning: a.multi_meaning,
        variants: a.variants,
      });
    }
    return out;
  }

  const allItems = buildAllItems();

  function getFiltered() {
    const incAll = selectedChapters.has('all');
    return allItems.filter((item) => {
      if (!incAll && !item.chapters.some((c) => selectedChapters.has(c))) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (searchQuery) {
        const hay = [
          item.term,
          item.meaning_en,
          item.meaning_ar,
          item.components,
          ...(item.examples || []).flatMap((e) => [e.term, e.meaning_en, e.meaning_ar]),
          ...(item.variants || []),
        ];
        if (!matchesSearch(hay, searchQuery)) return false;
      }
      return true;
    });
  }

  container.innerHTML = `
    <div class="view-enter">
      <div class="page-header">
        <div class="page-title-wrap">
          <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
          <h1 class="page-title">مكتبة المصطلحات والنطق</h1>
          <p class="page-subtitle">تصفح واستمع إلى جميع المصطلحات والأمثلة الطبية والاختصارات بأربعة أصوات طبيعية.</p>
        </div>
        <a href="#/diagrams" class="btn btn-secondary">
          ${icon('anatomy')}
          <span>الرسومات التشريحية التعليمية (${diagrams.length})</span>
        </a>
      </div>

      <section class="card library-controls">
        <div id="lib-voice-picker"></div>

        <div class="library-search-row">
          <div class="search-wrap">
            ${icon('search')}
            <input type="search" id="lib-search" class="input" placeholder="ابحث بالإنجليزية أو العربية..." />
          </div>
          <select id="lib-category" class="select" style="max-width:210px;" aria-label="تصفية حسب التصنيف">
            <option value="all">جميع التصنيفات</option>
            ${Object.entries(CATEGORY_LABELS_AR).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>

        <div class="chapter-pills" id="lib-chapters"></div>

        <div class="library-toggles-row">
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="toggle-chip ${toggles.meaningEn ? 'active' : ''}" data-toggle="meaningEn">
              <span class="toggle-dot"></span><span>المعنى الإنجليزي</span>
            </button>
            <button type="button" class="toggle-chip ${toggles.meaningAr ? 'active' : ''}" data-toggle="meaningAr">
              <span class="toggle-dot"></span><span>الترجمة العربية</span>
            </button>
            <button type="button" class="toggle-chip ${toggles.example ? 'active' : ''}" data-toggle="example">
              <span class="toggle-dot"></span><span>الأمثلة الطبية</span>
            </button>
          </div>
          <span class="badge badge-teal mono-num" id="lib-count">0 بند</span>
        </div>
      </section>

      <div class="terms-grid" id="lib-grid"></div>
      <div class="load-more-wrap" id="lib-more"></div>
    </div>
  `;

  renderVoicePicker(container.querySelector('#lib-voice-picker'));

  function drawChapterPills() {
    const chBox = container.querySelector('#lib-chapters');
    const items = [
      { id: 'all', label: 'الكل' },
      ...manifest.chapters.map((c) => ({ id: c.id, label: c.short_ar })),
    ];
    chBox.innerHTML = items.map((c) => `
      <button type="button" class="pill-choice ${selectedChapters.has(c.id) ? 'selected' : ''}" data-lib-ch="${c.id}">
        ${c.label}
      </button>
    `).join('');

    chBox.querySelectorAll('[data-lib-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.libCh;
        if (cid === 'all') {
          selectedChapters = new Set(['all']);
        } else {
          selectedChapters.delete('all');
          if (selectedChapters.has(cid)) {
            selectedChapters.delete(cid);
            if (selectedChapters.size === 0) selectedChapters.add('all');
          } else {
            selectedChapters.add(cid);
          }
        }
        visibleCount = PAGE_SIZE;
        drawChapterPills();
        drawCards();
      });
    });
  }

  function renderCard(item) {
    const chBadge = item.chapters.map((c) => CHAPTER_LABELS_AR[c] || c).join(' • ');
    const pages = Array.from(new Set((item.sources || []).map((s) => s.pdf_page).filter(Boolean))).join(', ');
    const catLabel = CATEGORY_LABELS_AR[item.category] || item.category;

    return `
      <article class="term-card">
        <div class="term-card-top">
          <div style="min-width:0;flex:1;">
            <div class="term-word ltr" style="text-align:left;">${escapeHtml(item.term)}</div>
            ${item.pronunciation_guide ? `<div class="term-pron ltr" style="text-align:left;">${escapeHtml(item.pronunciation_guide)}</div>` : ''}
          </div>
          <div class="row-wrap" style="gap:6px;flex-shrink:0;">
            ${item.kind === 'abbreviation' ? `
              <button type="button" class="audio-btn btn-sm" data-play="${escapeHtml(item.audio_id)}" aria-label="نطق الاختصار ${escapeHtml(item.term)}">
                ${soundBars()}<span>الاختصار</span>
              </button>
              <button type="button" class="audio-btn btn-sm" data-play="${escapeHtml(item.audio_full_id)}" aria-label="نطق المصطلح الكامل">
                ${soundBars()}<span>المصطلح الكامل</span>
              </button>
            ` : `
              <button type="button" class="audio-btn audio-btn-icon-only" data-play="${escapeHtml(item.audio_id)}" aria-label="استماع إلى ${escapeHtml(item.term)}">
                ${soundBars()}
              </button>
            `}
          </div>
        </div>

        <div class="term-badges">
          <span class="badge badge-teal">${escapeHtml(catLabel)}</span>
          <span class="badge">${escapeHtml(chBadge)}</span>
          ${pages ? `<span class="badge mono-num">PDF ص ${escapeHtml(pages)}</span>` : ''}
          ${item.multi_meaning ? `<span class="badge badge-amber">متعدد المعاني</span>` : ''}
        </div>

        ${item.components ? `<div class="term-components ltr" style="text-align:left;">${escapeHtml(item.components)}</div>` : ''}

        ${toggles.meaningEn ? `<div class="term-meaning-en ltr" style="text-align:left;">${escapeHtml(item.meaning_en)}</div>` : ''}
        ${toggles.meaningAr ? `<div class="term-meaning-ar">${escapeHtml(item.meaning_ar)}</div>` : ''}

        ${toggles.example && item.examples && item.examples.length > 0 ? `
          <div class="term-examples">
            ${item.examples.map((ex) => `
              <div class="example-item">
                <div class="example-body">
                  <div class="example-term ltr" style="text-align:left;">${escapeHtml(ex.term)}</div>
                  ${toggles.meaningEn && ex.meaning_en ? `<div class="example-sub ltr" style="text-align:left;">${escapeHtml(ex.meaning_en)}</div>` : ''}
                  ${toggles.meaningAr && ex.meaning_ar ? `<div class="example-sub">${escapeHtml(ex.meaning_ar)}</div>` : ''}
                </div>
                ${ex.audio_id ? `
                  <button type="button" class="audio-btn audio-btn-icon-only btn-sm" style="width:36px;height:36px;" data-play="${escapeHtml(ex.audio_id)}" aria-label="استماع إلى المثال ${escapeHtml(ex.term)}">
                    ${soundBars()}
                  </button>
                ` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </article>
    `;
  }

  function drawCards() {
    const filtered = getFiltered();
    container.querySelector('#lib-count').textContent = `${filtered.length} بند`;
    const grid = container.querySelector('#lib-grid');
    const moreWrap = container.querySelector('#lib-more');

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;">
          <h3>لا توجد نتائج مطابقة</h3>
          <p>جرّب تعديل كلمة البحث أو اختيار فصول أخرى.</p>
        </div>
      `;
      moreWrap.innerHTML = '';
      return;
    }

    const slice = filtered.slice(0, visibleCount);
    grid.innerHTML = slice.map(renderCard).join('');
    grid.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', () => audioPlayer.play(btn.dataset.play, { button: btn }));
    });

    if (filtered.length > visibleCount) {
      const rem = filtered.length - visibleCount;
      moreWrap.innerHTML = `
        <button type="button" class="btn btn-secondary" id="lib-load-more">
          عرض المزيد (${Math.min(PAGE_SIZE, rem)} من أصل ${rem} متبقٍ)
        </button>
      `;
      moreWrap.querySelector('#lib-load-more').addEventListener('click', () => {
        visibleCount += PAGE_SIZE;
        drawCards();
      });
    } else {
      moreWrap.innerHTML = '';
    }
  }

  // Events
  const searchInput = container.querySelector('#lib-search');
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchQuery = searchInput.value;
      visibleCount = PAGE_SIZE;
      drawCards();
    }, 120);
  });

  container.querySelector('#lib-category').addEventListener('change', (e) => {
    selectedCategory = e.target.value;
    visibleCount = PAGE_SIZE;
    drawCards();
  });

  container.querySelectorAll('[data-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.toggle;
      toggles[k] = !toggles[k];
      btn.classList.toggle('active', toggles[k]);
      store.updatePrefs({ libraryToggles: toggles });
      drawCards();
    });
  });

  drawChapterPills();
  drawCards();
}
