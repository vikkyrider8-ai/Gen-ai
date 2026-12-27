import dotenv from "dotenv";

dotenv.config();

export type LanguageCode = "auto" | "en" | "te" | "hi";
export type ExplainLevel = "beginner" | "builder" | "deep-dive";

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  shortLabel: string;
  nativeName: string;
  instruction: string;
}

/**
 * Extensible language configuration dictionary.
 * Adding a new language only requires adding one entry here.
 */
export const SUPPORTED_LANGUAGES: Record<LanguageCode, LanguageOption> = {
  auto: {
    code: "auto",
    label: "Auto-Detect",
    shortLabel: "Auto",
    nativeName: "Auto",
    instruction:
      "Detect the language of the student's latest message (English, Telugu/Tenglish, or Hindi/Hinglish) and reply in that same language, defaulting to English if unclear. Keep core Generative AI technical terms (e.g., Token, Transformer, RAG, Embedding, Diffusion, Fine-tuning) clear in English.",
  },
  en: {
    code: "en",
    label: "English",
    shortLabel: "EN",
    nativeName: "English",
    instruction: "Reply in clear, natural English.",
  },
  te: {
    code: "te",
    label: "Telugu",
    shortLabel: "TE",
    nativeName: "తెలుగు",
    instruction:
      "Reply in natural Telugu (or Tenglish if the student writes in Romanized Telugu). Keep core Generative AI technical terms (Token, Transformer, RAG, Embedding, Diffusion, Fine-tuning) clearly visible in English alongside the Telugu explanation.",
  },
  hi: {
    code: "hi",
    label: "Hindi",
    shortLabel: "HI",
    nativeName: "हिन्दी",
    instruction:
      "Reply in natural Hindi (or Hinglish if the student writes in Romanized Hindi). Keep core Generative AI technical terms (Token, Transformer, RAG, Embedding, Diffusion, Fine-tuning) clearly visible in English alongside the Hindi explanation.",
  },
};

export const EXPLAIN_LEVEL_INSTRUCTIONS: Record<ExplainLevel, string> = {
  beginner:
    "Explain at a Beginner level using intuitive everyday analogies, friendly step-by-step clarity, and bite-sized Python snippets when relevant. Avoid dense equations.",
  builder:
    "Explain at a Builder ('How It's Built') level focusing on system architecture, pipelines, chunking/retrieval mechanics, API orchestration, and practical Python implementation patterns.",
  "deep-dive":
    "Explain at a Deep-Dive level covering underlying Transformer math, attention dimensions, training loss/optimization trade-offs, memory/latency bottlenecks, and production engineering details.",
};

function normalizeKey(value: string | undefined, placeholder: string): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed || trimmed === placeholder) {
    return "";
  }
  return trimmed;
}

function resolveGeminiModel(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (/^(models\/)?gemini-[a-z0-9._-]+$/i.test(trimmed)) {
    return trimmed.replace(/^models\//i, "");
  }
  return "gemini-4-hydrogen";
}

function resolveGroqModel(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (
    trimmed &&
    !trimmed.startsWith("gsk_") &&
    !trimmed.startsWith("AQ.") &&
    !trimmed.startsWith("AIza") &&
    /^[a-z0-9._/-]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return "llama-3.3-70b-versatile";
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  geminiApiKey: normalizeKey(process.env.GEMINI_API_KEY, "MY_GEMINI_API_KEY"),
  groqApiKey: normalizeKey(process.env.GROQ_API_KEY, "MY_GROQ_API_KEY"),
  geminiModel: resolveGeminiModel(process.env.GEMINI_MODEL),
  groqModel: resolveGroqModel(process.env.GROQ_MODEL),
  allowedOrigins: (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  rateLimitMaxRequests: 40,
  rateLimitWindowMs: 60_000,
  maxMessageLength: 2000,
  maxHistoryTurns: 14,
  requestTimeoutMs: 25_000,
};
