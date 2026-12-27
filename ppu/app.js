"use strict";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  player = new Audio();
const key = "masm3-ppu-v1",
  all = [1, 2, 3, 4, 5, 6, 7],
  systems = [245, 250, 255, 269, 279, 289];
const chapters = [
  "الكل",
  "Chapter 1",
  "Chapter 2",
  "Chapter 3",
  "Chapter 4",
  "Chapter 5 · 207–209",
  "الرسومات التشريحية",
  "الاختصارات الطبية",
];
const chapterNames = [
  "",
  "Basic Word Structure",
  "Organization of the Body",
  "Suffixes",
  "Prefixes",
  "Medical Specialists",
  "Anatomical Diagrams",
  "Medical Abbreviations",
];
const sys = [
  "القلبي الوعائي",
  "الهضمي",
  "الغدد الصماء",
  "الهيكل العظمي",
  "التنفسي",
  "البولي",
];
const sy = (p) => sys[systems.indexOf(+p)];
const kinds = {
  term: "مصطلح",
  part: "تركيب تشريحي",
  prefix: "بادئة",
  suffix: "لاحقة",
  root: "جذر",
  form: "صيغة ربط",
  abbr: "اختصار",
};
const voices = [
  "أمريكي · رجل",
  "أمريكي · امرأة",
  "بريطاني · رجل",
  "بريطاني · امرأة",
];
const types = ["A", "B", "C", "D", "E"],
  pic = (m) => ["image", "label", "write"].includes(m);
