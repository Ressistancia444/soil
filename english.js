/* ================== Английский: 4000 Essential English Words ==================
   Карточки как в Anki. Три колоды:
   1. «Повторение» — карточки, у которых подошёл срок (и те, что в изучении);
   2. «Новые слова» — следующие по порядку книги, N в день (настраивается);
   3. «Все мои слова» — свободная тренировка по всему пройденному, расписание не меняет.
   Интервалы — упрощённый алгоритм Anki (SM-2): Снова / Трудно / Хорошо / Легко.
   Состояние карточки: S.en.c[номер] = [срок (день), интервал в днях, лёгкость×100, повторений, забываний].
   Интервал 0 — карточка ещё в изучении (вернётся сегодня).
   Очков в соревновании английский пока не даёт: оценку ставишь себе сам. */

ICONS.en = '<path d="M4 5h9M4 12h7M4 19h9M4 5v14"/><path d="M15 19v-7m0 2a3 3 0 0 1 6 0v5"/>';
const EN_BOOK = 600;
const EN_PER_DAY = [5, 10, 15, 20, 30];

function enState() {
  S.en = S.en && typeof S.en === "object" ? S.en : {};
  S.en.c = S.en.c || {}; S.en.nd = S.en.nd || {}; S.en.d = S.en.d || {}; S.en.cfg = S.en.cfg || {};
  return S.en;
}
const enPerDay = () => enState().cfg.n || 10;
const enAuto = () => enState().cfg.a !== 0;
const enNewToday = () => enState().nd[dayKey()] || 0;
function enDueIds() {
  const t = dayKey(), c = enState().c;
  return Object.keys(c).filter((k) => c[k][0] <= t).sort((a, b) => (c[b][1] === 0) - (c[a][1] === 0) || (c[a][0] < c[b][0] ? -1 : 1)).map(Number);
}
function enNewIds(n) {
  const c = enState().c, total = window.EN_WORDS ? window.EN_WORDS.length : 3600, r = [];
  for (let i = 0; i < total && r.length < n; i++) if (!c[i]) r.push(i);
  return r;
}
const enSeen = () => Object.keys(enState().c).length;
// для меню: сколько ждёт (работает и до загрузки списка слов)
function enWaiting() { return S ? enDueIds().length + Math.max(0, enPerDay() - enNewToday()) : 0; }

/* ---------- интервалы ---------- */
function enNext(c, g) { // g: 1 снова, 2 трудно, 3 хорошо, 4 легко → новое состояние
  let [, ivl, ease, reps, lapses] = c || [dayKey(), 0, 250, 0, 0];
  if (ivl === 0) { ivl = g === 3 ? 1 : g === 4 ? 4 : 0; if (g === 4) ease += 15; }
  else if (g === 1) { lapses++; ease = Math.max(130, ease - 20); ivl = 0; }
  else if (g === 2) { ivl = Math.max(ivl + 1, Math.round(ivl * 1.2)); ease = Math.max(130, ease - 15); }
  else if (g === 3) ivl = Math.max(ivl + 1, Math.round((ivl * ease) / 100));
  else { const good = Math.max(ivl + 1, Math.round((ivl * ease) / 100)); ivl = Math.max(good + 1, Math.round(((ivl * ease) / 100) * 1.3)); ease += 15; }
  ivl = Math.min(ivl, 3650);
  return [dayKey(addDays(nowDate(), ivl)), ivl, ease, reps + 1, lapses];
}
function enIvlLabel(c, g) {
  const n = enNext(c, g)[1];
  if (n === 0) return g === 1 ? "<1 мин" : "<10 мин";
  if (n < 30) return `${n} д`;
  if (n < 365) return `${Math.round(n / 30)} мес`;
  return `${(n / 365).toFixed(1).replace(".0", "")} г`;
}

/* ---------- озвучка ---------- */
function enSpeak(text) {
  if (!("speechSynthesis" in window) || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\*/g, "")), vs = speechSynthesis.getVoices();
  u.lang = "en-US"; u.rate = 0.9;
  const v = vs.find((x) => /^en[-_]US/i.test(x.lang)) || vs.find((x) => /^en/i.test(x.lang)); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
const enHi = (s) => esc(s).replace(/\*([^*]+)\*/g, "<b>$1</b>"); // *слово* → выделено

/* ---------- загрузка списка слов по требованию ---------- */
function enLoad() {
  if (window.EN_WORDS || enLoad.started) return;
  enLoad.started = true;
  const s = document.createElement("script"); s.src = "en.js";
  s.onload = () => { if (route && (route.name === "en" || route.name === "enc")) render(); };
  s.onerror = () => { enLoad.started = false; toast("Не удалось загрузить слова. Нужен интернет при первом входе."); };
  document.head.appendChild(s);
}

