import { GoogleGenAI, ThinkingLevel, type Content } from "@google/genai";
import { config, type ExplainLevel, type LanguageCode } from "./config.ts";
import { buildSystemPrompt, parseModelOutput, type ParsedModelOutput } from "./guardrails.ts";
import type { HistoryTurn } from "./security.ts";

export type ActiveProvider = "gemini" | "groq" | "none";

export interface ProviderHealth {
  status: "ok";
  primaryProvider: ActiveProvider;
  fallbackReady: boolean;
  model: string;
}

export interface ChatCompletionResult extends ParsedModelOutput {
  provider: "gemini" | "groq";
  model: string;
}

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!config.geminiApiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: config.geminiApiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

export function getHealthStatus(): ProviderHealth {
  const hasGemini = Boolean(config.geminiApiKey);
  const hasGroq = Boolean(config.groqApiKey);

  if (hasGemini) {
    return {
      status: "ok",
      primaryProvider: "gemini",
      fallbackReady: hasGroq,
      model: config.geminiModel,
    };
  }

  if (hasGroq) {
    return {
      status: "ok",
      primaryProvider: "groq",
      fallbackReady: false,
      model: config.groqModel,
    };
  }

  return {
    status: "ok",
    primaryProvider: "none",
    fallbackReady: false,
    model: config.geminiModel,
  };
}

function buildGeminiContents(history: HistoryTurn[], message: string): Content[] {
  const contents: Content[] = [];
  for (const turn of history) {
    const prev = contents[contents.length - 1];
    if (prev && prev.role === turn.role && prev.parts?.[0]?.text) {
      prev.parts[0].text += `\n\n${turn.content}`;
    } else {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.content }],
      });
    }
  }
  const last = contents[contents.length - 1];
  if (last && last.role === "user" && last.parts?.[0]?.text) {
    last.parts[0].text += `\n\n${message}`;
  } else {
    contents.push({
      role: "user",
      parts: [{ text: message }],
    });
  }
  return contents;
}

function getGeminiConfig(systemInstruction: string) {
  const supportsThinking =
    config.geminiModel.startsWith("gemini-3") || config.geminiModel.startsWith("gemini-4");
  if (supportsThinking) {
    return {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    };
  }
  return { systemInstruction };
}

function isRetryableOrFailoverError(err: unknown): boolean {
  if (!err || typeof err !== "object") return true;
  const e = err as { status?: number; code?: number | string; message?: string; name?: string };
  const status = typeof e.status === "number" ? e.status : typeof e.code === "number" ? e.code : 0;
  if (status === 429 || status >= 500) return true;
  const msg = (e.message || "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("503") ||
    msg.includes("500") ||
    msg.includes("unavailable") ||
    e.name === "AbortError"
  );
}

async function callGroqNonStreaming(
  systemInstruction: string,
  history: HistoryTurn[],
  message: string
): Promise<string> {
  if (!config.groqApiKey) {
    throw new Error("Groq fallback is not configured.");
  }

  const messages = [
    { role: "system", content: systemInstruction },
    ...history.map((turn) => ({
      role: turn.role === "model" ? "assistant" : "user",
      content: turn.content,
    })),
    { role: "user", content: message },
  ];

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.groqApiKey}`,
    },
    body: JSON.stringify({
      model: config.groqModel,
      messages,
      temperature: 0.4,
      max_tokens: 1800,
    }),
    signal: AbortSignal.timeout(config.requestTimeoutMs),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Groq request failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Groq returned an empty response.");
  }
  return content;
}

async function* streamGroq(
  systemInstruction: string,
  history: HistoryTurn[],
  message: string
): AsyncGenerator<string> {
  if (!config.groqApiKey) {
    throw new Error("Groq fallback is not configured.");
  }

  const messages = [
    { role: "system", content: systemInstruction },
    ...history.map((turn) => ({
      role: turn.role === "model" ? "assistant" : "user",
      content: turn.content,
    })),
    { role: "user", content: message },
  ];

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.groqApiKey}`,
    },
    body: JSON.stringify({
      model: config.groqModel,
      messages,
      temperature: 0.4,
      max_tokens: 1800,
      stream: true,
    }),
    signal: AbortSignal.timeout(config.requestTimeoutMs),
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Groq stream failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const token = parsed.choices?.[0]?.delta?.content;
        if (token) {
          yield token;
        }
      } catch {
        // Ignore partial SSE lines
      }
    }
  }
}

export async function generateTutorResponse(params: {
  message: string;
  history: HistoryTurn[];
  language: LanguageCode;
  explainLevel: ExplainLevel;
}): Promise<ChatCompletionResult> {
  const systemInstruction = buildSystemPrompt(params.language, params.explainLevel);
  const client = getGeminiClient();

  if (client) {
    try {
      const response = await client.models.generateContent({
        model: config.geminiModel,
        contents: buildGeminiContents(params.history, params.message),
        config: getGeminiConfig(systemInstruction),
      });
      const parsed = parseModelOutput(response.text ?? "");
      return {
        ...parsed,
        provider: "gemini",
        model: config.geminiModel,
      };
    } catch (err) {
      if (!config.groqApiKey || !isRetryableOrFailoverError(err)) {
        throw err;
      }
      // Fall through to Groq fallback
    }
  }

  if (config.groqApiKey) {
    const raw = await callGroqNonStreaming(systemInstruction, params.history, params.message);
    const parsed = parseModelOutput(raw);
    return {
      ...parsed,
      provider: "groq",
      model: config.groqModel,
    };
  }

  throw new Error(
    "No AI provider key is configured yet. Add GEMINI_API_KEY (or GROQ_API_KEY) in Settings > Secrets to enable live responses."
  );
}

