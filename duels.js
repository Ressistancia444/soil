/* ================== Дуэли ==================
   Асинхронно: вызвал человека, сразу сыграл свои 10 слов на скорость, вызов ушёл ему.
   У соперника 48 часов, чтобы сыграть те же слова. Побеждает тот, у кого больше верных ответов,
   при равенстве — кто быстрее.
   Хранение: вызов лежит в строке того, кто вызвал (data.duels), результат каждого игрока — в его
   собственной строке (data.duelRes). Так никто не пишет в чужую строку. */

const DUEL_N = 10;
const DUEL_TTL = 48 * 3600e3;          // сколько ждём соперника
const DUEL_KEEP = 7 * 24 * 3600e3;     // сколько храним старые дуэли
const DUEL_PTS = { win: 15, draw: 8, lose: 3 };
const DUEL_DAILY = 3;                  // очки — только за 3 дуэли в день
const DUEL_NEW_DAILY = 5;              // вызвать можно не больше 5 раз в день
ICONS.swords = '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/>';

const realNow = () => Date.now() + clockOffset;
function duelPrune(m) { const o = {}, lim = realNow() - DUEL_KEEP; for (const [k, v] of Object.entries(m || {})) if (v && typeof v === "object" && (v.at || 0) > lim) o[k] = v; return o; }

// все дуэли, где я участвую: мои вызовы и вызовы мне
function myDuels() {
  if (!S) return [];
  const list = Object.values(S.duels || {});
  players.forEach((p) => { if (p.id !== S.id) Object.values(p.duels || {}).forEach((d) => { if (d && d.to === S.id && d.from === p.id) list.push(d); }); });
  return list.filter((d) => d && d.id && Array.isArray(d.words)).sort((a, b) => b.at - a.at);
}
function playerById(id) { return id === S.id ? { ...S, me: true } : players.find((p) => p.id === id); }
function resOf(d, id) { // результат игрока в дуэли
  if (id === S.id) return (S.duelRes || {})[d.id] || null;
  const p = players.find((x) => x.id === id); return p ? (p.duelRes || {})[d.id] || null : null;
}
const playing = (id) => route && route.name === "duel" && route.id === id;
function duelState(d) {
  const other = d.from === S.id ? d.to : d.from, mine = resOf(d, S.id), theirs = resOf(d, other);
  const expired = realNow() - d.at > DUEL_TTL;
  const mineDone = mine && (mine.done || !playing(d.id)), theirsDone = theirs && (theirs.done || expired);
  let status;
  if (mineDone && theirsDone) {
    const c = mine.score - theirs.score || (theirs.time || 1e9) - (mine.time || 1e9);
    status = c > 0 ? "win" : c < 0 ? "lose" : "draw";
  } else if (expired) status = mineDone ? "expired" : "missed";
  else status = mineDone ? "waiting" : "todo";
  return { other, mine, theirs, status, left: Math.max(0, DUEL_TTL - (realNow() - d.at)) };
}

// слова: сначала те, что знают оба, потом те, что знает хоть один, потом из первых разделов
function duelWords(otherId) {
  const o = playerById(otherId) || { learned: {} }, mine = S.learned, theirs = o.learned || {};
  const both = ALL.filter((w) => mine[w.id] && theirs[w.id]), any = ALL.filter((w) => (mine[w.id] || theirs[w.id]) && !both.includes(w));
  let pick = shuffle(both).slice(0, DUEL_N);
  if (pick.length < DUEL_N) pick = pick.concat(shuffle(any).slice(0, DUEL_N - pick.length));
  if (pick.length < DUEL_N) pick = pick.concat(ALL.filter((w) => !pick.includes(w)).slice(0, DUEL_N - pick.length));
  return shuffle(pick).map((w) => [w.id, Math.random() < 0.5 ? "kz" : "ru"]);
}