/* ---------- обзор колод ---------- */
function renderEn() {
  if (!window.EN_WORDS) { enLoad(); $app.innerHTML = `<div class="top"><button class="back" data-act="home">←</button><h1>English</h1></div><p class="muted center" style="margin-top:40px">Загружаю 3600 слов…</p>`; return; }
  const st = enState(), due = enDueIds().length, left = Math.max(0, enPerDay() - enNewToday()), seen = enSeen(), today = st.d[dayKey()] || 0;
  const all = Object.keys(st.c).filter((k) => st.c[k][3] > 0).length;
  const deck = (mode, title, sub, n, primary) => `<button class="card endeck ${n ? "" : "off"}" data-en="${mode}" ${n ? "" : "disabled"}><div class="grow"><b>${title}</b><div class="small muted">${sub}</div></div><div class="encount ${primary ? "hot" : ""}">${n}</div></button>`;
  const books = [...Array(6)].map((_, b) => { let n = 0; for (let i = b * EN_BOOK; i < (b + 1) * EN_BOOK; i++) if (st.c[i]) n++; return n; });
  $app.innerHTML = `
    <div class="top"><button class="back" data-act="home">←</button><h1>English</h1></div>
    <p class="small muted" style="margin-top:-6px">4000 Essential English Words · карточки как в Anki</p>
    <div class="chips">
      <div class="chip"><b>${seen}</b><span>из ${window.EN_WORDS.length} начато</span></div>
      <div class="chip"><b>${today}</b><span>карточек сегодня</span></div>
      <div class="chip"><b>${all}</b><span>в моих словах</span></div>
    </div>
    <div style="display:grid;gap:10px;margin-top:12px">
      ${deck("due", "1. Повторение", due ? "Подошёл срок: повтори, пока не забыл" : "На сегодня всё повторено", due, true)}
      ${deck("new", "2. Новые слова", left ? `Сегодня ещё ${left} из ${enPerDay()}` : "Новые на сегодня пройдены, приходи завтра", left)}
      ${deck("all", "3. Все мои слова", "Тренировка по всему пройденному, расписание не меняется", all)}
    </div>
    <h2>Настройки</h2>
    <div class="card">
      <b>Новых слов в день</b>
      <div class="tabs" style="margin:10px 0 12px">${EN_PER_DAY.map((n) => `<button data-enn="${n}" class="${enPerDay() === n ? "on" : ""}">${n}</button>`).join("")}</div>
      <div class="row"><div class="grow"><b>Озвучивать слово сразу</b><div class="small muted">Голос телефона, американское произношение</div></div><button class="btn ghost" style="width:auto;padding:9px 14px" data-ena="1">${enAuto() ? "Вкл" : "Выкл"}</button></div>
    </div>
    <h2>Книги</h2>
    <div class="card" style="display:grid;gap:10px">${books.map((n, b) => `<div><div class="row small"><span class="grow">Книга ${b + 1}</span><span class="muted">${n} / ${EN_BOOK}</span></div><div class="bar"><i style="width:${(n / EN_BOOK) * 100}%"></i></div></div>`).join("")}</div>
    <div class="card small muted" style="margin-top:10px;display:grid;gap:6px">
      <div>Как в Anki: смотришь слово, вспоминаешь значение, открываешь ответ и честно оцениваешь себя. «Снова» — карточка вернётся через минуту, «Хорошо» и «Легко» — через несколько дней, и каждый раз интервал растёт.</div>
      <div>На обороте: перевод, значение на простом английском и пример. Очков в семейном соревновании английский пока не даёт.</div>
    </div>`;
}

