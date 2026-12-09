/* ================== Тренажёры ==================
   Первый тренажёр — числа: цены в магазине, номер телефона (как диктует таксист).
   Два режима:
   - «Понять»: видишь число словами по-казахски, набираешь цифры;
   - «Сказать»: видишь цифры, собираешь слова в правильном порядке.
   Пока без голоса: текст. Голос добавим позже. */

ICONS.num = '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>';

const NUM_ONES = ["", "бір", "екі", "үш", "төрт", "бес", "алты", "жеті", "сегіз", "тоғыз"];
const NUM_TENS = ["", "он", "жиырма", "отыз", "қырық", "елу", "алпыс", "жетпіс", "сексен", "тоқсан"];
const NUM_RU = { "нөл": 0, "жүз": 100, "мың": 1000, "миллион": 1e6 };
NUM_ONES.forEach((w, i) => w && (NUM_RU[w] = i));
NUM_TENS.forEach((w, i) => w && (NUM_RU[w] = i * 10));
// слова, которые легко перепутать: их подмешиваем в режиме «Сказать»
const NUM_LOOKALIKE = { "жеті": "жетпіс", "жетпіс": "жеті", "тоғыз": "тоқсан", "тоқсан": "тоғыз", "сегіз": "сексен", "сексен": "сегіз", "алты": "алпыс", "алпыс": "алты", "бес": "елу", "елу": "бес", "үш": "отыз", "отыз": "үш", "төрт": "қырық", "қырық": "төрт", "екі": "жиырма", "жиырма": "екі", "бір": "он", "он": "бір", "жүз": "мың", "мың": "жүз" };

function kzUnder1000(n) { // 0..999 → слова
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), o = n % 10, w = [];
  if (h) { if (h > 1) w.push(NUM_ONES[h]); w.push("жүз"); }
  if (t) w.push(NUM_TENS[t]);
  if (o) w.push(NUM_ONES[o]);
  return w;
}
// Число по частям: [[слова, значение]]. 5955 → [["бес мың", 5000], ["тоғыз жүз", 900], ["елу", 50], ["бес", 5]]
function kzParts(n) {
  if (n === 0) return [["нөл", 0]];
  const parts = [], th = Math.floor(n / 1000), r = n % 1000;
  if (th) parts.push([(th > 1 ? kzUnder1000(th).join(" ") + " " : "") + "мың", th * 1000]);
  const h = Math.floor(r / 100), t = Math.floor((r % 100) / 10), o = r % 10;
  if (h) parts.push([(h > 1 ? NUM_ONES[h] + " " : "") + "жүз", h * 100]);
  if (t) parts.push([NUM_TENS[t], t * 10]);
  if (o) parts.push([NUM_ONES[o], o]);
  return parts;
}
const kzNum = (n) => kzParts(n).map((p) => p[0]).join(" ");
const fmtNum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// Телефон: 8 707 123 45 67 — так и диктуют, группами
function phoneGroups(digits) { return [digits.slice(0, 1), digits.slice(1, 4), digits.slice(4, 7), digits.slice(7, 9), digits.slice(9, 11)]; }
function groupWords(g) { // «045» → «нөл қырық бес», «00» → «нөл нөл»
  const lead = g.match(/^0*/)[0].length, rest = g.slice(lead);
  return [...Array(Math.min(lead, g.length)).fill("нөл"), ...(rest ? [kzNum(+rest)] : [])].join(" ");
}
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const PREFIX = ["700", "701", "702", "705", "707", "708", "747", "771", "775", "776", "777", "778"];

const NUM_LEVELS = [
  { id: "n100", title: "До 100", sub: "жиырма бес, тоқсан тоғыз", gen: () => rnd(11, 99) },
  { id: "n1000", title: "Сотни", sub: "тоғыз жүз елу бес", gen: () => rnd(100, 999) },
  { id: "price", title: "Цены", sub: "бес мың тоғыз жүз елу бес теңге", gen: () => { const r = Math.random(); return r < .4 ? rnd(20, 999) * 10 : r < .7 ? rnd(200, 9999) * 5 : rnd(1000, 99999); }, money: true },
  { id: "phone", title: "Номер телефона", sub: "сегіз, жеті жүз жеті, жүз жиырма үш…", phone: true },
];
const TR_PER = 10;        // вопросов за подход
const TR_DAILY = 15;      // очков за тренажёры в день, не больше (1 очко за верный ответ с первой попытки)

function makeNumItem(lv) {
  if (lv.phone) {
    const d = "8" + PREFIX[rnd(0, PREFIX.length - 1)] + String(rnd(0, 9999999)).padStart(7, "0");
    const groups = phoneGroups(d);
    return { answer: d, groups, words: groups.map(groupWords) };
  }
  const n = lv.gen();
  return { answer: String(n), n, words: kzParts(n).map((p) => p[0]) };
}