const esc = (t) =>
  String(t ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const norm = (t) => t.trim().toLowerCase().replace(/\s+/g, " ");
const uniq = (a) => [...new Set(a)],
  shuffle = (a) => {
    a = a.slice();
    for (let i = a.length - 1; i; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sum = (a, f) => a.filter(f).length,
  pct = (v, n) => (n ? Math.round((100 * v) / n) : 0);
const bar = (v, n) =>
  '<progress max="' + (n || 1) + '" value="' + v + '"></progress>';
const icon = (i) =>
  i ? '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[i] + "</svg>" : "";
const bt = (act, t, ic = "", cl = "btn", attr = "") =>
  '<button data-act="' +
  esc(act) +
  '" class="' +
  cl +
  '" ' +
  attr +
  ">" +
  icon(ic) +
  t +
  "</button>";
const round = (act, desc, ic, cl = "round") =>
  bt(act, "", ic, cl, 'aria-label="' + desc + '" title="' + desc + '"');
const play = (t) => round("say:" + t, "استماع", "volume-2", "play");
const en = (t) => '<bdi dir="ltr" lang="en">' + esc(t) + "</bdi>";
const link = (m, t, i) =>
  '<a href="#' +
  m +
  '" class="link">' +
  (t || M[m][0]) +
  icon(i || "chevron-left") +
  "</a>";
const options = (a, val, names) =>
  a
    .map(
      (v, i) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (v == val ? "selected" : "") +
        ">" +
        esc(names?.[i] ?? v) +
        "</option>",
    )
    .join("");
const speaker = () =>
  '<select aria-label="صوت النطق" data-pref="voice">' +
  options([0, 1, 2, 3], S.voice, voices) +
  "</select>";
const defaults = () => ({
  voice: 0,
  dark: false,
  chs: [...all],
  systems: [...systems],
  take: 10,
  custom: false,
  sub: "A",
  show: true,
  examples: true,
  history: [],
  errors: {},
  seen: {},
  correct: 0,
  total: 0,
});
let S = defaults(),
  groups,
  M,
  db,
  byId,
  abbr,
  parts,
  sounds,
  orig,
  origUrls = {},
  page,
  query = "",
  category = "",
  limit = 24,
  filter = "",
  chapter = 0,
  system = 245,
  toastTimer,
  zoom = 1,
  dx = 0,
  dy = 0;
function toast(s) {
  clearTimeout(toastTimer);
  $("#notice").textContent = s;
  toastTimer = setTimeout(() => ($("#notice").textContent = ""), 4200);
}
try {
  Object.assign(S, JSON.parse(localStorage.getItem(key)));
} catch {}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(S));
  } catch {
    toast("تعذّر حفظ التقدم. تحقّق من مساحة التخزين وإعدادات المتصفح.");
  }
}
function say(t) {
  if (!sounds[t]) return toast("ملف النطق غير متاح");
  player.pause();
  player.src = "audio/" + S.voice + "/" + sounds[t] + ".mp3";
  player.play().catch((e) => {
    if (e.name !== "AbortError")
      toast("اضغط على زر الصوت مجددًا، وتحقق من الاتصال عند أول تشغيل.");
  });
}
function topbar() {
  document.documentElement.classList.toggle("dark", S.dark);
  $("header").innerHTML =
    '<div class="wrap"><a href="#home" class="brand"><img src="img/icon192.png" alt="">مِسمَع<b>Masm3</b></a><nav>' +
    ["home", "library", "mistakes", "stats"]
      .map(
        (m) =>
          '<a href="#' +
          m +
          '" class="' +
          (page == m ? "active" : "") +
          '">' +
          icon(M[m][1]) +
          (m === "library" ? "المكتبة" : M[m][0]) +
          "</a>",
      )
      .join("") +
    '</nav><div class="row">' +
    round("theme", "تبديل المظهر", S.dark ? "sun" : "moon") +
    '<a href="#settings" class="round" aria-label="الإعدادات">' +
    icon("settings") +
    "</a></div></div>";
}
function home() {
  const bars = Array.from(
    { length: 94 },
    (_, i) =>
      '<i style="height:' +
      Math.round(
        6 +
          Math.abs(Math.sin(i * 7.4)) * Math.pow(Math.sin(i * 0.153), 6) * 100 +
          Math.abs(Math.cos(i * 0.3)) * 19,
      ) +
      'px"></i>',
  ).join("");
  return (
    '<section class="hero"><div class="art"><div class="wave">' +
    bars +
    '</div><img src="img/phones.svg" alt=""></div><div><div class="badge">' +
    icon("graduation-cap") +
    'جامعة بوليتكنك فلسطين • كلية الطب والعلوم الصحية</div><h1>أتقِن <span>المصطلحات الطبية</span></h1><p>استمع للنطق، تعلّم المعنى، واختبر نفسك خطوة بخطوة.</p><a href="#' +
    (S.run && !S.run.done ? "quiz" : "library") +
    '" class="btn">' +
    (S.run && !S.run.done ? "متابعة الاختبار" : "ابدأ التعلّم") +
    icon("arrow-left") +
    "</a></div></section>" +
    '<div class="row between section"><h2>أقسام التعلّم</h2>' +
    link("atlas", "الأطلس التشريحي", "layers") +
    '</div><div class="tiles">' +
    Object.keys(M)
      .slice(0, 6)
      .map((m) => {
        let [t, i, d, c] = M[m];
        return (
          '<a href="#' +
          m +
          '" class="' +
          c +
          '"><div class="row between"><span class="symbol">' +
          icon(i) +
          "</span>" +
          icon("arrow-left") +
          "</div><h3>" +
          t +
          "</h3><p>" +
          d +
          "</p></a>"
        );
      })
      .join("") +
    "</div>" +
    '<section class="panel"><div class="row between"><h3>تقدّمك في المادة</h3>' +
    link("stats", "كل الإحصائيات") +
    "</div>" +
    progressRow("المصطلحات التي تدرّبت عليها", db) +
    "</section>"
  );
}
function selectCh(anat = false) {
  let selected = anat ? S.systems : S.chs,
    a = anat ? systems : all;
  return (
    '<div class="row between"><h3>' +
    (anat ? "اختر الأجهزة" : "اختر الفصول") +
    "</h3>" +
    bt(
      "check:0",
      selected.length === a.length ? "إلغاء تحديد الكل" : "تحديد الكل",
      "",
      "link",
    ) +
    '</div><div class="chapters">' +
    a
      .map((v) => {
        let yes = selected.includes(v);
        return bt(
          "check:" + v,
          "<span>" +
            (anat ? sy(v) : v < 6 ? en(chapters[v]) : chapters[v]) +
            "</span>",
          yes ? "circle-check" : "",
          "chapter " + (yes ? "on" : ""),
          'aria-pressed="' +
            yes +
            '" title="' +
            (anat ? sy(v) : chapterNames[v]) +
            '"',
        );
      })
      .join("") +
    "</div>"
  );
}
function meta(r) {
  return (
    "<small>" +
    r.ch
      .map((v) => (v < 6 ? "فصل " + v : v === 6 ? "التشريح" : "الاختصارات"))
      .join(" · ") +
    " &nbsp; | &nbsp; " +
    en("PDF " + r.pages.join(", ")) +
    "</small>"
  );
}
const name = (r) => [r.t, ...(r.aliases || [])].join(", ");
function definition(r) {
  return (
    '<div class="stack"><div class="en">' +
    esc(r.m) +
    "</div><p>" +
    esc(r.a) +
    "</p>" +
    (r.root ? '<div class="en ext">Root · ' + en(r.root) + "</div>" : "") +
    (r.focus?.length
      ? '<div class="en ext">Word parts · ' + en(r.focus.join(" · ")) + "</div>"
      : "") +
    (r.parts ? '<div class="en ext">' + esc(r.parts) + "</div>" : "") +
    (r.forms?.length
      ? '<div class="row" dir="ltr">' +
        r.forms.map((f) => bt("say:" + f, en(f), "volume-2", "chip")).join("") +
        "</div>"
      : "") +
    (r.full
      ?.map((t) => '<div class="row" dir="ltr">' + play(t) + en(t) + "</div>")
      .join("") || "") +
    (r.notes
      ? Object.entries(r.notes)
          .map(
            ([p, [m, a]]) =>
              '<div class="ext">' +
              en("PDF " + p + " · " + m) +
              "<p>" +
              esc(a) +
              "</p></div>",
          )
          .join("")
      : "") +
    (r.literal === false ? "<small>شرح تعليمي من سياق المقرر</small>" : "") +
    "</div>"
  );
}
function examples(r) {
  return (
    (r.sentence
      ? '<div class="ext"><div class="row" dir="ltr">' +
        play(r.sentence) +
        en(r.sentence) +
        "</div><p>" +
        r.translation +
        "</p></div>"
      : "") +
    r.ex
      .map((id) => {
        let x = byId[id];
        return (
          '<div class="ext"><div class="row" dir="ltr">' +
          play(x.t) +
          "<b>" +
          en(x.t) +
          '</b></div><div class="en">' +
          esc(x.m) +
          "</div><p>" +
          esc(x.a) +
          "</p></div>"
        );
      })
      .join("")
  );
}
function card(r) {
  const det = (label, c, open) =>
    "<details " +
    (open ? "open" : "") +
    '><summary class="link">' +
    label +
    icon("chevron-down") +
    "</summary>" +
    c +
    "</details>";
  return (
    '<article class="box"><div class="row between"><small>' +
    kinds[r.k] +
    "</small>" +
    meta(r) +
    '</div><div class="row" dir="ltr"><h3>' +
    en(name(r)) +
    "</h3>" +
    play(r.t) +
    "</div>" +
    det("المعنى والترجمة", definition(r), S.show) +
    (r.ex.length || r.sentence ? det("الأمثلة", examples(r), S.examples) : "") +
    (r.num
      ? bt("atlas:" + r.pages[0], sy(r.pages[0]), "scan-line", "link")
      : "") +
    "</article>"
  );
}
const selected = () => db.filter((r) => r.ch.some((c) => S.chs.includes(c)));
const matches = (r, q) =>
  [
    name(r),
    r.a,
    r.m,
    r.sentence,
    ...r.ex.flatMap((id) => [byId[id].t, byId[id].a]),
  ].some((t) => t && norm(t).includes(q));
function cards() {
  let a = selected().filter(
    (r) => (!category || r.k === category) && matches(r, norm(query)),
  );
  return (
    '<div class="row between section"><h3>' +
    a.length +
    " مصطلحًا</h3>" +
    link("listen", "اختبر نفسك") +
    '</div><div class="grid">' +
    a.slice(0, limit).map(card).join("") +
    "</div>" +
    (a.length > limit
      ? '<div class="section center">' +
        bt("more", "عرض المزيد", "plus") +
        "</div>"
      : a.length
        ? ""
        : "<p>تحقق من اختيار الفصول أو غيّر كلمة البحث.</p>")
  );
}
const toggle = (k, t) =>
  '<label class="row"><input type="checkbox" data-pref="' +
  k +
  '" ' +
  (S[k] ? "checked" : "") +
  ">" +
  t +
  "</label>";