/* ---------- сессия ---------- */
function startEn(mode) {
  const st = enState();
  let q;
  if (mode === "due") q = enDueIds();
  else if (mode === "new") q = enNewIds(Math.max(0, enPerDay() - enNewToday()));
  else q = shuffle(Object.keys(st.c).filter((k) => st.c[k][3] > 0).map(Number)).slice(0, 50);
  if (!q.length) return toast("Здесь пока пусто");
  go({ name: "enc", mode, q, i: 0, open: false, done: 0, again: 0 });
  enAutoSpeak();
}
function enAutoSpeak() { const r = route; if (enAuto() && r && r.name === "enc" && r.q[r.i] !== undefined) enSpeak(window.EN_WORDS[r.q[r.i]][0]); }
function renderEnc() {
  const r = route;
  if (!window.EN_WORDS) return renderEn();
  const idx = r.q[r.i];
  if (idx === undefined) {
    $app.innerHTML = `<div class="top"><button class="back" data-act="m-en">←</button><h1>Готово!</h1></div>
      <div class="card center"><div class="badge-ic" style="margin-top:6px">${ic("check")}</div><b>Карточек пройдено: ${r.done}</b>
      <div class="small muted" style="margin:4px 0 12px">${r.mode === "all" ? "Тренировка не меняет расписание" : "Следующие повторения уже запланированы"}</div>
      <button class="btn" data-act="m-en">К колодам</button></div>`;
    return;
  }
  const [word, ipa, meaning, ex, ru] = window.EN_WORDS[idx], c = enState().c[idx];
  const left = r.q.length - r.i, book = Math.floor(idx / EN_BOOK) + 1;
  const tag = !c || c[1] === 0 ? (c ? "изучаю" : "новое") : `интервал ${c[1]} д`;
  $app.innerHTML = `
    <div class="top"><button class="back" data-act="m-en">✕</button><div class="progress"><i style="width:${(r.i / r.q.length) * 100}%"></i></div><span class="small muted">${left}</span></div>
    <div class="card encard">
      <div class="small muted row"><span class="grow">Книга ${book} · №${idx + 1}</span><span>${tag}</span></div>
      <div class="enword">${esc(word)}</div>
      <div class="row" style="justify-content:center;gap:10px"><span class="muted">${esc(ipa ? "[" + ipa + "]" : "")}</span><button class="btn ghost ensnd" data-ens="${esc(word)}" aria-label="Послушать">${ic("volume")}</button></div>
      ${r.open ? `<div class="enback">
        ${ru ? `<div class="enru">${esc(ru)}</div>` : ""}
        <div class="enmean">${esc(meaning)} <button class="linkbtn" data-ens="${esc(meaning)}">${ic("volume")}</button></div>
        <div class="enex">${enHi(ex)} <button class="linkbtn" data-ens="${esc(ex)}">${ic("volume")}</button></div>
      </div>` : ""}
    </div>
    <div class="engrade">${!r.open ? `<button class="btn" data-eng="open">Показать ответ</button>`
      : r.mode === "all" ? `<div class="g2"><button class="btn ghost" data-eng="1">Ещё раз</button><button class="btn" data-eng="3">Знаю</button></div>`
      : `<div class="g4">${[[1, "Снова", "bad"], [2, "Трудно", ""], [3, "Хорошо", "ok"], [4, "Легко", "easy"]].map(([g, t, cl]) => `<button class="${cl}" data-eng="${g}"><b>${t}</b><span>${enIvlLabel(c, g)}</span></button>`).join("")}</div>`}</div>`;
}
function enGrade(g) {
  const r = route, idx = r.q[r.i], st = enState(), t = dayKey();
  if (r.mode !== "all") {
    if (!st.c[idx]) st.nd[t] = (st.nd[t] || 0) + 1; // новое слово начато сегодня
    st.c[idx] = enNext(st.c[idx], g);
    st.d = Object.fromEntries(Object.entries(st.d).filter(([k]) => k >= dayKey(addDays(nowDate(), -30))));
    st.d[t] = (st.d[t] || 0) + 1;
  }
  const again = r.mode === "all" ? g === 1 : st.c[idx][1] === 0;
  if (again) { r.q.splice(Math.min(r.q.length, r.i + (g === 2 ? 6 : 3)), 0, idx); r.again++; }
  r.done++; r.i++; r.open = false;
  save(); renderEnc(); window.scrollTo(0, 0); enAutoSpeak();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t || !S) return;
  const d = t.dataset;
  if (d.ens !== undefined) return enSpeak(d.ens);
  if (d.en) return startEn(d.en);
  if (d.enn) { enState().cfg.n = +d.enn; save(); return renderEn(); }
  if (d.ena) { enState().cfg.a = enAuto() ? 0 : 1; save(); return renderEn(); }
  if (d.eng && route && route.name === "enc") { if (d.eng === "open") { route.open = true; return renderEnc(); } return enGrade(+d.eng); }
});
// с компьютера: пробел — показать ответ, 1–4 — оценка
document.addEventListener("keydown", (e) => {
  if (!route || route.name !== "enc" || route.q[route.i] === undefined) return;
  if (!route.open && (e.key === " " || e.key === "Enter")) { e.preventDefault(); route.open = true; return renderEnc(); }
  if (route.open && /^[1-4]$/.test(e.key)) { const g = +e.key; if (route.mode === "all" && g !== 1 && g !== 3) return; enGrade(g); }
});