function renderTrainers() {
  const best = S.trainers || {};
  $app.innerHTML = `
    <div class="top"><button class="back" data-act="home">←</button><h1>Тренажёры</h1></div>
    <h2 style="margin-top:6px">Числа и цены</h2>
    <p class="small muted" style="margin-top:-4px">Как в магазине или в такси: сначала учимся понимать число, потом говорить его сами.</p>
    ${noPtsNote("kz")}
    ${NUM_LEVELS.map((lv) => `<div class="card trlv">
      <div class="row"><div class="round-ic">${ic("num")}</div><div class="grow"><b>${lv.title}</b><div class="small muted">${esc(lv.sub)}</div></div>${best[lv.id] ? `<span class="small muted">лучший: ${best[lv.id]}/${TR_PER}</span>` : ""}</div>
      <div class="trbtns"><button class="btn" data-ntr="${lv.id}" data-mode="hear" ${lv.phone ? 'style="grid-column:1/-1"' : ""}>Понять</button>${lv.phone ? "" : `<button class="btn ghost" data-ntr="${lv.id}" data-mode="say">Сказать</button>`}</div>
    </div>`).join("")}
    <h2>Шпаргалка</h2>
    <div class="card numcheat">
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<div><b>${i}</b> ${i ? NUM_ONES[i] : "нөл"}</div>`).join("")}
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<div><b>${i * 10}</b> ${NUM_TENS[i]}</div>`).join("")}
      <div><b>100</b> жүз</div><div><b>1000</b> мың</div>
    </div>
    <div class="card small" style="margin-top:10px;display:grid;gap:6px">
      <div>Число говорят от больших частей к меньшим, как пишут цифры: <b>бес мың</b> (5000) <b>тоғыз жүз</b> (900) <b>елу</b> (50) <b>бес</b> (5) = 5955.</div>
      <div>Множитель стоит перед словом: <b>екі жүз</b> = 2 × 100, <b>он екі мың</b> = 12 × 1000. Просто <b>жүз</b> или <b>мың</b> значит 100 или 1000.</div>
      <div>Номер телефона диктуют группами: 8 · 707 · 123 · 45 · 67, каждая группа как отдельное число.</div>
      <div class="muted">Очки: +1 за верный ответ с первой попытки, не больше ${TR_DAILY} в день.</div>
    </div>`;
}

function startNumTr(id, mode) {
  const lv = NUM_LEVELS.find((x) => x.id === id);
  const r = { name: "numtr", lv: id, mode, items: [...Array(TR_PER)].map(() => makeNumItem(lv)), i: 0, input: "", state: null, right: 0, xp: 0 };
  if (mode === "say") numSaySetup(r);
  go(r);
}
function numSaySetup(r) {
  const it = r.items[r.i]; if (!it) return;
  const extra = shuffle([...new Set(it.words.flatMap((p) => p.split(" ")).map((w) => NUM_LOOKALIKE[w]).filter((w) => w && !it.words.join(" ").split(" ").includes(w)))]).slice(0, 3);
  r.target = it.words.join(" ").split(" ");
  r.pool = shuffle([...r.target, ...extra]).map((t, k) => ({ t, k })); r.placed = [];
}

function breakdown(it, lv) {
  if (lv.phone) return `<div class="nbreak">${it.groups.map((g, i) => `<span><b>${g}</b><i>${esc(it.words[i])}</i></span>`).join("")}</div>`;
  return `<div class="nbreak">${kzParts(it.n).map(([w, v]) => `<span><b>${fmtNum(v)}</b><i>${esc(w)}</i></span>`).join(`<em>+</em>`)}</div>`;
}

