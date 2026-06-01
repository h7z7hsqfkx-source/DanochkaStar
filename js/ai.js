// ============================================================
//  AI MODULE — работа с OpenRouter API
//  Генерирует задачи, проверяет код, выдаёт подсказки.
//  Поддерживает reasoning (для nemotron).
// ============================================================

const AI = (() => {
  function assertKey() {
    if (
      !CONFIG.OPENROUTER_API_KEY ||
      CONFIG.OPENROUTER_API_KEY.startsWith("ВСТАВЬТЕ")
    ) {
      throw new Error(
        "API-ключ не задан. Откройте js/config.js и вставьте свой ключ OpenRouter."
      );
    }
  }

  async function callChat(messages) {
    assertKey();

    const body = {
      model: CONFIG.MODEL,
      messages,
    };
    if (CONFIG.REASONING_ENABLED) {
      body.reasoning = { enabled: true };
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      CONFIG.REQUEST_TIMEOUT_MS
    );

    let response;
    try {
      response = await fetch(CONFIG.ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${CONFIG.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": CONFIG.SITE_URL,
          "X-Title": CONFIG.SITE_NAME,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `OpenRouter error ${response.status}: ${errText || response.statusText}`
      );
    }

    const data = await response.json();
    const msg = data?.choices?.[0]?.message;
    if (!msg) {
      throw new Error("Пустой ответ от модели.");
    }
    return msg;
  }

  function jsonOnlyPrompt(systemPrompt, userPrompt) {
    return [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];
  }

  function safeParseJson(text) {
    if (!text) return null;
    let cleaned = text.trim();
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) cleaned = fenceMatch[1].trim();
    try {
      return JSON.parse(cleaned);
    } catch (_) {
      const first = cleaned.indexOf("{");
      const last = cleaned.lastIndexOf("}");
      if (first !== -1 && last !== -1 && last > first) {
        try {
          return JSON.parse(cleaned.slice(first, last + 1));
        } catch (_) {}
      }
      return null;
    }
  }

  async function generateTask({ topic, difficulty, language }) {
    const system = `
Ты — автор задач по программированию. Сгенерируй ОДНУ учебную задачу.
Ответ строго в формате JSON без пояснений до или после, без Markdown-обёрток:
{
  "title": "краткое название задачи",
  "description": "условие задачи (1-3 абзаца) на русском языке",
  "language": "основной язык решения (например Python, JavaScript, C++)",
  "examples": "пример ввода/вывода или использования (1-3 строки)",
  "hints": ["подсказка 1", "подсказка 2", "подсказка 3"]
}
Тема: ${topic || "алгоритмы и структуры данных"}.
Сложность: ${difficulty || "лёгкая"}.
Язык: ${language || "Python"}.
Не давай готового решения, только условие и подсказки на случай, если ученик попросит.
`.trim();

    const msg = await callChat(jsonOnlyPrompt(system, "Сгенерируй задачу."));
    const parsed = safeParseJson(msg.content);
    if (!parsed || !parsed.title || !parsed.description) {
      throw new Error("Не удалось разобрать JSON задачи. Сырой ответ:\n" + msg.content);
    }
    return { ...parsed, reasoning: msg.reasoning_details || null };
  }

  async function checkSolution({ task, userCode, history }) {
    const system = `
Ты — строгий, но доброжелательный репетитор по Python.
Ученик прислал решение задачи. Проверь код и дай обратную связь.

ВАЖНО: ответ СТРОГО в формате JSON, без Markdown-обёрток, без пояснений до/после, без кодовых блоков.
Формат:
{
  "verdict": "correct" | "partial" | "incorrect",
  "feedback": "развёрнутая обратная связь на русском, можно использовать Markdown (списки, код) для читаемости"
}

Правила оценки:
1. verdict="correct" — код корректен на всех разумных случаях, алгоритм верный.
2. verdict="partial" — направление верное, но есть баги, неучтённые случаи или мелкие ошибки.
3. verdict="incorrect" — алгоритм/синтаксис неверен, или задача решена неправильно.
4. В поле "feedback":
   - что хорошо в решении;
   - что не так и почему;
   - как исправить (подсказки, фрагменты кода), но НЕ полное готовое решение;
   - идиоматичный Python-стиль, если применимо.
Условие задачи: ${task.description}
Пример: ${task.examples || "—"}
`.trim();

    const messages = [
      { role: "system", content: system },
      ...(Array.isArray(history) ? history : []),
      {
        role: "user",
        content: `Моё решение:\n\`\`\`\n${userCode}\n\`\`\``,
      },
    ];

    const msg = await callChat(messages);

    const parsed = safeParseJson(msg.content);
    if (parsed && typeof parsed === "object" && "verdict" in parsed) {
      const verdict = String(parsed.verdict).toLowerCase();
      const norm = ["correct", "partial", "incorrect"].includes(verdict)
        ? verdict
        : "partial";
      return {
        verdict: norm,
        content: parsed.feedback || "",
        reasoning: msg.reasoning_details || null,
      };
    }

    return {
      verdict: "partial",
      content: msg.content || "",
      reasoning: msg.reasoning_details || null,
    };
  }

  async function getHint({ task, userCode, history, hintIndex }) {
    const system = `
Ты — репетитор по программированию. Дай ОДНУ краткую подсказку к задаче.
Не раскрывай готовое решение. Подсказка должна направлять мысль ученика.
Не повторяй подсказки, которые уже были выданы ранее.
`.trim();

    const baseHints = Array.isArray(task.hints) ? task.hints : [];
    const userPrompt = `
Условие задачи: ${task.description}
Пример: ${task.examples || "—"}

Подсказки, которые уже даны (не повторяй их, двигайся глубже):
${baseHints.slice(0, hintIndex).join("\n") || "(пока ничего)"}

Код ученика:
\`\`\`
${userCode || "(пусто)"}
\`\`\`

Дай подсказку номер ${hintIndex + 1}. 1-3 предложения, на русском.
`.trim();

    const messages = [
      { role: "system", content: system },
      ...(Array.isArray(history) ? history : []),
      { role: "user", content: userPrompt },
    ];

    const msg = await callChat(messages);
    return {
      content: msg.content || "",
      reasoning: msg.reasoning_details || null,
    };
  }

  return {
    generateTask,
    checkSolution,
    getHint,
  };
})();
