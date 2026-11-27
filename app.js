(() => {
  const app = document.getElementById("app");
  const LS = "krok1-results-v1";
  const L = "АБВГДЕ";                       // позначки варіантів
  let session = null;                       // поточне проходження

  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
  const save = (id, r) => { try { const d = load(); d[id] = r; localStorage.setItem(LS, JSON.stringify(d)); } catch {} };

  function route() {
    const [, page, id] = location.hash.split("/");
    if (page === "test" && id) return start(id);
    home();
  }

  function home() {
    session = null;
    const res = load();
    app.innerHTML = `<h1>Тренувальні тести</h1>
      <p class="muted">Оберіть тест. Результати зберігаються лише у вашому браузері.</p>` +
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

  // Екран налаштувань перед стартом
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
      session = { t, qs, i: 0, picks: [], instant: o("o-instant"), checked: false };
      question();
    };
    app.focus();
  }

  function question() {
    const s = session, q = s.qs[s.i], pick = s.picks[s.i];
    const pct = Math.round(s.i / s.qs.length * 100);
    app.innerHTML = `<div class="tag">Питання ${s.i + 1} з ${s.qs.length}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <h2>${esc(q.q)}</h2>
      <div class="opts">${q.order.map((oi, k) => {
        let cls = "opt";
        if (s.checked) { if (oi === q.answer) cls += " ok"; else if (oi === pick) cls += " bad"; }
        else if (oi === pick) cls += " sel";
        return `<button class="${cls}" data-oi="${oi}" ${s.checked ? "disabled" : ""}><b>${L[k]}</b><span>${esc(q.options[oi])}</span></button>`;
      }).join("")}</div>
      ${s.checked && q.explanation ? `<div class="expl">${esc(q.explanation)}</div>` : ""}
      <div class="actions" id="act"></div>`;

    app.querySelectorAll(".opt").forEach(b => b.onclick = () => { s.picks[s.i] = +b.dataset.oi; question(); });

    const act = document.getElementById("act"), last = s.i === s.qs.length - 1;
    const btn = (txt, fn, dis, ghost) => { const b = document.createElement("button"); b.className = "btn" + (ghost ? " ghost" : ""); b.textContent = txt; b.disabled = !!dis; b.onclick = fn; act.appendChild(b); };
    const next = () => { s.checked = false; last ? finish() : (s.i++, question()); };
    if (s.instant && !s.checked) btn("Перевірити", () => { s.checked = true; question(); }, pick === undefined);
    else btn(last ? "Завершити" : "Далі", next, !s.instant && pick === undefined);
    btn("Вийти", () => { location.hash = "#/"; }, false, true);
    window.scrollTo(0, 0);
  }

  function finish() {
    const s = session;
    const score = s.qs.filter((q, i) => s.picks[i] === q.answer).length;
    save(s.t.id, { score, total: s.qs.length, date: Date.now() });
    const pct = Math.round(score / s.qs.length * 100);
    const wrong = s.qs.map((q, i) => ({ q, i })).filter(x => s.picks[x.i] !== x.q.answer);
    app.innerHTML = `<h1>Результат</h1>
      <div class="score">${score} / ${s.qs.length} <span class="muted" style="font-size:1.2rem">(${pct}%)</span></div>
      <div class="actions"><button class="btn" id="again">Пройти ще раз</button><a class="btn ghost" href="#/">До списку тестів</a></div>
      ${wrong.length ? `<h2 style="margin-top:28px">Помилки (${wrong.length})</h2>` + wrong.map(({ q, i }) => `
        <section class="card"><p class="rev-q">${esc(q.q)}</p>
        <div class="mark-bad">Ваша відповідь: ${s.picks[i] === undefined ? "—" : esc(q.options[s.picks[i]])}</div>
        <div class="mark-ok">Правильно: ${esc(q.options[q.answer])}</div>
        ${q.explanation ? `<div class="expl">${esc(q.explanation)}</div>` : ""}</section>`).join("")
        : `<p>Усі відповіді правильні.</p>`}`;
    document.getElementById("again").onclick = () => start(encodeURIComponent(s.t.id));
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", route);
  route();
})();
