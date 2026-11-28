(() => {
  const tg = window.Telegram?.WebApp || null;
  if (tg) {
    tg.ready();
    tg.expand();
  }

  // Визначаємо ідентифікатор гравця (з Telegram або локальний профіль браузера)
  const tgUser = tg?.initDataUnsafe?.user || null;
  const playerId = tgUser?.id ? `tg_${tgUser.id}` : "guest_local";
  const playerName = tgUser
    ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ") || tgUser.username || "Гравець"
    : "Локальний гравець";

  const STORAGE_KEY = `krok1_pharmacy_progress_${playerId}`;
  const SESSION_KEY = `krok1_pharmacy_active_session_${playerId}`;

  // 8 предметів КРОК 1 ("Фармація")
  const SUBJECTS = [
    { id: "pharmacology", name: "Фармакологія" },
    { id: "analytical_chem", name: "Аналітична хімія" },
    { id: "organic_chem", name: "Органічна хімія" },
    { id: "biochemistry", name: "Біологічна хімія" },
    { id: "physiology", name: "Фізіологія з основами анатомії" },
    { id: "microbiology", name: "Мікробіологія" },
    { id: "pathophysiology", name: "Патофізіологія" },
    { id: "botany_pharmacognosy", name: "Ботаніка та фармакогнозія" },
  ];

  // Нормалізуємо базу запитань із data/tests.js (підтримка різних форматів змінної)
  function getRawQuestions() {
    const raw =
      window.TESTS ||
      window.QUESTIONS ||
      window.KROK_TESTS ||
      (typeof TESTS !== "undefined" ? TESTS : null) ||
      [];

    if (Array.isArray(raw)) return raw;

    // Якщо в data/tests.js об'єкт вигляду { pharmacology: [...], analytical_chem: [...] }
    if (raw && typeof raw === "object") {
      const merged = [];
      Object.entries(raw).forEach(([subjectKey, items]) => {
        if (Array.isArray(items)) {
          items.forEach((item, idx) => {
            merged.push({
              ...item,
              id: item.id ?? `${subjectKey}_${idx + 1}`,
              subjectId: item.subjectId || item.subject || subjectKey,
            });
          });
        }
      });
      return merged;
    }

    return [];
  }

  const ALL_QUESTIONS = getRawQuestions().map((q, idx) => ({
    id: String(q.id ?? idx + 1),
    subjectId: q.subjectId || q.subject || "pharmacology",
    question: q.question || q.text || "",
    options: q.options || q.answers || {},
    correct: q.correct || q.answer || "",
    explanation: q.explanation || "",
    image: q.image || null,
  }));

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
        bySubject: { ...base.bySubject, ...(parsed.bySubject || {}) },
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
          // Беремо свіжішу або повнішу версію прогресу
          if (
            (cloudStats.updatedAt || 0) > (localStats.updatedAt || 0) ||
            (cloudStats.totalAnswered || 0) > (localStats.totalAnswered || 0)
          ) {
            const base = getDefaultStats();
            cachedStats = {
              ...base,
              ...cloudStats,
              bySubject: { ...base.bySubject, ...(cloudStats.bySubject || {}) },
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
    const overallPct =
      stats.totalAnswered > 0
        ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100)
        : 0;

    const resumeHtml = savedSession
      ? `
      <div class="card resume-card">
        <div>
          <strong>Є незавершена гра</strong>
          <div class="muted">
            ${savedSession.mode === "all" ? "Усі предмети" : getSubjectName(savedSession.subjectId)}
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
      const pct = st.answered > 0 ? Math.round((st.correct / st.answered) * 100) : 0;

      return `
        <button class="subject-card" data-subject="${subj.id}" type="button">
          <div class="subject-title">${escapeHtml(subj.name)}</div>
          <div class="muted">Тестів у базі: ${totalInDb}</div>
          <div class="subject-progress">Результат: ${st.correct}/${st.answered} (${pct}%)</div>
        </button>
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
      <section class="card stats-summary">
        <div>
          <div class="muted">Загальний прогрес гравця (${escapeHtml(playerName)})</div>
          <div class="big-stat">${stats.totalCorrect} / ${stats.totalAnswered} (${overallPct}%)</div>
        </div>
        <div class="streak-box">
          <span class="muted">Макс. серія</span>
          <strong>🔥 ${stats.bestStreak || 0}</strong>
        </div>
      </section>

      ${resumeHtml}

      <section class="card">
        <button id="btn-start-all" class="btn btn-primary btn-lg" type="button">
          🔀 Грати: Усі предмети загалом (${ALL_QUESTIONS.length})
        </button>
      </section>

      <h2 class="section-title">Оберіть один із 8 предметів:</h2>
      <section class="subjects-grid">
        ${subjectsHtml}
      </section>

      ${historyHtml}
    `;

    document.getElementById("btn-start-all")?.addEventListener("click", () => {
      startNewGame("all", null);
    });

    document.querySelectorAll(".subject-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        startNewGame("single", btn.dataset.subject);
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

  // --- Запуск нової гри ---
  function startNewGame(mode, subjectId) {
    const pool =
      mode === "all"
        ? ALL_QUESTIONS
        : ALL_QUESTIONS.filter((q) => q.subjectId === subjectId);

    if (pool.length === 0) {
      alert("Для цього розділу у data/tests.js ще немає запитань.");
      return;
    }

    const shuffled = shuffle(pool);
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
    const [subj, id] = compositeId.split("::");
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
    const label =
      activeSession.mode === "all"
        ? `Усі предмети · ${getSubjectName(q.subjectId)} · №${q.id}`
        : `${getSubjectName(q.subjectId)} · №${q.id}`;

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
            <strong>${escapeHtml(key)}.</strong> ${escapeHtml(val)}
          </button>
        `;
      })
      .join("");

    const imgHtml = q.image
      ? `<img class="question-img" src="${escapeHtml(q.image)}" alt="Схема або формула" />`
      : "";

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
    const label =
      activeSession.mode === "all"
        ? "Усі предмети загалом"
        : getSubjectName(activeSession.subjectId);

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
