/* ================== Английский: колоды карточек как в Anki ==================
   Колоды (каждая — отдельный файл, грузится только когда её открыли):
   «4000 Essential» (en.js), «Math» (en-math.js), «Programmer» (en-prog.js).
   В каждой колоде три режима:
   1. «Повторение» — карточки, у которых подошёл срок (и те, что в изучении);
   2. «Новые слова» — следующие по порядку, N в день или без лимита; «Уже знаю» пропускает знакомое;
   3. «Все мои слова» — свободная тренировка по всему пройденному, расписание не меняет.
   Интервалы — упрощённый алгоритм Anki (SM-2): Снова / Трудно / Хорошо / Легко.
   Состояние карточки: S.en.c[ключ] = [срок (день), интервал в днях, лёгкость×100, повторений, забываний].
   Ключ карточки: номер в колоде с буквой колоды впереди («m12», «p5»); у 4000 Essential буквы нет («123»).
   Так же устроены остальные поля: S.en.nd[буква+день] — сколько новых начато, S.en.cfg["n"+буква] — норма.
   Интервал 0 — карточка ещё в изучении (вернётся сегодня).
   Очки: только в неделю, которая выбрана за английский (язык недели, см. playLang в index.html).
   Тогда в «Повторении» и «Новых словах» перед ответом нужно выбрать перевод из четырёх: очки даёт только эта проверка,
   потому что оценку «Снова / Хорошо / Легко» человек ставит себе сам и её легко накрутить. */

ICONS.en = '<path d="M4 5h9M4 12h7M4 19h9M4 5v14"/><path d="M15 19v-7m0 2a3 3 0 0 1 6 0v5"/>';
const EN_BOOK = 600;
const EN_PER_DAY = [5, 10, 20, 30, 50, 0]; // 0 — без лимита
const EN_BATCH = 20; // сколько новых за один заход, если лимита нет или норма уже пройдена
const EN_DECKS = [
  { id: "e", px: "", title: "4000", full: "4000 Essential English Words", sub: "Общие слова, 6 книг", file: "en.js", glob: "EN_WORDS", total: 3600 },
  { id: "m", px: "m", title: "Math", full: "Math English", sub: "Математика на английском", file: "en-math.js", glob: "EN_MATH" },
  { id: "p", px: "p", title: "Programmer", full: "Programmer English", sub: "Английский программиста: база", file: "en-prog.js", glob: "EN_PROG" },
];
const EN_BY = Object.fromEntries(EN_DECKS.map((d) => [d.id, d]));

function enState() {
  S.en = S.en && typeof S.en === "object" ? S.en : {};
  S.en.c = S.en.c || {}; S.en.nd = S.en.nd || {}; S.en.d = S.en.d || {}; S.en.cfg = S.en.cfg || {};
  return S.en;
}
const enDk = () => EN_BY[enState().cfg.dk] || EN_DECKS[0]; // открытая колода
const enRaw = (dk) => window[dk.glob];
const enList = (dk) => { const r = enRaw(dk); return !r ? null : Array.isArray(r) ? r : r.w; };
const enTotal = (dk) => { const l = enList(dk); return l ? l.length : dk.total || 0; };
// разделы колоды: книги у 4000, темы у остальных → [{ t, en, from, to }]
function enSecs(dk) {
  const r = enRaw(dk); if (!r) return [];
  if (Array.isArray(r)) return [...Array(Math.ceil(r.length / EN_BOOK))].map((_, b) => ({ t: `Книга ${b + 1}`, en: "", from: b * EN_BOOK, to: Math.min(r.length, (b + 1) * EN_BOOK) }));
  let from = 0;
  return r.s.map(([en, t, n]) => { const s = { t, en, from, to: from + n }; from += n; return s; });
}
const enSecOf = (dk, i) => enSecs(dk).find((s) => i >= s.from && i < s.to);
// карточка принадлежит колоде, если её ключ — буква колоды и номер
const enOwn = (dk, k) => (dk.px ? k[0] === dk.px && /^\d+$/.test(k.slice(1)) : /^\d+$/.test(k));
const enOwnKeys = (dk) => Object.keys(enState().c).filter((k) => enOwn(dk, k));
const enCard = (dk, i) => enState().c[dk.px + i];

