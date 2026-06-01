// ============================================================
//  APP — UI логика тьютора
// ============================================================

(function () {
  const els = {
    topic: document.getElementById("topic"),
    difficulty: document.getElementById("difficulty"),
    language: document.getElementById("language"),
    newTaskBtn: document.getElementById("new-task-btn"),

    taskCard: document.getElementById("task-card"),
    taskTitle: document.getElementById("task-title"),
    taskDescription: document.getElementById("task-description"),
    taskLanguage: document.getElementById("task-language"),
    taskExamples: document.getElementById("task-examples"),

    codeInput: document.getElementById("code-input"),
    checkBtn: document.getElementById("check-btn"),
    hintBtn: document.getElementById("hint-btn"),

    feedback: document.getElementById("feedback"),
    feedbackTitle: document.getElementById("feedback-title"),
    feedbackBody: document.getElementById("feedback-body"),

    hintsList: document.getElementById("hints-list"),

    status: document.getElementById("status"),
  };

  const state = {
    task: null,
    checkHistory: [],
    hints: [],
  };

  function setStatus(text, kind = "info") {
    els.status.textContent = text || "";
    els.status.dataset.kind = kind;
  }

  function setBusy(busy) {
    const all = [
      els.newTaskBtn,
      els.checkBtn,
      els.hintBtn,
    ];
    all.forEach((b) => (b.disabled = !!busy));
  }

  function renderTask(task) {
    state.task = task;
    state.checkHistory = [];
    state.hints = [];
    els.taskCard.hidden = false;
    els.taskTitle.textContent = task.title || "Без названия";
    els.taskDescription.textContent = task.description || "";
    els.taskLanguage.textContent = task.language || "—";
    els.taskExamples.textContent = task.examples || "—";

    els.codeInput.value = "";
    els.feedback.hidden = true;
    els.feedbackBody.innerHTML = "";
    els.hintsList.innerHTML = "";
  }

  function appendAssistantToHistory(history, msg) {
    if (!msg) return;
    const entry = { role: "assistant", content: msg.content || "" };
    if (msg.reasoning) entry.reasoning_details = msg.reasoning;
    history.push(entry);
  }

  function renderMarkdown(md) {
    if (window.marked) {
      return window.marked.parse(md || "", { breaks: true });
    }
    return escapeHtml(md || "").replace(/\n/g, "<br>");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  async function onNewTask() {
    setBusy(true);
    Snake.setState("thinking", "Придумываю задачу…");
    setStatus("Генерирую задачу…");
    try {
      const task = await AI.generateTask({
        topic: els.topic.value.trim(),
        difficulty: els.difficulty.value,
        language: els.language.value.trim(),
      });
      renderTask(task);
      Snake.setState("happy");
      setStatus("Задача готова. Удачи!", "ok");
    } catch (err) {
      console.error(err);
      Snake.setState("wrong", "Шшш… Ошибка запроса.");
      setStatus(err.message || String(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function onCheck() {
    if (!state.task) {
      setStatus("Сначала сгенерируй задачу.", "warn");
      return;
    }
    const code = els.codeInput.value.trim();
    if (!code) {
      setStatus("Поле с кодом пустое.", "warn");
      return;
    }

    setBusy(true);
    Snake.setState("thinking");
    setStatus("Нейросеть проверяет решение…");
    els.feedback.hidden = false;
    els.feedbackTitle.textContent = "Проверка…";
    els.feedbackBody.innerHTML = "<em>Снейки думает…</em>";

    try {
      const result = await AI.checkSolution({
        task: state.task,
        userCode: code,
        history: state.checkHistory,
      });
      state.checkHistory.push({ role: "user", content: "Моё решение:\n```\n" + code + "\n```" });
      appendAssistantToHistory(state.checkHistory, {
        content: result.content,
        reasoning: result.reasoning,
      });

      const verdict = result.verdict || "partial";
      if (verdict === "correct") Snake.setState("correct");
      else if (verdict === "incorrect") Snake.setState("wrong");
      else Snake.setState("thinking", "Есть нюансы, посмотри 👇");

      els.feedbackTitle.textContent =
        verdict === "correct"  ? "Всё верно ✓"  :
        verdict === "incorrect" ? "Есть ошибки"  :
                                  "Частично верно";
      els.feedbackBody.innerHTML = renderMarkdown(result.content);
      setStatus("Готово.", "ok");
    } catch (err) {
      console.error(err);
      Snake.setState("wrong", "Шшш… Не удалось проверить.");
      els.feedbackTitle.textContent = "Ошибка";
      els.feedbackBody.innerHTML = `<pre>${escapeHtml(err.message || String(err))}</pre>`;
      setStatus(err.message || String(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function onHint() {
    if (!state.task) {
      setStatus("Сначала сгенерируй задачу.", "warn");
      return;
    }
    setBusy(true);
    setStatus("Запрашиваю подсказку…");
    try {
      const result = await AI.getHint({
        task: state.task,
        userCode: els.codeInput.value,
        history: state.checkHistory,
        hintIndex: state.hints.length,
      });
      state.hints.push(result.content);
      const li = document.createElement("li");
      li.innerHTML = renderMarkdown(result.content);
      els.hintsList.appendChild(li);
      setStatus("Подсказка добавлена.", "ok");
    } catch (err) {
      console.error(err);
      setStatus(err.message || String(err), "error");
    } finally {
      setBusy(false);
    }
  }

  function init() {
    els.newTaskBtn.addEventListener("click", onNewTask);
    els.checkBtn.addEventListener("click", onCheck);
    els.hintBtn.addEventListener("click", onHint);

    els.taskCard.hidden = true;
    els.feedback.hidden = true;
    setStatus("Готов к работе. Нажми «Новая задача».");

    if (typeof Snake !== "undefined") Snake.init();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
