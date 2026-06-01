// ============================================================
//  SNAKE — мультяшный персонаж-помощник
//  Состояния: happy (по умолчанию), thinking, correct, wrong
// ============================================================

const Snake = (() => {
  const root = () => document.getElementById("snake");
  const bubble = () => document.getElementById("snake-bubble");

  const phrases = {
    happy: [
      "Привет! Я Снейки, помогу с Python 🐍",
      "Готов к новой задаче?",
      "Python — это просто, когда рядом друг.",
    ],
    thinking: [
      "Думаю над задачей…",
      "Анализирую твой код…",
      "Хм-м, интересный подход…",
    ],
    correct: [
      "Отлично! Так держать! ✨",
      "Молодец! Чистое решение ⭐",
      "Идеально! Я бы написал так же 💚",
    ],
    wrong: [
      "Шшш… Тут ошибка. Разберём вместе?",
      "Шшш… Не сдавайся, я помогу!",
      "Шшш… Смотри внимательнее на этот кусок.",
    ],
  };

  const idx = { happy: 0, thinking: 0, correct: 0, wrong: 0 };

  function setState(state, customPhrase) {
    const e = root();
    if (!e) return;
    e.dataset.state = state;

    const b = bubble();
    if (!b) return;

    if (customPhrase !== undefined) {
      b.textContent = customPhrase;
      return;
    }
    const arr = phrases[state] || phrases.happy;
    b.textContent = arr[idx[state] % arr.length];
    idx[state] = (idx[state] + 1) % arr.length;
  }

  function init() {
    const e = root();
    if (!e) return;
    e.addEventListener("click", () => {
      const order = ["happy", "thinking", "correct", "wrong"];
      const cur = e.dataset.state || "happy";
      const next = order[(order.indexOf(cur) + 1) % order.length];
      setState(next);
    });
    setState("happy");
  }

  return { setState, init };
})();