function enPerDay(dk = enDk()) { const n = enState().cfg["n" + dk.px]; return n === 0 ? Infinity : n || 10; }
const enAuto = () => enState().cfg.a !== 0;
const enNewToday = (dk = enDk()) => enState().nd[dk.px + dayKey()] || 0;
function enDueIds(dk = enDk()) {
  const t = dayKey(), c = enState().c;
  return enOwnKeys(dk).filter((k) => c[k][0] <= t).sort((a, b) => (c[b][1] === 0) - (c[a][1] === 0) || (c[a][0] < c[b][0] ? -1 : 1)).map((k) => +k.slice(dk.px.length));
}
function enNewIds(dk, n, skip) {
  const c = enState().c, total = enTotal(dk), r = [];
  for (let i = 0; i < total && r.length < n; i++) if (!c[dk.px + i] && !(skip && skip.includes(i))) r.push(i);
  return r;
}
const enSeen = (dk = enDk()) => enOwnKeys(dk).length;
// для меню: сколько ждёт по всем колодам (работает и до загрузки слов).
// Новые считаем только в колодах, которые уже начаты, и только если у них есть дневная норма.
function enWaiting() {
  if (!S) return 0;
  return EN_DECKS.reduce((sum, dk) => {
    const seen = enSeen(dk); if (!seen) return sum;
    const left = enPerDay(dk) - enNewToday(dk);
    return sum + enDueIds(dk).length + (isFinite(left) ? Math.max(0, Math.min(left, enTotal(dk) - seen)) : 0);
  }, 0);
}

/* ---------- «уже знаю» ----------
   Знакомое слово не тратит дневную норму новых: сразу получает длинный интервал
   (от 20 до 180 дней, вразброс, чтобы знакомые не вернулись все в один день)
   и изредка приходит в повторение на проверку. Забыл — «Снова», и оно снова в изучении. */
function enMarkKnown(dk, idx) {
  const d = 20 + Math.floor(Math.random() * 161);
  enState().c[dk.px + idx] = [dayKey(addDays(nowDate(), d)), d, 250, 1, 0];
}
function enMarkSec(si) {
  const dk = enDk(), s = enSecs(dk)[si]; if (!s) return;
  let n = 0;
  for (let i = s.from; i < s.to; i++) if (!enCard(dk, i)) n++;
  if (!n) return;
  const name = dk.px ? `темы «${s.t}»` : `книги ${si + 1}`;
  if (!confirm(`Отметить ${n} ${plural(n, "слово", "слова", "слов")} ${name} как знакомые?\n\nОни не будут приходить как новые. Иногда, по несколько штук в день, они будут попадать в повторение на проверку. Слова, которые ты уже учишь, не изменятся.`)) return;
  for (let i = s.from; i < s.to; i++) if (!enCard(dk, i)) enMarkKnown(dk, i);
  save(); renderEn(); toast(`${s.t}: отмечено ${n} ${plural(n, "слово", "слова", "слов")}`);
}