function duelsToday() { const t = dayKey(); return Object.values(S.duels || {}).filter((d) => dayKey(new Date(d.at - DAY_SHIFT)) === t).length; }
function startNewDuel(otherId) {
  if (!ONLINE) return toast("Дуэли работают только с интернетом");
  const open = myDuels().find((d) => (d.to === otherId || d.from === otherId) && ["todo", "waiting"].includes(duelState(d).status));
  if (open) return toast("С этим человеком уже идёт дуэль. Дождитесь итога.");
  if (duelsToday() >= DUEL_NEW_DAILY) return toast(`Сегодня уже ${DUEL_NEW_DAILY} вызовов. Завтра можно ещё.`);
  const id = S.id.slice(0, 6) + realNow().toString(36);
  S.duels = duelPrune(S.duels);
  S.duels[id] = { id, from: S.id, to: otherId, at: realNow(), words: duelWords(otherId) };
  playDuel(S.duels[id]);
}
function playDuel(d) {
  S.duelRes = S.duelRes || {};
  if (S.duelRes[d.id]) return toast("В этой дуэли ты уже сыграл(а)");
  S.duelRes[d.id] = { score: 0, n: 0, time: 0, done: false, at: realNow() }; // сразу отмечаем: переиграть нельзя
  save(); push();
  const items = d.words.map(([id, dir]) => BY_ID[id] && { w: BY_ID[id], dir }).filter(Boolean);
  go({ name: "duel", id: d.id, d, items, i: 0, t0: performance.now(), score: 0, flash: null });
}

function renderDuelPlay() {
  const r = route, cur = r.items[r.i], other = playerById(r.d.from === S.id ? r.d.to : r.d.from);
  if (!cur) return finishDuel();
  if (!cur.opts) cur.opts = optionsFor(cur.w, cur.dir);
  const showKz = cur.dir === "kz", sec = Math.floor((performance.now() - r.t0) / 1000);
  $app.innerHTML = `
    <div class="top"><button class="back" data-dq="1">✕</button><div class="progress"><i style="width:${(r.i / r.items.length) * 100}%"></i></div><span class="small muted"><span id="dtimer">${sec}</span> с</span></div>
    <div class="small muted center">Дуэль с ${esc(other ? other.name : "соперником")} · верно: ${r.score}</div>
    <div class="card quizq"><div class="label">${showKz ? "Что это значит?" : "Как сказать по-казахски?"}</div><div class="big">${esc(showKz ? cur.w.kz : cur.w.ru)}</div></div>
    ${cur.opts.map((o) => { const cls = r.flash ? (o.id === cur.w.id ? "ok" : o.id === r.flash ? "bad" : "") : "";
      return `<button class="opt ${cls}" data-dans="${esc(o.id)}" ${r.flash ? "disabled" : ""}>${esc(showKz ? o.ru : o.kz)}</button>`; }).join("")}`;
  clearInterval(renderDuelPlay.tick);
  renderDuelPlay.tick = setInterval(() => { const el = document.getElementById("dtimer"); if (!el || !playing(r.id)) return clearInterval(renderDuelPlay.tick); el.textContent = Math.floor((performance.now() - r.t0) / 1000); }, 500);
}
function duelAnswer(id) {
  const r = route, cur = r.items[r.i]; if (r.flash) return;
  r.flash = id; if (id === cur.w.id) r.score++;
  const res = S.duelRes[r.id]; res.score = r.score; res.n = r.i + 1; res.time = Math.round(performance.now() - r.t0); save();
  renderDuelPlay();
  setTimeout(() => { if (!playing(r.id)) return; r.flash = null; r.i++; renderDuelPlay(); }, id === cur.w.id ? 350 : 900);
}
function finishDuel() {
  const r = route, res = S.duelRes[r.id];
  clearInterval(renderDuelPlay.tick);
  res.done = true; res.time = Math.round(performance.now() - r.t0); save(); push();
  route = null; tab = "me"; ptab = "duel"; render(); window.scrollTo(0, 0);
  toast(`Твой результат: ${res.score} из ${r.items.length} за ${Math.round(res.time / 1000)} с`);
}

// очки за завершённые дуэли (каждую — один раз)
function claimDuels() {
  let changed = false;
  for (const d of myDuels()) {
    const st = duelState(d), key = "duel:" + d.id;
    if (!["win", "lose", "draw"].includes(st.status) || S.claimed[key]) continue;
    S.claimed[key] = 1; changed = true;
    if (((S.log || {})[dayKey()] || {}).du >= DUEL_DAILY) continue;
    bump("du"); addXP(DUEL_PTS[st.status]);
  }
  // свою прерванную игру считаем законченной
  for (const [id, res] of Object.entries(S.duelRes || {})) if (!res.done && !playing(id)) { res.done = true; changed = true; }
  if (changed) save();
}
const duelIncoming = () => (S && ONLINE ? myDuels().filter((d) => d.to === S.id && duelState(d).status === "todo").length : 0);

