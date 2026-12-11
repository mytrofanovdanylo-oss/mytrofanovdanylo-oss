(() => {
  const app = document.getElementById("app");
  if (typeof TESTS === "undefined" || !Array.isArray(TESTS)) {
    app.innerHTML = '<h1>Тести не завантажились</h1><p class="muted">Файл data/tests.js не знайдено або в ньому помилка. ' +
      'Перевірте, що він лежить у папці data і називається саме tests.js, потім оновіть сторінку (Ctrl+F5).</p>';
    return;
  }
  const EX = typeof EXAM !== "undefined" ? EXAM : null;
  const LS = "krok1-results-v1";
  const L = "АБВГДЕ";
  let session = null, timerId = null;

  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
  const save = (id, r) => { try { const d = load(); d[id] = r; localStorage.setItem(LS, JSON.stringify(d)); } catch {} };
  const imgs = a => (a && a.length) ? `<div class="qimg">${a.map(u => `<img src="${esc(u)}" alt="Зображення до питання" loading="lazy">`).join("")}</div>` : "";
  const optHTML = (q, oi) => `${q.options[oi] ? `<span>${esc(q.options[oi])}</span>` : ""}${q.optionImages && q.optionImages[oi] ? `<img class="oimg" src="${esc(q.optionImages[oi])}" alt="Зображення варіанта" loading="lazy">` : ""}`;
  const stopTimer = () => { clearInterval(timerId); timerId = null; };
  const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${(s / 3600) | 0}:${String((s % 3600 / 60) | 0).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

  function route() {
    stopTimer();
    const [, page, id] = location.hash.split("/");
    if (page === "test" && id) return start(id);
    if (page === "exam" && EX) return examStart();
    home();
  }

  function home() {
    session = null;
    const res = load();
    const ex = EX ? `<section class="card test-item exam-card">
        <div><h2>${esc(EX.title)}</h2>
        <div class="tag">${EX.total} питань${EX.minutes ? ` · ${EX.minutes} хв` : ""} · розподіл за предметами${res.exam ? ` · останній результат: ${res.exam.score}/${res.exam.total}` : ""}</div></div>
        <a class="btn" href="#/exam">Іспит</a></section>` : "";
    app.innerHTML = `<h1>Тренувальні тести</h1>
      <p class="muted">Оберіть тест. Результати зберігаються лише у вашому браузері.</p>` + ex +
      TESTS.map(t => {
        const r = res[t.id];
        return `<section class="card test-item">
          <div><h2>${esc(t.title)}</h2>
          <div class="tag">${t.questions.length} питань${r ? ` · останній результат: ${r.score}/${r.total}` : ""}</div>
          ${t.description ? `<div class="muted">${esc(t.description)}</div>` : ""}</div>
          <a class="btn" href="#/test/${encodeURIComponent(t.id)}">Почати</a></section>`;
      }).join("");
    app.focus();
  }

  // ---------- Імітація іспиту ----------
  function pool(sid) {                       // унікальні питання предмета з усіх тестів
    const seen = new Set(), out = [];
    TESTS.filter(t => t.subject === sid).forEach(t => t.questions.forEach(q => { if (!seen.has(q.q)) { seen.add(q.q); out.push(q); } }));
    return out;
  }
  function plan() {                          // скільки питань брати з кожного предмета
    const subs = EX.subjects.map(s => ({ ...s, avail: pool(s.id).length }));
    const fixed = {}; subs.forEach(s => fixed[s.id] = 0);
    let active = subs.filter(s => s.avail > 0), remaining = EX.total;
    while (active.length && remaining > 0) {
      const w = active.reduce((a, s) => a + s.percent, 0);
      const ideal = active.map(s => remaining * s.percent / w);
      const base = ideal.map(Math.floor);
      let left = remaining - base.reduce((a, b) => a + b, 0);
      ideal.map((x, i) => [x - base[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => base[i]++);
      const over = active.filter((s, i) => base[i] > s.avail);
      if (!over.length) { active.forEach((s, i) => fixed[s.id] = base[i]); break; }
      over.forEach(s => { fixed[s.id] = s.avail; remaining -= s.avail; });
      active = active.filter(s => !over.includes(s));
    }
    const full = s => Math.round(EX.total * s.percent / 100);
    return subs.map(s => ({ ...s, n: fixed[s.id], full: full(s) }));
  }

  function examStart() {
    const rows = plan(), total = rows.reduce((a, r) => a + r.n, 0), short = rows.some(r => r.n < r.full);
    app.innerHTML = `<h1>${esc(EX.title)}</h1>
      <p class="muted">Питання обираються випадково з бази за розподілом нижче. Відповіді показуються лише в кінці.</p>
      <div class="card"><table class="tbl"><tr><th>Предмет</th><th class="n">%</th><th class="n">У іспиті</th><th class="n">У базі</th></tr>
      ${rows.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${r.percent}%</td>
        <td class="n ${r.n < r.full ? "warn" : ""}">${r.n}${r.n < r.full ? ` з ${r.full}` : ""}</td><td class="n">${r.avail}</td></tr>`).join("")}
      <tr><th>Разом</th><th class="n">100%</th><th class="n">${total}</th><th></th></tr></table>
      ${short ? `<p class="warn">У базі не вистачає питань для деяких предметів, тому їхню частку розподілено між іншими. Додайте питання з полем <code>subject</code> у data/tests.js.</p>` : ""}
      ${EX.minutes ? `<label class="chk"><input type="checkbox" id="o-timer" checked> Таймер (${EX.minutes} хв)</label>` : ""}</div>
      <div class="actions"><button class="btn" id="go" ${total ? "" : "disabled"}>Розпочати іспит</button><a class="btn ghost" href="#/">Назад</a></div>`;
    document.getElementById("go").onclick = () => {
      let qs = [];
      rows.forEach(r => qs.push(...shuffle(pool(r.id)).slice(0, r.n).map(q => ({ ...q, subject: r.id, order: shuffle(q.options.map((_, i) => i)) }))));
      const timer = EX.minutes && document.getElementById("o-timer").checked;
      session = { t: { id: "exam", title: EX.title }, qs: shuffle(qs), i: 0, picks: [], instant: false, exam: true, checked: false,
                  deadline: timer ? Date.now() + EX.minutes * 60000 : null };
      question();
    };
    app.focus();
  }

  // ---------- Звичайний тест ----------
  function start(id) {
    const t = TESTS.find(x => x.id === decodeURIComponent(id));
    if (!t) return home();
    app.innerHTML = `<h1>${esc(t.title)}</h1>
      <p class="muted">${t.questions.length} питань</p>
      <div class="card">
        <label class="chk"><input type="checkbox" id="o-sq" checked> Перемішати питання</label>
        <label class="chk"><input type="checkbox" id="o-so" checked> Перемішати варіанти відповідей</label>
        <label class="chk"><input type="checkbox" id="o-instant" checked> Показувати правильну відповідь одразу</label>
      </div>
      <div class="actions"><button class="btn" id="go">Розпочати</button><a class="btn ghost" href="#/">Назад</a></div>`;
    document.getElementById("go").onclick = () => {
      const o = k => document.getElementById(k).checked;
      let qs = t.questions.map(q => ({ ...q, order: q.options.map((_, i) => i) }));
      if (o("o-sq")) qs = shuffle(qs);
      if (o("o-so")) qs.forEach(q => q.order = shuffle(q.order));
      session = { t, qs, i: 0, picks: [], instant: o("o-instant"), checked: false, deadline: null };
      question();
    };
    app.focus();
  }

  function tick() {
    const left = session.deadline - Date.now();
    if (left <= 0) { finish(true); return; }
    const el = document.getElementById("timer");
    if (el) el.textContent = "Залишилось " + fmt(left);
  }

  function question() {
    const s = session, q = s.qs[s.i], pick = s.picks[s.i];
    const pct = Math.round(s.i / s.qs.length * 100);
    const sub = s.exam && EX ? (EX.subjects.find(x => x.id === q.subject) || {}).name : "";
    app.innerHTML = `<div class="row tag"><span>Питання ${s.i + 1} з ${s.qs.length}${sub ? ` · ${esc(sub)}` : ""}</span><span id="timer"></span></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <h2>${esc(q.q)}</h2>${imgs(q.images)}
      <div class="opts">${q.order.map((oi, k) => {
        let cls = "opt";
        if (s.checked) { if (oi === q.answer) cls += " ok"; else if (oi === pick) cls += " bad"; }
        else if (oi === pick) cls += " sel";
        return `<button class="${cls}" data-oi="${oi}" ${s.checked ? "disabled" : ""}><b>${L[k]}</b><div class="oc">${optHTML(q, oi)}</div></button>`;
      }).join("")}</div>
      ${s.checked && q.explanation ? `<div class="expl">${esc(q.explanation)}</div>` : ""}
      <div class="actions" id="act"></div>`;

    app.querySelectorAll(".opt").forEach(b => b.onclick = () => { s.picks[s.i] = +b.dataset.oi; question(); });

    const act = document.getElementById("act"), last = s.i === s.qs.length - 1;
    const btn = (txt, fn, dis, ghost) => { const b = document.createElement("button"); b.className = "btn" + (ghost ? " ghost" : ""); b.textContent = txt; b.disabled = !!dis; b.onclick = fn; act.appendChild(b); };
    if (s.exam) {
      if (s.i > 0) btn("Назад", () => { s.i--; question(); }, false, true);
      btn(last ? "Завершити" : "Далі", () => last ? finish() : (s.i++, question()));
      if (!last) btn("Завершити іспит", () => finish(), false, true);
    } else {
      const next = () => { s.checked = false; last ? finish() : (s.i++, question()); };
      if (s.instant && !s.checked) btn("Перевірити", () => { s.checked = true; question(); }, pick === undefined);
      else btn(last ? "Завершити" : "Далі", next, !s.instant && pick === undefined);
    }
    btn("Вийти", () => { if (!s.exam || confirm("Вийти з іспиту? Прогрес не збережеться.")) location.hash = "#/"; }, false, true);

    if (s.deadline) { tick(); if (!timerId && session) timerId = setInterval(tick, 1000); }
    window.scrollTo(0, 0);
  }

  function finish(timeUp) {
    const s = session;
    if (!timeUp && s.exam) {
      const un = s.qs.length - s.qs.filter((q, i) => s.picks[i] !== undefined).length;
      if (un && !confirm(`Питань без відповіді: ${un}. Завершити іспит?`)) return;
    }
    stopTimer();
    const score = s.qs.filter((q, i) => s.picks[i] === q.answer).length;
    save(s.t.id, { score, total: s.qs.length, date: Date.now() });
    const pct = Math.round(score / s.qs.length * 100);
    const wrong = s.qs.map((q, i) => ({ q, i })).filter(x => s.picks[x.i] !== x.q.answer);
    let bySub = "";
    if (s.exam && EX) {
      bySub = `<div class="card"><table class="tbl"><tr><th>Предмет</th><th class="n">Правильно</th><th class="n">%</th></tr>` +
        EX.subjects.map(sb => {
          const idx = s.qs.map((q, i) => [q, i]).filter(([q]) => q.subject === sb.id);
          if (!idx.length) return "";
          const ok = idx.filter(([q, i]) => s.picks[i] === q.answer).length;
          return `<tr><td>${esc(sb.name)}</td><td class="n">${ok} / ${idx.length}</td><td class="n">${Math.round(ok / idx.length * 100)}%</td></tr>`;
        }).join("") + `</table></div>`;
    }
    app.innerHTML = `<h1>Результат</h1>${timeUp ? '<p class="warn">Час вичерпано.</p>' : ""}
      <div class="score">${score} / ${s.qs.length} <span class="muted" style="font-size:1.2rem">(${pct}%)</span></div>
      ${bySub}
      <div class="actions"><button class="btn" id="again">Пройти ще раз</button><a class="btn ghost" href="#/">До списку тестів</a></div>
      ${wrong.length ? `<h2 style="margin-top:28px">Помилки (${wrong.length})</h2>` + wrong.map(({ q, i }) => `
        <section class="card"><p class="rev-q">${esc(q.q)}</p>${imgs(q.images)}
        <div class="mark-bad">Ваша відповідь: ${s.picks[i] === undefined ? "—" : `<div class="oc">${optHTML(q, s.picks[i])}</div>`}</div>
        <div class="mark-ok">Правильно: <div class="oc">${optHTML(q, q.answer)}</div></div>
        ${q.explanation ? `<div class="expl">${esc(q.explanation)}</div>` : ""}</section>`).join("")
        : `<p>Усі відповіді правильні.</p>`}`;
    document.getElementById("again").onclick = () => s.exam ? examStart() : start(encodeURIComponent(s.t.id));
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", route);
  route();
})();
