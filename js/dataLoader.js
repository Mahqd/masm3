// Loads and caches all Masm3 scientific JSON datasets using strictly relative ./ paths.

let cache = null;

export async function loadData() {
  if (cache) return cache;
  const [manifest, terms, abbreviations, diagrams] = await Promise.all([
    fetch('./data/manifest.json').then((r) => { if (!r.ok) throw new Error('manifest'); return r.json(); }),
    fetch('./data/terms.json').then((r) => { if (!r.ok) throw new Error('terms'); return r.json(); }),
    fetch('./data/abbreviations.json').then((r) => { if (!r.ok) throw new Error('abbreviations'); return r.json(); }),
    fetch('./data/diagrams.json').then((r) => { if (!r.ok) throw new Error('diagrams'); return r.json(); }),
  ]);

  const termsById = new Map(terms.map((t) => [t.id, t]));
  const abbrsById = new Map(abbreviations.map((a) => [a.id, a]));
  const diagramsById = new Map(diagrams.map((d) => [d.id, d]));

  cache = { manifest, terms, abbreviations, diagrams, termsById, abbrsById, diagramsById };
  return cache;
}

export function getData() {
  if (!cache) throw new Error('Data not loaded yet');
  return cache;
}

export const CATEGORY_LABELS_AR = {
  medical_term: 'مصطلح طبي',
  word_root: 'جذر كلمة',
  combining_form: 'صيغة دمج',
  suffix: 'لاحقة',
  prefix: 'بادئة',
  anatomical_term: 'مصطلح تشريحي',
  medical_specialty: 'تخصص طبي',
  example_term: 'مثال تطبيقي',
  plural_rule: 'قاعدة جمع',
  directional_term: 'اتجاه تشريحي',
  body_system: 'جهاز جسم',
  body_cavity: 'تجويف جسم',
  body_plane: 'مستوى تشريحي',
  spinal_division: 'قسم عمود فقري',
  concept: 'مفهوم أساسي',
  abbreviation: 'اختصار طبي',
};

export const CHAPTER_LABELS_AR = {
  ch1: 'الفصل 1',
  ch2: 'الفصل 2',
  ch3: 'الفصل 3',
  ch4: 'الفصل 4',
  ch5: 'الفصل 5',
  diagrams: 'الرسومات التشريحية',
  abbreviations: 'الاختصارات الطبية',
};
