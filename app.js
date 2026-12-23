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
      // старі клієнти не підтримують ці (() => {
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

  // --- Захист від повторів: у базі є однакові питання під різними номерами ---
  // Картинки з однаковим вмістом, але різними назвами файлів
  const SAME_IMAGES = {"org1288_B.png": "org1185_B.png", "org1505_A.png": "org1187_A.png", "org1304_A.png": "org1301_A.png", "org1304_B.png": "org1301_B.png", "org1304_C.png": "org1301_C.png", "org1304_D.png": "org1301_D.png", "org1304_E.png": "org1301_E.png", "org1304_q1.png": "org1301_q1.png", "org1426_q1.png": "org1415_q1.png", "org1427_A.png": "org1416_A.png", "org1427_B.png": "org1416_B.png", "org1427_C.png": "org1416_C.png", "org1427_D.png": "org1416_D.png", "org1427_E.png": "org1416_E.png", "org1428_q1.png": "org1417_q1.png", "org1429_A.png": "org1418_A.png", "org1429_B.png": "org1418_B.png", "org1429_C.png": "org1418_C.png", "org1429_D.png": "org1418_D.png", "org1429_E.png": "org1418_E.png", "org1429_q1.png": "org1418_q1.png", "org1430_A.png": "org1419_A.png", "org1430_B.png": "org1419_B.png", "org1430_C.png": "org1419_C.png", "org1430_D.png": "org1419_D.png", "org1430_E.png": "org1419_E.png", "org1433_q1.png": "org1422_q1.png", "org1435_A.png": "org1424_A.png", "org1435_B.png": "org1424_B.png", "org1435_C.png": "org1424_C.png", "org1435_D.png": "org1424_D.png", "org1435_E.png": "org1424_E.png", "org1435_q1.png": "org1424_q1.png", "org1506_q1.png": "org1502_q1.png", "org1507_A.png": "org1503_A.png", "org1507_D.png": "org1503_D.png", "org1507_E.png": "org1503_E.png", "org1507_q1.png": "org1503_q1.png", "org1529_A.png": "org1519_A.png", "org1529_B.png": "org1519_B.png", "org1529_C.png": "org1519_C.png", "org1529_D.png": "org1519_D.png", "org1529_E.png": "org1519_E.png", "org1529_q1.png": "org1519_q1.png", "org1530_A.png": "org1520_A.png", "org1530_B.png": "org1520_B.png", "org1530_C.png": "org1520_C.png", "org1530_D.png": "org1520_D.png", "org1530_E.png": "org1520_E.png", "org1531_A.png": "org1521_A.png", "org1531_B.png": "org1521_B.png", "org1531_C.png": "org1521_C.png", "org1531_D.png": "org1521_D.png", "org1531_E.png": "org1521_E.png", "org1537_q1.png": "org1527_q1.png", "org1567_E.png": "org1538_B.png", "org1567_C.png": "org1538_D.png", "org1626_q1.png": "org1622_q1.png", "org1675_q1.png": "org1674_q1.png"};

  // Латинські літери, схожі на українські, прирівнюються; пробіли та розділові знаки ігноруються
  const LOOKALIKES = { a: "а", b: "в", c: "с", e: "е", i: "і", o: "о", p: "р", x: "х", y: "у" };

  function normalizeText(text) {
    return String(text ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[abceiopxy]/g, (ch) => LOOKALIKES[ch])
      .replace(/[^\p{L}\p{N}+\-=<>→%]/gu, "");
  }

  function imageKey(src) {
    const name = String(src ?? "").split("/").pop();
    return SAME_IMAGES[name] || name;
  }

  // Ключ питання: однаковий текст і ті самі картинки означають повтор
  function getQuestionKey(q) {
    return `${normalizeText(q.question)}|${q.images.map(imageKey).join(",")}`;
  }

  // Бере зі списку по порядку не більше limit питань, пропускаючи повтори.
  // seen спільний для всього тесту, тому повтори відсіюються і між предметами.
  function takeUnique(list, limit = Infinity, seen = new Set()) {
    const result = [];
    for (const q of list) {
      if (result.length >= limit) break;
      const key = getQuestionKey(q);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(q);
    }
    return result;
  }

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
  // Питання останньої завершеної симуляції (короткі хеші), щоб наступна їх не повторювала.
  // Зберігається лише одна, остання симуляція: у третій можуть знову трапитись питання з першої.
  const SIM_LAST_KEY = `krok1_pharmacy_sim_last_${playerId}`;

  function hashKey(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function loadLastSimulation() {
    try {
      const arr = JSON.parse(localStorage.getItem(SIM_LAST_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveLastSimulation(questionIds) {
    try {
      const hashes = questionIds
        .map(findQuestionByCompositeId)
        .filter(Boolean)
        .map((q) => hashKey(getQuestionKey(q)));
      localStorage.setItem(SIM_LAST_KEY, JSON.stringify(hashes));
    } catch {
      // сховище недоступне — наступна симуляція просто не матиме обмежень
    }
  }

  function buildSimulationQuestions() {
    const picked = [];
    const seen = new Set();
    const recent = loadLastSimulation();
    for (const [key, percent] of Object.entries(SIM_DISTRIBUTION)) {
      const need = (SIM_TOTAL * percent) / 100;
      const pool = ALL_QUESTIONS.filter((q) => q.subjectKey === key);
      const fresh = pool.filter((q) => !recent.has(hashKey(getQuestionKey(q))));
      let chosen = takeUnique(shuffle(fresh), need, seen);
      // Якщо нових питань з предмета бракує — добираємо з попередньої симуляції
      if (chosen.length < need) {
        const old = pool.filter((q) => recent.has(hashKey(getQuestionKey(q))));
        chosen = chosen.concat(takeUnique(shuffle(old), need - chosen.length, seen));
      }
      if (chosen.length < need) return null;
      picked.push(...chosen);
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
        // CloudStorage приймає не більше 4096 символів на значення — відкидаємо найстаріші записи історії
        const cloud = { ...stats, history: [...stats.history] };
        let json = JSON.stringify(cloud);
        while (json.length > 4096 && cloud.history.length > 0) {
          cloud.history.pop();
          json = JSON.stringify(cloud);
        }
        tg.CloudStorage.setItem("krok1_stats", json);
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

  // --- Збереження незавершених ігор ---
  // Кожен предмет має власний слот (single:<id>); окремі слоти мають також "all", "sim" та "mistakes".
  const SESSIONS_KEY = `krok1_pharmacy_sessions_${playerId}`;

  const getSlot = (mode, subjectId) => (mode === "single" ? `single:${subjectId}` : mode);

  function readSessionsMap() {
    let map = {};
    try {
      map = JSON.parse(localStorage.getItem(SESSIONS_KEY) || "{}") || {};
      // Переносимо єдину збережену гру зі старої версії застосунку
      const legacyRaw = localStorage.getItem(SESSION_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (legacy && legacy.mode) {
          const slot = getSlot(legacy.mode, legacy.subjectId);
          if (!map[slot]) map[slot] = legacy;
        }
        localStorage.removeItem(SESSION_KEY);
        localStorage.setItem(SESSIONS_KEY, JSON.stringify(map));
      }
    } catch {
      map = {};
    }
    return map;
  }

  function writeSessionsMap(map) {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(map));
    } catch (e) {
      console.warn("Не вдалося зберегти активну сесію:", e);
    }
  }

  function saveActiveSession(session) {
    if (!session) return;
    const map = readSessionsMap();
    map[getSlot(session.mode, session.subjectId)] = session;
    writeSessionsMap(map);
  }

  function clearSession(slot) {
    const map = readSessionsMap();
    delete map[slot];
    writeSessionsMap(map);
  }

  function clearAllSessions() {
    writeSessionsMap({});
  }

  function isValidSession(parsed) {
    if (!parsed || !Array.isArray(parsed.questionIds) || parsed.questionIds.length === 0) return false;
    // Ігноруємо збережену гру, якщо її предмета більше немає в базі
    if (parsed.mode === "single" && !SUBJECTS.some((s) => s.id === parsed.subjectId)) return false;
    return parsed.questionIds.every((cid) => findQuestionByCompositeId(String(cid)));
  }

  function loadSession(slot) {
    const parsed = readSessionsMap()[slot];
    return isValidSession(parsed) ? parsed : null;
  }

  // Усі збережені ігри, окрім предметних (їх видно на картках предметів)
  function listGeneralSessions() {
    const map = readSessionsMap();
    return Object.entries(map).filter(([slot, sess]) => !slot.startsWith("single:") && isValidSession(sess));
  }

  // Скільки питань уже пройдено у збереженій грі
  function sessionDone(session) {
    return Object.keys(session.results || {}).length + (session.locked || []).length;
  }

  // --- Налаштування: чи показувати правильні відповіді під час симуляції КРОК (в інших режимах — завжди) ---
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

  // --- Теми оформлення ---
  // swatch — градієнт для превʼю кнопки; самі кольори задані в style.css (html[data-theme="..."])
  const THEMES = [
    { id: "auto", name: "Авто", swatch: "linear-gradient(90deg, #ffffff 50%, #1e293b 50%)" },
    { id: "bw", name: "Чорно-біла", swatch: "linear-gradient(90deg, #ffffff 50%, #000000 50%)" },
    { id: "pink-white", name: "Рожево-біла", swatch: "linear-gradient(90deg, #ffffff 50%, #ec4899 50%)" },
    { id: "pink-dark", name: "Рожево-темно-сіра", swatch: "linear-gradient(90deg, #2c2c32 50%, #f472b6 50%)" },
    { id: "blue-white", name: "Синьо-біла", swatch: "linear-gradient(90deg, #ffffff 50%, #2563eb 50%)" },
    { id: "blue-gray", name: "Синьо-сіра", swatch: "linear-gradient(90deg, #dfe3e8 50%, #2563eb 50%)" },
    { id: "white-purple", name: "Біло-фіолетова", swatch: "linear-gradient(90deg, #ffffff 50%, #7c3aed 50%)" },
    { id: "mint", name: "Мʼятна", swatch: "linear-gradient(90deg, #ffffff 50%, #0f766e 50%)" },
    { id: "sakura", name: "Сакура", swatch: "linear-gradient(90deg, #fffbfc 50%, #b83b63 50%)" },
    { id: "peach", name: "Персикова", swatch: "linear-gradient(90deg, #ffffff 50%, #c2451e 50%)" },
    { id: "coffee", name: "Кавова", swatch: "linear-gradient(90deg, #faf5ef 50%, #7a4a2b 50%)" },
    { id: "ocean", name: "Океан", swatch: "linear-gradient(90deg, #0f3042 50%, #38bdf8 50%)" },
    { id: "forest", name: "Лісова", swatch: "linear-gradient(90deg, #183024 50%, #86d993 50%)" },
    { id: "lavender-night", name: "Лавандова ніч", swatch: "linear-gradient(90deg, #241e3f 50%, #b7a4ff 50%)" },
    { id: "amoled", name: "Опівнічна", swatch: "linear-gradient(90deg, #000000 50%, #ffb454 50%)" },
    { id: "cherry", name: "Вишнева", swatch: "linear-gradient(90deg, #33141f 50%, #ff7a93 50%)" },
    { id: "leopard", name: "Леопардова", swatch: "radial-gradient(circle at 30% 40%, #2b1a0e 3px, transparent 4px), radial-gradient(circle at 70% 65%, #2b1a0e 3px, transparent 4px), #d99a45" },
    { id: "panda", name: "Панда", swatch: "radial-gradient(circle at 32% 50%, #111 5px, transparent 6px), radial-gradient(circle at 68% 50%, #111 5px, transparent 6px), #ffffff" },
    { id: "zebra", name: "Зебра", swatch: "repeating-linear-gradient(65deg, #111 0 5px, #fff 5px 11px)" },
    { id: "tiger", name: "Тигрова", swatch: "repeating-linear-gradient(65deg, #24130a 0 4px, #f08a1d 4px 11px)" },
    { id: "pink-leopard", name: "Темно-рожевий леопард", swatch: "radial-gradient(circle at 30% 40%, #0d0308 3px, transparent 4px), radial-gradient(circle at 70% 65%, #0d0308 3px, transparent 4px), #c9306f" },
    { id: "remielle", name: "Remielle", swatch: "linear-gradient(90deg, #fffdfd 35%, #e9779f 35% 68%, #231a2c 68%)" },
    { id: "remielle-dark", name: "Remielle темна", swatch: "linear-gradient(90deg, #1c1522 50%, #ff5c9a 50%)" },
  ];
  const THEME_KEY = `krok1_pharmacy_theme_${playerId}`;
  let currentTheme = "auto";
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEMES.some((t) => t.id === saved)) currentTheme = saved;
  } catch {
    // сховище недоступне — залишаємо «Авто»
  }

  function rgbToHex(rgb) {
    const m = String(rgb).match(/\d+/g);
    if (!m || m.length < 3) return null;
    return "#" + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
  }

  function applyTheme(id) {
    if (id === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", id);
    // Фарбуємо шапку й фон Telegram під обрану тему
    try {
      if (id === "auto") {
        tg?.setHeaderColor?.("bg_color");
        tg?.setBackgroundColor?.("bg_color");
      } else {
        const hex = rgbToHex(getComputedStyle(document.body).backgroundColor);
        if (hex) {
          tg?.setHeaderColor?.(hex);
          tg?.setBackgroundColor?.(hex);
        }
      }
    } catch {
      // старі клієнти Telegram не підтримують зміну кольорів
    }
  }

  function setTheme(id) {
    currentTheme = id;
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch (e) {
      console.warn("Не вдалося зберегти тему:", e);
    }
    applyTheme(id);
  }
  applyTheme(currentTheme);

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
    const generalSessions = listGeneralSessions();
    const dbWarningHtml =
      ALL_QUESTIONS.length === 0
        ? `
      <div class="card" style="border-color: var(--err); color: var(--err);">
        <strong>⚠️ Базу тестів не завантажено</strong>
        <div class="muted" style="margin-top: 4px; color: var(--text);">
          Перевірте, чи файл <code>tests.js</code> лежить у теці <code>data/</code> (або поруч з <code>index.html</code>) і чи немає в ньому синтаксичної помилки.
        </div>
      </div>`
        : "";

    const resumeHtml = generalSessions
      .map(
        ([slot, sess]) => `
      <div class="card resume-card">
        <div>
          <strong>Є незавершена гра</strong>
          <div class="muted">
            ${escapeHtml(getModeLabel(sess.mode, sess.subjectId))}
            · Питання ${sess.currentIndex + 1} з ${sess.questionIds.length}
            ${sess.showAnswers === false ? "" : `· Бали: ${sess.score}`}
          </div>
        </div>
        <div class="row-actions">
          <button class="btn btn-primary btn-resume" data-slot="${escapeHtml(slot)}" type="button">Продовжити гру</button>
          <button class="btn btn-secondary btn-discard-session" data-slot="${escapeHtml(slot)}" type="button">Скасувати</button>
        </div>
      </div>`
      )
      .join("");

    const subjectsHtml = SUBJECTS.map((subj) => {
      const totalInDb = ALL_QUESTIONS.filter((q) => q.subjectId === subj.id).length;
      const st = stats.bySubject[subj.id] || { answered: 0, correct: 0 };
      const wrong = Math.max(0, st.answered - st.correct);
      const saved = loadSession(getSlot("single", subj.id));
      const progressHtml = saved
        ? `<div class="subject-progress">▶ Збережено: пройдено ${sessionDone(saved)} з ${saved.questionIds.length}</div>`
        : "";

      return `
        <div class="subject-card" data-subject="${escapeHtml(subj.id)}" role="button" tabindex="0">
          <div class="subject-title">${escapeHtml(subj.name)}</div>
          <div class="subject-stats">
            <span class="stat-ok">✅ Правильно: <strong>${st.correct}</strong></span>
            <span class="stat-bad">❌ Неправильно: <strong>${wrong}</strong></span>
          </div>
          <div class="muted">Тестів у базі: ${totalInDb}</div>
          ${progressHtml}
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
          🔀 Грати: Усі предмети загалом
        </button>
      </section>

      <section class="card">
        <button id="btn-start-sim" class="btn btn-primary btn-lg" type="button">
          🎓 ${SIM_TITLE}
        </button>
        <div class="muted">${SIM_TOTAL} питань · розподіл за предметами у відсотках</div>
        <label class="setting-row sim-setting">
          <span>
            <strong>Показувати відповіді під час симуляції</strong>
            <span class="muted setting-hint">Якщо вимкнено, ви побачите лише результат у кінці</span>
          </span>
          <input id="chk-show-answers" type="checkbox" ${showAnswersPref ? "checked" : ""} />
        </label>
      </section>

      <h2 class="section-title">Оберіть предмет (${SUBJECTS.length}):</h2>
      <section class="subjects-grid">
        ${subjectsHtml}
      </section>

      ${historyHtml}

      <section class="card">
        <label for="theme-select"><strong>🎨 Тема оформлення</strong></label>
        <div class="theme-picker">
          <span class="theme-swatch" id="theme-preview"></span>
          <select class="theme-select" id="theme-select">
            ${THEMES.map(
              (t) => `<option value="${t.id}" ${t.id === currentTheme ? "selected" : ""}>${escapeHtml(t.name)}</option>`
            ).join("")}
          </select>
        </div>
      </section>
    `;

    const themeSelect = document.getElementById("theme-select");
    const showPreview = () => {
      const theme = THEMES.find((t) => t.id === themeSelect.value);
      document.getElementById("theme-preview").style.background = theme.swatch;
    };
    showPreview();
    themeSelect.addEventListener("change", () => {
      setTheme(themeSelect.value);
      showPreview();
    });

    document.getElementById("btn-start-all")?.addEventListener("click", () => {
      showResumeChoice("all", null);
    });

    document.getElementById("chk-show-answers")?.addEventListener("change", (e) => {
      setShowAnswersPref(e.target.checked);
    });

    document.getElementById("btn-start-sim")?.addEventListener("click", () => {
      showResumeChoice(SIM_MODE, null);
    });

    document.querySelectorAll(".subject-card").forEach((card) => {
      const start = () => showResumeChoice("single", card.dataset.subject);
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

    document.querySelectorAll(".btn-resume").forEach((btn) => {
      btn.addEventListener("click", () => resumeSession(loadSession(btn.dataset.slot)));
    });

    document.querySelectorAll(".btn-discard-session").forEach((btn) => {
      btn.addEventListener("click", () => {
        clearSession(btn.dataset.slot);
        renderHome();
      });
    });

    document.getElementById("btn-clear-stats")?.addEventListener("click", () => {
      if (confirm("Видалити всю збережену статистику гравця?")) {
        const fresh = getDefaultStats();
        saveStats(fresh);
        clearAllSessions();
        renderHome();
      }
    });
  }

  // Обнуляє лічильники правильних/неправильних відповідей одного предмета
  function clearSubjectStats(subjectId) {
    const stats = loadStatsSync();
    const st = stats.bySubject[subjectId] || { answered: 0, correct: 0 };
    stats.totalAnswered = Math.max(0, (stats.totalAnswered || 0) - st.answered);
    stats.totalCorrect = Math.max(0, (stats.totalCorrect || 0) - st.correct);
    stats.bySubject[subjectId] = { answered: 0, correct: 0 };
    saveStats(stats);
  }

  // Кнопка «Скинути результат» на картці предмета: лічильники та збережене проходження
  function resetSubjectStats(subjectId) {
    if (!confirm(`Скинути результат з предмета «${getSubjectName(subjectId)}» і почати рахувати спочатку?`)) {
      return;
    }
    clearSubjectStats(subjectId);
    clearSession(getSlot("single", subjectId));
    renderHome();
  }

  function resumeSession(session) {
    if (!session) {
      renderHome();
      return;
    }
    upgradeSession(session);
    activeSession = session;
    renderQuestion();
    window.scrollTo(0, 0);
  }

  // Якщо є збережена гра — пропонує «Продовжити» або «Скинути прогрес», інакше одразу починає нову
  function showResumeChoice(mode, subjectId) {
    const slot = getSlot(mode, subjectId);
    const saved = loadSession(slot);
    if (!saved) {
      startNewGame(mode, subjectId);
      return;
    }

    const isSubject = mode === "single";
    const title = getModeLabel(mode, subjectId);
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal card" role="dialog" aria-modal="true">
        <h3>${escapeHtml(title)}</h3>
        <p class="muted">Є збережений прогрес: пройдено ${sessionDone(saved)} з ${saved.questionIds.length} питань.</p>
        <div class="stack-actions">
          <button id="modal-continue" class="btn btn-primary" type="button">Продовжити</button>
          <button id="modal-reset" class="btn btn-secondary" type="button">Скинути прогрес</button>
          <button id="modal-cancel" class="btn-link" type="button">Скасувати</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelector("#modal-cancel").addEventListener("click", close);
    overlay.querySelector("#modal-continue").addEventListener("click", () => {
      close();
      resumeSession(saved);
    });
    overlay.querySelector("#modal-reset").addEventListener("click", () => {
      const text = isSubject
        ? `Скинути прогрес з предмета «${title}»? Збережене проходження та лічильники правильних і неправильних відповідей буде обнулено, тест почнеться спочатку.`
        : `Скинути збережений прогрес («${title}») і почати спочатку?`;
      if (!confirm(text)) return;
      close();
      clearSession(slot);
      if (isSubject) clearSubjectStats(subjectId);
      startNewGame(mode, subjectId);
    });
  }

  // --- Запуск нової гри ---
  function startNewGame(mode, subjectId, mistakeIds = [], showAnswers) {
    // Налаштування діє лише для симуляції КРОК; в усіх інших режимах відповіді показуються завжди
    if (showAnswers === undefined) showAnswers = mode === SIM_MODE ? showAnswersPref : true;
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
        const names = {
          farmakologiya: "фармакологія", organichna: "органічна хімія", analitychna: "аналітична хімія",
          fizkolo: "фізколоїдна хімія", botanika: "ботаніка", mikrobiologiya: "мікробіологія",
          patofiz: "патофізіологія", biokhimiya: "біохімія",
        };
        const lacking = Object.entries(SIM_DISTRIBUTION)
          .filter(([key, percent]) =>
            takeUnique(ALL_QUESTIONS.filter((q) => q.subjectKey === key)).length < (SIM_TOTAL * percent) / 100)
          .map(([key]) => names[key] || key);
        alert(`Для симуляції бракує запитань з предметів: ${lacking.join(", ")}.`);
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
      shuffled = takeUnique(shuffle(pool));
    }
    activeSession = {
      mode,
      subjectId,
      questionIds: shuffled.map((q) => `${q.subjectId}::${q.id}`),
      currentIndex: 0,
      score: 0,
      streak: 0,
      showAnswers,
      answers: {}, // "предмет::номер" -> підтверджений варіант
      pending: {}, // "предмет::номер" -> обраний, але ще не підтверджений варіант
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
    // Гри, збережені до появи кнопки «Підтвердити»: усі наявні відповіді вважаються підтвердженими
    session.pending = session.pending || {};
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

  // Вибір варіанта: відповідь ще не зараховується, її потрібно підтвердити кнопкою
  function pickAnswer(compositeId, chosen) {
    const session = activeSession;
    if (compositeId in session.answers || session.locked.includes(compositeId)) return;
    if (session.pending[compositeId] === chosen) return;
    session.pending[compositeId] = chosen;
    saveActiveSession(session);
    renderQuestion();
  }

  // Підтвердження відповіді: зараховує її, блокує зміну і відкриває правильну відповідь та навігацію
  function confirmAnswer(compositeId, q) {
    const session = activeSession;
    const chosen = session.pending[compositeId];
    if (chosen === undefined || compositeId in session.answers || session.locked.includes(compositeId)) return;

    const reveal = session.showAnswers !== false;
    const isCorrect = chosen === q.correct;
    session.answers[compositeId] = chosen;
    delete session.pending[compositeId];
    session.results[compositeId] = isCorrect;
    session.order.push(compositeId);

    // Кожне питання враховується у статистиці один раз
    const stats = loadStatsSync();
    const st = (stats.bySubject[q.subjectId] ||= { answered: 0, correct: 0 });
    stats.totalAnswered += 1;
    st.answered += 1;
    if (isCorrect) {
      stats.totalCorrect += 1;
      st.correct = Math.min(st.answered, st.correct + 1);
    }

    session.score = session.legacyScore + Object.values(session.results).filter(Boolean).length;
    session.streak = getStreaks(session).current;
    // Без показу відповідей найкраща серія рахується після завершення тесту
    if (reveal) stats.bestStreak = Math.max(stats.bestStreak || 0, session.streak);
    saveStats(stats);

    saveActiveSession(session);
    renderQuestion();
  }

  // Скасовує підтверджену відповідь: прибирає її зі статистики й дозволяє обрати та підтвердити іншу
  function changeAnswer(compositeId, q) {
    const session = activeSession;
    const old = session.answers[compositeId];
    if (old === undefined || session.locked.includes(compositeId)) return;
    const wasCorrect = session.results[compositeId] === true;

    delete session.answers[compositeId];
    delete session.results[compositeId];
    session.order = session.order.filter((cid) => cid !== compositeId);
    session.pending[compositeId] = old;

    const stats = loadStatsSync();
    const st = (stats.bySubject[q.subjectId] ||= { answered: 0, correct: 0 });
    stats.totalAnswered = Math.max(0, (stats.totalAnswered || 0) - 1);
    st.answered = Math.max(0, st.answered - 1);
    if (wasCorrect) {
      stats.totalCorrect = Math.max(0, (stats.totalCorrect || 0) - 1);
      st.correct = Math.max(0, st.correct - 1);
    }
    saveStats(stats);

    session.score = session.legacyScore + Object.values(session.results).filter(Boolean).length;
    session.streak = getStreaks(session).current;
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

    const confirmedKey = activeSession.answers[compositeId];
    const isLocked = activeSession.locked.includes(compositeId);
    // Питання завершене, якщо відповідь підтверджено (або це стара гра, де відповідь уже не змінити)
    const isAnswered = confirmedKey !== undefined || isLocked;
    const chosenKey = isAnswered ? confirmedKey : activeSession.pending[compositeId];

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
            ${isAnswered ? "disabled" : ""}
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

    const confirmHtml = `
      <div class="quiz-nav">
        <button id="btn-confirm" class="btn btn-primary" type="button" ${chosenKey === undefined ? "disabled" : ""}>
          Підтвердити
        </button>
      </div>`;

    const canChange = confirmedKey !== undefined && !isLocked;
    const changeHtml = canChange
      ? `<div class="quiz-nav"><button id="btn-change" class="btn btn-secondary" type="button">✏️ Змінити відповідь</button></div>`
      : "";

    const navHtml = `
      ${changeHtml}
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

      ${expHtml}
      ${isAnswered ? navHtml : confirmHtml}
    `;

    document.getElementById("btn-exit-save")?.addEventListener("click", () => {
      saveActiveSession(activeSession);
      activeSession = null;
      renderHome();
    });

    document.querySelectorAll(".option-btn").forEach((btn) => {
      btn.addEventListener("click", () => pickAnswer(compositeId, btn.dataset.key));
    });

    document.getElementById("btn-confirm")?.addEventListener("click", () => confirmAnswer(compositeId, q));
    document.getElementById("btn-change")?.addEventListener("click", () => changeAnswer(compositeId, q));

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

    if (finishedMode === SIM_MODE) saveLastSimulation(activeSession.questionIds);

    clearSession(getSlot(finishedMode, finishedSubject));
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
    // Статистика вже зберігається після кожної відповіді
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

  // --- Захист від повторів: у базі є однакові питання під різними номерами ---
  // Картинки з однаковим вмістом, але різними назвами файлів
  const SAME_IMAGES = {"org1288_B.png": "org1185_B.png", "org1505_A.png": "org1187_A.png", "org1304_A.png": "org1301_A.png", "org1304_B.png": "org1301_B.png", "org1304_C.png": "org1301_C.png", "org1304_D.png": "org1301_D.png", "org1304_E.png": "org1301_E.png", "org1304_q1.png": "org1301_q1.png", "org1426_q1.png": "org1415_q1.png", "org1427_A.png": "org1416_A.png", "org1427_B.png": "org1416_B.png", "org1427_C.png": "org1416_C.png", "org1427_D.png": "org1416_D.png", "org1427_E.png": "org1416_E.png", "org1428_q1.png": "org1417_q1.png", "org1429_A.png": "org1418_A.png", "org1429_B.png": "org1418_B.png", "org1429_C.png": "org1418_C.png", "org1429_D.png": "org1418_D.png", "org1429_E.png": "org1418_E.png", "org1429_q1.png": "org1418_q1.png", "org1430_A.png": "org1419_A.png", "org1430_B.png": "org1419_B.png", "org1430_C.png": "org1419_C.png", "org1430_D.png": "org1419_D.png", "org1430_E.png": "org1419_E.png", "org1433_q1.png": "org1422_q1.png", "org1435_A.png": "org1424_A.png", "org1435_B.png": "org1424_B.png", "org1435_C.png": "org1424_C.png", "org1435_D.png": "org1424_D.png", "org1435_E.png": "org1424_E.png", "org1435_q1.png": "org1424_q1.png", "org1506_q1.png": "org1502_q1.png", "org1507_A.png": "org1503_A.png", "org1507_D.png": "org1503_D.png", "org1507_E.png": "org1503_E.png", "org1507_q1.png": "org1503_q1.png", "org1529_A.png": "org1519_A.png", "org1529_B.png": "org1519_B.png", "org1529_C.png": "org1519_C.png", "org1529_D.png": "org1519_D.png", "org1529_E.png": "org1519_E.png", "org1529_q1.png": "org1519_q1.png", "org1530_A.png": "org1520_A.png", "org1530_B.png": "org1520_B.png", "org1530_C.png": "org1520_C.png", "org1530_D.png": "org1520_D.png", "org1530_E.png": "org1520_E.png", "org1531_A.png": "org1521_A.png", "org1531_B.png": "org1521_B.png", "org1531_C.png": "org1521_C.png", "org1531_D.png": "org1521_D.png", "org1531_E.png": "org1521_E.png", "org1537_q1.png": "org1527_q1.png", "org1567_E.png": "org1538_B.png", "org1567_C.png": "org1538_D.png", "org1626_q1.png": "org1622_q1.png", "org1675_q1.png": "org1674_q1.png"};

  // Латинські літери, схожі на українські, прирівнюються; пробіли та розділові знаки ігноруються
  const LOOKALIKES = { a: "а", b: "в", c: "с", e: "е", i: "і", o: "о", p: "р", x: "х", y: "у" };

  function normalizeText(text) {
    return String(text ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[abceiopxy]/g, (ch) => LOOKALIKES[ch])
      .replace(/[^\p{L}\p{N}+\-=<>→%]/gu, "");
  }

  function imageKey(src) {
    const name = String(src ?? "").split("/").pop();
    return SAME_IMAGES[name] || name;
  }

  // Ключ питання: однаковий текст і ті самі картинки означають повтор
  function getQuestionKey(q) {
    return `${normalizeText(q.question)}|${q.images.map(imageKey).join(",")}`;
  }

  // Бере зі списку по порядку не більше limit питань, пропускаючи повтори.
  // seen спільний для всього тесту, тому повтори відсіюються і між предметами.
  function takeUnique(list, limit = Infinity, seen = new Set()) {
    const result = [];
    for (const q of list) {
      if (result.length >= limit) break;
      const key = getQuestionKey(q);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(q);
    }
    return result;
  }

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
  // Питання останньої завершеної симуляції (короткі хеші), щоб наступна їх не повторювала.
  // Зберігається лише одна, остання симуляція: у третій можуть знову трапитись питання з першої.
  const SIM_LAST_KEY = `krok1_pharmacy_sim_last_${playerId}`;

  function hashKey(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function loadLastSimulation() {
    try {
      const arr = JSON.parse(localStorage.getItem(SIM_LAST_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveLastSimulation(questionIds) {
    try {
      const hashes = questionIds
        .map(findQuestionByCompositeId)
        .filter(Boolean)
        .map((q) => hashKey(getQuestionKey(q)));
      localStorage.setItem(SIM_LAST_KEY, JSON.stringify(hashes));
    } catch {
      // сховище недоступне — наступна симуляція просто не матиме обмежень
    }
  }

  function buildSimulationQuestions() {
    const picked = [];
    const seen = new Set();
    const recent = loadLastSimulation();
    for (const [key, percent] of Object.entries(SIM_DISTRIBUTION)) {
      const need = (SIM_TOTAL * percent) / 100;
      const pool = ALL_QUESTIONS.filter((q) => q.subjectKey === key);
      const fresh = pool.filter((q) => !recent.has(hashKey(getQuestionKey(q))));
      let chosen = takeUnique(shuffle(fresh), need, seen);
      // Якщо нових питань з предмета бракує — добираємо з попередньої симуляції
      if (chosen.length < need) {
        const old = pool.filter((q) => recent.has(hashKey(getQuestionKey(q))));
        chosen = chosen.concat(takeUnique(shuffle(old), need - chosen.length, seen));
      }
      if (chosen.length < need) return null;
      picked.push(...chosen);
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
        // CloudStorage приймає не більше 4096 символів на значення — відкидаємо найстаріші записи історії
        const cloud = { ...stats, history: [...stats.history] };
        let json = JSON.stringify(cloud);
        while (json.length > 4096 && cloud.history.length > 0) {
          cloud.history.pop();
          json = JSON.stringify(cloud);
        }
        tg.CloudStorage.setItem("krok1_stats", json);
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

  // --- Збереження незавершених ігор ---
  // Кожен предмет має власний слот (single:<id>); окремі слоти мають також "all", "sim" та "mistakes".
  const SESSIONS_KEY = `krok1_pharmacy_sessions_${playerId}`;

  const getSlot = (mode, subjectId) => (mode === "single" ? `single:${subjectId}` : mode);

  function readSessionsMap() {
    let map = {};
    try {
      map = JSON.parse(localStorage.getItem(SESSIONS_KEY) || "{}") || {};
      // Переносимо єдину збережену гру зі старої версії застосунку
      const legacyRaw = localStorage.getItem(SESSION_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (legacy && legacy.mode) {
          const slot = getSlot(legacy.mode, legacy.subjectId);
          if (!map[slot]) map[slot] = legacy;
        }
        localStorage.removeItem(SESSION_KEY);
        localStorage.setItem(SESSIONS_KEY, JSON.stringify(map));
      }
    } catch {
      map = {};
    }
    return map;
  }

  function writeSessionsMap(map) {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(map));
    } catch (e) {
      console.warn("Не вдалося зберегти активну сесію:", e);
    }
  }

  function saveActiveSession(session) {
    if (!session) return;
    const map = readSessionsMap();
    map[getSlot(session.mode, session.subjectId)] = session;
    writeSessionsMap(map);
  }

  function clearSession(slot) {
    const map = readSessionsMap();
    delete map[slot];
    writeSessionsMap(map);
  }

  function clearAllSessions() {
    writeSessionsMap({});
  }

  function isValidSession(parsed) {
    if (!parsed || !Array.isArray(parsed.questionIds) || parsed.questionIds.length === 0) return false;
    // Ігноруємо збережену гру, якщо її предмета більше немає в базі
    if (parsed.mode === "single" && !SUBJECTS.some((s) => s.id === parsed.subjectId)) return false;
    return parsed.questionIds.every((cid) => findQuestionByCompositeId(String(cid)));
  }

  function loadSession(slot) {
    const parsed = readSessionsMap()[slot];
    return isValidSession(parsed) ? parsed : null;
  }

  // Усі збережені ігри, окрім предметних (їх видно на картках предметів)
  function listGeneralSessions() {
    const map = readSessionsMap();
    return Object.entries(map).filter(([slot, sess]) => !slot.startsWith("single:") && isValidSession(sess));
  }

  // Скільки питань уже пройдено у збереженій грі
  function sessionDone(session) {
    return Object.keys(session.results || {}).length + (session.locked || []).length;
  }

  // --- Налаштування: чи показувати правильні відповіді під час симуляції КРОК (в інших режимах — завжди) ---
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

  // --- Теми оформлення ---
  // swatch — градієнт для превʼю кнопки; самі кольори задані в style.css (html[data-theme="..."])
  const THEMES = [
    { id: "auto", name: "Авто", swatch: "linear-gradient(90deg, #ffffff 50%, #1e293b 50%)" },
    { id: "bw", name: "Чорно-біла", swatch: "linear-gradient(90deg, #ffffff 50%, #000000 50%)" },
    { id: "pink-white", name: "Рожево-біла", swatch: "linear-gradient(90deg, #ffffff 50%, #ec4899 50%)" },
    { id: "pink-dark", name: "Рожево-темно-сіра", swatch: "linear-gradient(90deg, #2c2c32 50%, #f472b6 50%)" },
    { id: "blue-white", name: "Синьо-біла", swatch: "linear-gradient(90deg, #ffffff 50%, #2563eb 50%)" },
    { id: "blue-gray", name: "Синьо-сіра", swatch: "linear-gradient(90deg, #dfe3e8 50%, #2563eb 50%)" },
    { id: "white-purple", name: "Біло-фіолетова", swatch: "linear-gradient(90deg, #ffffff 50%, #7c3aed 50%)" },
    { id: "mint", name: "Мʼятна", swatch: "linear-gradient(90deg, #ffffff 50%, #0f766e 50%)" },
    { id: "sakura", name: "Сакура", swatch: "linear-gradient(90deg, #fffbfc 50%, #b83b63 50%)" },
    { id: "peach", name: "Персикова", swatch: "linear-gradient(90deg, #ffffff 50%, #c2451e 50%)" },
    { id: "coffee", name: "Кавова", swatch: "linear-gradient(90deg, #faf5ef 50%, #7a4a2b 50%)" },
    { id: "ocean", name: "Океан", swatch: "linear-gradient(90deg, #0f3042 50%, #38bdf8 50%)" },
    { id: "forest", name: "Лісова", swatch: "linear-gradient(90deg, #183024 50%, #86d993 50%)" },
    { id: "lavender-night", name: "Лавандова ніч", swatch: "linear-gradient(90deg, #241e3f 50%, #b7a4ff 50%)" },
    { id: "amoled", name: "Опівнічна", swatch: "linear-gradient(90deg, #000000 50%, #ffb454 50%)" },
    { id: "cherry", name: "Вишнева", swatch: "linear-gradient(90deg, #33141f 50%, #ff7a93 50%)" },
    { id: "leopard", name: "Леопардова", swatch: "radial-gradient(circle at 30% 40%, #2b1a0e 3px, transparent 4px), radial-gradient(circle at 70% 65%, #2b1a0e 3px, transparent 4px), #d99a45" },
    { id: "panda", name: "Панда", swatch: "radial-gradient(circle at 32% 50%, #111 5px, transparent 6px), radial-gradient(circle at 68% 50%, #111 5px, transparent 6px), #ffffff" },
    { id: "zebra", name: "Зебра", swatch: "repeating-linear-gradient(65deg, #111 0 5px, #fff 5px 11px)" },
    { id: "tiger", name: "Тигрова", swatch: "repeating-linear-gradient(65deg, #24130a 0 4px, #f08a1d 4px 11px)" },
    { id: "pink-leopard", name: "Темно-рожевий леопард", swatch: "radial-gradient(circle at 30% 40%, #0d0308 3px, transparent 4px), radial-gradient(circle at 70% 65%, #0d0308 3px, transparent 4px), #c9306f" },
    { id: "remielle", name: "Remielle", swatch: "linear-gradient(90deg, #fffdfd 35%, #e9779f 35% 68%, #231a2c 68%)" },
    { id: "remielle-dark", name: "Remielle темна", swatch: "linear-gradient(90deg, #1c1522 50%, #ff5c9a 50%)" },
  ];
  const THEME_KEY = `krok1_pharmacy_theme_${playerId}`;
  let currentTheme = "auto";
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEMES.some((t) => t.id === saved)) currentTheme = saved;
  } catch {
    // сховище недоступне — залишаємо «Авто»
  }

  function rgbToHex(rgb) {
    const m = String(rgb).match(/\d+/g);
    if (!m || m.length < 3) return null;
    return "#" + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
  }

  function applyTheme(id) {
    if (id === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", id);
    // Фарбуємо шапку й фон Telegram під обрану тему
    try {
      if (id === "auto") {
        tg?.setHeaderColor?.("bg_color");
        tg?.setBackgroundColor?.("bg_color");
      } else {
        const hex = rgbToHex(getComputedStyle(document.body).backgroundColor);
        if (hex) {
          tg?.setHeaderColor?.(hex);
          tg?.setBackgroundColor?.(hex);
        }
      }
    } catch {
      // старі клієнти Telegram не підтримують зміну кольорів
    }
  }

  function setTheme(id) {
    currentTheme = id;
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch (e) {
      console.warn("Не вдалося зберегти тему:", e);
    }
    applyTheme(id);
  }
  applyTheme(currentTheme);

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
    const generalSessions = listGeneralSessions();
    const dbWarningHtml =
      ALL_QUESTIONS.length === 0
        ? `
      <div class="card" style="border-color: var(--err); color: var(--err);">
        <strong>⚠️ Базу тестів не завантажено</strong>
        <div class="muted" style="margin-top: 4px; color: var(--text);">
          Перевірте, чи файл <code>tests.js</code> лежить у теці <code>data/</code> (або поруч з <code>index.html</code>) і чи немає в ньому синтаксичної помилки.
        </div>
      </div>`
        : "";

    const resumeHtml = generalSessions
      .map(
        ([slot, sess]) => `
      <div class="card resume-card">
        <div>
          <strong>Є незавершена гра</strong>
          <div class="muted">
            ${escapeHtml(getModeLabel(sess.mode, sess.subjectId))}
            · Питання ${sess.currentIndex + 1} з ${sess.questionIds.length}
            ${sess.showAnswers === false ? "" : `· Бали: ${sess.score}`}
          </div>
        </div>
        <div class="row-actions">
          <button class="btn btn-primary btn-resume" data-slot="${escapeHtml(slot)}" type="button">Продовжити гру</button>
          <button class="btn btn-secondary btn-discard-session" data-slot="${escapeHtml(slot)}" type="button">Скасувати</button>
        </div>
      </div>`
      )
      .join("");

    const subjectsHtml = SUBJECTS.map((subj) => {
      const totalInDb = ALL_QUESTIONS.filter((q) => q.subjectId === subj.id).length;
      const st = stats.bySubject[subj.id] || { answered: 0, correct: 0 };
      const wrong = Math.max(0, st.answered - st.correct);
      const saved = loadSession(getSlot("single", subj.id));
      const progressHtml = saved
        ? `<div class="subject-progress">▶ Збережено: пройдено ${sessionDone(saved)} з ${saved.questionIds.length}</div>`
        : "";

      return `
        <div class="subject-card" data-subject="${escapeHtml(subj.id)}" role="button" tabindex="0">
          <div class="subject-title">${escapeHtml(subj.name)}</div>
          <div class="subject-stats">
            <span class="stat-ok">✅ Правильно: <strong>${st.correct}</strong></span>
            <span class="stat-bad">❌ Неправильно: <strong>${wrong}</strong></span>
          </div>
          <div class="muted">Тестів у базі: ${totalInDb}</div>
          ${progressHtml}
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
          🔀 Грати: Усі предмети загалом
        </button>
      </section>

      <section class="card">
        <button id="btn-start-sim" class="btn btn-primary btn-lg" type="button">
          🎓 ${SIM_TITLE}
        </button>
        <div class="muted">${SIM_TOTAL} питань · розподіл за предметами у відсотках</div>
        <label class="setting-row sim-setting">
          <span>
            <strong>Показувати відповіді під час симуляції</strong>
            <span class="muted setting-hint">Якщо вимкнено, ви побачите лише результат у кінці</span>
          </span>
          <input id="chk-show-answers" type="checkbox" ${showAnswersPref ? "checked" : ""} />
        </label>
      </section>

      <h2 class="section-title">Оберіть предмет (${SUBJECTS.length}):</h2>
      <section class="subjects-grid">
        ${subjectsHtml}
      </section>

      ${historyHtml}

      <section class="card">
        <label for="theme-select"><strong>🎨 Тема оформлення</strong></label>
        <div class="theme-picker">
          <span class="theme-swatch" id="theme-preview"></span>
          <select class="theme-select" id="theme-select">
            ${THEMES.map(
              (t) => `<option value="${t.id}" ${t.id === currentTheme ? "selected" : ""}>${escapeHtml(t.name)}</option>`
            ).join("")}
          </select>
        </div>
      </section>
    `;

    const themeSelect = document.getElementById("theme-select");
    const showPreview = () => {
      const theme = THEMES.find((t) => t.id === themeSelect.value);
      document.getElementById("theme-preview").style.background = theme.swatch;
    };
    showPreview();
    themeSelect.addEventListener("change", () => {
      setTheme(themeSelect.value);
      showPreview();
    });

    document.getElementById("btn-start-all")?.addEventListener("click", () => {
      showResumeChoice("all", null);
    });

    document.getElementById("chk-show-answers")?.addEventListener("change", (e) => {
      setShowAnswersPref(e.target.checked);
    });

    document.getElementById("btn-start-sim")?.addEventListener("click", () => {
      showResumeChoice(SIM_MODE, null);
    });

    document.querySelectorAll(".subject-card").forEach((card) => {
      const start = () => showResumeChoice("single", card.dataset.subject);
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

    document.querySelectorAll(".btn-resume").forEach((btn) => {
      btn.addEventListener("click", () => resumeSession(loadSession(btn.dataset.slot)));
    });

    document.querySelectorAll(".btn-discard-session").forEach((btn) => {
      btn.addEventListener("click", () => {
        clearSession(btn.dataset.slot);
        renderHome();
      });
    });

    document.getElementById("btn-clear-stats")?.addEventListener("click", () => {
      if (confirm("Видалити всю збережену статистику гравця?")) {
        const fresh = getDefaultStats();
        saveStats(fresh);
        clearAllSessions();
        renderHome();
      }
    });
  }

  // Обнуляє лічильники правильних/неправильних відповідей одного предмета
  function clearSubjectStats(subjectId) {
    const stats = loadStatsSync();
    const st = stats.bySubject[subjectId] || { answered: 0, correct: 0 };
    stats.totalAnswered = Math.max(0, (stats.totalAnswered || 0) - st.answered);
    stats.totalCorrect = Math.max(0, (stats.totalCorrect || 0) - st.correct);
    stats.bySubject[subjectId] = { answered: 0, correct: 0 };
    saveStats(stats);
  }

  // Кнопка «Скинути результат» на картці предмета: лічильники та збережене проходження
  function resetSubjectStats(subjectId) {
    if (!confirm(`Скинути результат з предмета «${getSubjectName(subjectId)}» і почати рахувати спочатку?`)) {
      return;
    }
    clearSubjectStats(subjectId);
    clearSession(getSlot("single", subjectId));
    renderHome();
  }

  function resumeSession(session) {
    if (!session) {
      renderHome();
      return;
    }
    upgradeSession(session);
    activeSession = session;
    renderQuestion();
    window.scrollTo(0, 0);
  }

  // Якщо є збережена гра — пропонує «Продовжити» або «Скинути прогрес», інакше одразу починає нову
  function showResumeChoice(mode, subjectId) {
    const slot = getSlot(mode, subjectId);
    const saved = loadSession(slot);
    if (!saved) {
      startNewGame(mode, subjectId);
      return;
    }

    const isSubject = mode === "single";
    const title = getModeLabel(mode, subjectId);
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal card" role="dialog" aria-modal="true">
        <h3>${escapeHtml(title)}</h3>
        <p class="muted">Є збережений прогрес: пройдено ${sessionDone(saved)} з ${saved.questionIds.length} питань.</p>
        <div class="stack-actions">
          <button id="modal-continue" class="btn btn-primary" type="button">Продовжити</button>
          <button id="modal-reset" class="btn btn-secondary" type="button">Скинути прогрес</button>
          <button id="modal-cancel" class="btn-link" type="button">Скасувати</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelector("#modal-cancel").addEventListener("click", close);
    overlay.querySelector("#modal-continue").addEventListener("click", () => {
      close();
      resumeSession(saved);
    });
    overlay.querySelector("#modal-reset").addEventListener("click", () => {
      const text = isSubject
        ? `Скинути прогрес з предмета «${title}»? Збережене проходження та лічильники правильних і неправильних відповідей буде обнулено, тест почнеться спочатку.`
        : `Скинути збережений прогрес («${title}») і почати спочатку?`;
      if (!confirm(text)) return;
      close();
      clearSession(slot);
      if (isSubject) clearSubjectStats(subjectId);
      startNewGame(mode, subjectId);
    });
  }

  // --- Запуск нової гри ---
  function startNewGame(mode, subjectId, mistakeIds = [], showAnswers) {
    // Налаштування діє лише для симуляції КРОК; в усіх інших режимах відповіді показуються завжди
    if (showAnswers === undefined) showAnswers = mode === SIM_MODE ? showAnswersPref : true;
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
        const names = {
          farmakologiya: "фармакологія", organichna: "органічна хімія", analitychna: "аналітична хімія",
          fizkolo: "фізколоїдна хімія", botanika: "ботаніка", mikrobiologiya: "мікробіологія",
          patofiz: "патофізіологія", biokhimiya: "біохімія",
        };
        const lacking = Object.entries(SIM_DISTRIBUTION)
          .filter(([key, percent]) =>
            takeUnique(ALL_QUESTIONS.filter((q) => q.subjectKey === key)).length < (SIM_TOTAL * percent) / 100)
          .map(([key]) => names[key] || key);
        alert(`Для симуляції бракує запитань з предметів: ${lacking.join(", ")}.`);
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
      shuffled = takeUnique(shuffle(pool));
    }
    activeSession = {
      mode,
      subjectId,
      questionIds: shuffled.map((q) => `${q.subjectId}::${q.id}`),
      currentIndex: 0,
      score: 0,
      streak: 0,
      showAnswers,
      answers: {}, // "предмет::номер" -> підтверджений варіант
      pending: {}, // "предмет::номер" -> обраний, але ще не підтверджений варіант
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
    // Гри, збережені до появи кнопки «Підтвердити»: усі наявні відповіді вважаються підтвердженими
    session.pending = session.pending || {};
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

  // Вибір варіанта: відповідь ще не зараховується, її потрібно підтвердити кнопкою
  function pickAnswer(compositeId, chosen) {
    const session = activeSession;
    if (compositeId in session.answers || session.locked.includes(compositeId)) return;
    if (session.pending[compositeId] === chosen) return;
    session.pending[compositeId] = chosen;
    saveActiveSession(session);
    renderQuestion();
  }

  // Підтвердження відповіді: зараховує її, блокує зміну і відкриває правильну відповідь та навігацію
  function confirmAnswer(compositeId, q) {
    const session = activeSession;
    const chosen = session.pending[compositeId];
    if (chosen === undefined || compositeId in session.answers || session.locked.includes(compositeId)) return;

    const reveal = session.showAnswers !== false;
    const isCorrect = chosen === q.correct;
    session.answers[compositeId] = chosen;
    delete session.pending[compositeId];
    session.results[compositeId] = isCorrect;
    session.order.push(compositeId);

    // Кожне питання враховується у статистиці один раз
    const stats = loadStatsSync();
    const st = (stats.bySubject[q.subjectId] ||= { answered: 0, correct: 0 });
    stats.totalAnswered += 1;
    st.answered += 1;
    if (isCorrect) {
      stats.totalCorrect += 1;
      st.correct = Math.min(st.answered, st.correct + 1);
    }

    session.score = session.legacyScore + Object.values(session.results).filter(Boolean).length;
    session.streak = getStreaks(session).current;
    // Без показу відповідей найкраща серія рахується після завершення тесту
    if (reveal) stats.bestStreak = Math.max(stats.bestStreak || 0, session.streak);
    saveStats(stats);

    saveActiveSession(session);
    renderQuestion();
  }

  // Скасовує підтверджену відповідь: прибирає її зі статистики й дозволяє обрати та підтвердити іншу
  function changeAnswer(compositeId, q) {
    const session = activeSession;
    const old = session.answers[compositeId];
    if (old === undefined || session.locked.includes(compositeId)) return;
    const wasCorrect = session.results[compositeId] === true;

    delete session.answers[compositeId];
    delete session.results[compositeId];
    session.order = session.order.filter((cid) => cid !== compositeId);
    session.pending[compositeId] = old;

    const stats = loadStatsSync();
    const st = (stats.bySubject[q.subjectId] ||= { answered: 0, correct: 0 });
    stats.totalAnswered = Math.max(0, (stats.totalAnswered || 0) - 1);
    st.answered = Math.max(0, st.answered - 1);
    if (wasCorrect) {
      stats.totalCorrect = Math.max(0, (stats.totalCorrect || 0) - 1);
      st.correct = Math.max(0, st.correct - 1);
    }
    saveStats(stats);

    session.score = session.legacyScore + Object.values(session.results).filter(Boolean).length;
    session.streak = getStreaks(session).current;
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

    const confirmedKey = activeSession.answers[compositeId];
    const isLocked = activeSession.locked.includes(compositeId);
    // Питання завершене, якщо відповідь підтверджено (або це стара гра, де відповідь уже не змінити)
    const isAnswered = confirmedKey !== undefined || isLocked;
    const chosenKey = isAnswered ? confirmedKey : activeSession.pending[compositeId];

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
            ${isAnswered ? "disabled" : ""}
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

    const confirmHtml = `
      <div class="quiz-nav">
        <button id="btn-confirm" class="btn btn-primary" type="button" ${chosenKey === undefined ? "disabled" : ""}>
          Підтвердити
        </button>
      </div>`;

    const canChange = confirmedKey !== undefined && !isLocked;
    const changeHtml = canChange
      ? `<div class="quiz-nav"><button id="btn-change" class="btn btn-secondary" type="button">✏️ Змінити відповідь</button></div>`
      : "";

    const navHtml = `
      ${changeHtml}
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

      ${expHtml}
      ${isAnswered ? navHtml : confirmHtml}
    `;

    document.getElementById("btn-exit-save")?.addEventListener("click", () => {
      saveActiveSession(activeSession);
      activeSession = null;
      renderHome();
    });

    document.querySelectorAll(".option-btn").forEach((btn) => {
      btn.addEventListener("click", () => pickAnswer(compositeId, btn.dataset.key));
    });

    document.getElementById("btn-confirm")?.addEventListener("click", () => confirmAnswer(compositeId, q));
    document.getElementById("btn-change")?.addEventListener("click", () => changeAnswer(compositeId, q));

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

    if (finishedMode === SIM_MODE) saveLastSimulation(activeSession.questionIds);

    clearSession(getSlot(finishedMode, finishedSubject));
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
    // Статистика вже зберігається після кожної відповіді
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
