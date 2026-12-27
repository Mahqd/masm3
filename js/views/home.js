// Home View — exact 10 elements specified in Section 15 (Logo + 9 interactive sections)

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { icon } from '../icons.js';

export function renderHome(container) {
  const { manifest } = getData();
  const pr = store.getProgress();
  const activeMistakes = store.getActiveMistakeCount();
  const sessions = store.getSessions();
  const sessionEntries = Object.entries(sessions).filter(([, v]) => v && !v.completed);

  const sessionLabels = {
    listening: 'اختبار الاستماع',
    'image-mcq': 'اختبار الصور والاختيار من متعدد',
    writing: 'اختبار الكتابة',
    labeling: 'اختبار تحديد الأجزاء',
    abbreviations: 'اختبار الاختصارات الطبية',
  };

  const sessionRoutes = {
    listening: '#/listening',
    'image-mcq': '#/image-mcq',
    writing: '#/writing',
    labeling: '#/labeling',
    abbreviations: '#/abbreviations',
  };

  const cards = [
    {
      href: '#/library',
      title: 'مكتبة المصطلحات والنطق',
      desc: 'تصفح جميع المصطلحات والأمثلة مع النطق بالأصوات الأربعة والترجمة والرسومات التعليمية.',
      meta: `${manifest.counts.total_terms} مصطلح • 4 أصوات`,
      icon: 'book',
      tone: '',
    },
    {
      href: '#/listening',
      title: 'اختبار الاستماع',
      desc: 'استمع للمصطلح الطبي دون ظهور كتابته واختر المعنى الصحيح من 4 خيارات علمية متقاربة.',
      meta: 'متعدد الفصول • خلط عشوائي',
      icon: 'headphones',
      tone: '',
    },
    {
      href: '#/image-mcq',
      title: 'اختبار الصور والاختيار من متعدد',
      desc: 'اختر الجهاز التشريحي، وحدد المصطلح الصحيح لكل رقم على الرسم الأصلي مع التكبير والتحريك.',
      meta: `${manifest.counts.total_diagrams} رسومات • ${manifest.counts.total_diagram_labels} أجزاء تشريحية`,
      icon: 'image',
      tone: 'is-emerald',
    },
    {
      href: '#/writing',
      title: 'اختبار الكتابة',
      desc: 'اكتب أسماء التراكيب التشريحية بالإنجليزية لكل رقم مع تدقيق إملائي طبي وتثبيت الإجابات الصحيحة.',
      meta: 'تصحيح فوري • حفظ الصحيح عند المراجعة',
      icon: 'pen',
      tone: 'is-emerald',
    },
    {
      href: '#/labeling',
      title: 'اختبار تحديد الأجزاء',
      desc: 'اضغط مباشرة على موقع التركيب التشريحي المطلوب فوق الرسم بدقة متوافقة مع التكبير والهاتف.',
      meta: 'تفاعل مباشر باللمس',
      icon: 'target',
      tone: 'is-emerald',
    },
    {
      href: '#/abbreviations',
      title: 'الاختصارات الطبية',
      desc: 'مرجع الاختصارات الـ75 المعتمدة مع 6 أنماط اختبار شاملة (اختيار، كتابة، عكسي، استماع، مختلط).',
      meta: '75 اختصارًا • 6 أوضاع اختبار',
      icon: 'abbr',
      tone: 'is-navy',
    },
    {
      href: '#/mistakes',
      title: 'مراجعة أخطائي',
      desc: 'سجل موحد لجميع الأخطاء عبر كل الاختبارات مع عدد مرات التكرار والاستماع وإعادة الاختبار.',
      meta: activeMistakes > 0 ? `${activeMistakes} بند بحاجة مراجعة` : 'سجلك نظيف حاليًا',
      icon: 'rotate',
      tone: 'is-danger',
      badge: activeMistakes > 0 ? activeMistakes : null,
    },
    {
      href: '#/stats',
      title: 'إحصائياتي',
      desc: 'لوحة متابعة شاملة لنسبة الإنجاز في كل فصل وجهاز تشريحي واختصارات وسجل الاختبارات.',
      meta: `${Object.keys(pr.mastered).length} مصطلح مُتقن`,
      icon: 'chart',
      tone: 'is-navy',
    },
    {
      href: '#/settings',
      title: 'الإعدادات',
      desc: 'الوضع الداكن والفاتح، الصوت الافتراضي، التخزين دون إنترنت، وإعادة تعيين التقدم.',
      meta: 'تخصيص وتخزين محلي',
      icon: 'settings',
      tone: 'is-navy',
    },
  ];

  container.innerHTML = `
    <div class="view-enter">
      <section class="home-hero">
        <div class="hero-top">
          <div class="hero-brand">
            <img src="./icons/favicon.svg" alt="شعار مِسمَع" class="hero-emblem" width="62" height="62" />
            <div>
              <h1 class="hero-title">مِسمَع <span style="opacity:0.55;font-weight:400;">|</span> <span class="ltr-inline">Masm3</span></h1>
              <p class="hero-inst">${manifest.institution_ar}</p>
              <p class="hero-source ltr" style="text-align:start;">${manifest.source_textbook}</p>
            </div>
          </div>
          <div class="hero-stats">
            <div class="hero-stat">
              <strong class="mono-num">${manifest.counts.total_terms + manifest.counts.total_abbreviations}</strong>
              <span>مصطلح واختصار</span>
            </div>
            <div class="hero-stat">
              <strong class="mono-num">${Object.keys(pr.mastered).length}</strong>
              <span>تم إتقانه</span>
            </div>
          </div>
        </div>
      </section>

      ${sessionEntries.length > 0 ? `
        <div class="resume-banner">
          <div class="resume-banner-text">
            <strong>لديك اختبار غير مكتمل محفوظ تلقائيًا</strong>
            <span>${sessionLabels[sessionEntries[0][0]] || 'اختبار'} — يمكنك استكماله من حيث توقفت.</span>
          </div>
          <div class="row-wrap">
            <a href="${sessionRoutes[sessionEntries[0][0]] || '#/'}" class="btn btn-primary btn-sm">استكمال الاختبار</a>
          </div>
        </div>
      ` : ''}

      <h2 class="section-heading">أقسام المنصة التعليمية</h2>
      <div class="home-grid">
        ${cards.map((c) => `
          <a href="${c.href}" class="nav-card">
            <div class="nav-card-head">
              <span class="nav-card-icon ${c.tone}">${icon(c.icon)}</span>
              ${c.badge ? `<span class="nav-badge-inline mono-num">${c.badge}</span>` : ''}
            </div>
            <h3>${c.title}</h3>
            <p>${c.desc}</p>
            <div class="nav-card-meta">
              <span>${c.meta}</span>
              <span aria-hidden="true">${icon('arrowLeft')}</span>
            </div>
          </a>
        `).join('')}
      </div>
    </div>
  `;
}