/* ---------- очки и проверка ---------- */
const EN_SET = 10;       // заход из стольких новых слов, угаданных с первой попытки, даёт бонус как раздел
const EN_SET_DAILY = 2;  // таких бонусов в день
const enScoring = () => typeof playLang === "function" && playLang() === "en";
// какие карточки сегодня уже проверялись: 1 — верно, 2 — ошибка. За одну карточку очки только раз в день.
function enTouched() { const st = enState(), t = dayKey(); if (!st.t || st.t.d !== t) st.t = { d: t, k: {} }; return st.t.k; }
// четыре варианта перевода: верный и три из того же раздела, не похожие на него по словам
function enOptions(dk, idx) {
  const list = enList(dk), ru = list[idx][4], sec = enSecOf(dk, idx);
  const words = (x) => x.toLowerCase().split(/[^а-яёa-z0-9]+/).filter((w) => w.length >= 4);
  const mine = new Set(words(ru)), pick = [];
  const ok = (i) => i !== idx && !pick.includes(i) && list[i][4] !== ru && !pick.some((j) => list[j][4] === list[i][4]) && !words(list[i][4]).some((w) => mine.has(w));
  const from = sec ? sec.from : 0, to = sec ? sec.to : list.length;
  for (let n = 0; pick.length < 3 && n < 300; n++) {
    const i = n < 150 ? from + Math.floor(Math.random() * (to - from)) : Math.floor(Math.random() * list.length);
    if (ok(i)) pick.push(i);
  }
  return shuffle([idx, ...pick]);
}
// ответ на проверку: pick — номер выбранного слова или -1 («Не помню»)
function enCheck(pick) {
  const r = route, dk = enRouteDk(), idx = r.q[r.i], key = dk.px + idx, c = enCard(dk, idx), tk = enTouched();
  const ok = pick === idx;
  let xp = 0;
  if (!tk[key]) {
    if (ok && !c) { // новое слово, угадано с первой попытки
      bump("w", 1, "en"); r.firstOk = (r.firstOk || 0) + 1;
      if ((todayLog().w || 0) <= NEW_DAILY) xp = addXP(PTS.word, "en");
    } else if (ok && c[0] <= dayKey()) { // слово пришло в свой срок и вспомнено
      bump("r", 1, "en");
      if ((todayLog().rp || 0) < REVIEW_DAILY) { xp = addXP(PTS.review, "en"); if (xp) bump("rp", 1, "en"); }
    }
    tk[key] = ok ? 1 : 2;
  }
  if (!ok) r.miss = (r.miss || 0) + 1;
  r.xp = (r.xp || 0) + xp;
  r.chk = { pick, ok, xp }; r.open = true;
  save(); renderEnc();
}
// бонусы в конце захода, как за раздел и за чистое повторение в казахском
function enSessionBonus(r) {
  if (!enScoring() || r.mode === "all") return;
  const lg = todayLog();
  if (r.mode === "new" && (r.firstOk || 0) >= EN_SET && (lg.eu || 0) < EN_SET_DAILY) {
    const b = addXP(PTS.unit + (r.miss ? 0 : PTS.unitClean), "en");
    if (b) { bump("eu", 1, "en"); bump("u", 1, "en"); r.bonus = (r.bonus || 0) + b; r.xp = (r.xp || 0) + b; }
  }
  if (r.mode === "due" && r.done >= 10 && !r.miss && !lg.ec) {
    const b = addXP(PTS.reviewClean, "en");
    if (b) { bump("ec", 1, "en"); r.bonus = (r.bonus || 0) + b; r.xp = (r.xp || 0) + b; }
  }
  save();
}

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

/* ---------- загрузка колоды по требованию ---------- */
function enLoad(dk) {
  if (enRaw(dk) || dk.loading) return;
  dk.loading = true;
  const s = document.createElement("script"); s.src = dk.file;
  s.onload = () => { dk.loading = false; if (route && (route.name === "en" || route.name === "enc")) render(); };
  s.onerror = () => { dk.loading = false; toast("Не удалось загрузить слова. Нужен интернет при первом входе."); };
  document.head.appendChild(s);
}

