(() => {
  const tg = window.Telegram?.WebApp || null;
  if (tg) {
    tg.ready();
    tg.expand();
  }

  // Відступ зверху під системні елементи Telegram (годинник, кнопки Close / ⌄ / ⋯),
  // які перекривають вміст у повноекранному режимі на телефоні.
  function applyTopInset() {
    if (!tg) return;
    const safe = tg.safeAreaInset?.top || 0;
    const content = tg.contentSafeAreaInset?.top || 0;
    let inset = safe + content;
    // Якщо клієнт не повідомив розміри, але застосунок у повноекранному режимі — беремо запасне значення
    if (tg.isFullscreen && inset < 96) inset = 96;
    document.documentElement.style.setProperty("--app-top-inset", `${inset}px`);
  }
  applyTopInset();
  ["safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged", "viewportChanged"].forEach((ev) => {
    try {
      tg?.onEvent?.(ev, applyTopInset);
    } catch {
      // старі клієнти не підтримують ці події
    }
  });

  // Визначаємо ідентифікатор гравця (з Telegram або локальний профіль браузера)
  const tgUser = tg?.initDataUnsafe?.user || null;
  const playerId = tgUser?.id ? `tg_${tgUser.id}` : "guest_local";
  const playerName = tgUser
    ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ") || tgUser.username || "Гравець"
    : "Локальний гравець";

  const STORAGE_KEY = `krok1_pharmacy_progress_${playerId}`;
  const SESSION_KEY = `krok1_pharmacy_active_session_${playerId}`;

  // Предмети формуються автоматично з файлу tests.js: один об'єкт у TESTS = один предмет.
  // Показуються лише ті предмети, які є в базі.
  const SUBJECTS = [];

  // "Фармакологія. № 3346–3617" -> "Фармакологія"
  function cleanTitle(title) {
    return String(title || "").replace(/[\s.,;:–-]*№.*$/, "").trim() || String(title || "");
  }

  function normalizeSubjectId(rawSubject) {
    return String(rawSubject ?? "").trim();
  }

  function registerSubject(id, name) {
    if (!SUBJECTS.some((s) => s.id === id)) {
      SUBJECTS.push({ id, name: cleanTitle(name) || id });
    }
  }

  // Перетворює варіанти відповідей (масив або об'єкт) у словник { A: "...", B: "...", ... }
  // та визначає правильний ключ ("A", "B", ...) навіть якщо у базі вказано індекс (0, 1...) або текст відповіді
  function normalizeOptionsAndCorrect(rawItem) {
    const rawOptions = rawItem.options || rawItem.answers || rawItem.variants || [];
    const rawCorrect =
      rawItem.correct !== undefined
        ? rawItem.correct
        : rawItem.answer !== undefined
        ? rawItem.answer
        : rawItem.correctAnswer !== undefined
        ? rawItem.correctAnswer
        : rawItem.right !== undefined
        ? rawItem.right
        : 0;

    const letters = ["A", "B", "C", "D", "E", "F"];
    const optionsMap = {};
    let correctKey = "";

    if (Array.isArray(rawOptions)) {
      rawOptions.forEach((optText, i) => {
        const key = letters[i] || String(i + 1);
        optionsMap[key] = String(optText);
      });

      if (typeof rawCorrect === "number") {
        correctKey = letters[rawCorrect] || String(rawCorrect + 1);
      } else if (typeof rawCorrect === "string") {
        const trimmed = rawCorrect.trim();
        if (/^\d+$/.test(trimmed)) {
          const idx = Number(trimmed);
          correctKey = letters[idx] || String(idx + 1);
        } else if (optionsMap[trimmed.toUpperCase()]) {
          correctKey = trimmed.toUpperCase();
        } else {
          const foundEntry = Object.entries(optionsMap).find(
            ([, val]) => val.trim() === trimmed
          );
          correctKey = foundEntry ? foundEntry[0] : "A";
        }
      }
    } else if (rawOptions && typeof rawOptions === "object") {
      Object.entries(rawOptions).forEach(([k, v]) => {
        optionsMap[String(k)] = String(v);
      });

      if (typeof rawCorrect === "number") {
        const keys = Object.keys(optionsMap);
        correctKey = keys[rawCorrect] || "A";
      } else {
        const trimmed = String(rawCorrect).trim();
        if (optionsMap[trimmed] !== undefined) {
          correctKey = trimmed;
        } else if (optionsMap[trimmed.toUpperCase()] !== undefined) {
          correctKey = trimmed.toUpperCase();
        } else {
          const foundEntry = Object.entries(optionsMap).find(
            ([, val]) => val.trim() === trimmed
          );
          correctKey = foundEntry ? foundEntry[0] : Object.keys(optionsMap)[0] || "A";
        }
      }
    }

    // Картинки у варіантах відповідей: масив optionImages, паралельний до options
    const rawOptImgs = rawItem.optionImages || rawItem.optionImgs || [];
    const optionImages = {};
    if (Array.isArray(rawOptions) && Array.isArray(rawOptImgs)) {
      rawOptImgs.forEach((src, i) => {
        if (src) optionImages[letters[i] || String(i + 1)] = String(src);
      });
    }

    return { options: optionsMap, correct: correctKey, optionImages };
  }

  // Нормалізуємо базу запитань із tests.js.
  // Формат: [{ id, title, questions: [...] }, ...] (також підтримується словник { id: [...] })
  function getRawQuestions() {
    const raw =
      window.TESTS ||
      window.QUESTIONS ||
      window.KROK_TESTS ||
      (typeof TESTS !== "undefined" ? TESTS : null) ||
      [];

    const merged = [];

    const addQuestions = (subjId, items, subjectKey) => {
      items.forEach((qItem, qIdx) => {
        merged.push({
          ...qItem,
          id: qItem.id ?? String(qIdx + 1),
          subjectId: subjId,
          subjectKey,
        });
      });
    };

    if (Array.isArray(raw)) {
      raw.forEach((entry) => {
        if (!entry || typeof entry !== "object" || !Array.isArray(entry.questions)) return;
        if (entry.questions.length === 0) return;
        const subjId = normalizeSubjectId(entry.id || entry.title);
        registerSubject(subjId, entry.title || entry.id);
        addQuestions(subjId, entry.questions, entry.subject);
      });
    } else if (raw && typeof raw === "object") {
      Object.entries(raw).forEach(([key, items]) => {
        const list = Array.isArray(items) ? items : items && items.questions;
        if (!Array.isArray(list) || list.length === 0) return;
        const subjId = normalizeSubjectId(key);
        registerSubject(subjId, (items && items.title) || key);
        addQuestions(subjId, list, (items && items.subject) || key);
      });
    }

    return merged;
  }

  // Органічна хімія: для питань починаючи з № 1741 картинки лежать у папці img1, а не img.
  const ORGANIC_SUBJECT_ID = "organichna-khimiya-1178-2011";
  const ORGANIC_IMG1_FROM = 1741;

  function resolveImageSrc(src, subjectId) {
    const str = String(src ?? "");
    if (subjectId !== ORGANIC_SUBJECT_ID) return str;
    // Номер питання береться з імені файлу: img/org1741_q1.png -> 1741
    const m = str.match(/^(?:\.\/)?img\/(org(\d+)_[^/]*)$/);
    if (m && Number(m[2]) >= ORGANIC_IMG1_FROM) return `img1/${m[1]}`;
    return str;
  }

  const ALL_QUESTIONS = getRawQuestions().map((q, idx) => {
    const { options, correct, optionImages } = normalizeOptionsAndCorrect(q);
    return {
      id: String(q.id ?? idx + 1),
      subjectId: q.subjectId,
      subjectKey: q.subjectKey,
      question: q.q || q.question || q.text || "",
      options,
      correct,
      explanation: q.explanation || q.exp || q.comment || "",
      images: (Array.isArray(q.images) ? q.images : q.image || q.img ? [q.image || q.img] : []).map((src) =>
        resolveImageSrc(src, q.subjectId)
      ),
      optionImages: Object.fromEntries(
        Object.entries(optionImages).map(([k, src]) => [k, resolveImageSrc(src, q.subjectId)])
      ),
    };
  });

  // --- Симуляція КРОК-1: 150 питань із фіксованим розподілом за предметами ---
  const SIM_MODE = "sim";
  const SIM_TITLE = "Симуляція КРОК-1";
  const SIM_TOTAL = 150;
  // Ключ — поле "subject" у tests.js, значення — частка у відсотках (разом 100)
  const SIM_DISTRIBUTION = {
    farmakologiya: 20,
    organichna: 14,
    analitychna: 14,
    fizkolo: 8,
    botanika: 10,
    mikrobiologiya: 10,
    patofiz: 12,
    biokhimiya: 12,
  };

  // Випадково добирає потрібну кількість питань з кожного предмета та перемішує їх.
  // Повертає null, якщо в базі бракує питань хоча б з одного предмета.
  function buildSimulationQuestions() {
    const picked = [];
    for (const [key, percent] of Object.entries(SIM_DISTRIBUTION)) {
      const need = (SIM_TOTAL * percent) / 100;
      const pool = ALL_QUESTIONS.filter((q) => q.subjectKey === key);
      if (pool.length < need) return null;
      picked.push(...shuffle(pool).slice(0, need));
    }
    return shuffle(picked);
  }

  // Назва режиму для меню, історії та екрана результату
  function getModeLabel(mode, subjectId) {
    if (mode === SIM_MODE) return SIM_TITLE;
    return mode === "all" ? "Усі предмети загалом" : getSubjectName(subjectId);
  }

  function getSubjectName(subjectId) {
    return SUBJECTS.find((s) => s.id === subjectId)?.name || subjectId;
  }

  // --- Збереження результатів гравця (Telegram CloudStorage + localStorage) ---
  function getDefaultStats() {
    const bySubject = {};
    SUBJECTS.forEach((s) => {
      bySubject[s.id] = { answered: 0, correct: 0 };
    });
    return {
      playerId,
      playerName,
      totalAnswered: 0,
      totalCorrect: 0,
      bestStreak: 0,
      bySubject,
      history: [], // Останні 30 завершених ігор
      updatedAt: Date.now(),
    };
  }

  // Залишає лише статистику предметів, які є в поточній базі
  function pickKnown(bySubject) {
    const res = {};
    SUBJECTS.forEach((s) => {
      if (bySubject && bySubject[s.id]) res[s.id] = bySubject[s.id];
    });
    return res;
  }

  let cachedStats = null;

  function loadStatsSync() {
    if (cachedStats) return cachedStats;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        cachedStats = getDefaultStats();
        return cachedStats;
      }
      const parsed = JSON.parse(raw);
      const base = getDefaultStats();
      cachedStats = {
        ...base,
        ...parsed,
        bySubject: { ...base.bySubject, ...pickKnown(parsed.bySubject) },
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
      return cachedStats;
    } catch {
      cachedStats = getDefaultStats();
      return cachedStats;
    }
  }

  function saveStats(stats) {
    stats.updatedAt = Date.now();
    cachedStats = stats;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch (e) {
      console.warn("Помилка запису в localStorage:", e);
    }

    // Якщо відкрито в Telegram Mini App — дублюємо у Telegram CloudStorage
    if (tg?.CloudStorage) {
      try {
        tg.CloudStorage.setItem("krok1_stats", JSON.stringify(stats));
      } catch (e) {
        console.warn("Помилка запису в Telegram CloudStorage:", e);
      }
    }
  }

  function syncFromTelegramCloud(onSynced) {
    if (!tg?.CloudStorage) return;
    try {
      tg.CloudStorage.getItem("krok1_stats", (err, value) => {
        if (err || !value) return;
        try {
          const cloudStats = JSON.parse(value);
          const localStats = loadStatsSync();
          if (
            (cloudStats.updatedAt || 0) > (localStats.updatedAt || 0) ||
            (cloudStats.totalAnswered || 0) > (localStats.totalAnswered || 0)
          ) {
            const base = getDefaultStats();
            cachedStats = {
              ...base,
              ...cloudStats,
              bySubject: { ...base.bySubject, ...pickKnown(cloudStats.bySubject) },
              history: Array.isArray(cloudStats.history) ? cloudStats.history : [],
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedStats));
            if (typeof onSynced === "function") onSynced();
          }
        } catch {
          // Ігноруємо пошкоджений JSON
        }
      });
    } catch {
      // CloudStorage недоступний у старих клієнтах
    }
  }

  // --- Автозбереження активної сесії при виході/закритті ---
  function saveActiveSession(session) {
    try {
      if (!session) {
        localStorage.removeItem(SESSION_KEY);
      } else {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      }
    } catch (e) {
      console.warn("Не вдалося зберегти активну сесію:", e);
    }
  }

  function loadActiveSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.questionIds) || parsed.questionIds.length === 0) {
        return null;
      }
      // Ігноруємо збережену гру, якщо її предмета більше немає в базі
      if (parsed.mode === "single" && !SUBJECTS.some((s) => s.id === parsed.subjectId)) {
        return null;
      }
      if (!parsed.questionIds.every((cid) => findQuestionByCompositeId(String(cid)))) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  // --- Стан поточної гри ---
  let activeSession = null;

  const appEl = document.getElementById("app");
  const playerBadgeEl = document.getElementById("player-badge");
  if (playerBadgeEl) {
    playerBadgeEl.textContent = playerName;
  }

  function shuffle(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // --- Екран 1: Головне меню ---
  function renderHome() {
    const stats = loadStatsSync();
    const savedSession = loadActiveSession();
    const dbWarningHtml =
      ALL_QUESTIONS.length === 0
        ? `
      <div class="card" style="border-color: var(--err); color: var(--err);">
        <strong>⚠️ Базу тестів не завантажено</strong>
        <div class="muted" style="margin-top: 4px; color: var(--text);">
          Перевірте, чи файл <code>tests.js</code> знаходиться у правильній теці та не містить обірваного рядка у кінці файлу (має закінчуватися на <code>];</code>).
        </div>
      </div>`
        : "";

    const resumeHtml = savedSession
      ? `
      <div class="card resume-card">
        <div>
          <strong>Є незавершена гра</strong>
          <div class="muted">
            ${escapeHtml(getModeLabel(savedSession.mode, savedSession.subjectId))}
            · Питання ${savedSession.currentIndex + 1} з ${savedSession.questionIds.length}
            · Бали: ${savedSession.score}
          </div>
        </div>
        <div class="row-actions">
          <button id="btn-resume" class="btn btn-primary" type="button">Продовжити гру</button>
          <button id="btn-discard-session" class="btn btn-secondary" type="button">Скасувати</button>
        </div>
      </div>`
      : "";

    const subjectsHtml = SUBJECTS.map((subj) => {
      const totalInDb = ALL_QUESTIONS.filter((q) => q.subjectId === subj.id).length;
      const st = stats.bySubject[subj.id] || { answered: 0, correct: 0 };
      const wrong = Math.max(0, st.answered - st.correct);

      return `
        <div class="subject-card" data-subject="${escapeHtml(subj.id)}" role="button" tabindex="0">
          <div class="subject-title">${escapeHtml(subj.name)}</div>
          <div class="subject-stats">
            <span class="stat-ok">✅ Правильно: <strong>${st.correct}</strong></span>
            <span class="stat-bad">❌ Неправильно: <strong>${wrong}</strong></span>
          </div>
          <div class="muted">Тестів у базі: ${totalInDb}</div>
          <button class="btn-link danger subject-reset" data-reset="${escapeHtml(subj.id)}" type="button">Скинути результат</button>
        </div>
      `;
    }).join("");

    const historyHtml =
      stats.history.length > 0
        ? `
        <section class="card">
          <div class="section-header">
            <h3>Останні результати</h3>
            <button id="btn-clear-stats" class="btn-link danger" type="button">Скинути статистику</button>
          </div>
          <ul class="history-list">
            ${stats.history
              .slice(0, 5)
              .map(
                (h) => `
              <li>
                <span>${escapeHtml(h.label)}</span>
                <strong>${h.correct}/${h.total} (${h.percent}%)</strong>
              </li>`
              )
              .join("")}
          </ul>
        </section>`
        : "";

    appEl.innerHTML = `
      ${dbWarningHtml}

      ${resumeHtml}

      <section class="card">
        <button id="btn-start-all" class="btn btn-primary btn-lg" type="button">
          🔀 Грати: Усі предмети загалом (${ALL_QUESTIONS.length})
        </button>
      </section>

      <section class="card">
        <button id="btn-start-sim" class="btn btn-primary btn-lg" type="button">
          🎓 ${SIM_TITLE}
        </button>
        <div class="muted">${SIM_TOTAL} питань · розподіл за предметами у відсотках</div>
      </section>

      <h2 class="section-title">Оберіть предмет (${SUBJECTS.length}):</h2>
      <section class="subjects-grid">
        ${subjectsHtml}
      </section>

      ${historyHtml}
    `;

    document.getElementById("btn-start-all")?.addEventListener("click", () => {
      startNewGame("all", null);
    });

    document.getElementById("btn-start-sim")?.addEventListener("click", () => {
      // Щоб випадково не втратити прогрес незавершеної гри (зокрема симуляції)
      if (savedSession && !confirm("Незавершену гру буде втрачено. Почати симуляцію?")) return;
      startNewGame(SIM_MODE, null);
    });

    document.querySelectorAll(".subject-card").forEach((card) => {
      const start = () => startNewGame("single", card.dataset.subject);
      card.addEventListener("click", start);
      card.addEventListener("keydown", (e) => {
        if (e.target === card && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          start();
        }
      });
    });

    document.querySelectorAll(".subject-reset").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation(); // не запускати гру
        resetSubjectStats(btn.dataset.reset);
      });
    });

    document.getElementById("btn-resume")?.addEventListener("click", () => {
      const restored = loadActiveSession();
      if (restored) {
        activeSession = restored;
        renderQuestion();
      }
    });

    document.getElementById("btn-discard-session")?.addEventListener("click", () => {
      saveActiveSession(null);
      renderHome();
    });

    document.getElementById("btn-clear-stats")?.addEventListener("click", () => {
      if (confirm("Видалити всю збережену статистику гравця?")) {
        const fresh = getDefaultStats();
        saveStats(fresh);
        saveActiveSession(null);
        renderHome();
      }
    });
  }

  // Скидає лічильники правильних/неправильних відповідей одного предмета
  function resetSubjectStats(subjectId) {
    if (!confirm(`Скинути результат з предмета «${getSubjectName(subjectId)}» і почати рахувати спочатку?`)) {
      return;
    }
    const stats = loadStatsSync();
    const st = stats.bySubject[subjectId] || { answered: 0, correct: 0 };
    stats.totalAnswered = Math.max(0, (stats.totalAnswered || 0) - st.answered);
    stats.totalCorrect = Math.max(0, (stats.totalCorrect || 0) - st.correct);
    stats.bySubject[subjectId] = { answered: 0, correct: 0 };
    saveStats(stats);
    renderHome();
  }

  // --- Запуск нової гри ---
  function startNewGame(mode, subjectId) {
    let shuffled;
    if (mode === SIM_MODE) {
      shuffled = buildSimulationQuestions();
      if (!shuffled) {
        alert("У базі недостатньо запитань для симуляції.");
        return;
      }
    } else {
      const pool =
        mode === "all"
          ? ALL_QUESTIONS
          : ALL_QUESTIONS.filter((q) => q.subjectId === subjectId);

      if (pool.length === 0) {
        alert("Для цього розділу у базі тестів ще немає запитань.");
        return;
      }
      shuffled = shuffle(pool);
    }
    activeSession = {
      mode,
      subjectId,
      questionIds: shuffled.map((q) => `${q.subjectId}::${q.id}`),
      currentIndex: 0,
      score: 0,
      streak: 0,
      answeredCurrent: false,
      chosenKey: null,
    };

    saveActiveSession(activeSession);
    renderQuestion();
  }

  function findQuestionByCompositeId(compositeId) {
    const sepIndex = compositeId.indexOf("::");
    const subj = compositeId.slice(0, sepIndex);
    const id = compositeId.slice(sepIndex + 2);
    return ALL_QUESTIONS.find((q) => q.subjectId === subj && q.id === id) || null;
  }

  // --- Екран 2: Поточне запитання ---
  function renderQuestion() {
    if (!activeSession) {
      renderHome();
      return;
    }

    const compositeId = activeSession.questionIds[activeSession.currentIndex];
    const q = findQuestionByCompositeId(compositeId);

    if (!q) {
      finishGame();
      return;
    }

    const total = activeSession.questionIds.length;
    const step = activeSession.currentIndex + 1;
    const prefix =
      activeSession.mode === SIM_MODE
        ? `${SIM_TITLE} · `
        : activeSession.mode === "all"
        ? "Усі предмети · "
        : "";
    const label = `${prefix}${getSubjectName(q.subjectId)} · №${q.id}`;

    const optionsEntries = Object.entries(q.options);
    const optionsHtml = optionsEntries
      .map(([key, val]) => {
        let cls = "option-btn";
        if (activeSession.answeredCurrent) {
          if (key === q.correct) cls += " correct";
          else if (key === activeSession.chosenKey) cls += " incorrect";
        }
        return `
          <button
            class="${cls}"
            data-key="${escapeHtml(key)}"
            type="button"
            ${activeSession.answeredCurrent ? "disabled" : ""}
          >
            <strong>${escapeHtml(key)}.</strong>
            ${val ? escapeHtml(val) : ""}
            ${q.optionImages[key] ? `<img class="option-img" src="${escapeHtml(q.optionImages[key])}" alt="Варіант ${escapeHtml(key)}" loading="lazy" />` : ""}
          </button>
        `;
      })
      .join("");

    const imgHtml = q.images
      .map(
        (src) =>
          `<img class="question-img" src="${escapeHtml(src)}" alt="Схема або формула" loading="lazy" />`
      )
      .join("");

    const expHtml =
      activeSession.answeredCurrent && q.explanation
        ? `<div class="explanation"><strong>Пояснення:</strong> ${escapeHtml(q.explanation)}</div>`
        : "";

    const nextBtnHtml = activeSession.answeredCurrent
      ? `<button id="btn-next" class="btn btn-primary" type="button">
          ${step === total ? "Завершити гру →" : "Наступне запитання →"}
        </button>`
      : "";

    appEl.innerHTML = `
      <div class="quiz-bar">
        <button id="btn-exit-save" class="btn-link" type="button">← Зберегти і вийти</button>
        <span>${step} / ${total}</span>
        <span>Бали: <strong>${activeSession.score}</strong> · 🔥 ${activeSession.streak}</span>
      </div>

      <div class="tag">${escapeHtml(label)}</div>

      <section class="card">
        <p class="question-text">${escapeHtml(q.question)}</p>
        ${imgHtml}
      </section>

      <section class="options-list">
        ${optionsHtml}
      </section>

      ${expHtml}
      ${nextBtnHtml}
    `;

    document.getElementById("btn-exit-save")?.addEventListener("click", () => {
      saveActiveSession(activeSession);
      activeSession = null;
      renderHome();
    });

    document.querySelectorAll(".option-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (activeSession.answeredCurrent) return;
        const chosen = btn.dataset.key;
        const isCorrect = chosen === q.correct;

        activeSession.answeredCurrent = true;
        activeSession.chosenKey = chosen;

        const stats = loadStatsSync();
        stats.totalAnswered += 1;
        if (!stats.bySubject[q.subjectId]) {
          stats.bySubject[q.subjectId] = { answered: 0, correct: 0 };
        }
        stats.bySubject[q.subjectId].answered += 1;

        if (isCorrect) {
          activeSession.score += 1;
          activeSession.streak += 1;
          stats.totalCorrect += 1;
          stats.bySubject[q.subjectId].correct += 1;
          if (activeSession.streak > (stats.bestStreak || 0)) {
            stats.bestStreak = activeSession.streak;
          }
        } else {
          activeSession.streak = 0;
        }

        saveStats(stats);
        saveActiveSession(activeSession);
        renderQuestion();
      });
    });

    document.getElementById("btn-next")?.addEventListener("click", () => {
      if (activeSession.currentIndex + 1 < activeSession.questionIds.length) {
        activeSession.currentIndex += 1;
        activeSession.answeredCurrent = false;
        activeSession.chosenKey = null;
        saveActiveSession(activeSession);
        renderQuestion();
      } else {
        finishGame();
      }
    });
  }

  // --- Екран 3: Завершення гри та збереження в історію ---
  function finishGame() {
    if (!activeSession) {
      renderHome();
      return;
    }

    const total = activeSession.questionIds.length;
    const correct = activeSession.score;
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
    const label = getModeLabel(activeSession.mode, activeSession.subjectId);

    const stats = loadStatsSync();
    stats.history.unshift({
      date: new Date().toISOString(),
      mode: activeSession.mode,
      subjectId: activeSession.subjectId,
      label,
      correct,
      total,
      percent,
    });
    stats.history = stats.history.slice(0, 30);
    saveStats(stats);

    const finishedMode = activeSession.mode;
    const finishedSubject = activeSession.subjectId;

    saveActiveSession(null);
    activeSession = null;

    appEl.innerHTML = `
      <section class="card result-card">
        <h2>Гру завершено!</h2>
        <p class="muted">${escapeHtml(label)}</p>

        <div class="result-grid">
          <div>
            <span class="big-stat">${correct}</span>
            <span class="muted">Правильно</span>
          </div>
          <div>
            <span class="big-stat">${total}</span>
            <span class="muted">Усього</span>
          </div>
          <div>
            <span class="big-stat">${percent}%</span>
            <span class="muted">Точність</span>
          </div>
        </div>

        <p class="saved-note">✅ Результат автоматично збережено у вашому профілі.</p>

        <div class="stack-actions">
          <button id="btn-again" class="btn btn-primary" type="button">Зіграти ще раз</button>
          <button id="btn-home" class="btn btn-secondary" type="button">На головну</button>
          ${
            tg
              ? `<button id="btn-send-tg" class="btn btn-secondary" type="button">Надіслати результат у Telegram</button>`
              : ""
          }
        </div>
      </section>
    `;

    document.getElementById("btn-again")?.addEventListener("click", () => {
      startNewGame(finishedMode, finishedSubject);
    });

    document.getElementById("btn-home")?.addEventListener("click", () => {
      renderHome();
    });

    document.getElementById("btn-send-tg")?.addEventListener("click", () => {
      if (tg?.sendData) {
        tg.sendData(
          JSON.stringify({
            type: "krok1_result",
            playerId,
            playerName,
            mode: finishedMode,
            subjectId: finishedSubject,
            correct,
            total,
            percent,
          })
        );
      }
    });
  }

  // Гарантоване збереження при закритті вкладки, згортанні або виході з Telegram Mini App
  function persistOnLeave() {
    if (cachedStats) saveStats(cachedStats);
    if (activeSession) saveActiveSession(activeSession);
  }

  window.addEventListener("beforeunload", persistOnLeave);
  window.addEventListener("pagehide", persistOnLeave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      persistOnLeave();
    }
  });

  syncFromTelegramCloud(() => {
    if (!activeSession) renderHome();
  });

  window.addEventListener("hashchange", () => {
    if (location.hash === "#/" || location.hash === "") {
      if (activeSession) saveActiveSession(activeSession);
      activeSession = null;
      renderHome();
    }
  });

  renderHome();
})();