function library() {
  return (
    '<section class="panel">' +
    selectCh() +
    '<input class="search" dir="auto" type="search" placeholder="ابحث بالعربية أو الإنجليزية…" value="' +
    esc(query) +
    '"><div class="row between"><div class="row">' +
    speaker() +
    '<select id="cat" aria-label="نوع المصطلح">' +
    options(["", ...Object.keys(kinds)], category, [
      "جميع الأنواع",
      ...Object.values(kinds),
    ]) +
    '</select></div><div class="row">' +
    toggle("show", "إظهار المعنى") +
    toggle("examples", "إظهار الأمثلة") +
    '</div></div></section><div id="cards">' +
    cards() +
    "</div>"
  );
}
function pool() {
  if (page === "abbr") return abbr;
  if (pic(page)) return parts.filter((r) => S.systems.includes(r.pages[0]));
  let seen = new Set();
  return selected().filter((r) => {
    if (seen.has(r.sound)) return false;
    seen.add(r.sound);
    return true;
  });
}
function setup() {
  const n = pool().length;
  return (
    '<div class="panel">' +
    (page === "abbr"
      ? '<h3>اختر أسلوب التدريب</h3><div class="chapters">' +
        [...types, "F"]
          .map((m) =>
            bt(
              "sub:" + m,
              M[m][0],
              S.sub === m ? "circle-check" : "",
              "chapter " + (S.sub === m ? "on" : ""),
            ),
          )
          .join("") +
        "</div>"
      : selectCh(pic(page))) +
    '<hr><div class="row between"><h3>' +
    n +
    " سؤالًا متاحًا</h3>" +
    speaker() +
    '</div><div class="row">' +
    bt("custom:0", "الكل", "", "chip " + (!S.custom ? "on" : "")) +
    bt("custom:1", "عدد محدّد", "", "chip " + (S.custom ? "on" : "")) +
    (S.custom
      ? '<input id="count" type="number" min="1" max="' +
        n +
        '" inputmode="numeric" aria-label="عدد الأسئلة" value="' +
        Math.min(n, S.take) +
        '">'
      : "") +
    '</div><div class="row">' +
    bt("start", "ابدأ الاختبار", "shuffle", "btn", n ? "" : "disabled") +
    (S.run && !S.run.done ? link("quiz", "متابعة الجلسة المحفوظة") : "") +
    "</div></div>" +
    (pic(page) ? link("atlas") : "")
  );
}
function make(r, m, full) {
  if (m === "F") m = pick(types);
  return { id: r.id, m, full: full || (r.full ? pick(r.full) : undefined) };
}
function start(qs, mode, original = qs) {
  if (!qs.length) return;
  if (
    S.run &&
    !S.run.done &&
    page !== "quiz" &&
    !confirm("بدء جولة جديدة سيستبدل الجلسة غير المكتملة. هل تريد المتابعة؟")
  )
    return;
  S.run = {
    qs,
    mode,
    original,
    i: 0,
    answers: [],
    draft: {},
    locked: {},
    revealed: {},
    done: false,
  };
  save();
  zoom = 1;
  dx = dy = 0;
  if (page === "quiz") render();
  else location.hash = "quiz";
}
function begin() {
  const a = shuffle(pool()),
    n = S.custom ? Number($("#count").value) : a.length;
  if (!Number.isInteger(n) || n < 1 || n > a.length)
    return toast("أدخل عددًا صحيحًا من 1 إلى " + a.length);
  if (S.custom) S.take = n;
  const mode = page === "abbr" ? S.sub : page,
    qs = a.slice(0, n).map((r) => make(r, mode));
  if (mode === "F") {
    let order = [];
    for (const q of qs) {
      if (!order.length) order = shuffle(types);
      q.m = order.pop();
    }
  }
  if (mode === "write")
    qs.sort(
      (a, b) =>
        byId[a.id].pages[0] - byId[b.id].pages[0] ||
        byId[a.id].num - byId[b.id].num,
    );
  start(qs, mode);
}
const alt = (r) => [r.t, ...(r.aliases || [])];
function solution(q) {
  const r = byId[q.id];
  if (q.m === "listen") return r.num ? r.a : r.m;
  if (["B", "E", "D"].includes(q.m)) return name(r);
  if (["A", "C"].includes(q.m)) return r.full.join(" / ");
  if (q.m === "label") return "#" + r.num + " · " + r.t;
  return r.t;
}
function question(q) {
  const r = byId[q.id];
  if (["A", "C"].includes(q.m)) return name(r);
  if (["B", "D", "E"].includes(q.m)) return q.full;
  if (["image", "write"].includes(q.m)) return sy(r.pages[0]) + " #" + r.num;
  return r.t;
}
function check(q, value) {
  const r = byId[q.id],
    m = q.m;
  if (m === "label") return value === q.id;
  if (m === "D") return alt(r).includes(value.trim());
  let valid =
    m === "C"
      ? [...r.full, ...r.accept, r.m]
      : m === "write"
        ? [r.t, ...r.accept]
        : [solution(q)];
  return valid.map(norm).includes(norm(value));
}
function choices(q) {
  if (q.choices) return q.choices;
  const r = byId[q.id],
    m = q.m,
    answer = solution(q);
  let a =
    m === "image"
      ? parts.filter((x) => x.pages[0] === r.pages[0])
      : m === "listen"
        ? db.filter((x) => x.k === r.k)
        : abbr;
  const value = (x) => solution({ id: x.id, m });
  const words = (t) =>
    norm(t)
      .split(/[^a-z؀-ۿ]+/)
      .filter((w) => w.length > 2);
  const rank = (x) =>
    (x.pages.some((p) => r.pages.includes(p)) ? 3 : 0) +
    (x.ch.some((c) => r.ch.includes(c)) ? 2 : 0) +
    (x.t[0].toLowerCase() === r.t[0].toLowerCase() ? 2 : 0) +
    words(r.m).filter((w) => words(x.m).includes(w)).length * 2 -
    Math.abs(Math.log((value(x).length + 1) / (answer.length + 1))) * 2;
  let used = [r],
    opts = [answer];
  const ranks = new Map(a.map((x) => [x, rank(x)]));

  for (let x of shuffle(a).sort((a, b) => ranks.get(b) - ranks.get(a))) {
    if (
      m === "listen" &&
      used.some(
        (y) =>
          groups.some((g) => g.includes(norm(x.t)) && g.includes(norm(y.t))) ||
          Object.values(y.notes || {}).some((z) => norm(z[0]) === norm(x.m)),
      )
    )
      continue;
    if (
      used.some(
        (y) =>
          y.sound === x.sound ||
          norm(y.a) === norm(x.a) ||
          norm(value(y)) === norm(value(x)) ||
          y.full?.some((t) => x.full?.includes(t)) ||
          (m === "listen" &&
            words(y.m)[0] &&
            words(y.m)[0] === words(x.m)[0] &&
            [
              "kidney",
              "eye",
              "abdomen",
              "blood",
              "condition",
              "pertaining",
              "removal",
              "incision",
            ].includes(words(y.m)[0]) &&
            words(y.m).length < 3),
      )
    )
      continue;
    used.push(x);
    opts.push(value(x));
    if (opts.length === 4) break;
  }
  q.choices = shuffle(opts);
  save();
  return q.choices;
}
function record(q, v) {
  const u = S.run,
    r = byId[q.id],
    ok = check(q, v),
    mine = q.m === "label" ? "#" + byId[v].num + " · " + byId[v].t : v;
  const item = { q, ok, mine, answer: solution(q), date: Date.now() };
  u.answers.push(item);
  S.total++;
  if (ok) S.correct++;
  S.seen[q.id] = ok;
  const k = q.m + "|" + q.id;
  if (!ok) {
    const prev = S.errors[k];
    S.errors[k] = {
      ...item,
      count: (prev?.count || 0) + 1,
      attempts: [
        ...(prev?.attempts || []),
        { mine, date: item.date, question: question(q) },
      ],
    };
  }
  return item;
}
function counters(u) {
  const n = u.qs.length,
    d = u.answers.length,
    c = sum(u.answers, (a) => a.ok);
  return (
    '<div class="panel compact"><div class="row between"><b>' +
    M[u.mode][0] +
    "</b><span>" +
    pct(d, n) +
    "%</span></div>" +
    bar(d, n) +
    '<div class="row between"><span>أُنجز ' +
    d +
    " من " +
    n +
    '</span><span style="color:var(--good)">صحيح ' +
    c +
    '</span><span style="color:var(--red)">خطأ ' +
    (d - c) +
    "</span><span>متبقٍّ " +
    (n - d) +
    "</span></div></div>"
  );
}
function end() {
  const u = S.run;
  u.done = true;
  S.history.unshift({
    mode: u.mode,
    date: Date.now(),
    n: u.answers.length,
    c: sum(u.answers, (a) => a.ok),
  });
  save();
  render();
}
function answer(v) {
  const u = S.run,
    q = u.qs[u.i];
  if (u.done || u.answers.length > u.i) return;
  record(q, v);
  save();
  paintQuiz();
}
function next() {
  const u = S.run;
  u.i = u.answers.length;
  zoom = 1;
  dx = dy = 0;
  save();
  if (u.i === u.qs.length) end();
  else render();
}
function quiz() {
  const u = S.run;
  if (!u)
    return '<div class="panel">لا توجد جلسة محفوظة. ' + link("home") + "</div>";
  if (u.done) return result(u);
  const q = u.qs[u.i],
    r = byId[q.id],
    m = q.m,
    a = u.answers[u.i];
  if (m === "write") return sheet(u, r);
  const listen = m === "listen" || m === "E",
    write = m === "D" || m === "C";
  const desc = {
    A: "اختر المصطلح الكامل",
    B: "اختر الاختصار",
    C: "اكتب أحد المصطلحات الكاملة",
    D: "اكتب الاختصار مع مراعاة حالة الأحرف",
    E: "استمع واختر الاختصار",
    listen: "استمع واختر المعنى الصحيح",
    label: "اضغط على النقطة المطابقة للرسم",
    image: "ما اسم الجزء المرقّم؟",
  };
  let body =
    '<div class="stack"><p class="center">' +
    desc[m] +
    '</p><div class="prompt">' +
    (listen
      ? play(question(q))
      : m === "image"
        ? en("#" + r.num)
        : en(question(q))) +
    "</div>";
  if (write)
    body +=
      '<form class="stack"><input dir="ltr" class="field" id="typed" placeholder="Your answer" value="' +
      esc(a?.mine ?? u.draft[u.i]) +
      '" autocomplete="off" autocapitalize="off" spellcheck="false" autocorrect="off" ' +
      (a ? "disabled" : "required") +
      ">" +
      (a ? "" : '<button class="btn">تحقق</button>') +
      "</form>";
  else if (m !== "label")
    body +=
      '<div class="choices" dir="ltr">' +
      choices(q)
        .map((v, i) =>
          bt(
            "answer:" + i,
            "<span>" + "ABCD"[i] + "</span>" + en(v),
            "",
            "choice " +
              (a
                ? v === solution(q)
                  ? "right"
                  : v === a.mine
                    ? "wrong"
                    : ""
                : ""),
            a ? "disabled" : "",
          ),
        )
        .join("") +
      "</div>";
  if (a)
    body +=
      '<div class="ext ' +
      (a.ok ? "good" : "wrong") +
      '"><b>' +
      (a.ok ? "إجابة صحيحة" : "الإجابة الصحيحة") +
      " · " +
      en(a.answer) +
      '</b></div><div class="row between">' +
      bt(
        "next",
        u.i + 1 === u.qs.length ? "النتيجة" : "السؤال التالي",
        "arrow-left",
      ) +
      play(r.t) +
      '</div><h3 class="en">' +
      en(name(r)) +
      "</h3>" +
      definition(r) +
      meta(r);
  body += "</div>";
  return (
    counters(u) +
    '<div class="panel"><div class="row between">' +
    speaker() +
    link("home", "حفظ وخروج") +
    "</div>" +
    (pic(m)
      ? '<div class="split">' + diagram(r.pages[0], q, a) + body + "</div>"
      : body) +
    "</div>"
  );
}
function paintQuiz() {
  main.innerHTML = quiz();
  applyZoom();
}
function diagram(p, q, a) {
  const list = parts.filter((r) => r.pages[0] === p),
    raw = origUrls[p] && S.useOriginal,
    info = orig[p];
  const w = raw ? info.w : 600,
    h = raw ? info.h : 750,
    src = raw ? origUrls[p] : "img/" + p + ".svg";
  const label = q?.m === "label",
    study = !q,
    canHit = label && !a;
  let lines = "",
    markers = "",
    centers = [];
  for (const r of list) {
    const [x, y] = raw ? r.orig : r.pt;
    const [l, t, b, d] = info.masks[r.num - 1];
    let [u, v] = raw
      ? [l + b / 2, Math.max(15, Math.min(h - 15, t + d / 2))]
      : r.label;
    const active = q?.id === r.id && q.m !== "write";
    const color =
      a && active
        ? "#088451"
        : a && !a.ok && a.mine.startsWith("#" + r.num + " ·")
          ? "#c82b49"
          : active && !label
            ? "#de550c"
            : "#093e58";
    if (raw && study) continue;
    if (raw)
      lines +=
        '<rect x="' +
        l +
        '" y="' +
        t +
        '" width="' +
        b +
        '" height="' +
        d +
        '" fill="' +
        (p === 245 && r.num > 10
          ? r.num < 13
            ? "#36448a"
            : "#bd2458"
          : p === 279 && r.t === "Heart"
            ? "#f3bbb1"
            : "white") +
        '"/>';
    else if (!label)
      lines +=
        '<path d="M' +
        u +
        " " +
        v +
        " L" +
        x +
        " " +
        y +
        '" stroke="' +
        color +
        '" stroke-width="' +
        (active ? 3 : 1.2) +
        '"/><circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="4" fill="' +
        color +
        '"/>';
    if (label) {
      u = x;
      v = y;
    }
    centers.push([r.id, u, v]);
    const radius = label ? (active && a ? 13 : 8) : raw ? 11 : 16;
    markers +=
      '<g transform="translate(' +
      u +
      " " +
      v +
      ')" ' +
      (canHit
        ? 'data-hit="' +
          esc(r.id) +
          '" role="button" tabindex="0" aria-label="موضع ' +
          r.num +
          '"'
        : "") +
      '><circle r="' +
      radius +
      '" fill="' +
      (label && !a ? "#007d81" : color) +
      '" stroke="white" stroke-width="2"/>' +
      (label
        ? ""
        : '<text text-anchor="middle" y="5.5" font-weight="700" font-size="' +
          (raw ? 14 : 17) +
          '" fill="white">' +
          r.num +
          "</text>") +
      "</g>";
    if (study && !raw)
      markers +=
        '<text x="' +
        (u === 26 ? 49 : 551) +
        '" y="' +
        (v - 7) +
        '" text-anchor="' +
        (u === 26 ? "start" : "end") +
        '" font-size="13" font-weight="600" fill="#102e45" paint-order="stroke" stroke="white" stroke-width="3">' +
        esc(r.t) +
        "</text>";
  }
  return (
    '<div><div class="diagram"><svg viewBox="0 0 ' +
    w +
    " " +
    h +
    '" data-p="' +
    p +
    '" data-pts="' +
    esc(JSON.stringify(centers)) +
    '" data-active="' +
    !!canHit +
    '"><g id="viewport"><image href="' +
    src +
    '" width="' +
    w +
    '" height="' +
    h +
    '"/>' +
    lines +
    markers +
    '</g></svg></div><div class="tools">' +
    round("plus", "تكبير", "zoom-in") +
    round("minus", "تصغير", "zoom-out") +
    round("restore", "إعادة ضبط", "maximize") +
    "</div><small>" +
    sy(p) +
    " · PDF " +
    p +
    " · " +
    (raw ? "الرسم الأصلي" : "رسم تعليمي مبسّط") +
    "</small></div>"
  );
}
function applyZoom() {
  const vp = $("#viewport");
  if (!vp) return;
  const { width: w, height: h } = vp.ownerSVGElement.viewBox.baseVal;
  dx = Math.min((w * (zoom - 1)) / 2, Math.max((-w * (zoom - 1)) / 2, dx));
  dy = Math.min((h * (zoom - 1)) / 2, Math.max((-h * (zoom - 1)) / 2, dy));
  vp.setAttribute(
    "transform",
    "translate(" +
      ((w * (1 - zoom)) / 2 + dx) +
      " " +
      ((h * (1 - zoom)) / 2 + dy) +
      ") scale(" +
      zoom +
      ")",
  );
}
let pointers = new Map(),
  drag = false,
  startDist = 0,
  lastPos;
