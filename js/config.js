// ============================================================
//  CONFIG — API ключ и параметры модели
//  ВАЖНО: этот файл содержит приватный ключ.
//  Не публикуйте его в открытых репозиториях.
// ============================================================

const CONFIG = {
  OPENROUTER_API_KEY: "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",

  MODEL: "nvidia/nemotron-3-super-120b-a12b:free",

  REASONING_ENABLED: true,

  ENDPOINT: "https://openrouter.ai/api/v1/chat/completions",

  SITE_URL: "http://localhost",

  SITE_NAME: "Code Tutor",

  REQUEST_TIMEOUT_MS: 120_000,
};
