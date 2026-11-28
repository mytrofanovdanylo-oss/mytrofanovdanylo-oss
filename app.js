/* Стилі під структуру index.html + підтримка теми Telegram та темної теми браузера */
:root {
  --bg: var(--tg-theme-bg-color, #f4f6fb);
  --card: var(--tg-theme-secondary-bg-color, #ffffff);
  --text: var(--tg-theme-text-color, #111827);
  --muted: var(--tg-theme-hint-color, #6b7280);
  --accent: var(--tg-theme-button-color, #2563eb);
  --accent-text: var(--tg-theme-button-text-color, #ffffff);
  --border: #e5e7eb;
  --ok: #16a34a;
  --ok-bg: rgba(22, 163, 74, 0.14);
  --err: #dc2626;
  --err-bg: rgba(220, 38, 38, 0.14);
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: var(--tg-theme-bg-color, #0f172a);
    --card: var(--tg-theme-secondary-bg-color, #1e293b);
    --text: var(--tg-theme-text-color, #f1f5f9);
    --muted: var(--tg-theme-hint-color, #94a3b8);
    --accent: var(--tg-theme-button-color, #3b82f6);
    --accent-text: var(--tg-theme-button-text-color, #ffffff);
    --border: #334155;
  }
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.45;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.top {
  max-width: 720px;
  width: 100%;
  margin: 0 auto;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border);
}

.brand {
  color: var(--text);
  text-decoration: none;
  font-weight: 700;
  font-size: 17px;
}

.player-badge {
  font-size: 12px;
  color: var(--muted);
  background: var(--card);
  border: 1px solid var(--border);
  padding: 4px 10px;
  border-radius: 999px;
}

main#app {
  max-width: 720px;
  width: 100%;
  margin: 0 auto;
  padding: 16px;
  flex: 1;
}

.foot {
  max-width: 720px;
  width: 100%;
  margin: 0 auto;
  padding: 14px 16px 24px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 16px;
  margin-bottom: 14px;
}

.stats-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.streak-box {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-size: 15px;
}

.big-stat {
  display: block;
  font-size: 22px;
  font-weight: 700;
  margin-top: 2px;
}

.muted {
  color: var(--muted);
  font-size: 13px;
}

.section-title {
  font-size: 15px;
  color: var(--muted);
  margin: 16px 0 10px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.subjects-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-bottom: 16px;
}

@media (max-width: 500px) {
  .subjects-grid {
    grid-template-columns: 1fr;
  }
}

.subject-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  text-align: left;
  color: var(--text);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.subject-card:hover {
  border-color: var(--accent);
}

.subject-title {
  font-weight: 600;
  font-size: 14px;
}

.subject-progress {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
}

.btn {
  width: 100%;
  border: none;
  border-radius: 12px;
  padding: 12px 16px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  background: var(--accent);
  color: var(--accent-text);
}

.btn-secondary {
  background: var(--card);
  color: var(--text);
  border: 1px solid var(--border);
}

.btn-link {
  background: transparent;
  border: none;
  color: var(--accent);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}

.btn-link.danger {
  color: var(--err);
}

.row-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.stack-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 14px;
}

.quiz-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  margin-bottom: 10px;
}

.tag {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
  margin-bottom: 8px;
}

.question-text {
  font-size: 15px;
  font-weight: 500;
}

.question-img {
  display: block;
  max-width: 100%;
  max-height: 250px;
  object-fit: contain;
  margin: 12px auto 0;
  border-radius: 8px;
}

.options-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.option-btn {
  width: 100%;
  text-align: left;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 14px;
  color: var(--text);
  font-size: 14px;
  cursor: pointer;
}

.option-btn.correct {
  background: var(--ok-bg);
  border-color: var(--ok);
  color: var(--ok);
}

.option-btn.incorrect {
  background: var(--err-bg);
  border-color: var(--err);
  color: var(--err);
}

.explanation {
  background: var(--card);
  border-left: 4px solid var(--accent);
  border-radius: 10px;
  padding: 12px;
  font-size: 13px;
  margin-bottom: 12px;
}

.result-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin: 16px 0;
  text-align: center;
}

.saved-note {
  font-size: 13px;
  color: var(--ok);
  text-align: center;
}

.history-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
}

.history-list li {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid var(--border);
  padding-bottom: 6px;
}

.history-list li:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

/* Статистика та скидання на картці предмета */
.subject-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.subject-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 13px;
}

.stat-ok {
  color: var(--ok);
}

.stat-bad {
  color: var(--err);
}

.subject-reset {
  align-self: flex-start;
  padding: 2px 0;
  margin-top: 2px;
}