/**
 * Streams tutor output chunks while stripping trailing [[FOLLOWUPS: ...]] and leading [[REFUSAL]]
 * markers cleanly before yielding to the SSE response.
 */
export async function* streamTutorResponse(params: {
  message: string;
  history: HistoryTurn[];
  language: LanguageCode;
  explainLevel: ExplainLevel;
}): AsyncGenerator<
  | { type: "meta"; provider: "gemini" | "groq"; model: string }
  | { type: "token"; text: string }
  | { type: "done"; content: string; isRefusal: boolean; followUps: string[]; provider: "gemini" | "groq"; model: string }
> {
  const systemInstruction = buildSystemPrompt(params.language, params.explainLevel);
  const client = getGeminiClient();

  let usedProvider: "gemini" | "groq" | null = null;
  let usedModel = config.geminiModel;
  let rawAccumulated = "";

  const streamFromSource = async function* (source: AsyncIterable<string>) {
    // Hold back only enough tail buffer to strip leading [[REFUSAL]] or trailing [[FOLLOWUPS: ...]]
    let pending = "";
    let prefixChecked = false;
    const FOLLOWUP_PREFIX = "[[FOLLOWUPS:";

    const trailingTagPrefixLength = (text: string): number => {
      const maxCheck = Math.min(text.length, FOLLOWUP_PREFIX.length);
      for (let len = maxCheck; len >= 1; len--) {
        if (FOLLOWUP_PREFIX.startsWith(text.slice(-len).toUpperCase())) {
          return len;
        }
      }
      return 0;
    };

    for await (const chunk of source) {
      if (!chunk) continue;
      rawAccumulated += chunk;
      pending += chunk;

      if (!prefixChecked) {
        if (pending.length < 16) continue;
        prefixChecked = true;
        if (pending.startsWith("[[REFUSAL]]")) {
          pending = pending.slice("[[REFUSAL]]".length).replace(/^\s+/, "");
        }
      }

      const followIdx = pending.toUpperCase().indexOf(FOLLOWUP_PREFIX);
      if (followIdx !== -1) {
        if (followIdx > 0) {
          yield pending.slice(0, followIdx);
          pending = pending.slice(followIdx);
        }
        continue;
      }

      const keepTail = trailingTagPrefixLength(pending);
      if (pending.length > keepTail) {
        const safeOut = pending.slice(0, pending.length - keepTail);
        pending = pending.slice(pending.length - keepTail);
        yield safeOut;
      }
    }

    if (pending) {
      const cleaned = pending
        .replace(/^\[\[REFUSAL\]\]\s*/i, "")
        .replace(/\[\[FOLLOWUPS:[^\]]*\]\]\s*$/i, "");
      if (cleaned) {
        yield cleaned;
      }
    }
  };

  if (client) {
    try {
      const geminiStream = await client.models.generateContentStream({
        model: config.geminiModel,
        contents: buildGeminiContents(params.history, params.message),
        config: getGeminiConfig(systemInstruction),
      });

      usedProvider = "gemini";
      usedModel = config.geminiModel;
      yield { type: "meta", provider: usedProvider, model: usedModel };

      async function* geminiTextIter() {
        for await (const chunk of geminiStream) {
          if (chunk.text) yield chunk.text;
        }
      }

      for await (const text of streamFromSource(geminiTextIter())) {
        yield { type: "token", text };
      }

      const parsed = parseModelOutput(rawAccumulated);
      yield {
        type: "done",
        ...parsed,
        provider: usedProvider,
        model: usedModel,
      };
      return;
    } catch (err) {
      // Only fall back to Groq if no tokens were emitted yet or if failover is viable
      if (!config.groqApiKey || !isRetryableOrFailoverError(err) || rawAccumulated.length > 0) {
        throw err;
      }
    }
  }

  if (config.groqApiKey) {
    usedProvider = "groq";
    usedModel = config.groqModel;
    rawAccumulated = "";
    yield { type: "meta", provider: usedProvider, model: usedModel };

    for await (const text of streamFromSource(
      streamGroq(systemInstruction, params.history, params.message)
    )) {
      yield { type: "token", text };
    }

    const parsed = parseModelOutput(rawAccumulated);
    yield {
      type: "done",
      ...parsed,
      provider: usedProvider,
      model: usedModel,
    };
    return;
  }

  throw new Error(
    "No AI provider key is configured yet. Add GEMINI_API_KEY (or GROQ_API_KEY) in Settings > Secrets to enable live responses."
  );
}