/* ---------- обзор колоды ---------- */
function renderEn() {
  const dk = enDk(), list = enList(dk);
  const switcher = `<div class="tabs" style="margin:2px 0 10px">${EN_DECKS.map((d) => `<button data-endk="${d.id}" class="${d === dk ? "on" : ""}">${d.title}</button>`).join("")}</div>`;
  const head = `<div class="top"><button class="back" data-act="home">←</button><h1>English</h1></div>${switcher}`;
  if (!list) { enLoad(dk); $app.innerHTML = `${head}<p class="muted center" style="margin-top:40px">Загружаю колоду ${esc(dk.title)}…</p>`; return; }
  const st = enState(), due = enDueIds(dk).length, lim = enPerDay(dk), left = Math.max(0, lim - enNewToday(dk)), seen = enSeen(dk), today = st.d[dayKey()] || 0;
  const unseen = list.length - seen, all = enOwnKeys(dk).filter((k) => st.c[k][3] > 0).length;
  const deck = (mode, title, sub, n, primary, label) => `<button class="card endeck ${n ? "" : "off"}" data-en="${mode}" ${n ? "" : "disabled"}><div class="grow"><b>${title}</b><div class="small muted">${sub}</div></div><div class="encount ${primary ? "hot" : ""}">${label || n}</div></button>`;
  // новые: при лимите — остаток нормы; норма пройдена или лимита нет — можно брать ещё пачками
  const newSub = !unseen ? "Все слова колоды уже начаты"
    : !isFinite(lim) ? `Без лимита, по ${EN_BATCH} за заход. Сегодня начато: ${enNewToday(dk)}`
    : left ? `Сегодня ещё ${left} из ${lim}` : `Норма ${lim} пройдена. Можно взять ещё ${EN_BATCH}`;
  const newLabel = !unseen ? 0 : !isFinite(lim) ? Math.min(EN_BATCH, unseen) : left ? Math.min(left, unseen) : "+" + Math.min(EN_BATCH, unseen);
  const secs = enSecs(dk).map((s, si) => {
    let n = 0; for (let i = s.from; i < s.to; i++) if (enCard(dk, i)) n++;
    const size = s.to - s.from;
    return `<div><div class="row small"><span class="grow">${esc(s.t)}${s.en ? ` <span class="muted">· ${esc(s.en)}</span>` : ""}</span><span class="muted">${n} / ${size}</span>${n < size ? `<button class="linkbtn small" data-ensec="${si}">Знаю всю</button>` : ""}</div><div class="bar"><i style="width:${(n / size) * 100}%"></i></div></div>`;
  }).join("");
  const pts = enScoring()
    ? `<div class="card small" style="margin-top:10px;border-color:var(--brand)"><b>Неделя за английский.</b> В повторении и новых словах сначала выбери перевод: верный ответ с первой попытки даёт очки (новое слово +${PTS.word}, слово в свой срок +${PTS.review}).</div>`
    : langLocked() ? `<div class="card small muted" style="margin-top:10px">Эта неделя за казахский: английский пока без очков. Выбрать английский можно в начале следующей недели, на главной.</div>` : langCard();
  $app.innerHTML = `${head}
    <p class="small muted" style="margin-top:-2px">${esc(dk.full)} · ${esc(dk.sub)}</p>
    ${pts}
    <div class="chips">
      <div class="chip"><b>${seen}</b><span>из ${list.length} начато</span></div>
      <div class="chip"><b>${today}</b><span>карточек сегодня</span></div>
      <div class="chip"><b>${all}</b><span>в моих словах</span></div>
    </div>
    <div style="display:grid;gap:10px;margin-top:12px">
      ${deck("due", "1. Повторение", due ? "Подошёл срок: повтори, пока не забыл" : "На сегодня всё повторено", due, true)}
      ${deck("new", "2. Новые слова", newSub, unseen, false, newLabel)}
      ${deck("all", "3. Все мои слова", "Тренировка по всему пройденному, расписание не меняется", all)}
    </div>
    <h2>Настройки</h2>
    <div class="card">
      <b>Новых слов в день</b> <span class="small muted">в колоде ${esc(dk.title)}</span>
      <div class="tabs" style="margin:10px 0 12px">${EN_PER_DAY.map((n) => `<button data-enn="${n}" class="${lim === (n || Infinity) ? "on" : ""}">${n || "∞"}</button>`).join("")}</div>
      <div class="small muted" style="margin:-4px 0 12px">∞ — без лимита. На карточке нового слова есть кнопка «Уже знаю»: такое слово не тратит норму.</div>
      <div class="row"><div class="grow"><b>Озвучивать слово сразу</b><div class="small muted">Голос телефона, американское произношение</div></div><button class="btn ghost" style="width:auto;padding:9px 14px" data-ena="1">${enAuto() ? "Вкл" : "Выкл"}</button></div>
    </div>
    <h2>${dk.px ? "Темы" : "Книги"}</h2>
    <div class="card" style="display:grid;gap:12px">${secs}
      <div class="small muted">Новые слова идут по порядку${dk.px ? " тем, от простого к сложному" : ""}. «Знаю всю» отмечает ещё не начатые слова как знакомые: они не придут как новые, а будут изредка проверяться в повторении.</div></div>
    <div class="card small muted" style="margin-top:10px;display:grid;gap:6px">
      <div>Как в Anki: смотришь слово, вспоминаешь значение, открываешь ответ и честно оцениваешь себя. «Снова» — карточка вернётся через минуту, «Хорошо» и «Легко» — через несколько дней, и каждый раз интервал растёт.</div>
      <div>На обороте: перевод, значение на простом английском и пример. У каждой колоды своё расписание и своя норма. Очки за английский идут в неделю, выбранную за английский.</div>
    </div>`;
}