function duelsHtml() {
  if (!ONLINE) return `<div class="card small muted" style="margin-top:10px">Дуэли работают, когда подключён общий рейтинг.</div>`;
  claimDuels();
  const all = myDuels().map((d) => ({ d, ...duelState(d) }));
  const note = noPtsNote("kz");
  const name = (id) => { const p = playerById(id); return p ? esc(p.name) : "Удалённый игрок"; };
  const hrs = (ms) => { const h = Math.ceil(ms / 3600e3); return `${h} ${plural(h, "час", "часа", "часов")}`; };
  const fmtRes = (x) => x ? `${x.score}/${DUEL_N} · ${Math.round((x.time || 0) / 1000)} с` : "не играл(а)";
  const todo = all.filter((x) => x.status === "todo"), wait = all.filter((x) => x.status === "waiting"), done = all.filter((x) => !["todo", "waiting"].includes(x.status));
  const others = players.filter((p) => p.id !== S.id);
  const label = { win: ["Победа", "var(--ok)"], lose: ["Поражение", "var(--bad)"], draw: ["Ничья", "var(--gold)"], expired: ["Соперник не успел", "var(--muted)"], missed: ["Ты не успел(а)", "var(--muted)"] };
  return `${note}
    ${todo.length ? `<h2 style="margin-top:12px">Тебя вызвали</h2>${todo.map((x) => `<div class="card player">${ava(playerById(x.other) || { name: "?" })}<div class="grow"><div class="pname">${name(x.other)}</div><div class="small muted">10 слов на скорость · осталось ${hrs(x.left)}</div></div><button class="btn" style="width:auto;padding:10px 16px" data-dplay="${esc(x.d.id)}">Играть</button></div>`).join("")}` : ""}
    <h2 style="margin-top:12px">Вызвать на дуэль</h2>
    ${others.length ? others.map((p) => `<div class="card player">${ava(p)}<div class="grow"><div class="pname">${esc(p.name)}</div><div class="small muted">слов: ${learnedCount(p)}</div></div><button class="btn ghost" style="width:auto;padding:10px 14px" data-dchal="${esc(p.id)}">${ic("swords")} Вызвать</button></div>`).join("") : `<p class="muted small">Пока в семье больше никого нет.</p>`}
    ${wait.length ? `<h2>Ждём соперника</h2>${wait.map((x) => `<div class="card small"><b>${name(x.other)}</b> ещё не сыграл(а) · осталось ${hrs(x.left)}<div class="muted">Твой результат: ${fmtRes(x.mine)}</div></div>`).join("")}` : ""}
    ${done.length ? `<h2>Итоги</h2>${done.slice(0, 15).map((x) => `<div class="card small duelres"><div class="row"><b class="grow">${name(x.other)}</b><b style="color:${label[x.status][1]}">${label[x.status][0]}</b></div><div class="muted">Ты: ${fmtRes(x.mine)} · ${name(x.other)}: ${fmtRes(x.theirs)}</div></div>`).join("")}` : ""}
    <div class="card small" style="margin-top:14px;display:grid;gap:6px">
      <div>Вызываешь человека и сразу отвечаешь на 10 слов на скорость. У соперника 48 часов, чтобы ответить на те же слова. Его результат ты увидишь, когда он сыграет, а он твой — только после своей игры.</div>
      <div>Побеждает тот, у кого больше верных ответов, при равенстве — кто быстрее.</div>
      <div class="muted">Очки: победа +${DUEL_PTS.win}, ничья +${DUEL_PTS.draw}, участие +${DUEL_PTS.lose}. Очки дают за ${DUEL_DAILY} дуэли в день, вызывать можно до ${DUEL_NEW_DAILY} раз в день.</div>
    </div>`;
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t || !S) return;
  const d = t.dataset;
  if (d.dchal) return startNewDuel(d.dchal);
  if (d.dplay) { const x = myDuels().find((z) => z.id === d.dplay); if (x) playDuel(x); return; }
  if (d.dans !== undefined && playing(route.id)) return duelAnswer(d.dans);
  if (d.dq && route && route.name === "duel") {
    if (!confirm("Выйти из дуэли? Переиграть будет нельзя, засчитаем то, что успел(а).")) return;
    const r = route, res = S.duelRes[r.id]; res.done = true; clearInterval(renderDuelPlay.tick); save(); push();
    route = null; tab = "me"; ptab = "duel"; render();
  }
});
