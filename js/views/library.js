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

  let viewMode = 'list'; // 'list' | 'flashcards'
  let fcDeck = [];
  let fcIndex = 0;
  let fcFlipped = false;
  let fcShuffled = false;
  let fcUnmasteredOnly = false;
  let fcSessionMastered = 0;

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

  function shuffleArr(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function rebuildFlashcardDeck({ keepIndex = false } = {}) {
    let base = getFiltered();
    if (fcUnmasteredOnly) {
      const mastered = store.getProgress().mastered || {};
      base = base.filter((it) => !mastered[it.id]);
    }
    fcDeck = fcShuffled ? shuffleArr(base) : base;
    if (!keepIndex || fcIndex >= fcDeck.length) fcIndex = 0;
    fcFlipped = false;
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

      <div class="mode-tabs-bar" role="tablist" aria-label="طريقة عرض المكتبة">
        <button type="button" class="mode-tab-btn active" role="tab" aria-selected="true" data-lib-mode="list" id="lib-mode-list">
          ${icon('book')}<span>تصفح القائمة</span>
        </button>
        <button type="button" class="mode-tab-btn" role="tab" aria-selected="false" data-lib-mode="flashcards" id="lib-mode-fc">
          ${icon('rotate')}<span>بطاقات المذاكرة (Flashcards)</span>
        </button>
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

        <div class="library-toggles-row" id="lib-list-toggles">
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

      <div id="lib-list-wrap">
        <div class="terms-grid" id="lib-grid"></div>
        <div class="load-more-wrap" id="lib-more"></div>
      </div>
      <div id="lib-fc-wrap" hidden></div>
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
        if (viewMode === 'flashcards') {
          rebuildFlashcardDeck();
          drawFlashcards();
        } else {
          drawCards();
        }
      });
    });
  }

  function renderCard(item) {
    const chBadge = item.chapters.map((c) => CHAPTER_LABELS_AR[c] || c).join(' • ');
    const pages = Array.from(new Set((item.sources || []).map((s) => s.pdf_page).filter(Boolean))).join(', ');
    const catLabel = CATEGORY_LABELS_AR[item.category] || item.category;
    const displayExamples = (item.examples || []).filter(
      (ex) => ex.term.trim().toLowerCase() !== item.term.trim().toLowerCase()
    );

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

        ${toggles.example && displayExamples.length > 0 ? `
          <div class="term-examples">
            ${displayExamples.map((ex) => `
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

  function drawFlashcards() {
    const wrap = container.querySelector('#lib-fc-wrap');
    const masteredMap = store.getProgress().mastered || {};
    container.querySelector('#lib-count').textContent = `${fcDeck.length} بطاقة`;

    if (fcDeck.length === 0) {
      wrap.innerHTML = `
        <div class="fc-stage">
          <div class="fc-toolbar">
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="pill-choice ${fcShuffled ? 'selected' : ''}" id="fc-shuffle">خلط عشوائي</button>
              <button type="button" class="pill-choice ${fcUnmasteredOnly ? 'selected' : ''}" id="fc-unmastered">غير المتقنة فقط</button>
            </div>
          </div>
          <div class="empty-state">
            <h3>${fcUnmasteredOnly ? 'رائع! أتقنت جميع البطاقات في هذا النطاق' : 'لا توجد بطاقات مطابقة'}</h3>
            <p>${fcUnmasteredOnly ? 'ألغِ تفعيل «غير المتقنة فقط» لاستعراض البطاقات مجددًا.' : 'جرّب اختيار فصول أخرى أو تعديل البحث.'}</p>
          </div>
        </div>
      `;
      wrap.querySelector('#fc-shuffle')?.addEventListener('click', () => {
        fcShuffled = !fcShuffled;
        rebuildFlashcardDeck();
        drawFlashcards();
      });
      wrap.querySelector('#fc-unmastered')?.addEventListener('click', () => {
        fcUnmasteredOnly = !fcUnmasteredOnly;
        rebuildFlashcardDeck();
        drawFlashcards();
      });
      return;
    }

    if (fcIndex >= fcDeck.length) fcIndex = fcDeck.length - 1;
    if (fcIndex < 0) fcIndex = 0;
    const item = fcDeck[fcIndex];
    const isMastered = Boolean(masteredMap[item.id]);
    const chBadge = item.chapters.map((c) => CHAPTER_LABELS_AR[c] || c).join(' • ');
    const pages = Array.from(new Set((item.sources || []).map((s) => s.pdf_page).filter(Boolean))).join(', ');
    const catLabel = CATEGORY_LABELS_AR[item.category] || item.category;
    const displayExamples = (item.examples || []).filter(
      (ex) => ex.term.trim().toLowerCase() !== item.term.trim().toLowerCase()
    );

    wrap.innerHTML = `
      <div class="fc-stage">
        <div class="fc-toolbar">
          <div class="row-wrap" style="gap:8px;">
            <span class="badge badge-teal mono-num" id="fc-counter">بطاقة ${fcIndex + 1} من ${fcDeck.length}</span>
            ${isMastered ? `<span class="badge badge-emerald">متقن ✓</span>` : ''}
            ${fcSessionMastered > 0 ? `<span class="badge mono-num">أُتقن في الجلسة: ${fcSessionMastered}</span>` : ''}
          </div>
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="pill-choice ${fcShuffled ? 'selected' : ''}" id="fc-shuffle">خلط عشوائي</button>
            <button type="button" class="pill-choice ${fcUnmasteredOnly ? 'selected' : ''}" id="fc-unmastered">غير المتقنة فقط</button>
          </div>
        </div>

        <div class="fc-scene">
          <div class="fc-card ${fcFlipped ? 'is-flipped' : ''}" id="fc-card" role="button" tabindex="0" aria-label="بطاقة المذاكرة — اضغط لقلب البطاقة">
            <div class="fc-card-top">
              <div class="term-badges">
                <span class="badge badge-teal">${escapeHtml(catLabel)}</span>
                <span class="badge">${escapeHtml(chBadge)}</span>
                ${pages ? `<span class="badge mono-num">PDF ص ${escapeHtml(pages)}</span>` : ''}
                ${item.multi_meaning ? `<span class="badge badge-amber">متعدد المعاني</span>` : ''}
              </div>
              <span class="badge">${fcFlipped ? 'الوجه الخلفي (المعنى)' : 'الوجه الأمامي (المصطلح)'}</span>
            </div>

            ${!fcFlipped ? `
              <div class="fc-body">
                <div class="fc-term-big ltr">${escapeHtml(item.term)}</div>
                ${item.pronunciation_guide ? `<div class="fc-pron ltr">${escapeHtml(item.pronunciation_guide)}</div>` : ''}
                <div class="row-wrap" style="justify-content:center;gap:8px;margin-top:6px;">
                  ${item.kind === 'abbreviation' ? `
                    <button type="button" class="audio-btn btn-sm" data-play="${escapeHtml(item.audio_id)}">
                      ${soundBars()}<span>الاختصار</span>
                    </button>
                    <button type="button" class="audio-btn btn-sm" data-play="${escapeHtml(item.audio_full_id)}">
                      ${soundBars()}<span>المصطلح الكامل</span>
                    </button>
                  ` : `
                    <button type="button" class="audio-btn" data-play="${escapeHtml(item.audio_id)}">
                      ${soundBars()}<span>استماع للنطق</span>
                    </button>
                  `}
                </div>
              </div>
              <div class="fc-hint">اضغط على البطاقة أو زر «قلب البطاقة» لإظهار المعنى والترجمة</div>
            ` : `
              <div class="fc-body">
                <div class="term-word ltr" style="font-size:1.1rem;opacity:0.75;">${escapeHtml(item.term)}</div>
                <div class="fc-meaning-en ltr">${escapeHtml(item.meaning_en)}</div>
                <div class="fc-meaning-ar">${escapeHtml(item.meaning_ar)}</div>
                ${item.components ? `<div class="term-components ltr">${escapeHtml(item.components)}</div>` : ''}
                <div class="row-wrap" style="justify-content:center;gap:8px;">
                  <button type="button" class="audio-btn btn-sm" data-play="${escapeHtml(item.kind === 'abbreviation' ? item.audio_full_id : item.audio_id)}">
                    ${soundBars()}<span>إعادة الاستماع</span>
                  </button>
                </div>
                ${displayExamples.length > 0 ? `
                  <div class="fc-examples">
                    ${displayExamples.map((ex) => `
                      <div class="example-item">
                        <div class="example-body">
                          <div class="example-term ltr" style="text-align:left;">${escapeHtml(ex.term)}</div>
                          ${ex.meaning_en ? `<div class="example-sub ltr" style="text-align:left;">${escapeHtml(ex.meaning_en)}</div>` : ''}
                          ${ex.meaning_ar ? `<div class="example-sub">${escapeHtml(ex.meaning_ar)}</div>` : ''}
                        </div>
                        ${ex.audio_id ? `
                          <button type="button" class="audio-btn audio-btn-icon-only btn-sm" style="width:34px;height:34px;" data-play="${escapeHtml(ex.audio_id)}" aria-label="استماع إلى المثال ${escapeHtml(ex.term)}">
                            ${soundBars()}
                          </button>
                        ` : ''}
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
              <div class="fc-hint">قيّم إتقانك للبطاقة للمتابعة تلقائيًا</div>
            `}
          </div>
        </div>

        <div class="fc-footer">
          <button type="button" class="btn btn-secondary" id="fc-prev" ${fcIndex === 0 ? 'disabled' : ''}>
            ${icon('arrowRight')}<span>السابقة</span>
          </button>
          <button type="button" class="btn btn-danger-outline" id="fc-again">أحتاج مراجعته</button>
          <button type="button" class="btn btn-secondary" id="fc-flip">قلب البطاقة</button>
          <button type="button" class="btn btn-emerald" id="fc-good">أتقنته ✓</button>
          <button type="button" class="btn btn-secondary" id="fc-next" ${fcIndex >= fcDeck.length - 1 ? 'disabled' : ''}>
            <span>التالية</span>${icon('arrowLeft')}
          </button>
        </div>
      </div>
    `;

    const card = wrap.querySelector('#fc-card');
    const toggleFlip = () => {
      fcFlipped = !fcFlipped;
      drawFlashcards();
    };
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-play]')) return;
      toggleFlip();
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleFlip();
      }
    });

    wrap.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audioPlayer.play(btn.dataset.play, { button: btn });
      });
    });

    wrap.querySelector('#fc-shuffle').addEventListener('click', () => {
      fcShuffled = !fcShuffled;
      rebuildFlashcardDeck();
      drawFlashcards();
    });
    wrap.querySelector('#fc-unmastered').addEventListener('click', () => {
      fcUnmasteredOnly = !fcUnmasteredOnly;
      rebuildFlashcardDeck();
      drawFlashcards();
    });
    wrap.querySelector('#fc-flip').addEventListener('click', toggleFlip);
    wrap.querySelector('#fc-prev').addEventListener('click', () => {
      if (fcIndex > 0) {
        fcIndex -= 1;
        fcFlipped = false;
        drawFlashcards();
      }
    });
    wrap.querySelector('#fc-next').addEventListener('click', () => {
      if (fcIndex < fcDeck.length - 1) {
        fcIndex += 1;
        fcFlipped = false;
        drawFlashcards();
      }
    });
    wrap.querySelector('#fc-again').addEventListener('click', () => {
      store.recordAttempt(item.id, false);
      fcFlipped = false;
      if (fcIndex < fcDeck.length - 1) fcIndex += 1;
      drawFlashcards();
    });
    wrap.querySelector('#fc-good').addEventListener('click', () => {
      store.recordAttempt(item.id, true);
      fcSessionMastered += 1;
      fcFlipped = false;
      if (fcUnmasteredOnly) {
        fcDeck.splice(fcIndex, 1);
        if (fcIndex >= fcDeck.length) fcIndex = Math.max(0, fcDeck.length - 1);
      } else if (fcIndex < fcDeck.length - 1) {
        fcIndex += 1;
      }
      drawFlashcards();
    });
  }

  function switchMode(nextMode) {
    viewMode = nextMode;
    const isFc = nextMode === 'flashcards';
    container.querySelectorAll('[data-lib-mode]').forEach((btn) => {
      const active = btn.dataset.libMode === nextMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    container.querySelector('#lib-list-wrap').hidden = isFc;
    container.querySelector('#lib-fc-wrap').hidden = !isFc;
    container.querySelector('#lib-list-toggles').querySelector('.row-wrap').style.visibility = isFc ? 'hidden' : 'visible';
    if (isFc) {
      rebuildFlashcardDeck();
      drawFlashcards();
    } else {
      drawCards();
    }
  }

  // Events
  container.querySelectorAll('[data-lib-mode]').forEach((btn) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.libMode));
  });

  const searchInput = container.querySelector('#lib-search');
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchQuery = searchInput.value;
      visibleCount = PAGE_SIZE;
      if (viewMode === 'flashcards') {
        rebuildFlashcardDeck();
        drawFlashcards();
      } else {
        drawCards();
      }
    }, 120);
  });

  container.querySelector('#lib-category').addEventListener('change', (e) => {
    selectedCategory = e.target.value;
    visibleCount = PAGE_SIZE;
    if (viewMode === 'flashcards') {
      rebuildFlashcardDeck();
      drawFlashcards();
    } else {
      drawCards();
    }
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

  function onKeyDown(e) {
    if (viewMode !== 'flashcards' || !fcDeck.length) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const k = e.key.toLowerCase();
    if (e.key === ' ') {
      e.preventDefault();
      container.querySelector('#fc-flip')?.click();
    } else if (k === 'r') {
      container.querySelector('#lib-fc-wrap [data-play]')?.click();
    } else if (e.key === 'ArrowLeft') {
      container.querySelector('#fc-next')?.click();
    } else if (e.key === 'ArrowRight') {
      container.querySelector('#fc-prev')?.click();
    } else if (k === '1') {
      container.querySelector('#fc-again')?.click();
    } else if (k === '2') {
      container.querySelector('#fc-good')?.click();
    }
  }
  document.addEventListener('keydown', onKeyDown);

  drawChapterPills();
  drawCards();
  return () => {
    document.removeEventListener('keydown', onKeyDown);
    audioPlayer.stop();
  };
}
