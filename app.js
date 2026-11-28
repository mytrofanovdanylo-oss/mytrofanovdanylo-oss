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

  // Режим повторного проходження питань із помилками
  const MISTAKES_MODE = "mistakes";
  // Поріг успішного складання, %
  const PASS_PERCENT = 64;

  // Порівнюємо без округлення; відсоток на екрані округлюємо вниз, щоб він не суперечив кольору
  const isPassed = (correct, total) => correct * 100 >= PASS_PERCENT * total;
  const toPercent = (correct, total) => (total > 0 ? Math.floor((correct * 100) / total) : 0);

  // Назва режиму для меню, історії та екрана результату
  function getModeLabel(mode, subjectId) {
    if (mode === SIM_MODE) return SIM_TITLE;
    if (mode === MISTAKES_MODE) return "Робота над помилками";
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

  // --- Налаштування: чи показувати правильні відповіді під час тесту ---
  const SHOW_ANSWERS_KEY = `krok1_pharmacy_show_answers_${playerId}`;
  let showAnswersPref = true;
  try {
    showAnswersPref = localStorage.getItem(SHOW_ANSWERS_KEY) !== "0";
  } catch {
    // сховище недоступне — залишаємо значення за замовчуванням
  }

  function setShowAnswersPref(value) {
    showAnswersPref = value;
    try {
      localStorage.setItem(SHOW_ANSWERS_KEY, value ? "1" : "0");
    } catch (e) {
      console.warn("Не вдалося зберегти налаштування:", e);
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
            ${savedSession.showAnswers === false ? "" : `· Бали: ${savedSession.score}`}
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

      <label class="card setting-row">
        <span>
          <strong>Показувати відповіді під час тесту</strong>
          <span class="muted setting-hint">Якщо вимкнено, ви побачите лише результат у кінці</span>
        </span>
        <input id="chk-show-answers" type="checkbox" ${showAnswersPref ? "checked" : ""} />
      </label>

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

    document.getElementById("chk-show-answers")?.addEventListener("change", (e) => {
      setShowAnswersPref(e.target.checked);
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
        upgradeSession(restored);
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
  function startNewGame(mode, subjectId, mistakeIds = [], showAnswers = showAnswersPref) {
    let shuffled;
    if (mode === MISTAKES_MODE) {
      shuffled = shuffle(mistakeIds.map(findQuestionByCompositeId).filter(Boolean));
      if (shuffled.length === 0) {
        renderHome();
        return;
      }
    } else if (mode === SIM_MODE) {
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
      showAnswers,
      answers: {}, // "предмет::номер" -> обраний варіант
      results: {}, // "предмет::номер" -> true (правильно) / false (помилка)
      order: [],
      locked: [],
      legacyScore: 0,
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

  // --- Облік відповідей ---
  // answers: обраний зараз варіант; results: чи зараховано питання як правильне.
  // З показом відповідей зараховується перша спроба, без показу — останній вибір.

  // Доповнює ігри, збережені попередніми версіями застосунку
  function upgradeSession(session) {
    if (session.answers) return;
    session.answers = {};
    session.results = session.results || {};
    const current = session.questionIds[session.currentIndex];
    if (session.answeredCurrent) session.answers[current] = session.chosenKey;

    // Відповіді, про які стара версія не зберегла подробиць: їх не можна змінювати
    const passedCount = session.currentIndex + (session.answeredCurrent ? 1 : 0);
    session.locked = session.questionIds.slice(0, passedCount).filter((cid) => !(cid in session.results));
    const knownCorrect = Object.values(session.results).filter(Boolean).length;
    session.legacyScore = Math.max(0, session.score - knownCorrect);
    session.order = Object.keys(session.results);
  }

  // Серії правильних відповідей у порядку, в якому на питання відповідали вперше
  function getStreaks(session) {
    let current = 0;
    let best = 0;
    session.order.forEach((cid) => {
      current = session.results[cid] ? current + 1 : 0;
      best = Math.max(best, current);
    });
    return { current, best };
  }

  function selectAnswer(compositeId, q, chosen) {
    const session = activeSession;
    if (session.locked.includes(compositeId) || session.answers[compositeId] === chosen) return;

    const reveal = session.showAnswers !== false;
    const isFirst = !(compositeId in session.results);
    const wasCorrect = session.results[compositeId] === true;
    session.answers[compositeId] = chosen;

    if (isFirst || !reveal) {
      const isCorrect = chosen === q.correct;
      session.results[compositeId] = isCorrect;
      if (isFirst) session.order.push(compositeId);

      // Кожне питання враховується у статистиці один раз; зміна відповіді лише виправляє результат
      const stats = loadStatsSync();
      const st = (stats.bySubject[q.subjectId] ||= { answered: 0, correct: 0 });
      if (isFirst) {
        stats.totalAnswered += 1;
        st.answered += 1;
      }
      const delta = Number(isCorrect) - Number(wasCorrect);
      stats.totalCorrect = Math.max(0, stats.totalCorrect + delta);
      st.correct = Math.min(st.answered, Math.max(0, st.correct + delta));

      session.score = session.legacyScore + Object.values(session.results).filter(Boolean).length;
      session.streak = getStreaks(session).current;
      // Без показу відповідей найкраща серія рахується після завершення тесту
      if (reveal) stats.bestStreak = Math.max(stats.bestStreak || 0, session.streak);
      saveStats(stats);
    }

    saveActiveSession(session);
    renderQuestion();
  }

  function goToQuestion(index) {
    activeSession.currentIndex = index;
    saveActiveSession(activeSession);
    renderQuestion();
    window.scrollTo(0, 0);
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

    // У старих збережених іграх поля showAnswers немає — для них відповіді показуються
    const reveal = activeSession.showAnswers !== false;

    const chosenKey = activeSession.answers[compositeId];
    const isAnswered = chosenKey !== undefined;
    const isLocked = activeSession.locked.includes(compositeId);

    const optionsEntries = Object.entries(q.options);
    const optionsHtml = optionsEntries
      .map(([key, val]) => {
        let cls = "option-btn";
        if (isAnswered && reveal) {
          if (key === q.correct) cls += " correct";
          else if (key === chosenKey) cls += " incorrect";
        }
        if (key === chosenKey) cls += " selected";
        return `
          <button
            class="${cls}"
            data-key="${escapeHtml(key)}"
            type="button"
            aria-pressed="${key === chosenKey}"
            ${isLocked ? "disabled" : ""}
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
      reveal && isAnswered && q.explanation
        ? `<div class="explanation"><strong>Пояснення:</strong> ${escapeHtml(q.explanation)}</div>`
        : "";

    let noteText = "";
    if (isLocked) {
      noteText = "На це питання ви вже відповіли до оновлення застосунку, тому змінити відповідь не можна.";
    } else if (reveal && isAnswered) {
      noteText = "Відповідь можна змінити, але в результат зараховано вашу першу відповідь.";
    }
    const noteHtml = noteText ? `<p class="muted answer-note">${noteText}</p>` : "";

    const navHtml = `
      <div class="quiz-nav">
        <button id="btn-prev" class="btn btn-secondary" type="button" ${step === 1 ? "disabled" : ""}>
          ← Попереднє
        </button>
        <button id="btn-next" class="btn btn-primary" type="button">
          ${step === total ? "Завершити" : "Наступне →"}
        </button>
      </div>`;

    appEl.innerHTML = `
      <div class="quiz-bar">
        <button id="btn-exit-save" class="btn-link" type="button">← Зберегти і вийти</button>
        <span>${step} / ${total}</span>
        <span>${reveal ? `Бали: <strong>${activeSession.score}</strong> · 🔥 ${activeSession.streak}` : "Відповіді приховано"}</span>
      </div>

      <div class="tag">${escapeHtml(label)}</div>

      <section class="card">
        <p class="question-text">${escapeHtml(q.question)}</p>
        ${imgHtml}
      </section>

      <section class="options-list">
        ${optionsHtml}
      </section>

      ${noteHtml}
      ${expHtml}
      ${navHtml}
    `;

    document.getElementById("btn-exit-save")?.addEventListener("click", () => {
      saveActiveSession(activeSession);
      activeSession = null;
      renderHome();
    });

    document.querySelectorAll(".option-btn").forEach((btn) => {
      btn.addEventListener("click", () => selectAnswer(compositeId, q, btn.dataset.key));
    });

    document.getElementById("btn-prev")?.addEventListener("click", () => {
      if (activeSession.currentIndex > 0) goToQuestion(activeSession.currentIndex - 1);
    });

    document.getElementById("btn-next")?.addEventListener("click", () => {
      if (activeSession.currentIndex + 1 < activeSession.questionIds.length) {
        goToQuestion(activeSession.currentIndex + 1);
        return;
      }
      const skipped = getSkippedIds(activeSession).length;
      if (skipped > 0 && !confirm(`Питань без відповіді: ${skipped}. Їх буде зараховано як неправильні. Завершити тест?`)) {
        return;
      }
      finishGame();
    });
  }

  function getSkippedIds(session) {
    return session.questionIds.filter((cid) => !(cid in session.results) && !session.locked.includes(cid));
  }

  // --- Екран 3: Завершення гри та збереження в історію ---
  function finishGame() {
    if (!activeSession) {
      renderHome();
      return;
    }

    const total = activeSession.questionIds.length;
    const correct = activeSession.score;
    const percent = toPercent(correct, total);
    const passed = isPassed(correct, total);

    const results = activeSession.results || {};
    // Для повторного проходження: помилки та пропущені питання
    const mistakeIds = activeSession.questionIds.filter(
      (cid) => results[cid] !== true && !activeSession.locked.includes(cid)
    );
    const skippedCount = getSkippedIds(activeSession).length;

    // Статистика за предметами (лише якщо є дані про всі відповіді цієї гри)
    const perSubject = {};
    const complete = activeSession.locked.length === 0;
    if (complete) {
      activeSession.questionIds.forEach((cid) => {
        const subjectId = findQuestionByCompositeId(cid).subjectId;
        const row = (perSubject[subjectId] ||= { correct: 0, total: 0 });
        row.total += 1;
        if (results[cid]) row.correct += 1;
      });
    }

    // Від найкращого предмета до найгіршого
    const breakdownRows = Object.entries(perSubject)
      .sort(([, a], [, b]) => b.correct / b.total - a.correct / a.total)
      .map(([subjectId, row]) => {
        const value = toPercent(row.correct, row.total);
        const cls = isPassed(row.correct, row.total) ? "pass" : "fail";
        return `
          <li>
            <div class="breakdown-head">
              <span>${escapeHtml(getSubjectName(subjectId))}</span>
              <strong class="${cls}">${value}% <span class="muted">(${row.correct}/${row.total})</span></strong>
            </div>
            <div class="bar"><div class="bar-fill ${cls}" style="width: ${value}%"></div></div>
          </li>`;
      })
      .join("");

    const breakdownHtml = breakdownRows
      ? `
      <section class="card">
        <h3>Результат за предметами</h3>
        <p class="muted">Частка правильних відповідей, від найкращого до найгіршого</p>
        <ul class="breakdown-list">${breakdownRows}</ul>
      </section>`
      : "";
    const label = getModeLabel(activeSession.mode, activeSession.subjectId);

    const stats = loadStatsSync();
    stats.bestStreak = Math.max(stats.bestStreak || 0, getStreaks(activeSession).best);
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
    const finishedShowAnswers = activeSession.showAnswers !== false;

    saveActiveSession(null);
    activeSession = null;

    appEl.innerHTML = `
      <section class="card result-card">
        <h2>Гру завершено!</h2>
        <p class="muted">${escapeHtml(label)}</p>

        <div class="score-total ${passed ? "pass" : "fail"}">
          <span class="score-value">${percent}%</span>
          <span>${passed ? "Поріг" : "Нижче порога"} ${PASS_PERCENT}%${passed ? " подолано" : ""}</span>
        </div>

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
            <span class="big-stat">${total - correct}</span>
            <span class="muted">${skippedCount > 0 ? "Помилки та пропуски" : "Помилки"}</span>
          </div>
        </div>

        <p class="saved-note">✅ Результат автоматично збережено у вашому профілі.</p>

        <div class="stack-actions">
          ${
            mistakeIds.length > 0
              ? `<button id="btn-retry-mistakes" class="btn btn-primary" type="button">Перепройти помилки${skippedCount > 0 ? " та пропущені" : ""} (${mistakeIds.length})</button>`
              : ""
          }
          ${
            finishedMode !== MISTAKES_MODE
              ? `<button id="btn-again" class="btn btn-secondary" type="button">Зіграти ще раз</button>`
              : ""
          }
          <button id="btn-home" class="btn btn-secondary" type="button">На головну</button>
          ${
            tg
              ? `<button id="btn-send-tg" class="btn btn-secondary" type="button">Надіслати результат у Telegram</button>`
              : ""
          }
        </div>
      </section>

      ${breakdownHtml}
    `;
    window.scrollTo(0, 0);

    document.getElementById("btn-retry-mistakes")?.addEventListener("click", () => {
      // Режим показу відповідей — поточне налаштування того тесту, який щойно пройдено
      startNewGame(MISTAKES_MODE, null, mistakeIds, finishedShowAnswers);
      window.scrollTo(0, 0);
    });

    document.getElementById("btn-again")?.addEventListener("click", () => {
      startNewGame(finishedMode, finishedSubject, [], finishedShowAnswers);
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