const dist = () => {
  let [a, b] = pointers.values();
  return Math.hypot(a.x - b.x, a.y - b.y);
};
function point(e, node) {
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(
    node.getScreenCTM().inverse(),
  );
}
main.onpointerdown = (e) => {
  const svg = e.target.closest(".diagram svg");
  if (!svg) return;
  svg.setPointerCapture(e.pointerId);
  lastPos = point(e, svg);
  pointers.set(e.pointerId, lastPos);
  if (pointers.size === 1) drag = false;
  else {
    drag = true;
    startDist = dist();
  }
};
main.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return;
  const svg = $(".diagram svg");
  if (!svg) return;
  const p = point(e, svg);
  pointers.set(e.pointerId, p);
  if (pointers.size > 1) {
    const d = dist();
    zoom = Math.min(5, Math.max(1, (zoom * d) / (startDist || 1)));
    startDist = d;
  } else {
    if (!drag && Math.hypot(p.x - lastPos.x, p.y - lastPos.y) < 6) return;
    drag = true;
    dx += p.x - lastPos.x;
    dy += p.y - lastPos.y;
  }
  lastPos = p;
  applyZoom();
};
main.onpointercancel = () => pointers.clear();
main.onpointerup = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  if (pointers.size) {
    lastPos = [...pointers.values()][0];
    return;
  }
  const svg = $(".diagram svg");
  if (drag || svg?.dataset.active !== "true") return;
  let p = point(e, $("#viewport"));
  let hits = JSON.parse(svg.dataset.pts)
    .map(([id, x, y]) => [Math.hypot(p.x - x, p.y - y), id])
    .sort((a, b) => a[0] - b[0]);
  if (hits[0][0] < Math.max(13, 24 / zoom)) answer(hits[0][1]);
  else toast("اختر إحدى النقاط الملوّنة. يمكنك التكبير لتحديدها بدقة.");
};
function sheet(u, r) {
  const p = r.pages[0],
    items = u.qs.filter((q) => q.m === "write" && byId[q.id].pages[0] === p),
    checked = u.answers.length > u.i;
  let fields = items
    .map((q) => {
      const x = byId[q.id],
        a = u.answers.find((a) => a.q.id === q.id),
        lock = u.locked[q.id],
        val = lock || a?.mine || u.draft[q.id] || "";
      return (
        '<div><label dir="ltr"><span class="index">' +
        x.num +
        '</span><input autocapitalize="off" autocomplete="off" spellcheck="false" autocorrect="off" data-field="' +
        esc(q.id) +
        '" class="' +
        (a ? (a.ok ? "right" : "wrong") : lock ? "right" : "") +
        '" value="' +
        esc(val) +
        '" ' +
        (a || lock ? "disabled" : "") +
        "></label>" +
        (u.revealed[q.id] || (a && !a.ok)
          ? '<div class="row" dir="ltr">' + play(x.t) + en(x.t) + "</div>"
          : "") +
        "</div>"
      );
    })
    .join("");
  return (
    counters(u) +
    '<div class="panel"><div class="row between"><h3>' +
    sy(p) +
    "</h3>" +
    link("home", "حفظ وخروج") +
    '</div><div class="split">' +
    diagram(p, { m: "write" }) +
    '<div class="stack"><p>اكتب الاسم بالإنجليزية بجوار كل رقم.</p><div class="sheet">' +
    fields +
    '</div><div class="row">' +
    (checked
      ? bt(
          "next",
          u.answers.length === u.qs.length ? "النتيجة" : "الجهاز التالي",
          "arrow-left",
        )
      : bt("grade", "تصحيح", "check") +
        bt("reveal", "إظهار الحل", "eye", "btn light")) +
    bt("restart", "إعادة الكل", "rotate-ccw", "link") +
    "</div></div></div></div>"
  );
}
function grade(reveal) {
  const u = S.run,
    p = byId[u.qs[u.i].id].pages[0];
  if (u.answers.length !== u.i) return;
  for (const q of u.qs.filter(
    (q) => q.m === "write" && byId[q.id].pages[0] === p,
  )) {
    if (reveal) {
      u.revealed[q.id] = true;
      continue;
    }
    const val = u.locked[q.id] || u.draft[q.id] || "";
    const a = record(q, val);
    if (a.ok) u.locked[q.id] = val;
  }
  save();
  paintQuiz();
}
function again(errorsOnly) {
  const u = S.run;
  let qs = errorsOnly
    ? u.answers.filter((a) => !a.ok).map((a) => a.q)
    : u.original;
  if (u.mode === "write" && errorsOnly) {
    const bad = new Set(qs.map((q) => byId[q.id].pages[0]));
    const retained = u.locked;
    start(
      u.original.filter((q) => bad.has(byId[q.id].pages[0])),
      u.mode,
      u.original,
    );
    S.run.locked = retained;
    save();
    paintQuiz();
    return;
  }
  qs = qs.map((q) =>
    make(
      byId[q.id],
      !errorsOnly && u.mode === "F" ? "F" : q.m,
      errorsOnly ? q.full : null,
    ),
  );
  const w = qs
    .filter((q) => q.m === "write")
    .sort(
      (a, b) =>
        byId[a.id].pages[0] - byId[b.id].pages[0] ||
        byId[a.id].num - byId[b.id].num,
    );
  start(
    [...w, ...shuffle(qs.filter((q) => q.m !== "write"))],
    u.mode,
    u.original,
  );
}
function errorCard(a, history = false) {
  let r = byId[a.q.id],
    q = a.q;
  return (
    '<article class="box"><div class="row between"><small>' +
    M[q.m][0] +
    (history ? " · " + a.count + " مرات" : "") +
    "</small>" +
    play(r.t) +
    (q.m === "E" ? play(q.full) : "") +
    '</div><h3 class="en">' +
    esc(question(q)) +
    '</h3><div class="ext wrong">إجابتك · ' +
    en(a.mine || "—") +
    '</div><div class="ext good">الصواب · ' +
    en(a.answer) +
    "</div>" +
    definition(r) +
    meta(r) +
    (r.num
      ? "<div>" +
        bt(
          "atlas:" + r.pages[0],
          sy(r.pages[0]) + " · " + r.num,
          "layers",
          "link",
        ) +
        "</div>"
      : "") +
    (history
      ? "<details><summary>المحاولات السابقة</summary>" +
        a.attempts
          .map(
            (x) =>
              "<p>" +
              new Date(x.date).toLocaleDateString("ar-EG") +
              " · " +
              en(x.question) +
              " ← " +
              en(x.mine || "—") +
              "</p>",
          )
          .join("") +
        "</details>" +
        bt("master:" + q.m + "|" + q.id, "أتقنته", "check", "btn light")
      : "") +
    "</article>"
  );
}
function result(u) {
  const bad = u.answers.filter((a) => !a.ok),
    n = u.answers.length,
    c = n - bad.length;
  return (
    '<section class="panel center"><h2>نتيجتك ' +
    pct(c, n) +
    "%</h2><p>" +
    c +
    " إجابة صحيحة من " +
    n +
    "</p>" +
    bar(c, n) +
    '<div class="row center">' +
    (bad.length ? bt("retry", "إعادة الأخطاء فقط", "refresh-ccw") : "") +
    bt("restart", "إعادة الاختبار كاملًا", "rotate-ccw", "btn light") +
    link("stats") +
    '</div></section><div class="grid">' +
    bad.map((a) => errorCard(a)).join("") +
    "</div>"
  );
}
function errors() {
  return Object.values(S.errors)
    .filter(
      (a) =>
        (!filter || a.q.m === filter) &&
        (!chapter || byId[a.q.id].ch.includes(chapter)),
    )
    .sort((a, b) => b.count - a.count);
}
function mistakes() {
  const a = errors(),
    m = ["", "listen", "image", "write", "label", ...types];
  return (
    '<div class="panel"><div class="row"><select id="testFilter" aria-label="الاختبار">' +
    options(
      m,
      filter,
      m.map((v) => (v ? M[v][0] : "كل الاختبارات")),
    ) +
    '</select><select id="chapterFilter" aria-label="الفصل">' +
    options([0, ...all], chapter, chapters) +
    "</select></div><h3>" +
    a.length +
    ' للمراجعة</h3><p>تُعرض الأخطاء الأكثر تكرارًا أولًا. اختر «أتقنته» لإزالة السؤال من القائمة.</p><div class="row">' +
    (a.length ? bt("review", "اختبار الأخطاء", "shuffle") : "") +
    bt("clear", "مسح سجل الأخطاء", "trash-2", "btn danger") +
    '</div></div><div class="grid">' +
    a.map((x) => errorCard(x, true)).join("") +
    "</div>"
  );
}
function progressRow(label, records) {
  const d = sum(records, (r) => r.id in S.seen);
  return (
    '<div><div class="statLine"><span>' +
    label +
    "</span>" +
    en(d + " / " + records.length + " · " + pct(d, records.length) + "%") +
    "</div>" +
    bar(d, records.length) +
    "</div>"
  );
}
function stats() {
  const needs = uniq(Object.values(S.errors).map((a) => a.q.id));
  return (
    '<div class="panel numbers">' +
    [
      ["المتاح", db.length],
      ["تدرّبت عليه", Object.keys(S.seen).length],
      ["أتقنته", sum(db, (r) => S.seen[r.id] && !needs.includes(r.id))],
      ["للمراجعة", needs.length],
      ["الدقّة", pct(S.correct, S.total) + "%"],
    ]
      .map(([t, v]) => "<div><b>" + v + "</b>" + t + "</div>")
      .join("") +
    '</div><p>الإتقان هنا يعني أن آخر إجابة صحيحة ولا يوجد سؤال معلّق للمصطلح في سجل الأخطاء.</p><div class="grid section"><div class="box"><h3>التدريب حسب الفصل</h3>' +
    all
      .map((c) =>
        progressRow(
          en(chapterNames[c]),
          db.filter((r) => r.ch.includes(c)),
        ),
      )
      .join("") +
    '</div><div class="box"><h3>التراكيب التشريحية</h3>' +
    systems
      .map((p) =>
        progressRow(
          sy(p),
          parts.filter((r) => r.pages[0] === p),
        ),
      )
      .join("") +
    '</div></div><div class="panel"><h3>نتائج الاختبارات</h3>' +
    (S.history
      .map(
        (h) =>
          '<div class="row between">' +
          M[h.mode][0] +
          "<small>" +
          new Date(h.date).toLocaleDateString("ar-EG") +
          "</small>" +
          en(h.c + " / " + h.n + " · " + pct(h.c, h.n) + "%") +
          "</div>",
      )
      .join("") || "<p>ستظهر هنا نتائج الجولات المكتملة.</p>") +
    "</div>" +
    bt("reset", "إعادة تعيين التقدم", "trash-2", "btn danger")
  );
}
function atlas() {
  return (
    '<div class="panel"><div class="row between"><select id="system" aria-label="الجهاز">' +
    options(systems, system, sys) +
    "</select>" +
    speaker() +
    link("image", "اختبر نفسك") +
    '</div><div class="split">' +
    diagram(system) +
    '<div class="sheet stack">' +
    parts
      .filter((r) => r.pages[0] === system)
      .map(
        (r) =>
          '<div class="row" dir="ltr"><b class="index">' +
          r.num +
          "</b>" +
          play(r.t) +
          "<div>" +
          en(r.t) +
          "<p>" +
          r.a +
          "</p></div></div>",
      )
      .join("") +
    "</div></div></div>" +
    link("settings", "استخدام رسومات نسختك من الكتاب")
  );
}
function settings() {
  return (
    '<div class="panel"><div class="row between">' +
    toggle("dark", "الوضع الداكن") +
    speaker() +
    '</div><p>أصوات عصبية أمريكية وبريطانية. اللهجة المحلية الدقيقة غير موثّقة. اختبر النطق قبل بدء التدريب.</p><div class="row" dir="ltr">' +
    play("cephalic") +
    " Cephalic " +
    play("-itis") +
    ' -itis</div><hr><h3>رسومات الكتاب الأصلية</h3><p>تستخدم النسخة العامة رسومات تعليمية مبسّطة. يمكنك اختيار ملف المقرر المطابق على جهازك لاستخدام صوره الأصلية محليًا. تتم قراءة الصور الست فقط ولا يُرفع أي ملف.</p><input type="file" id="source" accept="application/pdf">' +
    (origUrls[245]
      ? toggle("useOriginal", "استخدام الرسومات الأصلية") +
        bt("forget", "حذف الصور المحفوظة", "trash-2", "link")
      : "") +
    "<hr><h3>الدراسة دون اتصال</h3><p>تُحفظ ملفات النطق عند تشغيلها. لتنزيل جميع الأصوات، اترك هذه الصفحة مفتوحة حتى انتهاء الحفظ.</p>" +
    bt("download", "حفظ التسجيلات على الجهاز", "download") +
    '<p id="offline"></p><hr><h3>عن مِسمَع</h3><p>مورد تعليمي مستقل لطلبة كلية الطب والعلوم الصحية بجامعة بوليتكنك فلسطين. المرجع الوحيد للمادة هو Medical Terminology: A Short Course، الطبعة الثامنة، Davi-Ellen Chabner. الأرقام تتبع صفحات PDF. الشروح الموجزة والترجمات تعليمية، ولا تُعدّ مراجعة سريرية معتمدة.</p><a class="link" href="README.md">المصادر والتراخيص</a></div>' +
    bt("reset", "إعادة تعيين التقدم", "trash-2", "btn danger")
  );
}
async function originals(file) {
  if (!window.caches) return toast("يتطلب حفظ الصور اتصالًا آمنًا");
  const cache = await caches.open("masm3-private-plates-v1");
  let blobs = {};
  for (const p of systems) {
    const r = orig[p],
      path = new URL("private/" + p, location.href).href;
    if (file) {
      const b = file.slice(r.start, r.start + r.len, "image/jpeg");
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await b.arrayBuffer()),
        ),
        (v) => v.toString(16).padStart(2, "0"),
      ).join("");
      if (digest !== r.hash)
        return toast("هذا الملف لا يطابق نسخة المقرر المحددة.");
      blobs[p] = b;
    } else {
      const res = await cache.match(path);
      if (!res) return;
      blobs[p] = await res.blob();
    }
  }
  for (const p of systems) {
    if (file)
      await cache.put(
        new URL("private/" + p, location.href),
        new Response(blobs[p]),
      );
    origUrls[p] = URL.createObjectURL(blobs[p]);
  }
  if (file) {
    S.useOriginal = true;
    save();
    toast("تم حفظ الرسومات الست محليًا");
  }
}
async function download(b) {
  if (!window.caches) return toast("الحفظ غير مدعوم هنا");
  b.disabled = true;
  let cache = await caches.open("masm3-audio-v1"),
    urls = [0, 1, 2, 3].flatMap((i) =>
      uniq(Object.values(sounds)).map((h) => "audio/" + i + "/" + h + ".mp3"),
    ),
    failed = 0;
  for (let i = 0; i < urls.length; i += 5) {
    if (!b.isConnected) break;
    await Promise.all(
      urls.slice(i, i + 5).map(async (url) => {
        try {
          if (!(await cache.match(url))) await cache.add(url);
        } catch {
          failed++;
        }
      }),
    );
    if ($("#offline"))
      $("#offline").textContent =
        Math.min(i + 5, urls.length) +
        " / " +
        urls.length +
        " · تعذّر حفظ " +
        failed;
  }
  b.disabled = false;
}
function render() {
  player.pause();
  page = location.hash.slice(1) || "home";
  if (
    ![
      "home",
      "library",
      "quiz",
      "settings",
      "atlas",
      "mistakes",
      "stats",
      "abbr",
      "listen",
      "image",
      "write",
      "label",
    ].includes(page)
  )
    page = "home";
  topbar();
  let fn =
    { home, library, quiz, settings, atlas, mistakes, stats }[page] || setup;
  main.innerHTML =
    (["home", "quiz"].includes(page)
      ? ""
      : '<div class="row between"><h1>' +
        M[page][0] +
        "</h1>" +
        link("home", "الرئيسية", "arrow-left") +
        "</div>") + fn();
  applyZoom();
  window.scrollTo(0, 0);
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const [act, ...rest] = b.dataset.act.split(":"),
    v = rest.join(":"),
    u = S.run;
  switch (act) {
    case "theme":
      S.dark = !S.dark;
      save();
      topbar();
      if (page === "settings") render();
      return;
    case "say":
      return say(v);
    case "check": {
      const k = pic(page) ? "systems" : "chs",
        list = pic(page) ? systems : all;
      S[k] = +v
        ? S[k].includes(+v)
          ? S[k].filter((x) => x !== +v)
          : [...S[k], +v]
        : S[k].length === list.length
          ? []
          : [...list];
      limit = 24;
      break;
    }
    case "more":
      limit += 24;
      $("#cards").innerHTML = cards();
      return;
    case "custom":
      S.custom = !!+v;
      break;
    case "sub":
      S.sub = v;
      break;
    case "start":
      return begin();
    case "answer":
      return answer(u.qs[u.i].choices[+v]);
    case "next":
      return next();
    case "grade":
      return grade(false);
    case "reveal":
      return grade(true);
    case "retry":
      return again(true);
    case "restart":
      if (u.done || confirm("هل تريد مسح إجابات هذه الجولة والبدء من جديد؟"))
        again(false);
      return;
    case "master":
      S.seen[S.errors[v].q.id] = true;
      delete S.errors[v];
      break;
    case "clear":
      if (confirm("مسح سجل الأخطاء بالكامل؟")) S.errors = {};
      break;
    case "reset":
      if (
        confirm(
          "حذف كل التقدم والأخطاء والنتائج والجلسة المحفوظة من هذا الجهاز؟",
        )
      )
        S = {
          ...defaults(),
          dark: S.dark,
          voice: S.voice,
          useOriginal: S.useOriginal,
        };
      break;
    case "review": {
      const qs = errors().map((a) => make(byId[a.q.id], a.q.m, a.q.full));
      const w = qs.filter((q) => q.m === "write"),
        other = qs.filter((q) => q.m !== "write");
      w.sort(
        (a, b) =>
          byId[a.id].pages[0] - byId[b.id].pages[0] ||
          byId[a.id].num - byId[b.id].num,
      );
      return start(
        [...w, ...shuffle(other)],
        filter || (other.length ? "mistakes" : "write"),
      );
    }
    case "atlas":
      system = +v;
      location.hash = "atlas";
      return;
    case "plus":
      zoom = Math.min(zoom * 1.35, 5);
      applyZoom();
      return;
    case "minus":
      zoom = Math.max(zoom / 1.35, 1);
      applyZoom();
      return;
    case "restore":
      zoom = 1;
      dx = dy = 0;
      applyZoom();
      return;
    case "download":
      return download(b);
    case "forget":
      await caches.delete("masm3-private-plates-v1");
      Object.values(origUrls).forEach((url) => URL.revokeObjectURL(url));
      origUrls = {};
      S.useOriginal = false;
      break;
  }
  save();
  render();
});
main.onkeydown = (e) => {
  if (e.target.dataset.hit && ["Enter", " "].includes(e.key)) {
    e.preventDefault();
    answer(e.target.dataset.hit);
  }
};
main.onsubmit = (e) => {
  e.preventDefault();
  if ($("#typed")?.value.trim()) answer($("#typed").value);
};
main.oninput = (e) => {
  const t = e.target;
  if (t.matches(".search")) {
    query = t.value;
    limit = 24;
    $("#cards").innerHTML = cards();
    return;
  }
  if (t.dataset.field || t.id === "typed") {
    S.run.draft[t.dataset.field ?? S.run.i] = t.value;
    save();
  }
};
main.onchange = async (e) => {
  const t = e.target,
    k = t.dataset.pref;
  if (k) {
    S[k] = t.type === "checkbox" ? t.checked : +t.value;
    save();
    if (k === "voice") {
      player.pause();
      return;
    }
  }
  if (t.id === "system") {
    system = +t.value;
    zoom = 1;
    dx = dy = 0;
  }
  if (t.id === "cat") {
    category = t.value;
    limit = 24;
  }
  if (t.id === "testFilter") filter = t.value;
  if (t.id === "chapterFilter") chapter = +t.value;
  if (t.id === "source" && t.files.length)
    try {
      await originals(t.files[0]);
    } catch {
      toast("تعذّر حفظ الصور محليًا");
    }
  if (t.id === "count") return;
  if (k || t.tagName === "SELECT" || t.id === "source") render();
};
async function init() {
  const [terms, anatomy, ab, bank, config, plates, exclusions] =
    await Promise.all(
      [
        "terms",
        "anatomy",
        "abbreviations",
        "sounds",
        "modes",
        "originals",
        "exclusions",
      ].map((n) => fetch("data/" + n + ".json").then((r) => r.json())),
    );
  db = [...terms, ...anatomy, ...ab];
  byId = Object.fromEntries(db.map((r) => [r.id, r]));
  groups = exclusions;
  M = config;
  sounds = bank;
  abbr = ab;
  parts = anatomy.filter((r) => r.num);
  orig = plates;
  if (window.caches)
    try {
      await originals();
    } catch {}
  window.onhashchange = () => {
    zoom = 1;
    dx = dy = 0;
    pointers.clear();
    render();
  };
  render();
  if ("serviceWorker" in navigator)
    navigator.serviceWorker
      .register("./sw.js")
      .catch(() => toast("التخزين دون اتصال غير متاح"));
}
init().catch((e) => {
  console.error(e);
  main.textContent =
    "تعذّر تحميل بيانات المقرر. تحقق من الاتصال وأعد تحميل الصفحة.";
});