/* ---------- сессия ---------- */
function startEn(mode) {
  const dk = enDk(), st = enState();
  let q;
  if (mode === "due") q = enDueIds(dk);
  else if (mode === "new") { const left = enPerDay(dk) - enNewToday(dk); q = enNewIds(dk, isFinite(left) && left > 0 ? left : EN_BATCH); }
  else q = shuffle(enOwnKeys(dk).filter((k) => st.c[k][3] > 0).map((k) => +k.slice(dk.px.length))).slice(0, 50);
  if (!q.length) return toast("Здесь пока пусто");
  go({ name: "enc", dk: dk.id, mode, q, i: 0, open: false, done: 0, again: 0 });
  enAutoSpeak();
}
const enRouteDk = () => EN_BY[route.dk] || EN_DECKS[0];
function enAutoSpeak() { const r = route; if (enAuto() && r && r.name === "enc" && r.q[r.i] !== undefined) enSpeak(enList(enRouteDk())[r.q[r.i]][0]); }
function renderEnc() {
  const r = route, dk = enRouteDk(), list = enList(dk);
  if (!list) return renderEn();
  const idx = r.q[r.i];
  if (idx === undefined) {
    if (!r.ended) { r.ended = true; enSessionBonus(r); }
    const more = r.mode === "new" && enNewIds(dk, 1).length;
    $app.innerHTML = `<div class="top"><button class="back" data-act="m-en">←</button><h1>Готово!</h1></div>
      <div class="card center"><div class="badge-ic" style="margin-top:6px">${ic("check")}</div><b>Карточек пройдено: ${r.done}</b>${r.known ? `<div class="small muted">Отмечено знакомыми: ${r.known}</div>` : ""}
      ${r.xp ? `<div style="font-size:34px;font-weight:800;color:var(--gold);margin-top:6px">+${r.xp}</div><div class="small muted">${r.bonus ? `в том числе бонус +${r.bonus} · ` : ""}за неделю: ${weekXP(S.days)}</div>` : ""}
      <div class="small muted" style="margin:4px 0 12px">${r.mode === "all" ? "Тренировка не меняет расписание" : "Следующие повторения уже запланированы"}</div>
      ${more ? `<button class="btn" data-en="new" style="margin-bottom:8px">Ещё новые слова</button>` : ""}
      <button class="btn ${more ? "ghost" : ""}" data-act="m-en">К колодам</button></div>`;
    return;
  }
  const [word, ipa, meaning, ex, ru] = list[idx], c = enCard(dk, idx);
  const left = r.q.length - r.i, sec = enSecOf(dk, idx);
  const tag = !c || c[1] === 0 ? (c ? "изучаю" : "новое") : `интервал ${c[1]} д`;
  const checking = enScoring() && r.mode !== "all";
  if (checking && !r.open && (!r.opts || r.opts.i !== r.i)) r.opts = { i: r.i, list: enOptions(dk, idx) };
  const chk = r.open && r.chk;
  $app.innerHTML = `
    <div class="top"><button class="back" data-act="m-en">✕</button><div class="progress"><i style="width:${(r.i / r.q.length) * 100}%"></i></div><span class="small muted">${left}</span></div>
    <div class="card encard">
      <div class="small muted row"><span class="grow">${dk.px ? esc(dk.title) + " · " : ""}${esc(sec ? sec.t : "")} · №${idx + 1}</span><span>${tag}</span></div>
      <div class="enword ${word.length > 14 ? "long" : ""}">${esc(word)}</div>
      <div class="row" style="justify-content:center;gap:10px"><span class="muted">${esc(ipa ? "[" + ipa + "]" : "")}</span><button class="btn ghost ensnd" data-ens="${esc(word)}" aria-label="Послушать">${ic("volume")}</button></div>
      ${r.open ? `<div class="enback">
        ${chk ? `<div class="enres ${chk.ok ? "ok" : "bad"}">${chk.ok ? `Верно${chk.xp ? `, +${chk.xp}` : ""}` : chk.pick < 0 ? "Не вспомнил(а)" : `Неверно: ${esc(list[chk.pick][4])}`}</div>` : ""}
        ${ru ? `<div class="enru">${esc(ru)}</div>` : ""}
        <div class="enmean">${esc(meaning)} <button class="linkbtn" data-ens="${esc(meaning)}">${ic("volume")}</button></div>
        <div class="enex">${enHi(ex)} <button class="linkbtn" data-ens="${esc(ex)}">${ic("volume")}</button></div>
      </div>` : ""}
    </div>
    <div class="engrade">${checking && !r.open ? `<div class="enopts">${r.opts.list.map((i, n) => `<button class="btn ghost" data-enchk="${i}">${n + 1}. ${esc(list[i][4])}</button>`).join("")}
        <div class="g2"><button class="btn ghost" data-enchk="-1">Не помню</button>${r.mode === "new" && !c ? `<button class="btn ghost" data-eng="known">Уже знаю</button>` : `<span></span>`}</div></div>`
      : chk && !chk.ok ? `<button class="btn" data-eng="1">Дальше (карточка вернётся)</button>`
      : !r.open ? (r.mode === "new" && !c ? `<div class="g2"><button class="btn ghost" data-eng="known">Уже знаю</button><button class="btn" data-eng="open">Показать ответ</button></div>` : `<button class="btn" data-eng="open">Показать ответ</button>`)
      : r.mode === "all" ? `<div class="g2"><button class="btn ghost" data-eng="1">Ещё раз</button><button class="btn" data-eng="3">Знаю</button></div>`
      : `<div class="g4">${[[1, "Снова", "bad"], [2, "Трудно", ""], [3, "Хорошо", "ok"], [4, "Легко", "easy"]].map(([g, t, cl]) => `<button class="${cl}" data-eng="${g}"><b>${t}</b><span>${enIvlLabel(c, g)}</span></button>`).join("")}</div>`}</div>`;
}
// «Уже знаю» на новой карточке: слово уходит в знакомые, а в конец захода встаёт следующее новое
function enKnown() {
  const r = route, dk = enRouteDk(), idx = r.q[r.i];
  enMarkKnown(dk, idx);
  const next = enNewIds(dk, 1, r.q); if (next.length) r.q.push(next[0]);
  r.known = (r.known || 0) + 1; r.i++; r.open = false; r.chk = null;
  save(); renderEnc(); window.scrollTo(0, 0); enAutoSpeak();
}
function enGrade(g) {
  const r = route, dk = enRouteDk(), idx = r.q[r.i], key = dk.px + idx, st = enState(), t = dayKey();
  if (r.mode !== "all") {
    if (!st.c[key]) st.nd[dk.px + t] = (st.nd[dk.px + t] || 0) + 1; // новое слово начато сегодня
    st.c[key] = enNext(st.c[key], g);
    st.d = Object.fromEntries(Object.entries(st.d).filter(([k]) => k >= dayKey(addDays(nowDate(), -30))));
    st.d[t] = (st.d[t] || 0) + 1;
  }
  const again = r.mode === "all" ? g === 1 : st.c[key][1] === 0;
  if (again) { r.q.splice(Math.min(r.q.length, r.i + (g === 2 ? 6 : 3)), 0, idx); r.again++; }
  r.done++; r.i++; r.open = false; r.chk = null;
  save(); renderEnc(); window.scrollTo(0, 0); enAutoSpeak();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t || !S) return;
  const d = t.dataset;
  if (d.ens !== undefined) return enSpeak(d.ens);
  if (d.en) return startEn(d.en);
  if (d.endk) { enState().cfg.dk = d.endk; save(); return renderEn(); }
  if (d.enn !== undefined) { enState().cfg["n" + enDk().px] = +d.enn; save(); return renderEn(); }
  if (d.ensec !== undefined) return enMarkSec(+d.ensec);
  if (d.ena) { enState().cfg.a = enAuto() ? 0 : 1; save(); return renderEn(); }
  if (d.enchk !== undefined && route && route.name === "enc" && !route.open) return enCheck(+d.enchk);
  if (d.eng && route && route.name === "enc") { if (d.eng === "open") { route.open = true; return renderEnc(); } if (d.eng === "known") return enKnown(); return enGrade(+d.eng); }
});
// с компьютера: пробел — показать ответ, 1–4 — оценка, K — уже знаю; в проверке 1–4 — вариант, 0 — не помню
document.addEventListener("keydown", (e) => {
  if (!route || route.name !== "enc" || route.q[route.i] === undefined) return;
  if (enScoring() && route.mode !== "all") {
    if (!route.open) {
      if (/^[1-4]$/.test(e.key) && route.opts) return enCheck(route.opts.list[+e.key - 1]);
      if (e.key === "0") return enCheck(-1);
      if ((e.key === "k" || e.key === "л") && route.mode === "new" && !enCard(enRouteDk(), route.q[route.i])) return enKnown();
      return; // пробелом ответ не открыть: сначала проверка
    }
    else if (route.chk && !route.chk.ok) { if (e.key === "1" || e.key === " " || e.key === "Enter") { e.preventDefault(); enGrade(1); } return; }
  }
  if (!route.open && (e.key === " " || e.key === "Enter")) { e.preventDefault(); route.open = true; return renderEnc(); }
  if (!route.open && (e.key === "k" || e.key === "л") && route.mode === "new" && !enCard(enRouteDk(), route.q[route.i])) return enKnown();
  if (route.open && /^[1-4]$/.test(e.key)) { const g = +e.key; if (route.mode === "all" && g !== 1 && g !== 3) return; enGrade(g); }
});
