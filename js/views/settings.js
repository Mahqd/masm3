// Settings View ("الإعدادات")

import { getData } from '../dataLoader.js';
import { store } from '../store.js';
import { renderVoicePicker } from '../components/voicePicker.js';
import { confirmDialog, showToast } from '../components/modal.js';
import { icon } from '../icons.js';

export function renderSettings(container, { onThemeToggle }) {
  const { manifest, diagrams } = getData();
  const prefs = store.getPrefs();

  container.innerHTML = `
    <div class="view-enter settings-stack">
      <div class="page-header">
        <div class="page-title-wrap">
          <a href="#/" class="back-link">${icon('arrowRight')}<span>الرئيسية</span></a>
          <h1 class="page-title">الإعدادات</h1>
          <p class="page-subtitle">تخصيص المظهر والصوت الافتراضي وإدارة التخزين المحلي.</p>
        </div>
      </div>

      <section class="card">
        <div class="setting-row">
          <div class="setting-desc">
            <h3>المظهر (الوضع الداكن / الفاتح)</h3>
            <p>اختر المظهر المريح لعينيك أثناء جلسات الدراسة الطويلة.</p>
          </div>
          <button type="button" class="btn btn-secondary" id="set-theme-btn">
            ${prefs.theme === 'dark' ? icon('sun') : icon('moon')}
            <span id="set-theme-lbl">${prefs.theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}</span>
          </button>
        </div>
      </section>

      <section class="card stack-md">
        <div class="setting-desc">
          <h3>الصوت واللهجة الافتراضية</h3>
          <p>يُستخدم في مكتبة المصطلحات واختبارات الاستماع والمراجعة.</p>
        </div>
        <div id="set-voice-picker"></div>
      </section>

      <section class="card">
        <div class="setting-row">
          <div class="setting-desc">
            <h3>تخزين الرسومات للعمل دون إنترنت</h3>
            <p>تنزيل جميع الرسومات التشريحية الـ${diagrams.length * 2} (${diagrams.length} أجهزة × نسختين) في ذاكرة المتصفح المؤقتة.</p>
          </div>
          <button type="button" class="btn btn-secondary" id="set-precache-btn">
            ${icon('download')}<span>تخزين الرسومات الآن</span>
          </button>
        </div>
      </section>

      <section class="card">
        <div class="setting-row">
          <div class="setting-desc">
            <h3>إعادة تعيين التقدم والبيانات</h3>
            <p>حذف الإحصائيات وقائمة الأخطاء والجلسات المحفوظة محليًا (مع طلب تأكيد قبل الحذف).</p>
          </div>
          <button type="button" class="btn btn-danger-outline" id="set-reset-btn">
            ${icon('trash')}<span>إعادة تعيين التقدم</span>
          </button>
        </div>
      </section>

      <section class="card-subtle stack-sm">
        <h3 style="color:var(--navy);font-size:1rem;">المصدر العلمي المعتمد</h3>
        <p class="text-sm text-muted">
          اعتُمدت المصطلحات والتعريفات والأمثلة والاختصارات والرسومات التشريحية حصريًا من الكتاب المقرر:
        </p>
        <p class="ltr text-sm" style="font-weight:600;color:var(--navy);text-align:left;">
          ${manifest.source_textbook}
        </p>
        <p class="text-sm text-muted">${manifest.institution_ar}</p>
        <p class="text-sm text-muted">
          تُحفظ جميع البيانات محليًا على جهاز الطالب دون الحاجة لإنشاء حساب أو تسجيل دخول.
        </p>
      </section>
    </div>
  `;

  renderVoicePicker(container.querySelector('#set-voice-picker'));

  container.querySelector('#set-theme-btn').addEventListener('click', () => {
    const next = onThemeToggle();
    const btn = container.querySelector('#set-theme-btn');
    btn.innerHTML = `${next === 'dark' ? icon('sun') : icon('moon')}<span>${next === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}</span>`;
  });

  container.querySelector('#set-precache-btn').addEventListener('click', async () => {
    const urls = diagrams.flatMap((d) => [d.study_image, d.quiz_image]);
    try {
      if ('caches' in window) {
        await caches.delete('masm3-diagrams-v1').catch(() => {});
        await caches.delete('masm3-media-v2').catch(() => {});
        const c = await caches.open('masm3-media-v3');
        await Promise.all(urls.map((u) => c.add(u).catch(() => {})));
      }
      showToast('تم تخزين جميع الرسومات التشريحية للعمل دون إنترنت.');
    } catch (_) {
      showToast('تعذّر التخزين المؤقت في هذا المتصفح.');
    }
  });

  container.querySelector('#set-reset-btn').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'تأكيد إعادة تعيين التقدم',
      message: 'هل تريد حذف جميع الإحصائيات وقائمة الأخطاء والاختبارات المحفوظة من هذا الجهاز؟',
      confirmText: 'حذف البيانات',
      danger: true,
    });
    if (!ok) return;
    store.resetAllProgress();
    showToast('تمت إعادة تعيين التقدم بنجاح.');
  });
}