function renderNumTr() {
  const r = route, lv = NUM_LEVELS.find((x) => x.id === r.lv), it = r.items[r.i];
  if (!it) {
    S.trainers = S.trainers || {}; if (r.right > (S.trainers[lv.id] || 0)) { S.trainers[lv.id] = r.right; save(); }
    $app.innerHTML = `<div class="top"><button class="back" data-act="m-trainers">←</button><h1>${esc(lv.title)}</h1></div>
      <div class="card center"><div class="badge-ic" style="margin-top:6px">${ic("num")}</div><b>Верно: ${r.right} из ${r.items.length}</b>
      <div class="small muted" style="margin:4px 0 12px">${r.xp ? `+${r.xp} ${plural(r.xp, "очко", "очка", "очков")}` : "Очки за тренажёры на сегодня уже получены или ответы были с ошибкой"}</div>
      <button class="btn" data-ntr="${lv.id}" data-mode="${r.mode}">Ещё раз</button><div style="height:8px"></div>
      <button class="btn ghost" data-act="m-trainers">К тренажёрам</button></div>`;
    return;
  }
  const top = `<div class="top"><button class="back" data-act="m-trainers">←</button><div class="progress"><i style="width:${(r.i / r.items.length) * 100}%"></i></div><span class="small muted">${r.i + 1}/${r.items.length}</span></div>`;
  const fb = r.state ? `<div class="fb ${r.state}"><b>${r.state === "ok" ? "Дұрыс!" : "Правильно так:"}</b>${breakdown(it, lv)}</div><button class="btn" data-trn="next">Дальше</button>` : "";
  if (r.mode === "hear") {
    const shown = lv.phone ? it.words.join(", ") : it.words.join(" ") + (lv.money ? " теңге" : "");
    const typed = lv.phone ? phoneGroups(r.input.padEnd(11, "·")).join(" ") : (r.input ? fmtNum(r.input) : "") + (lv.money ? " ₸" : "");
    $app.innerHTML = `${top}
      <div class="card quizq" style="margin-top:0"><div class="label">${lv.phone ? "Тебе диктуют номер" : lv.money ? "Продавец говорит" : "Какое это число?"}</div><div class="big" style="font-size:24px">${esc(shown)}</div></div>
      <div class="numshow ${r.state || ""}">${esc(typed) || `<span class="muted">набери цифрами</span>`}</div>
      ${r.state ? fb : `<div class="numpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-key="${d}">${d}</button>`).join("")}<button data-key="del" aria-label="Стереть">⌫</button><button data-key="0">0</button><button data-key="ok" class="go" ${r.input ? "" : "disabled"}>${ic("check")}</button></div>`}`;
  } else {
    const placed = r.placed.map((k) => r.pool.find((p) => p.k === k));
    $app.innerHTML = `${top}
      <div class="card quizq" style="margin-top:0"><div class="label">${lv.money ? "Скажи цену по-казахски" : "Собери число по-казахски"}</div><div class="big" style="font-size:34px">${fmtNum(it.n)}${lv.money ? " ₸" : ""}</div></div>
      <div class="slot ${r.state || ""}">${placed.map((p) => `<button class="tile" data-trback="${p.k}" ${r.state ? "disabled" : ""}>${esc(p.t)}</button>`).join("") || `<span class="small muted">Нажимай на слова по порядку, от больших частей к меньшим</span>`}</div>
      ${r.state ? fb : `<div class="pool">${r.pool.map((p) => `<button class="tile ${r.placed.includes(p.k) ? "used" : ""}" data-trput="${p.k}">${esc(p.t)}</button>`).join("")}</div>
      <button class="btn" data-trn="check" ${r.placed.length ? "" : "disabled"}>Проверить</button>`}`;
  }
}

function numCheck() {
  const r = route, it = r.items[r.i];
  const got = r.mode === "hear" ? r.input : r.placed.map((k) => r.pool.find((p) => p.k === k).t).join(" ");
  const ok = r.mode === "hear" ? (it.groups ? got === it.answer : String(+got) === it.answer) : got === r.target.join(" ");
  r.state = ok ? "ok" : "bad";
  if (ok) {
    r.right++;
    const today = (S.log || {})[dayKey()] || {};
    if ((today.t || 0) < TR_DAILY) { const g = addXP(1); if (g) { bump("t"); r.xp += g; } }
  }
  save(); renderNumTr();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  const d = t.dataset;
  if (d.ntr) return startNumTr(d.ntr, d.mode);
  if (!route || route.name !== "numtr") return;
  const r = route, lv = NUM_LEVELS.find((x) => x.id === r.lv);
  if (d.key !== undefined && !r.state) {
    if (d.key === "del") r.input = r.input.slice(0, -1);
    else if (d.key === "ok") return r.input && numCheck();
    else if (r.input.length < (lv.phone ? 11 : 7)) r.input += d.key;
    return renderNumTr();
  }
  if (d.trput !== undefined && !r.state) { r.placed.push(+d.trput); return renderNumTr(); }
  if (d.trback !== undefined && !r.state) { r.placed = r.placed.filter((k) => k !== +d.trback); return renderNumTr(); }
  if (d.trn === "check") return numCheck();
  if (d.trn === "next") { r.i++; r.input = ""; r.state = null; if (r.mode === "say") numSaySetup(r); renderNumTr(); return window.scrollTo(0, 0); }
});
// с компьютера можно набирать цифры клавиатурой
document.addEventListener("keydown", (e) => {
  if (!route || route.name !== "numtr" || route.mode !== "hear") return;
  const r = route, lv = NUM_LEVELS.find((x) => x.id === r.lv);
  if (r.state) { if (e.key === "Enter") { e.preventDefault(); document.querySelector('[data-trn="next"]')?.click(); } return; }
  if (/^\d$/.test(e.key) && r.input.length < (lv.phone ? 11 : 7)) r.input += e.key;
  else if (e.key === "Backspace") r.input = r.input.slice(0, -1);
  else if (e.key === "Enter" && r.input) { e.preventDefault(); return numCheck(); }
  else return;
  renderNumTr();
});
